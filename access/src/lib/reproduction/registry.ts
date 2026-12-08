/**
 * Phase 11 §5: every numerical experiment of the monograph, with how far this build reproduces it.
 * Pure data. The classification follows the brief and is never upgraded because numbers agree:
 *
 * - exact_reproduction: the original code was executed and its output is byte-identical to the
 *   published output, or the computation is fully specified in the text (equations and every
 *   parameter printed) and reproduces every printed digit with nothing filled in.
 * - numerical_within_tolerance: original procedure, printed values agree only within a stated tolerance.
 * - independent_reimplementation: new code written from the prose; any parameter, ordering, random
 *   stream or rule that the text does not fix was chosen here. Agreement with printed numbers, where it
 *   occurs, does not upgrade the class.
 * - conceptual_replication: the same question is asked with a different construction; numbers are not comparable.
 * - not_reproducible: the code and the specification needed are not in hand.
 *
 * `missing` names what would be needed to move a row up. Differences found are kept in `differences`.
 */

export const REPRO_CLASSES = ["exact_reproduction", "numerical_within_tolerance", "independent_reimplementation", "conceptual_replication", "not_reproducible"] as const;
export type ReproClass = (typeof REPRO_CLASSES)[number];

export type Experiment = {
  id: string; book: string; section: string; title: string; cls: ReproClass;
  code: string;          // where it runs: Python script, TS function, or "—"
  app: string | null;    // in-app route that runs it, if any
  evidence: string;      // which test or report row checks it
  differences?: string;  // kept, not hidden
  missing?: string;
};

