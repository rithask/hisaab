package com.hisaab.transactions.controller;

import com.hisaab.transactions.dto.CardPaymentMatchResponse;
import com.hisaab.transactions.dto.CardPaymentRequest;
import com.hisaab.transactions.service.RecordCardPaymentService;
import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/transactions/card-payment")
public class CardPaymentController {
    private final RecordCardPaymentService payments;

    public CardPaymentController(RecordCardPaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/review")
    public List<CardPaymentMatchResponse> review(@RequestBody CardPaymentRequest request) {
        return payments.review(request);
    }

    @PostMapping
    public void record(@RequestBody CardPaymentRequest request) {
        payments.record(request);
    }
}
