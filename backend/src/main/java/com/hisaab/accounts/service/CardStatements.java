package com.hisaab.accounts.service;

import com.hisaab.accounts.dto.CardInfoResponse;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.dto.CardBillResponse;
import com.hisaab.accounts.util.CardCycle;
import com.hisaab.common.util.Money;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
class CardStatements {
    private final NamedParameterJdbcTemplate jdbc;

    CardStatements(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static CardBillResponse bill(ResultSet row) throws SQLException {
        return new CardBillResponse(row.getObject("statement_date", LocalDate.class), row.getBigDecimal("amount"),
                row.getObject("due_date", LocalDate.class), row.getBigDecimal("minimum_due"), row.getString("source"));
    }

    List<CardBillResponse> history(Long accountId) {
        return jdbc.query("select * from card_bill where account_id=:id order by cycle desc",
                Map.of("id", accountId), (row, index) -> bill(row));
    }

    Map<Long, CardInfoResponse> details(List<Account> accounts, Map<Long, BigDecimal> balances) {
        var cards = accounts.stream().filter(Account::isCard).toList();
        if (cards.isEmpty()) return Map.of();
        LocalDate today = LocalDate.now(Money.INDIA);
        var bills = new HashMap<Long, CardBillResponse>();
        jdbc.query("""
                select distinct on (account_id) * from card_bill
                where account_id in (:ids) order by account_id, cycle desc
                """, Map.of("ids", cards.stream().map(Account::getId).toList()), row -> {
            bills.put(row.getLong("account_id"), bill(row));
        });
        for (Account a : cards) {
            CardBillResponse bill = bills.get(a.getId());
            if (a.getStatementDay() != null) {
                LocalDate last = CardCycle.of(a.getStatementDay(), 1, today).lastStatement();
                // Keep an actual statement for this billing month even if the bank issued it early.
                if (bill == null || YearMonth.from(bill.date()).isBefore(YearMonth.from(last)))
                    bill = new CardBillResponse(last, null, null, null, "Estimated");
            }
            if (bill != null) bills.put(a.getId(), bill);
        }
        Map<Long, BigDecimal> spent = new HashMap<>(), credits = new HashMap<>(), movement = new HashMap<>();
        if (!bills.isEmpty()) {
            LocalDate earliest = bills.values().stream().map(CardBillResponse::date).min(LocalDate::compareTo).orElseThrow();
            jdbc.query("""
                    select t.account_id, (t.occurred_at at time zone :zone)::date, t.direction, t.source='ADJUSTMENT',
                           sum(t.amount) from txn t join account a on a.id=t.account_id
                    where t.account_id in (:ids) and t.occurred_at >= :start and t.occurred_at >= a.opening_date
                    group by 1,2,3,4
                    """, Map.of("zone", Money.INDIA.getId(), "ids", bills.keySet(),
                    "start", earliest.plusDays(1).atStartOfDay(Money.INDIA).toOffsetDateTime()), rs -> {
                long id = rs.getLong(1);
                if (!rs.getDate(2).toLocalDate().isAfter(bills.get(id).date())) return;
                boolean debit = "DEBIT".equals(rs.getString(3));
                BigDecimal amount = rs.getBigDecimal(5);
                movement.merge(id, debit ? amount : amount.negate(), BigDecimal::add);
                if (rs.getBoolean(4)) return; // adjustments affect outstanding but are neither purchases nor payments
                (debit ? spent : credits).merge(id, amount, BigDecimal::add);
            });
        }
        Map<Long, CardInfoResponse> result = new HashMap<>();
        for (Account a : cards) {
            Long id = a.getId();
            result.put(id, info(a, today, balances.get(id), bills.get(id), Money.nz(spent.get(id)),
                    Money.nz(credits.get(id)), Money.nz(movement.get(id))));
        }
        return result;
    }

    private CardInfoResponse info(Account a, LocalDate today, BigDecimal balance, CardBillResponse bill,
                                  BigDecimal spent, BigDecimal credits, BigDecimal movement) {
        BigDecimal limit = a.getCreditLimit();
        BigDecimal available = limit == null ? null : limit.subtract(balance);
        BigDecimal util = limit == null || limit.signum() == 0 ? null
                : balance.multiply(BigDecimal.valueOf(100)).divide(limit, 1, RoundingMode.HALF_UP);
        LocalDate last = bill == null ? null : bill.date();
        LocalDate next = a.getStatementDay() == null ? null : CardCycle.of(a.getStatementDay(), 1, today).nextStatement();
        LocalDate due = bill == null ? null : bill.due();
        if (due == null && last != null && a.getDueDay() != null) due = CardCycle.dueAfter(last, a.getDueDay());
        BigDecimal total = bill == null ? null : bill.total();
        boolean complete = last != null && a.getOpeningDate().isBefore(last.plusDays(1).atStartOfDay(Money.INDIA).toInstant());
        if (total == null && complete) total = balance.subtract(movement).max(BigDecimal.ZERO);
        BigDecimal remaining = total == null ? null : total.subtract(credits).max(BigDecimal.ZERO);
        return new CardInfoResponse(limit, balance, available, util, last, next, due,
                due == null ? 0 : ChronoUnit.DAYS.between(today, due), last == null ? null : spent,
                last == null ? null : credits, total, remaining, bill == null ? null : bill.minimum(),
                total == null ? null : bill.source());
    }
}
