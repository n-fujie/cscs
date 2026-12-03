import type { Metadata } from "next";
import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import { pageLang } from "@/lib/page";
import { ReportForm } from "@/components/report-form";
import { reportCounts } from "@/lib/repo/public-inputs";
import type { Dict } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/governance">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.governance.title };
}

async function Counts({ t }: { t: Dict["governance"] }) {
  let counts: Record<string, number> = {};
  try {
    counts = await reportCounts();
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
  return (
    <table className="table">
      <tbody>
        {Object.entries(t.kinds).map(([k, label]) => <tr key={k}><td>{label}</td><td style={{ textAlign: "right" }}>{counts[k] ?? 0}</td></tr>)}
      </tbody>
    </table>
  );
}

export default async function GovernancePage({ params }: PageProps<"/[lang]/governance">) {
  const { d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.governance.title}</h1>
      <p className="lead">{d.governance.lead}</p>
      <ReportForm t={d.governance} common={d.common} />
      <h2>{d.governance.counts}</h2>
      <p className="muted small">{d.governance.noRanking}</p>
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}><Counts t={d.governance} /></Suspense>
    </div>
  );
}
