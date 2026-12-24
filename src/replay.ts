// SPDX-License-Identifier: MIT
// Reads a saved public duel, and refuses one that is not exactly the duel we asked for.
import { ORDERS, playLeg, type Bot, type Moment, type Move, type Order } from "./arena.ts";

/** One recorded move and the moment it answered. */
export type Observed = { bot: string; moment: Moment; move: Move };
export type Replay = { tape: Order[]; scores: [number, number]; observed: Observed[] };

const within = (x: unknown, low: number, high: number) => Number.isInteger(x) && (x as number) >= low && (x as number) <= high;

export function parseReplay(text: string, seed: string, botA: string, botB: string): Replay {
  const check = (ok: boolean, problem: string) => {
    if (!ok) throw new Error(`replay ${seed} ${botA}-${botB}: ${problem}`);
  };
  const data = JSON.parse(text);
  check(data.seed === seed, "wrong seed");
  check(data.botA === botA && data.botB === botB, "wrong bots");
  check(Array.isArray(data.legs) && data.legs.length === 2, "not two legs");

  const tapes: Order[][] = [];
  const observed: Observed[] = [];
  const scores: [number, number] = [0, 0];
  [[botA, botB], [botB, botA]].forEach((seats, leg) => {
    const { seat1, seat2, history } = data.legs[leg];
    check(seat1 === seats[0] && seat2 === seats[1], "wrong seats");
    check(Array.isArray(history) && history.length === ORDERS, `not ${ORDERS} orders`);
    history.forEach((row, i) => {
      check(row.orderIndex === i + 1, "orders out of sequence");
      check(within(row.units, 1, 5) && within(row.ceiling, 8, 28), "size or ceiling out of range");
    });
    tapes.push(history.map((row: { units: number; ceiling: number }) => ({ size: row.units, ceiling: row.ceiling })));

    // Play the recorded bids by our own rules: the arena throws on an invalid bid, and the
    // capacities and the final scores must come out as recorded.
    const recorded = (seat: 1 | 2): Bot => (moment) => {
      const before = moment.order === 1 ? moment.capacity : history[moment.order - 2][`seat${seat}CapAfter`];
      check(before === moment.capacity, "capacity does not add up");
      const move = history[moment.order - 1][`seat${seat}Bid`] ?? "pass";
      observed.push({ bot: seats[seat - 1], moment, move });
      return move;
    };
    const [first, second] = playLeg(recorded(1), recorded(2), tapes[leg], 0);
    scores[leg] += first; // botA sits in seat 1 in the first leg and in seat 2 in the second
    scores[1 - leg] += second;
  });
  check(JSON.stringify(tapes[0]) === JSON.stringify(tapes[1]), "the legs hold different orders");
  check(data.scoreA === scores[0] && data.scoreB === scores[1], "scores do not add up");
  return { tape: tapes[0], scores, observed };
}
