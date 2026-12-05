# Karachi Beach Residency: Society Ledger (Next.js + TypeScript + Sanity)

Step 1 and 2 of the build: schemas, login, user management, flats, and rates.

## Set up
1. Create a Sanity project: `npx sanity@latest init --env` (or sanity.io/manage), dataset `production`.
2. In sanity.io/manage > API > Tokens, create a token with **Editor** permission.
3. `cp .env.example .env.local` and fill in `SANITY_PROJECT_ID`, `SANITY_WRITE_TOKEN`, `NEXTAUTH_SECRET` (`openssl rand -base64 32`), and `ADMIN_PASSWORD`.
4. `npm install`
5. Optional: copy `flats.csv.sample` to `flats.csv` and list all 112 flats (amounts in rupees; blank charge = standard rate).
6. `npm run seed` creates the first admin, default rates, the receipt counter, and imports flats.csv.
7. `npm run dev` then open http://localhost:3000 and sign in.
8. `npm run studio` opens Sanity Studio (a back office view of the same data).

## Rules built in
- Money is stored as whole **paise**.
- The write token is used only in server code (`lib/sanity.ts` imports `server-only`).
- Every page and action re-reads the user from Sanity, so **blocking works immediately**.
- Admin-only actions are enforced in the server action, not just hidden in the UI.
- Delete is a soft delete. The last active admin cannot be blocked or deleted, and nobody can block themselves.
- Changes to users, flats, and rates write an `auditLog` document.

## Expenses, cash and bank
- **Expenses** (admin) are recorded the way the bill really looks: **water** with the vendor name, **electricity** with the bill month, **salary** with the person's name and salary month, **other** with a description.
- Each one is **Paid** (from cash or bank) or **Outstanding** (bill not yet paid). Outstanding bills do not touch cash or bank. Mark them paid from the list or the Edit page.
- **Cash in hand** = opening cash + cash receipts - paid cash expenses - cash deposited to bank. **Bank** = opening bank + bank receipts + cash deposited - paid bank expenses. Set opening balances under **Rates**.
- **Other** button (admin) beside **Receive** on each flat row adds maintenance, development charge, NOC, levy or other charges.

## Admin edit and delete
- **Receipts:** open a receipt to edit amount, mode, reference and purpose, or delete it. Works on deposited cash too: the bank deposit is adjusted and the change is logged.
- **Receipt numbers are serial** (0000001, 0000002 ...). **Delete removes the receipt** from every page and report; its full details live only in the audit log (Receipt deleted, with a "Re-add this receipt" link).
  - Delete the **last** receipt: its number is used again by the next receipt.
  - Delete one in the **middle**: the number becomes a *missing number*. Admin sees it on Receipts and Dashboard, and can add a receipt with that exact number (and the real date) from **Receive**. Staff cannot choose numbers.
  - A deliberate jump in Rates (e.g. 50 to 100) is remembered, so the skipped numbers are not reported as missing.
  - Receipts cancelled under the old rule: run `npm run purge-cancelled` (dry run), then `npm run purge-cancelled -- --go`.
- **Flats:** edit from the Edit tab; delete from the same tab (type the flat number to confirm). Soft delete: receipts stay on record so balances do not change. To restore, clear `deletedAt` on the flat in Studio.
- **Mobile numbers** must be 11 digits starting with 0, e.g. 01341234567. Older 10-digit numbers must be corrected the next time a flat is saved.

- **Receipts page** (`/receipts`, admin and staff): every receipt newest first, with search (receipt no, flat, name, reference), date range and cash or bank filters. It shows totals for the filtered list and opens the full receipt. It never shows mobile numbers.

## Mobile layout
- On phones the top menu is replaced by a bottom bar with icons: admin sees Home, Flats, Expenses, Reports, More; staff see Flats, Receive, Cash, More. **More** opens a sheet with the rest (Receive payment, Cash & Bank, Bulk charges, Add charge, Audit log, Users, Rates, Sign out). Screens wider than 800px keep the top menu.
- The sign-in page is the landing page: green gradient, emblem, large society name heading, tagline, and the sign-in card.

