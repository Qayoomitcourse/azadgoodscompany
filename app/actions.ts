"use server";
import { rno } from "@/lib/format";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { writer } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { toPaise } from "@/lib/money";
import { COUNTER_ID, LIVE, readCounter, topOf } from "@/lib/receipts";
import { clearFailures } from "@/lib/lockout";

/** Runs fn; on error redirects back with ?e=message, on success with ?m=message. */
async function guarded(path: string, fn: () => Promise<string | void>, okPath = path): Promise<never> {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    const err = e as { digest?: string; message?: string };
    if (typeof err.digest === "string" && err.digest.startsWith("NEXT_REDIRECT")) throw e;
    redirect(`${path}?e=${encodeURIComponent(err.message ?? "Something went wrong")}`);
  }
  redirect(msg ? `${okPath}?m=${encodeURIComponent(msg)}` : okPath);
}

const audit = (by: string, action: string, detail: string) =>
  writer.create({ _type: "auditLog", by, action, detail, at: new Date().toISOString() });
const activeAdmins = () =>
  writer.fetch<number>(`count(*[_type=="appUser" && role=="admin" && status=="active" && !defined(deletedAt)])`);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const MOBILE = /^0\d{10}$/; // 11 digits, e.g. 01341234567
const MOBILE_MSG = (who: string) => `${who} must be 11 digits starting with 0, like 01341234567`;

export async function createUser(fd: FormData): Promise<void> {
  await guarded("/users", async () => {
    const me = await requireUser(["admin"]);
    const name = str(fd, "name"), username = str(fd, "username").toLowerCase(), password = String(fd.get("password") ?? "");
    const role = fd.get("role") === "admin" ? "admin" : "staff";
    if (!name || !/^[a-z0-9._-]{3,30}$/.test(username)) throw new Error("Enter a name and a username of 3 to 30 letters or digits");
    if (password.length < 8) throw new Error("Password must be at least 8 characters");
    const dup = await writer.fetch<boolean>(`defined(*[_type=="appUser" && username==$u][0]._id)`, { u: username });
    if (dup) throw new Error("That username is already taken");
    await writer.create({ _type: "appUser", name, username, role, status: "active", passwordHash: await bcrypt.hash(password, 10) });
    await audit(me.username, "user.create", `${username} (${role})`);
    return `User ${username} created`;
  });
}

export async function changeUserStatus(fd: FormData): Promise<void> {
  await guarded("/users", async () => {
    const me = await requireUser(["admin"]);
    const id = str(fd, "id"), to = str(fd, "to");
    if (!["active", "blocked", "deleted"].includes(to)) throw new Error("Invalid action");
    const u = await writer.fetch<{ _id: string; username: string; role: string; status: string } | null>(
      `*[_type=="appUser" && _id==$id && !defined(deletedAt)][0]{_id,username,role,status}`, { id }
    );
    if (!u) throw new Error("User not found");
    if (u._id === me._id && to !== "active") throw new Error("You cannot block or delete your own account");
    if (u.role === "admin" && u.status === "active" && to !== "active" && (await activeAdmins()) <= 1)
      throw new Error("At least one active admin is required");
    const set = to === "deleted" ? { deletedAt: new Date().toISOString(), status: "blocked" } : { status: to };
    await writer.patch(id).set(set).commit(); // soft delete: old records keep their references
    await audit(me.username, `user.${to}`, u.username);
    return `User ${u.username}: ${to}`;
  });
}

/**
 * Admin only. Sets a new password for any user, including the admin's own account.
 * - For another user: the old password is not needed. All of that user's devices are signed out, and a login lock is cleared, so they sign in again with the new password.
 * - For the admin's own account: the current password must be typed (a phone left unlocked cannot be used to take over the account). This session stays signed in.
 */
