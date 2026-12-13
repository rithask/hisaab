package com.hisaab.reports.dto;

import com.hisaab.budgets.dto.BudgetResponse;
import com.hisaab.categories.dto.CategoryResponse;
import com.hisaab.transactions.dto.TransactionResponse;
import com.hisaab.watch.dto.CardPaymentSuggestionResponse;
import com.hisaab.watch.dto.SubscriptionAlertResponse;
import com.hisaab.watch.dto.UnusualOverviewResponse;
import java.util.List;

public record HomeReviewResponse(List<TransactionResponse> uncategorized, List<CategoryResponse> categories,
                                 UnusualOverviewResponse unusual, List<SubscriptionAlertResponse> alerts,
                                 List<BudgetResponse> overBudget, List<CardPaymentSuggestionResponse> cardPayments) {}
