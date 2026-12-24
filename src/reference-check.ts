// SPDX-License-Identifier: MIT
// node src/reference-check.ts <folder of Marge-Taktik replays> [folder of other replays]
//
// Optional and offline. Plays the shipped decide() on the sponsor's 20 published order tapes
// against ESTIMATES of its reference bots. README.md says where the files come from.
// Nothing here feeds back into the strategy, and the contest's own grading is unrelated.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { UNIT_COST, duel, match, type Bot } from "./arena.ts";
import { estimates, references } from "./bots.ts";
import { parseReplay, type Replay } from "./replay.ts";
import { decide } from "./strategy.ts";

const [tapeDir, otherDir] = process.argv.slice(2);
if (!tapeDir) {
  console.error("usage: node src/reference-check.ts <folder of Marge-Taktik replays> [folder of other replays]");
  process.exit(1);
}

/** Every expected file must be there and be the duel its name says; extra files are ignored. */
const read = (dir: string, seed: string, botA: string, botB: string) =>
  parseReplay(readFileSync(join(dir, `${seed}-${botA}-${botB}.json`), "utf8"), seed, botA, botB);
const numbered = (count: number, prefix: string, digits: number) =>
  Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(digits, "0"));
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(2)}%`;

/** How often an estimate makes the recorded move, over the moments where a valid bid exists. */
function agreement(replays: Replay[], name: string) {
  const moments = replays
    .flatMap((replay) => replay.observed)
    .filter(({ bot, moment: m }) => bot === name && m.size <= m.capacity && m.ceiling > UNIT_COST * m.size);
  const same = moments.filter(({ moment, move }) => estimates[name](moment, { roll: 0, rivalCapacity: 0 }) === move);
  return `${same.length} of ${moments.length} moves`;
}

const seeds = numbered(20, "ba-bounty-", 4);
const published = seeds.map((seed) => read(tapeDir, seed, "Marge", "Taktik"));
const tapes = published.map((replay) => replay.tape);

console.log("## 1. Do the estimates behave like the published bots?\n");
const report = (label: string, replays: Replay[]) => {
  for (const name of ["Marge", "Taktik"]) console.log(`- ${name}, ${label}: ${agreement(replays, name)}`);
};
report("20 published tapes (used for fitting)", published);
if (otherDir) {
  const others = numbered(12, "tide-holdout-", 2).map((seed, i) => read(otherDir, seed, "Taktik", i % 2 ? "Marge" : "Sprint"));
  report("12 other duels (not used for fitting)", others);
}
const exact = published.filter(
  ({ tape, scores }) => String(duel(estimates.Marge, estimates.Taktik, 0, tape)) === String(scores),
);
console.log(`- Marge against Taktik in our simulator: both published totals reproduced in ${exact.length} of 20 duels`);

/** Two-leg scores [mine, theirs], one duel a tape. `stream` only picks the proxy's rolls. */
const series = (me: Bot, rival: Bot, stream: number) => tapes.map((tape, i) => duel(me, rival, stream * 1000 + i, tape));
const winsIn = (scores: [number, number][]) => scores.filter(([mine, theirs]) => mine > theirs).length;

function row(name: string, scores: [number, number][], before: [number, number][]) {
  const wins = winsIn(scores);
  const draws = scores.filter(([mine, theirs]) => mine === theirs).length;
  const means = [0, 1].map((side) => (scores.reduce((sum, score) => sum + score[side], 0) / scores.length).toFixed(2));
  const cells = [scores.length, wins, draws, scores.length - wins - draws, percent(wins, scores.length), ...means];
  console.log(`| ${name} | ${cells.join(" | ")} | ${percent(winsIn(before), before.length)} |`);
}

console.log("\n## 2. Shipped decide() on the 20 published tapes, against the estimates\n");
console.log("| Estimated opponent | Duels | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |");
console.log("|---|--:|--:|--:|--:|--:|--:|--:|--:|");
const played = Object.values(estimates).map((bot) => series(decide, bot, 1));
const baseline = Object.values(estimates).map((bot) => series(references.midpoint, bot, 1));
Object.keys(estimates).forEach((name, i) => row(name, played[i], baseline[i]));
row("All three", played.flat(), baseline.flat());

const streams = Array.from({ length: 100 }, (_, i) => winsIn(series(decide, estimates["Zufall-fix proxy"], i + 1)));
const total = streams.reduce((a, b) => a + b);
console.log(`\nZufall-fix proxy over 100 random streams: Tide won ${total} of 2000 duels (${percent(total, 2000)}),`);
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
seeds.forEach((seed, i) => console.log(`| ${seed} | ${played.map((scores) => scores[i].join(" : ")).join(" | ")} |`));
