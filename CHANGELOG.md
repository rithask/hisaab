# Changelog

Every notable change, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and versions follow [Semantic Versioning](https://semver.org/). See [docs/versioning.md](docs/versioning.md) for
how to pick the next version and cut a release.

Write entries for the person running the app, not for developers: what they'll notice, and anything they
must do when upgrading (marked **Upgrade:**).

## [Unreleased]

## [0.23.0] - 2026-12-14

### Added
- Open Bill history on a credit card to see one statement per month. Matching alerts and PDFs never add another charge.

### Changed
- Activity filters show their full outline and respond to taps along the top edge.
- Reopening Paste SMS quickly keeps your new draft. Copy shows a checkmark only after the clipboard confirms success.
- Activity briefly highlights a single new entry on the first page without moving your scroll position.
- Menus, forms and tabs follow Reduce Motion changes without a reload. Tab continues from the dropdown field.
- Review cards keep a steady background. Saving forms show progress and prevent duplicate submissions.
- Updated split balances and investment values highlight briefly. Desktop details ease into view.
- Progress bars start at the current value and move as it changes. Net worth keeps range controls available while loading.
- Activity keeps the first rows’ entrance animation and shows additional results immediately.
- Full-width buttons shrink less when pressed. Reduce Motion keeps buttons at their normal size.
- Tab skips fields as soon as you collapse them, keeping keyboard focus in the form.
- With Reduce Motion enabled, notices, errors and confirmations appear without a pop-in animation.
- With Reduce Motion enabled, progress bars and the net worth chart show current values immediately.
- Quick taps on bottom tabs and segmented controls now select the option under your finger while the highlight moves.
- On desktop, keyboard focus returns to the date field after choosing a date, clearing it or pressing Escape.
- The To review card stays still while loading when Reduce Motion is enabled.
- Centred dialogs open and close instantly with Reduce Motion enabled.
- Skip page and list entrance animations when Reduce Motion is enabled.
- Mobile bottom sheets slide a short distance as they fade and open instantly with Reduce Motion.
- Keep the page still while a dialog closes and return keyboard focus when it disappears.
- Keep API tokens restricted when the last allowed account or category is deleted.
- Reject invalid financial entries and prevent a payment from being linked to multiple transfers.
- Archive settled people and restore them from Splits. Existing shares stay editable. Accounts and people with financial history cannot be deleted.

**Upgrade:** Take a full backup before upgrading. To roll back, restore that backup with the previous image.

## [0.22.0] - 2026-12-14

### Changed
- Show when a refresh returns no prices.
- Start Home data and display code together after sign-in. Opening another screen skips Home code.
- Narrow candidate payments during statement matching while respecting earlier matches and estimated amounts.
- Compress larger scripts, styles and JSON responses when the browser supports gzip.
- Show online data without waiting for offline storage cleanup.
- Refresh up to four stock prices together and retain the last quote if a lookup fails.
- Calculate long reporting periods using grouped shares and repayments.
- Build only the requested net worth history while carrying earlier balances forward.
- Cancel superseded Activity searches and load additional rows without recounting all matches.
- Load Home balances and recent activity together, with secondary checks in a separate request.
- Skip unused breakdowns when comparing periods in Insights and Year in review.
- Refresh affected views after edits and keep unrelated screens cached.
- Load transaction and message editors when opened.
- Show the loading screen immediately and check the session and time zone together.
- Open Insights, Investments and Year in review without loading the Net worth chart library.
- Pick dates directly in Insights. Use one message status filter, shorter Activity filters and inline bank support at PDF selection.
- Keep long filters clear of results, give chart labels space and show complete yearly highlights.
- Keep account names and payment dates readable, show precise budget amounts and review statement account changes before saving.
- See daily spending and top places in Insights, open income from Received and read yearly highlights directly.
- Open archived accounts, settled splits, guides and bill details in named views. See who owes whom directly in small split lists.
- Give All, Stocks and Funds equal space. Add investments from the header and refresh prices beside the portfolio value.
- Add transactions from Home and Activity headers. Keep filters clear of search and show amount and sorting directly.
- Make search, filters and view selectors easier to see in both themes.
- Search Activity as you type, add a payment and filter by date or account. Split rows show your share.
- Explore categories, merchants and income from Insights. Back restores expanded breakdowns.
- Splits separates what you owe from what others owe you. Choose a payment and preview the resulting balance.
- Home puts recent activity above seasonal highlights. Upcoming bills and subscriptions have separate views.
- Budgets shows remaining amounts and contributing transactions. Removing a budget or rule asks for confirmation.
- Preview a holdings CSV before importing. Missing stocks stay unless you confirm removal. **Upgrade:** reopen any import in progress.
- Review messages, confirm card bills and find older alerts. Statements are grouped by account.
- Search categories and rules, check pending refunds separately and inspect estimated net worth on demand.
- On wide screens, inspect transactions, people, bills, budgets and holdings beside their lists.

### Fixed
- Activity totals cover the full filter selection, including days split across pages.
- Insights and annual reports preserve dates and direction in Activity and compare equivalent periods.
- Failed checks no longer imply everything is clear. Retrying a stale settlement requires a fresh balance.

## [0.21.0] - 2026-12-13

### Changed
- Group More and Settings destinations and keep status badges.
- Show account and card balances separately on Home and simplify review actions.
- Make setup optional steps explicit and offer alert setup after accounts.
- Expose transaction actions and explain payee renames before saving.
- Keep Save stable and show split totals and errors beside the fields.
- Choose both accounts or an external destination for manual transfers.
- Keep remaining due visible and separate bill details from balance adjustments.
- Review and link existing bank debits and card credits before recording payments.
- Reconcile identifiable late bank alerts with a single manual card payment.
- Clarify backup, reset and access decisions and hide unavailable email import.
- Show mail setup on demand and confirm sender trust and message removal.
- Compare flagged payments on Home and simplify insights and bill explanations.
- Show import effects before saving and make PDF password storage opt-in.
- Keep transaction actions in sync and confirm split removal and transfer reversal.
- Keep keyboard focus inside open sheets and support larger labels.
- Keep Settings at the top of More and restore list position on Back.
- Keep the payment action visible while checking for matches.
- Open account details before editing bank, cash and card accounts.
- Keep bill editing, adjustments and recording payments in one account sheet.
- Group active accounts and show dues, usage bars and available credit in compact rows.
- Separate balance adjustments from account configuration and guard repeated saves.
- Show the latest three entries and link to full account activity including transfers.
- Compare bank and card balances side by side on desktop.
- Identify the amount remaining after partial bill payments.

## [0.20.0] - 2026-12-13

**Upgrade:** Take a backup before upgrading. This release adds database columns for net worth and card bills (V16–V18). To roll back, restore the pre-upgrade backup before starting the previous image.

### Added
- Credit card bills from standalone SMS and email alerts appear in Accounts & cards. Repeated alerts never add spending or payments. Imported statements and your corrections take precedence.

### Changed
- Activity shows balance adjustments even with transfers hidden. Spending totals use your own share and label partial results.
- Correct a balance as of a past date or opt in to remembering a verified alert’s account digits when moving a payment.
- To check flags conflicting transfers, excessive allocations, statement differences and imports that might explain an adjustment. Existing records remain untouched.
- Backups stop stalled database dumps and check the archive before rotating older copies.
- Offline edits fail immediately instead of waiting to save on reconnect. Sign-out locks the app while the server is unreachable.
- Credit cards separate the statement due from total outstanding. Check the bill, confirm the amount or record a payment from another account.
- Net worth includes money you owe people. Today’s chart uses live totals and marks earlier reconstructed figures as estimates.
- Edit the amount, date or account of a payment. Equal and percentage splits follow amount corrections. Linked payments and repayments are checked before saving.
- Accounts & cards shows today’s balance when editing. Correct it with a separate, reversible adjustment that leaves the opening balance intact.

## [0.19.0] - 2026-12-01

### Changed
- **Splitting a payment you already have** opens in its own short window over the payment, instead of squeezing
  into the list under More. A saved split shows with a plain **Edit** link.
- **Windows open the iPhone way.** A form has **Cancel** at the top left instead of "‹ Back" (its Save button
  stays at the bottom), something you only look at, such as a transaction, has **Done** at the top right, and a
  short choice, such as "To which account?", "Who paid you back?" or a date, rises from the bottom only as tall
  as it needs, over the dimmed page; tap outside it to close.
- **The app uses your device's own font**, San Francisco on iPhone and Mac, instead of Inter, so it looks native
  and has one file less to download. Body text is a little larger.
- **Activity's filters pick the account and the category from a list**, as when adding a payment, instead of long
  rows of buttons.
- **A new tab bar on phones**: a capsule floating just above the bottom of the screen, as on iPhone, with a pill
  that glides to the tab you're on. The tabs are Home, Activity, Splits and **More**, which replaces the menu
  button on Home and lists everything else: **Investments** (no longer a tab of its own), Accounts & cards,
  Insights, Repeating, Budgets, Statements and Settings.
- **Add a transaction with the blue + on Home**, floating above the tab bar at the right. It steps aside while you
  scroll down and comes back when you scroll up.
- **Back buttons name where they go** ("‹ More", "‹ Settings", "‹ Home") instead of a plain "‹ Back".
- **Small buttons are easier to tap**: every button, chip and switch now takes taps across at least 44 × 44 points,
  Apple's minimum, without looking any bigger.

## [0.18.0] - 2026-11-30

### Added
- **Card bills paid from a bank, with no email from the card**, now pay the card too. When a payment from your bank
  looks like a card's bill (it's what the card owes, or it names the card's bank or number, or it went to CRED),
  To check asks "Paying your … bill?"; **Yes** adds the payment on the card and links the two, so the card's
  balance and "Pay your card" are right and the bill isn't counted as spending. On any payment, "Money moved
  between my accounts" now asks **which account** it went to and does the same. If the card's own alert turns up
  later, it's recognised as that payment, not counted again.

### Removed
- **Card rewards** (cashback and points per card, and the Rewards switch in Settings → Features) are gone.
  **Upgrade:** upgrading deletes the saved reward settings (each card's programme, points balance and special
  rates). The automatic backup taken before the upgrade still has them; going back to 0.17.0 needs that backup
  restored first, since the older version won't start on the upgraded database.

### Fixed
- An address the app doesn't have (an old bookmark, such as the Rewards page, or a mistyped one) opens Home instead
  of a blank page.

## [0.17.0] - 2026-11-24

### Added
- **ICICI Bank credit card** alert emails are now read ("Transaction alert for your ICICI Bank Credit Card"): amount,
  merchant, card and date. Their time has no am or pm, so it's read as the latest of the two that isn't after the
  email arrived. ICICI is a bank you can pick for an account, its addresses are trusted like the other banks', and
  bank SMS from ICICI are recognised. Refunds and payments on the card aren't read yet and wait for review.

## [0.16.0] - 2026-11-24

### Changed
- Adding a transaction: the account, category and time each open a **dropdown list** instead of a row of chips.
  Accounts are grouped (cards, then bank and cash) with their last 4 digits and balance; categories can be
  searched. The account picked for you is now the one you use most for that kind of payment (your usual card
  for spending, your usual bank account for money in), not Cash.
- **Sharing a payment is one choice, "Shared"**, instead of three ("Someone else paid", "Split with friends",
  "Lent to someone"). Pick who paid (you or a friend) and who it's split between (the two are separate: picking who
  paid doesn't add them to the split); equal shares unless you change the amounts. The people you share with most come first, your last group is one tap (and you can add or remove
  people after), and someone new can be added right there without leaving the form. The same picker splits a
  payment later from its details, and records what a friend paid from their page ("I paid" there is now
  "Split a payment"). A friend's payment can now be split between more than two of you.
