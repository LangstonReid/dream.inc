# Matching readiness and operator commands

Keep `AI_PROVIDER=stub` until the owner explicitly approves activation.
The existence of an OpenAI key does not enable matching by itself.

## Hosted database

This project uses external Supabase, not a Replit-managed database.
Use `pnpm db:plan` and `pnpm db:push`; publishing does not apply its schema.
The readiness migrations are:

- `20261115001400_member_communications.sql`
- `20261117001500_actual_ai_spend.sql`
- `20261117001600_account_erasure.sql`

The worker claims/processes scoring before notifications. Notification dispatch
errors are logged without attendee text and do not fail the scoring loop.
`/api/healthz` reports `last_claim_at`, queued, running and failed jobs.
The timestamp changes only when a job is claimed, not on idle polling.

## Fixture commands

```sh
# Permanently remove only the allowlisted legacy synthetic fixture communities.
pnpm fixtures:remove --confirm

# Create/reconcile 24 fictional members with 144 typed entries in 17 categories.
# Requires AI_PROVIDER=stub, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
# and SUPABASE_DATABASE_URL. It never creates authenticated user accounts or
# sends mail; membership and saveEntry/completeOnboarding use the real backend.
pnpm qa:seed --confirm

# Permanently remove the isolated QA fixture.
pnpm qa:remove --confirm
```

Dream QA has a 300-cent organization budget, one event (`dream-qa-event`),
and fictional identities at `@qa.dream.inc`. Every entry goes through
`saveEntry`, including typed-slot labeling and both embeddings, and each member
finishes through `completeOnboarding`. Fixture setup alone is operator SQL.
The seed refuses the OpenAI provider and refuses identity collisions.

Removal repeats isolation checks and refuses any authenticated or unrelated
member. The legacy cleanup is resumable and uses bounded transactions to avoid
hosted query timeouts. These are destructive fixture operations, not backups.
QA removal preserves financial audit rows and anonymized accepted matches if
present, leaving that community inactive. Such a retained audit community is
not automatically overwritten by the seed command.

## Matching floor

`MATCHING_MIN_MEMBERS` defaults to `20` and must be a positive integer. The live
organizer matching response and empty-state message use that value. Leave it at
20 normally; a lower value is an explicit smoke-test configuration.

## Provider switch

```sh
# Estimate only: no paid calls; safe while the provider remains stub.
pnpm ai:switch

# Only after the OWNER sets AI_PROVIDER=openai and OPENAI_API_KEY:
# this command makes paid calls and changes the database provider state.
pnpm ai:switch --confirm
```

The switch estimates conversion costs per organization, checks available budget,
requires `--confirm`, leases conversion, and preserves embedding-space isolation.
It converts current versions and queues scoring. Restart workers/server after
changing their environment. Do not prefix this command with provider/key values
in shell history. Scoring after conversion is additional to the printed conversion
estimate and remains subject to the same organization budget.

## Exact OpenAI request and response contracts

There is no unpaid remote inference endpoint used here. Offline tests replace
the HTTP transport and validate request construction, token accounting, and
schema parsing without making a network request. They **do not** establish that
OpenAI accepts the request or that the selected snapshots are available to the
owner's account. The first live smoke test remains owner-authorized paid work.

All text requests are `POST https://api.openai.com/v1/chat/completions`:

```json
{
  "model": "<label: gpt-5-nano-2025-08-07; score/intro: gpt-5-mini-2025-08-07>",
  "reasoning_effort": "minimal",
  "messages": [
    {"role": "system", "content": "<untrusted-attendee-data and schema-only instructions>"},
    {"role": "user", "content": "<JSON-encoded input>"}
  ],
  "response_format": {
    "type": "json_schema",
    "json_schema": {
      "name": "dream_label | dream_score | dream_why",
      "strict": true,
      "schema": "<closed object schema from the matching Zod validator>"
    }
  },
  "max_completion_tokens": 8192
}
```

No `temperature` or legacy `max_tokens` is sent. Responses are read from
`choices[0].message.content`, parsed as JSON and checked against the same
validator. Labeling receives typed slots, fixed chip labels, taxonomy and any
user-selected category. Scoring receives a Dream and up to 15 candidate objects
with opaque `c0`, `c1`, etc. tokens; responses must contain every candidate token
exactly once with five dimensions, total and a short reason. Intros receive only
the matched Dream/Give pair and return `{"text":"..."}`.

Embedding requests are `POST https://api.openai.com/v1/embeddings`:

```json
{"model":"text-embedding-3-small","dimensions":1536,"input":["approved text","counterpart text"]}
```

The response `data` must contain one indexed 1,536-number vector per input.
Usage is `usage.prompt_tokens` plus `usage.completion_tokens` for text requests.
Embedding responses use `usage.prompt_tokens` and zero output tokens.
Cached input tokens are read from `usage.prompt_tokens_details.cached_tokens`.
Missing usage is an error, never silently recorded as zero.

## Accurate cost accounting

Amounts are cents, including fractional cents:

`((input - cached_input) * input_price + cached_input * cached_price + output * output_price) / 10000`

Prices are USD per million tokens:

| Model | Input | Cached input | Output |
|---|---:|---:|---:|
| GPT-5 mini snapshot | 0.25 | 0.025 | 2.00 |
| GPT-5 nano snapshot | 0.05 | 0.005 | 0.40 |
| text-embedding-3-small | 0.02 | 0.02 | 0 |

Before each attempt an organization-locked reservation checks **actual current-month
spend plus all open reservations**, including unresolved attempts from an earlier
month. A successful response atomically writes one actual-cost usage row and
an immutable settlement record closing its reservation. Settlements are
idempotent. Neither original reservation nor actual rows are deleted/rewritten.
Budget/admin metrics use the same actual-plus-open-reservations calculation.

