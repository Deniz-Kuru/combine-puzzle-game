# JSON Package Examples

Use JSON packages to share content between teammates and merge into one central game database.

## Why JSON

JSON is used instead of CSV because levels have nested `start_items`, and JSON can preserve structured fields without awkward parsing rules.

## Full Package Example

```json
{
  "format": "combine-puzzle-package",
  "version": 1,
  "items": [
    { "name": "Moon" },
    { "name": "Crater" },
    { "name": "Swiss" },
    { "name": "Holes" }
  ],
  "recipes": [
    { "left": "Moon", "right": "Swiss", "output": "Holes" },
    { "left": "Crater", "right": "Moon", "output": "Holes" }
  ],
  "levels": [
    {
      "name": "Hole Theory",
      "goal": "Holes",
      "timer_seconds": 150,
      "published": true,
      "start_items": [
        { "name": "Moon", "quantity": 1 },
        { "name": "Swiss", "quantity": 1 }
      ]
    }
  ]
}
```

## Partial Package (Items + Recipes Only)

```json
{
  "format": "combine-puzzle-package",
  "version": 1,
  "items": [
    { "name": "Cloud" },
    { "name": "Storm" }
  ],
  "recipes": [
    { "left": "Cloud", "right": "Fire", "output": "Storm" }
  ]
}
```

## Level-Only Package

```json
{
  "format": "combine-puzzle-package",
  "version": 1,
  "levels": [
    {
      "name": "Rush To Eight",
      "goal": "8",
      "timer_seconds": 90,
      "published": true,
      "start_items": [
        { "name": "Spider", "quantity": 1 },
        { "name": "8 Ball", "quantity": 1 }
      ]
    }
  ]
}
```

## Merge Behavior During Import

- Items: created if missing by name.
- Recipes: upserted by pair (`left`,`right`) after pair normalization.
- Levels: upserted by level `name`; start inventory is replaced for that level.
- Missing item names referenced by recipes/levels are auto-created.

## Export Endpoints

- `GET /api/admin/export-package?include=items,recipes,levels`
- `GET /api/admin/export-package?include=items,recipes`
- `GET /api/admin/export-package?include=levels`

## Import Endpoint

- `POST /api/admin/import-package`
