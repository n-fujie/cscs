# CSCS 1.0 — App Review notes, App Privacy answers, age rating (draft for the operator)

## Notes for App Review (paste into App Store Connect › App Review Information › Notes)

CSCS is a research tool for a seven-book academic monograph on institutional design (CSCS) and its supplement
"Recourse After Approval". All features work offline on the device without an account, a server or a network
connection; no demo account is needed.

How to review:
1. Research tab → open any model (for example "Recourse After Approval › Panel 2") → "Run on this device".
   The result, its source section, engine version and SHA-256 are shown. "Save to records" stores it.
2. Records tab → open the record → "Verify integrity" recomputes the SHA-256. "Import from Files" adds a file;
   "Export PDF" / "Export record (JSON)" open the Share Sheet.
3. Settings → optional Face ID lock; "Delete all data on this device" removes everything.
4. Connection tab (optional): no public server is operated. The tab only shows the status reported by a CSCS
   web server that a researcher runs themselves; without one it shows "No server configured". Sign-in there
   uses an existing account of that self-hosted server; the app creates no accounts.

About the name: "CSCS" stands for "Credit Score Communism System", the title of the theory being studied. The
app does not compute, store or display a credit score or any rating of a person, and offers no financial,
lending, payment, employment-screening or legal service. Every result is labelled as a research simulation.

The app contains no user-generated content shared with other users, no advertising, no analytics and no
third-party SDKs. The research engine is bundled JavaScript run by JavaScriptCore; it is part of the binary,
is never downloaded or updated remotely, and cannot change the app's features (Guideline 2.5.2).

Contact for review: **[operator name, email and phone — to be entered by the operator]**

## App Privacy (App Store Connect › App Privacy)

- Data collection: **"No, we do not collect data from this app."**
  Rationale: records, files and results stay on the device; nothing is sent to the developer. The optional
  connection sends a user's email and password only to a server the user themself configured and operates
  (not the developer), which Apple's definition does not count as collection by the developer. If the operator
  ever runs a server for users, this answer must be revisited before that release.
- Tracking: No. No tracking domains. `PrivacyInfo.xcprivacy`: no collected data types; required-reason API
  UserDefaults (CA92.1).

## Age rating questionnaire (expected answers)

| Item | Answer |
|---|---|
| Violence, sexual content, profanity, horror, drugs, alcohol, tobacco, mature themes | None |
| Simulated gambling / gambling / contests | None |
| Medical or treatment information | None |
| Unrestricted web access | No (the app opens no web content) |
| User-generated content, messaging, social features | No |
| Advertising | No |
| Parental controls / age assurance | Not applicable |
| Expected rating | 4+ |

## Export compliance

`ITSAppUsesNonExemptEncryption = NO`: the app uses only Apple's system cryptography (CryptoKit SHA-256, HTTPS via
URLSession, Keychain), which is exempt.

## Guideline check (Apple App Review Guidelines as published 16 Oct 2026; verify again on the submission date)

| Guideline | Status in 1.0 |
|---|---|
| 2.1 App completeness | All features work offline; no placeholder content in the UI. **Blocker:** the privacy policy and terms bundled in the app still contain operator/contact placeholders. |
| 2.3 Accurate metadata | Description lists only implemented features; screenshots from the running app. |
| 2.5.2 Self-contained | Engine bundled; no downloaded code. |
| 2.5.19 / hidden features | None; nothing can be switched on remotely. Legal-stop features are absent from the binary, not hidden. |
| 4.2 Minimum functionality | Native SwiftUI app with offline computation, records, Files/Share integration; not a website wrapper. |
| 1.2 User-generated content | Not applicable: no posting or sharing between users in 1.0. |
| 5.1.1(i) Privacy policy | Text written (en/ja); **URL must be hosted by the operator**. |
| 5.1.1(v) Account deletion | The app creates no accounts; sign-in is only to accounts on a self-hosted server, deleted by that server's operator (stated in the app). Reassess if the operator ever offers accounts. |
| 5.1.1(ix) Regulated / sensitive fields | No financial, health, gambling or crypto service is offered. The name contains "Credit Score": reviewers may ask; the note above explains. If Apple treats it as financial, submission must come from a legal entity. |
| 5.1.2 Data use and sharing | No data shared. |
| Xcode / SDK | Built with Xcode 26.2 and the iOS 26.2 SDK (meets the Xcode 26 requirement in force since 28 Apr 2026). |
