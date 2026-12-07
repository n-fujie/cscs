# Open issues

## Not enabled (by design, until legal review)

- Real guarantee underwriting, fundraising, guarantee fees, taking on debt. Guarantees are simulation-only and constrained to synthetic data in the schema.
- Payments. Institutional prices (Basic ¥29,800 / Pro ¥98,000 / Enterprise) are shown as business hypotheses; there is no checkout.
- Brokerage, legal services, use of credit information, rent-guarantee business — need confirmation of Japanese law, licences and contract terms with experts.

## Not implemented

- MHEG condition texts: the 12-item structure exists; the texts were not supplied.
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

- Phase 2 (utilization audit, research opportunities) and Phase 3 (collective guarantees) are not implemented; the pages say so.
- Independent timestamp proofs are stored but not verified.
- Verifier-independence rules are heuristics; coordinated fake accounts can get past them.
- No rate limiting, email verification or invitations; set `RCS_SIGNUP=closed` on any shared deployment.
- Deletion cannot reach third-party copies or database backups.
- The full texts of RDT, MSOI, ghost-workerization and data-immortality papers were not available; see RCS.md §1.

## Not verified

- Operator details and contact address for the privacy policy (not supplied).
- Privacy policy and terms are drafts, not legally reviewed.
- Housing-support entries: checked against official pages on 2026-12-03; they can change. The PhilPapers page blocks automated checks.
- No real partner organisations, users, move-ins or funding. Most numbers on screen are synthetic and labelled.
- Not deployed. Not tested on physical iOS/Android devices (tested at phone width in a desktop browser).
- AI polishing was tested only with a mocked provider; no live AI call was made.

## Environment notes

- The local preview launcher in the desktop app could not read `.env.local`; the dev server was run from a shell.