## Cash and bank balance update (admin only)
- On **Cash & Bank**, admin types the real bank balance or cash count and a reason. The app stores the difference as a dated **balance correction** (never overwrites history), shows it in the reconciliation and a Balance corrections list, and writes an audit entry (`balance.update`: old balance, new balance, difference, reason). Staff can view balances but cannot change them (enforced in the server action).

## Charges
- **Bulk charges** (admin): pick the month (or year), then tick the flats to charge (search, filter by type or occupancy, select all). Flats already charged for that period, by bulk run **or** by hand, are marked "Already charged" and skipped; the rest are charged. If every selected flat is already charged, an error asks you to revise the month.
- **Add charge** for one flat: a duplicate maintenance month or annual year is refused with "already charged to flat X. Please revise the month". The check is the same one bulk uses.
- Monthly maintenance and annual charges can only be added through these two paths (they need a month or year); the flat's Edit page only adds NOC, levy and other charges.

## Privacy
- **Owner mobile numbers are hidden from staff**: not sent to the browser, not searchable, and not placed inside WhatsApp links. Staff see "Hidden (admin only)". Tenant numbers remain visible.

## Reports (admin)
Receipts register, outstanding dues, flat statement, expenses (full list with salary, electricity, water and other: vendor/person, bill month, status, paid from cash or bank, reference, entered by, and totals per person/vendor), bills outstanding, income vs expenses by month (with per-category totals and balance corrections). Each can be printed / saved as PDF or downloaded as CSV for Excel.

## Next steps
Before going live: set the Studio's access to admins only (or do not deploy it), and schedule `npm run backup`.

## Branding
- Logo: `components/Logo.tsx` (badge drawn from the building). Icons in `public/icons/`. Receipts use `lib/logoPng.ts`.
- The app installs as **Karachi Beach** (`NEXT_PUBLIC_APP_NAME`). After changing icons or the name, bump `V` in `public/sw.js`; phones must reinstall the app to see a new name.
- Dashboard: hero with total funds, quick actions, toned KPI cards, dues ring and six-month chart (`components/Dash.tsx`).

## Safety and upkeep (v13)
- **Login lockout:** 5 wrong passwords in a row lock that account for 15 minutes (`lib/lockout.ts`). The lock is written to the audit log. Only real accounts are tracked.
- **Backups:** `npm run backup` writes `backups/ledger-YYYY-MM-DD.json` (no password hashes). Run it nightly and copy the file somewhere outside Sanity. Deleted receipts live only in the audit log, so this matters.
- **Tests:** `npm test` runs the receipt-numbering rules (`tests/receiptRules.test.ts`).
- **Flat numbers** may only use letters, digits and a dash (e.g. A-105), because they become part of record IDs.
- Deleting the only receipt in a bank-deposit slip removes the empty slip.
- Receipts print "Remaining outstanding" because that figure is a snapshot from the day the receipt was made.
- Dashboard cards are tappable (receipts, expenses, flats, cash and bank).

## New in v14
- **Stay signed in:** staff and admin stay signed in on their device (90 days, renewed on every use). There is no idle logout. Users tap **Sign out**, or an admin ends a session from **Users** (**Sign out** per user, or **Sign out all other users**). This raises the user's `sessionVersion`, so every older session stops working on its next request. Blocking or deleting a user still works immediately.
- **Receipt QR verification:** every receipt image and PDF carries a signed QR code. Scanning opens `/verify/<no>?k=...` (public, no sign-in), which says whether the receipt matches the records (number, flat, amount, date, mode; never names or phones). A receipt edited after it was issued no longer matches its old QR. Set `APP_URL` and keep `NEXTAUTH_SECRET` stable: changing the secret makes old QR codes stop verifying.
- **Urdu receipts:** the receipt page has an English / اردو switch. Urdu works for the image, the PDF (the picture placed on the page) and the WhatsApp text. The Urdu font (Vazirmatn, OFL) is embedded in `lib/urduFont.ts`. Please have an Urdu speaker review the wording in `lib/urdu.ts`.
- **Bank withdrawals (admin):** on **Cash & Bank**, move cash from bank to cash in hand with a cheque / slip reference. It is a transfer, not income or an expense, shows in both reconciliations and can be deleted with a reason (blocked if the cash was already spent).
- **Partial bill payments (admin):** in **Expenses > Payment**, change the amount before paying. The bill splits into a paid part and the balance (still outstanding); deleting a part payment puts the amount back on the bill.
- **Invoices and reminders (admin):** **Invoices** page: pick a month, tick flats, Generate. Each invoice lists the month's charges, balance brought forward and total, with a PDF. **WhatsApp** and **اردو** buttons open WhatsApp with a reminder (tenant's number if tenanted, otherwise the owner's); you tap Send, then **Mark sent**. `vercel.json` runs `/api/cron/invoices` on the 3rd of each month (set `CRON_SECRET`); run Bulk charges first. Optional `INVOICE_DUE_DAY` (default 10).
- **Staff home (`/home`):** one big **Receive a payment** button, a flat search, Receipts, Cash & deposit, and today's totals.

