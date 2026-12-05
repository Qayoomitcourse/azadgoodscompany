# Sanity transaction compatibility fix

This package fixes runtime errors caused by using the patch-builder `.set()` API on a Sanity transaction.

For Sanity Client 6.x, transaction updates now use `transaction.patch(documentId, { set: ... })` (and `unset` where required). The fix covers:

- Current occupant initialisation and legacy-record association (`lib/occupants.ts`)
- Invoice amendments (`app/invoice-actions.ts`)
- Receipt share tracking (`app/ledger-actions.ts`)
- Flat reactivation and occupant handover (`app/actions.ts`)

The CSS `align-items: end` compatibility warning was also changed to `align-items: flex-end`.

After extracting this project, retain the existing `.env.local` file in your working copy. Then restart the dev server. No Sanity data reset is required for this code fix.
