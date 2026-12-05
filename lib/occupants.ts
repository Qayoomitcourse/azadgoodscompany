import "server-only";
import { writer } from "./sanity";
import type { Flat } from "./types";

export async function ensureCurrentOccupant(flat: Flat, by = "system", effectiveDate = new Date().toISOString().slice(0,10)) {
  const existing = await writer.fetch<{_id:string} | null>(`*[_type=="occupant" && flat==$flat && isCurrent==true][0]{_id}`, { flat: flat.number });
  if (existing) {
    const [legacyCharges,legacyPays,legacyInvoices] = await Promise.all([
      writer.fetch<string[]>(`*[_type=="charge" && flat==$flat && !defined(occupantId)]._id`,{flat:flat.number}),
      writer.fetch<string[]>(`*[_type=="payment" && flat==$flat && !defined(occupantId)]._id`,{flat:flat.number}),
      writer.fetch<string[]>(`*[_type=="invoice" && flat==$flat && !defined(occupantId)]._id`,{flat:flat.number}),
    ]);
    if (flat.currentOccupantId !== existing._id || (flat.openingArrears ?? 0) > 0 || legacyCharges.length || legacyPays.length || legacyInvoices.length) {
      const tx = writer.transaction();
      if (flat.currentOccupantId !== existing._id || (flat.openingArrears ?? 0) > 0) tx.patch(`flat.${flat.number}`, { set: { currentOccupantId:existing._id, openingArrears:0 } });
      legacyCharges.forEach(x=>tx.patch(x,{set:{occupantId:existing._id}}));
      legacyPays.forEach(x=>tx.patch(x,{set:{occupantId:existing._id}}));
      legacyInvoices.forEach(x=>tx.patch(x,{set:{occupantId:existing._id}}));
      if ((flat.openingArrears ?? 0) > 0) tx.create({ _id:`charge.opening.${flat.number}.${Date.now()}`, _type:"charge", flat:flat.number, occupantId:existing._id, kind:"adjustment", amountPaise:flat.openingArrears, period:effectiveDate.slice(0,7), note:"Opening arrears assigned to the first recorded occupant", at:new Date().toISOString(), by });
      await tx.commit();
    }
    return existing._id;
  }
  const role = flat.occupancy === "Tenant" ? "Tenant" : "Owner";
  const personName = role === "Tenant" ? (flat.tenant?.name || flat.ownerName) : flat.ownerName;
  const mobile = role === "Tenant" ? flat.tenant?.mobile : flat.ownerMobile;
  const id = `occupant.${flat.number}.${effectiveDate.replaceAll("-","")}.${Date.now()}`;
  await writer.create({ _id:id, _type:"occupant", flat:flat.number, personName, role, mobile, startDate: effectiveDate, isCurrent:true, createdBy:by, createdAt:new Date().toISOString() });
  const [legacyCharges, legacyPays, legacyInvoices] = await Promise.all([
    writer.fetch<string[]>(`*[_type=="charge" && flat==$flat && !defined(occupantId)]._id`, { flat:flat.number }),
    writer.fetch<string[]>(`*[_type=="payment" && flat==$flat && !defined(occupantId)]._id`, { flat:flat.number }),
    writer.fetch<string[]>(`*[_type=="invoice" && flat==$flat && !defined(occupantId)]._id`, { flat:flat.number }),
  ]);
  const tx = writer.transaction().patch(`flat.${flat.number}`, { set: { currentOccupantId:id, openingArrears:0 } });
  if ((flat.openingArrears ?? 0) > 0) tx.create({ _id:`charge.opening.${flat.number}.${Date.now()}`, _type:"charge", flat:flat.number, occupantId:id, kind:"adjustment", amountPaise:flat.openingArrears, period:effectiveDate.slice(0,7), note:"Opening arrears assigned to the first recorded occupant", at:new Date().toISOString(), by });
  legacyCharges.forEach(x=>tx.patch(x,{set:{occupantId:id}}));
  legacyPays.forEach(x=>tx.patch(x,{set:{occupantId:id}}));
  legacyInvoices.forEach(x=>tx.patch(x,{set:{occupantId:id}}));
  await tx.commit();
  return id;
}

export async function occupantDue(occupantId: string) {
  const [charges,pays] = await Promise.all([
    writer.fetch<{amountPaise:number}[]>(`*[_type=="charge" && occupantId==$id]{amountPaise}`,{id:occupantId}),
    writer.fetch<{amountPaise:number}[]>(`*[_type=="payment" && occupantId==$id && !defined(cancelledAt)]{amountPaise}`,{id:occupantId}),
  ]);
  return charges.reduce((a,x)=>a+x.amountPaise,0)-pays.reduce((a,x)=>a+x.amountPaise,0);
}

export async function occupantForDate(flat: Flat, date: string, by = "system") {
  const rows = await writer.fetch<{_id:string;flat:string;startDate:string;endDate?:string;isCurrent?:boolean}[]>(
    `*[_type=="occupant" && flat==$flat && startDate<=$date && (!defined(endDate) || endDate>=$date)] | order(startDate desc)`,
    { flat:flat.number, date },
  );
  if (rows[0]) return rows[0]._id;
  return ensureCurrentOccupant(flat, by);
}
