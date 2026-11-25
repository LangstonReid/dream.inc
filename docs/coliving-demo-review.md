# Linden Houses coliving demo review

## Preview

Open `/demo/coliving`. Deep links under that prefix keep the coliving pack.
The original `/demo` data and its existing saved state remain separate.
This revision is for preview only. Nothing was published.

## What changed

- The fictional operator is Linden Houses, in Brussels. Communities are Willow House, Linden Houses · Brussels and Linden Alumni.
- All 73 profiles have individually written bios, three Dreams and three Gives. Every Dream and Give is unique. Residents are 22 to 35, with roles and time in their house stated in their bios.
- Conversations and reasons describe specific exchanges. Brussels references include Saint-Gilles, Flagey, the commune, Bois de la Cambre, the EU quarter, Marolles, Ghent and the Ardennes.
- Maya has five introductions: three in Willow, Ruby at Cedar and Sana, a Willow alum in Paris. Each card identifies the other person's house or alumni city.
- Wanted and offered totals come from each individual entry's topic, not a single topic assigned to its author. Career introductions are scarce; language offers exceed requests. Topic slots vary between profiles.
- Two house ambassadors, Owen and Amara, appear among the four leading contributors in the house and city views. Their labels are visible.
- Each community has two approved anonymous stories and two or three attention cases grounded in the local introduction records.
- Inline help is placed beside stats, scores, reasons, review decisions, strictness, join links, analytics questions, impact export, resident introductions, consent, Dreams and Gives.
- Community wording, neutral or hidden fictional contact details and readable Instrument Sans stat figures are scoped to this pack.

## Starting counts

These are baseline counts before local practice actions.

| Community | Completed residents/members | Team-approved pairs | Both said yes | Residents talking | Residents reporting help |
| --- | ---: | ---: | ---: | ---: | ---: |
| Willow House | 18 | 9 | 6 | 9 | 5 |
| Linden Houses · Brussels | 50 | 24 | 22 | 31 | 14 |
| Linden Alumni | 24 | 10 | 9 | 14 | 7 |

There are 73 distinct people overall. House members also belong to the city community. Maya has access to the alumni network, so the per-community member counts intentionally overlap.

The house has eight requests for career introductions and one offer. Language exchange has two requests and ten offers. The city has 21 requests for career introductions and two offers, versus six language requests and 26 offers.

People cards count organizer approval separately from mutual consent. The Matches badge and Active filter use the same visible pair set. Analytics funnels count people, not pairs. Conversations and reported help are separate outcomes.

## Walkthrough

The welcome uses the approved paragraph and says “About 3 minutes each.” It is shown once per browser, with an explicit return through Guide > Restart.

Resident path, seven stages:

1. The real fictional invitation.
2. The real guided Dream questions, with editable, selected answers.
3. The real background and Gives screens.
4. The reason for Owen's portfolio introduction and the local consent controls.
5. A conversation.
6. Maya's editable profile.
7. A closing card with the free pilot, roughly one-week setup, contact and Copy demo link.

Community team path, eight stages:

1. Create a browser-local community and its join link.
2. People.
3. Review introductions.
4. What residents want.
5. What residents offer.
6. Impact report download and the browser-local share preview.
7. Settings.
8. A closing card with the other path, pilot details, contact and Copy demo link.

The Guide also has Copy demo link, restart, screen navigation and a seen-screen checklist.
Tour cards have a scrolling body and pinned Back/Next controls. On phones guidance starts minimised so the underlying page remains usable; Read guide opens the explanation. Manual navigation or switching role closes the card to Guide, including at the final stage. Reloading does not resume it. Finish and X stay closed until an explicit restart.

Practice drafts do not replace Maya's profile and never reach real account creation.
Forward the demo pack link, not a browser-local impact snapshot. The snapshot's limited sharing is stated in its controls.

## Isolation

- Fictional person addresses remain non-deliverable in the fixture. Visible contact details are hidden or use reserved example.com addresses.
- The coliving fixture revision uses a new local state namespace so previous Los Angeles practice does not override it. Earlier saved browser records are not deleted.
- Drafts, local preferences, messages, consents and tours stay in the selected pack.
- Restricted browser storage falls back to memory so exploration still works.
- No live database changes, provider calls, real sessions, emails or production writes.
- Super Admin stays hidden and direct demo admin routes redirect to Community team.
- Demo pages remain `noindex, nofollow`.

## Verification

The final run of `node scripts/src/check-coliving-demo.mjs` passed **172 checks**:

- Desktop at 1440×789 and mobile at 375×812.
- Seven resident stages and eight team stages, with visible, bounded navigation controls.
- Actual guided-question navigation, real Gives entry screen and preserved saved persona.
- Five resident matches, cross-house and alumni labels, local consent and messaging.
- Inline help, Escape/focus restoration, copy or selectable-link fallback.
- Tour exit, role switching, closing-card exit, once-per-browser welcome and explicit restart.
- A prefilled main goal on Gives, singular offer wording, percentage comparisons, visible story paragraphs and reconciled Suggested/Matches counts.
- Scope member counts, deduplicated overall membership, unique three-Dream/three-Give records.
- Wanted/offered gaps, separate outcomes, ambassadors, attention cases and approved stories.
- Default pack isolation, restricted storage, hidden admin and noindex.
- Zero console errors and zero attempted live-service or mutation requests.

The fixture audit is captured after the script says yes to Owen, so Willow's mutual-consent count is seven there rather than the starting six. Sending one message in that new thread does not create another two-way conversation or reported-help outcome.

Commands passed:

```sh
pnpm --filter @workspace/dream run typecheck
PORT=21491 BASE_PATH=/ pnpm --filter @workspace/dream run build
node scripts/src/check-coliving-demo.mjs
```

The build's client-secret isolation check also passed. Existing non-blocking source-map and large-chunk warnings remain.
Screenshots, the fixture audit and check results are under `generated-artifacts/coliving-demo/`, excluded from Git and deployment.
