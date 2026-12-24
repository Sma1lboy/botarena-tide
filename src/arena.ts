// SPDX-License-Identifier: MIT
// Paired sealed-bid duel simulator. Everything is a pure function of the seed.

export const ORDERS = 30;
export const CAPACITY = 24;
export const UNIT_COST = 3;

export type Order = { size: number; ceiling: number };
export type Moment = Order & { order: number; capacity: number; seat: number };
export type Move = number | "pass";

/** What the arena tells a bot beyond the public moment. Tide never reads it. */
export type Extra = {
  /** Seeded uniform number in [0, 1), fresh for each order, leg and seat. */
  roll: number;
  /** The rival's true remaining capacity: only the "seer" stress bots use it. */
  rivalCapacity: number;
};
export type Bot = (moment: Moment, extra: Extra) => Move;

/** mulberry32: a small, well-known 32-bit generator. */
export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 30 orders, size uniform on 1..5 and ceiling uniform on 8..28, independent. */
export function orderTape(seed: number): Order[] {
  const next = rng(Math.imul(seed, 0x9e3779b1));
  return Array.from({ length: ORDERS }, () => ({
    size: 1 + Math.floor(next() * 5),
    ceiling: 8 + Math.floor(next() * 21),
  }));
}

export function isValid(move: Move, { size, ceiling, capacity }: Omit<Moment, "seat" | "order">): move is number {
  return Number.isInteger(move) && (move as number) > UNIT_COST * size && (move as number) <= ceiling && size <= capacity;
}

/** One leg. Returns [profit of seat 1, profit of seat 2]. An invalid bid throws. */
export function playLeg(first: Bot, second: Bot, tape: Order[], rollSeed: number): [number, number] {
  const bots = [first, second];
  const capacity = [CAPACITY, CAPACITY];
  const profit: [number, number] = [0, 0];
  const next = rng(rollSeed);
  tape.forEach(({ size, ceiling }, i) => {
    const bids = bots.map((bot, s) => {
      const moment = { order: i + 1, size, ceiling, capacity: capacity[s], seat: s + 1 };
      const move = bot(moment, { roll: next(), rivalCapacity: capacity[1 - s] });
      if (move === "pass") return Infinity;
      if (!isValid(move, moment)) throw new Error(`invalid bid ${move} at ${JSON.stringify(moment)}`);
      return move;
    });
    if (bids[0] === Infinity && bids[1] === Infinity) return;
    const winner = bids[0] <= bids[1] ? 0 : 1; // seat 1 wins ties
    profit[winner] += bids[winner] - UNIT_COST * size;
    capacity[winner] -= size;
  });
  return profit;
}

/** Same tape twice with the seats swapped. Returns two-leg totals [a, b]. */
export function duel(a: Bot, b: Bot, seed: number): [number, number] {
  const tape = orderTape(seed);
  const [a1, b1] = playLeg(a, b, tape, Math.imul(seed, 0x85ebca6b) ^ 1);
  const [b2, a2] = playLeg(b, a, tape, Math.imul(seed, 0x85ebca6b) ^ 2);
  return [a1 + a2, b1 + b2];
}

export type Score = { wins: number; draws: number; losses: number; mine: number; theirs: number };

/** Plays seeds from..from+count-1. mine and theirs are mean two-leg profits. */
export function match(a: Bot, b: Bot, from: number, count: number): Score {
  const record = { wins: 0, draws: 0, losses: 0, mine: 0, theirs: 0 };
  for (let seed = from; seed < from + count; seed++) {
    const [mine, theirs] = duel(a, b, seed);
    record.wins += +(mine > theirs);
    record.draws += +(mine === theirs);
    record.losses += +(mine < theirs);
    record.mine += mine / count;
    record.theirs += theirs / count;
  }
  return record;
}
