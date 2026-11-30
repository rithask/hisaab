package com.hisaab.transactions.dto;

/** The account of mine the money went to (or came from), for a transfer only one side of which was reported. */
public record TransferToRequest(Long accountId) {}
