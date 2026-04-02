import { api } from "../shared/api.js";
import { overlapArea } from "../shared/math.js";
import { renderTokenCount, setStatus } from "./dom.js";

export function createBoardEngine(dom, state, hooks) {
    function removeToken(tokenId) {
        const idx = state.tokens.findIndex((t) => t.id === tokenId);
        if (idx >= 0) {
            state.tokens[idx].el.remove();
            state.tokens.splice(idx, 1);
        }
        renderTokenCount(dom, state);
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
        renderTokenCount(dom, state);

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
            try {
                const res = await api("/api/split", {
                    method: "POST",
                    body: JSON.stringify({ item_id: itemId }),
                });
                if (!res.found) {
                    return;
                }

                const rect = el.getBoundingClientRect();
                const boardRect = dom.board.getBoundingClientRect();
                const baseX = rect.left - boardRect.left;
                const baseY = rect.top - boardRect.top;

                removeToken(tokenId);
                createToken(res.left_item.id, res.left_item.name, baseX - 26, baseY + 6);
                createToken(res.right_item.id, res.right_item.name, baseX + 26, baseY + 6);
                hooks.evaluateWinLose();
            } catch (_) {
                setStatus(dom, "Split failed", "bad");
            }
        });

        return token;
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

        try {
            const res = await api("/api/merge", {
                method: "POST",
                body: JSON.stringify({
                    left_item_id: primary.itemId,
                    right_item_id: best.itemId,
                }),
            });

            if (!res.found) {
                setStatus(dom, "No recipe for this pair yet. Logged in unresolved combos.", "");
                return;
            }

            const aRect = primary.el.getBoundingClientRect();
            const bRect = best.el.getBoundingClientRect();
            const boardRect = dom.board.getBoundingClientRect();
            const centerX = (aRect.left + bRect.left) / 2 - boardRect.left;
            const centerY = (aRect.top + bRect.top) / 2 - boardRect.top;

            removeToken(primary.id);
            removeToken(best.id);

            const merged = createToken(res.output_item_id, res.output_name, centerX, centerY);
            merged.el.classList.add("merge-pop");
            setTimeout(() => merged.el.classList.remove("merge-pop"), 340);
            hooks.evaluateWinLose();
        } catch (_) {
            setStatus(dom, "Merge failed", "bad");
        }
    }

    function resetBoard() {
        for (const token of state.tokens) {
            token.el.remove();
        }
        state.tokens = [];
        renderTokenCount(dom, state);
    }

    return {
        createToken,
        removeToken,
        resetBoard,
    };
}
