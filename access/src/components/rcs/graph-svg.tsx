type Node = { id: string; type: string; label: string; sub?: string };
type Edge = { from: string; to: string; kind: string; label: string; status?: string };

const COLS: Record<string, number> = { researcher: 0, external_person: 0, work: 1, ai_system: 2, institution: 2, funder: 2, facility: 2 };
const DASH: Record<string, string | undefined> = { owner: undefined, contribution: undefined, ai_usage: "2 4", relation: "8 4" };

/** Three columns: people, works, institutions and AI systems. Deterministic, no client JavaScript. */
export function GraphSvg({ nodes, edges, labelOf }: { nodes: Node[]; edges: Edge[]; labelOf: (kind: string, label: string) => string }) {
  const W = 960, rowH = 56, colX = [150, 480, 810];
  const cols: Node[][] = [[], [], []];
  for (const n of nodes) cols[COLS[n.type] ?? 2].push(n);
  const H = Math.max(200, Math.max(...cols.map((c) => c.length)) * rowH + 60);
  const pos = new Map<string, { x: number; y: number }>();
  cols.forEach((c, i) => c.forEach((n, j) => pos.set(n.id, { x: colX[i], y: 40 + j * rowH + (H - 60 - c.length * rowH) / 2 })));
  const trunc = (s: string, n = 26) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  return (
    <svg className="rcs-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Contribution graph">
      {edges.map((e, i) => {
        const a = pos.get(e.from), b = pos.get(e.to);
        if (!a || !b) return null;
        const same = a.x === b.x;
        const d = same ? `M${a.x + 70},${a.y} C${a.x + 140},${a.y} ${b.x + 140},${b.y} ${b.x + 70},${b.y}` : `M${a.x + (a.x < b.x ? 70 : -70)},${a.y} L${b.x + (a.x < b.x ? -70 : 70)},${b.y}`;
        // Labels sit near the source end, so edges leaving different nodes do not stack in the middle.
        const f = 0.3, sx = a.x + (a.x < b.x ? 70 : -70), tx = b.x + (a.x < b.x ? -70 : 70);
        const mx = same ? a.x + 128 : sx + (tx - sx) * f, my = same ? (a.y + b.y) / 2 - 4 : a.y + (b.y - a.y) * f - 5;
        return (
          <g key={i}>
            <path className="edge" d={d} strokeDasharray={DASH[e.kind]} strokeWidth={e.status === "confirmed" ? 2 : 1} opacity={e.status === "disputed" ? 0.5 : 1} />
            {e.kind !== "owner" && <text x={mx} y={my} fontSize="10" textAnchor="middle" paintOrder="stroke" stroke="var(--surface)" strokeWidth={3}>{trunc(labelOf(e.kind, e.label), 22)}</text>}
          </g>
        );
      })}
      {[...pos.entries()].map(([id, p]) => {
        const n = nodes.find((x) => x.id === id)!;
        return (
          <g key={id}>
            <rect className={n.type === "work" ? "node work" : "node"} x={p.x - 70} y={p.y - 18} width={140} height={36} rx={n.type === "work" ? 2 : 18} />
            <text x={p.x} y={p.y + 4} fontSize="11" textAnchor="middle">{trunc(n.label, 22)}</text>
          </g>
        );
      })}
    </svg>
  );
}
