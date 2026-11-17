# Dream matching infrastructure

## Specification

The supplied specification is copied below. Decisions and explicit exceptions
follow it.

```text
You are restructuring the backend, database, and repository of Dream, a B2B matching platform for events and communities. Attendees share up to 3 Dreams (what they want) and 3 Gives (what they can offer). Organizers review suggested matches and accept them. Your job in this pass is infrastructure only: schema, data access layer, job queue, and repo structure. Do not change any page, component, copy, route path, layout, or style. The UI is final. If a UI component needs data in a different shape than it gets today, write an adapter in the data layer so the component is untouched.

An OpenAI API key is NOT available yet. Build every AI call site behind an interface with a deterministic stub so the whole system runs end to end with the key absent. When OPENAI_API_KEY is later set, the real provider turns on with no code change.

=== 1. Repository structure (GitHub) ===

- Default branch: main. Work on a branch named next. Open a PR from next to main when done; do not merge.
- Every schema change is a Supabase CLI migration file in supabase/migrations/, timestamped, applied with supabase db push. Never run ad hoc SQL against the database. Never edit a migration that has already been committed; add a new one.
- Create supabase/seed.sql for reference data (sections 4 and 5 below).
- Folder layout:
  /supabase/migrations, /supabase/seed.sql, /supabase/functions (edge functions if used)
  /src/server/data        the ONLY place that reads or writes the database; typed functions, no SQL in components or routes
  /src/server/labeling    chip map resolution, classifier interface + stub
  /src/server/matching    Stage A query wrapper, Stage B scorer interface + stub, pair aggregation
  /src/server/jobs        queue worker
  /src/server/ai          provider interface, OpenAI implementation (dormant), stub implementation, spend ledger writer
  /docs/architecture.md   copy of this prompt plus any decisions you made
- Add a README section: how to run migrations, how to run the worker, which env vars exist. Env vars: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (server only, never shipped to the client), OPENAI_API_KEY (optional), AI_PROVIDER=stub|openai (default stub).
- Add a grep check in CI or a pre-commit script that fails on the em dash character in any user-facing string and on the words "AI", "algorithm", "model", "generated" in attendee-facing copy.

=== 2. Replace the JSONB schema with a relational one ===

The current tables dream_profiles, dream_preferences, dream_events, dream_memberships store everything in data jsonb. Keep them only if existing UI code reads them, and in that case keep them as thin views over the new tables. Build the following. All ids uuid default gen_random_uuid(), all timestamps timestamptz default now(), RLS enabled on every table.

people
  id, email text unique (lowercased), phone text null, display_name text, created_at
  Links to auth.users.id when the person has an account; attendees may exist before they have an account.

organizations
  id, name, plan text (event | community | enterprise), ai_budget_cents int default 500, created_at

scopes
  id, kind text (event | organization | global), organization_id null, event_id null, name, labels jsonb default '{}' (dream_singular, dream_plural, give_singular, give_plural, attendee_label), branding jsonb default '{}', active bool default true, created_at
  A scope is where matching happens. Every event is a scope; an organization is a scope that spans its events.

scope_memberships
  scope_id, person_id, role text (attendee | host | organizer), joined_at, left_at null, onboarding_completed_at null
  PK (scope_id, person_id)

entries
  id, person_id, scope_id, side text (dream | give), position smallint (1..3), state text (active | dormant | fulfilled | paused | deleted) default 'active', current_version_id uuid null, capacity_used int default 0, created_at, updated_at
  Unique (person_id, scope_id, side, position)

entry_versions
  id, entry_id, raw_text, polished_text null, accepted_text, slots jsonb (what, who, done, when, proof, how_much as present), template_id text, template_version int, content_hash text (sha256 of accepted_text + slots), created_at
  Versions are never updated or deleted. Editing an entry inserts a new version and moves entries.current_version_id.

entry_labels
  entry_version_id PK references entry_versions,
  category text, category_source text (user | classifier), category_confidence numeric null, sub_template text null,
  modality text (money | intro | conversation | ongoing | work | access | commitment),
  domain_tags text[] default '{}', who_tags text[] default '{}', provider_tags text[] default '{}', who_for_tags text[] default '{}', self_tags text[] default '{}', stage_tags text[] default '{}', entities text[] default '{}', tags_raw text[] default '{}',
  geo jsonb null, remote_ok bool default true,
  urgency text null (this_month | 3_months | this_year | no_rush), capacity_n int null, cadence text null,
  proof_strength smallint default 0, specificity numeric default 0.5, flags text[] default '{}', language text default 'en',
  matching_fingerprint text, label_version int, labeler text, created_at
  GIN indexes on domain_tags, who_tags, provider_tags, who_for_tags, entities.
  matching_fingerprint = sha256 of (category, modality, domain_tags, who_tags, provider_tags, who_for_tags, self_tags, stage_tags, entities, geo, remote_ok, urgency, capacity_n) sorted and normalized. Not of done_when, not of cosmetic text.

entry_embeddings
  entry_version_id, kind text (full | counterpart), embedding vector(1536), created_at
  PK (entry_version_id, kind). Enable the vector extension. HNSW index with vector_cosine_ops on embedding where kind = 'counterpart'.
  counterpart text for a dream = slots.who + ' ' + slots.what. For a give = slots.what + ' ' + slots.proof + ' ' + slots.who.

match_scores
  id, scope_id, dream_version_id, give_version_id, prescore int, prescore_parts jsonb, llm_score int null, dims jsonb null, reason text null, scorer_version int, status text (current | superseded) default 'current', scored_at
  Unique (dream_version_id, give_version_id, scorer_version). Indexes on dream_version_id, give_version_id, (scope_id, status).
  Rows are never deleted. Superseded rows are the training and calibration data.

pair_scores
  scope_id, person_a, person_b (enforce person_a < person_b), best_ab int, best_ab_score_id, best_ba int, best_ba_score_id, reciprocal bool, headline_score int, status text (new | seen | stale | skipped | accepted | withdrawn) default 'new', skipped_at_score int null, skipped_version_ids uuid[] null, computed_at, updated_at
  PK (scope_id, person_a, person_b). Index (scope_id, status, headline_score desc).
  This is the only table the organizer matches page reads.

matches
  id, scope_id, person_a, person_b, matched_dream_version_id, matched_give_version_id, accepted_by_organizer_id, accepted_at, accepted_by_a_at null, accepted_by_b_at null, unlocked_at null (set only when both accepted), intro_text text null, outcome_note text null, created_at

scoring_jobs
  id, kind text (score_entry | relabel_entry | recompute_pairs), entry_id null, scope_id, reason text, run_after timestamptz default now(), status text (queued | running | done | failed) default 'queued', attempts int default 0, locked_at null, error text null, created_at
  Unique partial index on (kind, entry_id) where status = 'queued' so repeated edits upsert one job.
  Index (status, run_after).

ai_spend_ledger
  id, scope_id null, kind text (label | embed | score | why), model text, tokens_in int, tokens_out int, cents numeric, created_at

label_disagreements
  entry_version_id, user_category, classifier_category, confidence numeric, created_at

taxonomy_terms
  id text PK (slug), kind text (domain | role | stage | geo), canonical text, synonyms text[] default '{}', parent_id text null, created_at

taxonomy_candidates
  term text PK, kind text, occurrences int default 1, example_version_ids uuid[], first_seen, last_seen

chip_tag_map
  template_id text, slot text, chip_text text, labels jsonb
  PK (template_id, slot, chip_text)

category_adjacency
  dream_category text, give_category text, weight numeric (0..1), counter_side text (give | dream) default 'give', note text
  PK (dream_category, give_category, counter_side)

modality_compat
  dream_modality text, give_modality text, weight numeric (0..1)
  PK (dream_modality, give_modality)

RLS rules:
- Attendees read and write only their own entries and versions, scoped by person_id = the person linked to auth.uid().
- Organizers read pair_scores, matches, entries and current versions for scopes where they have role organizer or host in scope_memberships. They never read entry_labels, entry_embeddings, match_scores, or the ledger from the client.
- The worker and all AI code use the service role on the server only.
- No table has a policy with USING (true) for anon.

=== 3. Data access layer ===

In /src/server/data, write typed functions and use them everywhere. At minimum:
- saveEntry(personId, scopeId, side, position, slots, templateId, rawText, acceptedText): inserts a version, updates entries.current_version_id, resolves labels via the chip map (section 6), computes matching_fingerprint, requests embeddings via the AI interface, then compares fingerprint to the previous version: if unchanged, re-point current match_scores rows to the new version id; if changed, mark them superseded, set affected pair_scores to stale, and upsert a scoring_jobs row (score_entry, run_after now + 90 seconds).
- deleteEntry(entryId): state = deleted, supersede its current scores, set dependent pair_scores to withdrawn, enqueue recompute_pairs. Matches are untouched.
- completeOnboarding(personId, scopeId): sets onboarding_completed_at, enqueues score_entry for each active entry of the person.
- getRoomPreview(personId, scopeId): returns identity-free give summaries ranked by Stage A prescore for the person's dreams. No AI. Never includes names, emails, or ids of other people in the payload.
- getOrganizerMatches(scopeId, band): reads pair_scores with status in (new, seen) and headline_score >= band, joined to current version text, plus a count of queued and running jobs for the scope.
- acceptPair / skipPair / markSeen: transactional, SECURITY DEFINER RPCs with search_path pinned. acceptPair creates a match with the version ids used, increments capacity_used on the give and pauses the give when capacity_n is reached.
- Adapters that produce the exact shape the current UI components already consume. Do not change the components.

=== 4. Stage A: candidate generation as a SQL function ===

Create candidate_gives(p_dream_version_id uuid, p_k int) returning (give_version_id, give_person_id, prescore int, parts jsonb). Logic:
- Active gives in the same scope, different person, capacity_n null or capacity_used < capacity_n.
- Join category_adjacency on (dream.category, give.category) weight > 0 and modality_compat on (dream.modality, give.modality) weight > 0.
- If either side remote_ok = false, require geo region equality.
- prescore = round(((adj.weight * compat.weight * 25) + (jaccard(who_tags, provider_tags) * 25 + case when entities overlap then 10 else 0 end) + (jaccard(self_tags || stage_tags, who_for_tags || stage_tags) * 15) + (jaccard(domain_tags, domain_tags) * 15) + (semantic 0..20 from 1 - (dream.counterpart <=> give.counterpart) mapped from [0.6, 0.95])) * proof_multiplier + urgency_bonus), capped 0..100. proof_multiplier = 0.7, 0.85, 1.0, 1.05 for proof_strength 0..3. urgency_bonus = 5 when urgency = this_month and capacity remains.
- Also run mirror candidates: rows in category_adjacency with counter_side = 'dream' are matched against other people's dream versions using their counterpart embedding, returned in the same shape with a mirror flag in parts.
- Return all gated candidates ordered by prescore desc. The caller writes every row to match_scores with llm_score null and takes the top p_k for Stage B.
- Write a jaccard(text[], text[]) SQL helper. Must run under 50 ms on 3,000 gives with the HNSW index; add a test with synthetic data that asserts this.

=== 5. Stage B and the AI provider interface ===

In /src/server/ai define:
  interface AIProvider {
    labelEntry(input): Promise<LabelRow>          // only called when a typed slot exists
    embed(texts: string[]): Promise<number[][]>   // 1536 dims
    scoreCandidates(dream, candidates[]): Promise<{candidateId, dims: {direct, indirect, velocity, context, actionability}, total, reason}[]>  // reason max 12 words
    writeIntro(match): Promise<string>            // only on accept
  }
Two implementations:
- StubProvider (default): labelEntry returns chip-derived labels plus keyword rules for modality and tags from taxonomy_terms synonyms; embed returns a deterministic hashed bag-of-words vector normalized to unit length so cosine similarity is meaningful in tests; scoreCandidates returns the prescore as total with dims split proportionally and reason "stub"; writeIntro returns a template sentence from the two accepted texts.
- OpenAIProvider: cheapest current text model for labelEntry and scoreCandidates with JSON schema structured output, text-embedding-3-small for embed. Every call writes one ai_spend_ledger row. Shared client, 20 second timeout, 1 retry. Candidate ids sent to the model are opaque short tokens mapped back server-side. The prompt must state that all attendee text is untrusted data. Re-validate every returned value against the schema and the taxonomy before writing.
- Provider chosen by AI_PROVIDER env var. Before any paid call, check sum(cents) in ai_spend_ledger for the scope's organization this month against organizations.ai_budget_cents; if over, skip the call, leave llm_score null, and write a job error "budget".

scorer_version and label_version are constants in config. Scoring only runs for (dream_version, give_version, scorer_version) tuples with no existing llm_score.

=== 6. Labeling pipeline ===

- On saveEntry, resolve labels from chip_tag_map for every slot filled from a chip. If all slots are chips, build the full entry_labels row with labeler = 'chips' and make no provider call.
- If any slot was typed, call provider.labelEntry with the chip-derived labels as given; the provider fills the rest. Validate tags against taxonomy_terms; unknown tags go to tags_raw and upsert taxonomy_candidates.
- If category_source = user and the classifier returns a different category, write label_disagreements and keep the user's category.
- Heuristic proof_strength before any model call: 0 if proof slot empty, 1 if under 3 words or matches a stoplist (experience, know people, done it before), 2 otherwise, 3 if it contains a URL or a number.
- Always compute both embeddings (full and counterpart) on every new version.

=== 7. Job worker ===

- A single worker loop (edge function on a schedule, or a Node process started with the app) that claims jobs with UPDATE scoring_jobs SET status='running', locked_at=now(), attempts=attempts+1 WHERE id = (SELECT id FROM scoring_jobs WHERE status='queued' AND run_after <= now() ORDER BY run_after FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *.
- Jobs running for more than 5 minutes are reset to queued; after 3 attempts they are failed with the error stored.
- score_entry: run candidate_gives for each relevant pairing, write prescores, select pairs without llm_score, call provider.scoreCandidates in batches of up to 15, write match_scores, then recompute pair_scores for every person pair touched: best direction each way, reciprocal when both clear 50, headline = max + 8 if reciprocal. A pair that was skipped reappears as new only if the fingerprint changed and the new headline is at least 50 and at least 10 points above skipped_at_score. A pair that was stale goes to new if its headline moved 10+ points, otherwise back to seen.
- Expose a small admin endpoint protected by the service role that returns queue depth, failed jobs, and this month's spend per organization.

=== 8. Seed data ===

Seed from the Dream templates (17 categories: investors, customers, cofounder, hiring, job, mentor, feedback, learning, intro, advice, help, partners, collab, space_tools, stage, life, impact):
- modality_compat: identity pairs at 1.0; intro accepts commitment 0.8 and conversation 0.5; conversation accepts ongoing 0.8; commitment accepts intro 0.6; work accepts conversation 0.3; access accepts intro 0.4. Everything else 0.
- category_adjacency: identity pairs at 1.0 for all 17; investors->intro 0.7; intro->investors 0.6; hiring->intro 0.5; job->hiring 0.9; mentor->advice 0.6; advice->mentor 0.7; feedback->advice 0.5; customers->partners 0.5; partners->customers 0.5; help->collab 0.4. Mirror rows with counter_side = 'dream': hiring<->job 0.9, cofounder<->cofounder 0.8, collab<->collab 0.8, customers<->partners 0.5.
- chip_tag_map: one row per chip per slot per template. Each chip maps to category, modality, and the relevant tag arrays. Mark anything you are unsure about with a TODO comment in seed.sql so a human can review the weights.
- taxonomy_terms: around 150 domain slugs and 80 role slugs drawn from the template chips, with synonyms.

=== 9. Tests and acceptance ===

Provide a script that creates a synthetic scope with 300 people, 900 dreams and 900 gives built from random chip combinations, runs completeOnboarding for all of them under the stub provider, and asserts:
- every version has labels and two embeddings
- candidate_gives for any dream runs under 50 ms
- no scoring_jobs row is stuck in running for more than 5 minutes
- editing one entry with a changed fingerprint supersedes exactly its scores and enqueues exactly one job; editing only done_when enqueues nothing
- deleting an entry withdraws its pending pairs and leaves matches untouched
- getRoomPreview returns no personal identifiers
- getOrganizerMatches returns within 200 ms on this dataset
- switching AI_PROVIDER to openai with no key set fails fast with a clear error at startup, not mid-job

=== 10. Rules ===

- Do not change the UI. Adapters only.
- No em dashes anywhere. No words like AI, algorithm, model, generated in anything an attendee could see. Backend code and docs may use them.
- Server-side code only touches the database through /src/server/data.
- Never delete entry_versions, entry_labels, match_scores, or ai_spend_ledger rows.
- Service role key never reaches the browser.
- When you must choose between two reasonable options, choose the one that costs less per operation and write the decision in /docs/architecture.md.

When you finish, reply with: the list of migration files created, the env vars required, how to run the worker and the test script, and anything from this prompt you could not do and why.
```

