package com.hisaab.messages.reading;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.model.StatementTerms;
import com.hisaab.accounts.model.CardStatement;
import com.hisaab.accounts.repository.CardStatementRepository;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.accounts.util.CardCycle;
import com.hisaab.common.model.Institution;
import com.hisaab.common.util.Money;
import com.hisaab.messages.model.EmailStatus;
import com.hisaab.messages.parser.CardBillParser;
import com.hisaab.messages.parser.SmsParser;
import com.hisaab.messages.service.SenderTrust;
import com.hisaab.messages.service.SmsSenders;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Locale;

/** A standalone card statement supplies billing information only. Never send it on to RecordTransaction. */
@Component
class ReadCardBill implements ReadingStep {
    private final AccountRepository accounts;
    private final SenderTrust trust;
    private final SmsSenders senders;

    private final CardStatementRepository statements;

    ReadCardBill(AccountRepository accounts, SenderTrust trust, SmsSenders senders, CardStatementRepository statements) {
        this.statements = statements;
        this.accounts = accounts;
        this.trust = trust;
        this.senders = senders;
    }

    @Override
    public void apply(MessageReading r) {
        if (r.parsed != null || (r.sms() && r.raw.getBodyText() == null)) return;
        String text = (r.sms() ? r.raw.getBodyText() : r.content.haystack())
                .replace('\u00a0', ' ').replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        if (!CardBillParser.looksLikeBill(text)) return;
        r.raw.setParser("card-bill");
        Institution named = SmsParser.institution(null, text);
        Institution bank = r.sms() ? smsBank(r.raw.getSender(), named)
                : SenderTrust.bankOf(r.raw.getFromAddress()).orElse(named);
        if (!r.sms()) {
            var verdict = trust.judge(r.raw.getFromAddress(), r.raw.getSenderCheck(), bank);
            if (!verdict.ok()) {
                r.raw.setHold(verdict.hold());
                r.stop(EmailStatus.NEEDS_REVIEW, verdict.note());
                return;
            }
        }
        if (bank == Institution.OTHER || (named != Institution.OTHER && named != bank)) {
            r.stop(EmailStatus.NEEDS_REVIEW, "Couldn’t confirm the bank for this card bill. Check the original message.");
            return;
        }
        var notice = CardBillParser.parse(text);
        if (notice == null) {
            r.stop(EmailStatus.NEEDS_REVIEW, "Check the card, original bill amount and due date in Accounts & cards.");
            return;
        }
        var matches = accounts.findLockedByLast4AndArchivedFalse(notice.last4()).stream()
                .filter(a -> a.isCard() && a.getInstitution() == bank).toList();
        if (matches.size() != 1) {
            r.stop(EmailStatus.NEEDS_REVIEW, "Check the bank and last four digits in Accounts & cards, then try again.");
            return;
        }
        Account card = matches.getFirst();
        LocalDate received = r.raw.getReceivedAt().atZone(Money.INDIA).toLocalDate();
        LocalDate date = notice.statement();
        if (date == null && card.getStatementDay() != null) {
            date = CardCycle.of(card.getStatementDay(), notice.due().getDayOfMonth(), notice.due().minusDays(1)).lastStatement();
        }
        if (date == null || date.isAfter(received) || notice.due().isAfter(date.plusMonths(1))) {
            r.stop(EmailStatus.NEEDS_REVIEW, "Couldn’t confirm the billing cycle. Check the statement day in Accounts & cards.");
            return;
        }
        record(r, card, new StatementTerms(date, notice.due(), notice.amount(), notice.minimum()));
    }

    private Institution smsBank(String sender, Institution named) {
        Institution bank = SmsParser.institution(sender, "");
        return bank == Institution.OTHER ? senders.senderInstitution(sender).orElse(named) : bank;
    }

    private static String describe(StatementTerms notice) {
        String minimum = notice.minimumDue() == null ? "" : ", minimum ₹" + notice.minimumDue();
        return "₹" + notice.amount() + " due " + notice.dueDate() + minimum;
    }

    private void record(MessageReading r, Account card, StatementTerms next) {
        var latest = statements.findFirstByAccountIdAndConfirmedOrderByCycleDesc(card.getId(), false);
        var previous = latest.map(CardStatement::getTerms).orElse(null);
        var confirmed = statements.findFirstByAccountIdAndConfirmedOrderByCycleDesc(card.getId(), true);
        var cycle = YearMonth.from(next.statementDate());
        if (confirmed.isPresent() && !cycle.isAfter(YearMonth.from(confirmed.get().getTerms().statementDate()))) {
            r.stop(EmailStatus.STATEMENT, "Kept your confirmed statement. No payment recorded.");
            return;
        }
        if (previous != null && cycle.isBefore(YearMonth.from(previous.statementDate()))) {
            r.stop(EmailStatus.STATEMENT, "A newer statement is already available.");
            return;
        }
        if (previous != null && cycle.equals(YearMonth.from(previous.statementDate()))) {
            if (previous.conflictsWith(next)) {
                r.stop(EmailStatus.NEEDS_REVIEW, "Card bill mismatch. " + describe(previous)
                        + " on file. New alert " + describe(next) + ". Check the original statement.");
                return;
            }
            if (previous.minimumDue() == null && next.minimumDue() != null)
                latest.orElseThrow().record(next, r.raw.getId());
            r.stop(EmailStatus.STATEMENT, "Already covered by a statement. No payment recorded.");
            return;
        }
        var statement = new CardStatement(card.getId(), false);
        statement.record(next, r.raw.getId());
        statements.save(statement);
        r.stop(EmailStatus.STATEMENT, "Card bill received. Check Accounts & cards for the remaining due. No payment recorded.");
    }
}
