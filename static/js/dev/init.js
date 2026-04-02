import { createDevContext } from "./context.js";
import { attachSectionActions } from "./sections.js";

export function initDev() {
    const ctx = createDevContext();
    const sectionActions = attachSectionActions(ctx);
    Object.assign(ctx.actions, sectionActions);

    const { dom, state } = ctx;

    dom.tabItems.addEventListener("click", () => ctx.useTab("items"));
    dom.tabRecipes.addEventListener("click", () => ctx.useTab("recipes"));
    dom.tabUnresolved.addEventListener("click", () => ctx.useTab("unresolved"));
    dom.tabUnrelated.addEventListener("click", () => ctx.useTab("unrelated"));
    dom.tabPackage.addEventListener("click", () => ctx.useTab("package"));

    dom.itemSearch.addEventListener("input", async () => {
        state.items.q = dom.itemSearch.value.trim();
        state.items.offset = 0;
        await ctx.actions.loadItems();
    });

    dom.recipeSearch.addEventListener("input", async () => {
        state.recipes.q = dom.recipeSearch.value.trim();
        state.recipes.offset = 0;
        await ctx.actions.loadRecipes();
    });

    dom.unresolvedSearch.addEventListener("input", async () => {
        state.unresolved.q = dom.unresolvedSearch.value.trim();
        state.unresolved.offset = 0;
        await ctx.actions.loadUnresolved();
    });

    dom.unrelatedSearch.addEventListener("input", async () => {
        state.unrelated.q = dom.unrelatedSearch.value.trim();
        state.unrelated.offset = 0;
        await ctx.actions.loadUnrelated();
    });

    dom.itemsSort.addEventListener("change", async () => {
        state.items.sort = dom.itemsSort.value;
        state.items.offset = 0;
        await ctx.actions.loadItems();
    });

    dom.recipesSort.addEventListener("change", async () => {
        state.recipes.sort = dom.recipesSort.value;
        state.recipes.offset = 0;
        await ctx.actions.loadRecipes();
    });

    dom.unresolvedSort.addEventListener("change", async () => {
        state.unresolved.sort = dom.unresolvedSort.value;
        state.unresolved.offset = 0;
        await ctx.actions.loadUnresolved();
    });

    dom.unrelatedSort.addEventListener("change", async () => {
        state.unrelated.sort = dom.unrelatedSort.value;
        state.unrelated.offset = 0;
        await ctx.actions.loadUnrelated();
    });

    ctx.hookPager("items", ctx.actions.loadItems, dom.itemsPrevBtn, dom.itemsNextBtn);
    ctx.hookPager("recipes", ctx.actions.loadRecipes, dom.recipesPrevBtn, dom.recipesNextBtn);
    ctx.hookPager("unresolved", ctx.actions.loadUnresolved, dom.unresolvedPrevBtn, dom.unresolvedNextBtn);
    ctx.hookPager("unrelated", ctx.actions.loadUnrelated, dom.unrelatedPrevBtn, dom.unrelatedNextBtn);

    dom.createItemBtn.addEventListener("click", ctx.actions.createItem);
    dom.createRecipeBtn.addEventListener("click", ctx.actions.createRecipe);
    dom.exportPackageBtn.addEventListener("click", ctx.exportPackageToText);
    dom.downloadPackageBtn.addEventListener("click", ctx.downloadPackage);
    dom.importPackageBtn.addEventListener("click", ctx.importPackage);

    dom.itemDeleteCancelBtn.addEventListener("click", ctx.closeItemDeleteModal);
    dom.itemDeleteConfirmBtn.addEventListener("click", async () => {
        if (!state.pendingDeleteItemId) {
            ctx.closeItemDeleteModal();
            return;
        }
        try {
            const result = await ctx.api(`/api/items/${state.pendingDeleteItemId}`, { method: "DELETE" });
            if (state.editingItemId === state.pendingDeleteItemId) {
                state.editingItemId = null;
            }
            ctx.closeItemDeleteModal();
            ctx.setStatus(dom.createItemStatus, `Item deleted. Removed ${result.deleted_recipe_count} recipe(s).`, "good");
            await Promise.all([ctx.actions.loadItems(), ctx.actions.loadUnresolved(), ctx.actions.loadUnrelated(), ctx.actions.loadRecipes()]);
        } catch (error) {
            ctx.setStatus(dom.createItemStatus, error.message, "bad");
        }
    });

    dom.itemResolveCreateBtn.addEventListener("click", async () => {
        if (!state.pendingResolve) {
            ctx.closeItemResolveModal();
            return;
        }
        try {
            const created = await ctx.api("/api/items", {
                method: "POST",
                body: JSON.stringify({ name: state.pendingResolve.cleanName }),
            });
            const { resolve } = state.pendingResolve;
            ctx.closeItemResolveModal();
            await ctx.actions.loadItems();
            resolve(created.id);
        } catch (error) {
            const { reject } = state.pendingResolve;
            ctx.closeItemResolveModal();
            reject(error);
        }
    });

    dom.itemResolveEditBtn.addEventListener("click", () => {
        if (!state.pendingResolve) {
            ctx.closeItemResolveModal();
            return;
        }
        const { reject } = state.pendingResolve;
        ctx.closeItemResolveModal();
        reject(new Error("Edit the item name and try again."));
    });

    dom.newItemName.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            ctx.actions.createItem();
        }
    });

    Promise.all([ctx.actions.loadItems(), ctx.actions.loadRecipes(), ctx.actions.loadUnresolved(), ctx.actions.loadUnrelated()]);
}
