import { defineField, defineType } from "sanity";

// All money fields are whole PAISE (integers) to avoid rounding errors.
const paise = (name: string, title: string) =>
  defineField({ name, title: `${title} (paise)`, type: "number", validation: (r) => r.integer().min(0) });

export const appUser = defineType({
  name: "appUser", title: "User", type: "document",
  fields: [
    defineField({ name: "name", type: "string", validation: (r) => r.required() }),
    defineField({ name: "username", type: "string", validation: (r) => r.required().lowercase() }),
    defineField({ name: "passwordHash", type: "string", hidden: true }),
    defineField({ name: "role", type: "string", options: { list: ["admin", "staff"] }, validation: (r) => r.required() }),
    defineField({ name: "status", type: "string", options: { list: ["active", "blocked"] }, initialValue: "active" }),
    defineField({ name: "passwordChangedAt", type: "datetime", readOnly: true }), defineField({ name: "passwordChangedBy", type: "string", readOnly: true }),
    defineField({ name: "sessionVersion", title: "Sign-out counter (admin signs a user out by raising it)", type: "number", readOnly: true, initialValue: 0 }),
    defineField({ name: "deletedAt", title: "Deleted at (soft delete)", type: "datetime", readOnly: true }),
  ],
  preview: { select: { title: "name", subtitle: "username" } },
});

export const flat = defineType({
  name: "flat", title: "Flat", type: "document",
  fields: [
    defineField({ name: "number", type: "string", validation: (r) => r.required() }),
    defineField({ name: "flatType", type: "string", options: { list: ["2BHK", "3BHK"] }, validation: (r) => r.required() }),
    defineField({ name: "occupancy", type: "string", options: { list: ["Owner", "Tenant", "Vacant"] }, validation: (r) => r.required() }),
    defineField({ name: "currentOccupantId", type: "string", readOnly: true }), defineField({ name: "startedAt", type: "datetime" }),
    defineField({ name: "ownerName", type: "string", validation: (r) => r.required() }),
    defineField({ name: "ownerMobile", type: "string" }),
    defineField({
      name: "tenant", type: "object",
      fields: [
        defineField({ name: "name", type: "string" }),
        defineField({ name: "mobile", type: "string" }),
        defineField({ name: "moveIn", type: "date" }),
      ],
    }),
    paise("monthlyOverride", "Monthly maintenance override"),
    paise("annualOverride", "Annual charge override"),
    paise("nocOverride", "NOC fee override"),
    paise("openingArrears", "Opening arrears"),
    defineField({ name: "nocPending", type: "boolean", initialValue: false }),
    defineField({ name: "deletedAt", title: "Deleted at (soft delete)", type: "datetime", readOnly: true }),
    defineField({ name: "deletedBy", type: "string", readOnly: true }), defineField({ name: "deleteReason", type: "string", readOnly: true }),
  ],
  preview: { select: { title: "number", subtitle: "ownerName" } },
});

export const settings = defineType({
  name: "settings", title: "Rates and settings", type: "document",
  fields: [
    defineField({ name: "societyName", type: "string" }),
    paise("monthly2Bhk", "2BHK monthly"), paise("monthly3Bhk", "3BHK monthly"), paise("monthlyVacant", "Vacant flat monthly"),
    defineField({ name: "vacantPercent", title: "Vacant flat pays (% of normal)", type: "number", validation: (r) => r.min(0).max(100) }),
    paise("annual2Bhk", "2BHK annual"), paise("annual3Bhk", "3BHK annual"), paise("annualVacant", "Vacant flat development"), paise("noc", "NOC fee"),
    paise("openingCash", "Opening cash balance"), paise("openingBank", "Opening bank balance"),
  ],
});

export const counter = defineType({
  name: "counter", title: "Counter", type: "document",
  fields: [defineField({ name: "value", type: "number", readOnly: true }),
    defineField({ name: "startNo", title: "First receipt number", type: "number", readOnly: true }),
    defineField({ name: "skips", title: "Numbers skipped on purpose", type: "array", readOnly: true, of: [{ type: "object", fields: [defineField({ name: "from", type: "number" }), defineField({ name: "to", type: "number" })] }] })],
});

export const loginLock = defineType({
  name: "loginLock", title: "Login lock", type: "document", readOnly: true,
  fields: [defineField({ name: "username", type: "string" }), defineField({ name: "fails", type: "number" }), defineField({ name: "lastAt", type: "datetime" }), defineField({ name: "lockedUntil", type: "datetime" })],
});

export const auditLog = defineType({
  name: "auditLog", title: "Audit log", type: "document", readOnly: true,
  fields: [
    defineField({ name: "at", type: "datetime" }), defineField({ name: "by", type: "string" }),
    defineField({ name: "action", type: "string" }), defineField({ name: "detail", type: "text" }),
    defineField({ name: "snapshot", title: "Deleted record (JSON)", type: "text" }),
  ],
  orderings: [{ title: "Newest", name: "new", by: [{ field: "at", direction: "desc" }] }],
});

