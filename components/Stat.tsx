export default function Stat({ icon, label, value, sub, tone }: { icon: string; label: string; value: string; sub?: string; tone?: "bad" | "soft" }) {
  return (
    <div className="stat">
      <div className={`ico ${tone ?? ""}`} aria-hidden>{icon}</div>
      <div><div className="k">{label}</div><div className="v">{value}</div>{sub && <div className="k">{sub}</div>}</div>
    </div>
  );
}
