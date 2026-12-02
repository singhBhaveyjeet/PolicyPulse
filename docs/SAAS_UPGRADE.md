# PolicyPulse SaaS experience upgrade

## Scope and product boundaries
This upgrade makes the existing personal-workspace product more coherent, approachable and maintainable. **No billing, paywalls, team accounts or external AI services are added.** Both analytics dashboards remain separate. Renewal calculations, import matching, spreadsheet formats, customer identity and Supabase schema/RLS contracts remain the source of truth.

## What changed
| Area | Changes | Why |
|---|---|---|
| Typography | Inter Latin variable WOFF2 through `next/font/local` (47.1 KiB), native monospace for policy IDs | Consistent reading, compact font payload and no runtime Google Fonts requests |
| Design system | Semantic light/dark surface, ink, border, accent and status roles | Clear contrast, fewer conflicting overrides and predictable theme behavior |
| Marketing / account pages | Static, product-focused landing page; quieter account forms; labelled illustrative records | Explain actual capabilities without heavy decorative animation or unsupported claims |
| Workspace navigation | Grouped labelled navigation; mobile navigation dialog; current-page and save status | Make every view discoverable without a persistent icon-only mobile rail |
| Actions | Contextual create/import/export controls and one account section | Reduce duplication without removing capabilities |
| Policy dialogs | Shared focus trapping, Escape, return focus, scroll lock and nested-dialog management | Keyboard access and fewer accidental dismissals during writes |
| Charts | Native/SVG marks, ranked distribution bars, readable values, monthly/distribution data tables | Compare values more accurately without adding a chart dependency |
| Notes | Per-policy draft/save state; flush on blur/close; unchanged editor notes preserve newer autosaves | Prevent draft loss during quick close, switching records or nested editing |
| Settings | Merge saved fields without resetting newer drafts; keep unsaved preferences across theme changes | Reliable profile/photo/preferences save and discard behavior |
| Performance | Optional-view chunks, on-demand spreadsheet code, reusable selectors, import-count index, cached formatters | Less initial JavaScript and fewer repeated scans |
| Dependencies | Compatible Next.js 15.5.29 patch, patched selector parser, official SheetJS 0.20.3 distribution | Address known advisories without changing the app framework or import/export API |
| Regression coverage | Existing tests retained; selector/date/UI/backup/draft/contrast tests and synthetic browser suites | Keep behavior stable as presentation changes |

## Canonical action locations
| Capability | Location |
|---|---|
| Add a policy manually / import files | Overview, Policy records and Customers page actions; first-use empty state |
| Multi-file / multi-sheet import | Import center → Add files, then the shared import dialog |
| Sample spreadsheet | Import center → Sample format; first-use empty state |
| Export currently filtered policies | Policy records → Export |
| Export the selected renewal queue | Renewal action center → Export |
| Export all policies as Excel | Settings → Data & backup → Download .xlsx |
| JSON full backup and restore | Settings → Data & backup |
| Delete an individual policy | Policy details drawer |
| Delete a customer and their policies | Customers directory |
| Remove records belonging to an import | Import center → Import history |
| Delete all policy/import records | Settings → Account danger zone |
| Sign out | Settings → Account |

There are no substitute export scopes: a queue export is not a full-workspace export; filtered exports contain all matching records, not only the displayed page. Existing workbook column titles, numeric date cells, workflow labels, source columns and backup payload fields remain intact.

## Feature-parity map
- **Account:** email login/signup, Google sign-in initiation, confirmation notices, recovery/reset, authenticated dashboard, sign-out.
- **Onboarding/settings:** complete/skip setup, profile/agency/mobile/city/specialities, resized profile photo, instant light/dark theme, queue default, page size, message template and placeholder preview, saved profile/preferences.
- **Records/customers:** create/edit/validation, search by name/contact/policy/insurer/type, insurer/type/urgency/follow-up filters, five sort modes, table pagination, customer grouping, deletion with confirmation.
- **Policy details:** contact links, five follow-up states, notes, policy fields, original file/sheet/row provenance, related policies, editing and policy deletion.
- **Renewals:** overdue/7/14/30/60-day cumulative windows, same queue order, priority ranking, contact actions, closure exclusion, queue export.
- **Import:** Excel/XLS/CSV, multiple files and visible sheets, header detection, suggested/manual column mapping, fallbacks, preview, source row positions, duplicate update/skip, invalid-row reports, progress/completion, per-import removal.
- **Analytics:** filtered operational KPIs/funnel/timeline, insurer/category performance, rule-based insights, data quality. **Business Analytics:** portfolio exposure, forecast, concentration, high-value opportunities/customer groups. The two risk definitions are deliberately not merged.
- **Data ownership:** per-user Supabase records, existing load/save serialization, 1,000-row fetch pages, 500-row write batches, failure/retry states, full backup/restore.

