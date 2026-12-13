package com.hisaab.transactions.service;

import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.dto.PaidByRequest;
import com.hisaab.transactions.dto.TransactionUpdateRequest;
import com.hisaab.common.model.Direction;
import com.hisaab.messages.model.Channel;
import com.hisaab.messages.service.SmsSenders;
import com.hisaab.messages.parser.SmsParser;
import com.hisaab.people.model.SettlementStatus;
import com.hisaab.transactions.model.TransactionSource;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.accounts.service.BalanceService;
import com.hisaab.categories.model.Category;
import com.hisaab.categories.repository.CategoryRepository;
import com.hisaab.categories.service.CategorizationService;
import com.hisaab.categories.service.PayeeAliasService;
import com.hisaab.common.util.Audit;
import com.hisaab.common.util.Money;
import com.hisaab.common.util.Names;
import com.hisaab.investments.service.PriceService;
import com.hisaab.messages.model.InboxMessage;
import com.hisaab.messages.parser.ParsedTransaction;
import com.hisaab.people.model.Person;
import com.hisaab.people.model.Settlement;
import com.hisaab.people.model.SplitShare;
import com.hisaab.people.repository.PersonRepository;
import com.hisaab.people.service.BalancesChangedEvent;
import com.hisaab.people.service.SplitService;
import com.hisaab.transactions.model.Tag;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.repository.TagRepository;
import com.hisaab.transactions.repository.TransactionRepository;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hisaab.common.exception.BadRequestException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;

import static com.hisaab.common.exception.NotFound.notFound;

