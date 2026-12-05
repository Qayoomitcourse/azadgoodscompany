import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { FlatForm } from "@/components/FlatParts";
import Msg from "@/components/Msg";

export default async function NewFlat({ searchParams }: { searchParams: { e?: string; m?: string } }) {
  await requireUser(["admin"]);
  return (
    <>
      <div className="page-intro">
        <Link href="/flats">← All flats</Link>
        <h1 style={{ marginTop: 10 }}>Add a flat</h1>
        <p className="k">Enter the flat and its initial owner or tenant details. Mobile numbers are optional and can be added later. For an existing flat, open its profile to use the recorded owner / tenant change workflow.</p>
      </div>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="flat-handover-link"><div><b>Changing an existing owner or tenant?</b><small>Choose the flat first. The handover form preserves the previous occupant&apos;s history and records the outstanding-balance decision.</small></div><Link href="/flats">Select existing flat <span aria-hidden="true">→</span></Link></div>
      <FlatForm f={null} isNew admin />
    </>
  );
}
