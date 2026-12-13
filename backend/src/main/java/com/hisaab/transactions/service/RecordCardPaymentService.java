package com.hisaab.transactions.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.common.model.Direction;
import com.hisaab.common.util.Money;
import com.hisaab.transactions.dto.CardPaymentMatchResponse;
import com.hisaab.transactions.dto.CardPaymentRequest;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.repository.TransactionRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.hisaab.common.exception.NotFound.notFound;

@Service
public class RecordCardPaymentService {
    private final AccountRepository accounts;
    private final TransactionRepository entries;
    private final TransactionService transactions;
    private final TransferService transfers;

    public RecordCardPaymentService(AccountRepository accounts, TransactionRepository entries,
                              TransactionService transactions, TransferService transfers) {
        this.accounts = accounts;
        this.entries = entries;
        this.transactions = transactions;
        this.transfers = transfers;
    }

    @Transactional(readOnly = true)
    public List<CardPaymentMatchResponse> review(CardPaymentRequest request) {
        validate(request);
        return matches(request).stream()
                .map(entry -> new CardPaymentMatchResponse(entry.getId(), entry.getDirection(), entry.getOccurredAt(),
                        entry.getCounterparty(), entry.getLinkedTxn() != null))
                .toList();
    }

    @Transactional
    public void record(CardPaymentRequest request) {
        validate(request);
        // Serialise submissions before rechecking the review, including a retry after a lost response.
        Account source = accounts.findLockedById(request.sourceId()).orElseThrow(notFound("Paying account"));
        Account card = accounts.findLockedById(request.cardId()).orElseThrow(notFound("Card"));
        if (source.isArchived() || card.isArchived() || source.isCard() || !card.isCard())
            throw new BadRequestException("Choose an active paying account and credit card");

        List<Transaction> matches = matches(request);
        if (!matches.stream().map(Transaction::getId).toList().equals(request.reviewedIds()))
            throw new BadRequestException("Payments changed. Review the matches again.");
        Transaction debit = selected(matches, request.debitId(), Direction.DEBIT);
        Transaction credit = selected(matches, request.creditId(), Direction.CREDIT);
        if (debit == null) {
            debit = transactions.createManual(new NewTransactionRequest(source.getId(), Direction.DEBIT,
                    request.amount(), "INR", request.paidAt(), card.getName(), null, null, null, null, true, null), source);
        }
        if (credit == null) transfers.createCardCredit(debit, card);
        else transfers.link(debit, credit);
    }

    private static void validate(CardPaymentRequest request) {
        if (request.sourceId() == null || request.cardId() == null || request.sourceId().equals(request.cardId())
                || request.paidAt() == null || request.amount() == null || request.amount().signum() <= 0
                || Money.r2(request.amount()).compareTo(request.amount()) != 0)
            throw new BadRequestException("Check the accounts, payment date and amount");
    }

    private List<Transaction> matches(CardPaymentRequest request) {
        return entries.findCardPaymentMatches(request.sourceId(), request.cardId(), request.amount(),
                        request.paidAt().minus(TransferService.WINDOW), request.paidAt().plus(TransferService.WINDOW))
                .stream()
                .filter(entry -> entry.getLinkedTxn() == null || entry.isDebit()
                        && entry.getLinkedTxn().getAccount().getId().equals(request.cardId()))
                .toList();
    }

    private static Transaction selected(List<Transaction> matches, Long id, Direction direction) {
        if (id == null) return null;
        return matches.stream()
                .filter(entry -> entry.getId().equals(id) && entry.getDirection() == direction && entry.getLinkedTxn() == null)
                .findFirst().orElseThrow(() -> new BadRequestException("Choose an unlinked payment"));
    }
}
