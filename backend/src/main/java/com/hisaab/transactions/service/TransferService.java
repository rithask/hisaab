package com.hisaab.transactions.service;

import com.hisaab.common.model.Direction;
import com.hisaab.people.service.SplitService;
import com.hisaab.common.model.Institution;
import com.hisaab.accounts.model.Account;
import com.hisaab.common.util.Names;
import com.hisaab.settings.service.SettingsService;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.model.TransactionSource;
import com.hisaab.transactions.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hisaab.common.exception.BadRequestException;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Money moving between my own accounts (bank → bank, bank → credit card bill), kept out of income and spending.
 * Both sides stay in the ledger, flagged as transfers and linked. When only one side was reported (a card bill paid
 * from a bank whose card sends no alert), {@link #transferTo} makes the other side on the account I name.
 */
@Service
public class TransferService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(TransferService.class);
    private static final Pattern BILL_PAYEE = Pattern.compile("(?i)\\b(cred|credit\\s*card|card\\s*(?:bill|payment)|cc\\s*(?:bill|payment))\\b");
    static final Duration WINDOW = Duration.ofDays(3);

    private final TransactionRepository txns;
    private final SettingsService settings;

    private final SplitService splits;

    public TransferService(TransactionRepository txns, SettingsService settings, SplitService splits) {
        this.splits = splits;
        this.txns = txns;
        this.settings = settings;
    }

    /** Call before the transaction is categorised. {@code hintedCardPayment} comes from the parser. */
    @Transactional
    public void detect(Transaction transaction, boolean hintedCardPayment) {
        if (transaction.getLinkedTxn() != null || splits.allocated(transaction)) return;
        Direction other = transaction.getDirection() == Direction.DEBIT ? Direction.CREDIT : Direction.DEBIT;
        List<Transaction> candidates = txns.findTransferCandidates(transaction.getAccount(), other,
                transaction.getAmount(),
                transaction.getOccurredAt().minus(WINDOW), transaction.getOccurredAt().plus(WINDOW));
        candidates.stream()
                .filter(c -> !c.getId().equals(transaction.getId()))
                // a debit to a stranger with the same amount shouldn't be paired; prefer flagged/self ones
                .filter(c -> c.isTransfer() || looksLikeSelf(c) || looksLikeSelf(transaction) || hintedCardPayment
                        || c.getAccount().isCard() || transaction.getAccount().isCard()
                        || mentions(transaction, c.getAccount()) || mentions(c, transaction.getAccount()))
                .filter(c -> !splits.allocated(c))
                .min(Comparator.comparing(c -> Duration.between(c.getOccurredAt(), transaction.getOccurredAt()).abs()))
                .ifPresentOrElse(c -> link(transaction, c), () -> {
                    if (hintedCardPayment || looksLikeSelf(transaction)) {
                        transaction.setTransfer(true);
                        log.info("Transaction {} marked as a transfer between my accounts ({}), other side not found yet", transaction.getId(),
                                hintedCardPayment ? "card payment" : "paid to my own name");
                    }
                });
    }

    public static boolean namesCardPayment(String text) {
        return BILL_PAYEE.matcher(text).find();
    }

    /** e.g. Canara debit "to Axis Bank" paired with a credit on my Axis account. */
    static boolean mentions(Transaction t, Account other) {
        return other.getInstitution() != Institution.OTHER
                && Names.containsWord(t.getCounterparty(), other.getInstitution().name());
    }

    boolean looksLikeSelf(Transaction t) {
        String owner = settings.ownerName();
        return owner != null && Names.samePerson(owner, t.getCounterparty());
    }

    void requireEligible(Transaction t) {
        if (t.getSource() == TransactionSource.ADJUSTMENT || splits.allocated(t))
            throw new BadRequestException("Only payments without splits or repayments can become transfers");
    }

    @Transactional
    public void link(Transaction a, Transaction b) {
        requireEligible(a);
        requireEligible(b);
        if (a.getLinkedTxn() != null || b.getLinkedTxn() != null)
            throw new BadRequestException("Undo the existing transfer first");
        if (a.getAmount().compareTo(b.getAmount()) != 0)
            throw new BadRequestException("Both sides of a transfer must have the same amount");
        if (a.getAccount().getId().equals(b.getAccount().getId())) {
            throw new BadRequestException("Both sides of a transfer must be in different accounts");
        }
        if (a.getDirection() == b.getDirection()) {
            throw new BadRequestException("A transfer needs one debit and one credit");
        }
        a.setLinkedTxn(b);
        b.setLinkedTxn(a);
        for (Transaction t : List.of(a, b)) {
            t.setTransfer(true);
            t.setCategory(null);
        }
        log.info("Transfer linked: transaction {} (account {}) and {} (account {})", a.getId(), a.getAccount().getId(), b.getId(), b.getAccount().getId());
    }

    /**
     * The money in {@code t} went to (or came from) {@code other}, another of my accounts. Links it to that side if
     * it's already recorded (its alert came after all), otherwise makes it; returns the other side.
     */
    @Transactional
    public Transaction transferTo(Transaction t, Account other) {
        if (t.getSource() == TransactionSource.TRANSFER)
            throw new BadRequestException("Edit the original payment instead");
        if (t.isPaidByPerson()) throw new BadRequestException("Someone else paid for this, so it isn't a transfer");
        if (t.getAccount().getId().equals(other.getId())) throw new BadRequestException("Pick a different account");
        Transaction linked = t.getLinkedTxn();
        if (linked != null) {
            if (linked.getAccount().getId().equals(other.getId())) return linked;
            unlink(t);
        }
        Direction otherDirection = t.getDirection() == Direction.DEBIT ? Direction.CREDIT : Direction.DEBIT;
        Transaction otherSide = txns.findTransferCandidates(t.getAccount(), otherDirection, t.getAmount(),
                        t.getOccurredAt().minus(WINDOW), t.getOccurredAt().plus(WINDOW)).stream()
                .filter(c -> c.getAccount().getId().equals(other.getId()))
                .min(Comparator.comparing(c -> Duration.between(c.getOccurredAt(), t.getOccurredAt()).abs()))
                .orElseGet(() -> txns.save(otherSide(t, other, otherDirection)));
        link(t, otherSide);
        return otherSide;
    }

    /** The user reviewed existing credits and explicitly chose a separate payment. */
    void createCardCredit(Transaction debit, Account card) {
        link(debit, txns.save(otherSide(debit, card, Direction.CREDIT)));
    }

    /** The side nobody reported: same money and moment, on the other account, named after where it came from. */
    private static Transaction otherSide(Transaction t, Account account, Direction direction) {
        Transaction side = new Transaction();
        side.setAccount(account);
        side.setDirection(direction);
        side.setAmount(t.getAmount());
        side.setOccurredAt(t.getOccurredAt());
        side.setTimeEstimated(t.isTimeEstimated());
        side.setCounterparty(t.getAccount().getName());
        side.setSource(TransactionSource.TRANSFER);
        return side;
    }

    /** Not a transfer after all. A side the app made only existed for it, so it goes. */
    @Transactional
    public void unlink(Transaction a) {
        Transaction b = a.getLinkedTxn();
        if (a.getSource() == TransactionSource.ADJUSTMENT)
            throw new BadRequestException("Delete the adjustment to undo it");
        if (a.getSource() == TransactionSource.TRANSFER && b != null)
            throw new BadRequestException("Undo the transfer from its original payment");
        log.info("Transfer unlinked: transaction {}{}", a.getId(), b == null ? "" : " and " + b.getId());
        for (Transaction t : b == null ? List.of(a) : List.of(a, b)) {
            t.setLinkedTxn(null);
            t.setTransfer(false);
        }
        if (b != null && b.getSource() == TransactionSource.TRANSFER) txns.delete(b);
    }
}