## v15: simpler main screens
Admin menu: **Dashboard, Flats, Invoices, Receipts, Expenses** (Cash & Bank, Reports, Audit log, Users, Rates sit beside or under More on phones). Staff: **Home, Receive, Flats, Receipts**.
- **Invoices replace "Add charge" and "Bulk charges".** `Invoices > + New invoice`: tick Monthly maintenance, Development charge (annual) and any number of Other charges (description + amount), then apply to **All flats, Selected flats, Vacant flats, Owner-occupied or Tenanted**. Every flat's invoice also shows its **arrears brought forward**, so one invoice holds maintenance, development charge, arrears and other charges. Maintenance and development charges are never added twice for the same flat and month/year; the same other charge is not added twice in one invoice month. `/charge` and `/charges` now redirect to the new form. Staff can no longer add charges (admin only).
- **Invoices list:** each month's invoices with Paid / Part paid / Unpaid, WhatsApp and Urdu reminders, and a button to make invoices for flats that owe money but have none.
- **Receipts acknowledge payments received.** Receive asks what the payment is for: a month (or several months), the development charge year, NOC, levy, arrears, or "Other" with your own text. The receipt (image, PDF, Urdu, list, search) shows it, e.g. "Monthly maintenance · November 2026". Admin can open the owner's or the tenant's WhatsApp chat; **Share on WhatsApp** sends the receipt picture to anyone in the phone's contacts (staff cannot see owner numbers, so Share is how staff send to owners).
- **Expenses** is one simple page per month (see v16). The old Summary, Staff and Payment tabs were removed.

## v16
- **Invoices open any time (admin).** Every invoice row has **Open**, **PDF** and **Download**. The Invoices page can **find an invoice in any month** (flat, name, invoice no.), and each flat's page lists its invoices with Open / Download PDF.
- **Issue date and due date.** The New invoice form has both (issue date defaults to today; due date follows the invoice month's due day, `INVOICE_DUE_DAY`, until you pick one). They are stored on the invoice and printed on the invoice page, the list and the PDF. Invoices made before this change show the day they were created as the issue date. Status shows Paid / Part paid / Unpaid / **Overdue**.
- **Receipts:** "Received with thanks from", amount and amount in words, **Invoice No.**, **Invoice month** and **Remaining outstanding** (or "Nil - fully paid"). The invoice is found from the month the payment is for (or, for NOC/levy/arrears, the flat's latest invoice). Receipts of flats with no invoice print without the invoice rows. Image, English PDF, Urdu and the WhatsApp text all follow this. The Urdu receipt is a little taller (800 x 660). Please have an Urdu speaker check the new wording in `lib/urdu.ts` (`receivedThanks`, `invoiceMonth`, `remaining`, `nilPaid`).
- **Password reset (admin).** **Users > Reset password** under any user sets a new password (no old password needed); that user is signed out everywhere and any login lock is cleared. **Change my password** on the admin's own row needs the current password. Both are written to the audit log (never the password).
- **Expenses, simplified.** Pick a month (or use the arrows), add an expense (type, name, date, amount, cash or bank), and see that month's list with Edit and Delete. No totals or summaries. Bills saved earlier as "outstanding" show "not paid yet"; open **Edit** and set Status to Paid when they are paid.
