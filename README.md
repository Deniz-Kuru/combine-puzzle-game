# Combine Puzzle Game

Python backend + browser frontend puzzle game inspired by infinite-craft style combining.

## Current Features

- Draggable tokens on a board.
- Overlap two tokens to merge into a new item if a recipe exists.
- Right-click a merged item to split it back into building blocks.
- Split behavior is deterministic: when multiple reverse recipes exist, the lowest `recipes.id` is used.
- Missing merge pairs are logged as unresolved combos.
- Dev page for recipe browsing and unresolved combo resolution.
- Level designer to set goal item, start inventory, timer, and inspect reverse deconstruction branches.
- Level selector in gameplay page.

## Tech Stack

- Backend: FastAPI
- DB: SQLite (`game.db`)
- Frontend: Vanilla HTML/CSS/JS

## Run Locally

1. Create and activate a Python virtual environment.
2. Install dependencies:

```bash
pip install -r requirements.txt
```

1. Start server:

```bash
uvicorn backend.app:app --reload
```

1. Open:

- Game: `http://127.0.0.1:8000/`
- Dev page: `http://127.0.0.1:8000/dev`
- Level designer: `http://127.0.0.1:8000/designer`

## Build Standalone Windows EXE

You can build a self-contained executable with PyInstaller so friends can run it without installing Python.

1. Install build dependency:

```bash
pip install pyinstaller
```

1. Build the executable:

```bash
pyinstaller --noconfirm --onefile --name CombinePuzzleGame --add-data "static;static" launcher.py
```

1. Send your friends:

- `dist/CombinePuzzleGame.exe`

Notes:

- On first run, the app creates/uses `game.db` next to the executable.
- The executable automatically opens the game in the default browser.

## Data Model (Initial)

- `items`: Canonical item dictionary.
- `recipes`: Pair-to-output mapping (`input_a_id`, `input_b_id`, `output_item_id`).
- `unresolved_combos`: Missing pairs captured from failed merge attempts.
- `levels`: Level metadata (`goal_item_id`, timer, publish flag).
- `level_start_items`: Start inventory for each level.

## API Summary

- `GET /api/items`
- `POST /api/items`
- `GET /api/recipes`
- `POST /api/recipes`
- `POST /api/merge`
- `POST /api/split`
- `GET /api/unresolved`
- `POST /api/unresolved/{id}/resolve`
- `GET /api/levels`
- `GET /api/levels/{id}`
- `POST /api/levels`
- `GET /api/deconstruct/{item_id}?depth=3`

## Authoring Workflow

1. Play a level and drag-overlap to test combinations.
2. When a combo has no recipe, it is logged in unresolved combos.
3. Open `/dev` and resolve unresolved combos to existing or new items.
4. Open `/designer` to create new levels with a goal and start inventory.
5. Players pick the level from the selector on `/`.

## Design Notes

Important implementation decisions are documented in `docs/design-decisions.md`.

## Example Docs

- API request examples: `docs/examples-api-requests.md`
- JSON import/export package examples: `docs/examples-package-json.md`
- Level designer authoring examples: `docs/examples-level-designer.md`
