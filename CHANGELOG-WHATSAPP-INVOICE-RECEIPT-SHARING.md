# Invoice and Receipt WhatsApp Sharing Update

## Changes
- Reworked invoice list entries into compact resident-focused rows with invoice number, full recipient name, flat, billing period, due date, status, and outstanding balance.
- Added a WhatsApp document-share action to invoice rows and the invoice detail page. On browsers/devices supporting file sharing, the generated invoice PDF is passed to the native share sheet so WhatsApp can send it as an attachment. Desktop fallback opens the resident's WhatsApp chat with a prepared message; download the PDF and attach it before sending.
- Reworked receipt list entries to use the same visual layout and added WhatsApp PDF sharing, with the receipt recipient resolved from the occupant linked to that payment when available.
- Moved invoice and receipt edit/delete controls under a compact Manage disclosure so routine sharing and viewing actions remain prominent.
- Successful native receipt sharing records the existing shared timestamp/audit event through `markShared`.
- Preserved the existing accounting, invoice, payment, receipt numbering, edit/delete and audit actions.

## Verification
- TypeScript/TSX syntax transpilation passed for all four changed TSX files.
- A full `tsc --noEmit` / Next build could not be run in this packaging environment because project dependencies were not installed; `npm ci` did not complete before the environment timeout. Run `npm ci` and `npm run typecheck` in the Windows project folder after extracting this ZIP.
