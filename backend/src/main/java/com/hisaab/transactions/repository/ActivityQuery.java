package com.hisaab.transactions.repository;

import com.hisaab.common.model.Direction;
import com.hisaab.people.model.Settlement;
import com.hisaab.people.model.SettlementStatus;
import com.hisaab.people.model.SplitShare;
import com.hisaab.transactions.dto.ActivityFilter;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.model.TransactionSource;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Repository;

/** Reuse the list predicate for the aggregate, including tag and text searches. */
@Repository
public class ActivityQuery {
    private final EntityManager entityManager;

    public ActivityQuery(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public record Totals(BigDecimal expense, BigDecimal income, Map<LocalDate, BigDecimal> dailyExpense) {}

    public Totals totals(Specification<Transaction> selection) {
        var builder = entityManager.getCriteriaBuilder();
        var query = builder.createTupleQuery();
        var transaction = query.from(Transaction.class);
        var day = builder.function("date", LocalDate.class, transaction.get("occurredAt"));
        var direction = transaction.<Direction>get("direction");
        var amount = personalAmount(transaction, query, builder);
        query.select(builder.tuple(day, direction, builder.sum(amount)))
                .where(selection.toPredicate(transaction, query, builder), builder.isFalse(transaction.get("transfer")))
                .groupBy(day, direction);

        Map<LocalDate, BigDecimal> dailyExpense = new HashMap<>();
        BigDecimal expense = BigDecimal.ZERO;
        BigDecimal income = BigDecimal.ZERO;
        for (var row : entityManager.createQuery(query).getResultList()) {
            BigDecimal total = row.get(2, BigDecimal.class);
            if (row.get(1) == Direction.DEBIT) {
                dailyExpense.put(row.get(0, LocalDate.class), total);
                expense = expense.add(total);
            } else {
                income = income.add(total);
            }
        }
        return new Totals(expense, income, dailyExpense);
    }

    // Same allocation rule as ReportService.EFFECTIVE. Separate sums avoid multiplying shares by repayments.
    private Expression<BigDecimal> personalAmount(Root<Transaction> root, CriteriaQuery<?> query, CriteriaBuilder cb) {
        var shared = query.subquery(BigDecimal.class);
        var share = shared.from(SplitShare.class);
        shared.select(cb.coalesce(cb.sum(share.<BigDecimal>get("amount")), BigDecimal.ZERO))
                .where(cb.equal(share.get("txn"), root));
        var repaid = query.subquery(BigDecimal.class);
        var payment = repaid.from(Settlement.class);
        repaid.select(cb.coalesce(cb.sum(payment.<BigDecimal>get("amount")), BigDecimal.ZERO))
                .where(cb.equal(payment.get("txn"), root), cb.equal(payment.get("status"), SettlementStatus.CONFIRMED));
        return cb.diff(cb.diff(root.<BigDecimal>get("amount"), shared), repaid);
    }

    public Specification<Transaction> matching(ActivityFilter filter) {
        return (root, query, cb) -> {
            List<Predicate> conditions = new ArrayList<>();
            if (filter.accountId() != null) conditions.add(cb.equal(root.get("account").get("id"), filter.accountId()));
            if (Boolean.TRUE.equals(filter.uncategorized())) {
                conditions.add(cb.isNull(root.get("category")));
            } else if (filter.categoryId() != null) {
                conditions.add(cb.equal(root.get("category").get("id"), filter.categoryId()));
            }
            if (filter.merchant() != null) {
                conditions.add(cb.equal(cb.coalesce(root.get("counterparty"), "Unknown"), filter.merchant()));
            }
            if (Boolean.TRUE.equals(filter.personal()) || Boolean.TRUE.equals(filter.uncategorized())) {
                conditions.add(cb.isFalse(root.get("transfer")));
                conditions.add(cb.gt(personalAmount(root, query, cb), BigDecimal.ZERO));
            }
            // Adjustments stay visible for review and undo even when account-to-account moves are hidden.
            if (!Boolean.TRUE.equals(filter.includeTransfers())) conditions.add(cb.or(cb.isFalse(root.get("transfer")),
                    cb.equal(root.get("source"), TransactionSource.ADJUSTMENT)));
            if (filter.direction() != null) conditions.add(cb.equal(root.get("direction"), filter.direction()));
            if (filter.from() != null) conditions.add(cb.greaterThanOrEqualTo(root.get("occurredAt"), filter.from()));
            if (filter.to() != null) conditions.add(cb.lessThan(root.get("occurredAt"), filter.to()));
            if (filter.tag() != null && !filter.tag().isBlank()) {
                var tagJoin = root.join("tags", JoinType.INNER);
                conditions.add(cb.equal(cb.lower(tagJoin.get("name")), filter.tag().toLowerCase(Locale.ROOT)));
            }
            if (filter.minAmount() != null) conditions.add(cb.greaterThanOrEqualTo(root.get("amount"), filter.minAmount()));
            if (filter.maxAmount() != null) conditions.add(cb.lessThanOrEqualTo(root.get("amount"), filter.maxAmount()));
            if (filter.q() != null && !filter.q().isBlank()) {
                String like = "%" + filter.q().toLowerCase(Locale.ROOT) + "%";
                conditions.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("counterparty"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("notes"), "")), like),
                        cb.like(cb.coalesce(root.get("referenceNo"), ""), like),
                        cb.like(cb.lower(cb.coalesce(root.join("paidBy", JoinType.LEFT).get("name"), "")), like)));
            }
            return cb.and(conditions.toArray(Predicate[]::new));
        };
    }
}
