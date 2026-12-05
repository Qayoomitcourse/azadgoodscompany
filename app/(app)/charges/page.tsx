import { redirect } from "next/navigation";
/** "Bulk charges" is now the Invoices page. */
export default function ChargesPage() { redirect("/invoices/new"); }
