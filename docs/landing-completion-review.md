# Landing page completion and verification

## Scope

Completed the remaining homepage implementation in the owner's five-phase order.
The original five phases were landing-specific. The owner subsequently approved
shared app-loading optimisation to address the measured performance gap.
No publishing action was taken.

The logo asset and its exact rendered component markup are unchanged, as are the
global stylesheet, auth bootstrap logic, route definitions and page behavior.
The loading boundaries and pure reuse of fictional seed-text analysis changed
under that approval. No backend, database, matching algorithm, tour, page layout
or page copy changes were made.

## Phase results

### Phase 2: product visuals

Built the hero and five responsive HTML/CSS product illustrations: invitation and
copy confirmation, guided member entry, reasoned match reveal, approval queue and
chat, and the community report. Full quoted Dreams and Gives remain in the DOM.
All six visuals have unobscured Sample data labels.

Committed separately as `7135631`.

### Phase 3: core interactions

Built responsive navigation visibility and section indicators; reversible,
word-level sticky Statement fill; desktop sticky How it works stage and clickable
progress rail; mobile inline visuals and progress bar; one-time pilot count-ups;
deep-linked native FAQ disclosure; and click-only founder-video embedding.

Committed separately as `581dce2`.

### Phase 4: micro-interactions

Built the hover-, visibility- and tab-aware hero loop; replayable step timelines;
five-slide example quote carousel; keyboard-native pricing fit selection; and
the visibility-aware, 30fps-capped constellation. Touch and reduced motion use
static constellation dots without connecting lines.

Committed separately as `08eb7c6`.

### Phase 5: hardening and checks

- Lazy-loaded step visuals and constellation code.
- Added reduced-motion equivalents and response to live motion-preference changes.
- Reserved space so sample labels never sit behind product cards.
- Corrected avatar initials and initial Statement text to readable contrast.
- Made progress-rail button hit areas 44px while keeping the visible dots small.
- Added progressive native FAQ height animation; older browsers retain disclosure
  functionality if `interpolate-size` is unsupported.
- Added landing-only metadata, canonical and social text, restored on navigation.
  The production canonical was verified as `https://live.dream.inc`.
- Added all eight specified browser events, tests and a landing-copy CI workflow.

### Subsequently approved: shared startup loading

- Separated the initial public homepage from the product app. Entering another
  route hands off once, without a document reload or history replacement.
  After handoff, the original app retains ownership of navigation and state.
- Deferred non-active page modules. Product providers, auth callbacks and the
  persistent Messages layout remain eager within the product app.
- Preserved eager auth-return capture and query-cache clearing in the main
  entrypoint. A source-contract test confirms that code is byte-equivalent
  apart from the new entry component import.
- Moved the exact existing Wordmark into a dependency-light module, re-exported
  through its original path. The logo image and JSX are unchanged.
- Reused repeated token/topic analysis of fictional seed text only. Private or
  edited non-seed text is not cached. Scores, reasons, IDs and generation order
  are unchanged.
- Added CI guards comparing all **19,729** ordered person pairs across both
  packs with the original scoring function, plus edited-text checks. All passed.
- Verified public-to-product navigation, browser Back, sign-in rendering and the
  existing callback-error recovery form at 1440px and 390px.
- Verified both demo inboxes at both widths: thread switching preserved the list
  DOM node and per-thread drafts. Mobile remained list-first.
- No account was signed in and no messages or emails were sent. Signed-in
  account behavior is protected by unchanged auth/page code, not claimed as a
  newly completed authenticated end-to-end test.

## Actual verification results

| Acceptance item | Result |
| --- | --- |
| Logo unchanged | Passed, original asset hash matched |
| No direct member CTA besides the quiet invite link | Passed |
| One real purple primary CTA per viewport | Passed at checked hero, selected pricing and final positions |
| No em dashes or banned wording | Passed AST-based check across 24 landing source files |
| Centralized numeric copy and evidence gates | Original production build suppressed unapproved claims; after explicit owner confirmation, approval flags and production-gate tests were updated to permit the displayed figures and pilot names |
| Sample labels | Passed all five step visuals at both widths; hero label also present |
| Hero pause behavior | Passed hover, out-of-view and hidden-tab checks |
| Statement fill and reverse | Passed at 1440px and 390px; static equivalents passed |
| Sticky and stacked How it works | All five steps activated and showed their visual at both widths; desktop rail navigation passed |
| Step timelines and re-entry | Implemented with cleaned-up timers and remounted/restarted active visual; reduced-motion final states checked |
| Count-ups | Implemented once per page load; final values static under reduced motion |
| Pricing fit selector | Both options passed; native keyboard Space and ArrowRight passed |
| Click-only YouTube | No iframe initially; click created the expected privacy-enhanced URL and title |
| FAQ | One-open behavior, initial deep link and subsequent hash change passed |
| Carousel | Manual buttons and arrow keys passed; pause conditions and manual-only announcements implemented |
| Constellation | Live desktop behavior, reduced-motion switch and static mobile/reduced states passed |
| Keyboard | Menu Escape and focus return, carousel arrows, native pricing controls and FAQ disclosure checked |
| Muted text contrast | Checked sampled visible final-state text on paper/night at both widths; no remaining findings in the local contrast check |
| No layout overflow | Passed 1440px and 390px section checks; additional 1280px, 1024px and 768px checks passed |
| Route and styling compatibility | Exact route tree and protected source contracts passed; computed styles on `/pricing`, `/join` and `/demo/messages` still matched the original baseline; `/privacy` navigation restored metadata |
| Browser application errors | None in the complete-page interaction checks |
| TypeScript and production build | Passed, including client/server-secret isolation |
| Lighthouse Performance 90 / Accessibility 100 | Not certified: Lighthouse is not installed and no additional audit dependency was added |
| Cold mobile LCP under 2s | **Not met** in the local throttled production-build measurement |
| Actual VoiceOver | Not performed; requires macOS/iOS |

