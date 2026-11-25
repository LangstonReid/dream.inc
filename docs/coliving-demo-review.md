# Self-serve coliving demo review

## Open in preview

Use `/demo/coliving`. This is part of the Dream website, not a separate service.
Deep links such as `/demo/coliving/org/events/e2?tab=analytics` select the same pack in a fresh browser.
Nothing has been published.

The original `/demo` fixture records and existing browser-state key remain intact.
Super Admin is hidden in both packs. The real administration routes are unchanged.

## What to try

1. Open the pack in a fresh tab. Choose **See it as a resident**, **See it as the community team**, or **Explore on my own**.
2. Each role has seven tour stages including a closing pilot card. Back, Next, Skip, Escape and Restart are available.
3. In the resident tour, edit three Dreams and three Gives, inspect the reason for an introduction, and say yes to Owen. His fictional consent already exists, so the conversation unlocks without a reload.
4. Write a message. It stays in this browser. Changing the notification switch changes only the fictional account preference and sends nothing.
5. In the team tour, save the prefilled fictional community and copy its pack-scoped join link. Then explore the seeded house, match review, event analytics, organization impact and settings.
6. Switch roles or communities using the bar. Event-specific views keep the same community. Profile/People and Matches/Matches are paired. Role-specific views use the closest equivalent, with Messages returning to team Matches.
7. Use **Guide** to see visited screens, navigate, restart either path or reset the current pack. Reset also clears only this pack's onboarding practice.

## Fictional roster and baseline counts

Common Ground is a fictional operator. Every scope uses Residents community.
Maya Chen is the resident persona. Lena Hart is the community manager.
House ambassadors are identified in their bios and have concrete offers.

| Scope | Completed members | Team-approved introductions | Both people said yes | Two-way conversations | People reporting progress |
| --- | ---: | ---: | ---: | ---: | ---: |
| Willow House | 18 | 6 | 4 | 4 | 1 |
| Common Ground · Los Angeles | 50 | 29 | 22 | 22 | 9 |
| Common Ground · Alumni | 24 | 9 | 7 | 7 | 2 |
| Organization, people deduplicated | 73 | 44 | 33 | 33 | 11 |

Scope membership totals intentionally overlap. The house's 18 people belong to the city community, and Maya also belongs to the alumni network. Organization totals count each person once.

There are 219 Gives, all unique, and three Dreams per person. Email addresses use the reserved `.invalid` domain. Approval, mutual consent, messages and reported progress are separate records. Opening a screen, sending a message or accepting an introduction does not create a reported-help outcome.

The coliving Matches badge and Active filter count the same current suggestions and approved pairs. Pending suggestions below the selected band are excluded; already-approved pairs stay visible. People cards show organizer approval separately from mutual consent. Analytics funnels count **people**, while the introduction totals and summary explicitly count **pairs** and **conversations**.

Counts change when fictional actions are taken. The test audit saved under `generated-artifacts/coliving-demo/fixture-audit.json` is captured after a local introduction acceptance, so that house's consent total is one above the baseline table.

## Isolation and persistence

- Pack selection comes from the URL, not another person's saved preferences.
- Coliving account state, onboarding drafts, funnel practice, tour progress and reset are isolated from the default pack.
- Fictional account and interaction records stay in browser storage; tour position and seen screens use session storage.
- When storage is unavailable, navigation and practice still work in memory. Reload cannot preserve unsaved browser memory in that case.
- Live data clients are disabled on demo paths. Tests fence API, authentication, email-provider and mutation requests and assert that none were attempted.
- No schema changes, production writes, real auth sessions, real messages, emails or paid calls were made.
- Demo pages set `noindex, nofollow`.
- Impact report previews are browser-local, as their UI explains. The public pack link, rather than a locally saved impact snapshot, is the link to forward to another person.

## Verification

Run `node scripts/src/check-coliving-demo.mjs` against the managed preview.
It covers both seven-step paths at desktop and 375px, local consent, editable drafts, messages, notification preferences, scope-preserving role switches, reload, pack reset isolation, admin redirects, noindex, restricted storage, console errors and transport isolation.
It also checks roster membership, deduplicated organization totals, three Dreams per person, unique Gives and reconciliation of approved and consented introductions.
The final run passed 95 checks with zero console errors and zero attempted live-service or mutation requests.

Screenshots and the test log are under `generated-artifacts/coliving-demo/`, excluded from Git and deployment.

Commands:

```sh
pnpm --filter @workspace/dream run typecheck
PORT=21491 BASE_PATH=/ pnpm --filter @workspace/dream run build
NODE_ENV=production pnpm --filter @workspace/api-server run build
```

Both production builds and the browser-secret isolation check passed. The frontend build emits non-blocking sourcemap and large-chunk warnings. The server bundle also emits a size warning.
Automated Chromium checks are not a substitute for a real VoiceOver or TalkBack session.

## Main implementation areas

- Pack routing, local storage and live-mode guards: `src/lib/runtime-mode.ts`, `src/lib/store.tsx`, `src/lib/attendee/draft.ts`, `src/lib/attendee/funnel.ts`.
- Fictional records and canonical metrics: `src/data/coliving.ts`, fixture selection wrappers, `src/lib/coliving-metrics.ts`, `src/lib/selectors.ts`, `src/lib/demo-seed.ts`.
- Role context, tour, help and local resident interactions: `src/components/demo/`, `src/components/role-switcher.tsx`, both portal shells, `src/App.tsx`, `src/index.css`.
- Organizer counts, creation and pack-scoped report previews: `src/pages/EventDetail.tsx`, `src/pages/EventNew.tsx`, `src/components/analytics/CommunityAnalytics.tsx`.

Paths above are relative to `artifacts/dream/`.
External provider spend for this work: $0. Replit Agent usage is separate.