- **Adding a transaction fits on one screen** on a phone, with no scrolling: **Transfer** sits next to Spent and
  Received at the top, the currency is the ₹ in front of the amount (tap it to change), the account, category and
  time are one row, and Return on the amount moves on to the payee. Tapping **Now** opens your phone's own date and
  time picker in one tap ("Yesterday" is gone); a **Now** button next to it goes back to the current time.

## [0.15.0] - 2026-11-22

### Added
- **Axis Bank credit card** alert emails are now read ("Here's the summary of your Axis Bank Credit Card
  Transaction"): amount, merchant, card, date and time. Refunds and bill payments from the card aren't read yet and
  wait for review.
- **Axis Bank account credits** are now read: "your A/c no. XX… has been credited with INR … on … by …" (the
  account comes first in these, so they used to wait for review). An internal transfer's codes are kept as its
  reference instead of being shown as the payee.
- Settings → What it learned shows **which email senders are trusted**: each bank's own addresses (built in, always
  trusted) and the senders you trusted yourself, with the date and a way to stop trusting one (its later alerts
  wait for review again; what was already recorded stays).

### Fixed
- When something fails on the server, the message now carries a short **reference** (for example "ref 3fa91c")
  that finds the full error in the server log. A request the app couldn't read no longer shows the server's
  internal parser message. Background jobs (mail sync, price updates, statements from email) now log every
  failure instead of dropping some silently.
