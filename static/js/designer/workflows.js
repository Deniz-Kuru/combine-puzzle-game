export function createDesignerWorkflows(ctx, board) {
    const { api, dom, state, getItemName, setDesignerStatus, closeDefineRecipeModal, closeDefineReverseModal, resolveOrCreateItemIdByName, setCurrentLevel } = ctx;

    function placeStartItems(startItems) {
        board.clearBoard();
        const boardRect = dom.board.getBoundingClientRect();
        const columns = Math.max(1, Math.floor((boardRect.width - 40) / 120));
        let index = 0;

        for (const entry of startItems) {
            for (let count = 0; count < entry.quantity; count += 1) {
                const column = index % columns;
                const row = Math.floor(index / columns);
                const x = 18 + column * 112;
                const y = 18 + row * 76;
                board.createToken(entry.item_id, entry.item_name, x, y);
                index += 1;
            }
        }
    }

    function loadGoalToken() {
        const goalId = Number(dom.goalItemSelect.value);
        const goalName = getItemName(goalId);
        dom.goalLabel.textContent = goalName;
        if (dom.goalItemSearch) {
            dom.goalItemSearch.value = goalName.toLowerCase();
        }
        board.clearBoard();
        board.createToken(goalId, goalName, 140, 120);
        setDesignerStatus("Board reset with goal token.", "");
    }

    async function createRecipeAndMerge() {
        if (!state.pendingDefine) {
            return;
        }

        try {
            const outputName = dom.defineRecipeOutputName.value.trim();
            const outputId = await resolveOrCreateItemIdByName(outputName);

            await api("/api/recipes", {
                method: "POST",
                body: JSON.stringify({
                    left_item_id: state.pendingDefine.leftItemId,
                    right_item_id: state.pendingDefine.rightItemId,
                    output_item_id: outputId,
                }),
            });

            const left = state.tokens.find((t) => t.id === state.pendingDefine.leftTokenId);
            const right = state.tokens.find((t) => t.id === state.pendingDefine.rightTokenId);
            if (left && right) {
                board.removeToken(left.id);
                board.removeToken(right.id);
                board.createMergedToken(outputId, getItemName(outputId), state.pendingDefine.centerX, state.pendingDefine.centerY);
            }

            closeDefineRecipeModal();
            setDesignerStatus("Recipe created and merge applied.", "good");
        } catch (error) {
            dom.defineRecipeStatus.textContent = error.message;
            dom.defineRecipeStatus.className = "status bad";
        }
    }

    async function markPairUnrelated() {
        if (!state.pendingDefine) {
            return;
        }
        try {
            await api("/api/unrelated", {
                method: "POST",
                body: JSON.stringify({
                    left_item_id: state.pendingDefine.leftItemId,
                    right_item_id: state.pendingDefine.rightItemId,
                }),
            });
            closeDefineRecipeModal();
            setDesignerStatus("Pair marked as unrelated.", "");
        } catch (error) {
            dom.defineRecipeStatus.textContent = error.message;
            dom.defineRecipeStatus.className = "status bad";
        }
    }

    async function createReverseRecipeFromModal() {
        if (!state.pendingReverse) {
            return;
        }

        const targetName = state.pendingReverse.itemName;

        try {
            const leftName = dom.defineReverseLeftName.value.trim();
            const rightName = dom.defineReverseRightName.value.trim();
            if (!leftName || !rightName) {
                throw new Error("Both constructor names are required");
            }

            const [leftId, rightId] = await Promise.all([
                resolveOrCreateItemIdByName(leftName),
                resolveOrCreateItemIdByName(rightName),
            ]);

            await api("/api/recipes", {
                method: "POST",
                body: JSON.stringify({
                    left_item_id: leftId,
                    right_item_id: rightId,
                    output_item_id: state.pendingReverse.itemId,
                }),
            });

            const token = state.tokens.find((t) => t.id === state.pendingReverse.tokenId);
            if (token) {
                const rect = token.el.getBoundingClientRect();
                const boardRect = dom.board.getBoundingClientRect();
                const baseX = rect.left - boardRect.left;
                const baseY = rect.top - boardRect.top;

                board.removeToken(token.id);
                board.createToken(leftId, getItemName(leftId), baseX - 28, baseY + 8);
                board.createToken(rightId, getItemName(rightId), baseX + 28, baseY + 8);
            }

            closeDefineReverseModal();
            setDesignerStatus(`Reverse recipe added for ${targetName}.`, "good");
        } catch (error) {
            dom.defineReverseStatus.textContent = error.message;
            dom.defineReverseStatus.className = "status bad";
        }
    }

    function buildStartItemsFromBoard() {
        const counts = new Map();
        for (const token of state.tokens) {
            counts.set(token.itemId, (counts.get(token.itemId) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([itemId, quantity]) => ({ item_id: itemId, quantity }));
    }

    async function loadExistingLevel() {
        const levelId = Number(dom.existingLevelSelect.value);
        if (!levelId) {
            dom.saveStatus.textContent = "Choose a saved level first.";
            dom.saveStatus.className = "status bad";
            return;
        }

        try {
            const level = await api(`/api/levels/${levelId}`);
            setCurrentLevel(level.id);
            dom.levelName.value = level.name;
            if (dom.levelSearch) {
                dom.levelSearch.value = level.name.toLowerCase();
            }
            dom.goalItemSelect.value = String(level.goal_item_id);
            dom.goalLabel.textContent = level.goal_name;
            if (dom.goalItemSearch) {
                dom.goalItemSearch.value = level.goal_name.toLowerCase();
            }
            dom.timerSeconds.value = String(level.timer_seconds);
            placeStartItems(level.start_items);
            dom.saveStatus.textContent = `Loaded level #${level.id}`;
            dom.saveStatus.className = "status good";
        } catch (error) {
            dom.saveStatus.textContent = error.message;
            dom.saveStatus.className = "status bad";
        }
    }

    function startNewLevel() {
        setCurrentLevel(null);
        dom.levelName.value = "";
        if (dom.levelSearch) {
            dom.levelSearch.value = "";
        }
        dom.timerSeconds.value = "120";
        loadGoalToken();
        dom.saveStatus.textContent = "New level draft ready.";
        dom.saveStatus.className = "status";
    }

    async function saveLevel() {
        const startItems = buildStartItemsFromBoard();
        if (startItems.length === 0) {
            dom.saveStatus.textContent = "Board is empty. Add at least one start token.";
            dom.saveStatus.className = "status bad";
            return;
        }

        const payload = {
            name: dom.levelName.value.trim() || "Untitled Level",
            goal_item_id: Number(dom.goalItemSelect.value),
            timer_seconds: Number(dom.timerSeconds.value),
            published: true,
            start_items: startItems,
        };

        try {
            const isUpdate = Boolean(state.currentLevelId);
            const path = state.currentLevelId ? `/api/levels/${state.currentLevelId}` : "/api/levels";
            const method = state.currentLevelId ? "PUT" : "POST";
            const saved = await api(path, {
                method,
                body: JSON.stringify(payload),
            });
            setCurrentLevel(saved.id);
            await ctx.refreshLevels();
            dom.saveStatus.textContent = isUpdate
                ? `Saved changes to level #${saved.id}`
                : `Saved level #${saved.id}`;
            dom.saveStatus.className = "status good";
        } catch (error) {
            dom.saveStatus.textContent = error.message;
            dom.saveStatus.className = "status bad";
        }
    }

    async function deleteLevel() {
        if (!state.currentLevelId) {
            dom.saveStatus.textContent = "Load a level before deleting it.";
            dom.saveStatus.className = "status bad";
            return;
        }

        if (!window.confirm(`Delete level #${state.currentLevelId}?`)) {
            return;
        }

        try {
            const deletedId = state.currentLevelId;
            await api(`/api/levels/${deletedId}`, { method: "DELETE" });
            await ctx.refreshLevels();
            startNewLevel();
            dom.saveStatus.textContent = `Deleted level #${deletedId}`;
            dom.saveStatus.className = "status good";
        } catch (error) {
            dom.saveStatus.textContent = error.message;
            dom.saveStatus.className = "status bad";
        }
    }

    return {
        loadGoalToken,
        loadExistingLevel,
        startNewLevel,
        createRecipeAndMerge,
        markPairUnrelated,
        createReverseRecipeFromModal,
        saveLevel,
        deleteLevel,
    };
}
