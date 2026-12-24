// SPDX-License-Identifier: MIT
import { CAPACITY, ORDERS, UNIT_COST, type Moment, type Move } from "./arena.ts";

export const tuned = {
  slow: 1.0, // units a quiet market sells per order, both bots together
  fast: 2.2, // the same for a busy market
  spread: 0.4, // how far into the room above indifference a rival's bid may reach
};
const SCENARIOS = 7; // market speeds considered, evenly spaced from slow to fast

const at = (order: number, mine: number, theirs: number) => (order * 25 + mine) * 25 + theirs;

/** The three ways an order can end for us, as future profit difference (ours minus theirs). */
function outlook(value: Float64Array, order: number, size: number, mine: number, theirs: number) {
  const idle = value[at(order + 1, mine, theirs)];
  const won = mine >= size ? value[at(order + 1, mine - size, theirs)] : -Infinity;
  const lost = theirs >= size ? value[at(order + 1, mine, theirs - size)] : Infinity;
  return { idle, won, lost };
}

/**
 * value[order, mine, theirs]: expected profit difference from this order to the end when both
 * bots know both capacities and play the zero-sum game well. Solved from the last order back.
 */
function solve(): Float64Array {
  const value = new Float64Array(at(ORDERS + 2, 0, 0));
  for (let order = ORDERS; order >= 1; order--)
    for (let mine = 0; mine <= CAPACITY; mine++)
      for (let theirs = 0; theirs < mine; theirs++) {
        let total = 0;
        for (let size = 1; size <= 5; size++) {
          const { idle, won, lost } = outlook(value, order, size, mine, theirs);
          const even = (lost - won) / 2; // markup at which winning and losing are worth the same
          for (let ceiling = 8; ceiling <= 28; ceiling++) {
            const room = ceiling - UNIT_COST * size;
            if (room <= 0) total += idle;
            else if (even <= room) total += even >= 1 ? won + even : (won + lost) / 2;
            else total += Math.min(lost - room, Math.max(won + room, idle));
          }
        }
        value[at(order, mine, theirs)] = total / 105;
        value[at(order, theirs, mine)] = -total / 105; // the game is symmetric
      }
  return value;
}
const value = solve();

export function decideWith(p: typeof tuned, { order, size, ceiling, capacity, seat }: Moment): Move {
  const room = ceiling - UNIT_COST * size;
  if (size > capacity || room <= 0) return "pass";

  // gain[m]: total worth, over all scenarios, of bidding a markup of m; gain[0] is a pass.
  const gain = new Float64Array(room + 1);
  for (let i = 0; i < SCENARIOS; i++) {
    // What the market has absorbed and we did not sell, the rival did.
    const flow = p.slow + ((p.fast - p.slow) * i) / (SCENARIOS - 1);
    const rivalSold = flow * (order - 1) - (CAPACITY - capacity);
    const theirs = Math.min(CAPACITY, Math.max(0, Math.round(CAPACITY - rivalSold)));
    const { idle, won, lost } = outlook(value, order, size, capacity, theirs);
    const even = (lost - won) / 2;
    if (even > room) {
      // The rival cannot serve this order, or would rather save its capacity.
      gain[0] += idle;
      for (let markup = 1; markup <= room; markup++) gain[markup] += markup + won;
      continue;
    }
    // Otherwise its markup is taken as uniform on the whole numbers low..high.
    const low = Math.max(1, Math.floor(even));
    const high = Math.floor(low + p.spread * (room - low));
    for (let rival = low; rival <= high; rival++) {
      const weight = 1 / (high - low + 1);
      for (let markup = 0; markup <= room; markup++) {
        const win = markup > 0 && (markup < rival || (markup === rival && seat === 1));
        gain[markup] += weight * (win ? markup + won : lost - rival);
      }
    }
  }
  let best = 0;
  for (let markup = 1; markup <= room; markup++) if (gain[markup] > gain[best]) best = markup;
  return best === 0 ? "pass" : UNIT_COST * size + best;
}

/** The entry's strategy: a pure function of the visible moment and nothing else. */
export function decide(moment: Moment): Move {
  return decideWith(tuned, moment);
}
