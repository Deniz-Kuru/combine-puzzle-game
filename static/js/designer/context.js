import { api } from "../shared/api.js";

export function createDesignerContext() {
    const dom = {
        levelSearch: document.getElementById("levelSearch"),
        existingLevelSelect: document.getElementById("existingLevelSelect"),
        loadLevelBtn: document.getElementById("loadLevelBtn"),
        newLevelBtn: document.getElementById("newLevelBtn"),
        deleteLevelBtn: document.getElementById("deleteLevelBtn"),
        goalItemSearch: document.getElementById("goalItemSearch"),
        goalItemSelect: document.getElementById("goalItemSelect"),
        levelName: document.getElementById("levelName"),
        timerSeconds: document.getElementById("timerSeconds"),
        resetGoalBtn: document.getElementById("resetGoalBtn"),
        saveLevelBtn: document.getElementById("saveLevelBtn"),
        saveStatus: document.getElementById("saveStatus"),
        goalLabel: document.getElementById("goalLabel"),
        tokenCountLabel: document.getElementById("tokenCountLabel"),
        designerStatus: document.getElementById("designerStatus"),
        board: document.getElementById("board"),

        splitChoiceModal: document.getElementById("splitChoiceModal"),
        splitChoiceList: document.getElementById("splitChoiceList"),
        splitChoiceCancelBtn: document.getElementById("splitChoiceCancelBtn"),

        defineRecipeModal: document.getElementById("defineRecipeModal"),
        defineRecipePairLabel: document.getElementById("defineRecipePairLabel"),
        defineRecipeOutputName: document.getElementById("defineRecipeOutputName"),
        defineRecipeStatus: document.getElementById("defineRecipeStatus"),
        defineRecipeCreateBtn: document.getElementById("defineRecipeCreateBtn"),
        defineRecipeUnrelatedBtn: document.getElementById("defineRecipeUnrelatedBtn"),
        defineRecipeCancelBtn: document.getElementById("defineRecipeCancelBtn"),

        defineReverseModal: document.getElementById("defineReverseModal"),
        defineReverseTargetLabel: document.getElementById("defineReverseTargetLabel"),
        defineReverseLeftName: document.getElementById("defineReverseLeftName"),
        defineReverseRightName: document.getElementById("defineReverseRightName"),
        defineReverseStatus: document.getElementById("defineReverseStatus"),
        defineReverseCreateBtn: document.getElementById("defineReverseCreateBtn"),
        defineReverseCancelBtn: document.getElementById("defineReverseCancelBtn"),
    };

    const state = {
        items: [],
        itemMap: new Map(),
        levels: [],
        currentLevelId: null,
        tokens: [],
        dragState: null,
        pendingSplit: null,
        pendingDefine: null,
        pendingReverse: null,
        lastNoReverseHint: { tokenId: null, at: 0 },
    };

    function setDesignerStatus(text, mode = "") {
        dom.designerStatus.textContent = text;
        dom.designerStatus.className = `status ${mode}`;
    }

    function updateTokenCount() {
        dom.tokenCountLabel.textContent = String(state.tokens.length);
    }

    function itemOptions() {
        return state.items.map((i) => `<option value="${i.id}">${i.name}</option>`).join("");
    }

    function getItemName(itemId) {
        return state.itemMap.get(itemId) || `Item ${itemId}`;
    }

    async function refreshItems() {
        state.items = await api("/api/items");
        state.itemMap = new Map(state.items.map((i) => [i.id, i.name]));
        dom.goalItemSelect.innerHTML = itemOptions();
    }

    function levelOptions() {
        if (!state.levels.length) {
            return '<option value="">No saved levels</option>';
        }
        return state.levels.map((level) => `<option value="${level.id}">#${level.id} ${level.name}</option>`).join("");
    }

    async function refreshLevels() {
        state.levels = await api("/api/levels?include_unpublished=true");
        dom.existingLevelSelect.innerHTML = levelOptions();
        if (state.currentLevelId) {
            dom.existingLevelSelect.value = String(state.currentLevelId);
        }
    }

    function setCurrentLevel(levelId) {
        state.currentLevelId = levelId;
        dom.existingLevelSelect.value = levelId ? String(levelId) : "";
        dom.deleteLevelBtn.disabled = !levelId;
        dom.saveLevelBtn.textContent = levelId ? "Save Changes To Current Level" : "Save Level From Current Board";
    }

    function closeSplitChoiceModal() {
        state.pendingSplit = null;
        dom.splitChoiceModal.classList.add("hidden");
        dom.splitChoiceList.innerHTML = "";
    }

    function closeDefineRecipeModal() {
        state.pendingDefine = null;
        dom.defineRecipeModal.classList.add("hidden");
        dom.defineRecipeStatus.textContent = "";
    }

    function openDefineReverseModal(token) {
        state.pendingReverse = { tokenId: token.id, itemId: token.itemId, itemName: token.name };
        dom.defineReverseTargetLabel.textContent = `Target item: ${token.name}`;
        dom.defineReverseLeftName.value = "";
        dom.defineReverseRightName.value = "";
        dom.defineReverseStatus.textContent = "";
        dom.defineReverseModal.classList.remove("hidden");
    }

    function closeDefineReverseModal() {
        state.pendingReverse = null;
        dom.defineReverseModal.classList.add("hidden");
        dom.defineReverseStatus.textContent = "";
    }

    async function resolveOrCreateItemIdByName(name) {
        const clean = name.trim();
        if (!clean) {
            throw new Error("Output item name is required");
        }
        const lookup = await api(`/api/admin/item-lookup?name=${encodeURIComponent(clean)}&limit=1`);
        if (lookup.found) {
            return lookup.item.id;
        }
        const created = await api("/api/items", {
            method: "POST",
            body: JSON.stringify({ name: clean }),
        });
        await refreshItems();
        return created.id;
    }

    return {
        api,
        dom,
        state,
        setDesignerStatus,
        updateTokenCount,
        getItemName,
        refreshItems,
        refreshLevels,
        setCurrentLevel,
        closeSplitChoiceModal,
        closeDefineRecipeModal,
        openDefineReverseModal,
        closeDefineReverseModal,
        resolveOrCreateItemIdByName,
    };
}
