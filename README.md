# botarena-tide

[![make.fun · u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![rank](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Sma1lboy/botarena-tide/rank.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![reward](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Sma1lboy/botarena-tide/reward.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)

Tide is a deterministic bidding strategy for the BotArena sealed-bid delivery duel, written for
make.fun's [Write a deterministic BotArena bidding strategy](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3) bounty. The repository also
holds the simulator, the opponents and the parameter search used to build it.

In a duel, two bots bid on 30 delivery orders. An order needs 1 to 5 units of capacity and has a
price ceiling of 8 to 28 points. Each bot has 24 units, and a unit costs 3 points. The lowest
valid bid wins, seat 1 wins ties, and the same orders are played twice with the seats swapped.

On 2,000 seeds that no tuning run used, Tide won 96.4% to 100% of its duels against each of ten
reference bots. All opponents are our own, and none is a copy of a sponsor's bot.

## Run it

Node.js 22.18 or later, nothing to install.

```sh
node --test                  # rules, determinism and simulator tests
node src/bench.ts            # the holdout tables below, about 5 seconds
node src/bench.ts 1 1000     # the same for other seeds: first seed, number of seeds
node src/tune.ts             # the parameter search, about 20 seconds

# the entry itself: reads <input>/<id>.in, writes <output>/<id>.out
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

Without those two variables, `main.ts` uses `/input` and `/output`.

## How Tide chooses a bid

`decide({ order, size, ceiling, capacity, seat })` in [`src/strategy.ts`](src/strategy.ts)
returns a whole number or `"pass"`. It keeps no state and uses no clock or randomness.

An average duel offers about 90 units of work and the two bots can carry 48, so each unit should
go to an order that pays well for it. Tide puts a price on capacity:

```text
unit price = 1.95 * (orders still to come / capacity left) ^ 0.82
reserve    = size * unit price                         (points above cost)
room       = ceiling - 3 * size
share      = 0.02 + 0.09 * (order / 30) ^ 4
bid        = 3 * size + round(reserve + share * (room - reserve)), at least cost + 1
```

- **Pass** if the order does not fit, if the ceiling is not above the cost, or if the room is
  smaller than the reserve. In the last case a later order should pay more for the same units.
- **Stay near the reserve.** Good rivals price their capacity too, so asking for much more loses
  the order.
- **Sell what is left.** The unit price falls to zero at order 30, so Tide bids on every last order
  it can serve. The share rises to 11% by then, because rivals have often run out of capacity.

Three examples with 24 units left: at order 1, size 1 and ceiling 28, Tide bids 6. At order 1, size
5 and ceiling 28, it bids 26. At order 30, that second order gets a bid of 16.

The seat does not change the bid. A tuned discount for seat 2 did no better on fresh
seeds than none, so it was left out.

## Results

Holdout run: seeds 2,000,001 to 2,002,000, two legs a seed. A duel is won by the higher profit
summed over both legs, and the win rate counts strict wins only. The means are points per two-leg
duel. The baseline column is our first version, which bids the middle of the room, against the same
opponent on the same seeds.

### Reference bots

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| floor | 2000 | 0 | 0 | 100.0% | 91.5 | 18.7 | 100.0% |
| volume | 1999 | 0 | 1 | 100.0% | 95.1 | 30.3 | 97.4% |
| plusFour | 1997 | 0 | 3 | 99.8% | 99.9 | 53.5 | 30.1% |
| midpoint | 1998 | 0 | 2 | 99.9% | 113.4 | 53.2 | 0.0% |
| margin | 1960 | 5 | 35 | 98.0% | 106.7 | 72.8 | 21.4% |
| ceiling | 1928 | 5 | 67 | 96.4% | 141.9 | 89.6 | 12.7% |
| tactician | 1977 | 4 | 19 | 98.8% | 108.7 | 66.0 | 20.9% |
| sharpTactician | 2000 | 0 | 0 | 100.0% | 95.4 | 46.9 | 1.4% |
| random | 2000 | 0 | 0 | 100.0% | 109.7 | 43.8 | 92.0% |
| lowRandom | 2000 | 0 | 0 | 100.0% | 98.3 | 30.8 | 97.7% |

`floor` and `volume` bid low to win many orders. `plusFour`, `midpoint`, `margin` and `ceiling`
protect their profit. The two tacticians pace their capacity against the orders left. The random
bots use seeded numbers.

### Experts

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| market | 1658 | 54 | 288 | 82.9% | 83.4 | 76.0 | 0.0% |
| marketGreedy | 1995 | 1 | 4 | 99.8% | 101.7 | 75.9 | 0.0% |
| loner | 1902 | 18 | 80 | 95.1% | 85.8 | 72.4 | 2.4% |
| sniper | 1997 | 0 | 3 | 99.8% | 101.7 | 69.0 | 1.7% |
| patient | 1996 | 2 | 2 | 99.8% | 124.9 | 81.7 | 0.9% |
| seer | 1111 | 57 | 832 | 55.5% | 79.6 | 77.9 | 1.1% |
| seerGreedy | 1641 | 35 | 324 | 82.0% | 99.6 | 87.4 | 0.0% |

`market` and `loner` compute the price at which expected demand uses up the capacity. `sniper`
saves itself for small orders and `patient` starts expensive. The two seers are told Tide's
true remaining capacity, which Tide never knows about them.

### Unseen cousins

These are 20 random shadow-price bots, drawn from a seed that was not used before the holdout run.
Tide's mean win rate is 88.0%. It loses to one of them, `cousin9`, with 43.3% wins and 51.6% losses.

<details><summary>All 20 cousins</summary>

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| cousin1 | 1764 | 21 | 215 | 88.2% | 119.1 | 93.3 | 0.0% |
| cousin2 | 1854 | 22 | 124 | 92.7% | 108.4 | 87.6 | 0.0% |
| cousin3 | 1566 | 60 | 374 | 78.3% | 88.6 | 78.6 | 0.4% |
| cousin4 | 1769 | 48 | 183 | 88.5% | 98.7 | 80.0 | 0.0% |
| cousin5 | 1984 | 3 | 13 | 99.2% | 103.2 | 78.1 | 0.0% |
| cousin6 | 1681 | 30 | 289 | 84.0% | 114.7 | 97.3 | 0.0% |
| cousin7 | 1966 | 6 | 28 | 98.3% | 108.5 | 73.7 | 0.0% |
| cousin8 | 1630 | 32 | 338 | 81.5% | 119.1 | 98.6 | 0.0% |
| cousin9 | 866 | 102 | 1032 | 43.3% | 76.6 | 78.3 | 0.0% |
| cousin10 | 1912 | 18 | 70 | 95.6% | 112.6 | 87.9 | 0.0% |
| cousin11 | 1913 | 4 | 83 | 95.7% | 123.1 | 82.7 | 0.1% |
| cousin12 | 1945 | 13 | 42 | 97.3% | 92.4 | 71.8 | 0.1% |
| cousin13 | 1945 | 3 | 52 | 97.3% | 124.6 | 73.4 | 0.2% |
| cousin14 | 1660 | 23 | 317 | 83.0% | 132.3 | 102.8 | 2.1% |
| cousin15 | 1806 | 21 | 173 | 90.3% | 119.6 | 90.8 | 0.0% |
| cousin16 | 1657 | 16 | 327 | 82.8% | 127.2 | 101.3 | 0.1% |
| cousin17 | 1594 | 49 | 357 | 79.7% | 93.9 | 78.4 | 0.1% |
| cousin18 | 1968 | 6 | 26 | 98.4% | 97.7 | 74.0 | 0.3% |
| cousin19 | 1835 | 21 | 144 | 91.8% | 108.9 | 86.5 | 0.0% |
| cousin20 | 1882 | 8 | 110 | 94.1% | 140.0 | 72.8 | 14.3% |

</details>

### Bots built against this source code

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| undercutter | 509 | 109 | 1382 | 25.4% | 71.8 | 76.0 | 0.6% |
| hunter | 217 | 89 | 1694 | 10.8% | 76.4 | 81.5 | 0.0% |
| nemesis | 65 | 7 | 1928 | 3.3% | 82.3 | 110.6 | 0.0% |

Tide loses to a rival that has read its code. `undercutter` runs Tide's own rule and bids one point
less. `hunter` is the same formula with parameters searched to beat Tide. `nemesis` knows both
capacities and Tide's next bid, and solves the exact best response by backward induction, so it
shows about how bad things can get. We found no way around this: each time we retuned against an
attacker, the next search found a new one, and these won between 75% and 91% of duels (draws
counted as half).

## How we got there

Every version below played the same 41 development opponents (references, experts and 24 cousins)
on seeds 50,001 to 50,500. The figures are strict win rates.

| Version | Mean | Lowest | Opponents it wins under 50% against |
|---|--:|--:|--:|
| Middle of the room | 12.3% | 0.0% | 37 |
| Shadow price, tuned on the references only | 88.1% | 17.0% | 3 |
| Solved game with a guess of the rival's capacity, untuned | 51.0% | 1.4% | 21 |
| The same, tuned | 84.5% | 19.2% | 3 |
| Shadow price, tuned on all 41 (round 0) | 94.4% | 65.6% | 0 |
| The same, with an attacker added to the pool (round 1) | 91.2% | 54.6% | 0 |
| **Shipped** | **93.7%** | **61.0%** | **0** |

- The middle-of-the-room bot lost even to a bot that always bids the ceiling. It spent its capacity on thin
  orders early and left the rest of the duel to its rival.
- The solved game computes the price at which winning and losing an order are worth the same to
  both sides, assuming both capacities are visible. Tide has to guess the rival's. Our reading, not
  tested separately, is that it waited too often for a rival to run dry. That version is in commit `2adc299`.
- We also tried a dynamic program over our own capacity with an estimated distribution of rival bids.
  It reached 87% (draws counted as half). It is not in the repository.
- Extra parameters for size, seat, marginal capacity and the number of orders left did not help on
  fresh seeds, so they were removed.
- The shipped values are a hand-picked midpoint, rounded, between round 0 and the round 1 of an
  earlier search that used a slightly different attacker. `src/tune.ts` reproduces rounds 0 and 1
  of the table, not that choice. We chose the midpoint because its lowest win rate on 40 further
  cousins was 79%, against 55% for round 0 (draws counted as half). That check used seeds 90,001 to
  90,600, so those seeds are development data too.

## Assumptions

- Sizes 1 to 5 and ceilings 8 to 28 are drawn uniformly and independently. The brief gives the
  ranges but not the distribution.
- Profit is the winning bid minus 3 points a unit. Unused capacity is worth nothing.
- Bots do not see each other's bids. Random bots draw fresh seeded numbers in each leg.
- make.fun checks that bids are valid and repeatable. It does not rank strategies by strength, so
  the win rates here are our own measurements.

## Tests

`node --test` checks all 157,500 combinations of order, size, ceiling, capacity and seat for a valid
bid or a pass. It also runs `main.ts` twice on 5,834 lines from another working directory and compares the bytes,
and it covers the simulator's tie, capacity, profit, seat-swap and seed rules.

## License

[MIT](LICENSE)
