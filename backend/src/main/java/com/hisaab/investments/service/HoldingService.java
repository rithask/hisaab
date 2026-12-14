package com.hisaab.investments.service;

import com.hisaab.common.util.Audit;
import com.hisaab.investments.dto.HoldingResponse;
import com.hisaab.investments.dto.HoldingPreviewResponse;
import com.hisaab.investments.dto.PortfolioResponse;
import com.hisaab.investments.dto.HoldingImportResponse;
import com.hisaab.investments.dto.HoldingRequest;
import com.hisaab.investments.model.AssetType;
import com.hisaab.common.util.Money;
import com.hisaab.config.AppProperties;
import com.hisaab.investments.model.Holding;
import com.hisaab.investments.model.MfScheme;
import com.hisaab.investments.repository.HoldingRepository;
import com.hisaab.investments.repository.MfSchemeRepository;
import jakarta.persistence.criteria.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hisaab.common.exception.BadRequestException;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

import static com.hisaab.common.exception.NotFound.notFound;

@Service
public class HoldingService {
    private static final Logger log = LoggerFactory.getLogger(HoldingService.class);

    private final HoldingRepository holdings;
    private final MfSchemeRepository schemes;
    private final PriceService prices;
    private final JdbcTemplate jdbc;
    private final boolean enabled;
    private final StockQuotes quotes;
    private final TransactionTemplate transaction;
    private final AtomicBoolean refreshing = new AtomicBoolean();
    private final AtomicBoolean loadingNavs = new AtomicBoolean();

    public HoldingService(HoldingRepository holdings, MfSchemeRepository schemes, PriceService prices, JdbcTemplate jdbc,
                          AppProperties props, StockQuotes quotes, TransactionTemplate transaction) {
        this.quotes = quotes;
        this.transaction = transaction;
        this.holdings = holdings;
        this.schemes = schemes;
        this.prices = prices;
        this.jdbc = jdbc;
        this.enabled = props.prices() == null || props.prices().enabled();
    }

    public PortfolioResponse portfolio() {
        return PortfolioResponse.of(holdings.findAllByOrderByAssetTypeAscNameAsc().stream().map(HoldingResponse::of).toList());
    }

    /** Adds a holding, or updates the one already held with the same symbol. */
    public HoldingResponse create(HoldingRequest in) {
        String symbol = in.symbol() == null ? "" : in.symbol().trim().toUpperCase();
        Holding holding = holdings.findByAssetTypeAndSymbol(in.assetType(), symbol).orElseGet(Holding::new);
        return HoldingResponse.of(save(holding, in));
    }

    public HoldingResponse update(Long id, HoldingRequest in) {
        return HoldingResponse.of(save(holdings.findById(id).orElseThrow(notFound("Holding")), in));
    }

    public void delete(Long id) {
        Audit.log("Holding deleted id={}", id);
        holdings.deleteById(id);
    }

    private Holding save(Holding holding, HoldingRequest in) {
        if (in.assetType() == null) throw new BadRequestException("Asset type is required");
        if (in.symbol() == null || in.symbol().isBlank()) throw new BadRequestException("Symbol is required");
        if (in.quantity() == null || in.quantity().setScale(4, java.math.RoundingMode.HALF_UP).signum() <= 0) throw new BadRequestException("Quantity must be positive");
        if (in.avgPrice() == null || in.avgPrice().signum() < 0) throw new BadRequestException("Average price is required");
        holding.setAssetType(in.assetType());
        holding.setSymbol(in.assetType() == AssetType.STOCK ? in.symbol().trim().toUpperCase(Locale.ROOT) : in.symbol().trim());
        holding.setExchange(in.assetType() == AssetType.STOCK ? (in.exchange() == null ? "NSE" : in.exchange()) : null);
        holding.setQuantity(in.quantity());
        holding.setAvgPrice(in.avgPrice());
        if (in.name() != null && !in.name().isBlank()) holding.setName(in.name().trim());
        if (in.assetType() == AssetType.MF) {
            schemes.findById(holding.getSymbol()).ifPresent(s -> {
                if (holding.getName() == null) holding.setName(s.getName());
                holding.setLastPrice(s.getNav());
                holding.setPriceAsOf(s.getNavDate() == null ? null
                        : s.getNavDate().atStartOfDay(Money.INDIA).toInstant());
            });
        }
        if (holding.getName() == null) holding.setName(holding.getSymbol());
        if (enabled && in.assetType() == AssetType.STOCK) {
            quotes.request(symbolFor(holding)).join().ifPresent(quote -> applyQuote(holding, quote));
        }
        return holdings.save(holding);
    }

    @Transactional(readOnly = true)
    public HoldingPreviewResponse previewCsv(InputStream input) throws java.io.IOException {
        return preview(HoldingsCsv.read(input), stocksBySymbol());
    }

