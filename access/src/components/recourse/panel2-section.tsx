import Link from "next/link";
import { ARMS2, PANEL2_BOOK, PROFILES, decomposition, secondPanel, type Profile } from "@/lib/recourse/panel2";
import { yen } from "@/lib/format";

const T = {
  en: {
    title: "Second panel: institutional stress tests (§8–§9)", intro: "Eleven arms under eight institutional profiles, 32 scenarios per seed. Approval, timely decision, actual access, 30- and 90-day continuation, lapse and recovery are reported separately. Independent reimplementation: probabilities printed in §9 are used; random streams, applicant margins, the delayed-release pass and the sponsor-exit reading were chosen here, so the numbers are not the book's.",
    profile: "Profile", seeds: "Seeds", arm: "Arm", approvals: "Approved", timely: "Timely", moveIns: "Moved in", r30: "Day 30", r90: "Day 90", lapse: "Lapsed approvals", exits: "Exits", recovered: "Recovered via hold",
    net: "Net", net90: "Net day 90", scarce: "Net scarce", capture: "Net capture-on", negative: "Negative", guarantees: "Guarantees", fundDen: "Headroom denials", exitDen: "Denials after sponsor exit", fees: "Owner fees",
    auth: "No effective amendment", authSplit: "proposal without signature / signature without activation",
    checks: "Checks", regression: "Ideal-profile regression against the first panel", records: "records", mismatches: "mismatches", staffed: "Staffed contracts identical to full CSCS", runoff: "Run-off and cash-identity violations",
    decomp: "CSCS mechanisms vs human support (this profile)", platform: "Platform vs staffed: access difference", platformCost: "cost difference", hold: "Holds", guarantee: "Guarantees", amendment: "Rule amendment", ruleOnly: "Rule-only net", temporal: "Temporal advice added to full CSCS",
    unreach: "People unreachable for casework: gains / losses vs ordinary", book: "Book (Table 7)", yes: "yes", no: "no",
    arm_: { ordinary: "Ordinary support", temporal: "Temporal reference", full: "Full protected CSCS", staffed: "Staffed contracts", no_hold: "Without holds", no_guarantee: "Without guarantees", no_amend: "Without rule amendment", rule_only: "Rule only", hybrid: "Temporal + full CSCS", faster: "Faster processing", slower: "Slower processing" } as Record<string, string>,
    prof_: { ideal: "Ideal", immediate_release: "Immediate release", delayed_release: "Delayed release", political_friction: "Political friction", contract_friction: "Contract friction", joint_stress: "Joint stress", joint_replenishment: "Joint + replenishment", sponsor_exit: "Sponsor exit" } as Record<string, string>,
  },
  ja: {
    title: "第二パネル：制度的ストレステスト（§8–§9）", intro: "8つの制度プロファイルのもとで11の処置群を、シードごとに32シナリオで比較します。承認・期限内決定・実際の入居・30日／90日継続・失効・回復は別々に報告します。独立再実装です。§9に印字された確率は使用しましたが、乱数系列・申請者の余裕額・遅延解放の照合・スポンサー撤退の解釈は本ビルドで選んだため、数値は原本と一致しません。",
    profile: "プロファイル", seeds: "シード数", arm: "処置群", approvals: "承認", timely: "期限内", moveIns: "入居", r30: "30日継続", r90: "90日継続", lapse: "失効した承認", exits: "退去", recovered: "保留による回復",
    net: "純増", net90: "90日時点の純増", scarce: "在庫逼迫時の純増", capture: "捕獲ありの純増", negative: "負の条件", guarantees: "保証", fundDen: "余力不足による拒否", exitDen: "スポンサー撤退後の拒否", fees: "所有者手数料",
    auth: "有効な改正なし", authSplit: "提案のみ署名なし／署名のみ発効なし",
    checks: "検査", regression: "理想プロファイルと第一パネルの一致検査", records: "件", mismatches: "不一致", staffed: "人員による契約が完全CSCSと同一", runoff: "ランオフと現金恒等式の違反",
    decomp: "CSCSの機構と人的支援の分離（このプロファイル）", platform: "プラットフォームと人員契約の入居差", platformCost: "費用差", hold: "保留", guarantee: "保証", amendment: "規則改正", ruleOnly: "規則のみの純増", temporal: "完全CSCSに時間助言を加えた効果",
    unreach: "ケースワークが届かない人：通常支援に対する増加／減少", book: "原本（表7）", yes: "はい", no: "いいえ",
    arm_: { ordinary: "通常支援", temporal: "時間参照", full: "完全保護CSCS", staffed: "人員による契約", no_hold: "保留なし", no_guarantee: "保証なし", no_amend: "規則改正なし", rule_only: "規則のみ", hybrid: "時間助言＋完全CSCS", faster: "処理高速化", slower: "処理低速化" } as Record<string, string>,
    prof_: { ideal: "理想", immediate_release: "即時解放", delayed_release: "遅延解放", political_friction: "政治的摩擦", contract_friction: "契約上の摩擦", joint_stress: "複合ストレス", joint_replenishment: "複合＋補充", sponsor_exit: "スポンサー撤退" } as Record<string, string>,
  },
};
const f2 = (n: number) => n.toFixed(2);
const cache = new Map<string, ReturnType<typeof secondPanel>>();

