import { CommonSearchBar } from "../shared/searchbar.js";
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

    function bindSearchBar({ input, sectionState, loadFn, getResults, getSearchText, renderResult, searchSubject }) {
        return new CommonSearchBar({
            input,
            searchSubject,
            onQueryChange: async (query) => {
                sectionState.q = query;
                sectionState.offset = 0;
                await loadFn();
            },
            getResults,
            getSearchText,
            renderResult,
        });
    }

    bindSearchBar({
        input: dom.itemSearch,
        sectionState: state.items,
        loadFn: ctx.actions.loadItems,
        getResults: () => state.items.rows,
        getSearchText: (item) => item.name,
        renderResult: (item) => item.name,
        searchSubject: "items",
    });

    bindSearchBar({
        input: dom.recipeSearch,
        sectionState: state.recipes,
        loadFn: ctx.actions.loadRecipes,
        getResults: () => state.recipes.rows,
        getSearchText: (row) => [row.input_a_name, row.input_b_name, row.output_name],
        renderResult: (row) => `${row.input_a_name} + ${row.input_b_name} → ${row.output_name}`,
        searchSubject: "recipes",
    });

    bindSearchBar({
        input: dom.unresolvedSearch,
        sectionState: state.unresolved,
        loadFn: ctx.actions.loadUnresolved,
        getResults: () => state.unresolved.rows,
        getSearchText: (row) => [row.input_a_name, row.input_b_name],
        renderResult: (row) => `${row.input_a_name} + ${row.input_b_name}`,
        searchSubject: "unresolved pairs",
    });

    bindSearchBar({
        input: dom.unrelatedSearch,
        sectionState: state.unrelated,
        loadFn: ctx.actions.loadUnrelated,
        getResults: () => state.unrelated.rows,
        getSearchText: (row) => [row.input_a_name, row.input_b_name],
        renderResult: (row) => `${row.input_a_name} + ${row.input_b_name}`,
        searchSubject: "unrelated pairs",
    });

    function bindItemPickerSearch(input) {
        return new CommonSearchBar({
            input,
            searchSubject: "items",
            onQueryChange: async () => {
                await ctx.refreshItemCatalog();
            },
            getResults: () => state.itemCatalog,
            getSearchText: (item) => item.name,
            renderResult: (item) => item.name,
            onSelect: async (item) => {
                input.value = item.name;
            },
        });
    }

    bindItemPickerSearch(dom.recipeLeftName);
    bindItemPickerSearch(dom.recipeRightName);
    bindItemPickerSearch(dom.recipeOutputName);
    void ctx.refreshItemCatalog();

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
