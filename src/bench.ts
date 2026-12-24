// SPDX-License-Identifier: MIT
// node src/bench.ts [first seed] [number of seeds]
import { match, type Bot } from "./arena.ts";
import { cousins, experts, nemesis, references, undercutter } from "./bots.ts";
import { decide } from "./strategy.ts";

const from = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 1000);

function table(title: string, bots: { [name: string]: Bot }) {
  console.log(`\n${title}, seeds ${from}..${from + count - 1}\n`);
  console.log("| Opponent | W | D | L | Win rate | Tide mean | Opponent mean |");
  console.log("|---|--:|--:|--:|--:|--:|--:|");
  for (const [name, bot] of Object.entries(bots)) {
    const r = match(decide, bot, from, count);
    const rate = ((100 * r.wins) / count).toFixed(1);
    console.log(`| ${name} | ${r.wins} | ${r.draws} | ${r.losses} | ${rate}% | ${r.mine.toFixed(1)} | ${r.theirs.toFixed(1)} |`);
  }
}

table("References", references);
table("Experts", experts);
table("Holdout cousins", cousins(2, 12));
table("Has read our source", { undercutter: undercutter(decide), nemesis: nemesis(decide) });
