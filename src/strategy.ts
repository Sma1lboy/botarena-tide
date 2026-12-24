// SPDX-License-Identifier: MIT
import { ORDERS, UNIT_COST, type Moment, type Move } from "./arena.ts";

/** Chosen on development seeds only: README.md tells how, src/tune.ts holds the search. */
export const tuned = {
  price: 1.95, // points a capacity unit is worth when one unit is left per order to come
  steep: 0.82, // how strongly that worth follows orders left / capacity left
  share: 0.02, // part of the room above the reserve that we ask for at the start
  late: 0.09, // how much that part has grown by the last order, when rivals often run dry
};

/** The rule itself, with its four parameters open so that the tuner can vary them. */
export function decideWith(p: typeof tuned, { order, size, ceiling, capacity }: Moment): Move {
  const cost = UNIT_COST * size;
  const room = ceiling - cost;
  if (size > capacity || room <= 0) return "pass";

  // Shadow price: capacity is dear while many orders are still to come, and free at the last one.
  const reserve = p.price * ((ORDERS - order) / capacity) ** p.steep * size;
  if (room < reserve) return "pass"; // a later order should pay more for these units

  // Rivals price capacity too, so stay close to the reserve and drift up as the duel runs out.
  const ask = p.share + p.late * (order / ORDERS) ** 4;
  const markup = Math.round(reserve + ask * (room - reserve));
  return cost + Math.max(1, Math.min(room, markup));
}

/** The entry's strategy: a pure function of the visible moment and nothing else. */
export function decide(moment: Moment): Move {
  return decideWith(tuned, moment);
}
