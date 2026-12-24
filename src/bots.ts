// SPDX-License-Identifier: MIT
// Our own opponents. None of them is, or claims to be, a sponsor's bot.
import { ORDERS, UNIT_COST, type Bot, type Moment } from "./arena.ts";

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Bids cost + 1 + share * (room - 1), i.e. share 0 is the floor and 1 the ceiling. */
function shareBid({ size, ceiling, capacity }: Moment, share: number) {
  const cost = UNIT_COST * size;
  if (size > capacity || ceiling <= cost) return "pass";
  return cost + 1 + Math.floor(clamp(share, 0, 1) * (ceiling - cost - 1));
}
const ordersLeft = (m: Moment) => ORDERS + 1 - m.order;
const unitRoom = (m: Moment) => m.ceiling / m.size - UNIT_COST;

/** Paces capacity against an average demand of 3 units an order, half of them ours. */
const tactical = (m: Moment, minUnitRoom: number, base: number) => {
  const slack = m.capacity / (1.5 * ordersLeft(m)); // above 1: more capacity than work
  if (unitRoom(m) < minUnitRoom / Math.max(slack, 0.25)) return "pass";
  return shareBid(m, base / Math.max(slack, 0.5));
};

/** The serious references: the families the brief names, with a few settings each. */
export const references: { [name: string]: Bot } = {
  // low price, high volume
  floor: (m) => shareBid(m, 0),
  volume: (m) => shareBid(m, 0.15),
  // profit keepers
  plusFour: (m) => shareBid(m, 4 / Math.max(4, m.ceiling - UNIT_COST * m.size)),
  midpoint: (m) => shareBid(m, 0.5),
  margin: (m) => (unitRoom(m) < 2 ? "pass" : shareBid(m, 0.6)),
  ceiling: (m) => shareBid(m, 1),
  // adaptive
  tactician: (m) => tactical(m, 1.5, 0.45),
  sharpTactician: (m) => tactical(m, 3, 0.25),
  // seeded random
  random: (m, { roll }) => shareBid(m, roll),
  lowRandom: (m, { roll }) => shareBid(m, roll * roll * 0.7),
};