export async function resetPassword(fd: FormData): Promise<void> {
  await guarded("/users", async () => {
    const me = await requireUser(["admin"]);
    const id = str(fd, "id"), pw = String(fd.get("password") ?? ""), again = String(fd.get("confirm") ?? "");
    if (pw.length < 8) throw new Error("Password must be at least 8 characters");
    if (pw !== again) throw new Error("The two passwords do not match");
    const u = await writer.fetch<{ _id: string; username: string; passwordHash: string } | null>(`*[_type=="appUser" && _id==$id && !defined(deletedAt)][0]{_id,username,passwordHash}`, { id });
    if (!u) throw new Error("User not found");
    const self = u._id === me._id;
    if (self && !(await bcrypt.compare(String(fd.get("current") ?? ""), u.passwordHash))) throw new Error("Your current password is not correct");
    const patch = writer.patch(id).set({ passwordHash: await bcrypt.hash(pw, 10), passwordChangedAt: new Date().toISOString(), passwordChangedBy: me.username });
    if (!self) patch.setIfMissing({ sessionVersion: 0 }).inc({ sessionVersion: 1 }); // signs the user out everywhere
    await patch.commit();
    await clearFailures(u.username);
    await audit(me.username, "user.password", self ? `${u.username} changed own password` : `${u.username} password reset by admin`); // never log the password itself
    return self ? "Your password was changed" : `Password for ${u.username} was reset. They are signed out and must use the new password`;
  });
}

/**
 * Admin only. Signs a user out of every device: raising `sessionVersion` makes all of that user's older sessions invalid on
 * their next request. With `all` set, every OTHER user is signed out (the admin stays in).
 */
export async function forceSignOut(fd: FormData): Promise<void> {
  await guarded("/users", async () => {
    const me = await requireUser(["admin"]);
    if (str(fd, "all")) {
      const ids = await writer.fetch<string[]>(`*[_type=="appUser" && !defined(deletedAt) && _id!=$me]._id`, { me: me._id });
      if (!ids.length) throw new Error("There is nobody else to sign out");
      const tx = writer.transaction();
      ids.forEach((id) => tx.patch(id, (p) => p.setIfMissing({ sessionVersion: 0 }).inc({ sessionVersion: 1 })));
      await tx.commit();
      await audit(me.username, "user.signout", `signed out all other users (${ids.length})`);
      return `Signed out ${ids.length} other user${ids.length === 1 ? "" : "s"}`;
    }
    const id = str(fd, "id");
    const u = await writer.fetch<{ username: string } | null>(`*[_type=="appUser" && _id==$id && !defined(deletedAt)][0]{username}`, { id });
    if (!u) throw new Error("User not found");
    await writer.patch(id).setIfMissing({ sessionVersion: 0 }).inc({ sessionVersion: 1 }).commit();
    await audit(me.username, "user.signout", u.username);
    return `${u.username} is signed out of every device`;
  });
}

