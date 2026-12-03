import { pageLang } from "@/lib/page";
import { OrgNav } from "@/components/org-nav";

export default async function OrgLayout({ children, params }: LayoutProps<"/[lang]/org">) {
  const { lang, d } = await pageLang(params);
  return (
    <>
      <div className="spread" style={{ marginBottom: 8 }}>
        <span className="badge">{d.common.demoBadge}</span>
        <span className="small muted">CSCS Institutional</span>
      </div>
      <OrgNav lang={lang} labels={d.org.nav} logout={d.login.logout} />
      {children}
    </>
  );
}
