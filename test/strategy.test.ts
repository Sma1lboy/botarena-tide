// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { type Moment } from "../src/arena.ts";
import { decide } from "../src/strategy.ts";

const moments: Moment[] = [];
for (let order = 1; order <= 30; order++)
  for (let size = 1; size <= 5; size++)
    for (let ceiling = 8; ceiling <= 28; ceiling++)
      for (let capacity = 0; capacity <= 24; capacity++)
        for (const seat of [1, 2]) moments.push({ order, size, ceiling, capacity, seat });

test("all 157,500 states get a pass or a valid whole bid", () => {
  assert.equal(moments.length, 157_500);
  let bids = 0;
  for (const m of moments) {
    const move = decide(m);
    if (move === "pass") continue;
    bids++;
    // Written out here on purpose, so that the arena's own check is not trusted.
    const ok = Number.isInteger(move) && move > 3 * m.size && move <= m.ceiling && m.size <= m.capacity;
    assert.ok(ok, `${move} at ${JSON.stringify(m)}`);
  }
  assert.ok(bids > 40_000, `only ${bids} bids`);
});

test("the answer depends on the moment alone, in any order of asking", () => {
  const forward = moments.map((m) => decide(m));
  const backward = moments.toReversed().map((m) => decide(m)).reverse();
  assert.deepEqual(forward, backward);
});

test("more capacity never raises the reserve, and the last order is always served", () => {
  for (const m of moments) {
    if (m.capacity < 24 && decide(m) !== "pass") assert.notEqual(decide({ ...m, capacity: m.capacity + 1 }), "pass");
    if (m.order === 30 && m.size <= m.capacity && m.ceiling > 3 * m.size) assert.notEqual(decide(m), "pass");
  }
});

/** Runs main.ts as the grader does, in fresh directories and with a foreign working directory. */
function run(input: string): Buffer {
  const root = mkdtempSync(join(tmpdir(), "tide-"));
  const [inputDir, outputDir] = [join(root, "input"), join(root, "output")];
  mkdirSync(inputDir);
  mkdirSync(outputDir);
  writeFileSync(join(inputDir, "case.in"), input);
  const result = spawnSync(process.execPath, [resolve(import.meta.dirname, "../main.ts")], {
    cwd: root,
    env: { ...process.env, MAKEFUN_INPUT_DIR: inputDir, MAKEFUN_OUTPUT_DIR: outputDir },
  });
  assert.equal(result.status, 0, result.stderr.toString());
  return readFileSync(join(outputDir, "case.out"));
}

test("main.ts answers every line, and two runs write the same bytes", () => {
  const some = moments.filter((_, i) => i % 27 === 0); // 5,834 lines, near the 6,000 limit
  const lines = some.map((m) => `${m.order} ${m.size} ${m.ceiling} ${m.capacity} ${m.seat}\n`);
  const input = `${some.length}\n${lines.join("")}`;
  const first = run(input);
  assert.equal(first.toString(), some.map((m) => `${decide(m)}\n`).join(""));
  assert.ok(first.equals(run(input)));
});

test("main.ts handles a single moment with exactly one valid bid", () => {
  assert.equal(run("1\n30 3 10 3 2\n").toString(), "10\n");
});
