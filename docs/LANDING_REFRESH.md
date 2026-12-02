# Landing design refresh

## Scope
The homepage now uses a warmer editorial design, larger display typography, a layered illustrative workspace, three platform chapters, more detailed capability descriptions, getting-started steps, transparent data-handling information, native accessible FAQs, and the existing signup/login destinations.

The insurance application's authentication, onboarding, import matching, spreadsheet processing, renewal calculations, contact actions, records, analytics, storage, exports, backup format, and dashboard themes are not changed by this refresh.

## Layout restyle and added sections
The colour system is unchanged; only the layout composition and motion were revised.

- The capabilities section now uses a two-column ledger: a sticky section heading with a ruled top edge beside a two-column card grid. The workflow section is a dark ledger with a sticky intro beside numbered, ruled steps. The FAQ intro is sticky. Sticky composition is applied only above the mobile breakpoint and never hides content.
- A new workday rail (`dayline`) sits between the platform chapters and the capabilities section. At wide, tall, fine-pointer viewports it pins and translates horizontally with scroll, with chapter buttons and a progress line. Everywhere else it stays an ordinary swipeable horizontal rail with native scroll snapping; nothing intercepts wheel or touch gestures.
- Decorative hero orbs, the hero orbit, the security shield and the final CTA rings use scroll-linked parallax offsets. They are background-only, have no pointer events, and are removed under reduced motion. No links, buttons or reading order moved.

## Progressive motion
`components/LandingMotion.tsx` is the homepage's only new client-side motion boundary. Content stays server-rendered in `app/page.tsx`.

- Smooth scrolling uses native browser behavior, scoped with `data-landing-motion` on the document while the homepage is mounted.
- One-time section reveals use IntersectionObserver. Visible content is never hidden during hydration; keyboard focus reveals its section immediately.
- A tall, fine-pointer desktop viewport can use a scroll-linked horizontal platform story. A measured fit check decides whether the whole sticky stage is readable. Narrow/short/touch/reduced-motion/no-JavaScript environments use an ordinary vertical stack.
- Chapter buttons provide another way to navigate the horizontal story. A skip link moves beyond it. No wheel or touch event is intercepted.
- A soft pointer ring, spotlight, and small hero tilt supplement—not replace—the native cursor. Effects do not receive pointer events or move actionable controls under the pointer. Idle frames settle and stop.
- Reduced-motion changes are handled live. Document attributes, listeners, observers, frames, and transforms are cleaned up on navigation.

## Fonts
The existing locally served Inter remains the application/body/UI font. The landing display stack currently has a built-in serif fallback; the installer activates Instrument Serif normal/italic with `font-display: swap` only after the validated font files exist. This avoids missing-font requests if the installation step has not run.

Run `node scripts/install-display-font.cjs` to install the versioned Fontsource Latin normal/italic WOFF2 files and the SIL Open Font License. Each download is staged in its own new empty temporary directory, validated as a font/license, and copied without replacing differing existing assets. The script records sources, sizes, and SHA-256 hashes in `public/fonts/InstrumentSerif-provenance.json`, then updates only the labelled font-face block in the landing stylesheet. No downloaded content is executed and there are no runtime Google Fonts requests.

## Verification commands
```bash
node scripts/install-display-font.cjs
npm run verify
npm run build
npm run start
```

With the local production server running:
```bash
npm run test:landing
npm run test:browser
```

`test:landing` reuses the existing synthetic network isolation in `scripts/browser-smoke.cjs`; it does not contact real customers, send email, or write live account data. It checks horizontal chapter navigation, pointer gates, responsive overflow, anchors and mobile menu, native FAQ interaction, live reduced motion, short/touch/no-JavaScript fallback, and cleanup after navigation to login. Screenshots are saved to ignored `.test-output/browser/landing/` for visual inspection.

The existing application browser suites remain unchanged. Tests require local public Supabase initialization configuration, but every database/auth request is intercepted. Do not point these checks at a remote production app.

## Current verification status
During implementation on 2026-11-24, the tool command runner intermittently failed before Node/npm commands executed. Patch whitespace was checked successfully. Font installation, TypeScript/regression checks, production build, and real-browser/visual checks are **pending** until those commands execute successfully; this document does not claim they passed. Update this section with actual results after verification.
