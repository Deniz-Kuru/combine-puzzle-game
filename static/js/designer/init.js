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
    ctx.setCurrentLevel(null);
    flows.loadGoalToken();

    ctx.dom.goalItemSelect.addEventListener("change", () => {
        ctx.dom.goalLabel.textContent = ctx.getItemName(Number(ctx.dom.goalItemSelect.value));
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
