---
name: Public demo presentations
description: Why Dream has a fictional multi-role tour alongside protected real accounts.
---
The presentation experience should be accessible without an account and use fictional data. The current approved public views are Community team and Resident. Keep Super Admin hidden across demo packs, including navigation and direct routes, unless the owner explicitly brings it back. This restriction does not apply to real administration.

The default presentation starts in Organizer view. Role switching must be obvious at the top of the demo, rather than available only through a corner widget. Use calm Dream-branded role context rather than the old red ribbon.

**Why:** The owner now wants a coliving marketing lead to explore and forward a self-serve walkthrough without a presenter. They specifically limited the public demo to two roles and required a fictional, Dream-branded operator, not the prospect's actual company.

**How to apply:** Preserve the tour when changing authentication. Keep prospect-specific packs isolated from the original default dataset and from live transports. Demo actions must never write production data, issue real auth sessions, send mail or incur provider spend. Distinguish fictional approval, mutual consent, conversation and reported-help outcomes instead of inflating impact from clicks.

The coliving pack represents **Linden Houses in Brussels**, with residents aged 22 to 35 and an alumni network. Willow is the house, Linden Houses · Brussels is the cross-house community, and Linden Alumni connects former residents.

**Why:** The owner rejected Common Ground as too close to a real operator, Los Angeles as the wrong setting, and repeated neighbourhood-and-weekday text as unnatural. These are prospect-demo constraints, not changes to the default pack.

**How to apply:** Write residents as individuals with a job, a time in the house and distinct everyday or ambitious hopes. Do not replace names and places inside one shared prose template. Demand and supply should reveal believable gaps, not identical topic counts or the same three topic slots for everyone. A resident's five sample introductions should make cross-house and alumni value visible.

Keep each pack's existing conversation cast rather than adding people to make shared walkthrough dialogue identical.

**Why:** The owner explicitly chose Amara for coliving's Messages demonstration, while the default pack uses Jonah. A shared screen is not permission to merge the fictional datasets.

**How to apply:** Adapt conversation targeting and privacy-line expectations to the active pack. Do not create a new fictional thread just to standardise the name in guidance.

Use British spelling in the coliving pack. Treat its tour as optional guidance: manual navigation or a role switch must pause it with Resume, not force the viewer back or leave another role's guidance running. Welcome is once per browser and returns only through an explicit restart.

**Why:** The owner found a community-team closing card on resident pages and a repeating welcome on return visits.

**How to apply:** Preserve independent exploration, intentional dismissal and the viewer's current role when changing tour persistence or routing. Do not apply coliving content changes to the default pack.

For animated guide pointers, judge the complete movement separately from the final placement. A small settling movement should remain small at any travel distance.

**Why:** Percentage-based overshoot becomes conspicuous on cross-screen moves, and a late observation can miss the curve during ease-out. Responsive reflow can also move an otherwise correctly anchored target behind the fixed role bar.

**How to apply:** Observe motion from its start, verify the resting arrow and section highlight together, and check target reachability again after resizing. Guidance must leave the viewer's cursor and native controls usable.

Both demo packs use the supplied black outlined, white-filled cursor, a whole-section highlight and a compact travelling caption. Show me answers use the same caption with Done. On mobile there is no cursor, only the highlight and bottom sheet. Closing pilot offers and the five-line platform loop remain centred.

**Why:** The owner accepted the cursor and section ring, then replaced the corner widget to avoid reading far from the feature being explained.

**How to apply:** Demonstrate real fictional fields and controls. Keep an accepted suggestion visibly in place while explaining its result, and preserve independent exploration with Resume. Keep each pack's data and prose separate. Start tours in that pack's first community.

Choose the cursor's target edge and the caption's outward side together. The caption attaches to the cursor's tail, not its tip. It must never cover the target, marked phrase or content inside the ring; unavoidable overlap belongs outside the ring. Do not hide, move or collapse page content to make space.

**Why:** Earlier independent positioning covered content or detached from the cursor. The owner now requires one attached cursor-caption unit, with no tail or long connector.

**How to apply:** Keep only the role, close, progress segments, short title, marked subtext and Next or Done. Keyboard arrows still navigate and Escape exits. Check two replays in both packs at 1512x789, 1465x812, 1280x720 and 375px. Preserve real quote boxes and the viewer's usable cursor. Reserve the Show me pill below both roles' navigation.

