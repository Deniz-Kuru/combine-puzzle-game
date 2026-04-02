from __future__ import annotations

import json
import sqlite3
import sys
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

if getattr(sys, "frozen", False):
    BUNDLE_ROOT = Path(getattr(sys, "_MEIPASS"))
    RUNTIME_ROOT = Path(sys.executable).resolve().parent
else:
    BUNDLE_ROOT = Path(__file__).resolve().parent.parent
    RUNTIME_ROOT = BUNDLE_ROOT

ROOT = BUNDLE_ROOT
STATIC_DIR = BUNDLE_ROOT / "static"
DB_PATH = RUNTIME_ROOT / "game.db"

app = FastAPI(title="Combine Puzzle Game")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class MergeRequest(BaseModel):
    left_item_id: int
    right_item_id: int


class SplitRequest(BaseModel):
    item_id: int


class CreateItemRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class UpdateItemRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class CreateRecipeRequest(BaseModel):
    left_item_id: int
    right_item_id: int
    output_item_id: int


class UpdateRecipeRequest(BaseModel):
    left_item_id: int
    right_item_id: int
    output_item_id: int


class ResolveUnresolvedRequest(BaseModel):
    output_item_id: int | None = None
    output_item_name: str | None = None
    new_item_name: str | None = None


class ResolvePairRequest(BaseModel):
    left_item_id: int
    right_item_id: int
    output_item_id: int | None = None
    output_item_name: str | None = None
    new_item_name: str | None = None


class CreateUnrelatedRequest(BaseModel):
    left_item_id: int
    right_item_id: int
    note: str | None = None


class CreateLevelRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    goal_item_id: int
    timer_seconds: int = Field(ge=10, le=3600)
    published: bool = True
    start_items: list[dict[str, int]]


class UpdateLevelRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    goal_item_id: int
    timer_seconds: int = Field(ge=10, le=3600)
    published: bool = True
    start_items: list[dict[str, int]]


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def normalize_pair(a: int, b: int) -> tuple[int, int]:
    return (a, b) if a <= b else (b, a)


def normalize_name(name: str) -> str:
    return name.strip()


def get_pagination(limit: int, offset: int) -> tuple[int, int]:
    safe_limit = max(1, min(limit, 200))
    safe_offset = max(0, offset)
    return safe_limit, safe_offset


def get_item_id_by_name_ci(conn: sqlite3.Connection, name: str) -> int | None:
    row = conn.execute(
        "SELECT id FROM items WHERE LOWER(name) = LOWER(?)",
        (normalize_name(name),),
    ).fetchone()
    return row["id"] if row else None


def get_item_suggestions(conn: sqlite3.Connection, name: str, limit: int = 5) -> list[dict[str, Any]]:
    search = normalize_name(name).lower()
    rows = conn.execute("SELECT id, name FROM items").fetchall()
    scored: list[tuple[float, int, str]] = []

    for row in rows:
        candidate = row["name"]
        candidate_lower = candidate.lower()
        score = SequenceMatcher(None, search, candidate_lower).ratio()

        if search and candidate_lower.startswith(search):
            score += 0.3
        elif search and search in candidate_lower:
            score += 0.2

        if score >= 0.45:
            scored.append((score, row["id"], candidate))

    scored.sort(key=lambda x: (-x[0], x[2]))
    return [{"id": item_id, "name": item_name, "score": round(score, 3)} for score, item_id, item_name in scored[:limit]]


def resolve_items_sort(sort: str) -> str:
    mapping = {
        "name_asc": "name ASC",
        "name_desc": "name DESC",
        "id_asc": "id ASC",
        "id_desc": "id DESC",
    }
    return mapping.get(sort, "name ASC")


def resolve_recipes_sort(sort: str) -> str:
    mapping = {
        "id_asc": "r.id ASC",
        "id_desc": "r.id DESC",
        "created_desc": "r.created_at DESC",
        "created_asc": "r.created_at ASC",
    }
    return mapping.get(sort, "r.id ASC")


def resolve_unresolved_sort(sort: str) -> str:
    mapping = {
        "most_seen": "COALESCE(uc.occurrences, 0) DESC, uc.last_seen_at DESC, a.name ASC, b.name ASC",
        "least_seen": "COALESCE(uc.occurrences, 0) ASC, a.name ASC, b.name ASC",
        "newest_seen": "uc.last_seen_at DESC, COALESCE(uc.occurrences, 0) DESC, a.name ASC, b.name ASC",
        "oldest_seen": "uc.last_seen_at ASC, a.name ASC, b.name ASC",
        "alpha_asc": "a.name ASC, b.name ASC",
        "alpha_desc": "a.name DESC, b.name DESC",
    }
    return mapping.get(sort, mapping["most_seen"])