export async function saveFlat(fd: FormData): Promise<void> {
  const mode = fd.get("mode") === "new" ? "new" : "edit";
  const number = str(fd, "number").toUpperCase();
  const errPath = mode === "new" ? "/flats/new" : `/flats/${encodeURIComponent(number)}`;
  await guarded(errPath, async () => {
    const me = await requireUser(["admin"]);
    if (!number) throw new Error("Flat number is required");
    if (!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(number)) throw new Error("Flat number can only use letters, digits and a dash, e.g. A-105");
    const occ = str(fd, "occupancy");
    if (!["Owner", "Tenant", "Vacant"].includes(occ)) throw new Error("Choose an occupancy");
    const flatType = fd.get("flatType") === "3BHK" ? "3BHK" : "2BHK";
    const ownerName = str(fd, "ownerName"), ownerMobile = str(fd, "ownerMobile");
    if (!ownerName) throw new Error("Owner name is required");
    if (ownerMobile && !MOBILE.test(ownerMobile)) throw new Error(MOBILE_MSG("Owner mobile"));
    const tName = str(fd, "tenantName"), tMobile = str(fd, "tenantMobile"), tFrom = str(fd, "tenantMoveIn");
    if (occ === "Tenant") {
      if (!tName) throw new Error("Enter the tenant name");
      if (tMobile && !MOBILE.test(tMobile)) throw new Error(MOBILE_MSG("Tenant mobile"));
    }
    const _id = `flat.${number}`;
    const old = await writer.fetch<{ tenant?: { name?: string }; ownerName?: string; occupancy?: string; nocPending?: boolean; deletedAt?: string; monthlyOverride?: number; annualOverride?: number; nocOverride?: number; openingArrears?: number } | null>(`*[_id==$id][0]{tenant,ownerName,occupancy,nocPending,deletedAt,monthlyOverride,annualOverride,nocOverride,openingArrears}`, { id: _id });
    if (mode === "new" && old && !old.deletedAt) throw new Error("That flat already exists");
    if (mode === "edit" && (!old || old.deletedAt)) throw new Error("Flat not found");
    // One NOC fee per tenancy. A new flat with a tenant starts with the NOC fee pending. Correcting a name here does NOT create a new one:
    // a genuinely new tenant goes through Owner / tenant change (changeOccupant).
    const nocPending = occ === "Tenant" ? mode === "new" || !!old?.nocPending : false;
    const unset: string[] = [];
    const set: Record<string, unknown> = { number, flatType, occupancy: occ, ownerName, nocPending };
    if (ownerMobile) set.ownerMobile = ownerMobile;
    else if (mode === "edit") unset.push("ownerMobile");
    if (fd.has("monthly") || mode === "new") { const v = toPaise(fd.get("monthly")); if (v == null) unset.push("monthlyOverride"); else set.monthlyOverride = v; }
    if (fd.has("annual") || mode === "new") { const v = toPaise(fd.get("annual")); if (v == null) unset.push("annualOverride"); else set.annualOverride = v; }
    if (fd.has("noc") || mode === "new") { const v = toPaise(fd.get("noc")); if (v == null) unset.push("nocOverride"); else set.nocOverride = v; }
    if (fd.has("arrears") || mode === "new") set.openingArrears = toPaise(fd.get("arrears")) ?? 0;
    if (occ === "Tenant") set.tenant = { name: tName, ...(tMobile ? { mobile: tMobile } : {}), moveIn: tFrom || undefined };
    else unset.push("tenant");
    if (mode === "new" && old) {
      const effective = new Date().toISOString().slice(0,10);
      const at = new Date().toISOString();
      const oldOccupant = await writer.fetch<{_id:string;startDate:string;personName:string}|null>(`*[_type=="occupant" && flat==$flat && isCurrent==true][0]{_id,startDate,personName}`,{flat:number});
      const occupantId = `occupant.${number}.${Date.now()}`;
      const opening = toPaise(fd.get("arrears")) ?? 0;
      const tx = writer.transaction().patch(_id, { set: { ...set, startedAt:at, currentOccupantId:occupantId, openingArrears:0 }, unset: [...unset, "deletedAt", "deletedBy", "deleteReason"] });
      if (oldOccupant) tx.patch(oldOccupant._id,{set:{isCurrent:false,endDate:oldOccupant.startDate >= effective ? effective : new Date(Date.parse(`${effective}T00:00:00Z`)-86400000).toISOString().slice(0,10)}});
      tx.create({_id:occupantId,_type:"occupant",flat:number,personName:occ==="Tenant"?tName:ownerName,role:occ==="Tenant"?"Tenant":"Owner",...(occ==="Tenant"?(tMobile?{mobile:tMobile}:{ }):(ownerMobile?{mobile:ownerMobile}:{})),startDate:effective,isCurrent:true,createdBy:me.username,createdAt:at});
      if (oldOccupant) tx.create({_type:"auditLog",by:me.username,action:"occupant.change",at,detail:`Flat ${number} reactivated: ${oldOccupant.personName} -> ${occ==="Tenant"?tName:ownerName}, effective ${effective}; prior invoices and receipts retained`,snapshot:JSON.stringify({previous:oldOccupant,new:{occupantId,name:occ==="Tenant"?tName:ownerName,role:occ,effective}})});
      if (opening > 0) tx.create({_id:`charge.opening.${number}.${Date.now()}`,_type:"charge",flat:number,occupantId,kind:"adjustment",amountPaise:opening,period:effective.slice(0,7),note:"Opening arrears assigned to re-added flat occupant",by:me.username,at});
      await tx.commit();
    }
    else if (mode === "new") {
      await writer.create({ _id, _type: "flat", ...set, startedAt:new Date().toISOString() });
      {
        const personName = occ === "Tenant" ? tName : ownerName;
        const mobile = occ === "Tenant" ? tMobile : ownerMobile;
        const occupantId = `occupant.${number}.${Date.now()}`;
        await writer.patch(_id).set({ currentOccupantId: occupantId }).commit();
        await writer.create({ _id:occupantId, _type:"occupant", flat:number, personName, role:occ === "Tenant" ? "Tenant" : "Owner", ...(mobile?{mobile}:{}), startDate:(tFrom || new Date().toISOString().slice(0,10)), isCurrent:true, createdBy:me.username, createdAt:new Date().toISOString() });
        const opening = toPaise(fd.get("arrears")) ?? 0;
        if (opening > 0) await writer.create({ _id:`charge.opening.${number}.${Date.now()}`, _type:"charge", flat:number, occupantId, kind:"adjustment", amountPaise:opening, period:new Date().toISOString().slice(0,7), note:"Opening arrears assigned to initial occupant", at:new Date().toISOString(), by:me.username });
        if (opening > 0) await writer.patch(_id).set({ openingArrears:0 }).commit();
      }
    }
    else {
      await writer.patch(_id).set(set).unset(unset).commit();
      const current = await writer.fetch<{_id:string;role:string}|null>(`*[_type=="occupant" && flat==$flat && isCurrent==true][0]{_id,role}`,{flat:number});
      if (current) {
        const personName = occ === "Tenant" ? tName : ownerName;
        const mobile = occ === "Tenant" ? tMobile : ownerMobile;
        const occupantSet: Record<string, unknown> = { personName, role: occ === "Tenant" ? "Tenant" : "Owner" };
        if (mobile) occupantSet.mobile = mobile;
        await writer.patch(current._id).set(occupantSet).commit();
      }
    }
    await audit(me.username, mode === "new" ? "flat.create" : "flat.update", number);
    return nocPending && !old?.nocPending ? `Saved. NOC fee is now pending for ${number}` : `Flat ${number} saved`;
  }, mode === "new" ? "/flats" : errPath);
}