Walkthrough copy explains what happens for people, not how the interface changes. Caption titles have at most six words and subtext at most thirty-five, with the same meaningful phrase marked on the page and in the caption.

**Why:** The owner rejected interface narration and later removed chapter labels, counts and the separate platform-context line to keep attention on the feature.

**How to apply:** Describe the human benefit. Keep the cursor tip on the target edge inside the ring. Hold the caption still during a drag and return the cursor to their joint resting position. Across page changes, never fly from a default window position. Independent exploration hides the unit and offers Resume in Show me.

Every new tour run restores only its active pack's fictional seed, including onboarding drafts, without clearing welcome or seen-history preferences. Stateful Show me answers also start from seed.

**Why:** The owner found replayed tours with no waiting suggestions and no consent button because earlier fictional accepts and consents persisted in the browser.

**How to apply:** Reset before binding targets, never substitute an outcome badge for a click control, and recover a missing click target from seed once per beat. Check repeated tours in the same browser context without clearing storage between runs.

Drive stateful walkthrough checks through the real guide controls rather than importing and mutating the browser's guide store.

**Why:** Vite hot updates can leave a direct dynamic import using a separate module instance, so a test mutation may not reach the visible guide. Real controls also exercise the visitor's path.

**How to apply:** Start through welcome or Show me, advance through beats, and retain the same browser storage for replay checks. Read-only imports of step definitions are still suitable for expectations.

The owner wants a short product walkthrough, not exhaustive feature narration: six content stops per role, followed by the platform loop and pilot offer. Combine the saved Dreams and Gives into one stop rather than reintroducing question screens. Real forward navigation matters more than simulated route changes.

**Why:** After walking the tours, the owner found them too long and too fast. They want a colleague-like demonstration of the product, including real fictional Accept and Yes actions.

**How to apply:** Keep one page-purpose sentence and one value sentence per stop. Pair the value with a visual marker over actual page words, repeated in the widget. Preserve time to read between cursor motion and copy changes. Never silently route around a missing navigation control.

Use the landing headline's Newsreader at weight 400 for demo headings, with Instrument Sans body text.

**Why:** The owner found the former high-contrast display serif hard to read in walkthrough titles and demo pages.

**How to apply:** Scope this to both demo packs, including portalled widgets and dialogs, without restyling live attendee or organizer pages.

Geometry checks must wait for the new beat's binding, not merely a `settled` phase, and must include app headers in the visible area.

**Why:** React can render a new beat label before its anchor effect replaces the previous settled state. Parent entrance transforms can move targets without resize events. A numerically valid mobile ring can still sit behind the fixed app header.

**How to apply:** Verify rendered cursor and target positions after binding, inspect screenshots as well as numeric assertions, and account for all fixed headers above the target. Reserve space for Show me as well as the caption, so the pill cannot cover highlighted actions. A sheet covering the native bottom navigation reserves their union, not both heights. Never move fixed page controls to make room.

Highlights must be whole, readable phrases or complete sentences, with list numerals excluded.

**Why:** The owner found a numbered, token-limited excerpt reading “1I moved here three weeks ago and know” instead of Maya's full sentence.

**How to apply:** Resolve the actual entry text separately from its display number. Do not shorten a quotation to an arbitrary word count. Cursor checks must verify decoded image dimensions on every route, not just successful page responses. Validate against the active target's own row and text, not flattened card text or the first order-locked row, since several rows can stay locked together.

Authored fictional outcomes are defaults, not overrides of the viewer's interaction state. Handling, Undo and story approvals remain authoritative until an explicit seed reset.

**Why:** A graph-only demo view can appear to save an action while rendering the unchanged seed again. The owner expects the same actions to work in both packs and both analytics scopes.

**How to apply:** Compose browser preferences with the fictional graph rather than mutating the seed or ignoring preferences. Check removal, Undo and retained approval decisions after reopening their controls.

Portalled demo controls must clear the fixed role ribbon, bottom navigation and Show me pill.

**Why:** A default mobile toast can exist in the document but sit behind the role ribbon, leaving its time-limited Undo action untappable.

**How to apply:** Verify actual clicks and taps, not only document presence. Scope responsive portal positioning to the affected feature instead of moving demo chrome or changing the walkthrough engine.
