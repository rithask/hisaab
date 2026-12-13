package com.hisaab.reports.service;

import com.hisaab.budgets.service.BudgetService;
import com.hisaab.categories.service.CategoryService;
import com.hisaab.common.util.Money;
import com.hisaab.reports.dto.HomeReviewResponse;
import com.hisaab.settings.model.Feature;
import com.hisaab.settings.service.FeatureService;
import com.hisaab.transactions.dto.ActivityFilter;
import com.hisaab.transactions.service.TransactionFacade;
import com.hisaab.watch.service.CardPaymentService;
import com.hisaab.watch.service.SubscriptionService;
import com.hisaab.watch.service.UnusualService;
import java.time.Instant;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.stereotype.Service;

/** Keep secondary checks independent of the balances shown first. */
@Service
public record HomeReviewService(TransactionFacade transactions, CategoryService categories, UnusualService unusual,
                                SubscriptionService subscriptions, CardPaymentService payments, BudgetService budgets,
                                FeatureService features) {
    public HomeReviewResponse review() {
        var filter = ActivityFilter.uncategorizedSince(Instant.now().minus(30, ChronoUnit.DAYS));
        var loose = transactions.list(filter, "newest", 0, 10, false).items();
        return new HomeReviewResponse(loose, loose.isEmpty() ? List.of() : categories.categories(),
                unusual.overview(), subscriptions.overview().alerts(),
                features.on(Feature.BUDGETS) ? budgets.month(YearMonth.now(Money.ZONE)).stream()
                        .filter(b -> "OVER".equals(b.status())).toList() : List.of(),
                payments.suggestions());
    }
}
