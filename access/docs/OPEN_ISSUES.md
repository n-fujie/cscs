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

## Closed-beta security (started, not finished — deferred to Phase 9)

Schema and library code exist; the parts below are not wired up, so they are not counted as working.

- Email verification and consent (`RCS_BETA_GATES`): no route or page lets a member confirm an address or give consent. The gates are therefore off unless `RCS_BETA_GATES=on`; switching them on now blocks every write.
- Two-person approval of role changes (`rcs_admin_actions`): table and trigger exist; no tool proposes or approves actions.
- Outbox delivery, backups and restore checks: no scripts exist.
- Ledger checkpoints: `createCheckpoint` / `verifyCheckpoint` exist; no route.
- Session list and revocation, invitation revocation: library functions only, no route.
- Working: idle-session expiry (120 min) and ending all sessions when a role or password changes (database trigger, tested).

## Book VII common base (Phase 3)

- Rights on productive resources are recorded and granted by adopted decision, but are not yet checked on every operation (commitments, suspensions).
- The eight-stage transaction and its separate clocks (§3) are not modelled yet; they come with RSRS (Phase 4) and Recourse After Approval (Phase 6).
- The constructed CDT panels the text cites are not reproduced: the separate Capital Discard Threshold paper is not in hand.
- The four/five-arm coupled comparison of §8 is a research design; it is not run (Phase 10 simulator).
- Constitution pages are in the RCS research area and need an RCS member account; role-separated screens come in Phase 9.

## Not verified

- Operator details and contact address for the privacy policy (not supplied).
- Privacy policy and terms are drafts, not legally reviewed.
- Housing-support entries: checked against official pages on 2026-12-03; they can change. The PhilPapers page blocks automated checks.
- No real partner organisations, users, move-ins or funding. Most numbers on screen are synthetic and labelled.
- Not deployed. Not tested on physical iOS/Android devices (tested at phone width in a desktop browser).
- AI polishing was tested only with a mocked provider; no live AI call was made.

## Environment notes

- The local preview launcher in the desktop app could not read `.env.local`; the dev server was run from a shell.
