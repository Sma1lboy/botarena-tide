// SPDX-License-Identifier: MIT
// node src/tune.ts : the parameter search. It uses development seeds 1..300 only.
import { match, type Bot, type Move } from "./arena.ts";
import { cousins, experts, references } from "./bots.ts";
import { decideWith, tuned } from "./strategy.ts";

type Params = typeof tuned;
const pool: Bot[] = Object.values({ ...references, ...experts, ...cousins(1, 24) });

/** The policy is a function of five small numbers, so each answer is computed once. */
function policy(params: Params): Bot {
  const seen: Move[] = [];
  return (m) => (seen[(((m.order * 6 + m.size) * 29 + m.ceiling) * 25 + m.capacity) * 2 + m.seat] ??= decideWith(params, m));
}

function winRate(me: Bot, rival: Bot, seeds: number) {
  const { wins, draws } = match(me, rival, 1, seeds);
  return (wins + draws / 2) / seeds;
}

/** Mean win rate over the pool plus the mean of the three worst, so weak spots count. */
function fitness(me: Bot) {
  const rates = pool.map((rival) => winRate(me, rival, 200)).sort((a, b) => a - b);
  return rates.reduce((a, b) => a + b) / rates.length + (rates[0] + rates[1] + rates[2]) / 3;
}

/** Coordinate hill climb: move one parameter at a time, halve the step when stuck. */
function climb(best: Params, score: (me: Bot) => number): [Params, number] {
  let top = score(policy(best));
  for (let step = 0.3; step > 0.02; ) {
    let improved = false;
    for (const key of Object.keys(best) as (keyof Params)[])
      for (const sign of [1, -1]) {
        const moved = best[key] + sign * step * Math.max(Math.abs(best[key]), 0.1);
        const trial = { ...best, [key]: Number(moved.toPrecision(3)) };
        if (trial.steep < 0) continue;
        const result = score(policy(trial));
        if (result > top) [best, top, improved] = [trial, result, true];
      }
    if (!improved) step /= 2;
  }
  return [best, top];
}

/** The relative of a policy that beats it most often: our estimate of its worst clone. */
function attack(params: Params): Params {
  const target = policy(params);
  const starts = [params, { ...params, price: params.price * 0.93 }, { ...params, price: 1.2, steep: 0.3 }];
  const [attacker, rate] = starts
    .map((start) => climb(start, (me) => winRate(me, target, 300)))
    .reduce((a, b) => (b[1] > a[1] ? b : a));
  console.log(`  best attacker wins ${(100 * rate).toFixed(1)}%`, attacker);
  return attacker;
}

let current: Params = { price: 2.035, steep: 0.727, share: 0.04, late: 0.054 };
for (let round = 0; round < 2; round++) {
  const [found, score] = climb(current, fitness);
  current = found;
  console.log(`round ${round}: fitness ${score.toFixed(4)}`, current);
  pool.push(policy(attack(current)));
}
console.log("shipped:", tuned);
attack(tuned);
