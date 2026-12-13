package com.hisaab.investments.service;

import com.hisaab.common.exception.BadRequestException;
import com.hisaab.investments.repository.HoldingRepository;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class HoldingsIT {
    @Autowired HoldingService service;
    @Autowired HoldingRepository holdings;

    private ByteArrayInputStream csv(String rows) {
        return new ByteArrayInputStream(("symbol,quantity,avg cost\n" + rows).getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void previewIsReadOnlyAndRemovalRequiresMatchingCleanPreview() throws Exception {
        String first = "EXAMPLE,2,100";
        String next = "SECOND,5,10";
        var initial = service.previewCsv(csv(first));
        assertThat(holdings.count()).isZero();
        service.importCsv(csv(first), false, initial.revision());
        var preview = service.previewCsv(csv(next));
        assertThat(preview.removed()).containsExactly("EXAMPLE");
        assertThat(preview.added()).containsExactly("SECOND");
        assertThat(holdings.count()).isOne();
        var stock = holdings.findAll().getFirst();
        var asOf = java.time.Instant.parse("2025-01-02T00:00:00Z");
        assertThat(holdings.updateQuote(stock.getId(), stock.getSymbol(), stock.getAssetType(), "NSE",
                java.math.BigDecimal.TEN, null, asOf, null)).isOne();
        assertThat(holdings.updateQuote(stock.getId(), stock.getSymbol(), stock.getAssetType(), "NSE",
                java.math.BigDecimal.ONE, null, asOf.minusSeconds(1), null)).isZero();
        service.importCsv(csv(next), true, preview.revision());
        assertThat(holdings.findAll()).extracting("symbol").containsExactly("SECOND");
        assertThatThrownBy(() -> service.importCsv(csv(next), true, preview.revision()))
                .isInstanceOf(BadRequestException.class);
        String invalid = first + "\nBROKEN,x,10";
        var partial = service.previewCsv(csv(invalid));
        assertThat(partial.skipped()).hasSize(1);
        assertThatThrownBy(() -> service.importCsv(csv(invalid), true, partial.revision()))
                .isInstanceOf(BadRequestException.class);
    }
}
