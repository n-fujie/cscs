# Open issues

## Not enabled (by design, until legal review)

- Real guarantee underwriting, fundraising, guarantee fees, taking on debt. Guarantees are simulation-only and constrained to synthetic data in the schema.
- Payments. Institutional prices (Basic ¥29,800 / Pro ¥98,000 / Enterprise) are shown as business hypotheses; there is no checkout.
- Brokerage, legal services, use of credit information, rent-guarantee business — need confirmation of Japanese law, licences and contract terms with experts.

## Not implemented

- MHEG condition texts: the 12-item structure exists. The texts are now in hand (Book I, Schedule C, 7 Dec 2026 monograph) but are not yet in the software.
- AI agents acting for people in institutions.
- Extension to employment, social security, finance (architecture allows it).
- Long-term measurement of whether rule changes last (only recording exists).
- Token-based auth for native iOS/Android clients.
- Password reset and email invitations for institutional members (admins set an initial password).
- Moderation workflow for anonymous reports (texts are visible only to platform operators).
- Real-time reminders/notifications for deadlines (push notifications not built).
- Rate limiting at the edge for public POST endpoints (duplicates are blocked per device token; login has account lockout).

## Research Credit Sharing (RCS)

Details in [RCS.md](RCS.md) §2 and §6.

- Independent timestamp proofs are stored but not verified (shown as "asserted, not verified").
- Independence and collusion checks are heuristics; coordinated fake accounts with unrelated details can get past them.
- No email verification. Signup is by invitation; rate limits slow abuse but do not identify people.
- Deletion cannot reach third-party copies or operator backups; this build makes no backups itself.
- noai headers are requests and do not stop collection by parties who ignore them.
- Not found locally: a separate *Political Economy of Xenoscience*, a separate Responsible Operational-Shape Realism paper, an RDT paper, and a CSCS version newer than the 52-page monograph. These are not claimed as implemented; see RCS.md §1.1.
- Simulator results are synthetic and its parameters are not fitted to data.
- Not built: external research infrastructure, automated similarity detection, any money or financial guarantee.

## Closed-beta security (Phase 9)

Working: email confirmation and consent (`/rcs/account`), beta gates (on by default in production, `RCS_BETA_GATES=on|off` overrides), session list and revocation, invitation withdrawal, ledger checkpoints with a verify route, two-person operator actions (API), security headers, idle-session expiry and ending sessions on role or password change.

- No mail provider is connected (a paid contract; needs approval). Codes wait in `rcs_outbox`; an operator passes them on by hand (`npm run outbox`).
- Two-person operator actions have an API (`/api/v1/platform/admin-actions`) but no screen.
- `npm run backup:check` proves a dump restores; nothing schedules it and no dump leaves the machine. Off-site storage would be a contract.
- The Content-Security-Policy keeps `'unsafe-inline'` for scripts because Next.js emits inline bootstrap scripts; nonce-based CSP would make every page dynamic.
- Fixed in passing: a ledger checkpoint recorded the wrong head once the ledger passed 99 entries (ordering by a text column).
- The beta has not been run with real invitees. Rate limits are per account or address and do not identify people.

## Integrated comparison and role views (Phase 9)

- The integrated model (`cscs-integrated-1.0`) was designed for this build; the monograph does not specify a combined model. Mechanisms are simplified to one effect each, and failure thresholds are stipulated.
- Under its assumptions the collective guarantee is classed in most seeds (burden falls on lower-wealth guarantors) even with full CSCS; no mechanism in the model counters this. Rule revision and the expiry review change nothing once non-conversion holds. These are reported, not tuned away.
- Book IV enters only as scoped vs broad restriction; Book VI only as provider dependency and outage. Neither book's own experiments are re-run inside the integrated model.
- Role views are navigation, not permissions: any member can open any view. Housing users and organisation staff use the existing non-RCS pages.

## Book VII common base (Phase 3)

- Rights on productive resources are recorded and granted by adopted decision, but are not yet checked on every operation (commitments, suspensions).
- The eight-stage transaction and its clocks (§3) are modelled for housing cases only (Phase 6).
- The constructed CDT panels the text cites are not reproduced: the separate Capital Discard Threshold paper is not in hand.
- The four/five-arm coupled comparison of §8 is a research design; it is not run (Phase 10 simulator).
- Constitution pages are in the RCS research area and need an RCS member account; role-separated screens come in Phase 9.

## Book V RSRS (Phase 4)