export async function saveFlatRates(fd: FormData): Promise<void> {
  const number = str(fd, "number");
  await guarded(`/flats/${encodeURIComponent(number)}?tab=edit`, async () => {
    const me = await requireUser(["admin"]);
    const id = `flat.${number}`;
    const flat = await writer.fetch<{_id:string}|null>(`*[_id==$id && !defined(deletedAt)][0]{_id}`, { id });
    if (!flat) throw new Error("Flat not found");
    const set: Record<string, unknown> = {}, unset: string[] = [];
    for (const [field, key] of [["monthly", "monthlyOverride"], ["annual", "annualOverride"], ["noc", "nocOverride"]]) {
      const value = toPaise(fd.get(field));
      if (value == null) unset.push(key); else set[key] = value;
    }
    await writer.patch(id).set(set).unset(unset).commit();
    await audit(me.username, "flat.update", `${number}: individual charge rates updated`);
    return `Individual rates for flat ${number} updated`;
  });
}

/**
 * Admin chooses the number the NEXT receipt will get. It can never go back to a number that is already used.
 * Numbers skipped on purpose (e.g. jumping from 50 to 100) are remembered, so they are not reported as missing receipts.
 */
export async function saveReceiptStart(fd: FormData): Promise<void> {
  await guarded("/settings", async () => {
    const me = await requireUser(["admin"]);
    const n = Number(str(fd, "next"));
    if (!Number.isInteger(n) || n < 1 || n > 9999999) throw new Error("Next receipt number must be a whole number from 1 to 9999999");
    const [c, used] = await Promise.all([readCounter(), writer.fetch<number[]>(`*[${LIVE}].receiptNo`)]);
    if (!c) throw new Error("Could not read the receipt counter. Try again");
    const top = topOf(used, c);
    if (used.length && n <= top) throw new Error(`Receipt No. ${rno(top)} is already used. Start from ${rno(top + 1)} or higher`);
    const patch: Record<string, unknown> = { value: n - 1 };
    if (!used.length) { patch.startNo = n; patch.skips = []; }                      // nothing issued yet: this is simply where numbering begins
    else if (n - 1 > top) patch.skips = [...(c.skips ?? []), { _key: `s${Date.now()}`, from: top + 1, to: n - 1 }]; // deliberate jump forward
    await writer.patch(COUNTER_ID).ifRevisionId(c._rev).set(patch).commit();
    await audit(me.username, "receipt.start", `next receipt number set to ${rno(n)}`);
    return `Next receipt will be No. ${rno(n)}`;
  });
}

