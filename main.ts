// SPDX-License-Identifier: MIT
//
// Tide: a deterministic bidding strategy for the BotArena sealed-bid delivery duel.
//
// How a bid is chosen (src/strategy.ts):
//   1. Give capacity a shadow price: 1.95 * (orders still to come / capacity left) ^ 0.82
//      points a unit. It is high while good orders are still to come and zero at order 30.
//   2. The reserve is the cost (3 a unit) plus that price for the order's size.
//      If the ceiling is below the reserve, or no valid bid exists, pass.
//   3. Otherwise bid the reserve plus a small share of the room left under the ceiling,
//      2% at the start and 11% at order 30, when rivals have often run out of capacity.
// The answer depends on the five numbers of the line alone: no state, clock or randomness.
//
// This file only reads <input>/<id>.in and writes <output>/<id>.out.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decide } from "./src/strategy.ts";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

for (const file of readdirSync(inputDir).filter((name) => name.endsWith(".in"))) {
  const [count, ...lines] = readFileSync(join(inputDir, file), "utf8").split("\n");
  const answers = lines.slice(0, Number(count)).map((line) => {
    const [order, size, ceiling, capacity, seat] = line.split(" ").map(Number);
    return decide({ order, size, ceiling, capacity, seat });
  });
  writeFileSync(join(outputDir, file.replace(/\.in$/, ".out")), answers.join("\n") + "\n");
}
