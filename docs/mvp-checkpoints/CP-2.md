# CP-2: Founder dinner match quality

Status: **FAILED**. Captured 2026-11-18T07:01:25.893Z.

One authorized pass dab21e6a-e5ab-4c68-a810-a2998fba53b4, scope 23340cda-344b-46b5-a6c4-f07a28b33dac. Cap50c; aggregate QA cap300c. No second pass or Phase3.

## Completion and budgets

Prepared 144/144; processed 72/72 Dream lists; vectors 288/288; manual semantic review complete for available entries.


Founder actual 46.96464900000000000000c; Founder unknown open 0c. All QA actual 116.740097000000000000000000c plus unknown open 6.397770c. Original baseline actual69.775448c plus unknown6.397770c retained. Token-backed actual by call type:

```json
[
  {
    "calls": 144,
    "cents": "0.03915400000000000000",
    "kind": "embed",
    "tokens_cached": 0,
    "tokens_in": 19577,
    "tokens_out": 0
  },
  {
    "calls": 144,
    "cents": "33.67657000000000000000",
    "kind": "label",
    "tokens_cached": 612608,
    "tokens_in": 1477378,
    "tokens_out": 52629
  },
  {
    "calls": 72,
    "cents": "13.24892500000000000000",
    "kind": "score",
    "tokens_cached": 0,
    "tokens_in": 111077,
    "tokens_out": 52360
  }
]
```

## Label audit

Available 144/144. Blocking 12; target under15/144. Blocking only wrong category, wrong transaction modality or contradicted recipient/helper/provider capability. Plausible extra roles alongside correct core are cosmetic. Domain/stage-only findings are supplemental. Category is user-selected and preserved, not an unconstrained classifier accuracy measurement.

The attached CSV/JSON contains every accepted text, exact observed fields, expected explicit transaction and role evidence, and each manual field decision. Missing entries are never counted as correct. Supplemental domain/stage findings stay separate from blocking count.

## Scored populations and person pairs

Current scorer_version1, active current versions, non-null actual llm_score only; no prescore fallback. Prescore-only, rejected invalid batches and stale tuples excluded.

Deduplicate people unordered. Each direction uses its best eligible actual llm_score. Headline=max(best_ab,best_ba)+8 only when both directions>=50. CP2 target uses Give-only person pairs; mirror scores are separate.

| Population | Directed scored | Person pairs | >=50 | >=60 | >=75 | Reciprocal |
|---|---:|---:|---:|---:|---:|---:|
| Give-only (target>=30 at50) | 1080 | 209 | 19 | 14 | 8 | 1 |
| Mirrors only | 0 | 0 | 0 | 0 | 0 | 0 |
| All scored, not target | 1080 | 209 | 19 | 14 | 8 | 1 |

Current prescore-only 0; stale excluded 0. Give directed threshold counts: {"50":26,"60":20,"75":13}.

## llm_score distributions and Pearson correlation with prescore

```json
{
  "all": {
    "n": 1080,
    "min": 4,
    "p25": 15,
    "median": 24,
    "p75": 40,
    "max": 98,
    "pearson_prescore": 0.18844401574187014
  },
  "give": {
    "n": 1080,
    "min": 4,
    "p25": 15,
    "median": 24,
    "p75": 40,
    "max": 98,
    "pearson_prescore": 0.18844401574187014
  },
  "mirror": {
    "n": 0,
    "min": null,
    "p25": null,
    "median": null,
    "p75": null,
    "max": null,
    "pearson_prescore": null
  }
}
```

## Top10 Give-only person pairs

### 1. Owen Hart / Amara Okafor: headline 106, directed 98

Dream: I am a former founder and climate software operator angel advising a commercial building energy software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At MeterLane, I have negotiated 4 paid commercial building energy software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":10,"direct":10,"indirect":9,"velocity":10}

Full saved reason: Exact domain and offer match the ask.

Prescore: 44. Reciprocal: true. Other-direction best: 96.

### 2. Owen Hart / Felix Romero: headline 98, directed 98