export const charge = defineType({
  name: "charge", title: "Charge / adjustment", type: "document", readOnly: true,
  fields: [
    defineField({ name: "flat", type: "string" }), defineField({ name: "occupantId", type: "string" }),
    defineField({ name: "kind", type: "string", options: { list: ["maintenance", "annual", "noc", "levy", "other", "adjustment"] } }),
    defineField({ name: "amountPaise", title: "Amount (paise, negative = reduction)", type: "number" }),
    defineField({ name: "period", type: "string" }), defineField({ name: "note", type: "string" }),
    defineField({ name: "invoice", title: "Invoice month that raised it", type: "string" }), defineField({ name: "transferId", type: "string" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
  ],
});

export const payment = defineType({
  name: "payment", title: "Payment / receipt", type: "document", readOnly: true,
  fields: [
    defineField({ name: "receiptNo", type: "number" }), defineField({ name: "flat", type: "string" }), defineField({ name: "occupantId", type: "string" }),
    defineField({ name: "amountPaise", type: "number" }),
    defineField({ name: "mode", type: "string", options: { list: ["cash", "bank"] } }),
    defineField({ name: "utr", type: "string" }), defineField({ name: "covers", type: "string" }),
    defineField({ name: "forPeriod", title: "Paid for (month YYYY-MM or year)", type: "string" }), defineField({ name: "forPeriodTo", title: "Paid for, last month", type: "string" }),
    defineField({ name: "receivedBy", type: "string" }), defineField({ name: "at", type: "datetime" }),
    defineField({ name: "balanceAfterPaise", type: "number" }),
    defineField({ name: "depositId", type: "string" }),
    defineField({ name: "sharedAt", type: "datetime" }), defineField({ name: "sharedBy", type: "string" }),
    defineField({ name: "cancelledAt", type: "datetime" }), defineField({ name: "cancelReason", type: "string" }),
    defineField({ name: "cancelledBy", type: "string" }),
  ],
  preview: { select: { title: "receiptNo", subtitle: "flat" } },
});

export const cashDeposit = defineType({
  name: "cashDeposit", title: "Cash deposit", type: "document", readOnly: true,
  fields: [
    defineField({ name: "slip", type: "string" }), defineField({ name: "amountPaise", type: "number" }),
    defineField({ name: "paymentIds", type: "array", of: [{ type: "string" }] }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
  ],
});

export const expense = defineType({
  name: "expense", title: "Expense", type: "document", readOnly: true,
  fields: [
    defineField({ name: "category", type: "string", options: { list: ["water", "electricity", "salary", "misc"] } }),
    defineField({ name: "amountPaise", type: "number" }),
    defineField({ name: "mode", type: "string", options: { list: ["cash", "bank"] } }),
    defineField({ name: "date", type: "date" }),
    defineField({ name: "payee", title: "Vendor / paid to / person", type: "string" }),
    defineField({ name: "period", title: "Bill or salary month (YYYY-MM)", type: "string" }),
    defineField({ name: "status", type: "string", options: { list: ["paid", "outstanding"] } }),
    defineField({ name: "paidDate", type: "date" }),
    defineField({ name: "ref", type: "string" }), defineField({ name: "note", type: "string" }),
    defineField({ name: "billGroup", title: "Part-paid bill: id of the original bill", type: "string" }),
    defineField({ name: "billTotalPaise", title: "Part-paid bill: full bill amount (paise)", type: "number" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
    defineField({ name: "cancelledAt", type: "datetime" }), defineField({ name: "cancelReason", type: "string" }), defineField({ name: "cancelledBy", type: "string" }),
  ],
  preview: { select: { title: "category", subtitle: "date" } },
});

export const balanceAdjustment = defineType({
  name: "balanceAdjustment", title: "Cash / bank balance update", type: "document", readOnly: true,
  fields: [
    defineField({ name: "account", type: "string", options: { list: ["cash", "bank"] } }),
    defineField({ name: "previousPaise", title: "Book balance before (paise)", type: "number" }),
    defineField({ name: "newPaise", title: "Balance set to (paise)", type: "number" }),
    defineField({ name: "deltaPaise", title: "Correction (paise, negative = reduction)", type: "number" }),
    defineField({ name: "note", type: "string" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
  ],
  preview: { select: { title: "account", subtitle: "note" } },
});

export const bankWithdrawal = defineType({
  name: "bankWithdrawal", title: "Bank withdrawal (bank to cash)", type: "document", readOnly: true,
  fields: [
    defineField({ name: "amountPaise", type: "number" }), defineField({ name: "date", type: "date" }),
    defineField({ name: "ref", title: "Cheque / slip / ATM reference", type: "string" }), defineField({ name: "note", type: "string" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
    defineField({ name: "cancelledAt", type: "datetime" }), defineField({ name: "cancelReason", type: "string" }), defineField({ name: "cancelledBy", type: "string" }),
  ],
  preview: { select: { title: "ref", subtitle: "date" } },
});

export const invoice = defineType({
  name: "invoice", title: "Invoice (monthly bill to a flat)", type: "document", readOnly: true,
  fields: [
    defineField({ name: "flat", type: "string" }), defineField({ name: "occupantId", type: "string" }), defineField({ name: "period", title: "Month (YYYY-MM)", type: "string" }),
    defineField({ name: "invoiceNo", type: "string" }), defineField({ name: "issueDate", type: "date" }), defineField({ name: "dueDate", type: "date" }),
    defineField({ name: "lines", type: "array", of: [{ type: "object", fields: [defineField({ name: "label", type: "string" }), defineField({ name: "amountPaise", type: "number" })] }] }),
    defineField({ name: "previousPaise", title: "Balance brought forward (paise)", type: "number" }),
    defineField({ name: "totalPaise", title: "Total payable when issued (paise)", type: "number" }),
    defineField({ name: "issued", title: "Issued to resident", type: "boolean", initialValue: true }),
    defineField({ name: "batchId", title: "Bulk generation batch", type: "string" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
  ],
  preview: { select: { title: "invoiceNo", subtitle: "flat" } },
});


export const occupant = defineType({
  name: "occupant", title: "Flat occupant history", type: "document",
  fields: [
    defineField({ name: "flat", type: "string", validation: r => r.required() }),
    defineField({ name: "personName", title: "Occupant name", type: "string", validation: r => r.required() }),
    defineField({ name: "role", type: "string", options: { list: ["Owner", "Tenant"] }, validation: r => r.required() }),
    defineField({ name: "mobile", type: "string" }),
    defineField({ name: "startDate", type: "date", validation: r => r.required() }),
    defineField({ name: "endDate", type: "date" }),
    defineField({ name: "isCurrent", type: "boolean", initialValue: true }),
    defineField({ name: "createdBy", type: "string" }), defineField({ name: "createdAt", type: "datetime" }),
  ],
  preview: { select: { title: "personName", subtitle: "flat" } },
});

export const balanceTransfer = defineType({
  name: "balanceTransfer", title: "Occupant balance responsibility transfer", type: "document", readOnly: true,
  fields: [
    defineField({ name: "flat", type: "string" }), defineField({ name: "fromOccupantId", type: "string" }),
    defineField({ name: "toOccupantId", type: "string" }), defineField({ name: "amountPaise", type: "number" }),
    defineField({ name: "effectiveDate", type: "date" }), defineField({ name: "note", type: "text" }),
    defineField({ name: "by", type: "string" }), defineField({ name: "at", type: "datetime" }),
  ],
});

export const accountingMonth = defineType({
  name: "accountingMonth", title: "Monthly closing statement", type: "document", readOnly: true,
  fields: [
    defineField({ name: "period", type: "string" }), defineField({ name: "status", type: "string", options: { list: ["closed", "reopened"] } }),
    defineField({ name: "openingResidentOutstandingPaise", type: "number" }),
    defineField({ name: "currentChargesPaise", type: "number" }), defineField({ name: "collectionsPaise", type: "number" }),
    defineField({ name: "closingResidentOutstandingPaise", type: "number" }),
    defineField({ name: "expenseBillsPaise", type: "number" }), defineField({ name: "expensePaymentsPaise", type: "number" }),
    defineField({ name: "expenseOutstandingPaise", type: "number" }),
    defineField({ name: "cashOpeningPaise", type: "number" }), defineField({ name: "bankOpeningPaise", type: "number" }), defineField({ name: "cashClosingPaise", type: "number" }), defineField({ name: "bankClosingPaise", type: "number" }),
    defineField({ name: "snapshot", type: "text" }), defineField({ name: "priorSnapshots", type: "array", of: [{ type: "object", fields: [defineField({name:"snapshot",type:"text"}),defineField({name:"closedAt",type:"datetime"}),defineField({name:"closedBy",type:"string"}),defineField({name:"reopenedAt",type:"datetime"}),defineField({name:"reopenedBy",type:"string"})] }] }), defineField({ name: "closedBy", type: "string" }),
    defineField({ name: "closedAt", type: "datetime" }), defineField({ name: "reopenedBy", type: "string" }), defineField({ name: "reopenedAt", type: "datetime" }),
  ],
});

export const schemaTypes = [appUser, flat, settings, counter, auditLog, loginLock, charge, payment, cashDeposit, expense, balanceAdjustment, bankWithdrawal, invoice, occupant, balanceTransfer, accountingMonth];
