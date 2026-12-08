RSRS — computational supplement

All experiments use constructed parameters, not empirical datasets.
Requires Python 3.9+; standard library only.
Extract this archive to a writable directory. Run, in order:
  python rsrs_model.py
  python rsrs_graph.py
  python rsrs_dynamic_corrected.py
  python rsrs_counterfactual.py
  python rsrs_legacy_screen.py
  python rsrs_composite.py
The final script generates three CSVs: period records, matched threshold screens, and exact ready-batch results. Each of the other four model scripts generates its corresponding CSV. The legacy screen reproduces the counts in §12.6. All CSVs are included. Output files are overwritten by execution. Blank economic/authority fields in the threshold CSV mean the specified H0 employer relation is not applicable. Observed real-world exclusion is unknown. These experiments have different units and cannot be pooled as empirical observations.

Successor evaluator and persistence tests (Sections 12.9, 12.13–12.15):
  python rsrs_persistence_screen.py
  python rsrs_successor.py
The first derives rsrs_persistence_results.csv from rsrs_threshold_results.csv.
The second writes rsrs_successor_periods.csv and rsrs_successor_windows.csv.
The seven evaluator paths share matched exogenous conditions. All provision,
renewal, recognition, control and scientific gates are finite toy proxies.
Their counts are not real-world frequencies. Inspect each CSV's columns and
script definitions for the exact scope of the associated gate.
