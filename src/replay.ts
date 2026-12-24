// SPDX-License-Identifier: MIT
// Reads a saved public duel, and refuses one that is not exactly the duel we asked for.
import { CAPACITY, ORDERS, playLeg, type Bot, type Moment, type Move, type Order } from "./arena.ts";

/** One recorded move and the moment it answered. */
export type Observed = { bot: string; moment: Moment; move: Move };
export type Replay = { tape: Order[]; scores: [number, number]; observed: Observed[] };

/** The fields we use of one recorded order. A bid is null when the bot passed. */
type Row = {
  orderIndex: number;
  units: number;
  ceiling: number;
  seat1Bid: number | null;
  seat2Bid: number | null;
  seat1CapAfter: number;
  seat2CapAfter: number;
};

const isObject = (x: unknown): x is { [key: string]: unknown } => typeof x === "object" && x !== null;
const isNumber = (x: unknown) => typeof x === "number";
const within = (x: number, low: number, high: number) => Number.isInteger(x) && x >= low && x <= high;

/** A bid that is missing, rather than null, makes the row unusable. */
const isRow = (x: unknown): x is Row =>
  isObject(x) &&
  [x.orderIndex, x.units, x.ceiling, x.seat1CapAfter, x.seat2CapAfter].every(isNumber) &&
  [x.seat1Bid, x.seat2Bid].every((bid) => bid === null || isNumber(bid));

export function parseReplay(text: string, seed: string, botA: string, botB: string): Replay {
  function check(ok: boolean, problem: string): asserts ok {
    if (!ok) throw new Error(`replay ${seed} ${botA}-${botB}: ${problem}`);
  }
  const data: unknown = JSON.parse(text);
  check(isObject(data) && data.seed === seed, "wrong seed");
  check(data.botA === botA && data.botB === botB, "wrong bots");
  const legs: unknown = data.legs;
  check(Array.isArray(legs) && legs.length === 2, "not two legs");

  const tapes: Order[][] = [];
  const observed: Observed[] = [];
  const scores: [number, number] = [0, 0];
  [[botA, botB], [botB, botA]].forEach((seats, leg) => {
    const played: unknown = legs[leg];
    check(isObject(played) && played.seat1 === seats[0] && played.seat2 === seats[1], "wrong seats");
    const history: unknown = played.history;
    check(Array.isArray(history) && history.length === ORDERS, `not ${ORDERS} orders`);
    check(history.every(isRow), "a row lacks a number or a bid");
    const rows: Row[] = history;
    check(rows.every((row, i) => row.orderIndex === i + 1), "orders out of sequence");
    check(rows.every((row) => within(row.units, 1, 5) && within(row.ceiling, 8, 28)), "size or ceiling out of range");
    tapes.push(rows.map((row) => ({ size: row.units, ceiling: row.ceiling })));

    // Play the recorded bids by our own rules: the arena throws on an invalid bid, and the
    // capacities and the final scores must come out as recorded.
    const recorded = (seat: 1 | 2): Bot => (moment) => {
      const before = moment.order === 1 ? CAPACITY : rows[moment.order - 2][`seat${seat}CapAfter`];
      check(before === moment.capacity, "capacity does not add up");
      if (moment.order > ORDERS) return "pass";
      const move = rows[moment.order - 1][`seat${seat}Bid`] ?? "pass";
      observed.push({ bot: seats[seat - 1], moment, move });
      return move;
    };
    // One extra turn, which both pass, shows the capacities left after the last order.
    const extraTurn = { size: 1, ceiling: 8 };
    const [first, second] = playLeg(recorded(1), recorded(2), [...tapes[leg], extraTurn], 0);
    scores[leg] += first; // botA sits in seat 1 in the first leg and in seat 2 in the second
    scores[1 - leg] += second;
  });
  check(JSON.stringify(tapes[0]) === JSON.stringify(tapes[1]), "the legs hold different orders");
  check(data.scoreA === scores[0] && data.scoreB === scores[1], "scores do not add up");
  return { tape: tapes[0], scores, observed };
}