- A bank alert email whose date can't be read is still recorded, at the time the email arrived, instead of being
  marked as an error. An impossible date (31 Feb) is no longer quietly read as a different day, and 12-hour times
  ("4:44 PM") are read.
- Alert emails from a bank's own address are only read by that bank's parsers, in a fixed order, so one bank's
  email can't be mistaken for another's. Forwarded alerts are still read by all of them.

## [0.14.0] - 2026-11-21

### Changed
- Faster, especially as your history grows. Activity loads a page of transactions with 10 database queries instead
  of 175, Home with 28 instead of 46, and Splits with 4 instead of 13; the database has indexes for looking up a
  transaction's splits and repayments. The app also opens with about 40% less to download: other pages load the
  first time you open them.
- With Budgets or Backups switched off, removing a budget and the backup actions are refused too, like the rest
  of a switched-off feature.
- A tidier, more consistent look: text, corners and colours now come from one small set of sizes and colours, so
  the same kind of thing looks the same on every screen. Buttons dip when pressed while rows just highlight, lists
  ease in when a page opens, and windows open and close the same way on phones and computers.
- **Upgrade:** take a backup first; this release adds database indexes (no data changes), so going back means
  restoring it.

## [0.13.0] - 2026-11-21

### Added
- **Gifts**, a spending category for presents you buy ("Gift" was only for money coming in). Reset puts it back
  with the other built-in categories.