## Development and verification

```bash
npm ci
npm run verify
npm run build
npm run start
```

The current source tests use `node:test` and compile first-party TypeScript in memory. They do not need a live Supabase connection. `npm run verify` also checks CSS syntax/variable roles and semantic text/status/focus contrast.

With the production server running in another terminal:

```bash
npm run test:browser
```

The suite uses installed Google Chrome by default. If Chrome is unavailable, install a Playwright browser and select it:

```bash
npx playwright install chromium
POLICYPULSE_BROWSER_CHANNEL=chromium npm run test:browser
```

The commands above use POSIX/Git Bash syntax. In PowerShell, set variables with `$env:POLICYPULSE_BROWSER_CHANNEL="chromium"` before running the command. The default app URL is `http://localhost:3000`; to use another **local** port, set `POLICYPULSE_BASE_URL` (for example `http://localhost:3100`). Public Supabase configuration still needs to exist for the client to initialize, but the suite intercepts every auth/database request and blocks external browser requests. No test bypass is added to application code. Do not use a customer account or a remote production app for manual verification.

Browser suites:
- `scripts/browser-smoke.cjs`: primary account, record, renewal, analytics, import, export/backup, theme/mobile and sign-out flow.
- `scripts/browser-edges.cjs`: recovery/signup/OAuth initiation, onboarding, profile/photo/preferences, concurrent notes, nested focus, mapping/update/skip, restore/confirmation and failed load/save/delete retries.
- `scripts/browser-visuals.cjs`: all eight destinations at 1440/768/375px in light/dark, keyboard chart inspection, busy dialogs, overflow/console errors and on-demand chunk requests.

Screenshots and synthetic downloads are written to ignored `.test-output/browser/`. Browser regression tests are development-only; Playwright is not included in the runtime app bundle.

### Font and dependency provenance
- Bundled font: `public/fonts/InterLatinVariable.woff2`, 48,256 bytes. SIL Open Font License in `public/fonts/OFL.txt`.
- Pinned source: [Fontsource Inter 5.3.0 Latin variable WOFF2](https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.3.0/files/inter-latin-wght-normal.woff2).
- SHA-256: `3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62`.
- Font assets are already included. `scripts/install-font.cjs` is an optional maintenance download/verification helper, **not** an install or build step; it stages each download separately and refuses differing overwrites.
- SheetJS is installed from its [official distribution](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/) rather than the outdated npm-registry `xlsx` release. The exact 0.20.3 tarball and integrity are recorded in the lockfile.

### Manual smoke checklist
1. Open landing/account/recovery pages on desktop and mobile; check labels and navigation.
2. Complete or skip onboarding with a disposable test account.
3. Add/edit a record; exercise validation, filters/sorts, customer lookup and pagination.
4. Open details, write a note, switch policies immediately, and verify the draft was persisted. Check keyboard focus and Edit above the drawer.
5. Exercise all follow-up states and inspect contact URLs without messaging real customers.
6. Import synthetic CSV and Excel workbooks; review header offsets, include/exclude sheets, fallback fields, update/skip and rejection download.
7. Compare both analytics dashboards against a fixed fixture; inspect chart table values.
8. Download all/filtered/queue Excel, create a JSON backup, and restore it only into a disposable workspace after confirming replacement.
9. Simulate load/save failures, check retry/no-false-success behavior, and verify destructive confirmations.
10. Inspect both themes at desktop/tablet/390px, reduced motion, keyboard navigation, console/hydration errors and horizontal overflow.