@Service
public class TransactionService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(TransactionService.class);
    private final TransactionRepository txns;
    private final CategoryRepository categories;
    private final TagRepository tags;
    private final CategorizationService categorizer;
    private final TransferService transfers;
    private final BalanceService balances;
    private final SplitService splits;
    private final PriceService prices;
    private final PayeeAliasService aliases;
    private final PersonRepository people;
    private final AccountRepository accounts;
    private final SmsSenders senders;

    private final ApplicationEventPublisher events;

    public TransactionService(TransactionRepository txns, CategoryRepository categories, TagRepository tags, CategorizationService categorizer,
                              TransferService transfers, BalanceService balances, SplitService splits,
                              PriceService prices, PayeeAliasService aliases, PersonRepository people,
                              ApplicationEventPublisher events, AccountRepository accounts, SmsSenders senders) {
        this.senders = senders;
        this.accounts = accounts;
        this.events = events;
        this.aliases = aliases;
        this.people = people;
        this.txns = txns;
        this.categories = categories;
        this.tags = tags;
        this.categorizer = categorizer;
        this.transfers = transfers;
        this.balances = balances;
        this.splits = splits;
        this.prices = prices;
    }

    /** Every tag in use, by name. */
    public List<String> tagNames() {
        return tags.findAllByOrderByNameAsc().stream().map(Tag::getName).toList();
    }

    public Transaction get(Long id) {
        return txns.findById(id).orElseThrow(notFound("Transaction " + id));
    }

    /** Resolve the moment a transaction happened. Date-only alerts use the email's arrival time. */
    static Instant occurredAt(LocalDate date, LocalTime time, Instant receivedAt) {
        if (date == null) return receivedAt != null ? receivedAt : Instant.now();
        if (time != null) return date.atTime(time).atZone(Money.INDIA).toInstant();
        if (receivedAt != null && receivedAt.atZone(Money.INDIA).toLocalDate().equals(date)) return receivedAt;
        return date.atTime(12, 0).atZone(Money.INDIA).toInstant();
    }

    /**
     * Records a transaction parsed from a bank alert (email or SMS).
     *
     * @return empty when this transaction was already recorded: the same alert forwarded twice, or the same
     * payment already reported through the other channel (in which case missing details are filled in).
     */
    @Transactional
    public Optional<Transaction> createFromEmail(ParsedTransaction parsed, Account account, InboxMessage email) {
        Instant at = occurredAt(parsed.date(), parsed.time(), email.getReceivedAt());
        boolean timeGuessed = parsed.time() == null;
        TransactionSource source = email.getChannel() == Channel.SMS ? TransactionSource.SMS : TransactionSource.EMAIL;
        Transaction transaction = new Transaction();
        transaction.setAccount(account);
        transaction.setDirection(parsed.direction());
        transaction.setOccurredAt(at);
        applyAmount(transaction, parsed.amount(), parsed.currency());
        if (parsed.reference() != null) {
            Optional<Transaction> same = txns.findFirstByAccountAndReferenceNoAndAmountAndDirection(account, parsed.reference(), transaction.getAmount(), parsed.direction());
            if (same.isPresent()) {
                // the same payment's alert from the other channel: it's now paired and can't absorb another one
                if (same.get().getSource() != source && same.get().getTwinRawEmail() == null) same.get().setTwinRawEmail(email);
                log.info("Alert {} not recorded: transaction {} has the same reference", email.getId(), same.get().getId());
                return Optional.empty();
            }
        }
        Optional<Transaction> twin = crossChannelTwin(transaction, source, parsed.time() != null, parsed.reference(),
                email);
        if (twin.isPresent()) {
            Transaction existing = twin.get();
            existing.setTwinRawEmail(email);
            if (existing.getCounterparty() == null && parsed.counterparty() != null) {
                existing.setCounterparty(aliases.apply(parsed.counterparty()));
                existing.setMerchantKey(Names.merchantKey(existing.getCounterparty()));
            }
            if (existing.getReferenceNo() == null) existing.setReferenceNo(parsed.reference());
            if (existing.getReportedBalance() == null) existing.setReportedBalance(parsed.balance());
            log.info("Alert {} not recorded: it's transaction {}'s alert from the other channel ({})", email.getId(), existing.getId(), existing.getSource());
            return Optional.empty();
        }
        Optional<Transaction> made = madeTransferSide(transaction)
                .or(() -> manualCardDebit(transaction, parsed));
        if (made.isPresent()) {
            // Attach the alert without changing the amount, date, account or transfer link.
            Transaction existing = made.get();
            existing.setSource(source);
            existing.setRawEmail(email);
            if (existing.getReferenceNo() == null) existing.setReferenceNo(parsed.reference());
            if (existing.getReportedBalance() == null) existing.setReportedBalance(parsed.balance());
            log.info("Alert {} not recorded: it reports transaction {}, made for a transfer before the alert came", email.getId(), existing.getId());
            return Optional.empty();
        }
        String payee = aliases.apply(parsed.counterparty());
        transaction.setCounterparty(payee);
        transaction.setMerchantKey(Names.merchantKey(payee));
        transaction.setDescription(parsed.description());
        transaction.setReferenceNo(parsed.reference());
        transaction.setReportedBalance(parsed.balance());
        transaction.setSource(source);
        transaction.setTimeEstimated(timeGuessed);
        transaction.setRawEmail(email);
        txns.save(transaction);
        afterCreate(transaction, parsed.cardPayment());
        return Optional.of(transaction);
    }

    /** A side the app made for a transfer (same account, money and way, within 3 days) that this alert reports. */
    private Optional<Transaction> madeTransferSide(Transaction transaction) {
        Duration window = Duration.ofDays(3);
        return txns.findCrossChannelTwins(transaction.getAccount(), transaction.getDirection(), transaction.getAmount(), TransactionSource.TRANSFER,
                transaction.getOccurredAt().minus(window), transaction.getOccurredAt().plus(window)).stream()
                .min(Comparator.comparing(x -> Duration.between(x.getOccurredAt(), transaction.getOccurredAt()).abs()));
    }

    private Optional<Transaction> manualCardDebit(Transaction alert, ParsedTransaction parsed) {
        if (!alert.isDebit() || alert.getAccount().isCard()) return Optional.empty();
        String payee = ((parsed.counterparty() == null ? "" : parsed.counterparty()) + " "
                + (parsed.description() == null ? "" : parsed.description())).trim();
        if (payee.isEmpty()) return Optional.empty();
        Duration window = Duration.ofMinutes(20);
        List<Transaction> nearby = txns.findCrossChannelTwins(alert.getAccount(), Direction.DEBIT, alert.getAmount(),
                TransactionSource.MANUAL, alert.getOccurredAt().minus(window), alert.getOccurredAt().plus(window));
        return matchingCardDebit(nearby, payee);
    }

    /** Equal amounts alone cannot identify a card payment. Keep ambiguous entries separate. */
    static Optional<Transaction> matchingCardDebit(List<Transaction> nearby, String payee) {
        List<Transaction> candidates = nearby.stream()
                .filter(entry -> entry.isTransfer() && entry.getLinkedTxn() != null && entry.getRawEmail() == null)
                .filter(entry -> {
                    Account card = entry.getLinkedTxn().getAccount();
                    return card.isCard() && (TransferService.namesCardPayment(payee)
                            || card.getName().equalsIgnoreCase(payee));
                }).toList();
        return candidates.size() == 1 ? Optional.of(candidates.getFirst()) : Optional.empty();
    }

    /**
     * The same payment's alert from the other channel (its email for an SMS, or the reverse): same account,
     * direction and amount, close in time (20 minutes, or the whole day when the alert has only a date). A
     * transaction that already has its other alert is taken, so two equal payments close together stay two.
     * Different reference numbers mean different payments; one with the same reference is preferred, then the
     * closest in time.
     */
    private Optional<Transaction> crossChannelTwin(Transaction transaction, TransactionSource source, boolean timed, String reference, InboxMessage email) {
        TransactionSource other = source == TransactionSource.SMS ? TransactionSource.EMAIL : TransactionSource.SMS;
        Duration window = timed ? Duration.ofMinutes(20) : Duration.ofHours(24);
        List<Transaction> candidates = txns.findCrossChannelTwins(transaction.getAccount(), transaction.getDirection(), transaction.getAmount(), other,
                transaction.getOccurredAt().minus(window), transaction.getOccurredAt().plus(window)).stream()
                .filter(x -> x.getTwinRawEmail() == null || x.getTwinRawEmail().getId().equals(email.getId()))
                .filter(x -> reference == null || x.getReferenceNo() == null || sameRef(reference, x.getReferenceNo()))
                .toList();
        Comparator<Transaction> byGap = Comparator.comparing(x -> Duration.between(x.getOccurredAt(), transaction.getOccurredAt()).abs());
        Comparator<Transaction> sameRefFirst = Comparator.comparing(x -> !(reference != null && x.getReferenceNo() != null));
        return candidates.stream().min(sameRefFirst.thenComparing(byGap));
    }

    /**
     * A transaction recorded from an alert that was read wrong, fixed with what the alert really said. What I added
     * to it (category, notes, tags, split) stays; the category is cleared only if the direction changed so it no
     * longer fits, and transfer matching runs again when the direction or account changed.
     */
    @Transactional
    public Transaction correct(Transaction t, ParsedTransaction p, Account account) {
        BigDecimal previous = t.getAmount();
        if (t.getDirection() != p.direction() && splits.allocated(t))
            throw new BadRequestException("Remove splits and repayments before changing direction");
        boolean moved = t.getDirection() != p.direction() || !t.getAccount().getId().equals(account.getId());
        if (moved && t.getLinkedTxn() != null)
            throw new BadRequestException("Undo the transfer before teaching a different account or direction");
        t.setAccount(account);
        t.setDirection(p.direction());
        applyAmount(t, p.amount(), p.currency());
        if (previous.compareTo(t.getAmount()) != 0) splits.resize(t, previous);
        syncLinked(t);
        if (p.counterparty() != null) {
            t.setCounterparty(aliases.apply(p.counterparty()));
            t.setMerchantKey(Names.merchantKey(t.getCounterparty()));
        }
        if (p.reference() != null) t.setReferenceNo(p.reference());
        t.setReportedBalance(p.balance());
        if (t.getCategory() != null && t.getCategory().getKind() != CategorizationService.kindFor(t.getDirection())) t.setCategory(null);
        if (moved) transfers.detect(t, p.cardPayment());
        if (t.getCategory() == null && !t.isTransfer()) categorizer.categorize(t);
        txns.flush();
        balances.recheck(t);
        return t;
    }

    /** Transactions this alert was matched to as the other channel's copy (normally one). */
    public List<Transaction> pairedWith(InboxMessage email) {
        return txns.findByTwinRawEmail(email);
    }

    /** Forget which transaction this alert was matched to (before it's read again, e.g. after a correction). */
    @Transactional
    public void unpair(InboxMessage email) {
        for (Transaction t : txns.findByTwinRawEmail(email)) t.setTwinRawEmail(null);
    }

    /** Banks print the same reference with or without leading zeros or a prefix; compare the digits' tail. */
    public static boolean sameRef(String a, String b) {
        String x = a.replaceAll("\\D", ""), y = b.replaceAll("\\D", "");
        if (x.length() < 6 || y.length() < 6) return a.equalsIgnoreCase(b);
        return x.endsWith(y) || y.endsWith(x);
    }

    /** A line from a statement I chose to add. Time of day is guessed (noon) when the statement only has a date. */
    @Transactional
    public Transaction createFromStatement(Account account, Direction direction, BigDecimal amount, LocalDate date, LocalTime time,
                                           String counterparty, String reference, String description, boolean cardPayment) {
        Transaction t = new Transaction();
        t.setAccount(account);
        t.setDirection(direction);
        t.setAmount(Money.r2(amount));
        t.setOccurredAt((time == null ? date.atTime(12, 0) : date.atTime(time)).atZone(Money.INDIA).toInstant());
        t.setTimeEstimated(time == null);
        String payee = aliases.apply(counterparty);
        t.setCounterparty(payee);
        t.setMerchantKey(Names.merchantKey(payee));
        t.setReferenceNo(reference);
        t.setDescription(description == null || description.length() <= 500 ? description : description.substring(0, 500));
        t.setSource(TransactionSource.STATEMENT);
        txns.save(t);
        transfers.detect(t, cardPayment);
        if (!t.isTransfer()) categorizer.categorize(t);
        txns.flush();
        if (!t.isTransfer()) splits.suggestSettlement(t);
        return t;
    }

    /** Transactions recorded from one stored alert. */
    public List<Transaction> forMessage(InboxMessage message) {
        return txns.findByRawEmail(message);
    }

    private void applyAmount(Transaction t, BigDecimal amount, String currency) {
        if (currency == null || currency.equals("INR")) {
            t.setAmount(Money.r2(amount));
            return;
        }
        t.setOriginalAmount(Money.r2(amount));
        t.setOriginalCurrency(currency);
        t.setAmountEstimated(true);
        BigDecimal rate = prices.inrRate(currency).orElse(null);
        // Without a rate keep the foreign figure and flag it; I can correct it from the statement later.
        t.setAmount(Money.r2(rate == null ? amount : amount.multiply(rate)));
    }

    /**
     * What follows saving a new transaction, as direct calls rather than events on purpose: the order matters (a
     * transfer is never a repayment, so transfers are found first) and each source does a different subset (a
     * statement line has no reported balance; a manual entry has no card-payment hint).
     */
    private void afterCreate(Transaction t, boolean cardPaymentHint) {
        transfers.detect(t, cardPaymentHint);
        categorizer.categorize(t);
        txns.flush();
        balances.verifyReportedBalance(t);
        splits.suggestSettlement(t);
    }

    @Transactional
    public Transaction createManual(NewTransactionRequest req, Account account) {
        if (req.amount() == null || Money.r2(req.amount()).signum() <= 0) throw new BadRequestException("Amount must be positive");
        Transaction t = new Transaction();
        t.setAccount(account);
        t.setDirection(req.direction());
        t.setOccurredAt(req.occurredAt() == null ? Instant.now() : req.occurredAt());
        applyAmount(t, req.amount(), req.currency());
        t.setCounterparty(blankToNull(req.counterparty()));
        t.setMerchantKey(Names.merchantKey(req.counterparty()));
        t.setDescription(blankToNull(req.description()));
        t.setNotes(blankToNull(req.notes()));
        t.setSource(TransactionSource.MANUAL);
        t.setTransfer(Boolean.TRUE.equals(req.transfer()));
        if (req.categoryId() != null) t.setCategory(categories.getReferenceById(req.categoryId()));
        t.setTags(resolveTags(req.tags()));
        txns.save(t);
        if (t.getCategory() == null) categorizer.categorize(t);
        if (!t.isTransfer()) splits.suggestSettlement(t);
        return t;
    }

    /**
     * Records my share of something a friend paid for. It's not a bank transaction: it has no account, nothing
     * is learned from it (category, payee) and nothing is matched to it (duplicates, transfers, repayments).
     */
    @Transactional
    public Transaction createPaidBy(PaidByRequest in) {
        Transaction t = new Transaction();
        t.setDirection(Direction.DEBIT);
        t.setSource(TransactionSource.PERSON);
        applyPaidBy(t, in);
        if (in.tags() != null) t.setTags(resolveTags(in.tags()));
        txns.save(t);
        events.publishEvent(new BalancesChangedEvent("they paid for me")); // they may already have sent the difference
        return t;
    }

    @Transactional
    public Transaction updatePaidBy(Long id, PaidByRequest in) {
        Transaction t = get(id);
        if (!t.isPaidByPerson()) throw new BadRequestException("This wasn't paid by someone else");
        applyPaidBy(t, in);
        if (in.tags() != null) t.setTags(resolveTags(in.tags()));
        events.publishEvent(new BalancesChangedEvent("they paid for me"));
        return t;
    }

    private void applyPaidBy(Transaction t, PaidByRequest in) {
        Person who = in.personId() == null ? null : people.findById(in.personId()).orElse(null);
        if (who == null) throw new BadRequestException("Choose who paid");
        if (in.total() == null || in.total().signum() <= 0) throw new BadRequestException("Enter what they paid");
        if (in.share() == null || in.share().signum() <= 0) throw new BadRequestException("Your share must be more than zero");
        BigDecimal total = Money.r2(in.total()), share = Money.r2(in.share());
        if (share.compareTo(total) > 0) throw new BadRequestException("Your share can't be more than they paid");
        t.setPaidBy(who);
        t.setPaidTotal(total);
        t.setAmount(share);
        t.setAccount(null);
        t.setOccurredAt(in.occurredAt() == null ? Instant.now() : in.occurredAt());
        t.setCounterparty(blankToNull(in.where()));
        t.setMerchantKey(null); // never matched to bank payments, so never learned from
        t.setNotes(blankToNull(in.notes()));
        if (in.categoryId() == null) t.setCategory(null);
        else t.setCategory(categories.findById(in.categoryId()).orElseThrow(() -> new IllegalArgumentException("Unknown category")));
        t.setCategorySuggested(false);
    }

    /**
     * @param renamedCount   other transactions renamed because a payee rename was learned
     * @param learnedWording the category was remembered for messages worded like this one (it has no payee)
     */
    public record UpdateResult(Transaction txn, int similarCount, int renamedCount, boolean learnedWording) {}

    private void rememberAlert(Transaction t, Account destination) {
        String body = t.getRawEmail() == null ? null : t.getRawEmail().getBodyText();
        String text = body == null ? "" : body.replaceAll("\\s+", " ").trim();
        int[] match = SmsParser.findLast4(text);
        Account original = t.getAccount();
        if (match == null || !text.substring(match[0], match[1]).equals(original.getLast4()))
            throw new BadRequestException("Couldn’t verify these digits. Turn off Remember and use Teach Hisaab for this alert");
        senders.rememberAccount(original.getInstitution(), original.getLast4(), destination);
    }

    private void syncLinked(Transaction t) {
        Transaction side = t.getLinkedTxn();
        if (side == null) return;
        if (side.getAccount().getId().equals(t.getAccount().getId()))
            throw new BadRequestException("Choose a different account from the other side of the transfer");
        if (side.getSource() == TransactionSource.TRANSFER) {
            side.setAmount(t.getAmount());
            side.setOccurredAt(t.getOccurredAt());
            side.setTimeEstimated(t.isTimeEstimated());
            side.setCounterparty(t.getAccount().getName());
        } else if (side.getAmount().compareTo(t.getAmount()) != 0) {
            throw new BadRequestException("Both sides are recorded. Undo the transfer before changing its amount");
        }
    }

    /** Shared by manual edits and reviewed statement corrections. */
    public void revise(Transaction t, BigDecimal amount, Instant when) {
        if (t.getSource() == TransactionSource.TRANSFER || t.getSource() == TransactionSource.ADJUSTMENT)
            throw new BadRequestException("Edit the original payment or undo the adjustment");
        if (amount != null) {
            if (Money.r2(amount).signum() <= 0) throw new BadRequestException("Enter at least one paisa");
            BigDecimal previous = t.getAmount();
            t.setAmount(Money.r2(amount));
            t.setAmountEstimated(false);
            if (previous.compareTo(t.getAmount()) != 0) splits.resize(t, previous);
        }
        if (when != null) {
            splits.moveRepayments(t, when);
            t.setOccurredAt(when);
            t.setTimeEstimated(false);
        }
        syncLinked(t);
    }

    @Transactional
    public UpdateResult update(Long id, TransactionUpdateRequest u) {
        Transaction t = get(id);
        if (t.isPaidByPerson()) {
            if (u.accountId() != null) throw new BadRequestException("Someone else paid, so there is no account to move");
            return new UpdateResult(updateOwn(t, u), 0, 0, false);
        }
        int similar = 0;
        int renamed = 0;
        boolean learnedWording = false;
        if (u.counterparty() != null) {
            String old = t.getCounterparty();
            t.setCounterparty(blankToNull(u.counterparty()));
            t.setMerchantKey(Names.merchantKey(u.counterparty()));
            // A rename is a correction: remember it and fix the same payee everywhere else.
            if (old != null && t.getCounterparty() != null && !old.equals(t.getCounterparty())) {
                renamed = aliases.learn(t, old, t.getCounterparty());
                if (t.getCategory() == null && !t.isTransfer()) categorizer.categorize(t);
            }
        }
        if (u.accountId() != null || u.amount() != null || u.occurredAt() != null) {
            if (u.accountId() != null && !u.accountId().equals(t.getAccount().getId())) {
                Account account = accounts.findById(u.accountId()).orElseThrow(notFound("Account"));
                if (account.isArchived()) throw new BadRequestException("Choose an active account");
                if (Boolean.TRUE.equals(u.rememberAccount())) rememberAlert(t, account);
                t.setAccount(account);
                t.setReportedBalance(null);
            }
            revise(t, u.amount(), u.occurredAt());
            balances.recheck(t);
        }
        if (u.notes() != null) t.setNotes(blankToNull(u.notes()));
        if (u.tags() != null) t.setTags(resolveTags(u.tags()));
        if (t.getSource() == TransactionSource.ADJUSTMENT && (u.transfer() != null || u.categoryId() != null))
            throw new BadRequestException("A balance adjustment cannot be categorised");
        if (u.transfer() != null) {
            if (u.transfer()) {
                if (u.categoryId() != null) throw new BadRequestException("A transfer cannot have a spending category");
                transfers.requireEligible(t);
            }
            if (!u.transfer() && t.getSource() == TransactionSource.TRANSFER) {
                throw new BadRequestException("The app made this side for the transfer; undo it from the payment it belongs to");
            }
            if (!u.transfer() && t.getLinkedTxn() != null) transfers.unlink(t);
            t.setTransfer(u.transfer());
            if (u.transfer()) t.setCategory(null);
        }
        if (Boolean.TRUE.equals(u.clearCategory())) {
            t.setCategory(null);
            t.setCategorySuggested(false);
        } else if (u.categoryId() != null) {
            if (t.getLinkedTxn() != null) throw new BadRequestException("Undo the transfer before choosing a category");
            Category category = categories.findById(u.categoryId())
                    .orElseThrow(() -> new IllegalArgumentException("Unknown category"));
            t.setCategory(category);
            t.setCategorySuggested(false);
            t.setTransfer(false);
            if (!Boolean.FALSE.equals(u.learn())) {
                similar = categorizer.learn(t, category);
                learnedWording = categorizer.learnsByWording(t);
            }
        }
        return new UpdateResult(t, similar, renamed, learnedWording);
    }

    /** Edits to my share of something a friend paid for: plain changes, nothing learned or matched. */
    private Transaction updateOwn(Transaction t, TransactionUpdateRequest u) {
        if (Boolean.TRUE.equals(u.transfer())) throw new BadRequestException("Someone else paid for this, so it isn't a transfer");
        if (u.counterparty() != null) t.setCounterparty(blankToNull(u.counterparty()));
        if (u.amount() != null) {
            if (u.amount().signum() <= 0) throw new BadRequestException("Amount must be positive");
            if (u.amount().compareTo(t.getPaidTotal()) > 0) throw new BadRequestException("Your share can't be more than they paid");
            t.setAmount(Money.r2(u.amount()));
        }
        if (u.occurredAt() != null) t.setOccurredAt(u.occurredAt());
        if (u.notes() != null) t.setNotes(blankToNull(u.notes()));
        if (u.tags() != null) t.setTags(resolveTags(u.tags()));
        if (Boolean.TRUE.equals(u.clearCategory())) t.setCategory(null);
        else if (u.categoryId() != null) {
            t.setCategory(categories.findById(u.categoryId()).orElseThrow(() -> new IllegalArgumentException("Unknown category")));
        }
        t.setCategorySuggested(false);
        return t;
    }

    @Transactional
    public void delete(Long id) {
        Transaction t = get(id);
        Audit.log("Transaction deleted id={} source={}", id, t.getSource());
        if (t.getLinkedTxn() != null) transfers.unlink(t);
        txns.delete(t);
    }

    Set<Tag> resolveTags(List<String> names) {
        Set<Tag> out = new LinkedHashSet<>();
        if (names == null) return out;
        for (String raw : names) {
            String n = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
            if (n.isEmpty()) continue;
            out.add(tags.findByNameIgnoreCase(n).orElseGet(() -> {
                Tag tag = new Tag();
                tag.setName(n);
                return tags.save(tag);
            }));
        }
        return out;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    public record Filter(Long accountId, Long categoryId, Boolean uncategorized, String tag, String q,
                         Instant from, Instant to, boolean includeTransfers, Direction direction,
                         BigDecimal minAmount, BigDecimal maxAmount) {
        public Filter(Long accountId, Long categoryId, Boolean uncategorized, String tag, String q,
                      Instant from, Instant to, boolean includeTransfers, Direction direction) {
            this(accountId, categoryId, uncategorized, tag, q, from, to, includeTransfers, direction, null, null);
        }
    }

    public Page<Transaction> search(Filter filter, Pageable pageable) {
        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (filter.accountId() != null) ps.add(cb.equal(root.get("account").get("id"), filter.accountId()));
            if (Boolean.TRUE.equals(filter.uncategorized())) {
                ps.add(cb.isNull(root.get("category")));
                ps.add(cb.isFalse(root.get("transfer")));
                // Nothing of it is mine (money I lent, a repayment either way): it needs no category.
                var shared = query.subquery(BigDecimal.class);
                var share = shared.from(SplitShare.class);
                shared.select(cb.coalesce(cb.sum(share.<BigDecimal>get("amount")), BigDecimal.ZERO)).where(cb.equal(share.get("txn"), root));
                var repaid = query.subquery(BigDecimal.class);
                var st = repaid.from(Settlement.class);
                repaid.select(cb.coalesce(cb.sum(st.<BigDecimal>get("amount")), BigDecimal.ZERO))
                        .where(cb.equal(st.get("txn"), root), cb.equal(st.get("status"), SettlementStatus.CONFIRMED));
                ps.add(cb.gt(cb.diff(cb.diff(root.<BigDecimal>get("amount"), shared), repaid), BigDecimal.ZERO));
            } else if (filter.categoryId() != null) {
                ps.add(cb.equal(root.get("category").get("id"), filter.categoryId()));
            }
            // Adjustments stay visible for review and undo even when account-to-account moves are hidden.
            if (!filter.includeTransfers()) ps.add(cb.or(cb.isFalse(root.get("transfer")),
                    cb.equal(root.get("source"), TransactionSource.ADJUSTMENT)));
            if (filter.direction() != null) ps.add(cb.equal(root.get("direction"), filter.direction()));
            if (filter.from() != null) ps.add(cb.greaterThanOrEqualTo(root.get("occurredAt"), filter.from()));
            if (filter.to() != null) ps.add(cb.lessThan(root.get("occurredAt"), filter.to()));
            if (filter.tag() != null && !filter.tag().isBlank()) {
                var tagJoin = root.join("tags", JoinType.INNER);
                ps.add(cb.equal(cb.lower(tagJoin.get("name")), filter.tag().toLowerCase(Locale.ROOT)));
            }
            if (filter.minAmount() != null) ps.add(cb.greaterThanOrEqualTo(root.get("amount"), filter.minAmount()));
            if (filter.maxAmount() != null) ps.add(cb.lessThanOrEqualTo(root.get("amount"), filter.maxAmount()));
            if (filter.q() != null && !filter.q().isBlank()) {
                String like = "%" + filter.q().toLowerCase(Locale.ROOT) + "%";
                ps.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("counterparty"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("notes"), "")), like),
                        cb.like(cb.coalesce(root.get("referenceNo"), ""), like),
                        cb.like(cb.lower(cb.coalesce(root.join("paidBy", JoinType.LEFT).get("name"), "")), like)));
            }
            return cb.and(ps.toArray(Predicate[]::new));
        };
        return txns.findAll(spec, pageable);
    }
}
