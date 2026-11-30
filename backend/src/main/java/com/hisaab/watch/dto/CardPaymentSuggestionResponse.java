package com.hisaab.watch.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A payment from a bank account that looks like a card's bill, though the card never reported it.
 *
 * @param txnId    the payment, from {@code from}
 * @param payee    who the bank said it went to, when it said
 * @param cardId   the card it looks like it paid
 */
public record CardPaymentSuggestionResponse(long txnId, BigDecimal amount, Instant occurredAt, String from, String payee,
                                            long cardId, String card) {}
