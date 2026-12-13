package com.hisaab.reports.service;

import com.hisaab.reports.dto.NetWorthPointResponse;
import com.hisaab.common.util.Money;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.*;

/**
 * Store daily observations. Reconstruct earlier days and missing liabilities on read, so that
 * backdated corrections update estimates without rewriting completed snapshots.
 */
@Service
public class NetWorthService {
    private static final Logger log = LoggerFactory.getLogger(NetWorthService.class);

    private final NamedParameterJdbcTemplate jdbc;
    private final TotalsService totals;

    public NetWorthService(NamedParameterJdbcTemplate jdbc, TotalsService totals) {
        this.jdbc = jdbc;
        this.totals = totals;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void atStartup() {
        snapshotQuietly();
    }

    @Scheduled(cron = "0 55 23 * * *")   // just before your midnight (TZ)
    public void nightly() {
        snapshotQuietly();
    }

    private void snapshotQuietly() {
        try {
            snapshot();
            log.debug("Net worth snapshot taken");
        } catch (RuntimeException e) {
            log.warn("Net worth snapshot failed: {}", e.toString());
        }
    }

    public void snapshot() {
        var point = today();
        jdbc.update("""
                insert into networth_snapshot (day, cash, card_dues, investments, receivable, payable, net_worth, estimated)
                values (:day, :cash, :cardDues, :investments, :receivable, :payable, :netWorth, false)
                on conflict (day) do update set cash = excluded.cash, card_dues = excluded.card_dues,
                    investments = excluded.investments, receivable = excluded.receivable, payable = excluded.payable,
                    net_worth = excluded.net_worth, estimated = false
                """, new org.springframework.jdbc.core.namedparam.BeanPropertySqlParameterSource(point));
    }

    private NetWorthPointResponse today() {
        var t = totals.now();
        return NetWorthPointResponse.of(LocalDate.now(Money.ZONE), t.cash(), t.cardOutstanding(),
                t.investments(), t.receivable(), t.payable(), false);
    }

    /** Daily changes to what each person owes. Negative balances are my liabilities. */
    private Map<LocalDate, Map<Long, BigDecimal>> obligations(LocalDate from, LocalDate until) {
        Map<LocalDate, Map<Long, BigDecimal>> changes = new HashMap<>();
        jdbc.query("""
                select greatest(:start, (at_time at time zone current_setting('TimeZone'))::date) d, person_id, sum(amount) amount
                from (
                    select t.occurred_at at_time, s.person_id, s.amount from split_share s join txn t on t.id=s.txn_id
                    union all select occurred_at, paid_by_person_id, -amount from txn where paid_by_person_id is not null
                    union all select settled_at, person_id, case when direction='IN' then -amount else amount end
                        from settlement where status='CONFIRMED'
                ) movements where at_time < :endTime group by 1, 2
                """, new MapSqlParameterSource("start", from).addValue("endTime", until.atStartOfDay(Money.ZONE).toOffsetDateTime()), rs -> {
            changes.computeIfAbsent(rs.getDate("d").toLocalDate(), k -> new HashMap<>())
                    .put(rs.getLong("person_id"), rs.getBigDecimal("amount"));
        });
        return changes;
    }

    @Transactional(readOnly = true)
    public List<NetWorthPointResponse> series(LocalDate from) {
        return series(from, LocalDate.now(Money.ZONE).plusDays(1));
    }

    /** Include the last recorded balance before the year, even if some snapshots are missing. */
    @Transactional(readOnly = true)
    public List<NetWorthPointResponse> forReview(LocalDate start, LocalDate until) {
        var previous = jdbc.queryForObject("select max(day) from networth_snapshot where not estimated and day < :start",
                new MapSqlParameterSource("start", start), LocalDate.class);
        return series(previous == null ? start.minusDays(1) : previous, until);
    }

    private List<NetWorthPointResponse> series(LocalDate from, LocalDate until) {
        var live = today();
        var stored = jdbc.query("""
                select * from networth_snapshot where not estimated and day < :today
                and ((day >= :start and day < :until)
                     or day = (select min(day) from networth_snapshot where not estimated))
                order by day
                """, new MapSqlParameterSource("today", live.day()).addValue("start", from).addValue("until", until), (rs, i) ->
                new NetWorthPointResponse(rs.getDate("day").toLocalDate(), rs.getBigDecimal("net_worth"),
                        rs.getBigDecimal("cash"), rs.getBigDecimal("card_dues"), rs.getBigDecimal("investments"),
                        rs.getBigDecimal("receivable"), rs.getBigDecimal("payable"), false));
        var result = new ArrayList<NetWorthPointResponse>();
        var earliest = stored.isEmpty() ? live : stored.getFirst();
        Map<Long, BigDecimal> people = new HashMap<>();
        var history = new TreeMap<LocalDate, NetWorthPointResponse>();
        stored.stream().filter(p -> !p.day().isBefore(from) && p.day().isBefore(until))
                .forEach(point -> history.put(point.day(), point));
        if (from.isBefore(earliest.day())) rebuildHistory(earliest, history, from, until);
        var changes = new TreeMap<LocalDate, Map<Long, BigDecimal>>();
        if (history.values().stream().anyMatch(point -> point.payable() == null)) {
            changes.putAll(obligations(from, until));
        }
        for (var point : history.values()) {
            if (point.payable() != null) {
                result.add(point);
                continue;
            }
            while (!changes.isEmpty() && !changes.firstKey().isAfter(point.day())) {
                changes.pollFirstEntry().getValue().forEach((id, amount) -> people.merge(id, amount, BigDecimal::add));
            }
            BigDecimal owed = BigDecimal.ZERO, payable = BigDecimal.ZERO;
            for (BigDecimal amount : people.values()) {
                if (amount.signum() > 0) owed = owed.add(amount);
                else payable = payable.subtract(amount);
            }
            result.add(NetWorthPointResponse.of(point.day(), point.cash(), point.cardDues(), point.investments(),
                    owed, payable, true));
        }
        if (!live.day().isBefore(from) && live.day().isBefore(until)) result.add(live);
        return result;
    }

    private void rebuildHistory(NetWorthPointResponse earliest, Map<LocalDate, NetWorthPointResponse> history,
                                LocalDate from, LocalDate end) {
        LocalDate until = earliest.day().isBefore(end) ? earliest.day() : end;
        List<Map<String, Object>> accts = jdbc.queryForList(
                "select id, type, opening_balance, (opening_date at time zone current_setting('TimeZone'))::date start, opening_date from account where not archived",
                new MapSqlParameterSource());
        if (accts.isEmpty()) return;
        LocalDate first = accts.stream().map(a -> ((Date) a.get("start")).toLocalDate()).min(Comparator.naturalOrder()).orElse(until);

        // Fold all earlier movement into the first requested day to keep its opening balance.
        if (first.isBefore(from)) first = from;
        Map<Long, Map<LocalDate, BigDecimal>> nets = new HashMap<>();
        jdbc.query("""
                select t.account_id, greatest(:start, (t.occurred_at at time zone current_setting('TimeZone'))::date) d,
                       sum(case when t.direction = 'CREDIT' then t.amount else -t.amount end) net
                from txn t join account a on a.id = t.account_id
                where not a.archived and t.occurred_at >= a.opening_date and t.occurred_at < :endTime group by 1, 2
                """, new MapSqlParameterSource("start", first).addValue("endTime", until.atStartOfDay(Money.ZONE).toOffsetDateTime()), rs -> {
            nets.computeIfAbsent(rs.getLong("account_id"), k -> new HashMap<>()).put(rs.getDate("d").toLocalDate(), rs.getBigDecimal("net"));
        });

        Map<Long, BigDecimal> running = new HashMap<>();
        for (LocalDate date = first; date.isBefore(until); date = date.plusDays(1)) {
            BigDecimal cash = BigDecimal.ZERO, dues = BigDecimal.ZERO;
            for (var a : accts) {
                long id = ((Number) a.get("id")).longValue();
                LocalDate start = ((Date) a.get("start")).toLocalDate();
                if (date.isBefore(start)) continue;
                BigDecimal bal = running.getOrDefault(id, BigDecimal.ZERO)
                        .add(nets.getOrDefault(id, Map.of()).getOrDefault(date, BigDecimal.ZERO));
                running.put(id, bal);
                BigDecimal opening = (BigDecimal) a.get("opening_balance");
                if ("CREDIT_CARD".equals(a.get("type"))) dues = dues.add(opening.subtract(bal));
                else cash = cash.add(opening.add(bal));
            }
            history.put(date, new NetWorthPointResponse(date, null, cash, dues, earliest.investments(), null, null, true));
        }
    }
}
