# Landing page: Phase 1 review

This is the historical Phase 1 checkpoint. The current page also includes phases
2 through 5. See `docs/landing-completion-review.md` and use the complete-page
checks listed there rather than the historical no-animation Phase 1 check.

## Built

Phase 1 rebuilds only `/`: scoped tokens and typography, central content and
verification configuration, and the static responsive layout of navigation,
hero, Statement, partner strip, Why it matters, five How it works steps,
organizer example, pricing, founders, FAQ, final call to action and footer.
The ten main sections plus navigation and footer make the twelve specified parts.

The existing Dream logo asset and wordmark component are unchanged. All original
routes remain in place. The pricing page's existing `FaqList` export is preserved.
There are no new dependencies, database operations or product changes.

The hero has a static initial matches preview. The five step stages reserve their
layouts with sample content; their detailed product UI belongs to Phase 2.
There are no demo timelines, scroll-linked effects or new motion yet.

## Verification

- Dream TypeScript check passed.
- Production build passed, including the client/server-secret isolation check.
- At 1440x900 and 390x844, checked all twelve parts in order, each main section
  for overflow, CTA destinations, all four literal placeholders, sample-data
  labels, example attribution, FAQ disclosure and the absence of running animation.
- Mobile navigation opens, closes with Escape and restores focus to its trigger.
- Additional overflow checks passed at 1280px, 1024px and 768px.
- All checked browser pages reported no application errors.
- Compared the original hashes of the logo, shared components, routing and global
  stylesheet. They remain unchanged. Computed typography and background styles
  on `/pricing`, `/join` and `/demo/messages` still match the pre-change baseline.
- Exercised the content configuration with production mode: provisional hero and
  pilot figures are suppressed, and unconfirmed partner permissions remain false.
- Confirmed no YouTube iframe loads.
- Inspected the hero and representative lower desktop/mobile sections visually.

Run the Phase 1 check with the managed app running:

```sh
node scripts/src/check-landing-phase-one.mjs
```

The standalone production build needs the same non-secret service settings as
the managed workflow:

```sh
PORT=21491 BASE_PATH=/ pnpm --filter @workspace/dream run build
```

The build reports existing UI sourcemap-resolution warnings and large shared
bundle warnings. It succeeds, but performance targets have not been measured.

## Section 13 checklist

| Criterion | Phase 1 result |
| --- | --- |
| Logo unchanged | Passed |
| Only specified quiet member invite CTA | Passed |
| Only one purple primary visible at a time | Pending Phase 3 nav behavior and resolution of the two-primary pricing conflict |
| No em dashes or banned wording | Rendered-copy check passed; CI integration remains Phase 5 |
| Central stats and production verification gate | Passed; all disputed figures remain unverified |
| Visible sample-data labels | Passed for the hero and all five current step stages |
| Hero demo loop and pausing | Deferred |
| Reversible Statement scroll-fill | Deferred |
| Sticky How it works stage and progress rail | Deferred |
| Detailed step visuals and timelines | Deferred |
| In-view count-ups | Deferred |
| Pricing fit selector | Deferred |
| YouTube click-only loading | No iframe loads; click-to-load player is deferred |
| FAQ one-open behavior and hash navigation | Native one-open disclosure works; hash-driven opening is deferred |
| Constellation | Deferred |
| Lighthouse, accessibility score and LCP targets | Not measured in Phase 1 |
| Responsive, keyboard and VoiceOver | Desktop/mobile layout and menu/FAQ keyboard checks passed; comprehensive audit and actual VoiceOver remain pending |

## Deliberate differences and dependencies

- The external Claude canvas required sign-in, so the implementation follows the
  complete written specification rather than claiming a visual match to that canvas.
- Preview has a verification notice and provisional figures have an Unverified
  badge. Production hides those figures. Partner names are preview-only until
  permissions are confirmed. The organizer quote is explicitly an example.
- Exact supplied copy is retained even where it exceeds the brief's short-sentence
  limit. The full hero lead is retained despite duplicating the Statement.
- The conditional second paragraph for How it works step 02 is omitted because
  résumé processing and pasted LinkedIn text are not a connected LinkedIn flow.
- Terms and LinkedIn remain plain footer labels until approved destinations exist.
  No new route or guessed destination was added.
- The founder-video ID is retained but unconfirmed. There is no dead play button.
- The old shared floating Explore demo pill is hidden only while the new homepage
  is mounted. It remains available on the other existing marketing pages.
- Nav scroll behavior, detailed step visuals, the pricing selector, carousel,
  analytics events and animations belong to the subsequent phases.

## Literal placeholders retained

1. `[Support level]`
2. `[Member limit, if any]`
3. `[Founder video thumbnail]`
4. `[Langston to supply: storage, who can see what, no selling of data, deletion on request.]`

## Review boundary

This is Phase 1 only, not completion of the entire landing-page rebuild.
Review the static layout before Phase 2's product visuals. Nothing was published.
