// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { test } from "node:test";
import { duel, isValid, match, orderTape, playLeg, type Bot } from "../src/arena.ts";
import { cousins, experts, nemesis, references, undercutter } from "../src/bots.ts";
import { decide } from "../src/strategy.ts";

const { floor, ceiling, random } = references;
const always = (bid: number): Bot => (m) => (isValid(bid, m) ? bid : "pass");

test("a seed fixes the tape and the result, and different seeds differ", () => {
  assert.deepEqual(orderTape(7), orderTape(7));
  assert.notDeepEqual(orderTape(7), orderTape(8));
  assert.deepEqual(duel(random, decide, 7), duel(random, decide, 7));
});

test("tapes hold 30 orders and reach every size and ceiling evenly", () => {
  const orders = Array.from({ length: 1000 }, (_, seed) => orderTape(seed)).flat();
  assert.equal(orders.length, 30_000);
  for (let size = 1; size <= 5; size++) {
    const n = orders.filter((o) => o.size === size).length;
    assert.ok(n > 5600 && n < 6400, `size ${size}: ${n}`);
  }
  assert.deepEqual([...new Set(orders.map((o) => o.ceiling))].sort((a, b) => a - b), Array.from({ length: 21 }, (_, i) => 8 + i));
});

test("the lowest bid wins, seat 1 wins ties, and profit is the bid minus 3 a unit", () => {
  const order = [{ size: 2, ceiling: 20 }];
  assert.deepEqual(playLeg(always(12), always(11), order, 1), [0, 5]);
  assert.deepEqual(playLeg(always(11), always(12), order, 1), [5, 0]);
  assert.deepEqual(playLeg(always(11), always(11), order, 1), [5, 0]);
  assert.deepEqual(playLeg(() => "pass", always(20), order, 1), [0, 14]);
});

test("a winner spends its capacity, and then the rival is alone", () => {
  const orders = Array.from({ length: 6 }, () => ({ size: 5, ceiling: 28 }));
  // The floor bot wins four orders at 16 and has 4 units left; the ceiling bot takes the rest.
  assert.deepEqual(playLeg(floor, ceiling, orders, 1), [4, 26]);
});

test("the arena rejects an invalid bid", () => {
  const order = [{ size: 2, ceiling: 20 }];
  for (const bid of [6, 21, 7.5, NaN]) assert.throws(() => playLeg(() => bid, floor, order, 1), /invalid bid/);
});

test("swapping seats makes a duel of equals an exact draw", () => {
  const { draws } = match(decide, decide, 1, 200);
  assert.equal(draws, 200);
  const [a, b] = duel(decide, floor, 5);
  assert.deepEqual(duel(floor, decide, 5), [b, a]);
});

test("every opponent only makes valid bids", () => {
  const bots = { ...references, ...experts, ...cousins(5, 10), undercutter: undercutter(decide), nemesis: nemesis(decide) };
  for (const bot of Object.values(bots)) match(bot, random, 1, 50); // an invalid bid would throw
});

test("the nemesis is the worst case: it beats Tide by more than any other bot", () => {
  const margin = (bot: Bot) => {
    const { mine, theirs } = match(decide, bot, 1, 300);
    return theirs - mine;
  };
  const worst = margin(nemesis(decide));
  for (const bot of [...Object.values({ ...references, ...experts }), undercutter(decide)]) assert.ok(margin(bot) < worst);
});

test("Tide clears 55% wins against every reference bot", () => {
  for (const [name, bot] of Object.entries(references)) assert.ok(match(decide, bot, 1, 300).wins > 165, name);
});