## Deployment prerequisites
- Node.js 22+ (the installed Supabase client requires it) and a Next.js-compatible hosting runtime.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also supported). **Never use a service-role key in the browser.**
- Fresh projects need `supabase/schema.sql`; existing projects need the relevant reviewed migration, including `20261114_interested_follow_up.sql`. Applying schema changes is an explicit operator action, not part of this UI upgrade.
- Enable email auth. Set the intended site URL and allow `/dashboard` and `/auth/reset-password` redirects for local and production origins. Configure the Google OAuth provider in Supabase if required; keep its client secret server-side.
- Verify grants and row-level security with two disposable accounts before uploading any customer data.
- HTTPS, appropriate retention/consent/privacy documentation, regular backups and recovery checks are operational prerequisites. The UI does not certify regulatory compliance.

## Remaining limitations
- This is a personal-workspace product, not a multi-user organisation subscription platform.
- No payment checkout, pricing enforcement, scheduled reminder delivery, external AI, status-history snapshots or historical conversion comparisons are implemented.
- Spreadsheet processing is client-side, with the existing 50,000-row-per-sheet limit. Very large portfolios still require product-specific scaling work; lazy loading is not a server-side analytics migration.
- Writes across the existing tables are serialized but not a cross-table transaction. Multi-device conflict resolution is not introduced by this upgrade.
- Live OAuth/email delivery and production RLS require configuration and verification against the deployed Supabase project.

## Verification results
Verified locally on **2026-11-22**:

| Check | Result |
|---|---|
| Original business-contract baseline | All 34 pre-existing tests pass against the original Git source, without changing the working tree |
| Current regression suite | **56 tests passed**; original tests retained plus selector, UI, backup, draft/edit and contrast coverage |
| TypeScript | Passed (`tsc --noEmit --incremental false`) |
| Stylesheets | All 5 parse; 56 CSS variable roles defined; semantic text/status/focus contrast checks pass in both themes |
| Production build | Passed on Next.js 15.5.29; all 9 generated pages completed |
| Main browser smoke | Passed against the production build; 19 intercepted Supabase requests |
| Browser edge suite | Passed; 59 intercepted requests in the primary fixture, plus isolated OAuth/onboarding/load-retry fixtures |
| Responsive/runtime suite | Passed for **8 views × 3 viewport sizes × 2 themes** (1440/768/375px), with an additional 390px smoke; no root overflow, application exceptions, console/hydration errors or unexpected failed requests |
| Keyboard/accessibility behavior | Skip link, chart focus/value tables, dialog Tab loop, focus restoration, nested Edit and busy-dismiss protection verified |
| Optional loading | Network requests confirm spreadsheet/import, editor, analytics and settings chunks are absent from the initial overview and load when used |
| Dependency audit | `npm audit` reports **0 vulnerabilities**, including development dependencies |

Build-reported first-load JavaScript: **108 kB landing**, **202 kB dashboard**, **177 kB account/recovery routes**. The landing route itself is 2.1 kB and dashboard route 32.9 kB. These are the final build figures, not a percentage comparison: an original production bundle baseline was not captured. The font asset is 47.1 KiB; there are no runtime Google Fonts imports and no heavy chart/component library was added.

Actual browser coverage includes login/signup notices, reset invalid/valid states and Google initiation URL; onboarding complete/skip; profile/photo/theme/preferences/discard; manual record validation/create/edit; search/filter/pagination; notes on retry, in-flight close and immediate nested editing; all follow-up states; both report views; multi-file/multi-sheet mapping/fallback/include-exclude, update/skip and rejection download; full/filtered/queue Excel; JSON backup/restore cancellation/validation; import/customer/policy/all-data deletion; load/save/delete failure retries and sign-out.

**Not claimed or performed:** live Google OAuth completion, actual confirmation/recovery email delivery, deployed two-account RLS isolation, deployment, database migrations, or large-portfolio load testing. No `.env.local` changes, live customer data writes, commits or pushes were made. Configure and verify the deployment prerequisites before using real client records.
