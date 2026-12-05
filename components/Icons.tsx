import type { ReactElement } from "react";

/** Small stroke icons (no extra package). Use as <Icon name="home" />. Colour follows the text colour. */
const P: Record<string, ReactElement> = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h5v-6h4v6h5V9.5" /></>,
  flats: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7.5h.01M15 7.5h.01M9 11.5h.01M15 11.5h.01M9 15.5h.01M15 15.5h.01" /><path d="M10 21v-2.5h4V21" /></>,
  receive: <><circle cx="12" cy="12" r="9" /><path d="M12 7v8M8.5 11.5 12 15l3.5-3.5" /></>,
  receipts: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  expenses: <><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18" /><path d="M16 15h2" /><path d="M6 6l9-3 1.5 3" /></>,
  reports: <><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></>,
  more: <><circle cx="5.5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18.5" cy="12" r="1.6" /></>,
  cash: <><path d="M3 10 12 4l9 6" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></>,
  bulk: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /><path d="m3 17.5 9 5 9-5" /></>,
  charge: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  audit: <><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  users: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 20c.4-3.4 3-5.5 6-5.5s5.6 2.1 6 5.5" /><path d="M16 5.5a3 3 0 0 1 0 6M18 14.8c1.7.7 2.8 2.4 3 5.2" /></>,
  rates: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
  logout: <><path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9" /><path d="m16 8 4 4-4 4M20 12H9" /></>,
  close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><path d="M4 7.5V17a2 2 0 0 0 2 2h12.5a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18.5 8H6.5A2.5 2.5 0 0 1 4 5.5" /><circle cx="16.2" cy="13.2" r="1.1" /></>,
  up: <><path d="M5 17 12 6l7 11" /><path d="M12 6v14" /></>,
  down: <><path d="m5 7 7 11 7-11" /><path d="M12 18V4" /></>,
  alert: <><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.5M12 17.4h.01" /></>,
  flat: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7.5h.01M15 7.5h.01M9 11.5h.01M15 11.5h.01" /><path d="M10 21v-4h4v4" /></>,
  scale: <><path d="M12 4v16M7 20h10" /><path d="M5 8h14" /><path d="m5 8-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z" /></>,
  hash: <><path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" /></>,
  brand: <><path d="M3 15c2.2 0 2.2-1.6 4.5-1.6S9.8 15 12 15s2.2-1.6 4.5-1.6S18.8 15 21 15" /><path d="M3 19.5c2.2 0 2.2-1.6 4.5-1.6S9.8 19.5 12 19.5s2.2-1.6 4.5-1.6 2.3 1.6 4.5 1.6" /><path d="M5 11V6.5l3.5-2.5 3.5 2.5V11M12 11V8.5l3.5-2 3.5 2V11" /></>,
};

export default function Icon({ name, size = 24 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[name] ?? P.more}
    </svg>
  );
}
