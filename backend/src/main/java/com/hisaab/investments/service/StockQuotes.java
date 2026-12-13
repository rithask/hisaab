package com.hisaab.investments.service;

import jakarta.annotation.PreDestroy;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/** Only symbols cross thread boundaries. JPA entities stay on the calling thread. */
@Service
class StockQuotes {
    private final PriceService prices;
    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private final Map<String, CompletableFuture<Optional<PriceService.Quote>>> pending = new ConcurrentHashMap<>();

    StockQuotes(PriceService prices) {
        this.prices = prices;
    }

    CompletableFuture<Optional<PriceService.Quote>> request(String symbol) {
        var result = pending.computeIfAbsent(symbol, key -> CompletableFuture.supplyAsync(() -> prices.quote(key), workers));
        result.whenComplete((value, error) -> pending.remove(symbol, result));
        return result;
    }

    Map<String, Optional<PriceService.Quote>> fetch(Collection<String> symbols) {
        var requests = symbols.stream().distinct().collect(Collectors.toMap(Function.identity(), this::request));
        return requests.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().join()));
    }

    @PreDestroy
    void close() {
        workers.close();
    }
}
