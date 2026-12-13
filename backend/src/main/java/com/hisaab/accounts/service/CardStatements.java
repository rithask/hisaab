package com.hisaab.accounts.service;

import com.hisaab.accounts.dto.CardInfoResponse;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.model.CardNotice;
import com.hisaab.accounts.util.CardCycle;
import com.hisaab.common.util.Money;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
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

    private record Bill(LocalDate date, BigDecimal total, LocalDate due, BigDecimal minimum, String source) {}

    Map<Long, CardInfoResponse> details(List<Account> accounts, Map<Long, BigDecimal> balances) {
        var cards = accounts.stream().filter(Account::isCard).toList();
        if (cards.isEmpty()) return Map.of();
        LocalDate today = LocalDate.now(Money.INDIA);
        var bills = new HashMap<Long, Bill>();
        jdbc.query("""
                select distinct on (account_id) account_id, period_to, closing_balance
                from statement_import where status='IMPORTED' and closing_balance is not null
                and period_to <= :today and account_id in (:ids)
                order by account_id, period_to desc, id desc
                """, Map.of("today", today, "ids", cards.stream().map(Account::getId).toList()), rs -> {
            bills.put(rs.getLong(1), new Bill(rs.getDate(2).toLocalDate(), rs.getBigDecimal(3), null, null, "Imported"));
        });
        for (Account a : cards) {
            Bill bill = choose(a, bills.get(a.getId()));
            if (a.getStatementDay() != null) {
                LocalDate last = CardCycle.of(a.getStatementDay(), 1, today).lastStatement();
                // Keep an actual statement for this billing month even if the bank issued it early.
                if (bill == null || YearMonth.from(bill.date()).isBefore(YearMonth.from(last)))
                    bill = new Bill(last, null, null, null, "Estimated");
            }
            if (bill != null) bills.put(a.getId(), bill);
        }
        Map<Long, BigDecimal> spent = new HashMap<>(), credits = new HashMap<>(), movement = new HashMap<>();
        if (!bills.isEmpty()) {
            LocalDate earliest = bills.values().stream().map(Bill::date).min(LocalDate::compareTo).orElseThrow();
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

    /** Use one opening bill per cycle. A notice can fill missing dates on a matching PDF, never add to it. */
    private static Bill choose(Account a, Bill imported) {
        CardNotice notice = a.getNotice();
        Bill bill = imported;
        if (notice != null) {
            if (imported == null || YearMonth.from(notice.noticeDate()).isAfter(YearMonth.from(imported.date()))) {
                bill = new Bill(notice.noticeDate(), notice.noticeAmount(), notice.noticeDue(), notice.noticeMinimum(), "Notified");
            } else if (notice.noticeDate().equals(imported.date()) && notice.noticeAmount().compareTo(imported.total()) == 0) {
                bill = new Bill(imported.date(), imported.total(), notice.noticeDue(), notice.noticeMinimum(), imported.source());
            }
        }
        if (a.getBillDate() != null && (bill == null || !YearMonth.from(a.getBillDate()).isBefore(YearMonth.from(bill.date()))))
            return new Bill(a.getBillDate(), a.getBillAmount(), a.getBillDue(), a.getBillMinimum(), "Confirmed");
        return bill;
    }

    private CardInfoResponse info(Account a, LocalDate today, BigDecimal balance, Bill bill,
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