export async function saveSettings(fd: FormData): Promise<void> {
  await guarded("/settings", async () => {
    const me = await requireUser(["admin"]);
    const vac = Number(str(fd, "vacantPercent"));
    if (!Number.isFinite(vac) || vac < 0 || vac > 100) throw new Error("Vacant percentage must be 0 to 100");
    await writer.createOrReplace({
      _id: "settings", _type: "settings", societyName: str(fd, "societyName"), vacantPercent: vac,
      monthly2Bhk: toPaise(fd.get("monthly2Bhk")) ?? 0, monthly3Bhk: toPaise(fd.get("monthly3Bhk")) ?? 0,
      ...(toPaise(fd.get("monthlyVacant")) != null ? { monthlyVacant: toPaise(fd.get("monthlyVacant"))! } : {}),
      annual2Bhk: toPaise(fd.get("annual2Bhk")) ?? 0, annual3Bhk: toPaise(fd.get("annual3Bhk")) ?? 0,
      ...(toPaise(fd.get("annualVacant")) != null ? { annualVacant: toPaise(fd.get("annualVacant"))! } : {}), noc: toPaise(fd.get("noc")) ?? 0,
      openingCash: toPaise(fd.get("openingCash")) ?? 0, openingBank: toPaise(fd.get("openingBank")) ?? 0,
    });
    await audit(me.username, "settings.update", "rates changed");
    return "Rates saved";
  });
}


/**
 * Admin only. One simple action for "somebody left, somebody new arrived".
 * Old invoices, charges and receipts keep pointing at the previous person's account (occupantId); only NEW ones go to the new name.
 * kind: Tenant (new tenant) | Owner (flat sold, new owner is responsible) | OwnerOnly (owner sold, tenant stays) | Vacant (flat empty, owner pays).
 */
