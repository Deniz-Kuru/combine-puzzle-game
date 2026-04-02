# API Examples

This document provides copy-paste request examples for common content-authoring tasks.

## 1) Add Item

```http
POST /api/items
Content-Type: application/json

{
  "name": "Volcano"
}
```

Expected response:

```json
{
  "id": 42,
  "name": "Volcano"
}
```

## 2) Add Recipe

```http
POST /api/recipes
Content-Type: application/json

{
  "left_item_id": 4,
  "right_item_id": 9,
  "output_item_id": 42
}
```

## 3) Merge Check

```http
POST /api/merge
Content-Type: application/json

{
  "left_item_id": 4,
  "right_item_id": 9
}
```

Recipe found example:

```json
{
  "found": true,
  "recipe_id": 18,
  "output_item_id": 42,
  "output_name": "Volcano"
}
```

No recipe example:

```json
{
  "found": false,
  "unrelated": false,
  "unresolved_id": 77
}
```

Unrelated pair example:

```json
{
  "found": false,
  "unrelated": true
}
```

## 4) Split Check (Lowest Recipe ID Rule)

```http
POST /api/split
Content-Type: application/json

{
  "item_id": 42
}
```

## 5) Resolve Unresolved Pair Into Existing Output

```http
POST /api/unresolved/resolve-pair
Content-Type: application/json

{
  "left_item_id": 4,
  "right_item_id": 9,
  "output_item_name": "Volcano"
}
```

## 6) Resolve Unresolved Pair Into New Output

```http
POST /api/unresolved/resolve-pair
Content-Type: application/json

{
  "left_item_id": 4,
  "right_item_id": 9,
  "new_item_name": "Volcano"
}
```

## 7) Mark Pair As Unrelated

```http
POST /api/unrelated
Content-Type: application/json

{
  "left_item_id": 4,
  "right_item_id": 9,
  "note": "No meaningful concept overlap"
}
```

## 8) Create Level

```http
POST /api/levels
Content-Type: application/json

{
  "name": "Forge The Volcano",
  "goal_item_id": 42,
  "timer_seconds": 180,
  "published": true,
  "start_items": [
    { "item_id": 4, "quantity": 1 },
    { "item_id": 9, "quantity": 1 }
  ]
}
```

## 9) Delete Item With Cascade Recipe Cleanup

Preview first:

```http
GET /api/items/42/delete-preview
```

Delete:

```http
DELETE /api/items/42
```

Delete response includes how many related recipes were removed.
