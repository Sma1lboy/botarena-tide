// SPDX-License-Identifier: MIT
// node src/tune.ts [seeds] [rounds] : coordinate search on development seeds 1..n only.
import { match, type Bot, type Move } from "./arena.ts";
import { cousins, experts, references } from "./bots.ts";
import { decideWith, tuned } from "./strategy.ts";

const count = Number(process.argv[2] ?? 300);
const rounds = Number(process.argv[3] ?? 6);
type Params = typeof tuned;
const pool = Object.values({ ...references, ...experts, ...cousins(1, 24) });

/** The policy is a function of five small numbers, so each answer is computed once. */
function remember(bot: Bot): Bot {
  const seen: Move[] = [];
  return (m, extra) => (seen[(((m.order * 6 + m.size) * 29 + m.ceiling) * 25 + m.capacity) * 2 + m.seat] ??= bot(m, extra));
}

/** Mean win rate plus the worst one, so that no single opponent is sacrificed. */
function fitness(params: Params): [number, number, number] {
  const me = remember((m) => decideWith(params, m));
  const rates = pool.map((bot) => {
    const r = match(me, bot, 1, count);
    return (r.wins + r.draws / 2) / count;
  });
  const mean = rates.reduce((a, b) => a + b) / rates.length;
  const worst = Math.min(...rates);
  return [mean + worst, mean, worst];
}

let best: Params = { ...tuned };
let score = fitness(best);
console.log("start", score.map((x) => x.toFixed(4)).join(" "), best);
let step = 0.4;
for (let round = 0; round < rounds; round++) {
  let improved = false;
  for (const key of Object.keys(best) as (keyof Params)[]) {
    for (const factor of [1 + step, 1 / (1 + step)]) {
      const trial = { ...best, [key]: Number((best[key] * factor).toPrecision(3)) };
      const result = fitness(trial);
      if (result[0] > score[0]) {
        [best, score, improved] = [trial, result, true];
      }
    }
  }
  console.log(`round ${round + 1} step ${step.toFixed(3)}`, score.map((x) => x.toFixed(4)).join(" "), JSON.stringify(best));
  if (!improved) step /= 2;
}