export async function changeOccupant(fd: FormData): Promise<void> {
  const flatNo = str(fd, "flat").toUpperCase();
  await guarded(`/flats/${encodeURIComponent(flatNo)}?tab=occupants`, async () => {
    const me = await requireUser(["admin"]);
    const flat = await writer.fetch<import("@/lib/types").Flat | null>(`*[_type=="flat" && number==$flat && !defined(deletedAt)][0]`, { flat: flatNo });
    if (!flat) throw new Error("Flat not found");
    const kindRaw = str(fd, "role");
    const kind = (["Tenant", "Owner", "OwnerOnly", "Vacant"].includes(kindRaw) ? kindRaw : "Tenant") as "Tenant" | "Owner" | "OwnerOnly" | "Vacant";
    const typed = str(fd, "personName"), mobile = str(fd, "mobile"), effective = str(fd, "effectiveDate");
    const decision = str(fd, "balanceDecision") || "retain";
    const at = new Date().toISOString();
    const name = kind === "Vacant" ? flat.ownerName : typed; // an empty flat is billed to the owner
    if (!name) throw new Error("Enter the new name");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) throw new Error("Enter a valid date");
    if (mobile && !MOBILE.test(mobile)) throw new Error(MOBILE_MSG("Mobile"));
    const books = await import("@/lib/books");
    if (effective > books.todayStr()) throw new Error("The change cannot be dated in the future");
    if (decision !== "retain" && decision !== "transfer") throw new Error("Choose what happens to the previous person's unpaid balance");

    // Owner sold but the tenant stays: the tenant is still billed, so no invoice or receipt moves. Only the owner name changes.
    if (kind === "OwnerOnly") {
      if (flat.occupancy !== "Tenant") throw new Error("This flat has no tenant. Use 'Flat sold' instead.");
      const set: Record<string, unknown> = { ownerName: name };
      const unset: string[] = [];
      if (mobile) set.ownerMobile = mobile; else unset.push("ownerMobile");
      await writer.patch(`flat.${flatNo}`).set(set).unset(unset).commit();
      await audit(me.username, "occupant.change", `Flat ${flatNo}: owner ${flat.ownerName} -> ${name}, effective ${effective}; tenant ${flat.tenant?.name ?? ""} continues, no invoice or receipt moved`);
      return `Owner of ${flatNo} changed to ${name}. The tenant continues and all past records are untouched.`;
    }

    await (await import("@/lib/month-lock")).assertMonthOpen(effective.slice(0, 7)); // validate first: nothing is written before this line
    const { ensureCurrentOccupant, occupantDue } = await import("@/lib/occupants");
    await ensureCurrentOccupant(flat, me.username, (flat.startedAt || "2000-01-01").slice(0, 10));
    const old = await writer.fetch<{ _id: string; personName: string; startDate: string; flat: string } | null>(`*[_type=="occupant" && flat==$flat && isCurrent==true][0]{_id,personName,startDate,flat}`, { flat: flatNo });
    if (old && effective <= old.startDate) throw new Error("The change date must be after the current person's start date");
    const role = kind === "Tenant" ? "Tenant" : "Owner";
    const newId = `occupant.${flatNo}.${effective.replaceAll("-", "")}.${Date.now()}`;
    const tx = writer.transaction();
    if (old) tx.patch(old._id, { set: { isCurrent: false, endDate: new Date(new Date(effective + "T00:00:00Z").getTime() - 86400000).toISOString().slice(0, 10) } });
    tx.create({ _id: newId, _type: "occupant", flat: flatNo, personName: name, role, ...(mobile ? { mobile } : {}), startDate: effective, isCurrent: true, createdBy: me.username, createdAt: at });
    if (kind === "Tenant") {
      // A new tenant means a new NOC fee is pending, same as when a tenant is added from the flat form.
      tx.patch(`flat.${flatNo}`, { set: { occupancy: "Tenant", currentOccupantId: newId, openingArrears: 0, nocPending: true, tenant: { name, ...(mobile ? { mobile } : {}), moveIn: effective } } });
    } else if (kind === "Owner") {
      tx.patch(`flat.${flatNo}`, { set: { occupancy: "Owner", ownerName: name, currentOccupantId: newId, openingArrears: 0, nocPending: false, ...(mobile ? { ownerMobile: mobile } : {}) }, unset: ["tenant", ...(mobile ? [] : ["ownerMobile"])] });
    } else {
      tx.patch(`flat.${flatNo}`, { set: { occupancy: "Vacant", currentOccupantId: newId, openingArrears: 0, nocPending: false }, unset: ["tenant"] });
    }
    if (old && decision === "transfer") {
      const amount = toPaise(fd.get("transferAmount"));
      if (!amount || amount <= 0) throw new Error("Enter the unpaid amount to move to the new person");
      const previousDue = await occupantDue(old._id);
      if (amount > previousDue) throw new Error(`The amount cannot be more than the previous person's unpaid balance of ${(previousDue / 100).toLocaleString("en-PK")}`);
      const transferId = `occupant-transfer.${flatNo}.${Date.now()}`;
      const note = str(fd, "remarks") || "Unpaid balance moved on change of occupant";
      tx.create({ _id: transferId, _type: "balanceTransfer", flat: flatNo, fromOccupantId: old._id, toOccupantId: newId, amountPaise: amount, effectiveDate: effective, note, by: me.username, at });
      tx.create({ _id: `charge.transfer-out.${Date.now()}.${flatNo}`, _type: "charge", flat: flatNo, occupantId: old._id, kind: "adjustment", amountPaise: -amount, period: effective.slice(0, 7), note: `Moved to ${name} · ${transferId}`, by: me.username, at, transferId });
      tx.create({ _id: `charge.transfer-in.${Date.now()}.${flatNo}`, _type: "charge", flat: flatNo, occupantId: newId, kind: "adjustment", amountPaise: amount, period: effective.slice(0, 7), note: `Moved from ${old.personName} · ${transferId}`, by: me.username, at, transferId });
    }
    tx.create({ _type: "auditLog", by: me.username, action: "occupant.change", at, detail: `Flat ${flatNo}: ${old?.personName ?? "no previous person"} -> ${name} (${kind}), effective ${effective}; previous balance ${decision}${str(fd, "remarks") ? `; ${str(fd, "remarks")}` : ""}`, snapshot: JSON.stringify({ flat: flatNo, previous: old, new: { _id: newId, name, role, mobile, effective }, kind, decision, transferAmount: fd.get("transferAmount") }) });
    await tx.commit();
    return `Flat ${flatNo} now belongs to ${name}. Earlier invoices and receipts stay with ${old?.personName ?? "the previous person"}; new ones go to ${name}.`;
  });
}