- The scheduler is a finite greedy heuristic on the ready batch. The exact reference is exponential and declines above nine ready operations.
- Bearer capacity is one number per cycle; there is no calendar. Human time is never reserved as a Book VII commitment (a body is not a productive resource); machine components linked to a certified resource are.
- Book VII resource rights (use, stop, …) are still not checked when RSRS reserves or starts work.
- The §12.1–§12.11 and §12.13–§12.15 experiments are not re-executed: the book's Python scripts are not in hand. Only Table 2 is reproduced exactly; the §12.12 design runs on this project's own seeds (27/64 positive regret vs the book's 29/64).
- The successor probe is a witnessed record. An automated sandbox replay (incumbent vs challenge on the same feasible set) is not built.
- No federation between nodes (§10); compositional question generation is a `new_generation` record without candidate search (§10.1).
- RDT/CDT studies (Book VII) are not linked automatically to RSRS rounds or exclusion records.
- The §13 pilot with a real research group has not been run. Starting a hazardous operation only checks an adopted `RSRS-APPROVAL-…` decision; there is no clinical or ethics review workflow, so real bodily intervention stays impossible to register.
- The agreed scientific coverage floor (§14) is not computed; a review must judge it.

## Book III autonomous production (Phase 5)

- Industries are constructed or fictional only; `data_kind = 'real'` is refused by the database until legal review. No column identifies a worker; time accounts are cohort aggregates of at least five.
- WDT runs are diagnostics in invented units. T, E and D are computed; P and WDE come only from recorded observations with evidence. No route reads a WDT result to change anyone's access or employment.
- Book III's P (power to enact) corresponds to Book VII's I (operative authority); a run can be attached to a Book VII WDT study but does not write findings into it.
- The capital-configuration requirements in `capitalReading` are a provisional reading of §2.6, not a table from the book.
- Line actions match a right's holder to the acting member's handle. Acting on behalf of a collective holder (through a mandate) is not modelled.
- Only Study I (§11.2) and the exact countermodels (§7.1, §11.11, §11.13) are reproduced. Studies II–VII need the book's Python supplements, which are not in hand.
- §9.4 relation-ledger and §9.5 class-formation registers are recorded but not analysed over time; the §12 pilot programme is not run.

## Recourse After Approval (Phase 6)

- The simulator runs on this project's own seeds and population model; it does not reproduce the supplement's Table 3 exactly. Under scarce stock the protected arm shows a net gain (+10.6 move-ins) where the book reports a loss (−2.8).
- The second panel, day-order sensitivity, the native allocation algorithms and the global recourse reference are not in hand (Source Missing).
- `cases.moved_in_on` can still be edited directly on the case form; the access event is the evidenced record.
- The reserve headroom check applies only to guarantors with funding rows; legacy guarantors without funding keep the old behaviour.
- The platform vs staffed comparison is descriptive (counts per route); route assignment is not randomised, so no causal effect is claimed.
- MHEG Table 12 is not mapped to access stages.
- All money is simulated. Real guarantees, payments and real-estate brokerage remain Legally Disabled.

## Book IV protective operations (Phase 7)

- Study A's fixture is reconstructed from the published counts (the book's model.py is not in hand). It matches every number in §8.2–§8.3, but the book's exact functions may differ.
- Study B runs this project's own seeds and case generator. Means are close to the book's (e.g. dual vs scoped −23.9 legitimate / −2.19 invalid vs −24.27 / −2.26), and the hold effect is +2.67 vs the book's +1.57. A hold here applies only while a flagged request is reviewed.
- The dated queue (§10.4–§10.5), continuity (§10.6) and renewal (§10.7) studies are not re-run: extension.py, continuity.py and renewal.py are not in hand (Source Missing).
- Escalation after two unknown reviews, and an overdue review, are shown on the case page; there is no routing to an external reviewer or competent authority.
- Independence of a reviewer is checked by member and by office name only. An independent evidence channel (§10.6–§10.7) is not modelled.
- Restriction scope is not yet enforced on other modules' operations (for example a restricted `fund_transfer` channel does not block a Book VII commitment).
- The 14-day review limit reuses Book VII §3; Book IV gives no number.
- Re-running `db/schema.sql` on a database that already held later ledger record types failed since Phase 3; fixed by adding the superseded constraint copies `not valid`.

## Book VI quantum-age atlas (Phase 8)

- No quantum processor is used anywhere. Experiment Q is exact linear algebra for an idealised depolarising channel, computed on a classical computer. Investigations may declare only `none` or `classical_simulation`; `hardware` is refused by the schema. Nothing is labelled quantum-tested.
- Experiments P, T, E, B, S and the RDT witness are reconstructed from the published numbers (model.py, extension.py and verify.py are not in hand). Every published count and mean reproduces exactly, but the book's own functions may differ in cases it does not report.
- Table 3 is displayed with ties rounded to even: the exact n = 3, λ = 0 value 0.9453125 is printed 0.945312 as in the book.
- C05 (surplus-value appropriation), C07 (competitive accumulation) and other features marked U stay unresolved: the module records claims but does not supply the value-form, labour or competition analysis they need.
- MS9 and MS10 readings are always marked hypothetical; there is no way to record that actual institutions and effects were documented.
- Appendix B physical-trace fields (instrument and interface versions, time uncertainty, calibration, raw observations) are not modelled.
- The §15 joint quantum-research pilot and ON10 practice are not run. Register readings are not linked to Book VII CDT studies automatically.

## Not verified

- Operator details and contact address for the privacy policy (not supplied).
- Privacy policy and terms are drafts, not legally reviewed.
- Housing-support entries: checked against official pages on 2026-12-03; they can change. The PhilPapers page blocks automated checks.
- No real partner organisations, users, move-ins or funding. Most numbers on screen are synthetic and labelled.
- Not deployed. Not tested on physical iOS/Android devices (tested at phone width in a desktop browser).
- AI polishing was tested only with a mocked provider; no live AI call was made.

## Environment notes

- The local preview launcher in the desktop app could not read `.env.local`; the dev server was run from a shell.
