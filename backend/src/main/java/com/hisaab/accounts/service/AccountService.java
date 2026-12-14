package com.hisaab.accounts.service;

import com.hisaab.accounts.dto.AccountRequest;
import com.hisaab.accounts.dto.BalanceRequest;
import com.hisaab.accounts.dto.AccountResponse;
import com.hisaab.accounts.dto.CardStatementRequest;
import com.hisaab.accounts.dto.CardInfoResponse;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Institution;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.dto.CardBillResponse;
import com.hisaab.accounts.model.CardStatement;
import com.hisaab.accounts.model.StatementTerms;
import com.hisaab.accounts.repository.CardStatementRepository;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.auth.util.AuthLog;
import com.hisaab.common.util.Audit;
import com.hisaab.common.util.Money;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hisaab.common.exception.BadRequestException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static com.hisaab.common.exception.NotFound.notFound;

@Service
public class AccountService {
    private final AccountRepository accounts;
    private final CardStatements cards;
    private final BalanceService balances;

    private final CardStatementRepository statements;

    public AccountService(AccountRepository accounts, CardStatements cards, BalanceService balances,
                          CardStatementRepository statements) {
        this.statements = statements;
        this.accounts = accounts;
        this.cards = cards;
        this.balances = balances;
    }

    @Transactional
    public void delete(Long id) {
        Account account = accounts.findLockedById(id).orElseThrow(notFound("Account"));
        if (accounts.hasHistory(id))
            throw new BadRequestException("This account has history. Archive it instead.");
        accounts.delete(account);
        Audit.log("Unused account deleted id={} name={}", id, AuthLog.clean(account.getName(), 60));
    }

    public Account get(Long id) {
        return accounts.findById(id).orElseThrow(notFound("Account " + id));
    }

    public List<AccountResponse> list(boolean includeArchived) {
        List<Account> list = includeArchived ? accounts.findAllByOrderByArchivedAscTypeAscNameAsc()
                : accounts.findByArchivedFalseOrderByTypeAscNameAsc();
        var current = balances.current(list);
        var details = cards.details(list, current);
        return list.stream().map(a -> view(a, current.get(a.getId()), details.get(a.getId()))).toList();
    }

    public AccountResponse view(Account account) {
        var balance = balances.current(account);
        return view(account, balance, cards.details(List.of(account), Map.of(account.getId(), balance)).get(account.getId()));
    }

    private AccountResponse view(Account a, BigDecimal balance, CardInfoResponse card) {
        return new AccountResponse(a.getId(), a.getName(), a.getType(), a.getInstitution(), a.getLast4(),
                a.getOpeningBalance(), a.getOpeningDate(), a.isArchived(), balance,
                a.getStatementDay(), a.getDueDay(), card);
    }

    public BigDecimal at(Long id, Instant at) {
        return balances.at(get(id), at);
    }

    @Transactional
    public void correct(Long id, BalanceRequest request) {
        Account account = accounts.findLockedById(id).orElseThrow(notFound("Account"));
        if (account.isArchived() || account.getOpeningDate().isAfter(Instant.now()))
            throw new BadRequestException("Choose an active account that has already opened");
        if (request.actual() == null || request.expected() == null || request.actual().scale() > 2)
            throw new BadRequestException("Enter a balance with at most two decimal places");
        BigDecimal current = balances.at(account, request.at());
        if (current.compareTo(request.expected()) != 0)
            throw new BadRequestException("The balance changed. Close and reopen this form to check it");
        BigDecimal difference = request.actual().subtract(current);
        if (difference.signum() != 0) balances.adjust(account, difference, request.at() == null ? Instant.now() : request.at(), request.reason());
    }

    @Transactional
    public void statement(Long id, CardStatementRequest request) {
        Account a = accounts.findLockedById(id).orElseThrow(notFound("Account"));
        if (!a.isCard() || a.isArchived()) throw new BadRequestException("Choose an active credit card");
        if (request.date() == null || request.date().isAfter(LocalDate.now(Money.INDIA))
                || request.due() == null || !request.due().isAfter(request.date()))
            throw new BadRequestException("Enter a past or current statement date and a later due date");
        if (request.amount() == null || request.amount().signum() < 0 || request.amount().scale() > 2
                || (request.minimum() != null && (request.minimum().signum() < 0 || request.minimum().scale() > 2
                || request.minimum().compareTo(request.amount()) > 0)))
            throw new BadRequestException("Check the statement amount and minimum due");
        var statement = statements.findByAccountIdAndCycleAndConfirmed(id, request.date().withDayOfMonth(1), true)
                .orElseGet(() -> new CardStatement(id, true));
        statement.record(new StatementTerms(request.date(), request.due(), request.amount(), request.minimum()), null);
        statements.save(statement);
    }

    public List<CardBillResponse> history(Long id) {
        if (!get(id).isCard()) throw new BadRequestException("Choose a credit card");
        return cards.history(id);
    }

    @Transactional
    public Account save(Account a, AccountRequest in) {
        if (in.name() == null || in.name().isBlank()) throw new BadRequestException("Name is required");
        if (in.type() == null) throw new BadRequestException("Type is required");
        if (in.last4() != null && !in.last4().isBlank() && !in.last4().matches("\\d{4}")) {
            throw new BadRequestException("Last 4 digits must be exactly 4 digits");
        }
        if (in.statementDay() != null && (in.statementDay() < 1 || in.statementDay() > 31)) {
            throw new BadRequestException("Statement day must be 1-31");
        }
        if (in.dueDay() != null && (in.dueDay() < 1 || in.dueDay() > 31)) {
            throw new BadRequestException("Due day must be 1-31");
        }
        if (in.type() == AccountType.CREDIT_CARD && in.creditLimit() != null && in.creditLimit().signum() < 0)
            throw new BadRequestException("Enter a credit limit of zero or more");
        a.setName(in.name().trim());
        a.setType(in.type());
        a.setInstitution(in.institution() == null ? Institution.OTHER : in.institution());
        a.setLast4(in.last4() == null || in.last4().isBlank() ? null : in.last4());
        a.setOpeningBalance(Money.r2(Money.nz(in.openingBalance())));
        a.setOpeningDate(in.openingDate() != null ? in.openingDate()
                : a.getOpeningDate() != null ? a.getOpeningDate() : Instant.now());
        a.setCreditLimit(in.type() == AccountType.CREDIT_CARD ? Money.r2(in.creditLimit()) : null);
        a.setStatementDay(in.type() == AccountType.CREDIT_CARD ? in.statementDay() : null);
        a.setDueDay(in.type() == AccountType.CREDIT_CARD ? in.dueDay() : null);
        if (in.archived() != null) a.setArchived(in.archived());
        return accounts.save(a);
    }
}
