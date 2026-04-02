import { PAGE_SIZE } from "./context.js";

export function attachSectionActions(ctx) {
    const { api, dom, state, setStatus, updatePageInfo, showItemDeletePreview, resolveItemIdSmart } = ctx;

    async function loadItems() {
        const q = encodeURIComponent(state.items.q);
        const sort = encodeURIComponent(state.items.sort);
        const data = await api(`/api/admin/items?limit=${PAGE_SIZE}&offset=${state.items.offset}&q=${q}&sort=${sort}`);
        state.items.rows = data.items;
        state.items.total = data.total;
        renderItems();
    }

    function renderItems() {
        dom.itemsBody.innerHTML = "";

        for (const item of state.items.rows) {
            const tr = document.createElement("tr");
            const editing = state.editingItemId === item.id;
            tr.innerHTML = editing
                ? `
              <td>${item.id}</td>
              <td><input id="item-name-${item.id}" value="${item.name}" /></td>
              <td>
                <button id="save-item-${item.id}">Save</button>
                <button id="cancel-item-${item.id}">Cancel</button>
                <button id="delete-item-${item.id}">Delete</button>
              </td>
            `
                : `
              <td>${item.id}</td>
              <td>${item.name}</td>
              <td>
                <button id="edit-item-${item.id}">Edit</button>
                <button id="delete-item-${item.id}">Delete</button>
              </td>
            `;

            dom.itemsBody.appendChild(tr);

            const editBtn = tr.querySelector(`#edit-item-${item.id}`);
            if (editBtn) {
                editBtn.addEventListener("click", () => {
                    state.editingItemId = item.id;
                    renderItems();
                });
            }

            const saveBtn = tr.querySelector(`#save-item-${item.id}`);
            if (saveBtn) {
                saveBtn.addEventListener("click", async () => {
                    const nextName = tr.querySelector(`#item-name-${item.id}`).value.trim();
                    if (!nextName) {
                        setStatus(dom.createItemStatus, "Item name cannot be empty.", "bad");
                        return;
                    }
                    try {
                        await api(`/api/items/${item.id}`, {
                            method: "PUT",
                            body: JSON.stringify({ name: nextName }),
                        });
                        state.editingItemId = null;
                        setStatus(dom.createItemStatus, "Item updated.", "good");
                        await loadItems();
                    } catch (error) {
                        setStatus(dom.createItemStatus, error.message, "bad");
                    }
                });
            }

            const cancelBtn = tr.querySelector(`#cancel-item-${item.id}`);
            if (cancelBtn) {
                cancelBtn.addEventListener("click", () => {
                    state.editingItemId = null;
                    renderItems();
                });
            }

            tr.querySelector(`#delete-item-${item.id}`).addEventListener("click", async () => {
                try {
                    await showItemDeletePreview(item);
                } catch (error) {
                    setStatus(dom.createItemStatus, error.message, "bad");
                }
            });
        }

        updatePageInfo(state.items, dom.itemsPageInfo, dom.itemsPrevBtn, dom.itemsNextBtn);
    }

    async function loadRecipes() {
        const q = encodeURIComponent(state.recipes.q);
        const sort = encodeURIComponent(state.recipes.sort);
        const data = await api(`/api/admin/recipes?limit=${PAGE_SIZE}&offset=${state.recipes.offset}&q=${q}&sort=${sort}`);
        state.recipes.rows = data.items;
        state.recipes.total = data.total;
        renderRecipes();
    }

    function renderRecipes() {
        dom.recipesBody.innerHTML = "";

        for (const row of state.recipes.rows) {
            const tr = document.createElement("tr");
            const editing = state.editingRecipeId === row.id;
            tr.innerHTML = editing
                ? `
              <td>${row.id}</td>
              <td><input id="recipe-left-${row.id}" value="${row.input_a_name}" /></td>
              <td><input id="recipe-right-${row.id}" value="${row.input_b_name}" /></td>
              <td><input id="recipe-output-${row.id}" value="${row.output_name}" /></td>
              <td>
                <button id="save-recipe-${row.id}">Save</button>
                <button id="cancel-recipe-${row.id}">Cancel</button>
                <button id="delete-recipe-${row.id}">Delete</button>
              </td>
            `
                : `
              <td>${row.id}</td>
              <td>${row.input_a_name}</td>
              <td>${row.input_b_name}</td>
              <td>${row.output_name}</td>
              <td>
                <button id="edit-recipe-${row.id}">Edit</button>
                <button id="delete-recipe-${row.id}">Delete</button>
              </td>
            `;

            dom.recipesBody.appendChild(tr);

            const editBtn = tr.querySelector(`#edit-recipe-${row.id}`);
            if (editBtn) {
                editBtn.addEventListener("click", () => {
                    state.editingRecipeId = row.id;
                    renderRecipes();
                });
            }

            const saveBtn = tr.querySelector(`#save-recipe-${row.id}`);
            if (saveBtn) {
                saveBtn.addEventListener("click", async () => {
                    const leftName = tr.querySelector(`#recipe-left-${row.id}`).value.trim();
                    const rightName = tr.querySelector(`#recipe-right-${row.id}`).value.trim();
                    const outputName = tr.querySelector(`#recipe-output-${row.id}`).value.trim();

                    try {
                        const [leftId, rightId, outputId] = await Promise.all([
                            resolveItemIdSmart(leftName, "Left Item"),
                            resolveItemIdSmart(rightName, "Right Item"),
                            resolveItemIdSmart(outputName, "Output Item"),
                        ]);

                        await api(`/api/recipes/${row.id}`, {
                            method: "PUT",
                            body: JSON.stringify({
                                left_item_id: leftId,
                                right_item_id: rightId,
                                output_item_id: outputId,
                            }),
                        });
                        state.editingRecipeId = null;
                        setStatus(dom.createRecipeStatus, "Recipe updated.", "good");
                        await Promise.all([loadRecipes(), loadUnresolved(), loadUnrelated()]);
                    } catch (error) {
                        setStatus(dom.createRecipeStatus, error.message, "bad");
                    }
                });
            }

            const cancelBtn = tr.querySelector(`#cancel-recipe-${row.id}`);
            if (cancelBtn) {
                cancelBtn.addEventListener("click", () => {
                    state.editingRecipeId = null;
                    renderRecipes();
                });
            }

            tr.querySelector(`#delete-recipe-${row.id}`).addEventListener("click", async () => {
                if (!window.confirm(`Delete recipe #${row.id}?`)) {
                    return;
                }
                try {
                    await api(`/api/recipes/${row.id}`, { method: "DELETE" });
                    if (state.editingRecipeId === row.id) {
                        state.editingRecipeId = null;
                    }
                    setStatus(dom.createRecipeStatus, "Recipe deleted.", "good");
                    await Promise.all([loadRecipes(), loadUnresolved(), loadUnrelated()]);
                } catch (error) {
                    setStatus(dom.createRecipeStatus, error.message, "bad");
                }
            });
        }

        updatePageInfo(state.recipes, dom.recipesPageInfo, dom.recipesPrevBtn, dom.recipesNextBtn);
    }

    async function loadUnresolved() {
        const q = encodeURIComponent(state.unresolved.q);
        const sort = encodeURIComponent(state.unresolved.sort);
        const data = await api(`/api/unresolved?limit=${PAGE_SIZE}&offset=${state.unresolved.offset}&q=${q}&sort=${sort}`);
        state.unresolved.rows = data.items;
        state.unresolved.total = data.total;
        renderUnresolved();
    }

    function renderUnresolved() {
        dom.unresolvedBody.innerHTML = "";
        for (const row of state.unresolved.rows) {
            const key = `${row.input_a_id}-${row.input_b_id}`;
            const tr = document.createElement("tr");
            tr.innerHTML = `
          <td>${key}</td>
          <td>${row.input_a_name} + ${row.input_b_name}</td>
          <td>${row.occurrences}</td>
          <td>
            <input id="existing-${key}" placeholder="existing output name" />
            <input id="new-${key}" placeholder="or new item name" />
            <button id="resolve-${key}">Resolve</button>
            <button id="unrelated-${key}">Mark Unrelated</button>
          </td>
        `;
            dom.unresolvedBody.appendChild(tr);

            tr.querySelector(`#resolve-${key}`).addEventListener("click", async () => {
                const outputName = tr.querySelector(`#existing-${key}`).value.trim();
                const newName = tr.querySelector(`#new-${key}`).value.trim();
                if (!outputName && !newName) {
                    alert("Provide existing output name or new item name.");
                    return;
                }

                const payload = {
                    left_item_id: row.input_a_id,
                    right_item_id: row.input_b_id,
                };
                if (outputName) {
                    payload.output_item_name = outputName;
                }
                if (newName) {
                    payload.new_item_name = newName;
                }

                await api("/api/unresolved/resolve-pair", {
                    method: "POST",
                    body: JSON.stringify(payload),
                });

                await Promise.all([loadUnresolved(), loadRecipes(), loadItems()]);
            });

            tr.querySelector(`#unrelated-${key}`).addEventListener("click", async () => {
                await api("/api/unrelated", {
                    method: "POST",
                    body: JSON.stringify({ left_item_id: row.input_a_id, right_item_id: row.input_b_id }),
                });
                await Promise.all([loadUnresolved(), loadUnrelated()]);
            });
        }

        updatePageInfo(state.unresolved, dom.unresolvedPageInfo, dom.unresolvedPrevBtn, dom.unresolvedNextBtn);
    }

    async function loadUnrelated() {
        const q = encodeURIComponent(state.unrelated.q);
        const sort = encodeURIComponent(state.unrelated.sort);
        const data = await api(`/api/unrelated?limit=${PAGE_SIZE}&offset=${state.unrelated.offset}&q=${q}&sort=${sort}`);
        state.unrelated.rows = data.items;
        state.unrelated.total = data.total;
        renderUnrelated();
    }

    function renderUnrelated() {
        dom.unrelatedBody.innerHTML = "";
        for (const row of state.unrelated.rows) {
            const tr = document.createElement("tr");
            tr.innerHTML = `
          <td>${row.id}</td>
          <td>${row.input_a_name} + ${row.input_b_name}</td>
          <td>${row.note || ""}</td>
          <td><button id="remove-unrelated-${row.id}">Remove Label</button></td>
        `;
            dom.unrelatedBody.appendChild(tr);

            tr.querySelector(`#remove-unrelated-${row.id}`).addEventListener("click", async () => {
                await api(`/api/unrelated/${row.id}`, { method: "DELETE" });
                await Promise.all([loadUnrelated(), loadUnresolved()]);
            });
        }

        updatePageInfo(state.unrelated, dom.unrelatedPageInfo, dom.unrelatedPrevBtn, dom.unrelatedNextBtn);
    }

    async function createItem() {
        const name = dom.newItemName.value.trim();
        if (!name) {
            setStatus(dom.createItemStatus, "Enter an item name.", "bad");
            return;
        }
        try {
            await api("/api/items", {
                method: "POST",
                body: JSON.stringify({ name }),
            });
            dom.newItemName.value = "";
            setStatus(dom.createItemStatus, "Item created.", "good");
            await Promise.all([loadItems(), loadUnresolved()]);
        } catch (error) {
            setStatus(dom.createItemStatus, error.message, "bad");
        }
    }

    async function createRecipe() {
        const leftName = dom.recipeLeftName.value.trim();
        const rightName = dom.recipeRightName.value.trim();
        const outputName = dom.recipeOutputName.value.trim();
        if (!leftName || !rightName || !outputName) {
            setStatus(dom.createRecipeStatus, "Provide left, right, and output names.", "bad");
            return;
        }

        try {
            const [leftId, rightId, outputId] = await Promise.all([
                resolveItemIdSmart(leftName, "Left Item"),
                resolveItemIdSmart(rightName, "Right Item"),
                resolveItemIdSmart(outputName, "Output Item"),
            ]);

            await api("/api/recipes", {
                method: "POST",
                body: JSON.stringify({ left_item_id: leftId, right_item_id: rightId, output_item_id: outputId }),
            });

            dom.recipeLeftName.value = "";
            dom.recipeRightName.value = "";
            dom.recipeOutputName.value = "";
            setStatus(dom.createRecipeStatus, "Recipe created.", "good");
            await Promise.all([loadRecipes(), loadUnresolved(), loadUnrelated()]);
        } catch (error) {
            setStatus(dom.createRecipeStatus, error.message, "bad");
        }
    }

    return {
        loadItems,
        loadRecipes,
        loadUnresolved,
        loadUnrelated,
        createItem,
        createRecipe,
    };
}
