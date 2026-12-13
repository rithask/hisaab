package com.hisaab.investments.service;

import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class StockQuotesTest {
    @Test
    void limitsConcurrentLookupsAndSharesInflightRequest() throws Exception {
        var started = new CountDownLatch(4);
        var release = new CountDownLatch(1);
        var requests = new AtomicInteger();
        var prices = new PriceService(null) {
            @Override
            public Optional<Quote> quote(String symbol) {
                requests.incrementAndGet();
                started.countDown();
                try {
                    release.await();
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                }
                return Optional.empty();
            }
        };
        var quotes = new StockQuotes(prices);
        try {
            var first = quotes.request("A.NS");
            for (String symbol : new String[]{"B.NS", "C.NS", "D.NS", "E.NS"}) quotes.request(symbol);
            assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
            assertThat(quotes.request("A.NS")).isSameAs(first);
            assertThat(requests.get()).isEqualTo(4);
            release.countDown();
            assertThat(first.get(5, TimeUnit.SECONDS)).isEmpty();
        } finally {
            release.countDown();
            quotes.close();
        }
        assertThat(requests.get()).isEqualTo(5);
    }
}
