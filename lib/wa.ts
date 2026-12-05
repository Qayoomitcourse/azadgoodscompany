/** Builds a WhatsApp number: strips symbols and a leading 0, adds the country code (NEXT_PUBLIC_COUNTRY_CODE, default 92). */
export function waNumber(mobile: string): string {
  const cc = process.env.NEXT_PUBLIC_COUNTRY_CODE || "92";
  let d = (mobile || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length <= 11) d = cc + d;
  return d;
}
export const waLink = (mobile: string, text: string) => `https://wa.me/${(mobile || "").replace(/\D/g, "") ? waNumber(mobile) : ""}?text=${encodeURIComponent(text)}`;
