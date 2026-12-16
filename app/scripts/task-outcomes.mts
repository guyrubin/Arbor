/**
 * BD-25. Private research readout from a complete, deidentified roster.
 * Read scripts/task-outcomes.md before preparing the input. No telemetry,
 * Firestore access, billing inference or changes to the cohort contract.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ACQUISITION_CHANNELS } from "../src/lib/acquisitionChannel";
import { OFFER_IDS } from "../src/lib/offers";
import { dayIndex } from "../src/lib/retention";

const actions = {
  parenting: ["answer", "savedTip"],
  familyPlan: ["draft", "manual"],
  studio: ["generated", "savedReplay", "game"],
} as const;
type Task = keyof typeof actions;
const tasks = Object.keys(actions) as Task[];
const plusAction = { parenting: "answer", familyPlan: "draft", studio: "generated" } as const;

const evidence = z.enum(["yes", "no", "unknown"]);
const observation = (options: readonly string[]) => z.strictObject({
  opportunity: evidence,
  uses: z.array(z.strictObject({
    day: z.int().nonnegative(),
    action: z.enum(options),
    success: evidence,
    help: z.enum(["assisted", "unaided", "unknown"]),
    adultChoice: evidence,
  })),
});
class InputError extends Error {}
const roster = z.strictObject({
  asOf: z.iso.date(),
  days: z.int().min(1).max(90),
  starts: z.array(z.strictObject({
    id: z.string().regex(/^H[0-9]{3,5}$/),
    start: z.iso.date(),
    channel: z.enum(ACQUISITION_CHANNELS),
    offer: z.enum([...OFFER_IDS, "none", "unknown"]),
    cohort: z.enum(["standard", "sponsored", "legacy", "unknown", "comp", "internal", "demo"]),
    tasks: z.strictObject({
      parenting: observation(actions.parenting).optional(),
      familyPlan: observation(actions.familyPlan).optional(),
      studio: observation(actions.studio).optional(),
    }).optional(),
  })),
});
type Start = z.infer<typeof roster>["starts"][number];

function countTask(task: Task, mature: Start[]) {
  // At most one count per household in each column, even with multiple devices or days.
  const totals = {
    allMature: mature.length, unreported: 0, confirmedNoUse: 0,
    opportunity: { yes: 0, no: 0, unknown: 0 },
    firstSuccess: 0, unaidedReturn: 0, adultChosenPlusRepeat: 0, unaidedPlusRepeat: 0,
    hadAssistance: 0, helpUnknown: 0, choiceUnknown: 0, outcomeUnknown: 0,
    successfulByAction: Object.fromEntries(actions[task].map(action => [action, 0])),
  };
  for (const household of mature) {
    const record = household.tasks?.[task];
    totals.opportunity[record?.opportunity ?? "unknown"]++;
    if (!record) { totals.unreported++; continue; }
    const { uses } = record;
    if (!uses.length) totals.confirmedNoUse++;
    if (uses.some(u => u.success === "unknown")) totals.outcomeUnknown++;
    if (uses.some(u => u.help === "unknown")) totals.helpUnknown++;
    if (uses.some(u => u.help === "assisted")) totals.hadAssistance++;
    if (uses.some(u => u.adultChoice === "unknown")) totals.choiceUnknown++;

    const successes = uses.filter(u => u.success === "yes").sort((a, b) => a.day - b.day);
    if (!successes.length) continue;
    totals.firstSuccess++;
    for (const action of new Set(successes.map(u => u.action))) totals.successfulByAction[action]++;
    if (successes.some(u => u.day > successes[0].day && u.help === "unaided")) totals.unaidedReturn++;

    // A replay, a manual update or merely opening a game says nothing about Plus demand.
    const plus = successes.filter(u => u.action === plusAction[task]);
    const repeats = plus.filter(u => u.day > plus[0].day && u.adultChoice === "yes");
    if (repeats.length) totals.adultChosenPlusRepeat++;
    if (repeats.some(u => u.help === "unaided")) totals.unaidedPlusRepeat++;
  }
  // No response is not a negative answer. Leave the observed values blank in that case.
  if (totals.unreported === mature.length) return {
    allMature: mature.length, unreported: mature.length, opportunity: totals.opportunity,
    firstSuccess: null, unaidedReturn: null, adultChosenPlusRepeat: null, unaidedPlusRepeat: null,
    hadAssistance: null, helpUnknown: null, choiceUnknown: null, outcomeUnknown: null,
    successfulByAction: null, confirmedNoUse: null,
  };
  return totals;
}

export function taskOutcomes(input: unknown) {
  const result = roster.safeParse(input);
  if (!result.success) {
    // Never echo input data, arbitrary keys or parser diagnostics into a terminal log.
    const index = result.error.issues[0]?.path[1];
    throw new InputError(typeof index === "number" ? `Invalid start row ${index + 1}.` : "Invalid report shape.");
  }
  const { starts, days, asOf } = result.data;
  const seen = new Set<string>();
  const groups = new Map<string, { channel: string; cohort: string; offer: string; starts: number; mature: Start[] }>();
  const excluded = { internal: 0, demo: 0, comp: 0 };
  let matureStarts = 0;
  let stillObserving = 0;
  for (const [index, row] of starts.entries()) {
    const age = dayIndex(row.start, asOf);
    if (seen.has(row.id)) throw new InputError(`Duplicate household at row ${index + 1}.`);
    seen.add(row.id);
    if (age === null || age < 0) throw new InputError(`Invalid access date at row ${index + 1}.`);
    for (const task of tasks) {
      const record = row.tasks?.[task];
      if (!record) continue;
      const usedDays = new Set(record.uses.map(u => u.day));
      if (record.uses.some(u => u.day >= days || u.day >= age)) {
        throw new InputError(`Use outside observation window at row ${index + 1}.`);
      }
      if (record.opportunity === "no" && usedDays.size > 1) {
        throw new InputError(`Conflicting second opportunity at row ${index + 1}.`);
      }
    }
    const { cohort, channel, offer } = row;
    if (cohort === "internal" || cohort === "demo" || cohort === "comp") {
      excluded[cohort]++;
      continue;
    }
    const key = [channel, cohort, offer].join("/");
    const group = groups.get(key) ?? { channel, cohort, offer, starts: 0, mature: [] };
    group.starts++;
    groups.set(key, group);
    if (age < days) { stillObserving++; continue; }
    matureStarts++;
    group.mature.push(row);
  }
  return {
    asOf, days, rosterSize: starts.length, excluded, matureStarts, stillObserving,
    basis: "Adult-confirmed task outcomes only. Plus actions include trial use. Charges and activation are measured separately.",
    groups: [...groups.values()].map(({ channel, cohort, offer, starts, mature }) => ({
      channel, cohort, offer, starts, allMature: mature.length, stillObserving: starts - mature.length,
      tasks: mature.length ? Object.fromEntries(tasks.map(task => [task, countTask(task, mature)])) : null,
    })),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length > 2 || process.stdin.isTTY) {
    process.stdout.write("Run node --import tsx scripts/task-outcomes.mts < pilot.json from app/. See scripts/task-outcomes.md for the schema.\n");
    if (process.argv[2] !== "--help") process.exitCode = 2;
  } else {
    try {
      const report = taskOutcomes(JSON.parse(readFileSync(0, "utf8")));
      process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    } catch (error) {
      process.stderr.write(error instanceof InputError ? error.message + "\n" : "Cannot read roster. Verify the input JSON.\n");
      process.exitCode = 1;
    }
  }
}
