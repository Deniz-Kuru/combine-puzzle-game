import { overlapArea } from "../shared/math.js";

export function createDesignerBoard(ctx, hooks) {
    const { api, dom, state, updateTokenCount, setDesignerStatus, openDefineReverseModal, closeSplitChoiceModal } = ctx;

    function removeToken(tokenId) {
        const idx = state.tokens.findIndex((t) => t.id === tokenId);
        if (idx >= 0) {
            state.tokens[idx].el.remove();
            state.tokens.splice(idx, 1);
        }
        updateTokenCount();
    }

    function createToken(itemId, name, x, y) {
        const tokenId = crypto.randomUUID();
        const el = document.createElement("div");
        el.className = "token";
        el.textContent = name;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        dom.board.appendChild(el);

        const token = { id: tokenId, itemId, name, el };
        state.tokens.push(token);
        updateTokenCount();

        el.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            el.setPointerCapture(event.pointerId);
            const rect = el.getBoundingClientRect();
            state.dragState = {
                tokenId,
                offsetX: event.clientX - rect.left,
                offsetY: event.clientY - rect.top,
            };
            el.classList.add("dragging");
        });

        el.addEventListener("pointermove", (event) => {
            if (!state.dragState || state.dragState.tokenId !== tokenId) {
                return;
            }
            const boardRect = dom.board.getBoundingClientRect();
            const nextX = event.clientX - boardRect.left - state.dragState.offsetX;
            const nextY = event.clientY - boardRect.top - state.dragState.offsetY;
            el.style.left = `${Math.max(0, nextX)}px`;
            el.style.top = `${Math.max(0, nextY)}px`;
        });

        el.addEventListener("pointerup", async () => {
            if (!state.dragState || state.dragState.tokenId !== tokenId) {
                return;
            }
            el.classList.remove("dragging");
            state.dragState = null;
            await tryMerge(tokenId);
        });

        el.addEventListener("contextmenu", async (event) => {
            event.preventDefault();
            await requestSplitChoices(tokenId);
        });

        return token;
    }

    function clearBoard() {
        for (const token of state.tokens) {
            token.el.remove();
        }
        state.tokens = [];
        updateTokenCount();
    }

    async function requestSplitChoices(tokenId) {
        const token = state.tokens.find((t) => t.id === tokenId);
        if (!token) {
            return;
        }

        const data = await api(`/api/deconstruct/${token.itemId}?depth=1`);
        const branches = data.branches || [];
        if (branches.length === 0) {
            const now = Date.now();
            const isDoubleRightClick = state.lastNoReverseHint.tokenId === tokenId && now - state.lastNoReverseHint.at < 700;
            state.lastNoReverseHint = { tokenId, at: now };

            if (isDoubleRightClick) {
                openDefineReverseModal(token);
                return;
            }

            setDesignerStatus("No reverse recipes for this token. Double right-click to define constructors.", "");
            return;
        }

        if (branches.length === 1) {
            applySplitBranch(tokenId, branches[0]);
            return;
        }

        state.pendingSplit = { tokenId, branches };
        dom.splitChoiceList.innerHTML = branches
            .map((b, idx) => `<div class="modal-list-row"><span class="modal-list-label">Recipe #${b.recipe_id}: ${b.left.name} + ${b.right.name}</span><button data-branch-index="${idx}">Use</button></div>`)
            .join("");

        for (const btn of dom.splitChoiceList.querySelectorAll("button[data-branch-index]")) {
            btn.addEventListener("click", () => {
                const idx = Number(btn.getAttribute("data-branch-index"));
                const splitCtx = state.pendingSplit;
                closeSplitChoiceModal();
                if (splitCtx) {
                    applySplitBranch(splitCtx.tokenId, splitCtx.branches[idx]);
                }
            });
        }

        dom.splitChoiceModal.classList.remove("hidden");
    }

    function applySplitBranch(tokenId, branch) {
        const token = state.tokens.find((t) => t.id === tokenId);
        if (!token) {
            return;
        }

        const rect = token.el.getBoundingClientRect();
        const boardRect = dom.board.getBoundingClientRect();
        const baseX = rect.left - boardRect.left;
        const baseY = rect.top - boardRect.top;

        removeToken(tokenId);
        createToken(branch.left.id, branch.left.name, baseX - 28, baseY + 8);
        createToken(branch.right.id, branch.right.name, baseX + 28, baseY + 8);
        setDesignerStatus(`Split via recipe #${branch.recipe_id}.`, "");
    }

    async function tryMerge(primaryTokenId) {
        const primary = state.tokens.find((t) => t.id === primaryTokenId);
        if (!primary) {
            return;
        }

        const primaryRect = primary.el.getBoundingClientRect();
        let best = null;
        let bestArea = 0;

        for (const candidate of state.tokens) {
            if (candidate.id === primary.id) {
                continue;
            }
            const area = overlapArea(primaryRect, candidate.el.getBoundingClientRect());
            if (area > bestArea) {
                best = candidate;
                bestArea = area;
            }
        }

        if (!best || bestArea < 280) {
            return;
        }

        const aRect = primary.el.getBoundingClientRect();
        const bRect = best.el.getBoundingClientRect();
        const boardRect = dom.board.getBoundingClientRect();
        const centerX = (aRect.left + bRect.left) / 2 - boardRect.left;
        const centerY = (aRect.top + bRect.top) / 2 - boardRect.top;

        const merge = await api("/api/merge", {
            method: "POST",
            body: JSON.stringify({
                left_item_id: primary.itemId,
                right_item_id: best.itemId,
            }),
        });

        if (merge.found) {
            removeToken(primary.id);
            removeToken(best.id);
            const merged = createToken(merge.output_item_id, merge.output_name, centerX, centerY);
            merged.el.classList.add("merge-pop");
            setTimeout(() => merged.el.classList.remove("merge-pop"), 340);
            setDesignerStatus("Merged with existing recipe.", "good");
            return;
        }

        if (merge.unrelated) {
            setDesignerStatus("This pair is marked unrelated.", "bad");
            return;
        }

        state.pendingDefine = {
            leftTokenId: primary.id,
            rightTokenId: best.id,
            leftItemId: primary.itemId,
            leftName: primary.name,
            rightItemId: best.itemId,
            rightName: best.name,
            centerX,
            centerY,
        };

        dom.defineRecipePairLabel.textContent = `${primary.name} + ${best.name}`;
        dom.defineRecipeOutputName.value = "";
        dom.defineRecipeStatus.textContent = "";
        dom.defineRecipeModal.classList.remove("hidden");
    }

    function createMergedToken(outputId, outputName, x, y) {
        const merged = createToken(outputId, outputName, x, y);
        merged.el.classList.add("merge-pop");
        setTimeout(() => merged.el.classList.remove("merge-pop"), 340);
    }

    return {
        createToken,
        removeToken,
        clearBoard,
        createMergedToken,
    };
}
