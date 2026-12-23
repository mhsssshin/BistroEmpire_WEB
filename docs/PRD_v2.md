# PRD v2 — Sneaky Snack Truck (pivot from Bistro Empire v1.1)

Status: active spec from 2026-12-23 (D-011). PRD v1.1 stays as history; where this file is silent, v1.1 still applies
(economy formulas, stars, cards, missions, boost, offline, ads, CrazyGames rules).

## 1. Concept
An **unlicensed food truck** idle tycoon. The truck parks in a spot, cooks and sells street food on its own; the player
**manages** it: buys picnic tables and new dishes, hires and upgrades the crew to make everything faster, and — when the
police show up — taps **FLEE!** before they reach the truck. Five spots (venues) from a back alley to a skyline plaza;
every new spot brings more customers, faster arrivals and more take-away orders.

- **No character control.** There is no walking owner. The owner cooks inside the truck automatically.
- Owner's message (2026-12-23): automatic cooking and serving, upgrades raise speed, 2D cartoon characters, food truck,
  police raids you escape from.

## 2. Core loop
1. Customers walk in from the street and **queue at the order window** of the truck.
2. At the window they order one dish. **Dine-in** customers then walk to a free **picnic table** and wait; **take-away**
   customers step to a **pick-up spot** next to the window. Who is take-away: `spawn.takeawayShare` of the spot (rolled
   on arrival). A dine-in customer at the window with no free table waits there and holds the line (patience runs);
   a take-away customer with every pick-up spot taken waits too. That wait is the reason to buy tables, and it is what
   the "Need more tables" hint reports.
3. Cooking: the **owner** works one station at a time inside the truck (the one with the most open orders, else stocks
   ahead); each hired **Chef** owns a station and cooks faster (+30 % from level 0, −5 % time per cook level), ahead of
   demand until the output slots are full.
4. Delivery: **Runners** carry dishes from the hatch to dine-in tables and pick-up spots. Every spot starts with one
   runner (free); more are hired.
5. Payment: take-away customers pay at hand-over (cash goes straight to the wallet). Dine-in customers eat and leave a
   CashStack (+ tip chance) on the table; a **Cashier** collects it (walks over); with no cashier the stack is banked by
   itself after `table.autoClearSec`. A table with cash on it is not free.
6. Spend cash: **build pads** in the world are **tapped** to buy (instant, if the wallet covers the price): picnic tables,
   new dishes (stations), first hire of each role. Panels (UPGRADES / STAFF / CARDS / BOOST / SPOTS) as in v1.1.

## 3. Police raid (new)
- After the tutorial and the first `police.firstAfterSec`, a raid comes every `police.everySec` (seeded range).
- **Warning** (`police.warnSec`): siren, a police car rolls in from the street edge, a big **FLEE!** button on the HUD
  with a countdown.
- **Fled** (button pressed in time): the truck drives off for `police.awaySec` — no arrivals, current customers leave
  without penalty, cash on tables is banked; then the truck comes back to the same spot. Counts toward missions.
- **Busted** (warning ran out): a fine of `police.fineShare` of the wallet (capped at `police.fineCapSec` of income) and
  the truck is closed for `police.bustedSec`. Never more, never a lost save, never a lock.
- No raids while a panel/modal is open (the sim is paused), during an ad, in view-only visits or offline.

## 4. Upgrades focus on speed
- Dish level: price (as v1.1) and every 10 levels −10 % cook time is replaced by the v1.1 milestones (unchanged).
- Chef cook level: −5 % cook time per level (v1.1). Runner: speed +6 %/level and carry 1→5. Cashier: speed and settle.
- New in the STAFF panel copy: every upgrade states the speed it gives.

## 5. Art (D-011)
- **2D vector cartoon characters** from Kenney *Modular Characters* (CC0): customers mixed from skin/hair/face/shirt/
  pants parts; crew in uniforms (chef whites + hat, runner red cap, cashier visor, owner); police officer.
  Baked to one atlas by `scripts/art/build_chars2d.py` (walk / idle / sit / carry / cook frames).
- The truck, picnic tables and the police car are painted 2D art per spot (`scripts/art/`); dishes keep the
  rendered food icons (D-010).

## 6. Name
**Sneaky Snack Truck** (EN) / **몰래 푸드트럭** (KO). The save key stays `bistro_empire_save_v1` (internal only).

## 7. Out of scope for this pass
Multiple trucks on one screen (the owner floated it as "both"; v2 ships spot-to-spot progression first), new menus.
