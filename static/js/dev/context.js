import { api } from "../shared/api.js";

export const PAGE_SIZE = 50;

export function createDevContext() {
    const dom = {
        itemsSection: document.getElementById("itemsSection"),
        recipesSection: document.getElementById("recipesSection"),
        unresolvedSection: document.getElementById("unresolvedSection"),
        unrelatedSection: document.getElementById("unrelatedSection"),
        packageSection: document.getElementById("packageSection"),

        tabItems: document.getElementById("tabItems"),
        tabRecipes: document.getElementById("tabRecipes"),
        tabUnresolved: document.getElementById("tabUnresolved"),
        tabUnrelated: document.getElementById("tabUnrelated"),
        tabPackage: document.getElementById("tabPackage"),

        itemsBody: document.getElementById("itemsBody"),
        recipesBody: document.getElementById("recipesBody"),
        unresolvedBody: document.getElementById("unresolvedBody"),
        unrelatedBody: document.getElementById("unrelatedBody"),

        itemSearch: document.getElementById("itemSearch"),
        recipeSearch: document.getElementById("recipeSearch"),
        unresolvedSearch: document.getElementById("unresolvedSearch"),
        unrelatedSearch: document.getElementById("unrelatedSearch"),
        itemsSort: document.getElementById("itemsSort"),
        recipesSort: document.getElementById("recipesSort"),
        unresolvedSort: document.getElementById("unresolvedSort"),
        unrelatedSort: document.getElementById("unrelatedSort"),

        itemsPrevBtn: document.getElementById("itemsPrevBtn"),
        itemsNextBtn: document.getElementById("itemsNextBtn"),
        itemsPageInfo: document.getElementById("itemsPageInfo"),
        recipesPrevBtn: document.getElementById("recipesPrevBtn"),
        recipesNextBtn: document.getElementById("recipesNextBtn"),
        recipesPageInfo: document.getElementById("recipesPageInfo"),
        unresolvedPrevBtn: document.getElementById("unresolvedPrevBtn"),
        unresolvedNextBtn: document.getElementById("unresolvedNextBtn"),
        unresolvedPageInfo: document.getElementById("unresolvedPageInfo"),
        unrelatedPrevBtn: document.getElementById("unrelatedPrevBtn"),
        unrelatedNextBtn: document.getElementById("unrelatedNextBtn"),
        unrelatedPageInfo: document.getElementById("unrelatedPageInfo"),

        newItemName: document.getElementById("newItemName"),
        createItemBtn: document.getElementById("createItemBtn"),
        createItemStatus: document.getElementById("createItemStatus"),
        itemDeleteModal: document.getElementById("itemDeleteModal"),
        itemDeleteTitle: document.getElementById("itemDeleteTitle"),
        itemDeleteSummary: document.getElementById("itemDeleteSummary"),
        itemDeleteBlockers: document.getElementById("itemDeleteBlockers"),
        itemDeleteRecipes: document.getElementById("itemDeleteRecipes"),
        itemDeleteCancelBtn: document.getElementById("itemDeleteCancelBtn"),
        itemDeleteConfirmBtn: document.getElementById("itemDeleteConfirmBtn"),

        itemResolveModal: document.getElementById("itemResolveModal"),
        itemResolveTitle: document.getElementById("itemResolveTitle"),
        itemResolveSummary: document.getElementById("itemResolveSummary"),
        itemResolveSuggestions: document.getElementById("itemResolveSuggestions"),
        itemResolveCreateBtn: document.getElementById("itemResolveCreateBtn"),
        itemResolveEditBtn: document.getElementById("itemResolveEditBtn"),

        recipeLeftName: document.getElementById("recipeLeftName"),
        recipeRightName: document.getElementById("recipeRightName"),
        recipeOutputName: document.getElementById("recipeOutputName"),
        createRecipeBtn: document.getElementById("createRecipeBtn"),
        createRecipeStatus: document.getElementById("createRecipeStatus"),

        exportItemsChk: document.getElementById("exportItemsChk"),
        exportRecipesChk: document.getElementById("exportRecipesChk"),
        exportLevelsChk: document.getElementById("exportLevelsChk"),
        exportPackageBtn: document.getElementById("exportPackageBtn"),
        downloadPackageBtn: document.getElementById("downloadPackageBtn"),
        importPackageBtn: document.getElementById("importPackageBtn"),
        packageJsonText: document.getElementById("packageJsonText"),
        packageStatus: document.getElementById("packageStatus"),
    };

    const state = {
        activeTab: "items",
        items: { offset: 0, total: 0, q: "", sort: "name_asc", rows: [] },
        recipes: { offset: 0, total: 0, q: "", sort: "id_asc", rows: [] },
        unresolved: { offset: 0, total: 0, q: "", sort: "most_seen", rows: [] },
        unrelated: { offset: 0, total: 0, q: "", sort: "created_desc", rows: [] },
        itemCatalog: [],
        editingItemId: null,
        editingRecipeId: null,
        pendingDeleteItemId: null,
        pendingResolve: null,
    };

    const actions = {};

    function setStatus(el, text, mode = "") {
        el.textContent = text;
        el.className = `status ${mode}`;
    }

    function updatePageInfo(section, el, prevBtn, nextBtn) {
        const start = section.total === 0 ? 0 : section.offset + 1;
        const end = Math.min(section.offset + PAGE_SIZE, section.total);
        el.textContent = `${start}-${end} / ${section.total}`;
        prevBtn.disabled = section.offset <= 0;
        nextBtn.disabled = section.offset + PAGE_SIZE >= section.total;
    }

    function useTab(tab) {
        state.activeTab = tab;
        dom.itemsSection.classList.toggle("hidden", tab !== "items");
        dom.recipesSection.classList.toggle("hidden", tab !== "recipes");
        dom.unresolvedSection.classList.toggle("hidden", tab !== "unresolved");
        dom.unrelatedSection.classList.toggle("hidden", tab !== "unrelated");
        dom.packageSection.classList.toggle("hidden", tab !== "package");

        dom.tabItems.classList.toggle("active", tab === "items");
        dom.tabRecipes.classList.toggle("active", tab === "recipes");
        dom.tabUnresolved.classList.toggle("active", tab === "unresolved");
        dom.tabUnrelated.classList.toggle("active", tab === "unrelated");
        dom.tabPackage.classList.toggle("active", tab === "package");
    }

    function closeItemDeleteModal() {
        state.pendingDeleteItemId = null;
        dom.itemDeleteModal.classList.add("hidden");
        dom.itemDeleteRecipes.innerHTML = "";
        dom.itemDeleteBlockers.textContent = "";
    }

    function openItemDeleteModal() {
        dom.itemDeleteModal.classList.remove("hidden");
    }

    async function showItemDeletePreview(item) {
        const preview = await api(`/api/items/${item.id}/delete-preview`);
        state.pendingDeleteItemId = item.id;

        dom.itemDeleteTitle.textContent = `Delete '${preview.item.name}'`;
        dom.itemDeleteSummary.textContent = `This will delete ${preview.recipe_count} related recipe(s).`;

        if (!preview.can_delete) {
            dom.itemDeleteBlockers.textContent = `Cannot delete because this item is used in: ${preview.blockers.join(", ")}`;
            dom.itemDeleteConfirmBtn.disabled = true;
        } else {
            dom.itemDeleteBlockers.textContent = "";
            dom.itemDeleteConfirmBtn.disabled = false;
        }

        if (preview.recipes_to_delete.length === 0) {
            dom.itemDeleteRecipes.innerHTML = "<p>No related recipes will be deleted.</p>";
        } else {
            dom.itemDeleteRecipes.innerHTML = preview.recipes_to_delete
                .map((r) => `<div>Recipe #${r.id}: ${r.input_a_name} + ${r.input_b_name} -> ${r.output_name}</div>`)
                .join("");
        }

        openItemDeleteModal();
    }

    function buildExportInclude() {
        const include = [];
        if (dom.exportItemsChk.checked) {
            include.push("items");
        }
        if (dom.exportRecipesChk.checked) {
            include.push("recipes");
        }
        if (dom.exportLevelsChk.checked) {
            include.push("levels");
        }
        return include;
    }

    function setPackageStatus(text, mode = "") {
        dom.packageStatus.textContent = text;
        dom.packageStatus.className = `status ${mode}`;
    }

    async function exportPackageToText() {
        const include = buildExportInclude();
        if (!include.length) {
            setPackageStatus("Select at least one export section.", "bad");
            return;
        }
        try {
            const data = await api(`/api/admin/export-package?include=${encodeURIComponent(include.join(","))}`);
            dom.packageJsonText.value = JSON.stringify(data, null, 2);
            setPackageStatus("Package exported to text area.", "good");
        } catch (error) {
            setPackageStatus(error.message, "bad");
        }
    }

    function downloadPackage() {
        const json = dom.packageJsonText.value.trim();
        if (!json) {
            setPackageStatus("Export first or paste JSON before download.", "bad");
            return;
        }

        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "combine-puzzle-package.json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setPackageStatus("Package downloaded.", "good");
    }

    async function importPackage() {
        const raw = dom.packageJsonText.value.trim();
        if (!raw) {
            setPackageStatus("Paste JSON package first.", "bad");
            return;
        }

        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (_) {
            setPackageStatus("Invalid JSON format.", "bad");
            return;
        }

        try {
            const result = await api("/api/admin/import-package", {
                method: "POST",
                body: JSON.stringify(parsed),
            });
            const s = result.summary;
            setPackageStatus(
                `Imported. Items +${s.items_created}, Recipes +${s.recipes_created}/${s.recipes_updated} updated, Levels +${s.levels_created}/${s.levels_updated} updated.`,
                "good",
            );
            await Promise.all([actions.loadItems(), actions.loadRecipes(), actions.loadUnresolved(), actions.loadUnrelated()]);
        } catch (error) {
            setPackageStatus(error.message, "bad");
        }
    }

    function closeItemResolveModal() {
        dom.itemResolveModal.classList.add("hidden");
        dom.itemResolveSuggestions.innerHTML = "";
        state.pendingResolve = null;
    }

    function openItemResolveModal() {
        dom.itemResolveModal.classList.remove("hidden");
    }

    async function resolveItemIdSmart(name, fieldLabel) {
        const cleanName = name.trim();
        if (!cleanName) {
            throw new Error(`${fieldLabel} cannot be empty`);
        }

        const lookup = await api(`/api/admin/item-lookup?name=${encodeURIComponent(cleanName)}&limit=6`);
        if (lookup.found) {
            return lookup.item.id;
        }

        if (!lookup.suggestions.length) {
            const created = await api("/api/items", {
                method: "POST",
                body: JSON.stringify({ name: cleanName }),
            });
            await actions.loadItems();
            return created.id;
        }

        return new Promise((resolve, reject) => {
            state.pendingResolve = { resolve, reject, cleanName };
            dom.itemResolveTitle.textContent = `${fieldLabel} Not Found`;
            dom.itemResolveSummary.textContent = `No exact item named '${cleanName}'. Did you mean one of these?`;
            dom.itemResolveSuggestions.innerHTML = lookup.suggestions
                .map((s) => `<div class="modal-list-row"><span class="modal-list-label">${s.name}</span><button data-suggest-id="${s.id}">Use This</button></div>`)
                .join("");

            for (const btn of dom.itemResolveSuggestions.querySelectorAll("button[data-suggest-id]")) {
                btn.addEventListener("click", () => {
                    const id = Number(btn.getAttribute("data-suggest-id"));
                    closeItemResolveModal();
                    resolve(id);
                });
            }

            openItemResolveModal();
        });
    }

    async function refreshItemCatalog() {
        state.itemCatalog = await api("/api/items");
        return state.itemCatalog;
    }

    function hookPager(sectionKey, loadFn, prevBtn, nextBtn) {
        prevBtn.addEventListener("click", async () => {
            state[sectionKey].offset = Math.max(0, state[sectionKey].offset - PAGE_SIZE);
            await loadFn();
        });
        nextBtn.addEventListener("click", async () => {
            state[sectionKey].offset += PAGE_SIZE;
            await loadFn();
        });
    }

    return {
        api,
        dom,
        state,
        actions,
        setStatus,
        updatePageInfo,
        useTab,
        closeItemDeleteModal,
        showItemDeletePreview,
        exportPackageToText,
        downloadPackage,
        importPackage,
        closeItemResolveModal,
        resolveItemIdSmart,
        refreshItemCatalog,
        hookPager,
    };
}
