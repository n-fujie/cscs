"""CSCS Phase 11 numerical reproduction harness.  Python 3 standard library (+ NumPy for Book VI Q).

Usage:  python3 -I research/reproduce.py [--out DIR] [--only rsrs|grover]

What it does, and nothing more:
  1. Copies the RSRS computational supplement (research/rsrs_supplement, vendored unchanged from
     RSRS_Final_Computational_Supplement.zip) into DIR/run and executes its eight scripts there.
  2. Compares the SHA-256 of every regenerated CSV with the hash of the CSV shipped in the archive
     (published_csv.sha256).  Equal hashes = Exact Reproduction of the supplement's data.
  3. Recomputes every number printed in Book V §12 Tables 2–12 (as transcribed below from the
     7 December 2026 integrated EPUB) from those CSVs and compares with the printed value.
     A printed value is never edited to match; a mismatch is reported as a mismatch.
  4. Evaluates Book VI Experiment Q (density-matrix Grover search with global depolarising noise) by
     classical numerical simulation and writes the 224 evaluations for the TypeScript cross-check.
     This is a classical simulation.  No quantum processor is used or claimed.
  5. Writes DIR/report.json.  The app's registry (src/lib/reproduction/registry.ts) holds the
     classification of every experiment of the monograph; this report is the evidence for the rows
     whose code is in hand.

Nothing here reads personal data, opens a network connection or writes outside DIR.
"""
import argparse, csv, hashlib, json, os, shutil, subprocess, sys, time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
SUPP = HERE / "rsrs_supplement"
SCRIPTS = ["rsrs_model", "rsrs_graph", "rsrs_dynamic_corrected", "rsrs_counterfactual", "rsrs_legacy_screen",
           "rsrs_composite", "rsrs_persistence_screen", "rsrs_successor"]