export const EXPERIMENTS: Experiment[] = [
  // ---- Book I ----
  { id: "I-15-reserve", book: "I", section: "§15", title: "Illustrative pilot: 20 leases × ¥210,000 cap = ¥4.2m nominal exposure; B − E ≥ g admission", cls: "exact_reproduction", code: "guarantee/sim.ts, recourse/core.ts admissible", app: "/guarantee", evidence: "unit guarantee-sim, recourse" },
  // ---- Book II ----
  { id: "II-mechanisms", book: "II", section: "comparative mechanism study", title: "Authenticated local workspace and mechanism comparisons", cls: "conceptual_replication", code: "rcs/simulator.ts", app: "/rcs/simulator", evidence: "unit rcs", missing: "Book_II_AI/CSCS_Final_Research_Code.zip" },
  // ---- Book III ----
  { id: "III-11-2-studyI", book: "III", section: "§11.2", title: "Study I: 384 WDT conditions (T 192, E 176, P 192, D 72, compound 28)", cls: "independent_reimplementation", code: "production/core.ts studyOne", app: "/rcs/production/lab", evidence: "unit production (all printed counts agree)", differences: "Rules reconstructed from the prose; the printed counts agree, but the original model was not available to compare code.", missing: "CSCS_Autonomous_Production_Collective_Reproduction_Research_Code.zip" },
  { id: "III-11-11-exact", book: "III", section: "§2.6, §7.1, §11.11, §11.13", title: "Exact countermodels: labour content (26/11, 34/11) → (0, 0); allocation 20 vs 100; cash transfer 80 → 80; nonmonetary gate; franchise 7/12 vs 4/9", cls: "exact_reproduction", code: "production/core.ts (exact rationals)", app: "/rcs/production/lab", evidence: "unit production (exact)" },
  ...(["§11.3 Study II (circulation)", "§11.4–§11.5 Study III (equipment access)", "§11.6–§11.7 Study IV (two-department stress)", "§11.8 Study V (zero-wage limit and price of control)", "§11.9–§11.10 Study VI (association panel)", "§11.12 Study VII (collective_model.py franchise and participation)"] as const).map((t, i) => ({
    id: `III-study-${["II", "III", "IV", "V", "VI", "VII"][i]}`, book: "III", section: t.split(" ")[0], title: t.slice(t.indexOf(" ") + 1), cls: "not_reproducible" as ReproClass,
    code: "—", app: null, evidence: "—",
    differences: "The Phase 9 integrated model is a different, coarser construction and is not counted as a reproduction.",
    missing: "Python supplements of CSCS_Autonomous_Production_Collective_Reproduction_Research_Code.zip (e.g. collective_model.py); several stochastic rules and orderings are not fixed by the prose",
  })),
  // ---- Book IV ----
  { id: "IV-8-studyA", book: "IV", section: "§8", title: "Study A: 512 assignments, minimal sets, exchange audit", cls: "independent_reimplementation", code: "protection/core.ts studyA", app: "/rcs/protection/lab", evidence: "unit protection (printed counts agree)", differences: "Fixture reconstructed from published counts; model.py not in hand.", missing: "Pre_Offence_Operational_Shapes_Final_Research.zip (model.py)" },
  { id: "IV-10-studyB", book: "IV", section: "§10.1–§10.3", title: "Study B: 64 conditions × seeds, nine arms", cls: "independent_reimplementation", code: "protection/core.ts studyB", app: "/rcs/protection/lab", evidence: "unit + rcs_phase7", differences: "Own seeds; means near the printed ones with the same directions, not equal.", missing: "extension.py" },
  { id: "IV-10-4-queue", book: "IV", section: "§10.4–§10.5", title: "Dated-queue study (1,024 policy-world records)", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "continuity.py and its unit tests (Appendix A lists them; the archive is not in hand)" },
  { id: "IV-10-6-continuity", book: "IV", section: "§10.6–§10.7", title: "Continuity (768 records) and renewal (1,280 records; 7,680 nested rows)", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "continuity.py, renewal.py, renewal_data.sha256" },
  // ---- Book V (supplement in hand) ----
  ...([
    ["V-12-T2", "§12", "Accounting comparison, 32 conditions × 6 labels (Table 2)", "rsrs_model.py; TS rsrs/core.ts accountingModel (same inputs, row by row)"],
    ["V-12-T3", "§12.1–§12.2", "Graph-constrained redistribution, 960 runs, 34,099 checks (Table 3)", "rsrs_graph.py"],
    ["V-12-T4", "§12.4", "Matched longitudinal factorial, 5,120 records, 135,672 assertions (Table 4)", "rsrs_dynamic_corrected.py"],
    ["V-12-T5", "§12.6", "Matched removal and the technical screen 12/4/10/2 (Table 5)", "rsrs_counterfactual.py, rsrs_legacy_screen.py"],
    ["V-12-T6", "§12.8", "Composite research bodies: 1,024 configurations, 73,728 records, 1,111,604 assertion groups (Table 6)", "rsrs_composite.py"],
    ["V-12-T7", "§12.9", "Dynamic RDT proxies (Table 7); observed exclusion stays unknown", "rsrs_composite.py"],
    ["V-12-T8", "§12.9", "CDT proxies under commons governance (Table 8)", "rsrs_composite.py"],
    ["V-12-9-persistence", "§12.9", "Persistence of the 192 local endpoint passes", "rsrs_persistence_screen.py"],
    ["V-12-T9", "§12.10", "Time recapture sensitivity (Table 9)", "rsrs_composite.py"],
    ["V-12-T10", "§12.12", "Exact ready-batch vs greedy on the 64 keyed instances (Table 10)", "rsrs_composite.py exact_benchmark; TS reproduction/keyed.ts (same keyed inputs)"],
    ["V-12-T11", "§12.13", "Successor-evaluator stress test and temporal CDT (Table 11)", "rsrs_successor.py"],
    ["V-12-T12", "§12.14", "Material renewal, deficit and recovery (Table 12)", "rsrs_successor.py"],
    ["V-12-15", "§12.15", "Conditional question generation and held-out checks 224/104/180/202", "rsrs_successor.py"],
  ] as const).map(([id, section, title, code]) => ({ id, book: "V", section, title, cls: "exact_reproduction" as ReproClass, code, app: "/rcs/reproduction", evidence: `research/reproduce.py → report.json row ${id}; tests/reproduction` })),
  // ---- Book VI ----
  { id: "VI-6-Q", book: "VI", section: "§6", title: "Experiment Q: density-matrix Grover search, 224 evaluations (Table 3)", cls: "exact_reproduction", code: "research/reproduce.py (NumPy) and atlas/core.ts groverDensity, compared per evaluation", app: "/rcs/atlas/lab", evidence: "tests/reproduction bridge (TS = Python to 1e-12; Table 3 to six decimals)", differences: "Classical numerical simulation of the equations printed in §6. No quantum processor was used; this is not a quantum-hardware result." },
  { id: "VI-7-P", book: "VI", section: "§7–§8", title: "Experiment P: 4,032 trajectories, A(t)/L(t) windows (Tables 5–6)", cls: "independent_reimplementation", code: "atlas/core.ts experimentP", app: "/rcs/atlas/lab", evidence: "unit atlas (every printed number agrees)", differences: "Model reconstructed from published numbers; agreement does not upgrade the class.", missing: "model.py" },
  { id: "VI-9-T", book: "VI", section: "§9", title: "Experiment T: carry vs funded release (Table 7)", cls: "independent_reimplementation", code: "atlas/core.ts experimentT", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py" },
  { id: "VI-10-E", book: "VI", section: "§10", title: "Experiment E: entry under standing rules (Table 8)", cls: "independent_reimplementation", code: "atlas/core.ts experimentE", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py" },
  { id: "VI-11-BS", book: "VI", section: "§11–§12", title: "Experiments B (128 fixtures) and S (22 withdrawals), remote delay, RDT witness", cls: "independent_reimplementation", code: "atlas/core.ts", app: "/rcs/atlas/lab", evidence: "unit atlas", missing: "extension.py, evidence_fixtures.csv, scale_withdrawal.csv" },
  // ---- Book VII ----
  { id: "VII-4-cdt-216", book: "VII", section: "§4", title: "CDT paper: 216 configurations (144 retain output, 80 floor, 20 local, 10 upstream); 144 matched worlds × 4 controllers", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "The Capital Discard Threshold (Fujie, 7 Dec 2026) and its code" },
  { id: "VII-4-xeno-486", book: "VII", section: "§4", title: "Xenoscience comparison: 486 configurations, 132 satisfying the technical/economic conjunction", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "The Political Economy of Xenoscience (Fujie, 6 Dec 2026) and its code" },
  { id: "VII-5-successor-robots", book: "VII", section: "§5", title: "When Successor Robots Inherit the Test: 48 lineages, score 0.464 → 0.983, release 0.801 → 0, authority arm 0.750", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "When Bodies Design Their Successors (Fujie, 5 Dec 2026) and its code" },
  { id: "VII-8-integrated", book: "VII", section: "§8", title: "Four/five-arm falsification comparison", cls: "conceptual_replication", code: "integration/sim.ts", app: "/rcs/integration", evidence: "unit integration-sim + rcs_phase9", differences: "The book states this comparison is a research design, not a completed experiment; the app's synthetic run is a construction of its own." },
  // ---- Recourse After Approval ----
  { id: "R-panel-1", book: "Recourse", section: "§3–§7", title: "First panel: 12 policies × 32 scenarios × 16 seeds (Tables 3–5)", cls: "independent_reimplementation", code: "recourse/core.ts panel", app: "/org/recourse", evidence: "unit recourse", differences: "Own population generator and seeds; Table 3 is not reproduced exactly.", missing: "CSCS_Reproducibility_Package_Final.zip" },
  { id: "R-panel-2", book: "Recourse", section: "§8–§12", title: "Second panel: 8 institutional profiles × 11 arms (Tables 6–8), authorisation and breach chain, sponsor exit with run-off, 30/90-day continuity", cls: "independent_reimplementation", code: "recourse/panel2.ts secondPanel", app: "/org/recourse?panel=2", evidence: "unit recourse-panel2", differences: "Stage draws, applicant margins, the delayed-release pass, re-proposal after a failed chain and the sponsor-exit reading (joint replenishment whose top-ups stop at wave 2) are this build's own; the probabilities and gates printed in §9 are used as printed. Ideal-profile arms reproduce this build's first panel record for record, and staffed = full CSCS in every run. Phase 12 cause analysis of the gap to Table 7 (8 seeds, full arm, net per 640; no parameter was moved toward the book): (1) defect fixed — institutional draws (vote, assent, activation, breach, detection, restoration) were keyed on seed only, so all 32 scenarios of a seed shared one political history and the authorisation counts could only be multiples of 32 (no effective amendment 96/256 split 64 proposal-only / 32 signed-not-activated); they are now drawn per run, common to all arms: 87/256 split 16 / 71 (book 96: 32 / 64). (2) Inherited from the first panel, not a second-panel effect: the ordinary arm is 214.16 here against 222.56 implied by the book (Table 7 move-ins − net), and ideal full is 269.15 against 263.70, so ideal net is +54.99 against +41.14; the first panel's own population generator and score model (Table 3 not reproduced) carry this +13.85. (3) Relative to each build's own ideal, the stress penalty is larger here: joint stress −31.97 (book −21.67), replenishment adds +10.17 (+6.10), sponsor exit removes −31.59 from replenishment (−22.17). Present means: joint stress net +23.02 (book +19.47), scarce −2.54 (−8.32), 90-day +19.38 (+15.39), negative 69/256 (92); joint + replenishment +33.19 (+25.57), scarce +2.48 (−6.36), negative 49 (83); sponsor exit +1.60 (+3.40), scarce −15.32 (−14.86), 90-day +2.48 (+2.54), negative 104 (130). The remaining differences sit in the choices the text does not fix (listed first above); they cannot be attributed further without the package's code. Whether the original draws institutional events per run or shares streams across the 32 scenarios could not be checked: CSCS_Reproducibility_Package_Final.zip is not in hand, so per-run drawing is this build's choice, made because shared streams turn 32 scenarios into one draw (counts locked to multiples of 32), not to approach Table 7 — it moved several values away from the book (joint-stress scarce −4.59 → −2.54 against −8.32; sponsor-exit negative runs 118 → 104 against 130; joint-replenishment net +30.46 → +33.19 against +25.57). Before (shared streams): joint stress +19.78, scarce −4.59, negative 77; joint + replenishment +30.46; sponsor exit −2.38, scarce −19.69, negative 118. The class stays independent_reimplementation.", missing: "CSCS_Reproducibility_Package_Final.zip (22,528 summary records, 90,112 wave records)" },
  { id: "R-sensitivity", book: "Recourse", section: "§13–§15", title: "Day-order sensitivity, native allocation algorithms, global recourse reference", cls: "not_reproducible", code: "—", app: null, evidence: "—", missing: "CSCS_Reproducibility_Package_Final.zip" },
];

export function reproductionSummary(list = EXPERIMENTS) {
  const byClass = Object.fromEntries(REPRO_CLASSES.map((c) => [c, list.filter((e) => e.cls === c).length])) as Record<ReproClass, number>;
  return { total: list.length, byClass };
}