/** Close a month by storing a reviewable immutable snapshot of resident and expense balances. */
export async function closeAccountingMonth(fd: FormData): Promise<void> {
  const period = str(fd,"period");
  await guarded("/accounting/months", async () => {
    const me = await requireUser(["admin"]);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error("Choose a valid accounting month");
    const currentMonth = (await import("@/lib/books")).monthStr();
    if (period > currentMonth) throw new Error("A future accounting month cannot be closed");
    const prior = await writer.fetch<{_id:string;status:string;snapshot?:string;closedAt?:string;closedBy?:string;priorSnapshots?:{snapshot?:string;closedAt?:string;closedBy?:string;reopenedAt?:string;reopenedBy?:string}[];reopenedAt?:string;reopenedBy?:string}|null>(`*[_type=="accountingMonth" && period==$period][0]{_id,status,snapshot,closedAt,closedBy,priorSnapshots,reopenedAt,reopenedBy}`,{period});
    if (prior?.status === "closed") throw new Error("This month is already closed");
    const snapshot = await (await import("@/lib/monthly-accounting")).buildMonthlySnapshot(period);
    const {opening,current,collected,closing,bill,paid,outstanding,cashOpening,bankOpening,cash,bank} = snapshot;
    const at=new Date().toISOString();
    const priorSnapshots = [...(prior?.priorSnapshots ?? []), ...(prior?.snapshot ? [{snapshot:prior.snapshot,closedAt:prior.closedAt,closedBy:prior.closedBy,reopenedAt:prior.reopenedAt ?? at,reopenedBy:prior.reopenedBy ?? me.username}] : [])];
    const doc={_id:`accounting-month.${period}`,_type:"accountingMonth",period,status:"closed",openingResidentOutstandingPaise:opening,currentChargesPaise:current,collectionsPaise:collected,closingResidentOutstandingPaise:closing,expenseBillsPaise:bill,expensePaymentsPaise:paid,expenseOutstandingPaise:outstanding,cashOpeningPaise:cashOpening,bankOpeningPaise:bankOpening,cashClosingPaise:cash,bankClosingPaise:bank,snapshot:JSON.stringify(snapshot),priorSnapshots,closedBy:me.username,closedAt:at};
    await writer.createOrReplace(doc);
    await audit(me.username,"accounting.month.close",`${period} closed; opening ${opening}, charges ${current}, collections ${collected}, closing ${closing}`);
    return `${period} closed. Closing resident outstanding: ${(closing/100).toLocaleString("en-PK")}`;
  },"/accounting/months");
}

