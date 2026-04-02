# Level Designer Examples

This page describes practical authoring flows using the interactive board designer.

## Flow A: Build A Level From A Single End Word

1. Open the Level Designer.
2. Set goal end word to `Holes`.
3. Board starts with only one `Holes` token.
4. Right-click the token to split.
5. If no reverse recipe exists, double right-click to define constructors.
6. Enter constructors: `Moon` and `Swiss`.
7. Save reverse recipe.
8. The token is replaced with constructor tokens.
9. Save the level from current board state.

Result: Level starts with `Moon + Swiss`, objective is `Holes`.

## Flow B: On-The-Spot Missing Merge Definition

1. Drag two tokens together to merge.
2. If no recipe exists, a popup appears.
3. Enter output item name (existing or new).
4. Click create recipe and merge.

Result: The new recipe is created and applied immediately, without leaving the designer.

## Flow C: Branch Selection For Multiple Reverse Recipes

1. Right-click a token with multiple reverse options.
2. A recipe-choice popup appears.
3. Choose the constructor pair branch you want.

Result: You explicitly control puzzle path complexity.

## Practical Difficulty Pattern

- Easier levels:
- Give 2-3 start items, short recipe chain, few branches.

- Harder levels:
- Give 4-6 start items, allow recombine detours, include ambiguous mid-chain concepts.

## Example Level Config Result

```json
{
  "name": "Moon Logic",
  "goal": "Holes",
  "timer_seconds": 150,
  "start_items": [
    { "name": "Moon", "quantity": 1 },
    { "name": "Swiss", "quantity": 1 }
  ]
}
```