    private Map<String, Holding> stocksBySymbol() {
        Map<String, Holding> stocks = new TreeMap<>();
        holdings.findByAssetType(AssetType.STOCK).forEach(stock -> stocks.put(stock.getSymbol(), stock));
        return stocks;
    }

    private HoldingPreviewResponse preview(HoldingsCsv file, Map<String, Holding> stocks) {
        var added = file.rows().keySet().stream().filter(symbol -> !stocks.containsKey(symbol)).toList();
        var updated = file.rows().keySet().stream().filter(stocks::containsKey).toList();
        var removed = stocks.keySet().stream().filter(symbol -> !file.rows().containsKey(symbol)).toList();
        // Ignore price refreshes, but reject a stale preview if the file or portfolio changed.
        var snapshot = new StringBuilder(file.toString());
        stocks.forEach((symbol, stock) -> snapshot.append('|').append(stock.getId()).append(':').append(symbol)
                .append(':').append(stock.getQuantity()).append(':').append(stock.getAvgPrice()));
        String revision = UUID.nameUUIDFromBytes(snapshot.toString().getBytes(StandardCharsets.UTF_8)).toString();
        return new HoldingPreviewResponse(added, updated, removed, file.skipped(), revision);
    }

    public HoldingImportResponse importCsv(InputStream input, boolean replace, String revision) throws java.io.IOException {
        var file = HoldingsCsv.read(input);
        var original = stocksBySymbol();
        validatePreview(preview(file, original), revision, replace);
        var symbols = file.rows().keySet().stream()
                .map(symbol -> original.containsKey(symbol) ? symbolFor(original.get(symbol)) : symbol + ".NS").toList();
        Map<String, Optional<PriceService.Quote>> pricesBySymbol = enabled ? quotes.fetch(symbols) : Map.of();
        return transaction.execute(status -> applyImport(file, replace, revision, pricesBySymbol));
    }

    private void validatePreview(HoldingPreviewResponse plan, String revision, boolean replace) {
        if (!plan.revision().equals(revision)) throw new BadRequestException("Holdings changed. Preview the file again.");
        if (replace && !plan.skipped().isEmpty()) throw new BadRequestException("Fix skipped rows before replacing stocks.");
    }

    private HoldingImportResponse applyImport(HoldingsCsv file, boolean replace, String revision,
                                               Map<String, Optional<PriceService.Quote>> pricesBySymbol) {
        var stocks = stocksBySymbol();
        var plan = preview(file, stocks);
        validatePreview(plan, revision, replace);
        file.rows().forEach((symbol, row) -> {
            var holding = stocks.getOrDefault(symbol, new Holding());
            holding.setAssetType(AssetType.STOCK);
            holding.setSymbol(symbol);
            if (holding.getExchange() == null) holding.setExchange("NSE");
            if (holding.getName() == null) holding.setName(symbol);
            holding.setQuantity(row.quantity());
            holding.setAvgPrice(row.average());
            pricesBySymbol.getOrDefault(symbolFor(holding), Optional.empty()).ifPresent(quote -> applyQuote(holding, quote));
            holdings.save(holding);
        });
        if (replace) plan.removed().forEach(symbol -> holdings.delete(stocks.get(symbol)));
        return new HoldingImportResponse(file.rows().size(), replace ? plan.removed().size() : 0, plan.skipped());
    }

    // ---- prices ------------------------------------------------------------------------------------------

    private static String symbolFor(Holding holding) {
        return holding.getSymbol() + ("BSE".equals(holding.getExchange()) ? ".BO" : ".NS");
    }

    private void applyQuote(Holding holding, PriceService.Quote quote) {
        if (holding.getPriceAsOf() != null && holding.getPriceAsOf().isAfter(quote.asOf())) return;
        holding.setLastPrice(quote.price());
        holding.setPrevClose(quote.previousClose());
        holding.setPriceAsOf(quote.asOf());
        if (quote.name() != null && (holding.getName() == null || holding.getName().equals(holding.getSymbol()))) {
            holding.setName(quote.name());
        }
    }

    /** Every 15 minutes during NSE hours, plus once after close. */
    // NSE trading hours and AMFI NAV publishing are India time, whatever TZ is.
    @Scheduled(cron = "0 */15 9-15 * * MON-FRI", zone = "Asia/Kolkata")
    @Scheduled(cron = "0 5 16 * * MON-FRI", zone = "Asia/Kolkata")
    public void scheduledStockRefresh() {
        if (!enabled) return;
        try {
            int updated = refreshAllStocks();
            log.debug("Stock prices refreshed: {} updated", updated);
        } catch (RuntimeException e) {
            log.error("Scheduled stock price refresh failed", e);
        }
    }

