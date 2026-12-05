# Society Ledger – functional update

This update is based on the existing Next.js + Sanity application source. It is not a standalone prototype or a rebuild.

## Implemented in this update

### Flat management
- Owner mobile and tenant mobile are optional; blank numbers no longer block saving.
- Mobile numbers can be added or changed later from the flat edit screen.
- The Add Flat form is limited to flat, owner, and tenant details.
- Individual flat maintenance, development, and NOC overrides are managed separately from the Add Flat form and remain supported.
- Flat details now show invoice history for staff and administrators, as well as receipt/payment history.

### Rates and invoice creation
- Added explicit standard vacant-flat maintenance and development rate fields while retaining the previous vacant percentage as a backward-compatible maintenance fallback.
- Added a separate NOC charge selection to invoice creation; Other charges remain description-based one-time charges.
- Invoice creation supports Single and Bulk modes.
- Bulk selection supports all flats, selected flats, 2 BHK, 3 BHK, vacant, owner-occupied, and tenanted groups.
- Added a review step before invoice generation.
- Existing per-flat overrides take precedence over category rates.
- NOC, maintenance, and development charge duplication is guarded by flat and billing period.

### Invoice administration
- Added Issued / Not issued state and invoice-list filters for issued, not issued, paid, partially paid, and unpaid.
- Added admin invoice amount amendment and deletion for invoices created individually or in bulk.
- Amendment reason is optional.
- Invoice amount changes create a balancing ledger charge so flat balances recalculate while existing receipts remain intact.
- If the revised bill is below payments already received, the flat balance can show a credit/refund due.
- Invoice deletion removes the invoice and its charge entries for that flat/period; receipts are retained.
- Invoice amendments/deletions are written to the Audit Log with before/after snapshots. Amendment details are not displayed on invoice cards, invoice details, flat pages, or receipt pages.

### Receipt administration
- Existing admin receipt edit/delete controls are retained.
- Receipt editing now also supports changing the flat and receipt date.
- Receipt edits and deletions are recorded in the Audit Log; edited-by / edited-at metadata is no longer written to the payment record or shown on the receipt page.
- Receipt sharing actions are also recorded in the Audit Log.

### Mobile navigation
- Administrator mobile navigation now follows Home, Flats, central Quick Add, Invoices, More.
- Quick Add opens a bottom sheet with Add Flat, Create Invoice, Receive Payment, and Add Expense.
- The sheet closes on navigation and has a close control.

## Important validation note

A TypeScript syntax transpilation check passed for 98 application, component, library, schema, and test files. A full `npm run typecheck`, Vitest run, and Next.js production build could not be completed in this environment because project dependencies are not installed and the npm dependency download did not complete. The month-balance arithmetic was separately exercised with a local runtime check; this is not a substitute for the full project test suite. Run the following locally before deployment:

```bash
npm ci
npm run typecheck
npm test
npm run build
```

No production credentials are included. Existing environment variables and Sanity project configuration remain required.

## Expense liability workflow and expense dashboard
- The month expense entry form now lets an administrator choose `Paid now` or `Pay later · Liability`.
- Recording an unpaid bill does not reduce cash or bank. The bill remains outstanding and is carried in the liability total until payment is recorded.
- Outstanding bills now expose a `Pay now` workflow supporting full or partial payment, payment date, and cash/bank source (with bank reference when applicable).
- The Expenses page now includes month-wise bill totals, payments against the selected bill month, actual payments made during the selected month, and total outstanding liabilities across all months.
- Bills remain grouped under their original bill month; later payments do not rewrite the bill period.

## 24 November 2026 – Flat dashboard month balance correction

- Flat list and flat detail dashboard figures now use a month-scoped balance: current-month charges plus unpaid previous balance brought forward, less payments received in the current month.
- Historical paid invoices are excluded from the current payable figure. Full historical charges and receipts remain in the ledger/history.
- Added pure accounting tests for six cleared monthly invoices and a partially unpaid previous month.
- Expense liability workflow from the 24 November expense update remains included: record bill as Pay later/liability, partial/full later payments, and separate bill-period vs payment-period reporting.

## 24 November 2026 – Occupant history and responsibility handover

- Added a dedicated occupant record for each flat, with owner/tenant identity, role, mobile, start/end dates, and one active current account. Vacant flats retain the owner as the responsible account for charges.
- Existing flat-level charges, invoices, receipts, and opening arrears are attributed once to the occupant currently recorded on the flat. This migration preserves the existing financial records and does not delete them.
- Owner/tenant identity changes from the edit-flat form are blocked; use the new **Occupants & handover** workflow so a handover cannot silently rewrite the historical person.
- New invoices and charges are assigned to the occupant responsible on the invoice/charge effective date. Existing invoices and receipts retain their original occupant account after a handover.
- The handover workflow lets an administrator retain the former occupant's unpaid balance or transfer a specified amount. A transfer is recorded separately and posts an equal debit/credit adjustment to the two occupant accounts, so the same debt is not counted twice.
- Admins can receive payments against current or former occupant accounts. Receipt PDFs and receipt images now identify the actual payer account, not whichever occupant happens to be current today.
- Added occupant-wise dues reporting, occupant selection on flat statements, and occupant attribution in charge and receipt registers.
- Added audited occupancy-date corrections with overlap checks and protection against changing dates covered by a closed month.

## 24 November 2026 – Monthly accounting and close

- Added a Monthly accounting & closing page linked from the dashboard. It previews opening resident outstanding, current-month charges, collections, closing resident outstanding, bills recorded, actual expense payments, outstanding liabilities, and cash/bank opening and closing balances.
- Monthly statements include flat- and occupant-wise balances, preserve a snapshot when closed, and can be printed. Previous closing revisions are retained when an administrator reopens and recloses a month.
- Reopening and closing are explicit administrator actions and are written to the Audit Log.
- Closed periods are protected against new/edited invoices, receipts, expense entries, occupancy changes, and charges until an administrator reopens the relevant month.
- Dashboard month navigation now supports viewing prior accounting months. Historical month figures use the occupant responsible for that period (invoice recipient where available), while the flat's live dashboard remains scoped to the current occupant.
- The reports overview now shows current-month charge, carry-forward, current-month collections, and current outstanding rather than lifetime cumulative charges. The outstanding-dues report lists current and former occupant accounts separately.

## Validation and deployment notes

- Syntax transpilation: 98 TypeScript/TSX files, zero syntax diagnostics.
- Accounting arithmetic spot-check: passed for six fully cleared monthly charges (zero outstanding), current unpaid month (one monthly charge outstanding), former occupant balance isolation, and explicit transfer-in posting.
- Full TypeScript typecheck, Vitest suite, and production build remain unverified because dependencies could not be installed in this execution environment. Run locally before deployment:

```bash
npm ci
npm run typecheck
npm test
npm run build
```

- Apply the updated Sanity schema definitions to the existing Sanity project before using occupant history, balance transfers, and monthly closing. Keep a database backup before first use. Existing Sanity data is not deleted by this update.
- No production credentials are included; retain the existing `.env.local` values and Sanity project configuration.
