// SPDX-License-Identifier: MIT
// node src/reference-check.ts <folder of Marge-Taktik replays> [folder of other replays]
//
// Optional and offline. Plays the shipped decide() on the sponsor's 20 published order tapes
// against ESTIMATES of its reference bots. README.md says where the files come from.
// Nothing here feeds back into the strategy, and the contest's own grading is unrelated.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CAPACITY, ORDERS, UNIT_COST, duel, match, type Bot, type Order } from "./arena.ts";
import { estimates, references } from "./bots.ts";
import { decide } from "./strategy.ts";

type Row = { orderIndex: number; units: number; ceiling: number; [field: string]: number | null };
type Replay = { seed: string; scoreA: number; scoreB: number; legs: { seat1: string; seat2: string; history: Row[] }[] };

const [tapeDir, auditDir] = process.argv.slice(2);
if (!tapeDir) {
  console.error("usage: node src/reference-check.ts <folder of Marge-Taktik replays> [folder of other replays]");
  process.exit(1);
}

const read = (dir: string, file: string): Replay => JSON.parse(readFileSync(join(dir, file), "utf8"));
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(2)}%`;

/** The 30 orders of a replay. Throws unless both legs hold the same well-formed orders. */
function tapeOf({ seed, legs }: Replay): Order[] {
  const [first, second] = legs.map(({ history }) => history.map(({ units, ceiling }) => ({ size: units, ceiling })));
  const within = (x: number, low: number, high: number) => Number.isInteger(x) && x >= low && x <= high;
  const ok =
    first.length === ORDERS &&
    JSON.stringify(first) === JSON.stringify(second) &&
    legs.every(({ history }) => history.every((row, i) => row.orderIndex === i + 1)) &&
    first.every(({ size, ceiling }) => within(size, 1, 5) && within(ceiling, 8, 28));
  if (!ok) throw new Error(`malformed replay ${seed}`);
  return first;
}

/** How often an estimate makes the recorded move, over the moments where a valid bid exists. */
function agreement(replays: Replay[], name: string) {
  let same = 0;
  let seen = 0;
  for (const { legs } of replays)
    for (const leg of legs)
      for (const seat of [1, 2] as const) {
        if (leg[`seat${seat}`] !== name) continue;
        let capacity = CAPACITY;
        for (const row of leg.history) {
          const moment = { order: row.orderIndex, size: row.units, ceiling: row.ceiling, capacity, seat };
          if (row.units <= capacity && row.ceiling > UNIT_COST * row.units) {
            seen++;
            same += +(estimates[name](moment, { roll: 0, rivalCapacity: 0 }) === (row[`seat${seat}Bid`] ?? "pass"));
          }
          capacity = row[`seat${seat}CapAfter`] as number;
        }
      }
  return `${same} of ${seen} moves`;
}

const seeds = Array.from({ length: 20 }, (_, i) => `ba-bounty-${String(i + 1).padStart(4, "0")}`);
const published = seeds.map((seed) => {
  const replay = read(tapeDir, `${seed}-Marge-Taktik.json`);
  if (replay.seed !== seed) throw new Error(`${seed}: the file holds another seed`);
  return replay;
});
const tapes = published.map(tapeOf);

console.log("## 1. Do the estimates behave like the published bots?\n");
const report = (label: string, replays: Replay[]) => {
  for (const name of ["Marge", "Taktik"]) console.log(`- ${name}, ${label}: ${agreement(replays, name)}`);
};
report("20 published tapes (used for fitting)", published);
if (auditDir) {
  const files = readdirSync(auditDir).filter((file) => /^tide-holdout-\d\d-Taktik-(Marge|Sprint)\.json$/.test(file));
  report(`${files.length} other duels (not used for fitting)`, files.map((file) => read(auditDir, file)));
}
const exact = published.filter(({ scoreA, scoreB }, i) => {
  const [marge, taktik] = duel(estimates.Marge, estimates.Taktik, 0, tapes[i]);
  return marge === scoreA && taktik === scoreB;
});
console.log(`- Marge against Taktik in our simulator: both published totals reproduced in ${exact.length} of 20 duels`);

/** One duel a tape. `stream` picks the proxy's random numbers and changes nothing else. */
function series(me: Bot, rival: Bot, stream: number) {
  const scores = tapes.map((tape, i) => duel(me, rival, stream * 1000 + i, tape));
  const mean = (seat: 0 | 1) => (scores.reduce((sum, score) => sum + score[seat], 0) / scores.length).toFixed(2);
  const wins = scores.filter(([mine, theirs]) => mine > theirs).length;
  const draws = scores.filter(([mine, theirs]) => mine === theirs).length;
  return { wins, draws, losses: scores.length - wins - draws, mine: mean(0), theirs: mean(1), scores };
}

console.log("\n## 2. Shipped decide() on the 20 published tapes, against the estimates\n");
console.log("| Estimated opponent | Duels | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |");
console.log("|---|--:|--:|--:|--:|--:|--:|--:|--:|");
let [won, wonBefore] = [0, 0];
for (const [name, bot] of Object.entries(estimates)) {
  const r = series(decide, bot, 1);
  const before = series(references.midpoint, bot, 1).wins;
  won += r.wins;
  wonBefore += before;
  console.log(`| ${name} | 20 | ${r.wins} | ${r.draws} | ${r.losses} | ${percent(r.wins, 20)} | ${r.mine} | ${r.theirs} | ${percent(before, 20)} |`);
}
console.log(`| All three | 60 | ${won} | | | ${percent(won, 60)} | | | ${percent(wonBefore, 60)} |`);

const streams = Array.from({ length: 100 }, (_, i) => series(decide, estimates["Zufall-fix proxy"], i + 1).wins);
const total = streams.reduce((a, b) => a + b);
console.log(`\nZufall-fix proxy over 100 random streams: ${total} of 2000 duels won (${percent(total, 2000)}),`);
console.log(`between ${Math.min(...streams)} and ${Math.max(...streams)} of 20 in a stream.`);

console.log("\n## 3. The same estimates on 2,000 generated tapes (benchmark holdout seeds)\n");
console.log("| Estimated opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |");
console.log("|---|--:|--:|--:|--:|--:|--:|--:|");
for (const [name, bot] of Object.entries(estimates)) {
  const r = match(decide, bot, 2_000_001, 2000);
  const before = match(references.midpoint, bot, 2_000_001, 2000).wins;
  console.log(`| ${name} | ${r.wins} | ${r.draws} | ${r.losses} | ${percent(r.wins, 2000)} | ${r.mine.toFixed(2)} | ${r.theirs.toFixed(2)} | ${percent(before, 2000)} |`);
}

console.log("\n## 4. Every duel on the published tapes, Tide : opponent\n");
console.log(`| Tape | ${Object.keys(estimates).join(" | ")} |`);
console.log("|---|--:|--:|--:|");
const all = Object.values(estimates).map((bot) => series(decide, bot, 1).scores);
seeds.forEach((seed, i) => console.log(`| ${seed} | ${all.map((scores) => scores[i].join(" : ")).join(" | ")} |`));