- **Lent to someone** in Add transaction: pick the person, and the payment is recorded as all theirs. It isn't
  counted as your spending, needs no category and shows as "Lent to …". A repayment you link to someone reads
  "Paid back by …" instead of "No category", and To check no longer asks for a category for either.
- Splitting a payment while adding it can be **by amounts or percent**, not only equally. The form shows each
  share as you type and won't save a split that adds up to more than the payment.

### Changed
- On phones, forms and details open as full-screen windows with Back and the title at the top, instead of
  sheets sliding up, and their main button sits at the bottom of the screen. Wider screens keep the centred dialog.

### Fixed
- Picking people for a split no longer shrinks the row or selects the name on a long press; the circle just
  fills in with a tick.
- Statements and the Reset card squeezed their text into a narrow column; their buttons now sit under the text.
  The Reset button reads just "Reset".
- The date and time fields in Add transaction ran off the screen on iPhone; they now share the row. On iPhone
  and iPad, dates use Safari's own date picker.
- **Upgrade:** take a backup first; this release changes the database (it adds the Gifts category), so going
  back means restoring it.

## [0.12.0] - 2026-11-21

### Added
- **Reset** in Settings → Import & backups. Choose what to clear: money data (accounts, transactions, people,
  statements, investments, budgets, saved messages), what the app learned, categories (the built-in ones come
  back), settings, or connected apps (API tokens and the Pocket ID link). Each choice says what it would remove,
  the next step warns that it can't be undone, and you type "reset" to confirm. A backup is taken first, and if it
  fails nothing is reset. Your sign-in, your backups and how far mail reading has got are always kept, so old
  emails aren't imported again (Import older emails still brings them back).

## [0.11.0] - 2026-11-16

