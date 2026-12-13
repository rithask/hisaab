package com.hisaab.accounts.service;

import com.hisaab.accounts.model.AlertType;
import com.hisaab.common.model.Direction;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.transactions.model.TransactionSource;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.model.Alert;
import com.hisaab.accounts.repository.AlertRepository;
import com.hisaab.common.util.Audit;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class BalanceService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(BalanceService.class);
    private static final BigDecimal TOLERANCE = new BigDecimal("0.01");

    private final TransactionRepository txns;
    private final AlertRepository alerts;

    public BalanceService(TransactionRepository txns, AlertRepository alerts) {
        this.txns = txns;
        this.alerts = alerts;
    }

    /** Bank/cash: current balance. Credit card: current outstanding (positive = I owe the bank). */
    public BigDecimal current(Account account) {
        BigDecimal net = txns.netSince(account, account.getOpeningDate());
        return account.isCard() ? account.getOpeningBalance().subtract(net) : account.getOpeningBalance().add(net);
    }

    /** {@link #current} for many accounts with one query, keyed by account id. */
    public Map<Long, BigDecimal> current(List<Account> accounts) {
        Map<Long, BigDecimal> net = new HashMap<>();
        for (Object[] row : txns.netSinceOpeningByAccount(Direction.CREDIT)) net.put((Long) row[0], (BigDecimal) row[1]);
        Map<Long, BigDecimal> out = new HashMap<>();
        for (Account a : accounts) {
            BigDecimal n = net.getOrDefault(a.getId(), BigDecimal.ZERO);
            out.put(a.getId(), a.isCard() ? a.getOpeningBalance().subtract(n) : a.getOpeningBalance().add(n));
        }
        return out;
    }

    public BigDecimal at(Account account, Instant at) {
        if (at == null) return current(account);
        if (at.isBefore(account.getOpeningDate()) || at.isAfter(Instant.now()))
            throw new BadRequestException("Pick a time between account opening and now");
        BigDecimal net = txns.netUpTo(account, account.getOpeningDate(), at, Long.MAX_VALUE);
        return account.isCard() ? account.getOpeningBalance().subtract(net) : account.getOpeningBalance().add(net);
    }

    /** Balance the app expects right after the given transaction. */
    public BigDecimal expectedAfter(Transaction transaction) {
        Account a = transaction.getAccount();
        return a.getOpeningBalance().add(txns.netUpTo(a, a.getOpeningDate(), transaction.getOccurredAt(),
                transaction.getId()));
    }

    public void recheck(Transaction t) {
        alerts.findByTxnAndDismissedFalse(t).forEach(a -> a.setDismissed(true));
        verifyReportedBalance(t);
    }

    /** Compare the balance reported in a bank email with what the app calculated; raise an alert on mismatch. */
    @Transactional
    public void verifyReportedBalance(Transaction t) {
        if (t.getReportedBalance() == null || t.getAccount().isCard()) return;
        if (t.getOccurredAt().isBefore(t.getAccount().getOpeningDate())) return;
        BigDecimal expected = expectedAfter(t);
        BigDecimal diff = t.getReportedBalance().subtract(expected);
        if (diff.abs().compareTo(TOLERANCE) < 0) return;

        Alert alert = new Alert();
        alert.setType(AlertType.BALANCE_MISMATCH);
        alert.setAccount(t.getAccount());
        alert.setTxn(t);
        alert.setExpected(expected);
        alert.setActual(t.getReportedBalance());
        alert.setMessage("%s: bank reports %s but the app calculated %s (difference %s). A transaction may be missing."
                .formatted(t.getAccount().getName(), inr(t.getReportedBalance()), inr(expected), inr(diff)));
        alerts.save(alert);
        // no figures: they're my balances
        log.warn("Balance mismatch on account {} after transaction {}: the bank's balance differs from the app's; a transaction may be missing",
                t.getAccount().getId(), t.getId());
    }

    /** Resolve a mismatch by adding an adjustment entry so the app matches the bank. */
    @Transactional
    public Transaction adjust(Alert alert) {
        Transaction ref = alert.getTxn();
        if (alert.isDismissed() || ref == null || !ref.getAccount().getId().equals(alert.getAccount().getId())
                || expectedAfter(ref).compareTo(alert.getExpected()) != 0)
            throw new BadRequestException("This balance has changed. Check the account before adjusting it");
        BigDecimal diff = alert.getActual().subtract(alert.getExpected());
        alert.setDismissed(true);
        Instant before = ref.getOccurredAt().minusNanos(1000);
        if (before.isBefore(ref.getAccount().getOpeningDate())) before = ref.getOccurredAt();
        return adjust(alert.getAccount(), diff, before,
                "Auto adjustment to match bank-reported balance");
    }

    Transaction adjust(Account account, BigDecimal difference, Instant when, String reason) {
        Transaction adj = new Transaction();
        adj.setAccount(account);
        // A card debit increases what I owe. A bank debit decreases my balance.
        adj.setDirection((difference.signum() > 0) == account.isCard() ? Direction.DEBIT : Direction.CREDIT);
        adj.setAmount(difference.abs());
        adj.setOccurredAt(when);
        adj.setCounterparty("Balance adjustment");
        adj.setNotes(reason);
        adj.setSource(TransactionSource.ADJUSTMENT);
        adj.setTransfer(true);
        txns.save(adj);
        Audit.log("Balance adjusted on account {} (adjustment transaction {})", account.getId(), adj.getId());
        return adj;
    }

    static String inr(BigDecimal v) {
        return NumberFormat.getCurrencyInstance(Locale.of("en", "IN")).format(v);
    }
}