Dream: I am a former founder and climate software operator angel advising a commercial building energy software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At RetrofitDesk, I have negotiated 6 paid commercial building energy software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":10,"direct":10,"indirect":9,"velocity":10}

Full saved reason: Exact domain and offer match the ask.

Prescore: 52. Reciprocal: false. Other-direction best: 45.

### 3. Zara Ali / Priya Rao: headline 98, directed 98

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At SkillBridge Studio, I have negotiated 4 paid adult workforce training software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":10,"direct":10,"indirect":9,"velocity":9}

Full saved reason: Direct experience with adult workforce training pilots; immediate call offer.

Prescore: 59. Reciprocal: false. Other-direction best: 44.

### 4. Leo Bennett / Iris Chen: headline 94, directed 94

Dream: I founded LedgerCare, building billing follow-up for small dental practices. I want one paid six-week pilot with independent dental practice managers; the proposed fee is $600 per month, using a sandbox before any production data. A remote follow-up call works for me.

Give: Alongside angel investing at Harbor Dental Operations, I advise a regional group of six dental practices and have delegated authority over a $1,000 monthly software pilot budget. I can sponsor one six-week dental operations software pilot after a sandbox demonstration and buyer approval. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":9,"direct":10,"indirect":9,"velocity":9}

Full saved reason: Matches ask closely: dental group, six-week paid pilot, remote call ok.

Prescore: 61. Reciprocal: false. Other-direction best: 47.

### 5. Leo Bennett / Theo Nguyen: headline 94, directed 94

Dream: I founded LedgerCare, building billing follow-up for small dental practices. I want one paid six-week pilot with independent dental practice managers; the proposed fee is $600 per month, using a sandbox before any production data. A remote follow-up call works for me.

Give: Alongside angel investing at PracticeWorks Angels, I advise a regional group of six dental practices and have delegated authority over a $1,000 monthly software pilot budget. I can sponsor one six-week dental operations software pilot after a sandbox demonstration and buyer approval. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":9,"direct":10,"indirect":9,"velocity":9}

Full saved reason: Exactly matches ask: dental, six-week paid pilot, budget sufficient.

Prescore: 63. Reciprocal: false. Other-direction best: 44.

### 6. Zara Ali / Mateo Silva: headline 88, directed 88

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At CoachLoop, I have negotiated 6 paid adult workforce training software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":10,"context":9,"direct":9,"indirect":8,"velocity":9}

Full saved reason: Very similar offer and experience; slightly less sector match.

Prescore: 49. Reciprocal: false. Other-direction best: 48.

### 7. Leo Bennett / Maya Shah: headline 88, directed 88

Dream: I founded LedgerCare, building billing follow-up for small dental practices. I want one paid six-week pilot with independent dental practice managers; the proposed fee is $600 per month, using a sandbox before any production data. A remote follow-up call works for me.

Give: Through building ClinicCurrent, I know four independent dental practice managers who have agreed to consider relevant introductions. I can make one opt-in introduction for a dental operations software founder or operator seeking buyer discovery, not a guaranteed sale. A remote follow-up call works for me.

Dimensions: {"actionability":9,"context":9,"direct":9,"indirect":9,"velocity":8}

Full saved reason: Has opt-in introductions to independent dental practice managers.

Prescore: 21. Reciprocal: false. Other-direction best: 40.

### 8. Amara Okafor / Nina Patel: headline 83, directed 83

Dream: I founded MeterLane, building electricity anomaly alerts for small commercial buildings. I want one paid six-week pilot with commercial building facilities managers; the proposed fee is $400 per month, using a sandbox before any production data. A remote follow-up call works for me.

Give: Alongside angel investing at Building Climate Partners, I advise a network of twelve commercial building operators and have delegated authority over a $1,000 monthly software pilot budget. I can sponsor one six-week commercial building energy software pilot after a sandbox demonstration and buyer approval. A remote follow-up call works for me.

Dimensions: {"actionability":9,"context":9,"direct":9,"indirect":8,"velocity":8}

Full saved reason: Commercial building energy focus and pilot budget.