### Changed
- Home has one **To check** card instead of a list of links: a balance that's off, a repayment to confirm, a
  payment with no category, a message the app couldn't read, something that looks wrong. Each card asks one
  question with one-tap answers ("Yes / No", "Use the bank's balance / Ignore", the categories you use most);
  "Later" puts it at the back. When nothing needs you it says "All caught up".
- Inbox is now just the history of bank emails and SMS; mismatches and messages to review moved to To check.
- A transaction shows only the amount, payee, account, date and category. A set category is one row with
  "Change"; a guessed one asks "Right?". Splitting, marking a transfer, expecting a refund, linking a repayment,
  notes, tags, fixing what an alert read, the original message and Delete are under **More**. Anything already
  set (a split, a refund you're waiting for, a linked repayment, someone else paid) still shows up front.
- The menu is down to six places: Accounts & cards, Insights, Repeating, Budgets, Statements, Settings.
  **Repeating** is Bills and Subscriptions on one page (the old addresses still work). Tap the net worth number
  on Home for Net worth; rewards are a link under each credit card; Year in review is a row at the top of
  Insights (and a card on Home in December and January); unusual payments are To check cards; Categories &
  rules and Messages (the old Inbox) are in Settings. Pages opened from inside another one (Messages,
  Categories, Rewards, Net worth, a statement import) have a link back to it on every screen size.
- Adding a transaction is amount and where; the app fills in the account, category and time as one line of
  guesses you tap only to change. "Someone else paid", "Split with friends" (equally, you included), a note and
  "Between my accounts" are chips under **Also**.
- Splits: each person is one line ("owes you ₹300", "you owe ₹200", "all square") with a **Settle up** button.
  Settle up says where you stand, picks the money that most likely settled it (their name, or exactly the
  amount due) and offers one button; the amount, another payment, cash, and the direction are there to change.
  Repayments to confirm moved to To check.
- Plainer words throughout: "Between my accounts" instead of transfer, "You owe" instead of outstanding, "No
  category" instead of uncategorised, how a message is "worded" instead of its format, and messages are
  "recorded", "needs you", "couldn't read" or "skipped". Settings → Teaching is now **What it learned**. Notes on
  messages the app couldn't read say what to do instead of naming a parser.
- Home answers "am I okay?": one number, **You have** (cash in your accounts less what you owe on cards), with
  this month's spending and your net worth as small links under it, then To check, then Recent. Upcoming bills,
  This month, budgets and accounts moved off Home (Repeating, Insights, Budgets, Accounts & cards); a card due
  within 3 days is a To check card. "Show investments on Home" now applies to the net worth link.
- Settings → Features has four switches instead of ten: Budgets, Rewards, Automatic backups and the Data API.
  Bills, subscriptions, unusual activity, net worth, year in review and the extra Activity filters only watch
  your own data, so they're always on now. **Upgrade:** if you had turned any of those off, they come back on.
- Adding an account is the bank (one tap) and today's balance. The name is optional ("HDFC card", "Axis
  savings" when left empty). Last 4 digits, credit limit, statement and due days, and "as of" are under **More
  details**. Left empty, the last 4 digits are learned from the bank's first alert, when it's your only account
  of that kind at that bank.
- Sheets grow smoothly when you open extra fields in them: More details on an account, More on a transaction,
  the original message, and changing the amount or payment when settling up.
- Activity is a search box and one **Filter** button. The filter sheet has everything (money in or out,
  account, category or no category, when, amount, sort, and including money moved between your accounts);
  below the search box only what's set shows, each a chip you tap to remove, with Clear all.

### Fixed
- Deleting a transaction could do nothing: the browser's "Delete this transaction?" pop-up can be blocked
  (Safari, the installed app). It now asks in place, with any error shown right there. So does everything else
  that asked with a pop-up: deleting a person or category, removing a split payment or holding, discarding an
  import, "This isn't a transaction", forgetting a format or payee name, revoking an API token, unlinking a
  sign-in account and stopping rewards tracking.

## [0.10.0] - 2026-11-16

### Security
- Password sign-in is limited: after 5 wrong passwords in 15 minutes, that client is locked out for 15 minutes
  (also when linking a sign-in provider account). A right password clears the count. Lockouts are logged.
- Changes (anything but reading) are refused unless they come from the app's own pages. Before, a page on another
  of your subdomains (the same "site" to a browser) could post a form with your session. Refusals are logged.
  Scripts and API tokens aren't affected.
- Signing out only works from the app (a POST), so a link elsewhere can't sign you out.

### Added
- More useful logs, with ids and counts only, never amounts, payees or message text:
  - an audit log (`docker compose logs app | grep audit`): features switched, owner name changed, backups
    downloaded or started, accounts, categories, rules, people, transactions, holdings and repayments deleted,
    balances adjusted, learned formats and payee names forgotten;
  - one line at startup with the version, time zone and how sign-in, mail and features are set up;
  - each email and SMS and what became of it (recorded, needs review, duplicate, matched to the other channel's
    alert); statements read and imported, or why not; balance mismatches; holdings CSV imports;
  - what the app learned: formats taught, merged, refused, learned automatically or paused; categories learned and
    applied to earlier transactions; transfers linked; repayments suggested, confirmed or turned down.

### Fixed
- An unexpected error on a screen now shows a plain message instead of "Internal Server Error", and the server
  log records it with the request.
- Uploading a file that isn't a PDF as a statement said "Something went wrong"; it now says the file isn't a
  readable PDF.
- On Splits, a person's progress bar (and the "settled" total at the top) now counts what they paid for you, so
  squaring off with "Someone else paid" fills the bar instead of leaving it empty.

## [0.9.0] - 2026-11-16

### Added
- **Someone else paid.** When a friend pays for both of you, record your share: in the add sheet pick
  **Paid from → Someone else**, or tap **"Rahul paid"** on their page. Choose half, all of it or an exact share.
  Your share counts in Insights and budgets, no account of yours is touched, and it comes off what they owe you.
  Nothing is learned from it (categories, payee names), so it never affects how bank alerts are sorted.
- Balances with people now go both ways: "Rahul owes you ₹300" or "You owe Rahul ₹150", and you can record paying
  someone back. A person's page shows one history of what each of you paid and paid back, with **I paid** and
  **Rahul paid** buttons. What you owe people is taken off your net worth.
- **Repayments you can link yourself.** Open money that came in and tap **"Repayment from someone?"** (or
  **"Paying someone back?"** on money you sent, when you owe someone): pick the person, with those who owe you
  first, and check the amount. On a person's page, **record a payment** by picking the money it came in, or
  **Cash or another account**. Linked money no longer counts as income (or spending).
- When you link a payment from a sender whose name doesn't match the person (e.g. "MUHAMMED FAZ" for Fazil), that
  name is remembered, so their next payment is matched by name whatever the amount.
- Repayments are looked for again when a balance changes: after a split, a "they paid" entry or a person's UPI name
  is changed, recent money nobody was linked to is checked, so money that arrived before you recorded the split is
  still matched. Money you send is suggested as paying someone back when you owe them. Suggestions also show on the
  person's page, with Yes / No.
- **Upgrade:** take a backup first; this release changes the database, so going back means restoring it.

## [0.8.1] - 2026-11-13

### Changed
- Clearer logs. Every failed Data API request is logged at warn with the reason the app was given (a request
  without a token and a hit rate limit too), and a server failure at error with its stack trace. Creating,
  changing and revoking API tokens is logged. A failed backup is logged at error. Saving or reading a statement
  PDF that fails, and requests refused by a database constraint, are logged with the real cause.

### Fixed
- A Data API request that failed on the server was logged as successful, and its answer now is a problem detail
  like the API's other errors.

## [0.8.0] - 2026-11-13

### Added
- Data API: `updated_since` on `GET /api/v1/transactions` returns transactions created or changed since a time,
  including edits to old ones, so an app can poll for what's new or changed. Transactions now carry `created_at` and
  `updated_at`. **Upgrade:** take a backup first; this release adds a database column, so going back to 0.7.0
  means restoring it.

## [0.7.0] - 2026-11-13

### Added
- API tokens, in Settings → Security. Each token has a name, does one job, and stays within the limits you set:
  - **Send SMS**: what the SMS token did. Each phone can now have its own, and you can revoke one without the other.
  - **Read transactions**: payee, category, amount, account and time, for a day or since a day. Limit it to some
    categories (e.g. only Fuel, for a mileage app), some accounts, and money out only.
  - **Add transactions**: e.g. a cash spend from a Siri shortcut. It shows as "Added by" the token's name.
  - **Read balances**: account balances and card dues, e.g. for a widget.
  - **Read totals**: totals by category, account, month or day, counted like the app's own screens.
- Data API (`/api/v1`), described in docs/api.md. It has a switch in Settings → Features and starts off.

### Changed
- **Upgrade:** SMS forwarding moved to `POST /api/v1/sms`, and the old single SMS token is gone. Create a *Send SMS*
  token in Settings → Mail & SMS, then update your phone's shortcut with the new URL and token. The body is JSON
  (`text`, `sender`, `received_at`); the old `X-Api-Key` header, plain-text bodies and other field names aren't
  accepted any more. Take a backup first: this release adds database tables and columns, so going back to 0.6.0
  means restoring that backup.
- Paste SMS in the Inbox works as before.

## [0.6.0] - 2026-11-12

### Added
- Pick a category while teaching a message, instead of opening the transaction again afterwards.
- Payments whose message has no payee name (an ATM withdrawal, interest, a bank charge) now learn their category
  too. Choose one once, while teaching or on the transaction, and later messages worded the same way get it. A
  payment with a payee is still categorised by its payee.

## [0.5.0] - 2026-11-12

### Changed
- Settings is split into sections (General, Features, Mail & SMS, Teaching, Security, Import & backups), each
  on its own page. On a wide screen the list of sections stays on the left. Sign out is also under Security.
- The refresh button on Invest spins while prices are updating.

## [0.4.0] - 2026-11-11

### Added
- Teaching has a safety net: every message you correct is kept with its right answer, and a newly learned format
  is refused if it would make any of them read differently. You're told when that happens.
- Teach a message by tapping it: tap the amount, tap the first and last word of the payee, pick the account. The
  payee is then read from every later message in that format, and you can show it under your own name ("Swiggy
  Instamart" for "SWIGGY*INSTAMART BLR").
- Bank emails can be taught too, the same way as SMS: open one in the Inbox and choose **Tell me what this is**
  (or **This was read wrong**). Its format is learned and its sender's domain is trusted from then on. Formats you
  teach for emails are used before the built-in bank readers, so a correction always wins.
- **Not a transaction**: for an offer, payment request or anything else that isn't money moving. The message is
  ignored, and later ones worded the same are skipped automatically (waiting ones too). It replaces Ignore in the
  Inbox; a recorded message can be marked too, which removes its transaction.
- A learned format that keeps reading messages wrong stops being used: after two corrections it's paused and its
  messages wait in Needs review. Settings → What it has learned shows how often each format was corrected, and
  paused ones can be resumed.
- The same kind of message in slightly different wording (a new footer, an extra word) is merged into one
  learned format instead of a near-copy, so wording it hasn't seen yet is read too. A merge is kept only if every
  message you taught still reads the same.
- Formats are also learned without you: when an SMS is read by the general rules and the reading is confirmed (the
  balance it prints adds up, or the alert email for the same payment agrees), its wording is learned, so the next
  one is read exactly. These show as "learned automatically" in Settings and are removed the first time one is
  corrected; they can never override something you taught.
- A transaction from an alert that was read wrong can be fixed from Activity: open it and choose **Wrong amount,
  direction or account? Fix it**. It's the same tap-to-mark form, the transaction is corrected in place (its
  category, notes, tags and split stay), and the message's format is learned.

- Categories carry over better:
  - a payee whose name mostly matches one you've filed gets the same category ("KAVERI PROVISIONS" after
    "KAVERI PROVISIONS STORE"); payments to people (UPI P2P) still need the exact name;
  - the same UPI ID gets the same category whatever name the bank prints;
  - each payee keeps a count per category, so the majority wins and one odd purchase doesn't change the rest;
  - when you use two categories about equally for a payee, the amount picks the one you use for amounts like it.