    public int refreshAllStocks() {
        if (!enabled || !refreshing.compareAndSet(false, true)) return 0;
        try {
            var stocks = holdings.findByAssetType(AssetType.STOCK);
            var fetched = quotes.fetch(stocks.stream().map(HoldingService::symbolFor).toList());
            return transaction.execute(status -> stocks.stream().mapToInt(stock ->
                    fetched.get(symbolFor(stock)).map(quote -> holdings.updateQuote(stock.getId(), stock.getSymbol(),
                            AssetType.STOCK, Objects.requireNonNullElse(stock.getExchange(), "NSE"), quote.price(),
                            quote.previousClose(), quote.asOf(), quote.name())).orElse(0)).sum());
        } finally {
            refreshing.set(false);
        }
    }

    @Async
    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        if (!enabled) return;
        try {
            if (schemes.count() == 0) refreshMfNavs();
            refreshAllStocks();
        } catch (Exception e) {
            log.warn("Initial price refresh failed: {}", e.toString());
        }
    }

    /** AMFI publishes NAVs in the evening; fetch late night and again in the morning. */
    @Scheduled(cron = "0 30 23 * * *", zone = "Asia/Kolkata")
    @Scheduled(cron = "0 0 9 * * *", zone = "Asia/Kolkata")
    public void scheduledNavRefresh() {
        if (!enabled) return;
        try {
            refreshMfNavs();
        } catch (Exception e) {
            log.warn("NAV refresh failed: {}", e.toString());
        }
    }

    private static final DateTimeFormatter AMFI_DATE = DateTimeFormatter.ofPattern("dd-MMM-yyyy", Locale.ENGLISH);

    /**
     * Load AMFI's NAVAll.txt. Columns are located from the header row, since AMFI has changed the layout over time
     * (currently "Scheme Code;ISIN…;ISIN…;Scheme Name;Plan;Option;Net Asset Value;Date").
     */
    public int refreshMfNavs() throws Exception {
        if (!enabled || !loadingNavs.compareAndSet(false, true)) return 0;
        try {
            return loadNavs();
        } finally {
            loadingNavs.set(false);
        }
    }

    private int loadNavs() throws Exception {
        List<Object[]> rows = new ArrayList<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(prices.amfiNavFile(), StandardCharsets.UTF_8))) {
            int iCode = 0, iName = 3, iPlan = -1, iOption = -1, iNav = 4, iDate = 5;
            String line;
            while ((line = r.readLine()) != null) {
                String[] f = line.split(";", -1);
                if (f.length > 0 && f[0].trim().equalsIgnoreCase("Scheme Code")) {
                    for (int i = 0; i < f.length; i++) {
                        String h = f[i].trim().toLowerCase(Locale.ROOT);
                        if (h.equals("scheme name")) iName = i;
                        else if (h.equals("plan")) iPlan = i;
                        else if (h.equals("option")) iOption = i;
                        else if (h.startsWith("net asset value")) iNav = i;
                        else if (h.equals("date")) iDate = i;
                    }
                    continue;
                }
                if (f.length <= Math.max(iNav, iDate) || !f[iCode].trim().matches("\\d+")) continue;
                BigDecimal nav;
                LocalDate date;
                try {
                    nav = new BigDecimal(f[iNav].trim());
                    date = LocalDate.parse(f[iDate].trim(), AMFI_DATE);
                } catch (RuntimeException e) {
                    continue; // "N.A." NAVs etc.
                }
                StringBuilder name = new StringBuilder(f[iName].trim());
                for (int i : new int[]{iPlan, iOption}) {
                    if (i >= 0 && !f[i].isBlank() && !f[i].trim().equals("-")) name.append(" - ").append(f[i].trim());
                }
                rows.add(new Object[]{f[iCode].trim(), name.toString(), nav, Date.valueOf(date)});
            }
        }
        jdbc.batchUpdate("""
                insert into mf_scheme (code, name, nav, nav_date) values (?, ?, ?, ?)
                on conflict (code) do update set name = excluded.name, nav = excluded.nav, nav_date = excluded.nav_date
                """, rows);
        jdbc.update("""
                update holding h set last_price = m.nav, price_as_of = m.nav_date::timestamp at time zone 'Asia/Kolkata'
                from mf_scheme m where h.asset_type = 'MF' and h.symbol = m.code
                """);
        log.info("Loaded {} mutual fund NAVs from AMFI", rows.size());
        return rows.size();
    }

    /** Every word must appear in the scheme name, e.g. "parag flexi direct growth". */
    public List<MfScheme> searchSchemes(String q) {
        String[] words = q.trim().toLowerCase(Locale.ROOT).split("\\s+");
        org.springframework.data.jpa.domain.Specification<MfScheme> spec = (root, query, cb) -> cb.and(
                Arrays.stream(words).map(w -> cb.like(cb.lower(root.get("name")), "%" + w + "%"))
                        .toArray(Predicate[]::new));
        return schemes.findAll(spec, org.springframework.data.domain.PageRequest.of(0, 20,
                org.springframework.data.domain.Sort.by("name"))).getContent();
    }
}
