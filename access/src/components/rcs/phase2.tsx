import type { RcsDict } from "@/lib/rcs/i18n";

/** A planned function. States plainly that nothing here works. */
export function Phase2({ t, k, title }: { t: RcsDict; k: keyof RcsDict["p2"]; title: string }) {
  const p = t.p2[k];
  return (
    <>
      <h1>{title}</h1>
      <p><span className="state warn">{t.phase2}</span></p>
      <p className="notice warn">{t.phase2Text}</p>
      <p className="lead">{p.lead}</p>
      <ul>{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
    </>
  );
}
