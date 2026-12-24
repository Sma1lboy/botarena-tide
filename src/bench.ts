// SPDX-License-Identifier: MIT
// node src/bench.ts [first seed] [number of seeds]
// The defaults are the holdout: no tuning or selection run used these seeds or these cousins.
import { match, type Bot } from "./arena.ts";
import { cousins, experts, nemesis, references, undercutter } from "./bots.ts";
import { decide, decideWith } from "./strategy.ts";

const from = Number(process.argv[2] ?? 2_000_001);
const count = Number(process.argv[3] ?? 2000);
const percent = (x: number) => `${(100 * x).toFixed(2)}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b) / xs.length;

const summary: string[] = [];

function table(title: string, bots: { [name: string]: Bot }) {
  console.log(`\n${title}\n`);
  console.log("| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |");
  console.log("|---|--:|--:|--:|--:|--:|--:|--:|");
  const after: number[] = [];
  const before: number[] = [];
  for (const [name, bot] of Object.entries(bots)) {
    const r = match(decide, bot, from, count);
    after.push(r.wins / count);
    // The midpoint bot was our first version, so this column is the "before" figure.
    before.push(match(references.midpoint, bot, from, count).wins / count);
    const rates = [after, before].map((rates) => percent(rates.at(-1)!));
    console.log(`| ${name} | ${r.wins} | ${r.draws} | ${r.losses} | ${rates[0]} | ${r.mine.toFixed(1)} | ${r.theirs.toFixed(1)} | ${rates[1]} |`);
  }
  const figures = [mean(before), mean(after), Math.min(...before), Math.min(...after)].map(percent);
  summary.push(`| ${title} | ${after.length} | ${figures.join(" | ")} |`);
}

console.log(`Seeds ${from}..${from + count - 1}. A win is a strictly higher two-leg profit.`);
table("Reference bots", references);
table("Experts", experts);
table("Unseen cousins", cousins(2026, 20));
table("Stress: built against our source", {
  undercutter: undercutter(decide),
  // the strongest attacker that src/tune.ts finds against the shipped parameters
  hunter: (m) => decideWith({ price: 1.8135, steep: 0.574, share: 0.005, late: 0.03 }, m),
  nemesis: nemesis(decide),
});

console.log("\nSummary, win rates before (baseline) and after (Tide)\n");
console.log("| Opponents | Bots | Mean before | Mean after | Lowest before | Lowest after |");
console.log("|---|--:|--:|--:|--:|--:|");
console.log(summary.join("\n"));
