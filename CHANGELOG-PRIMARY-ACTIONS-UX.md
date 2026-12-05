# Society Ledger — Primary Actions UX Update

## What changed
- Dashboard now presents four primary administrator actions: Add / Manage Flats, Create Invoice, Record Receipt, and Add Expense.
- Added a dedicated `/flats/new` screen using the existing `FlatForm` and `saveFlat` workflow. Existing flat editing remains available from the flat detail page.
- Added a dedicated `/expenses/new` screen using the existing `MonthExpenseForm` and `saveExpense` workflow. Existing expense editing remains available from each expense record.
- Updated the mobile Quick Add sheet to use the dedicated expense form and clearer receipt wording.
- Invoice PDF layout now has a clearer association heading, resident/flat/billing-period details, issue date, due date, itemized charges, arrears, total payable, and the requested Admin / Karachi Beach Residency Association authorization block.
- Invoice detail view also displays the requested issuer/signature information.\n- Existing invoices can now be amended line by line: descriptions, amounts, additional/removable charge lines, issue date, due date and issued status. Carried-forward arrears remain separately identified. Any total difference is reflected in the ledger and the amendment is recorded in the audit log.
- Added an optional opening-arrears field to the new-flat form.

## Existing rules intentionally retained
- Sanity remains the application data store and NextAuth remains the authentication flow.
- Monthly maintenance, development charges, NOC fees, other charges, and automatic arrears carry-forward continue through the existing invoice action.
- Receipts continue through the existing receipt/payment workflow.
- Paid and outstanding expenses continue through the existing expense accounting workflow.
- Existing audit logging and occupant handover logic remain unchanged.

## Validation
- Changed TypeScript/TSX files passed TypeScript transpilation syntax checks.
- A full dependency-backed typecheck/build was not completed in this environment because `npm ci` did not finish within the available execution window.