The primary interaction run covered 1440x900 and 390x844 with normal and reduced
motion. The contrast inspection is a focused DOM check, not a full accessibility
audit or an Accessibility 100 score.

## Performance result and limitation

Isolated cold-cache measurements of the compressed production build used a
390x844 viewport, 150ms network latency, 1.6Mbps download throughput and 4x CPU
slowdown. The initial measurement was **21.68 seconds**. After the approved
startup changes, the measurement was **14.736 seconds**, about **32% lower**.
Observed CLS remained **0**. The requested **2-second LCP target is still not
met**. These are local lab runs, not published-site traffic or Lighthouse scores.

Initial compressed JavaScript transfer fell from **480,506 to 260,205 bytes**,
about **46% less**. The latest run still recorded approximately **5.82s script**,
**3.32s layout** and **3.06s style recalculation** over the measurement window.
This identifies substantial remaining main-thread rendering cost; smaller
downloads alone have not achieved the performance goal. Do not represent the
page as having passed the performance acceptance threshold.

The optional `--profile` diagnostic collects a CPU profile at **1x CPU** to
avoid profiler/throttling interference. Its timing is not comparable with the
4x acceptance measurement. Run the command without that flag for acceptance.

The build also retains existing shared UI sourcemap and large-chunk warnings.

## Deliberate resolutions

- Exact final prose wins over the contradictory under-25-word sentence rule.
- Both pricing buttons begin as outlines; only the selected plan is purple.
  Navigation yields to an in-view hero, selected-plan or final CTA. Decorative
  controls inside sample product illustrations are not real page CTAs.
- Muting uses readable colors rather than lowering whole-card text opacity.
  The Statement starts in a darker warm grey than the draft to retain contrast.
- Step 02 retains the conditional paragraph omission and shows a sample résumé,
  not a nonexistent connected LinkedIn-account feature.
- The carousel holds the supplied original example plus four candidate examples.
  All are clearly labelled Example, not represented as real testimonials.
- The existing founder video ID is reused. Actual playback was not exercised by
  the automated check; it verified click-only iframe creation and its URL.
- The external design canvas required sign-in; the written specification guided
  implementation.

## Analytics contract

`landingEvent` emits `dream:landing-event` in the browser with
`detail: { name, properties }`. All eight specified event names were captured in
the browser interaction run. Property filtering and server-render safety tests
passed. No free-form member content or personal account data is emitted.

This is provider-neutral instrumentation. There is no analytics collector
connected and no analytics data is being persisted or sent by this helper.
Connecting collection later requires an approved, consent-aware adapter.

## Owner-controlled launch items

The owner has confirmed the displayed landing claims and figures and approved
removing verification warnings. Hero/pilot figures and pilot names are now
approved for display; no numeric values were changed. Preview and Unverified
labels were removed. Fictional product data and mock quotes remain labelled.
Terms and LinkedIn remain
non-links until destinations are supplied. No OG artwork was invented.
Social text and canonical are client-side; the shared HTML shell was intentionally
not changed, so crawlers that do not execute JavaScript retain its existing tags.

The founder thumbnail and video confirmation/upload-title change, real testimonial
permissions, pricing details and privacy answer remain owner inputs.

The four literal placeholders remain:

1. `[Support level]`
2. `[Member limit, if any]`
3. `[Founder video thumbnail]`
4. `[Langston to supply: storage, who can see what, no selling of data, deletion on request.]`

## Repeatable checks

With the managed Dream workflow running:

```sh
node scripts/src/check-landing-copy.mjs
node scripts/src/check-landing-events.mjs
node scripts/src/check-landing-complete.mjs
node scripts/src/check-landing-motion-a11y.mjs
pnpm exec tsx --tsconfig artifacts/dream/tsconfig.json scripts/src/check-startup-equivalence.mjs
pnpm exec tsx --tsconfig artifacts/dream/tsconfig.json scripts/src/check-startup-equivalence.mjs --coliving
node scripts/src/check-startup-navigation.mjs
pnpm --filter @workspace/dream run typecheck
PORT=21491 BASE_PATH=/ pnpm --filter @workspace/dream run build
node scripts/src/measure-landing-production.mjs
```

Local screenshots and JSON reports are in the ignored
`generated-artifacts/landing-complete/` directory. The lab-measurement script
records the LCP target result without claiming a passing score.

Startup navigation and baseline timing reports are in the ignored
`generated-artifacts/startup-optimisation/` directory. The original Phase 1
baseline remains intact; approved loading exceptions and behavioral fingerprints
are recorded separately in `scripts/fixtures/startup-loading-baseline.json`.

The GitHub copy/event/startup workflow has not been run on GitHub here.
The Phase 1 review document and no-animation check are historical checkpoints,
not the current complete-page validation.
