package com.hisaab.reports.service;

import com.hisaab.reports.dto.CategoryTotalResponse;
import com.hisaab.reports.dto.DayTotalResponse;
import com.hisaab.reports.dto.MerchantTotalResponse;
import com.hisaab.reports.dto.MonthTotalResponse;
import com.hisaab.reports.dto.PeriodTotalsResponse;
import com.hisaab.reports.dto.ReportResponse;
import com.hisaab.common.model.Direction;
import com.hisaab.common.util.Money;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.Duration;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Where money goes and comes from. Transfers are excluded; split bills only count my share (and what a friend paid
 * for me counts as my share of it, with no account); paying a friend back isn't spending again; money people
 * paid me back (confirmed settlements) isn't counted as income.
 */
@Service
public class ReportService {
    private final NamedParameterJdbcTemplate jdbc;

    public ReportService(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** My effective amount per transaction: debits net of others' shares, credits net of repayments. */
    public static final String EFFECTIVE = """
            with eff as (
              select t.id, t.direction, t.occurred_at, t.category_id, t.account_id, t.counterparty,
                     case when t.direction = 'DEBIT'
                          then t.amount - coalesce((select sum(s.amount) from split_share s where s.txn_id = t.id), 0)
                                        - coalesce((select sum(st.amount) from settlement st
                                                    where st.txn_id = t.id and st.status = 'CONFIRMED' and st.direction = 'OUT'), 0)
                          else t.amount - coalesce((select sum(st.amount) from settlement st
                                                    where st.txn_id = t.id and st.status = 'CONFIRMED' and st.direction = 'IN'), 0)
                     end as amt
              from txn t
              where t.transfer = false and t.occurred_at >= :from and t.occurred_at < :to
            )
            """;

    // Group each source independently so multiple repayments never multiply split shares.
    private static final String GROUPED = """
            with shares as (
              select txn_id, sum(amount) amount from split_share group by txn_id
            ), repaid as (
              select txn_id, sum(amount) filter (where direction = 'IN') incoming,
                     sum(amount) filter (where direction = 'OUT') outgoing
              from settlement where status = 'CONFIRMED' group by txn_id
            ), eff as (
              select t.id, t.direction, t.occurred_at, t.category_id, t.account_id, t.counterparty,
                     case when t.direction = 'DEBIT'
                          then t.amount - coalesce(s.amount, 0) - coalesce(r.outgoing, 0)
                          else t.amount - coalesce(r.incoming, 0) end as amt
              from txn t left join shares s on s.txn_id = t.id left join repaid r on r.txn_id = t.id
              where not t.transfer and t.occurred_at >= :from and t.occurred_at < :to
            )
            """;

    // Short periods benefit from indexed lookups. For long reports avoid two probes per row.
    static String effective(Instant from, Instant to) {
        return Duration.between(from, to).toDays() >= 180 ? GROUPED : EFFECTIVE;
    }

    private static String effective(MapSqlParameterSource period) {
        return effective(((Timestamp) period.getValue("from")).toInstant(), ((Timestamp) period.getValue("to")).toInstant());
    }

    /**
     * The same rule as {@link #EFFECTIVE} for one transaction: money out less others' shares and what I paid back
     * to someone, money in less what was paid back to me. Never below zero.
     */
    public static BigDecimal myAmount(Direction direction, BigDecimal amount, BigDecimal shared,
                                      BigDecimal repaidToMe, BigDecimal iRepaid) {
        BigDecimal m = direction == Direction.DEBIT ? amount.subtract(shared).subtract(iRepaid)
                : amount.subtract(repaidToMe);
        return m.signum() < 0 ? BigDecimal.ZERO.setScale(2) : m;
    }

    public PeriodTotalsResponse totals(Instant from, Instant to) {
        var p = new MapSqlParameterSource().addValue("from", Timestamp.from(from)).addValue("to", Timestamp.from(to));
        BigDecimal income = BigDecimal.ZERO, expense = BigDecimal.ZERO;
        for (var row : jdbc.queryForList(effective(from, to) + "select direction, coalesce(sum(amt),0) total from eff group by direction", p)) {
            if ("DEBIT".equals(row.get("direction"))) expense = (BigDecimal) row.get("total");
            else income = (BigDecimal) row.get("total");
        }
        return new PeriodTotalsResponse(income, expense);
    }

    public ReportResponse report(Instant from, Instant to) {
        var totals = totals(from, to);
        var p = new MapSqlParameterSource().addValue("from", Timestamp.from(from)).addValue("to", Timestamp.from(to));
        return new ReportResponse(from, to, totals.income(), totals.expense(),
                byCategory(p, "DEBIT"), byCategory(p, "CREDIT"),
                merchants(p, "DEBIT"), merchants(p, "CREDIT"), daily(p));
    }

    List<CategoryTotalResponse> spendingCategories(Instant from, Instant to) {
        var p = new MapSqlParameterSource().addValue("from", Timestamp.from(from)).addValue("to", Timestamp.from(to));
        return byCategory(p, "DEBIT");
    }

    private List<CategoryTotalResponse> byCategory(MapSqlParameterSource p, String dir) {
        return jdbc.query(effective(p) + """
                        select c.id, coalesce(c.name, 'No category') name, coalesce(c.color, '#94a3b8') color,
                               sum(e.amt) total, count(*) cnt
                        from eff e left join category c on c.id = e.category_id
                        where e.direction = :dir and e.amt > 0
                        group by c.id, c.name, c.color order by total desc
                        """, new MapSqlParameterSource(p.getValues()).addValue("dir", dir),
                (rs, i) -> new CategoryTotalResponse((Long) rs.getObject("id"), rs.getString("name"), rs.getString("color"),
                        rs.getBigDecimal("total"), rs.getLong("cnt")));
    }

    private List<MerchantTotalResponse> merchants(MapSqlParameterSource p, String dir) {
        return jdbc.query(effective(p) + """
                        select coalesce(e.counterparty, 'Unknown') name, sum(e.amt) total, count(*) cnt
                        from eff e where e.direction = :dir and e.amt > 0
                        group by 1 order by total desc limit 8
                        """, new MapSqlParameterSource(p.getValues()).addValue("dir", dir),
                (rs, i) -> new MerchantTotalResponse(rs.getString("name"), rs.getBigDecimal("total"), rs.getLong("cnt")));
    }

    private List<DayTotalResponse> daily(MapSqlParameterSource p) {
        return jdbc.query(effective(p) + """
                        select (e.occurred_at at time zone current_setting('TimeZone'))::date d,
                               coalesce(sum(case when e.direction = 'DEBIT' then e.amt end), 0) expense,
                               coalesce(sum(case when e.direction = 'CREDIT' then e.amt end), 0) income
                        from eff e group by 1 order by 1
                        """, p,
                (rs, i) -> new DayTotalResponse(rs.getDate("d").toLocalDate(), rs.getBigDecimal("expense"), rs.getBigDecimal("income")));
    }

    public List<MonthTotalResponse> monthly(int months) {
        return monthly(YearMonth.now(Money.ZONE), months);
    }

    /** Income and spending for each of the {@code months} months ending with {@code until}. */
    public List<MonthTotalResponse> monthly(YearMonth until, int months) {
        YearMonth first = until.minusMonths(months - 1);
        Instant from = first.atDay(1).atStartOfDay(Money.ZONE).toInstant();
        Instant to = until.plusMonths(1).atDay(1).atStartOfDay(Money.ZONE).toInstant();
        var p = new MapSqlParameterSource().addValue("from", Timestamp.from(from)).addValue("to", Timestamp.from(to));
        // one query for all the months, grouped by calendar month in the app's zone (the session's TimeZone)
        Map<String, BigDecimal[]> byMonth = new HashMap<>();
        for (var row : jdbc.queryForList(effective(from, to) + """
                select to_char(occurred_at at time zone current_setting('TimeZone'), 'YYYY-MM') ym, direction, coalesce(sum(amt), 0) total
                from eff group by 1, 2
                """, p)) {
            BigDecimal[] v = byMonth.computeIfAbsent((String) row.get("ym"), k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            if ("DEBIT".equals(row.get("direction"))) v[0] = (BigDecimal) row.get("total");
            else v[1] = (BigDecimal) row.get("total");
        }
        List<MonthTotalResponse> out = new ArrayList<>();
        for (YearMonth ym = first; !ym.isAfter(until); ym = ym.plusMonths(1)) {
            BigDecimal[] v = byMonth.getOrDefault(ym.toString(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            out.add(new MonthTotalResponse(ym.toString(), v[0], v[1]));
        }
        return out;
    }
}