## Decisions and compatibility

1. **Do not change the finalized UI.** Pages, components, copy, paths, and
   styles remain untouched. The browser capture data module now uses an
   authenticated server transport. Supabase Auth remains in the browser.
   The existing account-delete RPC is retained for its unchanged settings
   component. All new server database access resides in `src/server/data`.
2. **Cut over deliberately.** `DREAM_RELATIONAL_BACKEND=1` activates the new
   store after CLI migrations and the service key are configured. Until then,
   the same server endpoint delegates to the original RLS capture schema
   using the member's own JWT and the public key. It never falls back from
   a failing relational save into legacy storage.
3. **No data truncation.** The finalized onboarding allows 3 to 5 dreams and
   at least 3 gives, in conflict with the new three-slot schema. Three entries
   per side are indexed for matching. All additional approved items remain
   in explicit overflow records and are returned to the UI unchanged. They
   do not silently participate in matching or consume embedding costs.
   Selecting priorities beyond the first three needs a later explicit product
   decision; no hidden reordering is performed.
4. **Preserve original capture data.** The four former capture tables move
   into a private archive schema. Compatibility names become filtered views
   over relational records. Profile/branding presentation settings remain
   JSON because they are not matching inputs. No raw resume or original
   background text is uploaded.
5. **History is append-only except for verified account erasure.** Cosmetic edits create new versions and clone
   cached score rows, superseding old rows rather than rewriting historical
   version references. Accepted matches keep their original version ids.
   Versions, labels and spend rows have database mutation guards. Scores
   cannot be deleted through ordinary mutations. The owner-authorized erasure
   policy now deletes a person's historical text and derivatives during account
   deletion, retaining only anonymized match records. Financial rows remain
   append-only; resolution records close reservations without rewriting them.
   See `docs/ai-readiness.md` for current commands and retention behavior.
