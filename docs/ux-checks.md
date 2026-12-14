# Hisaab interaction checks

Use a disposable local database and fictional data. Follow *Run locally* in the README and
seed with `backend/seed/seed_mock_data.py`. Keep the original backup and a record of balances,
transaction counts, card dues and splits. Run the backend tests and frontend build in §4 of
[the principles](principles.md) first.

Run `cd frontend && npm test` for the account row regression cases. In the browser, compare the
active group totals with the underlying accounts. Check one card with a limit and one without.
Open a row, cancel an adjustment, inspect a recent entry and open the full filtered history.
Archive and restore a mock account and verify both its balance and its history.

## Quick tab changes

On a phone and tablet, tap More from Home, then tap Activity while the highlight crosses it.
Activity should open and stay selected. Repeat with Splits and check that the highlight still slides.

## First use

Give someone unfamiliar with Hisaab a goal from the table without showing the expected result.
After five seconds ask what the screen means, what to tap and what will happen. Record the first
tap and any hesitation. Check in particular whether they can distinguish outstanding, remaining
due and paying the bank. Hisaab only records payments.

## Regression cases

| Task | Check |
|---|---|
| Skip the name and add an account | Manual entry works with mail and SMS disconnected. Opening Settings shows setup status. |
| Edit a ₹125 expense to ₹200 on a different account yesterday | Original account recovers ₹125. Destination decreases ₹200. Only yesterday includes the expense. |
| Divide ₹1,200 equally between three including yourself | Your share is ₹400. Others owe ₹800. Over-allocation blocks saving. Removing the split asks first. |
| Transfer ₹500 between accounts | Source decreases ₹500, destination increases ₹500. The entries are linked. Income and spending stay unchanged. |
| Transfer outside Hisaab | Only one outgoing entry. The same account cannot be both source and destination. |
| Review two similar payments | Compare shows both amounts, dates and accounts. Opening either and closing returns to the review. |
| Adjust a card balance | Remaining due stays visible. Check the difference before saving. No payment appears. |
| Record ₹500 against a ₹2,000 bill | Remaining due is ₹1,500. Try with neither, either or both entries already present. Each account changes once in total. |
| Retry a payment after a lost response | The stale submission fails. Review shows the linked payment. A second genuine ₹500 payment requires an explicit separate entry. |
| Receive alerts after manual entry | An identifiable matching debit and card credit attach once. An unrelated equal expense remains separate. A bill notice alone never adds ledger entries. |
| Import a statement | Verify new, merged and skipped counts. Check old and proposed starting balances. Changing decisions clears adjustment consent. Password storage starts off. |
| Cancel archive, sender trust, reset or deletion | No change to records or permissions. Errors preserve editable input. |

## Layout and recovery

- Check 320, 360, 390, 430, 768 and 1280px in both themes. Increase text size and try long names
  and lakh amounts. Check text bounds separately from the extended tap area.
- Navigate with Tab and Shift+Tab. Escape closes the top sheet. Verify the keyboard leaves the
  submit action reachable and Back restores the list position.
- Close a nested sheet with Escape twice in quick succession. The parent should stay open and
  scroll should remain locked until the final sheet disappears. Check focus after switching sheets.
- Simulate slow requests, offline saving and a failed response. Check inline feedback and retries.
- Compare untouched rows with the baseline. Verify changed totals against the expected differences.

## Overview regression checks

- Load another page across a day boundary. Check totals before and after against all matches.
- Follow a category from a selected day, month and budget. Compare personal shares. Go back.
- Compare the first days of a month, leap day and the last day of a shorter month.
- Check both debt directions, an unrelated equal payment, partial payment and reversed balance.
- Preview a holdings replacement and cancel. Verify every holding is unchanged.
- Check offline errors separately from empty results. Repeat on phone and desktop in both themes.

## Visual checks

- Check 320, 360, 390, 430, 768 and 1280px in both themes. Compare heights, gaps and the
  selected surface against the canvas. Repeat key screens with enlarged text and long values.
- Switch between all holdings, stocks and funds. Check zero, one and two groups, then open details.
- Combine date, account and transfer filters. Open a report category and clear all filters.
  Scroll to the last row. Verify that text and actions remain readable and tappable.
- Open information, setup and history with the keyboard. Close with Escape. Check the previous
  focus, filter and scroll position. Verify that cancelling a sheet keeps the underlying draft.

## Motion regression checks

Run against mock data with at least 100 Activity entries. Repeat at phone and desktop widths.
Switch Reduce Motion on and off while the app is open.

- Open Activity and change Transfers. Check the summary, search position and first group. Only
  the first eight rows of that group may rise. Load more must append results without replaying
  entrances. Check that closing a transaction farther down returns to the same row.
- Add one transaction matching the current results. Only the new row should highlight. Repeat a
  search or switch filters and verify existing results do not highlight as new.
- Open Date and press Tab. Focus should land on Account. Escape should close only the top
  picker. Try a second tap during dismissal and verify that it cannot change the previous choice.
- In Add account, enter four digits under More details and change Reduce Motion. Check the draft
  and focus. Collapse and press Tab immediately. Focus must skip closing fields.
- On Home, choose Later. The review surface should stay in place while the question changes.
  Check a failed save with a delayed response. The draft and inline error should remain, and only
  one request should be sent. Never simulate a failure by interrupting a live payment.
- Check normal and over-limit cards. The initial fill should agree with the displayed percentage,
  capped at a full track. Change a value and check the amount updates before the bar settles.
  With Reduce Motion, both should change immediately.
- Switch net worth ranges rapidly with network throttling. Controls should stay available and
  the last range chosen should win. Check Insights labels and bar selection, settlement feedback,
  and investment refreshes with unchanged and changed prices.
- In a production build, count CSS animation starts during filtering and pagination. Inspect
  layout shifts separately from expected movement of the Load more button. Test frame pacing on
  a physical phone before claiming a device frame rate.
