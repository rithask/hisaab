# Performance comparison, 14 December 2026

Baseline `8e20d83` and local performance work through `b4ed2f5`. Asset totals include
the subsequent price feedback wording change. These are local measurements on mock data.

## Opening a page

Build with `cd frontend && npm run build`. Sum the sizes of distinct files referenced by
`dist/index.html`, compressing each separately with Python gzip. Repeat for all files in
`dist/assets` to account for offline installation.

| Assets | Before | After |
| --- | ---: | ---: |
| Files linked from index | 32 | 3 |
| Linked bytes, gzip | 261,015 | 177,422 |
| All asset bytes, gzip | 437,560 | 441,957 |

The initial download shrank 32%. Splitting modules adds 1% overall. Offline installation
still includes deferred routes. The entry measurement excludes dynamically loaded page code.

Use signed-in Chromium with the service worker blocked, static files served from the production
build via Playwright interception and API requests through the same local Vite proxy. Use the same
mock fixture and Asia/Kolkata zone. Navigate directly to each route in table order for
four rounds with browser caching disabled. Count all API requests until 430 ms after the first
visible main heading. Record the mean time from navigation to the first page data request,
excluding health, session, settings, categories and shared account reads. For Accounts use its
account read. These numbers measure when fetching starts. They do not measure rendering time.

| Page | API calls before → after | Mean start, ms before → after | Requested JS, decimal KB before → after, uncompressed |
| --- | ---: | ---: | ---: |
| Activity | 6 → 6 | 89 → 84 | 813 → 699 |
| Investments | 4 → 4 | 392 → 87 | 1,188 → 642 |
| Insights | 6 → 6 | 379 → 82 | 1,179 → 627 |
| Year in review | 4 → 4 | 384 → 79 | 1,176 → 622 |
| Accounts | 4 → 4 | 93 → 80 | 817 → 703 |
| Home | 12 → 6 | 80 → 65 | 796 → 661 |

For warm reads, fetch each endpoint 20 times sequentially with cache disabled and consume
the full response. Median local Activity first-page latency rose from 9 to 10 ms and the
19th sorted sample rose from 10 to 14 ms. Subsequent pages omit counts and summaries.
Year in review fell from 19 to 15 ms and net worth stayed at 8 ms. Small differences can
reflect local noise. Expanding Activity to 220 rows still creates 2,753 elements under main.
Profile scrolling on a physical phone before introducing virtualization.

## PostgreSQL

Compare the effective-amount query in ReportService with the grouped variant using
temporary synthetic ledger and allocation tables. Use IDs starting at 1, distribute dates
by ID modulo 365 from 2025-01-01, mark every fifth entry as credit and every seventeenth
as a transfer. Add two shares for every seventh ID that is a debit and a settlement for every
sixth ID. Index the transaction date and allocation transaction IDs. Analyze tables first. Check the result
difference with EXCEPT ALL and alternate four EXPLAIN ANALYZE executions per variant.
The table gives median SQL execution time for an annual range, excluding HTTP and rendering.

| Transactions | Original, ms | Grouped, ms |
| ---: | ---: | ---: |
| 1,000 | 12.38 | 0.43 |
| 10,000 | 10.89 | 4.25 |
| 50,000 | 55.89 | 21.79 |
| 100,000 | 126.57 | 45.84 |

Query plans vary by dataset. At 100,000 rows a one-month range took 10.17 ms with
indexed lookups and 14.89 ms grouped. Keep indexed lookups below 180 days. This is a
heuristic based on short and long ranges. Recheck with different allocation densities.

## Correctness checks

- Use disposable PostgreSQL databases only. Run the backend with a dedicated
  HISAAB_TEST_DB_URL and `./mvnw -Dtest='*Test,*IT' test`. Run `npm test` in frontend.
- Compare matching mock fixtures before and after. All 15 selected financial API response
  payloads matched by SHA-256 after JSON serialization. No schema migration was needed.
- Check 390 px and 1280 px in both themes. Separately enable the production service worker,
  visit Home and Activity online, reopen offline and verify sign-out clears saved responses.
- Use controlled quotes for concurrency and failure tests. Live market services, physical
  phones and production traffic were outside this run.

## Database index review after v0.22.0

On PostgreSQL 17, populate a disposable table with 100,000 synthetic messages,
one every hour, 300 characters of body text and every 40th message awaiting review.
After ANALYZE, select the newest 50 awaiting review. Compare EXPLAIN (ANALYZE,
TIMING OFF) with one warmup and seven measured reads per plan.

The median fell from 6.445 ms with the status index to 0.010 ms with the combined
status and received time index. The original plan read 2,500 matching rows to sort
them. The new plan stopped after 50. This measures SQL execution on the fixture.
The index replaces the previous status index.

Other candidate indexes for Activity, account and category filters, repayments and
statement imports saved less than 0.02 ms each on the same machine with 100,000
transactions, 10,000 repayments and 1,200 imports. Keep the existing indexes there.
