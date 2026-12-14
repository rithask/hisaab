package com.hisaab.transactions.service;

import com.hisaab.accounts.service.AccountService;
import com.hisaab.categories.service.CategorizationService;
import com.hisaab.transactions.dto.ActivityFilter;
import com.hisaab.transactions.dto.ActivitySliceResponse;
import com.hisaab.transactions.dto.ActivityPageResponse;
import com.hisaab.transactions.repository.ActivityQuery;
import com.hisaab.transactions.repository.TransactionRepository;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.people.dto.ShareResponse;
import com.hisaab.people.model.SplitMethod;
import com.hisaab.people.repository.SplitShareRepository;
import com.hisaab.people.service.SplitService;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.dto.PaidByRequest;
import com.hisaab.transactions.dto.SplitRequest;
import com.hisaab.transactions.dto.SplitResponse;
import com.hisaab.transactions.dto.TransactionResponse;
import com.hisaab.transactions.dto.TransactionUpdateRequest;
import com.hisaab.transactions.dto.TransactionUpdateResponse;
import com.hisaab.transactions.dto.TransferLinkRequest;
import com.hisaab.transactions.dto.TransferToRequest;
import com.hisaab.transactions.model.Transaction;
import java.math.BigDecimal;
import static com.hisaab.common.exception.NotFound.notFound;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What the Transactions screen asks for (search, add, edit, link transfers, split), answered as DTOs. It puts
 * together TransactionService, which does the work on transactions for every feature, with transfers, splits,
 * categorising and the shapes the screen shows.
 */
@Service
public class TransactionFacade {
    private final TransactionService transactions;
    private final AccountService accounts;
    private final CategorizationService categorizer;
    private final TransferService transfers;
    private final SplitService splits;
    private final SplitShareRepository shares;
    private final TransactionViews views;
    private final ActivityQuery activity;
    private final TransactionRepository ledger;

    public TransactionFacade(TransactionService transactions, AccountService accounts, CategorizationService categorizer,
                             TransferService transfers, SplitService splits, SplitShareRepository shares, TransactionViews views,
                             ActivityQuery activity, TransactionRepository ledger) {
        this.activity = activity;
        this.ledger = ledger;
        this.transactions = transactions;
        this.accounts = accounts;
        this.categorizer = categorizer;
        this.transfers = transfers;
        this.splits = splits;
        this.shares = shares;
        this.views = views;
    }

    private TransactionResponse dto(Transaction transaction) {
        return views.one(transaction);
    }

    @Transactional(readOnly = true)
    public ActivityPageResponse list(ActivityFilter filter, String sort, int page, int size, boolean summarize) {
        var selection = activity.matching(filter);
        Page<Transaction> results = ledger.findAll(selection, pageRequest(sort, page, size));
        var totals = summarize ? activity.totals(selection) : null;
        return new ActivityPageResponse(views.page(results.getContent()), page, results.getSize(),
                results.getTotalElements(), results.hasNext(), totals == null ? null : totals.expense(),
                totals == null ? null : totals.income(), totals == null ? null : totals.dailyExpense());
    }

    /** Load one extra row to determine hasMore without recounting the selection. */
    @Transactional(readOnly = true)
    public ActivitySliceResponse slice(ActivityFilter filter, String sort, int page, int size) {
        var results = ledger.findBy(activity.matching(filter), query -> query.slice(pageRequest(sort, page, size)));
        return new ActivitySliceResponse(views.page(results.getContent()), page, results.getSize(), results.hasNext());
    }

