import { redirect } from "next/navigation";
/** "Add charge" is now the Invoices page. */
export default function ChargePage({ searchParams }: { searchParams: { flat?: string } }) {
  redirect(`/invoices/new${searchParams.flat ? `?flat=${encodeURIComponent(searchParams.flat)}` : ""}`);
}