Explicit 4xx/429 rejections release the reservation. Network timeouts, 5xx or
unknown outcomes keep it open conservatively for operator reconciliation;
never release an uncertain bill merely to make more budget available. A retry
has its own reservation. Provider billing adjustments/pricing changes require
review; response token accounting is not an independently reconciled invoice.

## Erasure

Ordinary Dream/Give removal excludes the words from matching but keeps private
history. Verified account deletion erases entry versions, labels, embeddings,
scores, saved profiles and related conversations. Match records retain only an
anonymous member tombstone and outcome metadata, without historical text,
introduction prose or version references. Organization owners must transfer
ownership first. Browser-local drafts remain under the user's control.

## Readiness execution record

The authorized run applied the following through the Supabase CLI:

```text
Applying migration 20261115001400_member_communications.sql...
Applying migration 20261117001500_actual_ai_spend.sql...
Applying migration 20261117001600_account_erasure.sql...
Seed files are up to date.
```

Cleanup baseline versus final state **before adding the new QA dataset**:

| Records | Before | After |
|---|---:|---:|
| People | 305 | 3 |
| Entries | 1,812 | 0 |
| Match scores | 86,194 | 0 |
| Pair scores | 36,153 | 0 |

All 302 removed identities used `@synthetic.invalid`, had no authentication
identity, and were isolated in the explicitly named benchmark/retired verification
communities. The three authenticated people were retained. Cleanup was batched:
score batches committed before the final history/person transaction, so the
last transaction's log alone shows zero scores in its immediate baseline.

The final QA dataset has 24 completed members, 144 entries/labels, 288 embeddings,
and 17 categories. The removal command was run successfully and the dataset
was reseeded, so both commands have been exercised against the hosted project.
The conversion-only upper-bound estimate was 141.84523 cents against the
300-cent QA budget; subsequent scoring is separate. No provider conversion was
run, and the hosted ledger remained empty.

Verification: 18 backend tests, workspace typecheck, production build, copy
policy, server database boundary and built-client secret isolation passed.
The workspace build needs temporary `PORT` and `BASE_PATH` settings outside
its managed workflow (`PORT=5000 BASE_PATH=/ pnpm build`). Existing sourcemap and
large-chunk warnings did not fail the build.

The preview health endpoint returned HTTP 200 with a fresh worker claim,
queued QA work, one running job, and zero failures. A claim proves the worker
can take jobs, not that the full queue is drained. No real OpenAI response or
published-code release was claimed or performed.

## Later authorized live QA classification pass

The earlier execution record above describes preparation, not the current
provider state. The owner subsequently authorized live OpenAI conversion and a
Dream QA-only classifier correction / reseed / relabel / rescore pass.

The classifier now has its own prompt, explicit seven-modality definitions,
side-aware person-tag semantics, null-only Dream proof strength, and schema-level
minimum array sizes when explicit applicable role signals exist. Truly absent
signals require an explanation; invalid classifications are failures, with one
bounded same-contract retry rather than synthesized tags. The scorer system
prompt, model, dimensions and completion settings are unchanged.

The final data audit caught incorrect modalities and a domain ID incorrectly
returned in an audience field. The corrected classifier contract constrains
person/domain/stage fields to the proper approved IDs or explicit unknown terms,
forces the other side's person arrays empty, and fixes the modality for
unambiguous transaction phrases (not category defaults). Chip facts cannot
restore irrelevant person fields. Large shared enums use named top-level
definitions because the provider rejects references into nested properties.

The vocabulary expansion added 61 new role IDs and 58 new domain IDs relative to
the original vocabulary. Unsupported terms remain in `tags_raw` and are recorded
as taxonomy candidates. Stage A receives a separate raw-overlap component worth
half of the existing domain-overlap credit (7.5 points maximum); the other
coefficients are unchanged. Null proof strength is neutral on mirror Dreams.

`pnpm qa:revise --confirm` is the scoped, resumable paid operator command. It
requires the exact marked QA scope, 24 unauthenticated QA identities, no outside
memberships, and no accepted matches. It pauses that scope only, preserves its
ledger/history, replaces duplicated fixture text with 144 substantively unique
entries, and embeds only changed accepted text. Each subsequent `relabel_entry`
job creates an immutable version and copies both embeddings without a model
embedding request. Once all labels are verified, one scoring job per Dream
rebuilds the directed candidate lists without redundant Give-wide rescans.

The local checkpoint is under ignored `generated-artifacts/`; a completed
checkpoint deliberately blocks accidental repetition. The report commands are:

```bash
pnpm exec tsx scripts/qa-status.ts > generated-artifacts/qa-classifier-final.json
pnpm exec tsx scripts/render-qa-report.ts
```

An explicitly confirmed `--refine` run is permitted only after a higher
classifier version is installed. It preserves the original pass/spend baseline,
records the prior stage, and skips embeddings for unchanged accepted text.

Reports separate current vectors/labels from retained history, Stage A-only
directions from model-scored directions, all-time QA jobs from this pass, and
confirmed actual cents from unresolved reservations. A failed or interrupted
provider response is never assumed free. Labeling allows a longer transport
timeout; scoring transport settings are unchanged. Conversion estimates now
allow four label transport/validation attempts and two embedding attempts.

### QA accuracy status

The completed classifier pass is **not accuracy-approved**. Structural checks
passed, but manual sampling still found buying/partnering modality errors,
unrelated recipient roles and unsupported domains. A bounded same-model,
higher-reasoning experiment was not promoted: it still inferred ownership from
management. Further paid reruns stopped. The active source remains classifier
version 3; the unpromoted contract and response sample are retained among the
generated audit files. Do not treat a drained queue as readiness to enable
matching for real communities. Scorer prompts and weights remain unchanged.