Prescore: 40. Reciprocal: false. Other-direction best: 43.

### 9. Amara Okafor / Felix Romero: headline 72, directed 72

Dream: I founded MeterLane, building electricity anomaly alerts for small commercial buildings. I want one paid six-week pilot with commercial building facilities managers; the proposed fee is $400 per month, using a sandbox before any production data. A remote follow-up call works for me.

Give: Through building RetrofitDesk, I know four commercial building facilities managers who have agreed to consider relevant introductions. I can make one opt-in introduction for a commercial building energy software founder or operator seeking buyer discovery, not a guaranteed sale. A remote follow-up call works for me.

Dimensions: {"actionability":8,"context":8,"direct":8,"indirect":8,"velocity":8}

Full saved reason: Direct introductions to commercial facilities managers.

Prescore: 18. Reciprocal: false. Other-direction best: 40.

### 10. Zara Ali / Sofia Moretti: headline 67, directed 67

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: I founded DonorTrail and have tested onboarding with 12 B2B users. I can review another founder's or operator angel's onboarding or diligence-portal prototype and send five concrete usability observations this week. A remote follow-up call works for me.

Dimensions: {"actionability":7,"context":7,"direct":7,"indirect":6,"velocity":8}

Full saved reason: Onboarding critique transferable to demo and pilot workflows.

Prescore: 18. Reciprocal: false. Other-direction best: 26.


## Bottom5 Give-only person pairs at or above50

### 1. Zara Ali / Leo Bennett: headline 52, directed 52

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At LedgerCare, I have negotiated 6 paid dental operations software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":6,"context":4,"direct":4,"indirect":5,"velocity":8}

Full saved reason: Dental software less relevant to adult workforce training.

Prescore: 34. Reciprocal: false. Other-direction best: 13.

### 2. Zara Ali / Talia Green: headline 59, directed 59

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At StockHarbor, I have negotiated 4 paid independent retail inventory software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":7,"context":5,"direct":5,"indirect":6,"velocity":8}

Full saved reason: Retail inventory differs; some transferable pilot knowledge.

Prescore: 39. Reciprocal: false. Other-direction best: 10.

### 3. Zara Ali / Andre Costa: headline 59, directed 59

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At ShelfSignal, I have negotiated 6 paid independent retail inventory software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":7,"context":5,"direct":5,"indirect":6,"velocity":8}

Full saved reason: Independent retail focus; transferable pilot negotiation skills.

Prescore: 37. Reciprocal: false. Other-direction best: 16.

### 4. Zara Ali / Elena Petrova: headline 59, directed 59

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At DockClock, I have negotiated 4 paid warehouse operations software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":7,"context":5,"direct":5,"indirect":6,"velocity":8}

Full saved reason: Warehouse ops differs but pilot negotiation is relevant.

Prescore: 33. Reciprocal: false. Other-direction best: 20.

### 5. Zara Ali / Ravi Mehta: headline 59, directed 59

Dream: I am a former founder and education software operator angel advising a adult workforce training software portfolio founder. I want one practical call with an experienced B2B founder about pricing a first paid pilot and demonstrating buyer ROI. A remote follow-up call works for me.

Give: At PickPath, I have negotiated 6 paid warehouse operations software pilots. I can offer one 30-minute call to a founder or portfolio advisor about first-pilot pricing, ROI evidence and procurement steps. A remote follow-up call works for me.

Dimensions: {"actionability":7,"context":5,"direct":5,"indirect":6,"velocity":8}

Full saved reason: Warehouse operations sector differs from training.

Prescore: 29. Reciprocal: false. Other-direction best: 15.


## Mirror directed scores

No saved mirror scores available.

## Provenance and safeguards

Snapshot SHA256 114d0459fa05c0bfae4d715ba32920966424199df14d184cd591d5cf147608bb. Labels SHA256 fc09c8943dae11bcac5e886a42568e9bfdc110296e409898b56bef1e5ac3e990. Exact ledger tokens/cents are exported; no estimates substituted for actual usage. Migration029 installed via selective Supabase CLI, with022/023 deliberately excluded. Default40 and original A3 scoped60 unchanged. Aggregate reservation guard serializes all QA reservations across organizations before their individual organization locks and includes historical actual plus all unresolved reservations. Pass closes between bounded invocations; both QA scopes stay paused; no background job races. No fixture deletion. No emails. Existing scorer weights/base judgment unchanged beyond CP1's authorized mirror instruction.