export async function reopenAccountingMonth(fd: FormData): Promise<void> {
  const period=str(fd,"period");
  await guarded("/accounting/months",async()=>{
    const me=await requireUser(["admin"]); const doc=await writer.fetch<{_id:string;status:string}|null>(`*[_type=="accountingMonth" && period==$period][0]{_id,status}`,{period});
    if(!doc || doc.status!=="closed") throw new Error("Closed month not found");
    const at=new Date().toISOString(); await writer.patch(doc._id).set({status:"reopened",reopenedBy:me.username,reopenedAt:at}).commit();
    await audit(me.username,"accounting.month.reopen",`${period} reopened; authorized corrections permitted`); return `${period} reopened for corrections`;
  });
}


/** Correct occupancy dates without changing the occupant identity or any linked financial record. */
export async function correctOccupancyDates(fd: FormData): Promise<void> {
  const id=str(fd,"id"), flatNo=str(fd,"flat").toUpperCase();
  await guarded(`/flats/${encodeURIComponent(flatNo)}?tab=occupants`,async()=>{
    const me=await requireUser(["admin"]);
    const start=str(fd,"startDate"), end=str(fd,"endDate");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start) || (end && !/^\d{4}-\d{2}-\d{2}$/.test(end))) throw new Error("Enter valid occupancy dates");
    if(end && end<start) throw new Error("Occupancy end date cannot be before its start date");
    const [target,all]=await Promise.all([
      writer.fetch<{_id:string;flat:string;personName:string;startDate:string;endDate?:string;isCurrent:boolean}|null>(`*[_type=="occupant" && _id==$id && flat==$flat][0]{_id,flat,personName,startDate,endDate,isCurrent}`,{id,flat:flatNo}),
      writer.fetch<{_id:string;startDate:string;endDate?:string;isCurrent:boolean;personName:string}[]>(`*[_type=="occupant" && flat==$flat && _id!=$id]{_id,startDate,endDate,isCurrent,personName}`,{flat:flatNo,id}),
    ]);
    if(!target) throw new Error("Occupant record not found");
    if(target.isCurrent && end) throw new Error("The current occupant cannot have an end date");
    const today = (await import("@/lib/books")).todayStr();
    if(target.isCurrent && start>today) throw new Error("The current occupant start date cannot be in the future");
    if(!target.isCurrent && (!end || end>today)) throw new Error("A former occupant must have a valid end date no later than today");
    const hi = (end || new Date().toISOString().slice(0,10)).slice(0,7);
    const closedMonths = await writer.fetch<string[]>(`*[_type=="accountingMonth" && status=="closed" && period>=$lo && period<=$hi].period`,{lo:start.slice(0,7),hi});
    if(closedMonths.length) throw new Error(`Reopen closed accounting month(s) ${closedMonths.join(", ")} before correcting these occupancy dates`);
    const newEnd=end||"9999-12-31";
    const overlap=all.find(o=>start<=(o.endDate||"9999-12-31") && (o.startDate||"")<=newEnd);
    if(overlap) throw new Error(`These dates overlap with ${overlap.personName}'s occupancy record`);
    const at=new Date().toISOString();
    await writer.patch(id).set({startDate:start,...(end?{endDate:end}:{})}).unset(end?[ ]:["endDate"]).commit();
    await audit(me.username,"occupant.dates.correct",`Flat ${flatNo}, ${target.personName}: ${target.startDate}–${target.endDate||"Present"} corrected to ${start}–${end||"Present"}`);
    return `Occupancy dates corrected for ${target.personName}`;
  });
}
