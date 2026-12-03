"use client";
import type { Dict } from "@/lib/i18n";
import { summarise, systemBodilyGap, todayIso, type Clock, type Deadline } from "@/lib/clocks";
import { t as fmt } from "@/lib/format";

export function ClocksView({ deadlines, t, kindLabels }: { deadlines: Deadline[]; t: Dict["clocks"]; kindLabels: Record<string, string> }) {
  const today = todayIso();
  const s = summarise(deadlines, today);
  const gap = systemBodilyGap(deadlines);
  const names: Record<Clock, readonly string[]> = { credit: t.credit, system: t.system, bodily: t.bodily };
  return (
    <section id="clocks" aria-labelledby="clocks-h">
      <h2 id="clocks-h">{t.title}</h2>
      <p className="muted small">{t.lead}</p>
      <div className="clocks">
        {(["credit", "system", "bodily"] as Clock[]).map((c) => {
          const next = s[c].next;
          return (
            <div className="clock" key={c}>
              <div className="clock-name">{names[c][0]}</div>
              <div className="muted small">{names[c][1]}</div>
              {next ? (
                <>
                  <div className={`clock-big${next.daysLeft < 0 ? " overdue" : ""}`}>
                    {next.daysLeft === 0 ? t.today : next.daysLeft > 0 ? fmt(t.daysLeft, { n: next.daysLeft }) : fmt(t.overdue, { n: -next.daysLeft })}
                  </div>
                  <div className="small">{t.nextDeadline}: {kindLabels[next.kind]} ({next.dueOn})</div>
                </>
              ) : (
                <div className="small muted" style={{ marginTop: 8 }}>{t.noDeadlines}</div>
              )}
            </div>
          );
        })}
      </div>
      {gap !== null && (
        <p className={`notice ${gap > 0 ? "bad" : "good"} small`} role="status">
          {gap > 0 ? fmt(t.gap, { n: gap }) : t.noGap}
        </p>
      )}
    </section>
  );
}