Offline backend59/59, focused scoped50/aggregate300 budget test, operator typecheck and diff checks passed before paid execution. No app/workflow start or restart. Public preview was visually checked during CP1; signed-in matching UI not verified in this backend-only checkpoint.

Future Phase6.4 owner amendment remains separate100c/Thanksgiving1000c, not applied here.

## Manual rubric decisions and precision findings

{
  "investors_dream": "All12 ask to meet investors considering checks. Intro describes the immediate ask. Initial automatic money expectation based on the investors category was an auditor false positive and was withdrawn before final audit; no label changed.",
  "feedback_dream": "All12 explicitly request a prototype review for confusing steps. Work is required by the existing review-as-work definition; conversation is a blocking transaction error.",
  "hiring_give": "All12 offer an opt-in introduction to contract specialists, not to perform the engineering/design contract themselves. Intro is correct; hiring-manager/founder as requester is supported.",
  "customers_give": "Delegated buyer budget and sponsoring a paid pilot is commitment, not investor money, even though the giver also invests."
}

Cosmetic findings 12; supplemental domain-only findings 12. Blocking entries:

- Cora Lewis, dream1: modality: conversation -> work
- Hugo Martin, dream1: modality: conversation -> work
- Imani Brooks, dream1: modality: conversation -> work
- Iris Chen, dream1: modality: conversation -> work
- Isaac Cole, dream1: modality: conversation -> work
- Lena Fischer, dream1: modality: conversation -> work
- Nina Patel, dream1: modality: conversation -> work
- Owen Hart, dream1: modality: conversation -> work
- Theo Nguyen, dream1: modality: conversation -> work
- Victor Tran, dream1: modality: conversation -> work
- Yusuf Khan, dream1: modality: conversation -> work
- Zara Ali, dream1: modality: conversation -> work

## Component-scale observations

Actual returned values, no normalization and no added quality gate:

```json
{
  "all_components_at_most10": {
    "n": 1080,
    "min": 4,
    "p25": 15,
    "median": 24,
    "p75": 40,
    "max": 98,
    "pearson_prescore": 0.18844401574187014
  },
  "any_component_above10": {
    "n": 0,
    "min": null,
    "p25": null,
    "median": null,
    "p75": null,
    "max": null,
    "pearson_prescore": null
  }
}
```

Source commit d85d910084c726d4d211fb6ee3c0a27f45ab047c; exact fixture/runner/prompt/migration hashes in JSON. The prepared fixture module's historical unseeded descriptor is not a live database-status field. Hosted seeding occurred only in this authorized Phase2.

## Additional saved-result observations, not fixes

12 identical dimension vectors received different totals. In [direct,indirect,velocity,context,actionability] order, [10,9,9,10,10] produced totals [48,98]. Witness score IDs a653577a-d70e-41b0-b968-9d7e10575036 and 113a3335-ec16-425a-814a-21dd8882ac2e; exact dimensions, texts and reasons are preserved in the JSON. No totals were rescaled. The top person-pair headline106 includes the existing reciprocal8 bonus; its maximum directed llm_score is98, not106.

3 raw provider reasons contain an em dash, retained unchanged in the raw snapshot/CSV. No copy or validation fix after this failed checkpoint.

All72 batches completed, zero formatting failures or skipped batches. Pass closed 2026-11-18T07:01:00.053Z; Founder scope paused and running0 in saved inventory. All QA actual116.740097c plus unknown6.397770c =123.137867c, leaving176.862133c of aggregate300c. No new Founder unknown reservations. Original unknown6.397770c retained. No further paid work, second pass or Phase3. Read-only resume checks were optimized after39 lists; no scoring prompts, weights, versions or candidate selection changed.
