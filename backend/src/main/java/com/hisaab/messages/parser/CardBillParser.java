package com.hisaab.messages.parser;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.Locale;
import java.util.regex.Pattern;

/** A billed total is a snapshot. Never interpret a minimum, available credit or remaining balance as that total. */
public final class CardBillParser {
    private CardBillParser() {}

    public record Notice(String last4, LocalDate statement, LocalDate due, BigDecimal amount, BigDecimal minimum) {}

    private static final String SEP = "\\s*(?:is\\s+)?(?:[:=]|-(?=\\s|rs|inr|₹))?\\s*";
    private static final String DATE = "(\\d{1,2}[-/ .](?:\\d{1,2}|[a-z]{3,9})[,]?[-/ .](?:\\d{4}|\\d{2})|\\d{4}-\\d{2}-\\d{2})\\b";
    private static final String MONEY = "(?:(?:rs\\.?|inr|₹)\\s*)?([0-9]{1,12}(?:,[0-9]{2,3}){0,5}(?:\\.\\d{1,2})?)(?!\\d|[.,]\\d|\\s*cr\\b)";
    private static final Pattern CARD = Pattern.compile("\\b(?:card|cc)\\b(?:\\s*(?:no\\.?|number|ending(?: in| with)?))?[x*•.:#\\s-]{0,32}(\\d{4})\\b");
    private static final Pattern BILL = Pattern.compile("\\b(?:statement|bill|total (?:amount |amt\\.? )?due|tad|payment due date)\\b");
    private static final Pattern PAYMENT = Pattern.compile("\\b(?:otp|one time password|debited|credited|spent|paid|purchase at|payment (?:of .{1,60}? )?(?:has been |was )?(?:received|successful|processed)|received (?:your )?payment)\\b");
    private static final Pattern TOTAL = Pattern.compile("\\b(?:total (?:amount |payment |amt\\.? )?due|total due amount|tad|statement (?:balance|amount)|bill (?:amount|of))\\b(?: \\(tad\\))?" + SEP + MONEY);
    private static final Pattern MIN = Pattern.compile("\\b(?:min(?:imum)?\\.? (?:amount |amt\\.? )?due|mad)\\b(?: \\(mad\\))?" + SEP + MONEY);
    private static final Pattern STATEMENT = Pattern.compile("\\b(?:statement|bill)(?: date| dated| (?:has been |is )?generated on| as on)\\b" + SEP + DATE);
    private static final Pattern DUE = Pattern.compile("\\b(?:due date|due (?:on or before|on|by)|pay (?:by|on or before)|payment due)\\b" + SEP + DATE);

    // Common footer instructions are not confirmations that a payment occurred.
    private static final Pattern INSTRUCTIONS = Pattern.compile(
            "\\b(?:if (?:you (?:have )?)?(?:already )?paid|will be (?:auto[- ]?)?debited)\\b");

    public static boolean looksLikeBill(String text) {
        return (text.contains("card") || text.contains("cc ")) && BILL.matcher(text).find()
                && !text.contains("debit card") && !PAYMENT.matcher(INSTRUCTIONS.matcher(text).replaceAll("")).find();
    }

    /** The caller can infer an omitted statement date from a configured billing cycle only. */
    public static Notice parse(String text) {
        String digits = unique(CARD, text);
        BigDecimal amount = amount(unique(TOTAL, text));
        String min = unique(MIN, text);
        BigDecimal minimum = amount(min);
        String printed = unique(STATEMENT, text);
        LocalDate statement = date(printed);
        LocalDate due = date(unique(DUE, text));
        if (text.contains("remaining statement balance") || text.contains("remaining bill amount")
                || text.contains("remaining total amount due") || text.contains("remaining total due")) return null;
        if (printed == null && (text.contains("statement date") || text.contains("bill date"))) return null;
        if (digits == null || digits.isEmpty() || amount == null || due == null
                || (min != null && (minimum == null || minimum.compareTo(amount) > 0))
                || (printed != null && (statement == null || !statement.isBefore(due)))) return null;
        return new Notice(digits, statement, due, amount, minimum);
    }

    // Missing optional fields are fine. Conflicting values, including two different cards, need review.
    private static String unique(Pattern pattern, String text) {
        var matcher = pattern.matcher(text);
        if (!matcher.find()) return null;
        String value = matcher.group(1);
        while (matcher.find()) if (!value.equals(matcher.group(1))) return "";
        return value;
    }

    private static BigDecimal amount(String value) {
        if (value == null || value.length() > 20 || !value.matches("(?:\\d{1,12}|\\d{1,3}(?:,\\d{2})*,\\d{3}|\\d{1,3}(?:,\\d{3})+)(?:\\.\\d{1,2})?")) return null;
        BigDecimal result = new BigDecimal(value.replace(",", ""));
        return result.precision() - result.scale() <= 12 ? result : null;
    }

    private static LocalDate date(String value) {
        if (value == null || value.isEmpty()) return null;
        try {
            if (value.matches("\\d{4}-.*")) return LocalDate.parse(value);
            String[] parts = value.replace(",", "").split("[-/ .]");
            int year = Integer.parseInt(parts[2]) + (parts[2].length() == 2 ? 2000 : 0);
            int month = 0;
            if (Character.isDigit(parts[1].charAt(0))) month = Integer.parseInt(parts[1]);
            else {
                for (Month m : Month.values()) {
                    if (m.name().equalsIgnoreCase(parts[1]) || m.getDisplayName(TextStyle.SHORT, Locale.ENGLISH).equalsIgnoreCase(parts[1])) {
                        month = m.getValue();
                        break;
                    }
                }
            }
            return LocalDate.of(year, month, Integer.parseInt(parts[0]));
        } catch (DateTimeException invalid) {
            return null;
        }
    }
}
