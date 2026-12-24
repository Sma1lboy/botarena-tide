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

On 2,000 seeds that no tuning run used, Tide won 96.40% to 100.00% of its duels against each of
ten reference bots that we wrote. We also played it on the sponsor's 20 published order tapes
against [estimates of the sponsor's bots](#check-on-the-sponsors-20-tapes). It has not played the
sponsor's own bots.

Winning duels does not win the bounty. make.fun tests whether bids are valid and repeatable, and
ranks the first entry that passes every test. The win rates here are our own offline strength checks.

## Run it

Node.js 22.18 or later, nothing to install.

```sh
node --test                  # rules, determinism and simulator tests
node src/bench.ts            # the holdout tables below, about 5 seconds
node src/bench.ts 1 1000     # the same for other seeds: first seed, number of seeds
node src/tune.ts             # the parameter search, about 20 seconds
node src/reference-check.ts /path/to/replays   # optional, see "Check on the sponsor's 20 tapes"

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

Here are three examples with 24 units left. At order 1, size 1 and ceiling 28, Tide bids 6. At order 1, size
5 and ceiling 28, it bids 26. At order 30, that second order gets a bid of 16.

The seat does not change the bid. A tuned discount for seat 2 did no better on fresh
seeds than none, so it was left out.

## Results

Run with `node src/bench.ts`: seeds 2,000,001 to 2,002,000, two legs a seed. A win is a strictly
higher profit summed over both legs. "Before" is our first version, which bids the middle of the
room, on the same seeds against the same opponents.

| Opponents | Bots | Mean before | Mean after | Lowest before | Lowest after |
|---|--:|--:|--:|--:|--:|
| Reference bots | 10 | 47.34% | 99.30% | 0.00% | 96.40% |
| Experts | 7 | 0.87% | 87.86% | 0.00% | 55.55% |
| Unseen cousins | 20 | 0.90% | 87.99% | 0.00% | 43.30% |
| Stress: built against our source | 3 | 0.18% | 13.18% | 0.00% | 3.25% |

The first three rows measure strength. The last row is a stress test against bots built to beat
Tide, so its "before" figures mean little. All of these opponents are our own.

In the tables below, the means are points per two-leg duel and "baseline" is the "before" version.

### Reference bots

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| floor | 2000 | 0 | 0 | 100.00% | 91.5 | 18.7 | 99.95% |
| volume | 1999 | 0 | 1 | 99.95% | 95.1 | 30.3 | 97.40% |
| plusFour | 1997 | 0 | 3 | 99.85% | 99.9 | 53.5 | 30.15% |
| midpoint | 1998 | 0 | 2 | 99.90% | 113.4 | 53.2 | 0.00% |
| margin | 1960 | 5 | 35 | 98.00% | 106.7 | 72.8 | 21.35% |
| ceiling | 1928 | 5 | 67 | 96.40% | 141.9 | 89.6 | 12.65% |
| tactician | 1977 | 4 | 19 | 98.85% | 108.7 | 66.0 | 20.90% |
| sharpTactician | 2000 | 0 | 0 | 100.00% | 95.4 | 46.9 | 1.40% |
| random | 2000 | 0 | 0 | 100.00% | 109.7 | 43.8 | 92.00% |
| lowRandom | 2000 | 0 | 0 | 100.00% | 98.3 | 30.8 | 97.65% |

`floor` and `volume` bid low to win many orders. `plusFour`, `midpoint`, `margin` and `ceiling`
protect their profit. The two tacticians pace their capacity against the orders left. The random
bots use seeded numbers.

### Experts

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| market | 1658 | 54 | 288 | 82.90% | 83.4 | 76.0 | 0.00% |
| marketGreedy | 1995 | 1 | 4 | 99.75% | 101.7 | 75.9 | 0.00% |
| loner | 1902 | 18 | 80 | 95.10% | 85.8 | 72.4 | 2.35% |
| sniper | 1997 | 0 | 3 | 99.85% | 101.7 | 69.0 | 1.70% |
| patient | 1996 | 2 | 2 | 99.80% | 124.9 | 81.7 | 0.95% |
| seer | 1111 | 57 | 832 | 55.55% | 79.6 | 77.9 | 1.10% |
| seerGreedy | 1641 | 35 | 324 | 82.05% | 99.6 | 87.4 | 0.00% |

`market` and `loner` compute the price at which expected demand uses up the capacity. `sniper`
saves itself for small orders and `patient` starts expensive. The two seers are told Tide's
true remaining capacity, which Tide never knows about them.

### Unseen cousins

These are 20 random shadow-price bots, drawn from a seed that was not used before the holdout run.
Tide loses to one of them, `cousin9`, with 43.30% wins and 51.60% losses.

<details><summary>All 20 cousins</summary>

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| cousin1 | 1764 | 21 | 215 | 88.20% | 119.1 | 93.3 | 0.00% |
| cousin2 | 1854 | 22 | 124 | 92.70% | 108.4 | 87.6 | 0.00% |
| cousin3 | 1566 | 60 | 374 | 78.30% | 88.6 | 78.6 | 0.40% |
| cousin4 | 1769 | 48 | 183 | 88.45% | 98.7 | 80.0 | 0.00% |
| cousin5 | 1984 | 3 | 13 | 99.20% | 103.2 | 78.1 | 0.00% |
| cousin6 | 1681 | 30 | 289 | 84.05% | 114.7 | 97.3 | 0.00% |
| cousin7 | 1966 | 6 | 28 | 98.30% | 108.5 | 73.7 | 0.00% |
| cousin8 | 1630 | 32 | 338 | 81.50% | 119.1 | 98.6 | 0.00% |
| cousin9 | 866 | 102 | 1032 | 43.30% | 76.6 | 78.3 | 0.00% |
| cousin10 | 1912 | 18 | 70 | 95.60% | 112.6 | 87.9 | 0.00% |
| cousin11 | 1913 | 4 | 83 | 95.65% | 123.1 | 82.7 | 0.10% |
| cousin12 | 1945 | 13 | 42 | 97.25% | 92.4 | 71.8 | 0.15% |
| cousin13 | 1945 | 3 | 52 | 97.25% | 124.6 | 73.4 | 0.20% |
| cousin14 | 1660 | 23 | 317 | 83.00% | 132.3 | 102.8 | 2.15% |
| cousin15 | 1806 | 21 | 173 | 90.30% | 119.6 | 90.8 | 0.00% |
| cousin16 | 1657 | 16 | 327 | 82.85% | 127.2 | 101.3 | 0.10% |
| cousin17 | 1594 | 49 | 357 | 79.70% | 93.9 | 78.4 | 0.15% |
| cousin18 | 1968 | 6 | 26 | 98.40% | 97.7 | 74.0 | 0.30% |
| cousin19 | 1835 | 21 | 144 | 91.75% | 108.9 | 86.5 | 0.00% |
| cousin20 | 1882 | 8 | 110 | 94.10% | 140.0 | 72.8 | 14.35% |

</details>

### Stress test: bots built against this source code

| Opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| undercutter | 509 | 109 | 1382 | 25.45% | 71.8 | 76.0 | 0.55% |
| hunter | 217 | 89 | 1694 | 10.85% | 76.4 | 81.5 | 0.00% |
| nemesis | 65 | 7 | 1928 | 3.25% | 82.3 | 110.6 | 0.00% |

Tide loses to a rival that has read its code. `undercutter` runs Tide's own rule and bids one point
less. `hunter` is the same formula with parameters searched to beat Tide. `nemesis` knows both
capacities and Tide's next bid, and solves the exact best response by backward induction, so it
shows about how bad things can get. We found no way around this. Each time we retuned against an
attacker, the next search found a new one, and these won between 75% and 91% of duels (draws
counted as half).

## Check on the sponsor's 20 tapes

The bounty's sponsor publishes its [rules and seed list](https://freigeist-bounties.167-235-18-238.sslip.io/api/bounties/1),
free to read. The list holds 20 seeds, `ba-bounty-0001` to `ba-bounty-0020`. The sponsor also
publishes duels between its own reference bots on them. This optional check plays the shipped
`decide()` on those 20 order tapes. The contest's grading does not use it.

The strategy and its parameters were frozen in commit `c9b9664`, before the agent that built Tide
received these replays. Nothing was tuned on these tapes.

**The opponents are estimates, not the sponsor's bots.** Their rules were fitted to public duels
between the reference bots, including these 20, and are written out as `estimates` in
[`src/bots.ts`](src/bots.ts).

- `Marge` and `Taktik` make the recorded move at every moment we could compare where a valid bid
  existed. That is 946 of 946 and 507 of 507 on the 20 tapes, and 278 of 278 and 387 of 387 in 12
  other duels that were not used for fitting. Playing the two against each other in our simulator gives
  both published totals in all 20 duels. They may still differ in moments that no duel has shown.
- `Zufall-fix proxy` is only a stand-in. The public duels show 205 passes in 1,370 moments with a
  valid bid, so the proxy passes 15% of the time and otherwise picks any valid bid with equal
  chance. Its random numbers are ours, not the sponsor's.

Each opponent played one two-leg duel per tape. The last row pools all 60 duels.

| Estimated opponent | Duels | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Marge | 20 | 17 | 0 | 3 | 85.00% | 116.60 | 86.75 | 5.00% |
| Taktik | 20 | 20 | 0 | 0 | 100.00% | 97.50 | 64.65 | 40.00% |
| Zufall-fix proxy | 20 | 20 | 0 | 0 | 100.00% | 107.30 | 44.65 | 80.00% |
| All three | 60 | 57 | 0 | 3 | 95.00% | 107.13 | 65.35 | 41.67% |

Our unofficial goal was to win 55% of duels against each estimate, and Tide did. Twenty duels is a
small sample, so we ran two larger ones. On the same 20 tapes, with 100 different random streams for
the proxy, Tide won all 2,000 duels. On the 2,000 generated holdout tapes, the results against the
three estimates were as follows.

| Estimated opponent | W | D | L | Win rate | Tide mean | Opponent mean | Baseline win rate |
|---|--:|--:|--:|--:|--:|--:|--:|
| Marge | 1834 | 20 | 146 | 91.70% | 120.79 | 89.46 | 10.10% |
| Taktik | 1988 | 2 | 10 | 99.40% | 102.55 | 64.74 | 39.10% |
| Zufall-fix proxy | 2000 | 0 | 0 | 100.00% | 113.48 | 48.39 | 81.35% |

These figures say how Tide does against the estimates. They do not show that it beats the sponsor's
bots.

<details><summary>Points in each of the 60 duels, Tide : opponent</summary>

| Tape | Marge | Taktik | Zufall-fix proxy |
|---|--:|--:|--:|
| ba-bounty-0001 | 128 : 113 | 132 : 72 | 132 : 58 |
| ba-bounty-0002 | 141 : 89 | 112 : 63 | 115 : 43 |
| ba-bounty-0003 | 144 : 140 | 108 : 96 | 116 : 39 |
| ba-bounty-0004 | 94 : 39 | 68 : 40 | 89 : 37 |
| ba-bounty-0005 | 113 : 119 | 105 : 76 | 107 : 54 |
| ba-bounty-0006 | 96 : 46 | 76 : 51 | 77 : 43 |
| ba-bounty-0007 | 126 : 86 | 99 : 53 | 116 : 50 |
| ba-bounty-0008 | 137 : 116 | 112 : 90 | 139 : 33 |
| ba-bounty-0009 | 99 : 113 | 80 : 56 | 103 : 34 |
| ba-bounty-0010 | 117 : 104 | 111 : 76 | 106 : 51 |
| ba-bounty-0011 | 120 : 136 | 110 : 64 | 126 : 60 |
| ba-bounty-0012 | 137 : 91 | 105 : 79 | 104 : 49 |
| ba-bounty-0013 | 101 : 41 | 62 : 45 | 98 : 39 |
| ba-bounty-0014 | 90 : 27 | 71 : 37 | 75 : 27 |
| ba-bounty-0015 | 128 : 118 | 109 : 80 | 129 : 42 |
| ba-bounty-0016 | 128 : 98 | 110 : 84 | 118 : 52 |
| ba-bounty-0017 | 124 : 72 | 101 : 65 | 107 : 37 |
| ba-bounty-0018 | 97 : 73 | 79 : 63 | 85 : 56 |
| ba-bounty-0019 | 102 : 68 | 94 : 58 | 95 : 50 |
| ba-bounty-0020 | 110 : 46 | 106 : 45 | 109 : 39 |

</details>

### Run the check yourself

The code never uses the network, and the replay files are not in this repository. Download the 20
files with public GET requests, then pass the folder:

```sh
site=https://freigeist-bounties.167-235-18-238.sslip.io
mkdir -p replays
for n in $(seq -w 1 20); do
  seed="ba-bounty-00$n"
  curl -fsS "$site/api/arena/duel?botA=Marge&botB=Taktik&seed=$seed" -o "replays/$seed-Marge-Taktik.json"
done
node src/reference-check.ts replays
```

The check stops if a file is missing, holds another seed or other bots, or does not have two legs of
the same 30 valid orders. It also replays the recorded bids and stops if a bid breaks the rules or
the capacities or final scores do not add up. Other files in the folder are ignored.

The 12 other duels are optional. To include them, pass their folder as a second argument; all 12 are
then required and checked in the same way. Their seeds are
`tide-holdout-01` to `tide-holdout-12`, with `botA=Taktik` and `botB=Sprint` for odd numbers or
`botB=Marge` for even ones, saved as for example `tide-holdout-01-Taktik-Sprint.json`.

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

- Sizes 1 to 5 and ceilings 8 to 28 are drawn uniformly and independently. The brief gives only the
  ranges. The sponsor's 20 tapes are consistent with this. Over their 600 orders, the mean ceiling is
  between 17.7 and 18.0 for every size.
- Profit is the winning bid minus 3 points a unit. Unused capacity is worth nothing.
- Bots do not see each other's bids. Random bots draw fresh seeded numbers in each leg.

## Tests

`node --test` checks all 157,500 combinations of order, size, ceiling, capacity and seat for a valid
bid or a pass. It also runs `main.ts` twice on 5,834 lines from another working directory and compares the bytes,
and it covers the simulator's tie, capacity, profit, seat-swap and seed rules and the estimates'
written rules. Made-up replays with one fault each check that bad files are refused. The tests do not
need the sponsor's files.

## License

[MIT](LICENSE)
