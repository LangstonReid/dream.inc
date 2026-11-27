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

Use British spelling in the coliving pack. Treat its tour as optional guidance: manual navigation or a role switch must pause it with Resume, not force the viewer back or leave another role's guidance running. Welcome is once per browser and returns only through an explicit restart.

**Why:** The owner found a community-team closing card on resident pages and a repeating welcome on return visits.

**How to apply:** Preserve independent exploration, intentional dismissal and the viewer's current role when changing tour persistence or routing. Do not apply coliving content changes to the default pack.

For animated guide pointers, judge the complete movement separately from the final placement. A small settling movement should remain small at any travel distance.

**Why:** Percentage-based overshoot becomes conspicuous on cross-screen moves, and a late observation can miss the curve during ease-out. Responsive reflow can also move an otherwise correctly anchored target behind the fixed role bar.

**How to apply:** Observe motion from its start, verify the resting arrow and section highlight together, and check target reachability again after resizing. Guidance must leave the viewer's cursor and native controls usable.

Both demo packs use the same three-part walkthrough: the supplied black outlined, white-filled cursor, a whole-section highlight, and a docked chapter widget. Show me answers use that same presentation. On mobile there is no cursor, only the highlight and bottom sheet. Closing pilot offers and the five-line platform loop are centred.

**Why:** The owner replaced the attached purple pointer bubble with a cursor that explores the real interface while the corner widget tells the larger story. After walking both coliving tours, the owner confirmed this combination works well.

**How to apply:** Demonstrate real fictional fields and controls. Keep an accepted suggestion visibly in place while explaining its result, and preserve independent exploration with Resume. Keep each pack's data and prose separate. Start tours in that pack's first community.

The widget must not cover the highlighted section or cursor. Scroll the section into the clear area, then prefer bottom right or bottom left. Keep chapter beats concise, with a separate "Where this fits:" line. The resident Gives step shows the three offers she keeps, not the background-paste setup.

**Why:** Earlier attached-bubble placement repeatedly covered content or detached from its target. The new cursor, section and separate widget replace that design, including the former 24px bubble rule.

**How to apply:** Check both tours end to end in both packs at 1512x789, 1280x720 and 375px. Preserve real quote boxes and the viewer's own usable cursor. Reserve the Show me pill's full height and margin below both roles' navigation, including mobile community lists.

Walkthrough copy explains what happens for people, not how the interface changes. Every "Where this fits:" line is a full sentence connecting the feature to the community loop.

**Why:** The owner accepted the three-part presentation but rejected fragments and copy about a row staying in place instead of residents receiving an invitation.

**How to apply:** Describe the benefit or next human outcome of each beat. Keep the cursor tip inside the highlighted section and the arrow body below labels. Across page changes, fade at the previous position and reappear at the new target instead of flying from a default window position.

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

**How to apply:** Verify rendered cursor and target positions after binding, inspect screenshots as well as numeric assertions, and account for all fixed headers above the target.