# --- Book V §12, transcribed from the integrated EPUB (ch088).  Keys name the printed table cell. ---
BOOK_V = {
    "T2": {  # Table 2, means per condition: human h, unmet, free h, access
        "Professional": (90, 10, 0, 1), "Market": (90, 10, 0, 1), "Capital AI": (67.75, 0.25, 0, 0.889),
        "Central AI": (67.75, 0.25, 5.563, 0.889), "Distributed": (67.75, 0.25, 11.125, 0.889), "RSRS": (67.75, 0.25, 16.688, 1),
    },
    "T3": {  # Table 3: base tasks, projects, human time, machine time, new questions, new tests
        "Professional": (4.000, 0.000, 13.950, 0.000, 0.000, 0.000), "Market": (8.700, 1.163, 27.350, 0.000, 0.000, 0.000),
        "Capital AI": (13.056, 2.462, 9.344, 37.200, 0.000, 0.000), "Central AI": (12.844, 2.925, 10.631, 34.487, 0.000, 0.000),
        "Distributed": (11.344, 2.081, 16.113, 23.631, 0.000, 0.000), "RSRS": (12.681, 2.362, 11.169, 34.425, 0.319, 0.244),
    },
    "T3_text": {"runs": 960, "checks": 34099, "rsrs_new_questions": 51, "rsrs_new_tests": 39},
    "T4": {  # Table 4: projects, human, private, novel tests, failures  (financing, augmentation)
        ("private", "0"): (1.170, 7.644, 18.186, 0.000, 1.625), ("private", "1"): (1.111, 8.170, 18.058, 0.058, 1.620),
        ("shared", "0"): (1.166, 3.071, 15.597, 0.000, 1.528), ("shared", "1"): (1.095, 3.605, 15.348, 0.063, 1.498),
    },
    "T4_text": {"records": 5120, "assertions": 135672},
    "T5": {  # Table 5: completed, backlog, work, training, residual, novel  (H0 removed, private removed)
        ("0", "0"): (1.152, 3.737, 0.863, 1.334, 17.470, 0.013), ("0", "1"): (1.045, 4.252, 3.038, 1.328, 15.843, 0.006),
        ("1", "0"): (1.228, 3.406, 0.906, 0.931, 19.367, 0.013), ("1", "1"): (1.116, 3.994, 3.131, 0.931, 17.698, 0.016),
    },
    "T5_screen": {("0", "0"): 12, ("0", "1"): 4, ("1", "0"): 10, ("1", "1"): 2},
    "T6": {  # Table 6, provider-mediated / commons
        "completed": (1.465, 1.362), "human": (2.484, 1.642), "composite": (4.293, 4.742), "training": (0.712, 0.710),
        "recaptured": (3.232, 3.458), "residual": (16.845, 17.535), "cap": (0.758, 0.759), "candidate": (0.256, 0.184),
        "contrast_pass": (0.194, 0.140), "basic": (6.000, 5.717),
    },
    "T6_text": {"commons_unfunded_basic": 1968, "commons_records": 36864, "provider_unfunded_basic": 0, "assertion_groups": 1111604},
    "T7": {  # Table 7, P retained / P withdrawn (provider policy, H0 withdrawn)
        "T": (1024, 896), "D": (920, 520), "E": (680, 512), "I": (512, 512), "RDT_capacity_proxy": (248, 224),
        "executed_science_6": (180, 172), "RDT": (64, 88),
    },
    "T8": {  # Table 8, commons, P withdrawn: H0 retained / H0 withdrawn
        "provider_6": (304, 132), "provider_3": (448, 340), "material_3": (512, 512), "control_3": (512, 512),
        "nonval_3": (856, 864), "upstream_3": (512, 512), "CDT_local_proxy": (192, 192), "CDT_wider_proxy": (96, 96),
    },
    "T9": {  # Table 9: capacity, contrast tests, completed  (carry-over, recapture)
        ("0", "0"): (0.623, 0.209, 1.393), ("0", "0.5"): (0.623, 0.209, 1.393),
        ("1", "0"): (0.965, 0.233, 1.438), ("1", "0.5"): (0.823, 0.228, 1.431),
    },
    "T10": {"greedy_mean": 3.4375, "exact_mean": 3.90625, "positive_regret": 29, "equal": 35, "instances": 64},
    "T11": {  # Table 11: ever window, endpoint, full post-withdrawal, uninterrupted endpoint, recovered endpoint
        ("intact", "0"): (48, 12, 8, 8, 4), ("record", "0"): (48, 12, 8, 8, 4), ("record", "1"): (48, 12, 8, 8, 4),
        ("power", "0"): (48, 0, 0, 0, 0), ("power", "1"): (48, 12, 0, 0, 12),
        ("category", "0"): (48, 0, 0, 0, 0), ("category", "1"): (48, 12, 0, 0, 12),
    },
    "T12": {  # Table 12: any deficit, later recovery, recovered at endpoint (among deficit), control lapse, control recovered
        ("intact", "0"): (80, 48, 12, 0, 0), ("record", "0"): (80, 48, 12, 0, 0), ("record", "1"): (92, 48, 10, 0, 0),
        ("power", "0"): (72, 48, 14, 128, 0), ("power", "1"): (90, 48, 10, 128, 88),
        ("category", "0"): (72, 48, 14, 128, 0), ("category", "1"): (94, 48, 10, 128, 88),
    },
    "S12_15": {("intact", "0"): 224, ("power", "0"): 104, ("category", "0"): 104, ("power", "1"): 180, ("category", "1"): 202},
    "S12_9_persistence": {"0": (192, 128, 64), "1": (192, 48, 144)},
}

# Book VI Table 3 (exact mean success probabilities over all marks).
BOOK_VI_T3 = {3: (0.526953, 0.717676, 0.865332, 0.945312), 4: (0.370795, 0.614487, 0.833125, 0.961319),
              5: (0.263651, 0.536517, 0.819637, 0.999182)}
LAMBDAS = (0.30, 0.15, 0.05, 0.0)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def rows(p):
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def mean(xs):
    xs = list(xs)
    return sum(xs) / len(xs)


class Report:
    def __init__(self):
        self.experiments = []

    def add(self, eid, source, classification, checks, note=""):
        ok = all(c["ok"] for c in checks)
        self.experiments.append({"id": eid, "source": source, "classification": classification, "all_match": ok,
                                 "checks": checks, "note": note})

    @staticmethod
    def check(name, book, computed, tol):
        computed = round(computed, 9) if isinstance(computed, float) else computed
        ok = abs(float(computed) - float(book)) <= tol
        return {"name": name, "book": book, "computed": computed, "tolerance": tol, "ok": ok}


