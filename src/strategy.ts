// SPDX-License-Identifier: MIT
import { UNIT_COST, type Moment, type Move } from "./arena.ts";

/** v0 baseline: bid the middle of the room between cost and ceiling. */
export function decide({ size, ceiling, capacity }: Moment): Move {
  const cost = UNIT_COST * size;
  if (size > capacity || ceiling <= cost) return "pass";
  return cost + 1 + Math.floor((ceiling - cost - 1) / 2);
}
