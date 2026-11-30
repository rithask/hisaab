package com.hisaab.watch.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.accounts.service.BalanceService;
import com.hisaab.common.util.Names;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.repository.TransactionRepository;
import com.hisaab.watch.dto.CardPaymentSuggestionResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Card bills paid from a bank whose card never sent an alert. The bank's payment is recorded, but nothing reaches
 * the card, so it still looks unpaid. A payment that looks like one card's bill is asked about in To check; "yes"
 * makes the card's side (see TransferService#transferTo), "no" is remembered. Only clear cases are asked: the
 * payment is no more than the card owes, and either it's exactly what the card owes, or its payee names the card's
 * bank or last 4 digits, or the payee looks like a bill payment (CRED, "credit card"). When two cards fit equally,
 * nothing is guessed.
 */
@Service
public class CardPaymentService {
    private static final Duration LOOK_BACK = Duration.ofDays(45);
    private static final Pattern BILL_PAYEE = Pattern.compile("(?i)\\b(cred|credit\\s*card|card\\s*(?:bill|payment)|cc\\s*(?:bill|payment))\\b");
    private static final String DISMISSED = "card-payment:";

    private final TransactionRepository txns;
    private final AccountRepository accounts;
    private final BalanceService balances;
    private final WatchDismissals dismissals;

    public CardPaymentService(TransactionRepository txns, AccountRepository accounts, BalanceService balances, WatchDismissals dismissals) {
        this.txns = txns;
        this.accounts = accounts;
        this.balances = balances;
        this.dismissals = dismissals;
    }

    @Transactional(readOnly = true)
    public List<CardPaymentSuggestionResponse> suggestions() {
        List<Account> cards = accounts.findByArchivedFalseOrderByTypeAscNameAsc().stream().filter(Account::isCard).toList();
        if (cards.isEmpty()) return List.of();
        Map<Long, BigDecimal> owed = balances.current(cards);
        Set<String> dismissed = dismissals.all();
        return txns.findUnpairedBankDebitsSince(Instant.now().minus(LOOK_BACK)).stream()
                .filter(t -> !dismissed.contains(DISMISSED + t.getId()))
                .flatMap(t -> cardPaid(t, cards, owed).map(card -> new CardPaymentSuggestionResponse(t.getId(), t.getAmount(),
                        t.getOccurredAt(), t.getAccount().getName(), t.getCounterparty(), card.getId(), card.getName())).stream())
                .toList();
    }

    /** "Not a card bill": stop asking about this payment. */
    public void dismiss(long txnId) {
        dismissals.dismiss(DISMISSED + txnId);
    }

    /** The one card whose bill this payment most clearly is, if any. */
    static Optional<Account> cardPaid(Transaction t, List<Account> cards, Map<Long, BigDecimal> owed) {
        Account best = null;
        int bestScore = 0;
        boolean tie = false;
        for (Account card : cards) {
            int score = score(t, card, owed.getOrDefault(card.getId(), BigDecimal.ZERO));
            if (score > bestScore) {
                best = card;
                bestScore = score;
                tie = false;
            } else if (score > 0 && score == bestScore) {
                tie = true;
            }
        }
        return tie ? Optional.empty() : Optional.ofNullable(best);
    }

    /** 0 when this can't be the card's bill; higher the more clearly it is. */
    static int score(Transaction t, Account card, BigDecimal owed) {
        if (owed.signum() <= 0 || t.getAmount().compareTo(owed) > 0) return 0;
        String said = (t.getCounterparty() == null ? "" : t.getCounterparty()) + " " + (t.getDescription() == null ? "" : t.getDescription());
        int score = 0;
        if (t.getAmount().compareTo(owed) == 0) score += 2;
        if (Names.containsWord(said, card.getInstitution().name()) || card.getLast4() != null && said.contains(card.getLast4())) score += 2;
        if (BILL_PAYEE.matcher(said).find()) score += 1;
        return score;
    }
}