    private PageRequest pageRequest(String sort, int page, int size) {
        Sort order = switch (sort) {
            case "oldest" -> Sort.by(Sort.Direction.ASC, "occurredAt", "id");
            case "largest" -> Sort.by(Sort.Order.desc("amount"), Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));
            case "smallest" -> Sort.by(Sort.Order.asc("amount"), Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));
            default -> Sort.by(Sort.Direction.DESC, "occurredAt", "id");
        };
        return PageRequest.of(page, Math.min(size, 200), order);
    }

    @Transactional(readOnly = true)
    public TransactionResponse get(Long id) {
        return dto(transactions.get(id));
    }

    @Transactional
    public TransactionResponse create(NewTransactionRequest req) {
        if (req.accountId() == null) throw new BadRequestException("Account is required");
        if (req.direction() == null) throw new BadRequestException("Direction is required");
        Transaction t = transactions.createManual(req, accounts.get(req.accountId()));
        if (req.toAccountId() != null) {
            var other = accounts.get(req.toAccountId());
            if (!t.isTransfer() || !t.isDebit() || other.isArchived())
                throw new BadRequestException("Choose an active destination for this transfer");
            transfers.transferTo(t, other);
        }
        return dto(t);
    }

    /** My share of something a friend paid for (see TransactionService#createPaidBy). */
    @Transactional
    public TransactionResponse createPaidBy(PaidByRequest in) {
        Transaction t = transactions.createPaidBy(in);
        return dto(t);
    }

    @Transactional
    public TransactionResponse updatePaidBy(Long id, PaidByRequest in) {
        Transaction t = transactions.updatePaidBy(id, in);
        return dto(t);
    }

    @Transactional
    public TransactionUpdateResponse update(Long id, TransactionUpdateRequest u) {
        var r = transactions.update(id, u);
        return new TransactionUpdateResponse(dto(r.txn()), r.similarCount(), r.renamedCount(), r.learnedWording());
    }

    public void delete(Long id) {
        transactions.delete(id);
    }

    /** After a category correction, apply the same category to other transactions from the same merchant. */
    @Transactional
    public Map<String, Integer> applyToSimilar(Long id) {
        Transaction t = transactions.get(id);
        if (t.isPaidByPerson()) return Map.of("updated", 0); // nothing is learned from these
        return Map.of("updated", categorizer.applyToSimilar(t));
    }

    @Transactional
    public TransactionResponse link(Long id, TransferLinkRequest req) {
        if (req == null || req.otherId() == null || id.equals(req.otherId()))
            throw new BadRequestException("Choose two different transactions");
        long firstId = Math.min(id, req.otherId());
        long secondId = Math.max(id, req.otherId());
        var first = ledger.findLockedById(firstId).orElseThrow(notFound("Transaction"));
        var second = ledger.findLockedById(secondId).orElseThrow(notFound("Transaction"));
        Transaction t = id == firstId ? first : second;
        Transaction other = id == firstId ? second : first;
        if (t.isPaidByPerson() || other.isPaidByPerson()) throw new BadRequestException("Someone else paid for this, so it isn't a transfer");
        transfers.link(t, other);
        return dto(t);
    }

    /** The money went to (or came from) another of my accounts; the side nobody reported is made there. */
    @Transactional
    public TransactionResponse transferTo(Long id, TransferToRequest req) {
        if (req == null || req.accountId() == null) throw new BadRequestException("Pick the account the money went to");
        Transaction t = transactions.get(id);
        transfers.transferTo(t, accounts.get(req.accountId()));
        return dto(t);
    }

    @Transactional
    public TransactionResponse unlink(Long id) {
        Transaction t = transactions.get(id);
        transfers.unlink(t);
        return dto(t);
    }

    // ---- splits -----------------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public SplitResponse getSplit(Long id) {
        Transaction t = transactions.get(id);
        return splitDto(t, shares.findByTxn(t).stream().map(ShareResponse::of).toList());
    }

    @Transactional
    public SplitResponse setSplit(Long id, SplitRequest req) {
        Transaction t = transactions.get(id);
        if (!t.isDebit()) throw new BadRequestException("Only money I paid out can be split");
        if (t.isPaidByPerson()) throw new BadRequestException("Someone else paid for this; change your share instead");
        var saved = splits.setSplit(t, req.method() == null ? SplitMethod.EQUAL : req.method(),
                Boolean.TRUE.equals(req.includeMe()),
                req.participants());
        return splitDto(t, saved.stream().map(ShareResponse::of).toList());
    }

    private static SplitResponse splitDto(Transaction t, List<ShareResponse> list) {
        BigDecimal others = list.stream().map(ShareResponse::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new SplitResponse(t.getAmount(), others, t.getAmount().subtract(others), list);
    }
}
