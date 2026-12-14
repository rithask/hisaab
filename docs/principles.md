# Design and architecture principles

The rules Hisaab is built on. Read this before changing the app, whether you're a person or a coding
agent (Claude, Codex, …). When a change has to break one of these rules, say so in the change and update this
file in the same change.

**What the app is:** Hisaab (Hindi/Urdu for "accounts", as in *hisaab-kitaab*) is a personal money tracker for **one person**, used mostly on a **phone**, **self-hosted** on a
home server. It reads bank alert emails, forwarded SMS and statement PDFs, and turns them into one accurate
picture of accounts, cards, spending, people who owe money, and investments. Amounts are in Indian rupees; days are
counted in the time zone set with `TZ` (section 3.4).

---

## 1. Product principles

1. **Automatic first, manual always possible.** Money arrives from emails, SMS and statements without the user
   doing anything. Every automatic result can be corrected by hand, and a correction is never overwritten by a
   later automatic pass.
2. **Learn from corrections.** When the user fixes something (a category, a payee name, the account an SMS
   belongs to, a bill that isn't a bill), remember it and apply it next time. Say so in the UI ("Learned: Zomato
   → Food").
3. **Accuracy over completeness.** Better to leave a transaction "Uncategorised", or an SMS waiting for review,
   than to guess wrong. Unsure results become a card in Home → *To review*: one question, one-tap answers.
   Never silently drop data.
4. **Nothing is deleted without asking.** Destructive actions confirm first, in place with `<Confirm>` (never the
   browser's `confirm()`, which Safari and the installed app can block without a word). Turning a feature off
   hides it; it doesn't delete its data.
5. **A switch only for a real choice.** Something that just watches your own data (bills, subscriptions, unusual
   activity, net worth, year in review, search) is always on: turning it off saves nothing and hides answers.
   Only what takes setup, space or trust gets a switch in Settings → Features: budgets, backups, and the
   Data API (which lets other apps in, so it starts off). A feature that's off is hidden from every screen, its
   endpoints refuse requests, and its background jobs don't run. New switches follow section 3.7.
6. **Private by default.** Personal data stays on the user's server. No analytics or third-party calls apart
   from the price feeds for investments, which can be turned off with `PRICES_ENABLED=false`. Other apps get
   data only through tokens the owner creates, limited to what the owner chose.

## 2. Design principles (UI)

The tokens and the short form of these rules are at the top of `frontend/src/index.css`.

1. **Minimal.** One question per screen, answered at the top in plain words and one big number. Remove
   anything that doesn't help answer it.
2. **Mobile-first, good on desktop.** Design for a 390px-wide phone first: bottom tab bar, thumb-sized targets
   (44px or more), and sheets (`Sheet`) as on iPhone: a form fills the screen with Cancel at the top and Save at the
   bottom, something only to look at (`view`) fills it with Done, and a short choice or short form (`half`) rises
   only as tall as it needs. On wide screens use adjacent columns for lists and selected details. Keep editing in centred dialogs. Nothing
   is desktop-only.
3. **Colour means something, or it isn't there.** Green = money in or good, red = money out or a problem,
   amber = needs attention soon, blue = tappable. Everything else is three greys of ink (`--ink`, `--ink-2`,
   `--ink-3`). Category colours only mark categories. Never colour alone: pair it with a sign, word or icon
   (`−₹500`, "Over budget").
4. **Familiar patterns.** Lists of rows, chips for filters, segmented controls for views, sheets for forms,
   a switch for on/off. Reuse the components in `components/ui.tsx` (`Card`, `List`, `Section`, `Sheet`, `Chip`,
   `Segmented`, `Dropdown`, `Toggle`, `Button`, `IconButton`, `TextButton`, `BackButton`, `IconBadge`, `InfoBox`, `FieldLabel`,
   `Field`, `Empty`, `FeatureGate`, …) and `PersonPicker` (`PaidBy.tsx`) instead of making new ones, and the
   helpers in `format.ts` (`money`, `firstName`, `joinNames`, `plural`, `fileSize`, `percent`, …) instead of
   formatting by hand.
5. **Motion is short and explains.** At most 250ms, only to show where something came from or went (a window
   opening, a row expanding), with the timings in §2.2. No decorative animation. Respect `prefers-reduced-motion`.
6. **Feedback on every press.** Clickable things get the `pressable`, `row` or `link` utility: a hover state with
   a mouse, a press state everywhere, and a focus ring **only** for keyboard users (`html[data-keyboard]`). A
   control drawn smaller than 44px also gets `tap`, which makes it take taps across 44 × 44 without looking bigger.
7. **Plain language.** Write like a helpful person: "No backup in the last 2 days", not "Backup job status:
   STALE". Sentence case. Indian number format (`₹1,50,000`, "₹1.25 lakh"). Say what to do next.
8. **Icons:** Phosphor (`@phosphor-icons/react`), regular weight, 20px in rows. **Font:** the system font (San
   Francisco on Apple devices), so nothing is downloaded. **Numbers:** `tabular` so columns line up.
9. **Light and dark.** Every colour is a CSS variable with a dark value. Check both.
10. **Empty, loading and error states are part of the design.** Skeletons while loading (`PageSkeleton`), a
    friendly `Empty` with a next step, and errors shown where they happened (`ErrorText`).

### 2.1 Writing and interaction

- **First glance.** In five seconds a new user should see where they are, what matters and what
  their next action will do. Test this with someone unfamiliar with the flow. Give them a task without hints.
- **One primary action.** Aim for one to three words on actions and destinations, one to four on titles
  and labels. Use a verb and object when context alone is ambiguous. Keep the button stable while editing.
  Put validation beside the field, amounts in a summary and progress on the pending action. Prevent repeat
  submissions. Keep input on failure and return to the previous context on success.
- **Recognition and progressive disclosure.** Offer relevant choices in place. Hide setup details,
  calculation methods and raw messages until requested. Use at most one short sentence for everyday
  hints. Keep consequences visible before consent, especially for trust, bulk changes and deletion.
  Mark optional inputs and estimates. Show status on navigation rows only when it adds information.
- **Consistent terms.** Use Spent, Received, Transfer, Split, Repayment and To review. Outstanding
  includes unbilled activity. Remaining due belongs to the current bill. Record payment logs a payment
  already made. Adjust balance corrects a balance. Never imply that Hisaab sends money.
- **Clarity takes priority over word counts.** Keep exact amounts, accessible names and meaningful
  financial actions visible. Never shrink type or clip a button to meet a target. Check small phones
  (320, 360, 390 and 430px), tablet, desktop, larger text, keyboard, long names and large amounts.
- **Keep code simple.** Name variables after their role. Keep copy with the screen and extract repeated
  behaviour into existing components first. Keep financial decisions in the owning service. Cover
  duplicates, retries and partial payments with tests whenever changing money flows.

#### Controls, layout and navigation

- Distinguish controls from the canvas in both themes. Use the control surface for segmented
  tracks, visible boundaries for filters and search, and one highlight for the current selection.
  Moving highlights must ignore pointer events so every option stays tappable throughout the animation.
  Keep the segments equal, give the selector its own row and cap its width on desktop.
- Use a 4px spacing scale. Allow 8px between related controls, 12px from search to filters,
  16px page gutters and card padding, 20px for summary cards, 24px between sections and 8px
  below headings. Allow 6–8px between icons and text. Leave room around empty states.
- Aim for 44px search, segmented and icon controls, 48px inputs and primary buttons.
  Compact buttons and filter chips can look 36px tall with 44px tap targets. Keep targets
  distinct. Allow labels to wrap at larger text sizes. Align controls across each row.
- Highlight a newly added Activity entry only within the same results. Filtering and pagination are navigation.
- Give each choice one obvious place. Avoid repeating the same presets, chart or status controls.
  Show short facts next to the decision they inform. Reserve sheets for longer explanations,
  additional lists or actions that need focus.
- Follow [Apple’s motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion).
  Preserve intentional fades, scaling and vertical movement. Change them only to fix a specific issue.
- Keep full-width presses at 99% scale and compact controls at 97%. Keep tint feedback with Reduce Motion.
- Respond to system motion changes without reloading or resetting an open form. Closing pickers
  stay visible during their exit but cannot accept another choice.
- Use `motion-safe:` for looping CSS animations. Shortening a loop to 1ms still leaves it running.
- With Reduce Motion enabled, show inline feedback fully visible from the start. Skip the pop-in effect.
- With Reduce Motion enabled, show current meter and chart values immediately on first load and updates.
  Let Recharts follow the system preference for animated series.
- Start bars at their actual value. Animate changes to comparable values with transforms.
  Keep range controls available and never label a previous range's results as the current range.
- Keep the rise and fade on the first eight rows with a 10ms stagger. Limit Activity to its first group.
  Count delays toward the 250ms limit. Load later rows immediately and respect Reduce Motion.
- Pages rise 6px and fade in over 180ms. Skip the entrance with Reduce Motion.
- Slide mobile bottom sheets up and down by 36px regardless of height. Keep the backdrop still.
  Fade both together over 120ms. With Reduce Motion, show and dismiss them immediately.
- Centred dialogs rise, scale and fade over 180ms on open and 120ms on close. Fade the backdrop
  separately so it stays still. Skip both animations with Reduce Motion.
- Keep focus and scroll locking with the top sheet through its exit. Ignore repeat dismissals.
  Restore focus to the opener only after closing, without taking focus from a newer sheet.
- Make collapsing fields inert as soon as closing starts. Skip them when cycling keyboard focus.
- Return keyboard focus to the date field after selection, Clear or Escape. Let an outside click
  move focus to the clicked control.
- Tie form resets to dismissal and success feedback to confirmed results. Never guess when an exit finishes with a timer.
- Keep a steady surface when replacing a review item. Announce the result of an action and keep
  Save in place while pending. Highlight changed figures briefly without counting up or delaying the value.
- Use a preview and See all for financial lists. Show important facts directly. Use a named
  sheet for secondary actions, setup and history. Use a labelled Info button for explanations.
  Avoid native disclosure triangles, accordion headings and rows that look like fake categories.
  Use Phosphor carets for navigation (right), back (left) and pickers (down). Plus creates,
  X closes or clears and ellipsis opens additional actions.
- Let content determine columns. A single list uses the available space. Preserve the amount,
  direction and status when space is tight. Keep fixed actions, masks and navigation clear of
  readable rows. Check selection, clipping, keyboard focus, alignment and empty states visually
  as well as measuring overflow. Repeat in light and dark mode at phone and desktop widths.

#### Exploring money

- Answer the main question before showing controls. Give opposite obligations equal weight.
  Keep useful progress, due dates and remaining amounts in view. Group urgent items first.
  Label what progress measures. Offsetting expenses are different from repayments.
- Totals cover the complete selection regardless of pagination. Count personal shares once.
  Use the same accounting rules for every breakdown. Compare equal elapsed periods and label
  the dates. A loading, missing or failed result must never look like a zero balance.
- Follow a figure to its records. Carry the selected date range, category, direction and account
  through to Activity. Back restores the previous view and scroll position. Keep filters visible.
- Open details before editing. Offer common choices first and keep advanced options reachable.
  Confirm ambiguous payment matches and preview replacements before changing records.
- Share the same content across screen sizes. Use adjacent columns when they make comparison
  easier. Preserve keyboard access, touch targets and readable amounts in both themes.

#### Financial overviews and account details

- Give each account one tappable row. Group active balances by type, keep archived accounts out of
  totals and distinguish credit balances from outstanding debt. Use the same navigation for every type.
- Keep comparison information visible. For cards show outstanding, bill status, due date when known,
  and discrepancies. With a configured limit show a compact usage bar, percentage used and available
  credit together. Use the server figures and label estimates. Missing data must never imply zero.
- Open details first. Put actions in the selected account, make editing explicit and promote recording a
  payment when money is due. Show bill breakdowns on request. Keep the current due visible during
  adjustments. Cancel returns to the same account without losing the list position.
- Use one column on phones and two on wide screens when both groups exist. Check long names,
  large balances, over-limit cards, credits, missing limits and missing or paid bills.

### 2.2 The design system

Screens use only these values. Each is a Tailwind class defined in `@theme` at the top of `index.css`; never
write a one-off size, corner, colour or timing (`text-[13px]`, `rounded-[18px]`, `text-amber-600`, `duration: 0.2`).
If something truly needs a new one, add it there, with a comment saying what it's for, and list it here.

| | Values |
|---|---|
| **Text** | `text-micro` 11 (badges) · `text-caption` 12 (notes, timestamps, tab labels) · `text-small` 13 (second line of a row, hints) · `text-label` 14 (buttons, chips) · `text-body` 16 (row titles, normal text) · `text-input` 16 (fields; less makes iPhone Safari zoom in) · `text-title` 17 · `text-subheading` 20 · `text-heading` 28 (page titles) · `text-display-sm` / `text-display` / `text-display-lg` 40 / 56 / 72 (big amounts only) |
| **Corners** | `rounded-field` 12 (inputs, selects) · `rounded-box` 16 (boxes inside cards) · `rounded-card` 20 (cards, lists) · `rounded-dialog` 24 · `rounded-full` (buttons, chips, badges, icons) |
| **Colour** | Ink: `text-ink`, `text-ink-2`, `text-ink-3`. Surfaces: `bg-bg`, `bg-control`, `bg-surface`, `bg-surface-2`, `border-line`, `border-line-strong`. Meaning: `positive`, `negative`, `attention`, `accent` as text, background or border colours, and `tint-positive` … `tint-accent` (and `tint-neutral`) for a soft wash with the colour on it; `accent-solid` (solid blue, white on it) for a primary creation action in the header. Components take a `tone` with the same names. |
| **Motion** | `duration-feedback` 80ms (press) · `duration-quick` 120ms (colour changes) · `duration-base` 180ms (things appearing) · the `MOVE` spring, 250ms (things moving: switches, tabs). Use `ease-standard` for fades and controls. In code, use the presets in `motion.ts`. |

## 3. Architecture principles

### 3.1 Shape

```
phone / browser ──HTTPS──▶ Caddy (VPS) ──Tailscale──▶ app container ──▶ PostgreSQL container
                                                       │  Spring Boot API (/api/**)
                                                       │  + the built React app (static files)
IMAP mailboxes ◀──poll── MailSyncService               │  host folders ./data/{db,files,backups}
phone SMS shortcut ──POST /api/v1/sms (token)──────────┘
```

- **One deployable.** A single Docker image holds the API and the built frontend; Spring serves both. There's
  one database and no other services. Keep it that way unless there's a strong reason: it's run by one person
  on a home server.
- **Boring, current technology.** Java 25 with Spring Boot 4, PostgreSQL, Flyway; React 19 with TypeScript, Vite,
  Tailwind 4 and TanStack Query. Add a dependency only when it removes real work, and prefer what's already in.

### 3.2 Backend packages (`backend/src/main/java/com/hisaab`)

The backend is packaged **by feature**: each package holds everything about one thing, split into the usual
layers as sub-packages:

| Sub-package | Holds | Rules |
|---|---|---|
| `controller` | REST endpoints | Thin: parse the request, call **one service**, return its answer. No repositories, no `@Transactional`, never an entity. Only web work stays here (uploads, download headers, the session). |
| `service` | Logic | Owns the transaction boundaries (`@Transactional`) and is the only place entities change. A screen that needs several services gets one service that puts them together (`DashboardService`, `TransactionFacade`). |
| `dto` | What the API reads and returns | One record per file: `…Request` for what the app sends, `…Response` for what it gets back (`Api…` for the Data API). Records that never leave the server (parser results, cursors) stay nested where they're used. |
| `model` | Entities and enums | One enum per file, in the feature that owns it. |
| `repository` | Spring Data repositories | Named `…Repository`. |
| `exception` | That feature's own exceptions | Most code needs only the three in `common/exception`. |
| `util` | Small stateless helpers | |

Named sub-packages for a feature's own machinery sit alongside: `messages/parser`, `messages/reading`,
`statements/parser`.

**Errors.** Services throw `NotFoundException` (404), `BadRequestException` (400) or `NotAllowedException` (400,
"not now"), with a message a person can act on; it's shown as is. `ApiExceptionHandler` (and
`DataApiExceptionHandler` for `/api/v1`) logs every refused request once and turns anything unexpected into a 500
whose message carries a short reference that's also in the log; internals never reach the screen. Work outside a
request (scheduled jobs, background imports) catches and logs its own failures. Never swallow an exception
silently: if it's safe to carry on, log why.

**Names.** Classes say what they are in full (`Transaction`, not `Txn`); events end in `Event`; variables are
named after what they hold (`account`, not `a`), except loop counters and short lambdas.

| Package | Holds |
|---|---|
| `accounts` | Accounts and cards, balances, card billing cycles, balance-mismatch alerts |
| `transactions` | Transactions and tags, transfers between my accounts, `TransactionViews`, `TransactionFacade` |
| `categories` | Categories, auto-filing rules and votes, payee names |
| `people` | People, splits, repayments, `BalancesChangedEvent` |
| `investments` | Holdings, mutual fund schemes, prices |
| `messages` | Bank emails and SMS: IMAP sync, taking messages in (`MessageProcessor`), teaching, learned formats; `parser/` (one parser per bank and format, behind `BankEmailParser`, plus `SmsParser`) and `reading/` (the reading pipeline) |
| `statements` | PDF text, statement parsers (one per bank and card, behind `StatementParser`), the review-then-import flow |
| `reports` | Home's totals, income and spending reports, net worth history, year in review |
| `watch` | Bills, subscriptions, unusual activity |
| `budgets`, `backups` | Those optional features |
| `settings` | Small settings, feature switches (`FeatureService`, `@RequiresFeature`), Reset |
| `dataapi` | The Data API (`/api/v1`) and its tokens |
| `common` | Shared by many features: `Money`, `Names`, the enums most features use (`Direction`, `Institution`, `AccountType`), the account and person references many replies carry, `PageResponse`, the exceptions and their handler, `NotFound`, `Audit` |
| `config` | Security, sign-in (password, OIDC), the API token filter, SPA routing, `AppProperties` |

A new feature gets its own package. Something two features need goes in the one that owns it (and is `public`), or
in `common` only when no feature owns it.

### 3.3 Patterns

- **Strategy for formats.** One class per bank and format: `BankEmailParser`, `StatementParser`. Adding a bank is
  adding a class (and a test with made-up text), never an `if` in shared code.
- **Read models for busy screens.** A screen that lists many rows gets one class that builds them with a query per
  table, never a query per row (`TransactionViews`; grouped queries like `BalanceService.current(list)` and
  `SplitService.balances(list)`). Check with the query count, not just the timing: test data is small.
- **Domain events for follow-ups.** When a change means other things must be looked at again, the service that
  made it publishes an event and the owner listens: `BalancesChangedEvent` (something changed what people owe) makes
  `SplitService` look for repayments again. Use direct calls instead when the order matters or each caller needs a
  different subset; say why in a comment (as `TransactionService.afterCreate` does).
- **Pipeline for incoming messages.** `MessageReader` runs small steps in order of trust (learned format, parsers,
  sender check, account, balance check, record, learn). A new rule is a new step or a change to one step, not
  another branch in a long method.
- **Switches by annotation.** An optional feature's endpoints carry `@RequiresFeature(Feature.X)`; they're refused
  while it's off (§3.7).
- **Lookups by id** use `orElseThrow(notFound("Account"))` (a 404 with "Account not found").

- **Reporting reads use SQL; writes use JPA.** Aggregates (budgets, review, net worth) are plain SQL through
  `NamedParameterJdbcTemplate`. Creating and changing data goes through entities and services, so the rules
  (balances, learning, splits) always apply.
- **Errors:** throw `IllegalArgumentException` (bad input) or `IllegalStateException` (not allowed right now,
  e.g. a feature that's off) with a message a user can read; `NoSuchElementException` gives a 404. The handler
  returns `{"error": "..."}` and the frontend shows it as is. So write messages for the user, not for logs.
- **Parsers are pure and tested.** A parser takes text and returns parsed rows, with no database or network.
  Every new bank format comes with a test using **made-up** sample text (`src/test`). Never commit real
  statements, real SMS or real account numbers.

### 3.4 Money, time and identity

- **Money is `BigDecimal`** in Java and `numeric(14,2)` in the database, rounded with `Money.r2` (half up).
  Never `double` for amounts. Amounts are stored **positive** with a `direction` (DEBIT/CREDIT). In JSON they're
  numbers, and the frontend formats them with `money()` / `money0()` from `format.ts`.
- **Time: stored in UTC, counted in your zone, banks read in India time.** Instants are stored as `timestamptz`
  (UTC). Calendar logic (days, months, years, "today", nightly jobs, what the screens show) uses `Money.ZONE`, from
  the `TZ` environment variable (default UTC). The JVM and every database session are set to it at startup, so SQL
  converts with `at time zone current_setting('TimeZone')`, never a hard-coded zone. The browser takes the same
  zone from `/api/health` (`format.ts`: `ymd`, `zonedInstant`, `formatDay`); never call `toLocaleDateString` without it.
  Anything an Indian bank or market defines uses `Money.INDIA` (`Asia/Kolkata`) whatever `TZ` is: times in alerts,
  SMS and statements, card billing cycles, NSE hours, NAV dates.
  The Indian financial year runs from 1 April.
- **Transfers between your own accounts** are not income or spending. Every total excludes them. **Splits:**
  spending totals count only your share.
- **De-duplicate everything that arrives.** The same payment can come by email, by SMS and in a statement; match
  it to one transaction (fill in missing details) instead of creating three.

### 3.5 Data and migrations

- Archive people and accounts with history. Protect references in PostgreSQL as well as in the service.
  Delete dependent financial records only through an explicit, confirmed operation such as Reset.
- Round money before validating it. Enforce local invariants in SQL and Java. Lock transfer rows in ID
  order and verify both sides inside one transaction. Keep account adjustments valid without a partner.
- Choose one card bill per cycle. Preserve source evidence, give confirmation priority and count payments
  only from the ledger. Keep restricted API access restricted even when its final allowed item disappears.
- Test upgrades from the last released schema and fresh installs on disposable PostgreSQL. Compare original
  rows and totals, exercise invalid inputs, restore a backup and rerun migrations. Flag conflicts for review
  without deleting, guessing or silently widening access. Benchmark candidate indexes before adding them.

- The schema changes only through **Flyway migrations** (`db/migration/V<n>__what.sql`). Never edit one that has
  been released (see `docs/versioning.md`). Prefer additive changes: new tables, nullable columns.
- **Small settings** (feature switches, the owner's name, the OIDC link, backup status) live in the `app_setting`
  key-value table through `SettingsService`, as namespaced keys like `feature.bills` or `backup.lastOk`. Use a
  real table once something has structure or many rows.
- **Files** (statement PDFs) live under `STORAGE_DIR` and are stored as **relative** paths, so moving the folder or
  the container doesn't break them.
- **Back up before destructive work.** Automatic backups produce one zip with `database.sql` and the files; any
  script or migration that rewrites data should tell the user to take one first.

### 3.6 Security

- **Single owner.** One account with role `OWNER`. Sign-in is by app password (bcrypt), OIDC (Pocket ID), or
  both. OIDC follows the standard: issuer discovery, authorization code with PKCE, identity = issuer + `sub`
  (never email). **Who may sign in is the provider's job** (restrict the client there); the app adds no allow-list
  of its own. The first OIDC sign-in must be **explicitly linked** by the owner (confirmed with the app password
  when password sign-in is on); after that only that identity is accepted.
- **Session cookie** (`HISAAB_SESSION`, HttpOnly, SameSite=Lax). **Secure is automatic, never a setting:** it
  follows whether the request was HTTPS, which behind a proxy comes from `X-Forwarded-Proto`, trusted only from
  private and Tailscale addresses (`forward-headers-strategy: native`). Machine clients get **narrow
  tokens**: each API token has exactly one job (send SMS, read transactions, add transactions, read balances,
  read totals) and the limits the owner chose; `ApiTokenFilter` lets it reach only that job's endpoints. Tokens
  are stored hashed, and repeated bad tokens lock out for 15 minutes. The Data API (`/api/v1`, docs/api.md) only
  reads, apart from adding transactions; it never edits, deletes or changes settings. Its shapes are a contract:
  changing one is a major release.
- **Log every sign-in**, success or failure, with the method, IP and browser (`com.hisaab.security`).
  Never log passwords, tokens, statement passwords or full account numbers.
- **Secrets come from the environment** (`.env`), never from code. Statement PDF passwords are typed in the UI and
  stored only if the user ticks *Remember*. `.env.example` lists every setting with a safe placeholder.
- The container runs as an **unprivileged user** (uid 10001); the entrypoint is root only long enough to fix
  folder ownership.

### 3.7 Adding an optional feature (checklist)

First ask whether it needs a switch at all (principle 5). If it only reads your data, it doesn't.

1. Add it to the `Feature` enum in `settings/model` (on by default unless it's risky), and give it its own package.
2. Backend: mark its controller or each endpoint `@RequiresFeature(Feature.X)` (requests are refused while it's
   off), and check `features.on(Feature.X)` before any scheduled work.
3. Frontend: add the key to the `Feature` type in `api.ts` and a row in `FEATURES` in `Settings.tsx`; wrap the
   page in `<FeatureGate on={useFeature('x')} name="…">`; hide its entries when off; only enable its queries when
   it's on. The menu is short on purpose (`secondary` in `Layout.tsx`): reach the page from where it belongs (a
   card, an account, Settings) rather than adding a menu row, and turn anything that needs a decision into a
   card in `ToCheck.tsx`.
4. Add an `Added` line to `CHANGELOG.md`.

### 3.8 Frontend (`frontend/src`)

- **Server state lives in TanStack Query**, nowhere else. Read with `useQuery` and the `api()` helper; write with
  `useMoneyMutation`, which invalidates affected query families. Test the cross-screen dependencies of each
  write. Reserve a full refresh for bulk or unknown changes. Local UI state uses `useState`. There's no global store.
- **The URL is state.** Filters, the selected period and the year or financial year go in search params, so Back
  and sharing a link work (`/transactions?categoryId=3&min=500`).
- `api.ts` holds every response type, and they match the backend DTOs field for field. Change both together.
- Pages live in `pages/`, shared pieces in `components/`. Keep a file to one screen or one piece: a page with
  several sections gets a folder (`pages/settings/`), and a big sheet is split by what it shows (`TxnDetail`,
  `SplitEditor`, `AddTxnForm`). Formatting goes through `format.ts`, never ad-hoc
  `toFixed`.
- Use plain markup for simple charts. Load Recharts only for the net worth graph.
- **Installable (PWA).** `sw.template.js` becomes `dist/sw.js` at build time (plugin in `vite.config.ts`). It keeps
  the app's files and the last JSON responses so the app opens offline, never keeps sign-in or downloads, and
  `clearSavedData()` (`pwa.ts`) forgets the data on sign-out. Saving needs a connection; there's no offline
  queue, which keeps money data from conflicting. New files in `public/` are picked up automatically.

### 3.9 Operations

- **Data lives in plain folders** next to `compose.yaml` (`./data/db`, `./data/files`, `./data/backups`), not in
  Docker named volumes, so the owner can see it, copy it and back it up with ordinary tools.
- **Configuration is environment variables only**, all listed in `.env.example`, all optional apart from the
  database password. `compose.yaml` shouldn't need editing.
- **Health:** `GET /api/health` returns `{status, version}` and is the container health check.
- **Release by git tag**; CI builds a multi-arch image to ghcr.io. See `docs/versioning.md`.
- Logs go to stdout (Docker collects them). The level is set with `LOG_LEVEL`.

### 3.10 Performance

- Measure production assets, request order and database work before and after. Use identical synthetic
  data, note the sample size and distinguish cold starts from repeated requests. Check phones first.
- Show the shell immediately. Resolve the session and server zone before querying financial periods.
  Load editors on demand and keep all routes available offline. Protect sign-out during cache writes.
- Request only the fields and periods a screen uses. Cancel superseded reads. Keep totals independent
  of pagination. Compare exact results across transfers, partial repayments, split shares and date boundaries.
- Bound work per page and per background job. Keep external network waits outside database transactions.
  Prefer a targeted query over caching calculated balances. Verify plans before adding indexes or infrastructure.
- Run performance experiments against disposable data only. Record regressions as well as improvements.

## 4. Working on the code (people and agents)

- **Run it:** see `README.md` → *Run locally*. Backend tests: `cd backend && ./mvnw test`. Frontend check:
  `cd frontend && npm run build` (runs `tsc -b`). Both must pass, because CI runs the same.
- **Check UI changes on a phone-sized screen (≈390px) and on desktop, in light and dark mode.**
  Use the relevant [interaction checks](ux-checks.md) for changed flows.
- **Test data is made up.** `backend/seed/seed_mock_data.py` fills a local database. Never put real names,
  account numbers, statements, emails, SMS or passwords in code, tests, fixtures, commits or issues.
- **Keep changes small and in the existing style.** Match what's nearby: naming, component use, comment tone.
  Comments explain *why*. Write user-facing text for a non-technical reader.
- **Don't commit or push unless asked**, and don't rewrite history. Record user-visible changes in
  `CHANGELOG.md` under *Unreleased*.
- When a change touches money maths (balances, splits, transfers, budgets), add or update a test and check
  the totals against the mock data before and after.
