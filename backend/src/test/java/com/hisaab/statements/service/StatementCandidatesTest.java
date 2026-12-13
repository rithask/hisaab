package com.hisaab.statements.service;

import com.hisaab.common.model.Direction;
import com.hisaab.statements.model.StatementImportLine;
import com.hisaab.transactions.model.Transaction;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class StatementCandidatesTest {
    @Test
    void preservesEstimateAndPreviousMatchesOnceInOriginalOrder() {
        var line = new StatementImportLine();
        line.setAmount(new BigDecimal("10.00"));
        line.setDirection(Direction.DEBIT);
        var exact = transaction(1L, "10");
        var estimate = transaction(2L, "11");
        estimate.setAmountEstimated(true);
        var edited = transaction(3L, "12");
        edited.setDirection(Direction.CREDIT);
        var index = new StatementCandidates(List.of(estimate, edited, exact, transaction(4L, "99")),
                Map.of(1L, List.of(line), 3L, List.of(line)));
        assertThat(index.forLine(line)).containsExactly(estimate, edited, exact);
    }

    private Transaction transaction(long id, String amount) {
        var txn = new Transaction();
        txn.setId(id);
        txn.setDirection(Direction.DEBIT);
        txn.setAmount(new BigDecimal(amount));
        return txn;
    }
}
