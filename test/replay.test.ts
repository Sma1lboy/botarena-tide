// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAPACITY, isValid, orderTape } from "../src/arena.ts";
import { estimates } from "../src/bots.ts";
import { parseReplay } from "../src/replay.ts";

/** A made-up duel in the public format, written without the arena so that the two can disagree. */
function sample() {
  const total: { [name: string]: number } = { Marge: 0, Taktik: 0 };
  const legs = [["Marge", "Taktik"], ["Taktik", "Marge"]].map((seats) => {
    const left = [CAPACITY, CAPACITY];
    const history = orderTape(1).map(({ size, ceiling }, i) => {
      const bids = seats.map((name, s) => {
        const moment = { order: i + 1, size, ceiling, capacity: left[s], seat: s + 1 };
        const move = estimates[name](moment, { roll: 0, rivalCapacity: 0 });
        return isValid(move, moment) ? move : null;
      });
      const winner = bids[0] !== null && (bids[1] === null || bids[0] <= bids[1]) ? 0 : 1;
      if (bids[winner] !== null) {
        left[winner] -= size;
        total[seats[winner]] += bids[winner] - 3 * size;
      }
      return { orderIndex: i + 1, units: size, ceiling, seat1Bid: bids[0], seat2Bid: bids[1], seat1CapAfter: left[0], seat2CapAfter: left[1] };
    });
    return { seat1: seats[0], seat2: seats[1], history };
  });
  return { seed: "s", botA: "Marge", botB: "Taktik", scoreA: total.Marge, scoreB: total.Taktik, legs };
}

test("a well-formed replay gives its tape, scores and moves", () => {
  const data = sample();
  const replay = parseReplay(JSON.stringify(data), "s", "Marge", "Taktik");
  assert.deepEqual(replay.tape, orderTape(1));
  assert.deepEqual(replay.scores, [data.scoreA, data.scoreB]);
  assert.equal(replay.observed.length, 120);
});

test("a replay that is not the expected duel is refused", () => {
  const faults: [RegExp, (data: ReturnType<typeof sample>) => void][] = [
    [/wrong seed/, (d) => (d.seed = "other")],
    [/wrong bots/, (d) => (d.botB = "Sprint")],
    [/not two legs/, (d) => d.legs.pop()],
    [/wrong seats/, (d) => d.legs.reverse()],
    [/not 30 orders/, (d) => d.legs[1].history.pop()],
    [/out of sequence/, (d) => d.legs[0].history.reverse()],
    [/out of range/, (d) => (d.legs[0].history[4].units = 6)],
    [/out of range/, (d) => (d.legs[1].history[4].ceiling = 7.5)],
    [/different orders/, (d) => (d.legs[1].history[29].ceiling = d.legs[0].history[29].ceiling === 28 ? 27 : 28)],
    // A pass is a null bid, so this row stays playable if a missing bid is mistaken for a pass.
    [/lacks/, (d) => Reflect.deleteProperty(d.legs[0].history.find((row) => row.seat1Bid === null)!, "seat1Bid")],
    [/lacks/, (d) => Reflect.deleteProperty(d.legs[1].history[0], "seat2Bid")],
    [/invalid bid/, (d) => (d.legs[0].history[0].seat1Bid = 99)],
    [/capacity/, (d) => (d.legs[0].history[3].seat1CapAfter += 1)],
    [/capacity/, (d) => (d.legs[0].history[29].seat1CapAfter += 1)],
    [/capacity/, (d) => (d.legs[1].history[29].seat2CapAfter -= 1)],
    [/scores/, (d) => (d.scoreA += 1)],
  ];
  for (const [message, spoil] of faults) {
    const data = sample();
    spoil(data);
    assert.throws(() => parseReplay(JSON.stringify(data), "s", "Marge", "Taktik"), message);
  }
});
