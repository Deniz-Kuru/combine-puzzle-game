import { CommonSearchBar } from "../shared/searchbar.js";
import { createDesignerContext } from "./context.js";
import { createDesignerBoard } from "./board.js";
import { createDesignerWorkflows } from "./workflows.js";

export async function initDesigner() {
    const ctx = createDesignerContext();
    const board = createDesignerBoard(ctx, {});
    const flows = createDesignerWorkflows(ctx, board);

    await ctx.refreshItems();
    await ctx.refreshLevels();
    if (ctx.state.items.length > 0) {
        ctx.dom.goalItemSelect.value = String(ctx.state.items[0].id);
    }

    new CommonSearchBar({
        input: ctx.dom.levelSearch,
        searchSubject: "levels",
        getResults: () => ctx.state.levels,
        getSearchText: (level) => [level.name, `level ${level.id}`],
        renderResult: (level) => `#${level.id} ${level.name}`,
        onSelect: async (level) => {
            ctx.dom.existingLevelSelect.value = String(level.id);
            ctx.setCurrentLevel(level.id);
            ctx.setDesignerStatus(`Selected level #${level.id}. Click Load Level to open it.`, "");
        },
    });

    new CommonSearchBar({
        input: ctx.dom.goalItemSearch,
        searchSubject: "items",
        getResults: () => ctx.state.items,
        getSearchText: (item) => item.name,
        renderResult: (item) => item.name,
        onSelect: async (item) => {
            ctx.dom.goalItemSelect.value = String(item.id);
            ctx.dom.goalLabel.textContent = item.name;
        },
    });

    function bindItemPickerSearch(input) {
        return new CommonSearchBar({
            input,
            searchSubject: "items",
            getResults: () => ctx.state.items,
            getSearchText: (item) => item.name,
            renderResult: (item) => item.name,
            onSelect: async (item) => {
                input.value = item.name;
            },
        });
    }

    bindItemPickerSearch(ctx.dom.defineRecipeOutputName);
    bindItemPickerSearch(ctx.dom.defineReverseLeftName);
    bindItemPickerSearch(ctx.dom.defineReverseRightName);

    ctx.setCurrentLevel(null);
    flows.loadGoalToken();

    ctx.dom.goalItemSelect.addEventListener("change", () => {
        const goalName = ctx.getItemName(Number(ctx.dom.goalItemSelect.value));
        ctx.dom.goalLabel.textContent = goalName;
        ctx.dom.goalItemSearch.value = goalName.toLowerCase();
    });

    ctx.dom.existingLevelSelect.addEventListener("change", () => {
        const selectedLevel = ctx.state.levels.find((level) => String(level.id) === ctx.dom.existingLevelSelect.value);
        ctx.dom.levelSearch.value = selectedLevel ? selectedLevel.name.toLowerCase() : "";
    });

    ctx.dom.loadLevelBtn.addEventListener("click", flows.loadExistingLevel);
    ctx.dom.newLevelBtn.addEventListener("click", flows.startNewLevel);
    ctx.dom.deleteLevelBtn.addEventListener("click", flows.deleteLevel);
    ctx.dom.resetGoalBtn.addEventListener("click", flows.loadGoalToken);
    ctx.dom.saveLevelBtn.addEventListener("click", flows.saveLevel);
    ctx.dom.splitChoiceCancelBtn.addEventListener("click", ctx.closeSplitChoiceModal);
    ctx.dom.defineRecipeCancelBtn.addEventListener("click", ctx.closeDefineRecipeModal);
    ctx.dom.defineRecipeCreateBtn.addEventListener("click", flows.createRecipeAndMerge);
    ctx.dom.defineRecipeUnrelatedBtn.addEventListener("click", flows.markPairUnrelated);
    ctx.dom.defineReverseCancelBtn.addEventListener("click", ctx.closeDefineReverseModal);
    ctx.dom.defineReverseCreateBtn.addEventListener("click", flows.createReverseRecipeFromModal);
}
