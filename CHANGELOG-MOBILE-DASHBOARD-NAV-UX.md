# Society Ledger — mobile dashboard, quick actions and navigation refinement

## Interface changes

- Removed the four large administrator action tiles from the dashboard. Add flat, create invoice, record receipt and add expense are now available through the persistent mobile Quick Add control.
- Redesigned the dashboard accounting-period selector so the selected month, previous/next navigation and month review action stack cleanly on narrow screens.
- Refined the Monthly Accounting page header, month selector, print action and financial metric groups for mobile widths.
- Changed the administrator mobile bottom bar to Home, Quick Add and More. The More sheet provides the full navigation set, including Flats & occupants, Maintenance invoices, Payment receipts, Receive payment, Expenses, Cash & Bank, Financial reports, WhatsApp reminders, Monthly accounting, Activity history, Users and Settings.
- Kept staff navigation role-specific and retained direct Home, Flats and Receipts destinations.
- Added a secondary destination to each Quick Add item so users can open the relevant register after creating a record: Manage flats, View invoices, Payment receipts and View expenses.
- Added a clear existing-flat owner/tenant handover entry point from the Add Flat screen and Edit Flat form. It routes to the existing occupant handover workflow rather than overwriting occupant details, preserving the current history and balance-responsibility process.
- Added the missing calendar and plus icons used by the refined navigation.

## Data and workflow safeguards

- No Sanity schemas, stored documents, invoice calculations, payment/receipt actions, expense actions, authentication or accounting logic were changed.
- Existing occupant handover action remains the only owner/tenant change workflow. The new entry points route to that workflow so previous occupant records and the responsibility decision remain auditable.
- Existing routes are preserved.

## Validation

- TypeScript/TSX syntax transpilation passed for all six modified TSX files.
- A full dependency-backed typecheck and production build still need to be run in the user's Windows project environment.
