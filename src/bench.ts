// SPDX-License-Identifier: MIT
// node src/bench.ts [first seed] [number of seeds]
// The defaults are the holdout: no tuning or selection run used these seeds or these cousins.
import { match, type Bot } from "./arena.ts";
import { cousins, experts, nemesis, references, undercutter } from "./bots.ts";
import { decide, decideWith } from "./strategy.ts";

const from = Number(process.argv[2] ?? 2_000_001);
const count = Number(process.argv[3] ?? 2000);

function table(title: string, bots: { [name: string]: Bot }) {
  console.log(`\n${title}, seeds ${from}..${from + count - 1}\n`);
  console.log("| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |");
  console.log("|---|--:|--:|--:|--:|--:|--:|--:|");
  const rates: number[] = [];
  for (const [name, bot] of Object.entries(bots)) {
    const r = match(decide, bot, from, count);
    const rate = (100 * r.wins) / count;
    rates.push(rate);
    // The midpoint bot was our first version, so this column is the "before" figure.
    const before = (100 * match(references.midpoint, bot, from, count).wins) / count;
    console.log(`| ${name} | ${r.wins} | ${r.draws} | ${r.losses} | ${rate.toFixed(1)}% | ${r.mine.toFixed(1)} | ${r.theirs.toFixed(1)} | ${before.toFixed(1)}% |`);
  }
  const mean = rates.reduce((a, b) => a + b) / rates.length;
  console.log(`\nMean win rate ${mean.toFixed(1)}%, lowest ${Math.min(...rates).toFixed(1)}%`);
}

table("References", references);
table("Experts", experts);
table("Unseen cousins", cousins(2026, 20));
table("Built against our source", {
  undercutter: undercutter(decide),
  // the strongest attacker that src/tune.ts finds against the shipped parameters
  hunter: (m) => decideWith({ price: 1.8135, steep: 0.574, share: 0.005, late: 0.03 }, m),
  nemesis: nemesis(decide),
});
