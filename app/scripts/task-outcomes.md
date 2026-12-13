# Household task outcomes

Run this offline companion to the cohort report from `app/` with dependencies installed.

```sh
node --import tsx scripts/task-outcomes.mts < /private/path/pilot.json
```

Use a private, deidentified roster of **every access start**, even when a family never returned or never paid. Fold co-parents and devices into one household before assigning a unique study alias such as H001. Reconcile the start count with the cohort report. Missing households cannot be inferred. Keep input and output out of source control and public dashboards. Do not include names, account IDs, dates of birth, school messages, payment details, free text or child records.

## Synthetic example

```json
{
  "asOf": "2027-01-15",
  "days": 14,
  "starts": [
    {
      "id": "H001", "start": "2027-01-01",
      "channel": "direct", "cohort": "standard", "offer": "none",
      "tasks": {
        "familyPlan": {
          "opportunity": "yes",
          "uses": [
            {"day": 0, "action": "draft", "success": "yes", "help": "assisted", "adultChoice": "no"},
            {"day": 5, "action": "draft", "success": "yes", "help": "unaided", "adultChoice": "yes"}
          ]
        }
      }
    },
    {
      "id": "H002", "start": "2027-01-01",
      "channel": "direct", "cohort": "standard", "offer": "none",
      "tasks": {"familyPlan": {"opportunity": "no", "uses": []}}
    }
  ]
}
```

Both households have a complete window. One finished the family task, returned without help and chose another Plus draft. One had no second opportunity. Neither provided information about parenting or Studio, so those results are unknown.

## Input rules

- `start` is the local access date. `asOf` is the first date outside observation. For 14 full days, count offsets 0–13 and wait until day 14. Use the same window for every household in a run. Recent starts appear separately. Include attempts only within that window and before the cutoff.
- Use the existing first-touch [channel](../src/lib/acquisitionChannel.ts). Use `other` when attribution is uncertain. Use the redeemed [offer](../src/lib/offers.ts), `none` or `unknown`. Keep `standard`, `sponsored`, `legacy` and `unknown` cohorts separate. The reader excludes `comp`, `internal` and `demo` from all task counts.
- Omit an unobserved task. An empty `uses` list means an adult confirmed no use. Record `opportunity` independently for a second occasion when the task arose, even if the family chose another tool.
- For each attempt, record the day and action. Ask the adult whether the task succeeded and whether the adult chose this action voluntarily. Use `yes`, `no` or `unknown` for `success`, `adultChoice` and `opportunity`. Use `assisted`, `unaided` or `unknown` for moderator help. Normal adult supervision of children remains part of Studio use.

| Task | Plus action | Other actions | Adult evidence of success |
| --- | --- | --- | --- |
| `parenting` | `answer` | `savedTip` | Tried the suggested action. Count a fresh tailored answer separately from reusing a saved idea. Exclude free immediate help from the Plus category. |
| `familyPlan` | `draft` | `manual` | Kept a correct item after review and confirmed the right adult where applicable. A screenshot alone does not establish a fresh AI draft. |
| `studio` | `generated` | `savedReplay`, `game` | Completed a supervised activity. Distinguish a newly generated story from an existing book or game. |

## Read the counts

Every measure uses the full mature household denominator in its channel, cohort and offer group. A family counts once per column. Columns may overlap. Read missing responses and assistance alongside confirmed counts. An entirely unreported task shows null outcomes.

- `firstSuccess` means at least one confirmed completion. `unaidedReturn` means another success in that task on a later day without moderator help.
- `adultChosenPlusRepeat` requires two successful Plus actions in the same task on different days, with explicit adult choice on the later use. `unaidedPlusRepeat` also requires the later use to be unaided.
- Plus use can occur during a free trial. Use the existing cohort and billing reports for activation, meaningful actions, purchases, refunds and actual renewals. These task counts do not enter those measures.
