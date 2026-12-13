package com.hisaab.statements.service;

import com.hisaab.common.model.Direction;
import com.hisaab.statements.model.StatementImportLine;
import com.hisaab.transactions.model.Transaction;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** Preserve original query order for equal scores. Previously linked rows still match after a manual edit. */
final class StatementCandidates {
    private record Key(Direction direction, BigDecimal amount) {
        Key {
            amount = amount.stripTrailingZeros();
        }
    }

    private final List<Transaction> transactions;
    private final Map<Key, List<Integer>> byAmount = new HashMap<>();
    private final List<Integer> estimated = new ArrayList<>();

    StatementCandidates(List<Transaction> transactions, Map<Long, List<StatementImportLine>> earlier) {
        this.transactions = transactions;
        for (int i = 0; i < transactions.size(); i++) {
            var txn = transactions.get(i);
            if (txn.isAmountEstimated()) estimated.add(i);
            add(new Key(txn.getDirection(), txn.getAmount()), i);
            for (var linked : earlier.getOrDefault(txn.getId(), List.of())) {
                add(new Key(linked.getDirection(), linked.getAmount()), i);
            }
        }
    }

    private void add(Key key, int index) {
        byAmount.computeIfAbsent(key, ignored -> new ArrayList<>()).add(index);
    }

    List<Transaction> forLine(StatementImportLine line) {
        var key = new Key(line.getDirection(), line.getAmount());
        var indexes = new TreeSet<>(byAmount.getOrDefault(key, List.of()));
        indexes.addAll(estimated);
        return indexes.stream().map(transactions::get).toList();
    }
}