def run_rsrs(out: Path, rep: Report):
    run = out / "run"
    if run.exists():
        shutil.rmtree(run)
    run.mkdir(parents=True)
    for s in SCRIPTS:
        shutil.copy(SUPP / f"{s}.py", run / f"{s}.py")
    timings = {}
    for s in SCRIPTS:
        t0 = time.time()
        # -I: isolated mode; cwd = run so the scripts' relative paths stay inside DIR.
        r = subprocess.run([sys.executable, "-I", f"{s}.py"], cwd=run, capture_output=True, text=True, timeout=900)
        timings[s] = round(time.time() - t0, 2)
        (run / f"{s}.stdout.txt").write_text(r.stdout + r.stderr)
        if r.returncode != 0:
            raise SystemExit(f"{s}.py failed: {r.stderr[-400:]}")

    published = dict(line.split()[::-1] for line in (SUPP / "published_csv.sha256").read_text().splitlines() if line.strip())
    hash_checks = []
    for name, h in sorted(published.items()):
        got = sha(run / name) if (run / name).exists() else "missing"
        hash_checks.append({"name": name, "book": h, "computed": got, "tolerance": 0, "ok": got == h})
    rep.add("V-supplement-csv", "RSRS_Final_Computational_Supplement.zip (10 CSVs)", "exact_reproduction" if all(c["ok"] for c in hash_checks) else "not_reproducible",
            hash_checks, "Regenerated CSVs compared byte for byte (SHA-256) with the CSVs shipped in the archive.")
    C = Report.check

    # Table 2
    a = rows(run / "rsrs_results.csv")
    ch = []
    for pol, vals in BOOK_V["T2"].items():
        r = [x for x in a if x["policy"] == pol]
        for k, b in zip(("human", "unmet", "free", "access"), vals):
            ch.append(C(f"T2 {pol} {k}", b, mean(float(x[k]) for x in r), 0.0005 + 1e-9))
    rep.add("V-12-T2", "Book V §12 Table 2 · rsrs_model.py", "exact_reproduction", ch,
            "Central AI free hours: exact mean 5.5625, printed 5.563 (half-up rounding); Python's round() prints 5.562.")

    # Table 3
    g = rows(run / "rsrs_graph_results.csv")
    ch = []
    for pol, vals in BOOK_V["T3"].items():
        r = [x for x in g if x["policy"] == pol]
        for k, b in zip(("base_done", "projects", "human", "machine", "new_proposed", "new_done"), vals):
            ch.append(C(f"T3 {pol} {k}", b, mean(float(x[k]) for x in r), 0.0005 + 1e-9))
    rs = [x for x in g if x["policy"] == "RSRS"]
    ch += [C("§12.1 runs", 960, len(g), 0), C("§12.1 checks", 34099, sum(int(x["checks"]) for x in g), 0),
           C("§12.2 RSRS new questions", 51, sum(int(x["new_proposed"]) for x in rs), 0),
           C("§12.2 RSRS new tests", 39, sum(int(x["new_done"]) for x in rs), 0)]
    rep.add("V-12-T3", "Book V §12.1–12.2 Table 3 · rsrs_graph.py", "exact_reproduction", ch)

    # Table 4
    d = rows(run / "rsrs_dynamic_corrected_results.csv")
    ch = []
    for (gov, aug), vals in BOOK_V["T4"].items():
        r = [x for x in d if x["govern"] == gov and x["augment"] == aug]
        for k, b in zip(("projects", "human", "private", "new_done", "failures"), vals):
            ch.append(C(f"T4 {gov}/{aug} {k}", b, mean(float(x[k]) for x in r), 0.0005 + 1e-9))
    ch += [C("§12.4 period records", 5120, len(d), 0), C("§12.4 assertions", 135672, sum(int(x["checks"]) for x in d if x["period"] == "7"), 0)]  # cumulative per trajectory, as the script counts
    rep.add("V-12-T4", "Book V §12.4 Table 4 · rsrs_dynamic_corrected.py", "exact_reproduction", ch)

    # Table 5 and the technical screen
    cf = rows(run / "rsrs_counterfactual_results.csv")
    ch = []
    for (h, c), vals in BOOK_V["T5"].items():
        r = [x for x in cf if x["remove_h"] == h and x["remove_c"] == c]
        for k, b in zip(("completed", "backlog", "work", "training", "free", "novel"), vals):
            ch.append(C(f"T5 H0={h} private={c} {k}", b, mean(float(x[k]) for x in r), 0.0005 + 1e-9))
    screen = defaultdict(int)
    by = defaultdict(list)
    for x in cf:
        by[(x["seed"], x["remove_h"], x["remove_c"], x["augment"], x["recapture"])].append(x)
    intact = {}
    for k, v in by.items():
        intact[k] = sum(int(x["completed"]) for x in v)
    for k, v in by.items():
        tot = intact[k]
        base = intact[(k[0], "0", "0", k[3], k[4])]
        passes = tot >= 12 and all(int(x["completed"]) >= 1 for x in v) and tot >= 0.95 * base
        screen[(k[1], k[2])] += passes
    for key, b in BOOK_V["T5_screen"].items():
        ch.append(C(f"§12.6 screen H0={key[0]} private={key[1]}", b, screen[key], 0))
    rep.add("V-12-T5", "Book V §12.6 Table 5 + technical screen · rsrs_counterfactual.py, rsrs_legacy_screen.py", "exact_reproduction", ch,
            "Residual time is the CSV column 'free' (8 = research + training + recaptured + residual). The screen is recomputed here independently of rsrs_legacy_screen.py.")

    # Table 6, 9 (composite periods)
    comp = rows(run / "rsrs_composite_results.csv")
    ch = []
    for k, (bp, bc) in BOOK_V["T6"].items():
        for pol, b in (("provider", bp), ("commons", bc)):
            ch.append(C(f"T6 {pol} {k}", b, mean(float(x[k]) for x in comp if x["policy"] == pol), 0.0005 + 1e-9))
    unf = defaultdict(int)
    for x in comp:
        if float(x["basic"]) < 6:
            unf[x["policy"]] += 1
    ch += [C("§12.8 commons unfunded basic records", 1968, unf["commons"], 0), C("§12.8 provider unfunded basic records", 0, unf["provider"], 0),
           C("§12.8 commons records", 36864, sum(1 for x in comp if x["policy"] == "commons"), 0),
           C("§12.8 assertion groups", 1111604, sum(int(x["checks"]) for x in comp), 0)]
    rep.add("V-12-T6", "Book V §12.8 Table 6 · rsrs_composite.py", "exact_reproduction", ch)
    ch = []
    for (carry, recap), vals in BOOK_V["T9"].items():
        r = [x for x in comp if x["carry"] == carry and x["recap"] == recap]
        for k, b in zip(("cap", "contrast_test", "completed"), vals):
            ch.append(C(f"T9 carry={carry} recap={recap} {k}", b, mean(float(x[k]) for x in r), 0.0005 + 1e-9))
    rep.add("V-12-T9", "Book V §12.10 Table 9 · rsrs_composite.py", "exact_reproduction", ch)

    # Tables 7, 8 (threshold screens)
    th = rows(run / "rsrs_threshold_results.csv")
    def tsum(pol, h, p, k):
        return sum(int(x[k]) for x in th if (x["policy"], x["rm_h"], x["rm_p"]) == (pol, h, p) and x[k] not in ("", "unknown"))
    ch = []
    for k, (b0, b1) in BOOK_V["T7"].items():
        ch.append(C(f"T7 P retained {k}", b0, tsum("provider", "1", "0", k), 0))
        ch.append(C(f"T7 P withdrawn {k}", b1, tsum("provider", "1", "1", k), 0))
    ch.append({"name": "T7 observed researcher exclusion", "book": "Unknown",
               "computed": sorted({x["observed_exclusion"] for x in th}), "tolerance": 0,
               "ok": {x["observed_exclusion"] for x in th} == {"unknown"}})
    rep.add("V-12-T7", "Book V §12.9 Table 7 (RDT proxies) · rsrs_composite.py", "exact_reproduction", ch,
            "Observed exclusion X stays 'unknown' in every row: the model cannot observe real exclusion.")
    ch = []
    for k, (b0, b1) in BOOK_V["T8"].items():
        ch.append(C(f"T8 H0 retained {k}", b0, tsum("commons", "0", "1", k), 0))
        ch.append(C(f"T8 H0 withdrawn {k}", b1, tsum("commons", "1", "1", k), 0))
    rep.add("V-12-T8", "Book V §12.9 Table 8 (CDT proxies) · rsrs_composite.py", "exact_reproduction", ch,
            "The printed row 'Provider + scientific retention, final 3 cycles' is the CSV column provider_3.")
    per = rows(run / "rsrs_persistence_results.csv")
    ch = []
    for x in per:
        b = BOOK_V["S12_9_persistence"][x["rm_h"]]
        for k, bv in zip(("local_endpoint", "also_provider_6", "not_provider_6"), b):
            ch.append(C(f"§12.9 persistence H0={x['rm_h']} {k}", bv, int(x[k]), 0))
    rep.add("V-12-9-persistence", "Book V §12.9 conditional intersection · rsrs_persistence_screen.py", "exact_reproduction", ch,
            "Numbers printed by the script; the prose of §12.9 is truncated in the EPUB after 'Conditioning on the 192 local endpoint passes'.")

    # Table 10
    ex = rows(run / "rsrs_exact_results.csv")
    b = BOOK_V["T10"]
    ch = [C("T10 instances", b["instances"], len(ex), 0), C("T10 mean greedy", b["greedy_mean"], mean(int(x["greedy"]) for x in ex), 1e-9),
          C("T10 mean exact", b["exact_mean"], mean(int(x["exact"]) for x in ex), 1e-9),
          C("T10 positive regret", b["positive_regret"], sum(int(x["gap"]) > 0 for x in ex), 0),
          C("T10 equal objective", b["equal"], sum(int(x["gap"]) == 0 for x in ex), 0)]
    rep.add("V-12-T10", "Book V §12.12 Table 10 · rsrs_composite.py exact_benchmark", "exact_reproduction", ch)

    # Tables 11, 12 and §12.15
    w = [x for x in rows(run / "rsrs_successor_windows.csv") if x["withdraw"] == "1"]
    def wsel(mode, restore):
        return [x for x in w if x["mode"] == mode and x["restore"] == restore]
    ch = []
    for (mode, restore), vals in BOOK_V["T11"].items():
        r = wsel(mode, restore)
        for k, bv in zip(("ever_window", "endpoint", "all_post", "uninterrupted_endpoint", "recovered_endpoint"), vals):
            ch.append(C(f"T11 {mode}/{restore} {k}", bv, sum(int(x[k]) for x in r), 0))
    rep.add("V-12-T11", "Book V §12.13 Table 11 · rsrs_successor.py", "exact_reproduction", ch)
    ch = []
    for (mode, restore), vals in BOOK_V["T12"].items():
        r = wsel(mode, restore)
        computed = (sum(int(x["deficit"]) for x in r), sum(int(x["provision_recovery"]) for x in r),
                    sum(1 for x in r if x["deficit"] == "1" and x["provision_endpoint"] == "1"),
                    sum(int(x["control_lapse"]) for x in r), sum(int(x["control_recovery"]) for x in r))
        for k, bv, cv in zip(("deficit", "provision_recovery", "recovered_endpoint_among_deficit", "control_lapse", "control_recovery"), vals, computed):
            ch.append(C(f"T12 {mode}/{restore} {k}", bv, cv, 0))
    rep.add("V-12-T12", "Book V §12.14 Table 12 · rsrs_successor.py", "exact_reproduction", ch)
    ch = [C(f"§12.15 followpass {m}/{r}", bv, sum(int(x["followpass"]) for x in wsel(m, r)), 0) for (m, r), bv in BOOK_V["S12_15"].items()]
    rep.add("V-12-15", "Book V §12.15 held-out checks · rsrs_successor.py", "exact_reproduction", ch)

    # A row whose printed values do not all match keeps its numbers and is downgraded, not edited.
    for e in rep.experiments:
        if e["id"].startswith("V-12") and not e["all_match"]:
            e["classification"] = "numerical_within_tolerance" if all(abs(float(c["computed"]) - float(c["book"])) <= 0.002 for c in e["checks"] if isinstance(c["book"], (int, float))) else "not_reproducible"
    return timings


