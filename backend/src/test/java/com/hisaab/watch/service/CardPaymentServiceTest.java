package com.hisaab.watch.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.common.model.Institution;
import com.hisaab.transactions.model.Transaction;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Which card a bank payment looks like it paid. Made-up accounts and amounts. */
class CardPaymentServiceTest {
    private static Account card(long id, Institution bank, String last4) {
        Account a = new Account();
        a.setId(id);
        a.setName(bank.label() + " card");
        a.setType(AccountType.CREDIT_CARD);
        a.setInstitution(bank);
        a.setLast4(last4);
        return a;
    }

    private static Transaction payment(String amount, String payee) {
        Transaction t = new Transaction();
        t.setDirection(Direction.DEBIT);
        t.setAmount(new BigDecimal(amount));
        t.setCounterparty(payee);
        t.setOccurredAt(Instant.parse("2026-11-20T10:00:00Z"));
        return t;
    }

    private final Account hdfc = card(1, Institution.HDFC, "3301");
    private final Account axis = card(2, Institution.AXIS, "7712");
    private final List<Account> cards = List.of(hdfc, axis);
    private final Map<Long, BigDecimal> owed = Map.of(1L, new BigDecimal("18450.00"), 2L, new BigDecimal("6200.00"));

    @Test
    void exactlyWhatACardOwes() {
        assertThat(CardPaymentService.cardPaid(payment("18450.00", "NEFT 0981"), cards, owed)).contains(hdfc);
    }

    @Test
    void payeeNamesTheCardsBankOrNumber() {
        assertThat(CardPaymentService.cardPaid(payment("5000", "HDFC BANK CC"), cards, owed)).contains(hdfc);
        assertThat(CardPaymentService.cardPaid(payment("3000", "BILLPAY XX7712"), cards, owed)).contains(axis);
    }

    @Test
    void aBillPayeeAloneIsNotEnoughWhenTwoCardsFit() {
        // CRED could be either card's bill: nothing is guessed
        assertThat(CardPaymentService.cardPaid(payment("4000", "CRED"), cards, owed)).isEmpty();
        // with one card that could take it, it's that one
        assertThat(CardPaymentService.cardPaid(payment("9000", "CRED"), cards, owed)).contains(hdfc);
    }

    @Test
    void neverMoreThanTheCardOwesOrACardThatOwesNothing() {
        assertThat(CardPaymentService.cardPaid(payment("25000", "HDFC BANK CC"), cards, owed)).isEmpty();
        assertThat(CardPaymentService.cardPaid(payment("500", "AXIS CARD PAYMENT"), cards, Map.of(1L, BigDecimal.ZERO, 2L, BigDecimal.ZERO))).isEmpty();
    }

    @Test
    void anOrdinaryPaymentIsNotABill() {
        assertThat(CardPaymentService.cardPaid(payment("850", "BLUE TOKAI COFFEE"), cards, owed)).isEmpty();
    }
}
