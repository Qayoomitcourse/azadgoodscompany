# Society Ledger implementation status

Source baseline: `society-ledger-functional-update(1).zip` (user's latest upload).

## Changes made in this working pass

- Added a Reports tab named **Single-month detail** with a month selector.
- Added a comprehensive selected-month report containing resident opening outstanding, current-month charges, collections, month-end resident balances, expense bills, expense payments, cash/bank movement, and current cash/bank balances.
- Added a Sanity `occupancyHandover` document type and a handover form on each flat's admin edit area.
- Handover records capture the outgoing/incoming occupant, effective date, outstanding amount at handover, admin's decision to keep responsibility with the previous occupant or transfer responsibility to the new occupant, remarks, and audit entry.
- Added occupancy handover history display to the flat detail page.

## Important implementation limitation — not production complete

The current application still stores the core resident charges and receipts primarily against the flat number. This pass records occupancy handovers and the admin's responsibility decision, but it does **not yet complete occupant-level allocation of every invoice, charge, receipt, payment, and opening balance**. Therefore the selected responsibility decision is currently recorded as history/audit metadata and does not yet create fully independent occupant sub-ledgers or change the flat-level balance calculation. Do not deploy this pass as the final occupant accounting implementation until that allocation and reconciliation work is completed.

## Verification

- ZIP extraction succeeded before editing.
- `npm ci` did not complete within the available execution window, so dependencies were unavailable.
- TypeScript/build/test verification could not be completed. The attempted global `tsc --noEmit` reported extensive missing dependency/type-definition errors because `node_modules` was unavailable; this is not a successful typecheck.