export function Panel2Section({ lang, base, profile, seedsN }: { lang: "ja" | "en"; base: string; profile: Profile; seedsN: number }) {
  const d = lang === "ja" ? T.ja : T.en;
  const key = `${profile}:${seedsN}`;
  if (!cache.has(key)) cache.set(key, secondPanel(Array.from({ length: seedsN }, (_, i) => i), [profile]));
  const p = cache.get(key)!;
  const dec = decomposition(p.rows, profile);
  const book = PANEL2_BOOK[profile];
  return (
    <section className="card">
      <h2>{d.title} <span className="badge synthetic">synthetic</span></h2>
      <p className="small">{d.intro}</p>
      <p className="small">{d.profile}: {PROFILES.map((x) => <Link key={x} className="chip" aria-current={x === profile ? "page" : undefined} href={`${base}?panel=2&profile=${x}&seeds=${seedsN}`}>{d.prof_[x]}</Link>)}</p>
      <p className="small">{d.seeds}: {[1, 2, 4, 8].map((n) => <Link key={n} className="chip" aria-current={n === seedsN ? "page" : undefined} href={`${base}?panel=2&profile=${profile}&seeds=${n}`}>{n}</Link>)}</p>
      <div className="table-wrap">
        <table className="table small">
          <thead><tr><th>{d.arm}</th><th>{d.approvals}</th><th>{d.timely}</th><th>{d.moveIns}</th><th>{d.r30}</th><th>{d.r90}</th><th>{d.lapse}</th><th>{d.exits}</th><th>{d.recovered}</th><th>{d.net}</th><th>{d.net90}</th><th>{d.scarce}</th><th>{d.capture}</th><th>{d.negative}</th><th>{d.guarantees}</th><th>{d.fundDen}</th><th>{d.exitDen}</th><th>{d.fees}</th><th>{d.auth}</th></tr></thead>
          <tbody>{ARMS2.map((a) => { const r = p.rows.find((x) => x.arm === a)!; return (
            <tr key={a}><td>{d.arm_[a]}</td><td>{f2(r.approvals)}</td><td>{f2(r.timely)}</td><td>{f2(r.moveIns)}</td><td>{f2(r.retained30)}</td><td>{f2(r.retained90)}</td><td>{f2(r.lapsedApprovals)}</td><td>{f2(r.exits)}</td><td>{f2(r.recovered)}</td>
              <td>{f2(r.net)}</td><td>{f2(r.net90)}</td><td>{f2(r.netScarce)}</td><td>{f2(r.netCapture)}</td><td>{r.negative}/{r.runs}</td><td>{f2(r.guarantees)}</td><td>{f2(r.fundDenials)}</td><td>{f2(r.exitDenials)}</td><td>{yen(Math.round(r.ownerFees), lang)}</td>
              <td>{r.noEffectiveAmendment ? `${r.noEffectiveAmendment} (${r.proposalsNoSignature}/${r.signatureNoActivation})` : "0"}</td></tr>
          ); })}</tbody>
        </table>
      </div>
      <p className="small muted">{d.auth}: {d.authSplit}</p>
      {book && <p className="small">{d.book} — {d.net}: {book.net}{book.netScarce !== undefined ? ` · ${d.scarce}: ${book.netScarce}` : ""}{book.net90 !== undefined ? ` · ${d.net90}: ${book.net90}` : ""}{book.negative !== undefined ? ` · ${d.negative}: ${book.negative}/256` : ""}</p>}
      <h3>{d.decomp}</h3>
      <ul className="small">
        <li>{d.platform}: {f2(dec.platform.access)} · {d.platformCost}: {yen(Math.round(dec.platform.cost), lang)}</li>
        <li>{d.hold}: {f2(dec.hold)} · {d.guarantee}: {f2(dec.guarantee)} · {d.amendment}: {f2(dec.amendment)} · {d.ruleOnly}: {f2(dec.ruleOnly)} · {d.temporal}: {f2(dec.temporalAdvice)}</li>
        <li>{d.unreach}: {f2(dec.unreachable.gains)} / {f2(dec.unreachable.losses)}</li>
      </ul>
      <h3>{d.checks}</h3>
      <ul className="small">
        {profile === "ideal" && <li>{d.regression}: {p.regression.checked} {d.records}, {p.regression.mismatches} {d.mismatches}</li>}
        <li>{d.staffed}: {p.staffedIdentical ? d.yes : d.no}</li>
        <li>{d.runoff}: {p.violations.length}</li>
      </ul>
    </section>
  );
}
