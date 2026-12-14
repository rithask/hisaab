package com.hisaab.investments.service;

import com.hisaab.common.exception.BadRequestException;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;

import java.io.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Parse once per request, without touching managed entities or contacting price feeds. */
record HoldingsCsv(Map<String, Stock> rows, List<String> skipped) {
    record Stock(BigDecimal quantity, BigDecimal average) {}

    static HoldingsCsv read(InputStream in) throws IOException {
        Reader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        CSVFormat fmt = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true)
                .setIgnoreEmptyLines(true).setTrim(true).setAllowMissingColumnNames(true).build();
        Map<String, Stock> rows = new TreeMap<>();
        List<String> skipped = new ArrayList<>();
        try (CSVParser parser = CSVParser.parse(reader, fmt)) {
            Map<String, Integer> header = new HashMap<>();
            parser.getHeaderMap().forEach((k, v) -> header.put(k.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", ""), v));
            Integer sym = col(header, "instrument", "symbol", "tradingsymbol", "stock");
            Integer qty = col(header, "qty", "quantity", "quantityavailable", "netqty");
            Integer avg = col(header, "avgcost", "averageprice", "avgprice", "buyavg", "averagecost");
            if (sym == null || qty == null || avg == null) {
                throw new BadRequestException("Couldn't find symbol/quantity/average price columns. Found: "
                        + parser.getHeaderNames());
            }
            for (CSVRecord r : parser) {
                try {
                    String symbol = r.get(sym).replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
                    if (symbol.isEmpty() || symbol.equals("TOTAL")) continue;
                    var quantity = num(r.get(qty));
                    var average = num(r.get(avg));
                    if (quantity.setScale(4, java.math.RoundingMode.HALF_UP).signum() <= 0 || average.signum() < 0) {
                        skipped.add("Row " + r.getRecordNumber() + " has an invalid quantity or cost");
                    } else if (rows.putIfAbsent(symbol, new Stock(quantity, average)) != null) {
                        skipped.add("Duplicate " + symbol);
                    }
                } catch (IllegalArgumentException | IndexOutOfBoundsException e) {
                    skipped.add("Check quantity and cost on row " + r.getRecordNumber());
                }
            }
        } catch (UncheckedIOException e) {
            throw new BadRequestException("Check the CSV format and try again.");
        }
        if (rows.isEmpty()) throw new BadRequestException("No valid stocks found in the CSV.");
        return new HoldingsCsv(rows, skipped);
    }

    private static Integer col(Map<String, Integer> header, String... names) {
        for (String n : names) if (header.containsKey(n)) return header.get(n);
        return null;
    }

    private static BigDecimal num(String s) {
        return new BigDecimal(s.replace(",", "").replace("₹", "").trim());
    }
}
