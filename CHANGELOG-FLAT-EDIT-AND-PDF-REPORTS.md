# Simpler flat edit, one-page receipts PDF, collection reports

## Flat profile
- **Edit** (admin) is now one short form: flat type, owner name and mobile, tenant name and mobile (only for tenanted flats). Press **Save**.
- Special rates, Add a charge, Increase/reduce dues and Delete flat are tucked into collapsed sections below the form.
- The Overview shows an **Edit** button on the flat, and on the owner and tenant cards.
- Correcting a name no longer makes a new NOC fee pending (this is what FLAT-PROFILE-UPDATE.md already promised). A real new tenant goes through **Owner / tenant change**, which still sets NOC pending.

## Receipts PDF
- **Receipts** page: "Download this list as PDF" uses the current search, dates and cash/bank filter.
  - **PDF on one page**: squeezed onto a single A4 page (landscape, or portrait for long lists, up to about 100 receipts). Longer lists continue onto extra pages instead of becoming unreadable.
  - **By date / By week / By month**: same, with a heading and cash/bank/total for each day, week (Mon to Sun) or month.
- Route: `/receipts/pdf?from=&to=&mode=&q=&group=day|week|month&fit=0|1&download=1` (staff and admin; no mobile numbers).

## Collection reports (Reports > Collections, admin)
- **Group by:** Date-wise, Weekly, Monthly or No grouping. **Show:** Totals only, or Every receipt.
- Every receipt row: date, receipt no., flat, paid by (owner/tenant), for (e.g. Monthly maintenance, November 2026), mode, reference, received by, amount.
- Filters: date range with quick buttons (Today, This week, This month, Last month, This year), one flat, cash/bank.
- **Download PDF**, **PDF on one page** and CSV for every report (`/reports/pdf`).

Files: `lib/periods.ts`, `lib/reportPdf.ts`, `lib/reports.ts`, `app/(app)/reports/*`, `app/(app)/receipts/*`, `components/FlatParts.tsx`, `app/(app)/flats/[id]/page.tsx`, `app/actions.ts`, `app/globals.css`, `tests/periods.test.ts`.

## Select receipts, one combined PDF
- **Receipts** page: every receipt has a tick box. Tick the ones you want (or **Select all shown**), choose English or اردو, press **Download**. You get one PDF with one receipt per page (16 ticked = 16 pages), in receipt-number order, in the same design as the single receipt PDF.
- Route: `/receipts/bundle?no=12&no=13...&lang=en|ur` (staff and admin, up to 200 at a time). Drawing code shared in `lib/receiptPdf.ts`; the single receipt PDF uses it too.

## Invoices: download many as one PDF (admin)
- **Invoices** page: every invoice has a tick box, and a "Download invoices as one PDF" panel sits above the list. One invoice per page, same design as the single invoice PDF.
  - **Selected:** tick invoices (or **Select all shown**) and press **Download selected**.
  - **By category:** All invoices, Unpaid, Part paid, Overdue, Paid, Issued, Not issued, 2BHK, 3BHK, Owner-occupied, Tenanted or Vacant, for **this month** or **all months**.
- The Filter box on the page has the same categories (new: Overdue, and the flat categories).
- Up to 300 invoices per download. Route: `/invoices/bundle?mode=selected&no=...` or `?mode=category&cat=unpaid&month=YYYY-MM&scope=month|all`.
- Code: `lib/invoicePdf.ts` (shared drawing), `lib/invoiceList.ts` (shared filtering), `components/InvoiceSelectBar.tsx`.
