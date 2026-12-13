package com.hisaab.transactions.dto;

import java.util.List;

public record ActivitySliceResponse(List<TransactionResponse> items, int page, int size, boolean hasMore) {}
