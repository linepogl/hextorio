# Incremental Hex-Automation Factory: Functional Specifications

This document serves as the **Functional Specification Guide** for the game. It describes the player experience, game mechanics, economy loops, and automation behavior from a game design perspective, completely free of codebase or programming implementation details.

---

## 1. Game Overview & Starter State

The game is an automation-focused incremental strategy game played on a grid of hexagon tiles. The goal is to build automated production lines that generate, transport, warehouse, and process items to earn **Energy**, which is then reinvested into expanding and upgrading the factory.

### The Starter State

When a new game begins, the player starts with the following setup:

* **Energy Balance:** ⚡ 0 Energy.
* **The Central Tile (0,0):** Features a pre-built, complimentary **Level 1 Generator**.
* **Initial Direction:** The starter generator is automatically aligned to point straight **Right (East)**.
* **First Steps:** The starter generator immediately begins a automated production cycle, creating raw materials for the player to manually harvest or route into automation loops.

---

## 2. Core Player Interactions

Players interact with the factory floor through three primary actions: manual harvesting, selecting cells to open context menus, and adjusting machine states.

### Manual Harvesting

Before automation loops are built, players can manually intervene to gather capital.

* Clicking directly on any resource ball resting on the board instantly harvests it.
* The item is removed from the grid, and its full energy value is immediately credited to the player's account.

### The Context Menu Tray

Clicking on a hexagon tile selects it, highlights it with a pulsing ring, and slides open a context menu at the bottom of the screen. Clicking an empty area closes the tray and deselects the tile. The tray changes dynamically based on what is selected:

* **When selecting an Unoccupied Tile:** Displays the Shop Menu containing all available machine blueprints along with their respective energy costs.
* **When selecting a Tile Under Construction:** Hides the shop and reveals a progress indicator along with a **Cancel Construction** button.
* **When selecting an Operational Machine:** Displays the machine's name, current status/level, rotation arrows, custom configurations (like recipe settings), and a **Demolish** button.

---

## 3. The Unified Financial & Demolition Policies

The game features a strict economic loop with a 100% refund policy, allowing players to redesign and refactor their layout configurations without losing built capital.

### Construction Investments

Building a structure requires paying its capital cost upfront. If the player doesn't have enough energy, the build action is blocked, and the energy display briefly flashes red as feedback.

### Demolition & Incineration Refunds

Clicking **⚠️ Demolish** on an operational factory instantly clears the tile and resets it to an empty state. Demolishing a factory triggers a financial payout that bundles the structure's original cost with the value of any items caught inside it:

$$\text{Total Energy Gained} = \text{Original Cost of the Machine} + \sum (\text{Value of each Item resting on the Tile})$$

Upon demolition, a floating text indicator (e.g., `+101`) floats upwards from the hex tile to visually display the total energy returned to the player.

---

## 4. Machine Catalog & Mechanical Behaviors

### I. Empty Space / Scaffolding

* **Base Cost:** 0 Energy
* **Functional Behavior:** Represents clear land. It does nothing until a player chooses a blueprint from the shop to start a **Time-Invested Construction Phase**.
* **The Blueprint Phase:** Building a factory takes exactly **5 simulation ticks** (5 seconds). During this phase, the hex tile changes into an industrial amber-and-slate diagonal hazard stripe pattern, and a progress bar loads in its center.
* **Cancellation:** Players can cancel a build at any point. Doing so instantly removes the hazard stripes, removes the loading bar, and refunds 100% of the building's cost to the player's balance.

### II. Generator

* **Base Cost:** 1000 Energy
* **Functional Behavior:** The foundation of the factory floor. It automatically creates Level-0 resource balls out of thin air.
* **The Progression Upgrade Matrix:** The generator can be upgraded up to Level 5 directly from its context menu. Upgrading reduces the number of seconds required to spawn an item:

| Machine Tier | Spawning Frequency | Upgrade Cost | Visual Indicator |
| --- | --- | --- | --- |
| **Level 1** | 1 item every 5 seconds | Base Blueprint | ★ |
| **Level 2** | 1 item every 4 seconds | 20 Energy | ★★ |
| **Level 3** | 1 item every 3 seconds | 50 Energy | ★★★ |
| **Level 4** | 1 item every 2 seconds | 400 Energy | ★★★★ |
| **Level 5** | 1 item every 1 second | 2500 Energy | ★★★★★ |

* **Discreet Level Display:** A set of tiny, mint-green stars sits quietly along the bottom edge of the generator hex, matching its machine tier without cluttering the visual layout.
* **Backpressure Lock:** A generator can only hold **1 item** on its platform. If an item is resting on top of it (because a conveyor line is full or blocked), the generator's internal clock automatically resets to 0 and pauses production until the space is cleared.

### III. Conveyor Belt

* **Base Cost:** 100 Energy
* **Functional Behavior:** The core logistical pipeline of the factory. A belt can hold exactly **1 item** at a time. Every second, it attempts to shift its item forward to the neighboring tile it is currently pointing toward.

### IV. Buffer Warehouse

* **Base Cost:** 500 Energy
* **Functional Behavior:** A high-capacity storage repository used to manage overflowing logistics lanes or stockpile materials. A buffer can hold up to **19 items** simultaneously. It collects incoming items and systematically passes them downstream on every tick, operating on a First-In, First-Out (FIFO) queue system.

### V. Incinerator

* **Base Cost:** 500 Energy
* **Functional Behavior:** An automated furnace that eliminates items. It has infinite capacity and accepts any number of items feeding into it. On every simulation second, it destroys all items resting on its platform and immediately deposits their value directly into the player's energy balance. When an item is destroyed, a visual volcanic flame ring expands outwards and fades away.

### VI. Reactor

* **Base Cost:** 10,000 Energy
* **Functional Behavior:** An advanced refinery that fuses items into higher tiers. It can hold a maximum of **2 items** at a time.
* **Fusion Recipe:** When configured to its core processing recipe, the reactor checks its inventory. If it holds exactly **two items of matching levels** (e.g., two level-0 balls), it consumes both items simultaneously and refines them into a single upgraded item of the next tier (e.g., one level-1 ball).

---

## 5. Item Tier Values

Items are rendered as colored spheres on the board. Upgrading items increases their energy value exponentially:

* **Level 0 (Base Item):** Worth **1 Energy**. Colored light grey.
* **Level 1 (Refined Item):** Worth **10 Energy**. Colored frost blue.
* **Level 2 (High-Tier Item):** Worth **100 Energy**. Colored deep purple.

---

## 6. Traffic, Merging, & Anti-Jam Logistics

To keep items moving predictably across complex factory grids, the simulation follows three strict traffic rules:

1. **Junction Merge Arbitration (Round-Robin):** When multiple conveyor paths converge and attempt to push items into a single tile at the exact same second, the game triggers deterministic arbitration. The incoming paths take turns feeding items into the junction, preventing item overlapping or item loss.
2. **Backpressure Propagation:** If a downstream machine or conveyor belt is full, items upstream automatically stop moving and form a static tailback queue, smoothly resuming their travel the exact second space opens up down the line.
3. **Deadlock Resolution:** If conveyor belts are arranged in a closed circular loop where every single space is completely occupied by an item, a traditional traffic jam occurs because no single item has an empty space to move into. The game actively checks for these circular structures; if a closed loop is full, it opens up the movement paths across the entire perimeter simultaneously, allowing the entire ring of items to rotate smoothly in unison.