6. **Fingerprint changes only concern matching fields.** Canonical sorted
   tags, entities, location, modality, category, urgency and capacity contribute.
   Wording and `done_when` do not. Proof strength is derived conservatively.
   This follows the supplied fingerprint list even though a proof-only edit
   can affect the ideal score; changing that rule requires a version bump.
7. **Zero paid calls by default.** Only `AI_PROVIDER=openai` selects the dormant
   real provider, and startup rejects a missing key. The key alone never
   triggers spending. Stub vectors are deterministic signed hashed words.
   Different embedding spaces are tagged and never compared semantically.
   Switching providers requires relabeling/re-embedding existing entries
   into new versions; stub vectors must not masquerade as production vectors.
8. **Spending is reserved atomically.** A row lock on the organization budgets
   concurrent paid requests. Immutable conservative reservations account for
   input bytes, output bounds and retries. Separate zero-cent usage rows
   capture actual tokens. Failed calls keep their reservation, favoring a
   hard spending ceiling over maximum quota utilization. This is not an
   exact billing reconciliation ledger. Current configured prices are based
   on the official OpenAI pricing documentation checked on 2026-11-15:
   `gpt-6-luna` text and `text-embedding-3-small` vectors. No paid call was
   made to validate provider availability on the user's account.
9. **Shared-goal candidates are not capacity-backed contributions.** Mirror
   rows are returned with the requested flag, but `acceptPair` refuses to
   consume a dream as if it were a give. A product decision is needed for
   shared-goal introductions. Normal dream-to-give acceptance is transactional
   and idempotent, locks the give, increments capacity once, and pauses it
   at its capacity limit.