def run_grover(out: Path, rep: Report):
    import numpy as np
    import math
    evals = []
    for n in (3, 4, 5):
        d = 2 ** n
        theta = math.asin(1 / math.sqrt(d))
        k = math.floor(math.pi / (4 * theta))
        s = np.full(d, 1 / math.sqrt(d))
        D = 2 * np.outer(s, s) - np.eye(d)
        for lam in LAMBDAS:
            for m in range(d):
                O = np.eye(d); O[m, m] = -1
                U = D @ O
                rho = np.outer(s, s)
                for _ in range(k):
                    rho = (1 - lam) * (U @ rho @ U.T) + lam * np.eye(d) / d
                p = float(rho[m, m])
                closed = 1 / d + (1 - lam) ** k * (math.sin((2 * k + 1) * theta) ** 2 - 1 / d)
                eig = float(np.linalg.eigvalsh(rho).min())
                evals.append({"n": n, "lambda": lam, "mark": m, "k": k, "p": p, "closed": closed,
                              "trace": float(np.trace(rho)), "min_eig": eig})
    (out / "grover.json").write_text(json.dumps({"execution": "classical_simulation", "evaluations": evals}, indent=1))
    C = Report.check
    ch = [C("Q evaluations", 224, len(evals), 0),
          C("Q max |p - closed form|", 0, max(abs(e["p"] - e["closed"]) for e in evals), 1e-8),
          C("Q max |trace - 1|", 0, max(abs(e["trace"] - 1) for e in evals), 1e-8),
          {"name": "Q PSD within tolerance", "book": True, "computed": min(e["min_eig"] for e in evals) > -1e-8, "tolerance": 0,
           "ok": min(e["min_eig"] for e in evals) > -1e-8}]
    for n in (3, 4, 5):
        for i, lam in enumerate(LAMBDAS):
            v = mean(e["p"] for e in evals if e["n"] == n and e["lambda"] == lam)
            ch.append(C(f"Q Table 3 n={n} λ={lam}", BOOK_VI_T3[n][i], v, 5e-7))
    rep.add("VI-6-Q", "Book VI §6 Experiment Q (Table 3) · equations and parameters printed in §6", "exact_reproduction", ch,
            "Fully specified in the text (operator, channel, k, marks, λ); every printed digit agrees. Classical density-matrix simulation: no quantum processor was used and this is not a quantum-hardware result.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(HERE / "out"))
    ap.add_argument("--only", choices=["rsrs", "grover"], default=None)
    a = ap.parse_args()
    out = Path(a.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    rep = Report()
    timings = {}
    if a.only in (None, "rsrs"):
        timings = run_rsrs(out, rep)
    if a.only in (None, "grover"):
        try:
            run_grover(out, rep)
        except ImportError:
            rep.add("VI-6-Q", "Book VI §6 Experiment Q", "not_run", [], "NumPy is not installed; skipped (not counted as reproduced).")
    report = {"generated_by": "research/reproduce.py", "python": sys.version.split()[0], "timings_s": timings,
              "experiments": rep.experiments,
              "summary": {e["id"]: {"classification": e["classification"], "all_match": e["all_match"],
                                    "checks": len(e["checks"]), "mismatches": [c["name"] for c in e["checks"] if not c["ok"]]} for e in rep.experiments}}
    (out / "report.json").write_text(json.dumps(report, indent=1, default=str))
    for e in rep.experiments:
        bad = [c for c in e["checks"] if not c["ok"]]
        print(f"{e['id']:22s} {e['classification']:28s} checks={len(e['checks']):3d} mismatches={len(bad)}")
        for c in bad:
            print(f"    MISMATCH {c['name']}: book={c['book']} computed={c['computed']}")


if __name__ == "__main__":
    main()
