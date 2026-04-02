# Design Decisions

## 1) Runtime Architecture

- Decision: Browser frontend + Python backend using FastAPI.
- Reason: You asked for a removable admin page/endpoint and lightweight drag/right-click gameplay, which is straightforward in a web UI with clean route-level control.
- Consequence: Gameplay and tools share one data source and one process in development.

## 2) Persistence Layer

- Decision: SQLite (`game.db`) via Python `sqlite3`.
- Reason: You explicitly chose SQLite and wanted easy fetching/updating of recipes.
- Consequence: Local-first workflow with deterministic IDs for recipe priority rules.

## 3) Recipe Model

- Decision: A recipe always combines exactly two inputs into one output.
- Schema: `recipes(input_a_id, input_b_id, output_item_id)` where input pairs are normalized (`a <= b`).
- Reason: This keeps merge lookups fast and deterministic for overlap-based gameplay.

## 4) Unmerge Rule

- Decision: Right-click split selects the recipe with the lowest `recipes.id` among recipes that output the clicked item.
- Reason: Matches your requirement exactly and avoids ambiguous split results.
- Consequence: Content creators control split priority by recipe insertion order/IDs.

## 5) Missing Recipe Workflow

- Decision: Failed merges are logged to `unresolved_combos` with occurrence counts.
- Reason: Enables the dev page to show real-world missing combinations to author quickly.
- Consequence: Admin can resolve a combo into either an existing item or a newly created item.

## 6) Level Authoring

- Decision: Dedicated level designer page with:
  - Goal item selection
  - Start inventory definition
  - Reverse deconstruction explorer (right-click to expand possible ingredient branches)
- Reason: Matches your specified authoring flow and keeps puzzle construction data-driven.

## 7) Timer & Win Condition

- Decision: Per-level timer and win only when board reduces to a single token equal to the goal item.
- Reason: Matches your selected timer mode and core puzzle objective.

## 8) Scope Boundaries (Initial Build)

- Included: Gameplay board, merge/split loop, admin recipes/unresolved pages, level designer/selector, persistence APIs.
- Deferred: Multiplayer, accounts, cloud sync, procedural generation, anti-cheat.