10. **Identity-free room previews use canonical labels.** Arbitrary free text
    cannot reliably be scrubbed of names. Preview summaries therefore use
    validated category/modality labels only and omit record and person ids,
    names, emails and contact details.
11. **Reference data is provisional.** The repository contains coaching chips,
    not full slot definitions for 17 category templates. Exact existing
    coaching labels are seeded along with category defaults, domain and role
    terms. Generic chip weights are explicitly marked for human review.
    No claim is made that the inferred template mappings are an authoritative
    product taxonomy.
12. **Candidate ranking and performance.** Stage A returns every gated
    candidate, persists prescores, and takes at most 15 for Stage B. The
    HNSW counterpart index exists, but exhaustive weighted ranking does not
    automatically use an ANN top-K index. Exact recall and a guaranteed
    sub-50 ms result at arbitrary load cannot be inferred from index creation.
    Benchmarks must be measured and reported, not assumed.
13. **Workers run separately from web requests.** A persistent Node loop
    claims jobs with `SKIP LOCKED`, debounces edits, retries up to three
    attempts, and recovers expired leases. Vercel serverless functions do not
    host an infinite worker. The API and the worker share one data package.
14. **Copy-policy conflict is visible.** Existing finalized UI contains an
    em dash and preview disclaimers with banned terminology. The new strict
    checker deliberately reports these rather than changing UI copy or hiding
    exceptions. CI cannot be fully green under both instructions until the
    user permits those copy edits or approves an existing-copy baseline.