def resolve_unrelated_sort(sort: str) -> str:
    mapping = {
        "created_desc": "u.created_at DESC, u.id DESC",
        "created_asc": "u.created_at ASC, u.id ASC",
        "alpha_asc": "a.name ASC, b.name ASC",
        "alpha_desc": "a.name DESC, b.name DESC",
    }
    return mapping.get(sort, mapping["created_desc"])


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS recipes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                input_a_id INTEGER NOT NULL,
                input_b_id INTEGER NOT NULL,
                output_item_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CHECK (input_a_id <= input_b_id),
                UNIQUE (input_a_id, input_b_id),
                FOREIGN KEY (input_a_id) REFERENCES items(id),
                FOREIGN KEY (input_b_id) REFERENCES items(id),
                FOREIGN KEY (output_item_id) REFERENCES items(id)
            );

            CREATE TABLE IF NOT EXISTS unresolved_combos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                input_a_id INTEGER NOT NULL,
                input_b_id INTEGER NOT NULL,
                occurrences INTEGER NOT NULL DEFAULT 1,
                last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                resolved_recipe_id INTEGER,
                UNIQUE (input_a_id, input_b_id),
                FOREIGN KEY (input_a_id) REFERENCES items(id),
                FOREIGN KEY (input_b_id) REFERENCES items(id),
                FOREIGN KEY (resolved_recipe_id) REFERENCES recipes(id)
            );

            CREATE TABLE IF NOT EXISTS unrelated_pairs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                input_a_id INTEGER NOT NULL,
                input_b_id INTEGER NOT NULL,
                note TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CHECK (input_a_id <= input_b_id),
                UNIQUE (input_a_id, input_b_id),
                FOREIGN KEY (input_a_id) REFERENCES items(id),
                FOREIGN KEY (input_b_id) REFERENCES items(id)
            );

            CREATE TABLE IF NOT EXISTS levels (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                goal_item_id INTEGER NOT NULL,
                timer_seconds INTEGER NOT NULL,
                published INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (goal_item_id) REFERENCES items(id)
            );

            CREATE TABLE IF NOT EXISTS level_start_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                level_id INTEGER NOT NULL,
                item_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL,
                FOREIGN KEY (level_id) REFERENCES levels(id) ON DELETE CASCADE,
                FOREIGN KEY (item_id) REFERENCES items(id)
            );
            """
        )

        if conn.execute("SELECT COUNT(*) AS c FROM items").fetchone()["c"] == 0:
            seed_items = ["Spider", "8 Ball", "8", "Water", "Fire", "Steam"]
            for name in seed_items:
                conn.execute("INSERT INTO items(name) VALUES (?)", (name,))

            spider_id = get_item_id_by_name(conn, "Spider")
            ball_id = get_item_id_by_name(conn, "8 Ball")
            eight_id = get_item_id_by_name(conn, "8")
            water_id = get_item_id_by_name(conn, "Water")
            fire_id = get_item_id_by_name(conn, "Fire")
            steam_id = get_item_id_by_name(conn, "Steam")

            conn.execute(
                "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                normalize_pair(spider_id, ball_id) + (eight_id,),
            )
            conn.execute(
                "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                normalize_pair(water_id, fire_id) + (steam_id,),
            )

            conn.execute(
                "INSERT INTO levels(name, goal_item_id, timer_seconds, published) VALUES (?, ?, ?, 1)",
                ("Make The Number 8", eight_id, 120),
            )
            level_id = conn.execute(
                "SELECT last_insert_rowid() AS id").fetchone()["id"]
            conn.execute(
                "INSERT INTO level_start_items(level_id, item_id, quantity) VALUES (?, ?, ?)",
                (level_id, spider_id, 1),
            )
            conn.execute(
                "INSERT INTO level_start_items(level_id, item_id, quantity) VALUES (?, ?, ?)",
                (level_id, ball_id, 1),
            )


def get_item_id_by_name(conn: sqlite3.Connection, name: str) -> int:
    row = conn.execute(
        "SELECT id FROM items WHERE name = ?", (name,)).fetchone()
    if not row:
        raise RuntimeError(f"Seed item {name} not found")
    return row["id"]


def ensure_item_id_by_name(conn: sqlite3.Connection, name: str) -> int:
    clean_name = normalize_name(name)
    if not clean_name:
        raise HTTPException(
            status_code=400, detail="Item name cannot be empty")

    existing_id = get_item_id_by_name_ci(conn, clean_name)
    if existing_id is not None:
        return existing_id

    conn.execute("INSERT INTO items(name) VALUES (?)", (clean_name,))
    return conn.execute("SELECT last_insert_rowid() AS id").fetchone()["id"]


def parse_export_include(include: str) -> set[str]:
    allowed = {"items", "recipes", "levels"}
    parts = {p.strip().lower() for p in include.split(",") if p.strip()}
    if not parts:
        return set(allowed)
    return {p for p in parts if p in allowed}


@app.on_event("startup")
def startup() -> None:
    init_db()


@app.get("/")
def game_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/dev")
def dev_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "dev.html")


@app.get("/designer")
def designer_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "designer.html")


@app.get("/api/items")
def list_items() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name FROM items ORDER BY name ASC").fetchall()
    return [dict(row) for row in rows]


@app.post("/api/items")
def create_item(payload: CreateItemRequest) -> dict[str, Any]:
    with get_conn() as conn:
        try:
            conn.execute("INSERT INTO items(name) VALUES (?)",
                         (payload.name.strip(),))
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="Item name already exists") from exc
        row = conn.execute(
            "SELECT id, name FROM items WHERE name = ?", (payload.name.strip(),)).fetchone()
    return dict(row)


@app.put("/api/items/{item_id}")
def update_item(item_id: int, payload: UpdateItemRequest) -> dict[str, Any]:
    clean_name = payload.name.strip()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Item not found")

        try:
            conn.execute("UPDATE items SET name = ? WHERE id = ?",
                         (clean_name, item_id))
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="Item name already exists") from exc

        row = conn.execute(
            "SELECT id, name FROM items WHERE id = ?", (item_id,)).fetchone()

    return dict(row)


@app.delete("/api/items/{item_id}")
def delete_item(item_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id, name FROM items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Item not found")

        level_goal_usage = conn.execute(
            "SELECT COUNT(*) AS c FROM levels WHERE goal_item_id = ?",
            (item_id,),
        ).fetchone()["c"]

        level_start_usage = conn.execute(
            "SELECT COUNT(*) AS c FROM level_start_items WHERE item_id = ?",
            (item_id,),
        ).fetchone()["c"]

        if level_goal_usage > 0 or level_start_usage > 0:
            blockers = []
            if level_goal_usage > 0:
                blockers.append("level goals")
            if level_start_usage > 0:
                blockers.append("level start inventory")
            detail = "Cannot delete item while used in: " + ", ".join(blockers)
            raise HTTPException(status_code=409, detail=detail)

        recipe_ids = [
            row["id"]
            for row in conn.execute(
                """
                SELECT id
                FROM recipes
                WHERE input_a_id = ? OR input_b_id = ? OR output_item_id = ?
                """,
                (item_id, item_id, item_id),
            ).fetchall()
        ]

        if recipe_ids:
            placeholders = ",".join("?" for _ in recipe_ids)
            conn.execute(
                f"UPDATE unresolved_combos SET resolved_recipe_id = NULL WHERE resolved_recipe_id IN ({placeholders})",
                tuple(recipe_ids),
            )

        conn.execute(
            "DELETE FROM recipes WHERE input_a_id = ? OR input_b_id = ? OR output_item_id = ?",
            (item_id, item_id, item_id),
        )

        conn.execute(
            "DELETE FROM unresolved_combos WHERE input_a_id = ? OR input_b_id = ?",
            (item_id, item_id),
        )

        conn.execute(
            "DELETE FROM unrelated_pairs WHERE input_a_id = ? OR input_b_id = ?",
            (item_id, item_id),
        )

        conn.execute("DELETE FROM items WHERE id = ?", (item_id,))

    return {"ok": True, "item_id": item_id, "deleted_recipe_count": len(recipe_ids)}


@app.get("/api/items/{item_id}/delete-preview")
def item_delete_preview(item_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        item = conn.execute(
            "SELECT id, name FROM items WHERE id = ?",
            (item_id,),
        ).fetchone()
        if not item:
            raise HTTPException(status_code=404, detail="Item not found")

        recipes = conn.execute(
            """
            SELECT
                r.id,
                r.input_a_id,
                ia.name AS input_a_name,
                r.input_b_id,
                ib.name AS input_b_name,
                r.output_item_id,
                o.name AS output_name
            FROM recipes r
            JOIN items ia ON ia.id = r.input_a_id
            JOIN items ib ON ib.id = r.input_b_id
            JOIN items o ON o.id = r.output_item_id
            WHERE r.input_a_id = ? OR r.input_b_id = ? OR r.output_item_id = ?
            ORDER BY r.id ASC
            """,
            (item_id, item_id, item_id),
        ).fetchall()

        level_goal_usage = conn.execute(
            "SELECT COUNT(*) AS c FROM levels WHERE goal_item_id = ?",
            (item_id,),
        ).fetchone()["c"]

        level_start_usage = conn.execute(
            "SELECT COUNT(*) AS c FROM level_start_items WHERE item_id = ?",
            (item_id,),
        ).fetchone()["c"]

        blockers: list[str] = []
        if level_goal_usage > 0:
            blockers.append("level goals")
        if level_start_usage > 0:
            blockers.append("level start inventory")

    return {
        "item": dict(item),
        "can_delete": len(blockers) == 0,
        "blockers": blockers,
        "recipes_to_delete": [dict(row) for row in recipes],
        "recipe_count": len(recipes),
    }


@app.get("/api/recipes")
def list_recipes() -> list[dict[str, Any]]:
    query = """
        SELECT
            r.id,
            r.input_a_id,
            ia.name AS input_a_name,
            r.input_b_id,
            ib.name AS input_b_name,
            r.output_item_id,
            o.name AS output_name,
            r.created_at
        FROM recipes r
        JOIN items ia ON ia.id = r.input_a_id
        JOIN items ib ON ib.id = r.input_b_id
        JOIN items o ON o.id = r.output_item_id
        ORDER BY r.id ASC
    """
    with get_conn() as conn:
        rows = conn.execute(query).fetchall()
    return [dict(row) for row in rows]


@app.post("/api/recipes")
def create_recipe(payload: CreateRecipeRequest) -> dict[str, Any]:
    left, right = normalize_pair(payload.left_item_id, payload.right_item_id)
    with get_conn() as conn:
        try:
            conn.execute(
                "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                (left, right, payload.output_item_id),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="Recipe for this pair already exists") from exc

        recipe_id = conn.execute(
            "SELECT last_insert_rowid() AS id").fetchone()["id"]

    return {
        "id": recipe_id,
        "input_a_id": left,
        "input_b_id": right,
        "output_item_id": payload.output_item_id,
    }


@app.put("/api/recipes/{recipe_id}")
def update_recipe(recipe_id: int, payload: UpdateRecipeRequest) -> dict[str, Any]:
    left, right = normalize_pair(payload.left_item_id, payload.right_item_id)

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM recipes WHERE id = ?", (recipe_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Recipe not found")

        conflict = conn.execute(
            """
            SELECT id FROM recipes
            WHERE input_a_id = ? AND input_b_id = ? AND id <> ?
            """,
            (left, right, recipe_id),
        ).fetchone()
        if conflict:
            raise HTTPException(
                status_code=409, detail="Another recipe already exists for this pair")

        conn.execute(
            """
            UPDATE recipes
            SET input_a_id = ?, input_b_id = ?, output_item_id = ?
            WHERE id = ?
            """,
            (left, right, payload.output_item_id, recipe_id),
        )

        row = conn.execute(
            "SELECT id, input_a_id, input_b_id, output_item_id FROM recipes WHERE id = ?",
            (recipe_id,),
        ).fetchone()

    return dict(row)


@app.delete("/api/recipes/{recipe_id}")
def delete_recipe(recipe_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM recipes WHERE id = ?", (recipe_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Recipe not found")

        conn.execute(
            "UPDATE unresolved_combos SET resolved_recipe_id = NULL WHERE resolved_recipe_id = ?", (recipe_id,))
        conn.execute("DELETE FROM recipes WHERE id = ?", (recipe_id,))

    return {"ok": True, "recipe_id": recipe_id}


@app.post("/api/merge")
def merge_items(payload: MergeRequest) -> dict[str, Any]:
    left, right = normalize_pair(payload.left_item_id, payload.right_item_id)

    query = """
        SELECT r.id, r.output_item_id, o.name AS output_name
        FROM recipes r
        JOIN items o ON o.id = r.output_item_id
        WHERE r.input_a_id = ? AND r.input_b_id = ?
    """
    with get_conn() as conn:
        unrelated = conn.execute(
            "SELECT id FROM unrelated_pairs WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        ).fetchone()
        if unrelated:
            return {"found": False, "unrelated": True}

        row = conn.execute(query, (left, right)).fetchone()

        if row:
            return {
                "found": True,
                "recipe_id": row["id"],
                "output_item_id": row["output_item_id"],
                "output_name": row["output_name"],
            }

        # Track unresolved combos so the dev page can resolve them later.
        existing = conn.execute(
            "SELECT id, occurrences FROM unresolved_combos WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE unresolved_combos
                SET occurrences = occurrences + 1,
                    last_seen_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (existing["id"],),
            )
            unresolved_id = existing["id"]
        else:
            conn.execute(
                "INSERT INTO unresolved_combos(input_a_id, input_b_id) VALUES (?, ?)",
                (left, right),
            )
            unresolved_id = conn.execute(
                "SELECT last_insert_rowid() AS id").fetchone()["id"]

    return {"found": False, "unrelated": False, "unresolved_id": unresolved_id}


@app.post("/api/split")
def split_item(payload: SplitRequest) -> dict[str, Any]:
    # Lowest recipe id wins when multiple reverse recipes exist.
    query = """
        SELECT
            r.id AS recipe_id,
            r.input_a_id,
            ia.name AS input_a_name,
            r.input_b_id,
            ib.name AS input_b_name
        FROM recipes r
        JOIN items ia ON ia.id = r.input_a_id
        JOIN items ib ON ib.id = r.input_b_id
        WHERE r.output_item_id = ?
        ORDER BY r.id ASC
        LIMIT 1
    """
    with get_conn() as conn:
        row = conn.execute(query, (payload.item_id,)).fetchone()

    if not row:
        return {"found": False}

    return {
        "found": True,
        "recipe_id": row["recipe_id"],
        "left_item": {"id": row["input_a_id"], "name": row["input_a_name"]},
        "right_item": {"id": row["input_b_id"], "name": row["input_b_name"]},
    }


@app.get("/api/unresolved")
def list_unresolved(
    limit: int = Query(default=50),
    offset: int = Query(default=0),
    q: str = Query(default=""),
    sort: str = Query(default="most_seen"),
) -> dict[str, Any]:
    safe_limit, safe_offset = get_pagination(limit, offset)
    search = normalize_name(q).lower()
    like_term = f"%{search}%"
    order_clause = resolve_unresolved_sort(sort)

    count_query = """
        SELECT COUNT(*) AS c
        FROM items a
        JOIN items b ON a.id < b.id
        LEFT JOIN recipes r ON r.input_a_id = a.id AND r.input_b_id = b.id
        LEFT JOIN unrelated_pairs u ON u.input_a_id = a.id AND u.input_b_id = b.id
        WHERE r.id IS NULL
          AND u.id IS NULL
          AND (? = '' OR LOWER(a.name) LIKE ? OR LOWER(b.name) LIKE ?)
    """

    rows_query = f"""
        SELECT
            a.id AS input_a_id,
            a.name AS input_a_name,
            b.id AS input_b_id,
            b.name AS input_b_name,
            COALESCE(uc.occurrences, 0) AS occurrences,
            uc.last_seen_at
        FROM items a
        JOIN items b ON a.id < b.id
        LEFT JOIN recipes r ON r.input_a_id = a.id AND r.input_b_id = b.id
        LEFT JOIN unrelated_pairs u ON u.input_a_id = a.id AND u.input_b_id = b.id
        LEFT JOIN unresolved_combos uc ON uc.input_a_id = a.id AND uc.input_b_id = b.id
        WHERE r.id IS NULL
          AND u.id IS NULL
          AND (? = '' OR LOWER(a.name) LIKE ? OR LOWER(b.name) LIKE ?)
                ORDER BY {order_clause}
        LIMIT ? OFFSET ?
        """

    with get_conn() as conn:
        total = conn.execute(
            count_query, (search, like_term, like_term)).fetchone()["c"]
        rows = conn.execute(rows_query, (search, like_term,
                            like_term, safe_limit, safe_offset)).fetchall()

    return {
        "items": [dict(row) for row in rows],
        "total": total,
        "limit": safe_limit,
        "offset": safe_offset,
    }


@app.get("/api/unrelated")
def list_unrelated(
    limit: int = Query(default=50),
    offset: int = Query(default=0),
    q: str = Query(default=""),
    sort: str = Query(default="created_desc"),
) -> dict[str, Any]:
    safe_limit, safe_offset = get_pagination(limit, offset)
    search = normalize_name(q).lower()
    like_term = f"%{search}%"
    order_clause = resolve_unrelated_sort(sort)

    count_query = """
        SELECT COUNT(*) AS c
        FROM unrelated_pairs u
        JOIN items a ON a.id = u.input_a_id
        JOIN items b ON b.id = u.input_b_id
        WHERE (? = '' OR LOWER(a.name) LIKE ? OR LOWER(b.name) LIKE ?)
    """

    rows_query = f"""
        SELECT
            u.id,
            u.input_a_id,
            a.name AS input_a_name,
            u.input_b_id,
            b.name AS input_b_name,
            u.note,
            u.created_at
        FROM unrelated_pairs u
        JOIN items a ON a.id = u.input_a_id
        JOIN items b ON b.id = u.input_b_id
        WHERE (? = '' OR LOWER(a.name) LIKE ? OR LOWER(b.name) LIKE ?)
        ORDER BY {order_clause}
        LIMIT ? OFFSET ?
    """

    with get_conn() as conn:
        total = conn.execute(
            count_query, (search, like_term, like_term)).fetchone()["c"]
        rows = conn.execute(rows_query, (search, like_term,
                            like_term, safe_limit, safe_offset)).fetchall()

    return {
        "items": [dict(row) for row in rows],
        "total": total,
        "limit": safe_limit,
        "offset": safe_offset,
    }


@app.post("/api/unrelated")
def create_unrelated(payload: CreateUnrelatedRequest) -> dict[str, Any]:
    left, right = normalize_pair(payload.left_item_id, payload.right_item_id)
    if left == right:
        raise HTTPException(
            status_code=400, detail="Cannot mark the same item pair as unrelated")

    with get_conn() as conn:
        recipe_exists = conn.execute(
            "SELECT id FROM recipes WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        ).fetchone()
        if recipe_exists:
            raise HTTPException(
                status_code=409, detail="Pair already has a recipe")

        try:
            conn.execute(
                "INSERT INTO unrelated_pairs(input_a_id, input_b_id, note) VALUES (?, ?, ?)",
                (left, right, payload.note.strip() if payload.note else None),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="Pair already marked as unrelated") from exc

        unrelated_id = conn.execute(
            "SELECT last_insert_rowid() AS id").fetchone()["id"]

    return {"id": unrelated_id, "input_a_id": left, "input_b_id": right}


@app.delete("/api/unrelated/{unrelated_id}")
def delete_unrelated(unrelated_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM unrelated_pairs WHERE id = ?", (unrelated_id,)).fetchone()
        if not existing:
            raise HTTPException(
                status_code=404, detail="Unrelated pair not found")
        conn.execute("DELETE FROM unrelated_pairs WHERE id = ?",
                     (unrelated_id,))
    return {"ok": True, "id": unrelated_id}


@app.get("/api/admin/items")
def list_admin_items(
    limit: int = Query(default=50),
    offset: int = Query(default=0),
    q: str = Query(default=""),
    sort: str = Query(default="name_asc"),
) -> dict[str, Any]:
    safe_limit, safe_offset = get_pagination(limit, offset)
    search = normalize_name(q).lower()
    like_term = f"%{search}%"
    order_clause = resolve_items_sort(sort)

    with get_conn() as conn:
        total = conn.execute(
            "SELECT COUNT(*) AS c FROM items WHERE (? = '' OR LOWER(name) LIKE ?)",
            (search, like_term),
        ).fetchone()["c"]
        rows = conn.execute(
            f"""
            SELECT id, name
            FROM items
            WHERE (? = '' OR LOWER(name) LIKE ?)
            ORDER BY {order_clause}
            LIMIT ? OFFSET ?
            """,
            (search, like_term, safe_limit, safe_offset),
        ).fetchall()

    return {"items": [dict(row) for row in rows], "total": total, "limit": safe_limit, "offset": safe_offset}


@app.get("/api/admin/item-id")
def get_admin_item_id(name: str = Query(..., min_length=1)) -> dict[str, Any]:
    with get_conn() as conn:
        item_id = get_item_id_by_name_ci(conn, name)
    if item_id is None:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"id": item_id}


@app.get("/api/admin/item-lookup")
def admin_item_lookup(name: str = Query(..., min_length=1), limit: int = Query(default=5)) -> dict[str, Any]:
    safe_limit = max(1, min(limit, 10))
    with get_conn() as conn:
        item_id = get_item_id_by_name_ci(conn, name)
        if item_id is not None:
            row = conn.execute(
                "SELECT id, name FROM items WHERE id = ?", (item_id,)).fetchone()
            return {"found": True, "item": dict(row), "suggestions": []}

        suggestions = get_item_suggestions(conn, name, safe_limit)
    return {"found": False, "item": None, "suggestions": suggestions}


@app.get("/api/admin/recipes")
def list_admin_recipes(
    limit: int = Query(default=50),
    offset: int = Query(default=0),
    q: str = Query(default=""),
    sort: str = Query(default="id_asc"),
) -> dict[str, Any]:
    safe_limit, safe_offset = get_pagination(limit, offset)
    search = normalize_name(q).lower()
    like_term = f"%{search}%"
    order_clause = resolve_recipes_sort(sort)

    count_query = """
        SELECT COUNT(*) AS c
        FROM recipes r
        JOIN items ia ON ia.id = r.input_a_id
        JOIN items ib ON ib.id = r.input_b_id
        JOIN items o ON o.id = r.output_item_id
        WHERE (? = '' OR LOWER(ia.name) LIKE ? OR LOWER(ib.name) LIKE ? OR LOWER(o.name) LIKE ?)
    """

    rows_query = f"""
        SELECT
            r.id,
            r.input_a_id,
            ia.name AS input_a_name,
            r.input_b_id,
            ib.name AS input_b_name,
            r.output_item_id,
            o.name AS output_name,
            r.created_at
        FROM recipes r
        JOIN items ia ON ia.id = r.input_a_id
        JOIN items ib ON ib.id = r.input_b_id
        JOIN items o ON o.id = r.output_item_id
        WHERE (? = '' OR LOWER(ia.name) LIKE ? OR LOWER(ib.name) LIKE ? OR LOWER(o.name) LIKE ?)
        ORDER BY {order_clause}
        LIMIT ? OFFSET ?
    """

    with get_conn() as conn:
        total = conn.execute(
            count_query, (search, like_term, like_term, like_term)).fetchone()["c"]
        rows = conn.execute(rows_query, (search, like_term, like_term,
                            like_term, safe_limit, safe_offset)).fetchall()

    return {"items": [dict(row) for row in rows], "total": total, "limit": safe_limit, "offset": safe_offset}


@app.post("/api/unresolved/{unresolved_id}/resolve")
def resolve_unresolved(unresolved_id: int, payload: ResolveUnresolvedRequest) -> dict[str, Any]:
    if payload.output_item_id is None and not payload.output_item_name and not payload.new_item_name:
        raise HTTPException(
            status_code=400, detail="Provide output_item_id, output_item_name, or new_item_name")

    with get_conn() as conn:
        unresolved = conn.execute(
            "SELECT * FROM unresolved_combos WHERE id = ?", (unresolved_id,)
        ).fetchone()
        if not unresolved:
            raise HTTPException(
                status_code=404, detail="Unresolved combo not found")

        output_item_id = payload.output_item_id
        if output_item_id is None and payload.output_item_name:
            output_item_id = get_item_id_by_name_ci(
                conn, payload.output_item_name)
            if output_item_id is None:
                raise HTTPException(
                    status_code=404, detail="output_item_name not found")

        if payload.new_item_name:
            clean_name = payload.new_item_name.strip()
            if not clean_name:
                raise HTTPException(
                    status_code=400, detail="new_item_name cannot be empty")
            existing_item = conn.execute(
                "SELECT id FROM items WHERE name = ?", (clean_name,)).fetchone()
            if existing_item:
                output_item_id = existing_item["id"]
            else:
                conn.execute(
                    "INSERT INTO items(name) VALUES (?)", (clean_name,))
                output_item_id = conn.execute(
                    "SELECT last_insert_rowid() AS id").fetchone()["id"]

        assert output_item_id is not None

        existing_recipe = conn.execute(
            """
            SELECT id
            FROM recipes
            WHERE input_a_id = ? AND input_b_id = ?
            """,
            (unresolved["input_a_id"], unresolved["input_b_id"]),
        ).fetchone()

        if existing_recipe:
            recipe_id = existing_recipe["id"]
            conn.execute(
                "UPDATE recipes SET output_item_id = ? WHERE id = ?",
                (output_item_id, recipe_id),
            )
        else:
            conn.execute(
                "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                (unresolved["input_a_id"],
                 unresolved["input_b_id"], output_item_id),
            )
            recipe_id = conn.execute(
                "SELECT last_insert_rowid() AS id").fetchone()["id"]

        conn.execute(
            "UPDATE unresolved_combos SET resolved_recipe_id = ? WHERE id = ?",
            (recipe_id, unresolved_id),
        )

    return {"ok": True, "recipe_id": recipe_id, "output_item_id": output_item_id}


@app.post("/api/unresolved/resolve-pair")
def resolve_unresolved_pair(payload: ResolvePairRequest) -> dict[str, Any]:
    if payload.output_item_id is None and not payload.output_item_name and not payload.new_item_name:
        raise HTTPException(
            status_code=400, detail="Provide output_item_id, output_item_name, or new_item_name")

    left, right = normalize_pair(payload.left_item_id, payload.right_item_id)
    if left == right:
        raise HTTPException(
            status_code=400, detail="Pair must contain two different items")

    with get_conn() as conn:
        output_item_id = payload.output_item_id
        if output_item_id is None and payload.output_item_name:
            output_item_id = get_item_id_by_name_ci(
                conn, payload.output_item_name)
            if output_item_id is None:
                raise HTTPException(
                    status_code=404, detail="output_item_name not found")

        if payload.new_item_name:
            clean_name = payload.new_item_name.strip()
            if not clean_name:
                raise HTTPException(
                    status_code=400, detail="new_item_name cannot be empty")
            existing_item = get_item_id_by_name_ci(conn, clean_name)
            if existing_item is not None:
                output_item_id = existing_item
            else:
                conn.execute(
                    "INSERT INTO items(name) VALUES (?)", (clean_name,))
                output_item_id = conn.execute(
                    "SELECT last_insert_rowid() AS id").fetchone()["id"]

        assert output_item_id is not None

        conn.execute(
            "DELETE FROM unrelated_pairs WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        )

        existing_recipe = conn.execute(
            "SELECT id FROM recipes WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        ).fetchone()

        if existing_recipe:
            recipe_id = existing_recipe["id"]
            conn.execute(
                "UPDATE recipes SET output_item_id = ? WHERE id = ?", (output_item_id, recipe_id))
        else:
            conn.execute(
                "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                (left, right, output_item_id),
            )
            recipe_id = conn.execute(
                "SELECT last_insert_rowid() AS id").fetchone()["id"]

        existing_unresolved = conn.execute(
            "SELECT id FROM unresolved_combos WHERE input_a_id = ? AND input_b_id = ?",
            (left, right),
        ).fetchone()
        if existing_unresolved:
            conn.execute(
                "UPDATE unresolved_combos SET resolved_recipe_id = ? WHERE id = ?",
                (recipe_id, existing_unresolved["id"]),
            )

    return {"ok": True, "recipe_id": recipe_id, "output_item_id": output_item_id}


@app.get("/api/levels")
def list_levels(include_unpublished: bool = Query(default=False)) -> list[dict[str, Any]]:
    query = """
        SELECT l.id, l.name, l.goal_item_id, i.name AS goal_name, l.timer_seconds, l.published
        FROM levels l
        JOIN items i ON i.id = l.goal_item_id
        WHERE (? = 1 OR l.published = 1)
        ORDER BY l.id ASC
    """
    with get_conn() as conn:
        rows = conn.execute(
            query, (1 if include_unpublished else 0,)).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/levels/{level_id}")
def get_level(level_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        level = conn.execute(
            """
            SELECT l.id, l.name, l.goal_item_id, i.name AS goal_name, l.timer_seconds, l.published
            FROM levels l
            JOIN items i ON i.id = l.goal_item_id
            WHERE l.id = ?
            """,
            (level_id,),
        ).fetchone()
        if not level:
            raise HTTPException(status_code=404, detail="Level not found")

        start_items = conn.execute(
            """
            SELECT si.item_id, i.name AS item_name, si.quantity
            FROM level_start_items si
            JOIN items i ON i.id = si.item_id
            WHERE si.level_id = ?
            ORDER BY si.id ASC
            """,
            (level_id,),
        ).fetchall()

    return {
        **dict(level),
        "start_items": [dict(row) for row in start_items],
    }


@app.post("/api/levels")
def create_level(payload: CreateLevelRequest) -> dict[str, Any]:
    if not payload.start_items:
        raise HTTPException(
            status_code=400, detail="At least one start item is required")

    with get_conn() as conn:
        goal = conn.execute("SELECT id FROM items WHERE id = ?",
                            (payload.goal_item_id,)).fetchone()
        if not goal:
            raise HTTPException(
                status_code=400, detail="Goal item does not exist")

        conn.execute(
            "INSERT INTO levels(name, goal_item_id, timer_seconds, published) VALUES (?, ?, ?, ?)",
            (payload.name.strip(), payload.goal_item_id,
             payload.timer_seconds, 1 if payload.published else 0),
        )
        level_id = conn.execute(
            "SELECT last_insert_rowid() AS id").fetchone()["id"]

        for item in payload.start_items:
            item_id = int(item.get("item_id", 0))
            quantity = int(item.get("quantity", 0))
            if quantity <= 0:
                continue
            exists = conn.execute(
                "SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
            if not exists:
                raise HTTPException(
                    status_code=400, detail=f"Start item {item_id} does not exist")
            conn.execute(
                "INSERT INTO level_start_items(level_id, item_id, quantity) VALUES (?, ?, ?)",
                (level_id, item_id, quantity),
            )

    return {"id": level_id, "name": payload.name}


@app.put("/api/levels/{level_id}")
def update_level(level_id: int, payload: UpdateLevelRequest) -> dict[str, Any]:
    if not payload.start_items:
        raise HTTPException(
            status_code=400, detail="At least one start item is required")

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM levels WHERE id = ?", (level_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Level not found")

        goal = conn.execute(
            "SELECT id FROM items WHERE id = ?", (payload.goal_item_id,)).fetchone()
        if not goal:
            raise HTTPException(
                status_code=400, detail="Goal item does not exist")

        conn.execute(
            "UPDATE levels SET name = ?, goal_item_id = ?, timer_seconds = ?, published = ? WHERE id = ?",
            (
                payload.name.strip(),
                payload.goal_item_id,
                payload.timer_seconds,
                1 if payload.published else 0,
                level_id,
            ),
        )
        conn.execute(
            "DELETE FROM level_start_items WHERE level_id = ?", (level_id,))

        for item in payload.start_items:
            item_id = int(item.get("item_id", 0))
            quantity = int(item.get("quantity", 0))
            if quantity <= 0:
                continue
            exists = conn.execute(
                "SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
            if not exists:
                raise HTTPException(
                    status_code=400, detail=f"Start item {item_id} does not exist")
            conn.execute(
                "INSERT INTO level_start_items(level_id, item_id, quantity) VALUES (?, ?, ?)",
                (level_id, item_id, quantity),
            )

    return {"id": level_id, "name": payload.name.strip(), "updated": True}


@app.delete("/api/levels/{level_id}")
def delete_level(level_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id, name FROM levels WHERE id = ?", (level_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Level not found")

        conn.execute("DELETE FROM levels WHERE id = ?", (level_id,))

    return {"ok": True, "id": level_id, "name": existing["name"]}


def _deconstruct(conn: sqlite3.Connection, item_id: int, depth: int, seen: set[tuple[int, int]]) -> list[dict[str, Any]]:
    if depth <= 0:
        return []

    rows = conn.execute(
        """
        SELECT
            r.id AS recipe_id,
            r.input_a_id,
            ia.name AS input_a_name,
            r.input_b_id,
            ib.name AS input_b_name
        FROM recipes r
        JOIN items ia ON ia.id = r.input_a_id
        JOIN items ib ON ib.id = r.input_b_id
        WHERE r.output_item_id = ?
        ORDER BY r.id ASC
        """,
        (item_id,),
    ).fetchall()

    branches: list[dict[str, Any]] = []
    for row in rows:
        key = (row["recipe_id"], depth)
        if key in seen:
            continue

        next_seen = set(seen)
        next_seen.add(key)

        branches.append(
            {
                "recipe_id": row["recipe_id"],
                "left": {
                    "id": row["input_a_id"],
                    "name": row["input_a_name"],
                    "deconstruct": _deconstruct(conn, row["input_a_id"], depth - 1, next_seen),
                },
                "right": {
                    "id": row["input_b_id"],
                    "name": row["input_b_name"],
                    "deconstruct": _deconstruct(conn, row["input_b_id"], depth - 1, next_seen),
                },
            }
        )

    return branches


@app.get("/api/deconstruct/{item_id}")
def deconstruct_item(item_id: int, depth: int = 3) -> dict[str, Any]:
    depth = max(1, min(depth, 6))
    with get_conn() as conn:
        item = conn.execute(
            "SELECT id, name FROM items WHERE id = ?", (item_id,)).fetchone()
        if not item:
            raise HTTPException(status_code=404, detail="Item not found")

        tree = _deconstruct(conn, item_id, depth, seen=set())

    return {"item": dict(item), "depth": depth, "branches": tree}


@app.get("/api/admin/export-package")
def export_package(include: str = Query(default="items,recipes,levels")) -> dict[str, Any]:
    include_set = parse_export_include(include)
    payload: dict[str, Any] = {
        "format": "combine-puzzle-package",
        "version": 1,
        "include": sorted(include_set),
    }

    with get_conn() as conn:
        if "items" in include_set:
            items = conn.execute(
                "SELECT name FROM items ORDER BY name ASC").fetchall()
            payload["items"] = [{"name": row["name"]} for row in items]

        if "recipes" in include_set:
            recipes = conn.execute(
                """
                SELECT ia.name AS left_name, ib.name AS right_name, o.name AS output_name
                FROM recipes r
                JOIN items ia ON ia.id = r.input_a_id
                JOIN items ib ON ib.id = r.input_b_id
                JOIN items o ON o.id = r.output_item_id
                ORDER BY ia.name ASC, ib.name ASC
                """
            ).fetchall()
            payload["recipes"] = [
                {
                    "left": row["left_name"],
                    "right": row["right_name"],
                    "output": row["output_name"],
                }
                for row in recipes
            ]

        if "levels" in include_set:
            levels = conn.execute(
                """
                SELECT l.id, l.name, l.timer_seconds, l.published, g.name AS goal_name
                FROM levels l
                JOIN items g ON g.id = l.goal_item_id
                ORDER BY l.id ASC
                """
            ).fetchall()
            exported_levels: list[dict[str, Any]] = []
            for level in levels:
                starts = conn.execute(
                    """
                    SELECT i.name AS item_name, s.quantity
                    FROM level_start_items s
                    JOIN items i ON i.id = s.item_id
                    WHERE s.level_id = ?
                    ORDER BY i.name ASC
                    """,
                    (level["id"],),
                ).fetchall()
                exported_levels.append(
                    {
                        "name": level["name"],
                        "goal": level["goal_name"],
                        "timer_seconds": level["timer_seconds"],
                        "published": bool(level["published"]),
                        "start_items": [
                            {"name": row["item_name"],
                                "quantity": row["quantity"]}
                            for row in starts
                        ],
                    }
                )
            payload["levels"] = exported_levels

    return payload


@app.post("/api/admin/import-package")
def import_package(payload: dict[str, Any]) -> dict[str, Any]:
    if payload.get("format") not in (None, "combine-puzzle-package"):
        raise HTTPException(
            status_code=400, detail="Unsupported package format")

    summary = {
        "items_created": 0,
        "recipes_created": 0,
        "recipes_updated": 0,
        "levels_created": 0,
        "levels_updated": 0,
    }

    items_in = payload.get("items", []) or []
    recipes_in = payload.get("recipes", []) or []
    levels_in = payload.get("levels", []) or []

    with get_conn() as conn:
        for item in items_in:
            name = normalize_name(str(item.get("name", "")))
            if not name:
                continue
            existing_id = get_item_id_by_name_ci(conn, name)
            if existing_id is None:
                conn.execute("INSERT INTO items(name) VALUES (?)", (name,))
                summary["items_created"] += 1

        for recipe in recipes_in:
            left_name = normalize_name(str(recipe.get("left", "")))
            right_name = normalize_name(str(recipe.get("right", "")))
            output_name = normalize_name(str(recipe.get("output", "")))
            if not left_name or not right_name or not output_name:
                continue

            left_id = ensure_item_id_by_name(conn, left_name)
            right_id = ensure_item_id_by_name(conn, right_name)
            output_id = ensure_item_id_by_name(conn, output_name)
            input_a_id, input_b_id = normalize_pair(left_id, right_id)

            existing_recipe = conn.execute(
                "SELECT id FROM recipes WHERE input_a_id = ? AND input_b_id = ?",
                (input_a_id, input_b_id),
            ).fetchone()

            if existing_recipe:
                conn.execute(
                    "UPDATE recipes SET output_item_id = ? WHERE id = ?",
                    (output_id, existing_recipe["id"]),
                )
                summary["recipes_updated"] += 1
            else:
                conn.execute(
                    "INSERT INTO recipes(input_a_id, input_b_id, output_item_id) VALUES (?, ?, ?)",
                    (input_a_id, input_b_id, output_id),
                )
                summary["recipes_created"] += 1

            conn.execute(
                "DELETE FROM unrelated_pairs WHERE input_a_id = ? AND input_b_id = ?",
                (input_a_id, input_b_id),
            )

        for level in levels_in:
            level_name = normalize_name(str(level.get("name", "")))
            goal_name = normalize_name(str(level.get("goal", "")))
            timer_val = int(level.get("timer_seconds", 120))
            published = 1 if bool(level.get("published", True)) else 0
            start_items = level.get("start_items", []) or []
            if not level_name or not goal_name:
                continue

            goal_id = ensure_item_id_by_name(conn, goal_name)

            existing_level = conn.execute(
                "SELECT id FROM levels WHERE name = ? ORDER BY id DESC LIMIT 1",
                (level_name,),
            ).fetchone()

            if existing_level:
                level_id = existing_level["id"]
                conn.execute(
                    "UPDATE levels SET goal_item_id = ?, timer_seconds = ?, published = ? WHERE id = ?",
                    (goal_id, timer_val, published, level_id),
                )
                conn.execute(
                    "DELETE FROM level_start_items WHERE level_id = ?", (level_id,))
                summary["levels_updated"] += 1
            else:
                conn.execute(
                    "INSERT INTO levels(name, goal_item_id, timer_seconds, published) VALUES (?, ?, ?, ?)",
                    (level_name, goal_id, timer_val, published),
                )
                level_id = conn.execute(
                    "SELECT last_insert_rowid() AS id").fetchone()["id"]
                summary["levels_created"] += 1

            for start in start_items:
                item_name = normalize_name(str(start.get("name", "")))
                quantity = int(start.get("quantity", 0))
                if not item_name or quantity <= 0:
                    continue
                start_item_id = ensure_item_id_by_name(conn, item_name)
                conn.execute(
                    "INSERT INTO level_start_items(level_id, item_id, quantity) VALUES (?, ?, ?)",
                    (level_id, start_item_id, quantity),
                )

    return {
        "ok": True,
        "summary": summary,
        "imported": {
            "items": len(items_in),
            "recipes": len(recipes_in),
            "levels": len(levels_in),
        },
    }
