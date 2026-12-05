import { rs } from "./format";
import { urduNumber } from "./urdu";
import type { Flat } from "./types";

/** The WhatsApp reminder text. Uses the amount the flat owes NOW, not the invoice snapshot. */
export function reminderText(lang: "en" | "ur", o: { name: string; flat: string; dueP: number; society: string; invoiceNo?: string }): string {
  const amt = rs(o.dueP);
  if (lang === "ur") {
    return `السلام علیکم ${o.name}،\n${o.society}: فلیٹ ${o.flat} کے ذمے ${amt} (${urduNumber(Math.round(o.dueP / 100))} روپے) واجب الادا ہیں۔${o.invoiceNo ? ` بل نمبر ${o.invoiceNo}۔` : ""} براہِ کرم جلد ادائیگی فرما دیں۔ اگر ادائیگی ہو چکی ہے تو اس پیغام کو نظر انداز کر دیں۔ شکریہ۔`;
  }
  return `Assalam o Alaikum ${o.name},\nThis is a reminder from ${o.society}: flat ${o.flat} has ${amt} outstanding.${o.invoiceNo ? ` Invoice ${o.invoiceNo}.` : ""} Please pay at your earliest convenience. If you have already paid, please ignore this message. Thank you.`;
}


/** Display the person currently responsible for this flat. Never fall back to the owner
 * when the flat is tenant-occupied, because that could address a reminder to the wrong person. */
export function reminderName(f: Flat): string {
  if (f.occupancy === "Tenant") return f.tenant?.name?.trim() || "Resident";
  if (f.occupancy === "Owner") return f.ownerName?.trim() || "Resident";
  return "Resident";
}

/** Return a WhatsApp phone number only when the current contact is permitted.
 * Staff can use a tenant's number, but cannot access an owner's private number. */
export function reminderTarget(f: Flat, admin: boolean): string | undefined {
  if (f.occupancy === "Vacant") return undefined;

  const raw = f.occupancy === "Tenant"
    ? f.tenant?.mobile
    : admin
      ? f.ownerMobile
      : undefined;

  if (!raw) return undefined;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `92${digits.slice(1)}`;
  return digits;
}

/** Build a WhatsApp click-to-chat URL. Without an allowed/saved number,
 * WhatsApp opens the contact chooser with the reminder text pre-filled. */
export function reminderUrl(
  society: string,
  f: Flat,
  due: number,
  _asOf: string,
  admin: boolean
): string {
  const message = reminderText("en", {
    name: reminderName(f),
    flat: f.number,
    dueP: due,
    society,
  });
  const target = reminderTarget(f, admin);
  const base = target ? `https://wa.me/${target}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}