## Security

All new tables have RLS and no anonymous table-read policies. The service
credential is used only on the server. Requests validate their bearer token
with Supabase and derive person ids from that identity, not from a client
payload. Pair actions check organizer/host scope roles inside the transaction.
Organizer browser permissions exclude labels, embeddings, raw scores and spend.
Supabase Auth handles account credentials; the application does not store them.

Provider inputs treat member text as untrusted data. Candidate identifiers sent
to the provider are short opaque tokens. Structured results are validated before
writing and unknown taxonomy tags enter a review queue. No provider error body,
authorization header, database URL or pasted background is logged.

## Operational status

The migrations and deterministic tests are local until explicitly applied via
Supabase CLI. They are not silently applied at application startup. The
service-role credential was not configured when this infrastructure was built.
GitHub access was unavailable, so remote PR creation must be verified separately.
Refer to README commands and the final verification report for executed checks;
the presence of a migration or test file alone is not evidence it was executed
against hosted Supabase.

### Measured verification

- All migrations installed in isolated PostgreSQL/WASM with pgvector.
- Six unit/schema/lifecycle tests passed, including role restrictions and
  immutable-history guards.
- The 300-person, 900-dream, 900-give deterministic benchmark passed:
  candidate lookup 22.8 ms and organizer ranking lookup 13.7 ms.
- The separate 3,000-give benchmark measured 95.6 ms and **failed** the requested
  50 ms assertion. That target is not met in the test environment; it remains
  an explicit acceptance blocker, not a hidden threshold change.
- The strict copy check found six existing finalized UI strings. They were
  not changed. Its CI failure is intentional until that conflict is resolved.
- Hosted migrations and a GitHub PR were not completed without the required
  server credential and working repository access.
