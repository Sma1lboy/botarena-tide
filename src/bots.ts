// SPDX-License-Identifier: MIT
// Our own opponents. None of them is a sponsor's bot; `estimates` only approximate three of them.
import { CAPACITY, ORDERS, UNIT_COST, isValid, rng, type Bot, type Moment } from "./arena.ts";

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

/** Expected units an order sells when nobody serves it below `price` a unit above cost. */
function demandAt(price: number) {
  let units = 0;
  for (let size = 1; size <= 5; size++) units += (size * clamp(29 - Math.ceil((UNIT_COST + price) * size), 0, 21)) / 105;
  return units;
}

/** The unit price at which the orders left would just use up `units` of capacity. */
function clearingPrice(units: number, orders: number) {
  let price = 0;
  while (orders * demandAt(price + 0.25) > units) price += 0.25;
  return price;
}

/** Bids its reserve (cost + price per unit) plus a share of the room above it. */
function priced(m: Moment, price: number, share: number) {
  const reserve = (UNIT_COST + price) * m.size;
  if (m.size > m.capacity || m.ceiling < reserve || m.ceiling <= UNIT_COST * m.size) return "pass";
  return Math.max(UNIT_COST * m.size + 1, Math.floor(reserve + share * (m.ceiling - reserve)));
}

/** Knows the rival's true capacity: takes the ceiling whenever the rival cannot serve. */
const seer = (share: number): Bot => (m, { rivalCapacity }) => {
  if (rivalCapacity < m.size) return priced(m, clearingPrice(m.capacity, ordersLeft(m)) / 2, 1);
  return priced(m, clearingPrice(m.capacity + rivalCapacity, ordersLeft(m)), share);
};

/** Stronger, price-aware play. The seers get information that Tide does not have. */
export const experts: { [name: string]: Bot } = {
  market: (m) => priced(m, clearingPrice(2 * m.capacity, ordersLeft(m)), 0.1),
  marketGreedy: (m) => priced(m, clearingPrice(2 * m.capacity, ordersLeft(m)), 0.3),
  loner: (m) => priced(m, clearingPrice(m.capacity, ordersLeft(m)), 0),
  sniper: (m) => (m.size > 2 && m.capacity < 1.5 * ordersLeft(m) ? "pass" : priced(m, 1.5, 0.15)),
  patient: (m) => priced(m, m.order <= 12 ? 4 : 1, m.order <= 12 ? 0.2 : 0.5),
  seer: seer(0.1),
  seerGreedy: seer(0.3),
};

/** Random shadow-price bots: one seeded parameter draw each. */
export function cousins(seed: number, count: number): { [name: string]: Bot } {
  const next = rng(seed);
  const bots: { [name: string]: Bot } = {};
  for (let i = 1; i <= count; i++) {
    const [price, slope, share, late] = [1 + 3 * next(), 1.5 * next(), 0.5 * next(), next()];
    bots[`cousin${i}`] = (m) => {
      const load = (ordersLeft(m) * CAPACITY) / (ORDERS * Math.max(1, m.capacity));
      return priced(m, price * Math.min(3, load) ** slope, share + late * 0.5 * (m.order / ORDERS) ** 2);
    };
  }
  return bots;
}

/** Has read our source and bids one point less whenever that is still valid. */
export const undercutter = (target: Bot): Bot => (m, extra) => {
  const bid = target(m, extra);
  return bid !== "pass" && isValid(bid - 1, m) ? bid - 1 : bid;
};

/**
 * Exact best response to a known deterministic target, given the target's true capacity.
 * Backward induction on (order, own capacity, target capacity) maximises the expected
 * profit difference. It bounds how badly a bot can be punished by an all-knowing rival.
 */
export function nemesis(target: Bot): Bot {
  const at = (order: number, mine: number, theirs: number) => (order * 25 + mine) * 25 + theirs;
  const plans = [1, 2].map((seat) => {
    const value = new Float64Array(at(ORDERS + 2, 0, 0));
    const respond = (m: Moment, theirs: number): [number | "pass", number] => {
      const next = m.order + 1;
      const cost = UNIT_COST * m.size;
      const rival = target({ ...m, capacity: theirs, seat: 3 - seat }, { roll: 0, rivalCapacity: m.capacity });
      let best: [number | "pass", number] =
        rival === "pass"
          ? ["pass", value[at(next, m.capacity, theirs)]]
          : ["pass", value[at(next, m.capacity, theirs - m.size)] - (rival - cost)];
      const bid = rival === "pass" ? m.ceiling : seat === 1 ? rival : rival - 1;
      if (isValid(bid, m)) {
        const gain = bid - cost + value[at(next, m.capacity - m.size, theirs)];
        if (gain > best[1]) best = [bid, gain];
      }
      return best;
    };
    for (let order = ORDERS; order >= 1; order--)
      for (let capacity = 0; capacity <= CAPACITY; capacity++)
        for (let theirs = 0; theirs <= CAPACITY; theirs++) {
          let total = 0;
          for (let size = 1; size <= 5; size++)
            for (let ceiling = 8; ceiling <= 28; ceiling++) total += respond({ order, size, ceiling, capacity, seat }, theirs)[1];
          value[at(order, capacity, theirs)] = total / 105;
        }
    return respond;
  });
  return (m, { rivalCapacity }) => plans[m.seat - 1](m, rivalCapacity)[0];
}

/**
 * Estimates of the sponsor's reference bots, fitted to public duels between those bots.
 * They are NOT the sponsor's code, and may differ from it in moments nobody has observed.
 * Used by src/reference-check.ts only: never for tuning.
 */
export const estimates: { [name: string]: Bot } = {
  Marge: (m) => {
    const room = m.ceiling - UNIT_COST * m.size;
    if (m.size > m.capacity || room <= 0 || (m.order <= 22 && room / m.size < 2.2)) return "pass";
    return UNIT_COST * m.size + Math.max(1, Math.floor(room * 0.78));
  },
  Taktik: (m) => {
    const room = m.ceiling - UNIT_COST * m.size;
    const pace = m.capacity / ordersLeft(m);
    if (m.size > m.capacity || room <= 0 || (m.order <= 24 && room / m.size < 1.5 && pace < 1.35)) return "pass";
    return UNIT_COST * m.size + clamp(Math.round(room * (0.65 - 0.14 * pace)), 1, room);
  },
  /** Only a proxy: 15% passes, else any valid bid with equal chance. Its rolls are ours. */
  "Zufall-fix proxy": (m, { roll }) => {
    const room = m.ceiling - UNIT_COST * m.size;
    if (m.size > m.capacity || room <= 0 || roll < 0.15) return "pass";
    return UNIT_COST * m.size + 1 + Math.floor(((roll - 0.15) / 0.85) * room);
  },
};