- A category the app picked shows as "Suggested from your earlier choices"; tap it to confirm.

### Fixed
- Correcting a message that had already been recorded no longer replaces its transaction, so a category, notes,
  tags or split you'd added are kept.

### Changed
- When two learned formats fit a message, the one you taught most recently is used.

## [0.3.0] - 2026-11-11

### Fixed
- Two payments of the same amount close together (two ₹20 teas) are no longer recorded as one. Each alert email
  is matched with at most one SMS, and the reverse, and alerts with different reference numbers are never treated
  as the same payment.

### Security
- An alert email is recorded only when it comes from one of its bank's own domains (including the new `.bank.in`
  ones) and your mail provider didn't flag it as forged (DMARC/DKIM in its `Authentication-Results` header).
  Anything else waits in Inbox → Needs review with the reason. Bank statements in emails flagged as forged aren't
  saved.
- If your bank sends alerts from a domain the app doesn't know, open one in Needs review and choose
  **Trust <domain>**. The held emails from it are recorded then.

## [0.2.0] - 2026-11-11

### Added
- A calendar for every date in the app (transaction and payment dates, account "as of", refund due dates, points
  balance date, Activity's date range, importing older emails): a sheet on phones, a dropdown on larger screens,
  with a year view for going far back. Importing older emails also has shortcuts for 1, 3, 6 and 12 months ago.
- Importing older emails shows a progress bar (emails looked at, how many were new) and can be stopped.

### Fixed
- Importing older emails runs on the server: leaving Settings, or reloading, no longer resets the button while
  the import is still going.
- Importing older emails (and the regular mail check) fetches messages in batches, so large imports finish much
  faster.

## [0.1.0] - 2026-11-11

First release, for trying the app in production.

### Added
- Transactions from bank alert emails (IMAP: Gmail, iCloud) and from forwarded SMS (`POST /api/ingest/sms` with
  an API token). The SMS parser learns new message formats from your corrections.
- Accounts and credit cards with limits, billing cycles and due dates; balance-mismatch alerts.
- Categories that learn from manual corrections; tags; transfers between your own accounts; manual entries.
- Split payments with people, with repayments you confirm.
- Investments: Indian stocks and mutual funds with live prices.
- Statement PDF import (Canara, Axis bank, Axis MY Zone card, HDFC Swiggy card) with review before import,
  filling details into matching transactions; statements that arrive by email are read automatically.
- Insights by day, week and month.
- Optional features, each with a switch in Settings → Features:
  - Automatic nightly backups (database + statements in one zip), downloadable from Settings.
  - Upcoming bills, learned from payments that repeat.
  - Monthly budgets per category.
  - Net worth over time.
  - Year in review.
  - Advanced search in Activity (date range, amount range, sort).
  - Subscription watch: fixed-price payments that repeat, with alerts when a price goes up, a charge comes
    twice, a new one starts (often a free trial turning paid) or one stops.
  - Unusual activity: double charges, amounts far above your usual at a merchant, large first payments to
    new payees, foreign-currency and late-night spends. Mark any payment "I'm expecting a refund" and you're
    warned if the money hasn't come back by the date.
  - Rewards: describe each card's cashback or points rules (special rates, caps per cycle) and see what each
    billing cycle should earn, with refunds taking rewards back and cashback credits tracked.
- Install it as an app (PWA): home-screen icon, full screen, opens offline with the last-loaded data,
  shortcuts for Add transaction and Activity, and on Android, share an SMS straight into the app.
- Sign-in with a password and/or Pocket ID (or any OpenID Connect provider): standard discovery from the issuer
  URL, authorization code with PKCE, identity by issuer and subject. The provider decides who may sign in; the
  first sign-in asks before linking that account. Password sign-in can be hidden and the sign-in page can go
  straight to Pocket ID.
- The session cookie is marked Secure automatically on HTTPS (forwarded headers are trusted from private and
  Tailscale addresses), so the app works both behind Caddy and over plain `http://` on your network.
- Sign-in logging.
- Your time zone is a setting (`TZ`, default UTC): it decides where days, months and years begin. Times are
  stored in UTC; bank alerts, statements and card billing cycles are always read in India time.
- Docker image published to ghcr.io for every release; `compose.yaml` pulls it by version.
