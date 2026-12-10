# CSCS 1.0 — App Review notes, App Privacy answers, age rating (draft for the operator)

## Notes for App Review (paste into App Store Connect › App Review Information › Notes)

CSCS is an educational and research app by Naoto Fujie (P/A Institute) for a seven-book academic monograph on
institutional design and its supplement "Recourse After Approval". It studies credit institutions, the allocation
of research resources, autonomous production, responsibility and institutional revision.

It does NOT provide real personal credit screening, lending, financial guarantees, payments, crime prediction,
employment decisions, real-estate brokerage or legal services. Nothing in the app scores, ranks, excludes or
punishes a person. Simulation figures come from synthetic models and do not prove real-world effectiveness;
every result screen says "Research simulation. Not an institutional decision, and never a decision about a person."

All core features work offline on the device without an account, an AI model, a server or a network connection.
No demo account is needed, and nothing is hidden or switched on remotely: the build you review is the whole app.

How to review (about 3 minutes):
1. Research tab → "Recourse After Approval" → "Panel 2 (§8–§12)" → "Run on this device" (a few seconds). The result shows its
   source section, engine version and SHA-256. "Save to records" stores it. "Stop" discards a run in progress.
2. Also try "Book V — RSRS › Scheduler policy comparison", "Book VI — MSOI › MS0–MS10 atlas and five S",
   "Book III — WDT › Study I (384 worlds)" and "Book VII › Joint governance gates".
3. Records tab → open the record → "Verify integrity" recomputes each SHA-256. "Import from Files" adds a file;
   "Export PDF" / "Export record (JSON)" open the Share Sheet.
4. Settings → optional Face ID lock; "What this app never does"; "Delete all data on this device".
5. Connection tab (optional, can be skipped): no public server is operated. Without a self-hosted CSCS web
   server it shows "No server configured". The app creates no accounts.

About the name: "CSCS" stands for "Credit Score Communism System", the title of the theory being studied. The
app computes, stores and displays no credit score or rating of any person.

No user-generated content is shared between users; no advertising, analytics or third-party SDKs. The research
engine is JavaScript bundled in the binary and run by JavaScriptCore; it is never downloaded or updated remotely
and cannot change the app's features (Guideline 2.5.2).

Contact for review: Naoto Fujie, llcterraio@gmail.com, phone **[entered by the operator in App Store Connect; not stored in this repository]**

## App Privacy (App Store Connect › App Privacy)

- Data collection: **"No, we do not collect data from this app."**
  Checked against the code on 2026-12-09:
  - Records, files, notes and results stay in the app's container. They are sent only when the user shares them
    through the Share Sheet or Files.
  - The research engine makes no network request.
  - There is no analytics, crash-reporting SDK, advertising or third-party code. Crash reports that users share
    with developers through Apple are Apple's and need no declaration.
  - The optional Connection tab talks only to the address the user types (`http` only for local addresses). It uses
    an ephemeral URL session with no disk cache, cookie store or credential store, and sends the User-Agent
    `CSCS-iOS/<version>`. On sign-in it sends the email and password once, to that server. Only the session token
    is kept, in the Keychain (this device only); "Delete all" and sign-out remove it.
  - That server is operated by the user or their organisation. The CSCS web build records session start, expiry
    and user agent for the account's device list. The developer operates no CSCS server and receives none of it,
    so under Apple's definition (data transmitted off the device in a way the developer or its partners can
    access) nothing is collected.
  - **Revisit this answer** before any release in which the developer or P/A Institute operates a server that
    users of this app sign in to. That would be collection of email address and user ID (App Functionality,
    linked to the user).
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
| Social media capabilities (required answer for new submissions since Sept 2026) | No — no feed, no sharing between users, no user-generated content shown to others. Share/export only hands a file to the system share sheet. |
| Advertising | No |
| Parental controls / age assurance | Not applicable |
| Shared Location (new descriptor, required for updates; all apps by 12 Jan 2027) | No |
| Dating and Relationships (new descriptor) | No |
| Expected rating | 4+ |

## Export compliance

`ITSAppUsesNonExemptEncryption = NO`: the app uses only Apple's system cryptography (CryptoKit SHA-256, HTTPS via
URLSession, Keychain), which is exempt.

## Guideline check (re-checked 2026-12-09 against developer.apple.com; check again on the submission date)

| Guideline | Status in 1.0 |
|---|---|
| 2.1 App completeness | All features work offline. Seller and support email filled in on 2026-12-10 (in-app texts and site pages). |
| 2.3 Accurate metadata | Description lists only implemented features; screenshots from the running app. |
| 2.5.2 Self-contained | Engine bundled; no downloaded code. |
| 2.5.19 / hidden features | None; nothing can be switched on remotely. Legal-stop features are absent from the binary, not hidden. |
| 4.2 Minimum functionality | Native SwiftUI app with offline computation, records, Files/Share integration; not a website wrapper. |
| 1.2 User-generated content | Not applicable: no posting or sharing between users in 1.0. |
| 5.1.1(i) Privacy policy | Text written (en/ja), in the app and as `/app/privacy/` on the official site. **Deploying the site update needs approval.** |
| 5.1.1(v) Account deletion | The app creates no accounts; sign-in is only to accounts on a self-hosted server, deleted by that server's operator (stated in the app). Reassess if the operator ever offers accounts. |
| 5.1.1(ix) Regulated / sensitive fields | No financial, health, gambling or crypto service is offered. The name contains "Credit Score": reviewers may ask; the note above explains. If Apple treats it as a financial app, it must be submitted by an organization account. Do not describe P/A Institute as a legal entity unless it is one. |
| 4.1 / 5.2.1 Name and trademarks | "CSCS" is a US registered mark of the NSCA (reg. 2290968) and the UK Construction Skills Certification Scheme's brand; see the name and trademark check in metadata.md. Recommended store name: "CSCS: Institutional Research". **[operator decision]** |
| EU Digital Services Act | If the app is offered in the EU, App Store Connect asks for trader status; a trader's address, phone and email are shown publicly. **[operator decision]** |
| 5.1.2 Data use and sharing | No data shared. |
| Xcode / SDK | Built with Xcode 26.2 and the iOS 26.2 SDK. This meets the Xcode 26 / iOS 26 SDK requirement in force since 28 Apr 2026. From April 2027 the iOS 27 SDK and a deployment target of iOS 15 or later are required, so later updates need Xcode 27 (target iOS 17 already qualifies). |
| Deployment target | iOS 17. Minimum accepted since 9 Sept 2026: iOS 13. |
| Accessibility Nutrition Label | Optional in App Store Connect. Fill it in only after device checklist item 16 (VoiceOver, Dynamic Type) has passed. |
| China mainland | App Store Connect (2026-12-10) asks new apps distributed in China mainland for an AIGC-service filing and a completed security assessment. CSCS has no AI, but neither filing exists: **exclude China mainland** from availability for 1.0. |
| Holiday review | App Store Connect says reviews may take longer from 18 to 25 December 2026. Requirements in this table re-read on developer.apple.com on 2026-12-10. |
| Privacy manifest / required-reason APIs | `PrivacyInfo.xcprivacy`: tracking false; no collected data types; UserDefaults CA92.1. Checked: no file-timestamp, disk-space, boot-time or keyboard APIs are used. |
