import { api } from "../shared/api.js";
import { rand } from "../shared/math.js";
import { getGameDom, setStatus } from "./dom.js";
import { createBoardEngine } from "./board.js";
import { createGameState } from "./state.js";

export function initGame() {
    const dom = getGameDom();
    const state = createGameState();

    function evaluateWinLose(timeUp = false) {
        if (!state.activeLevel) {
            return;
        }

        if (timeUp) {
            setStatus(dom, "Time is up.", "bad");
            return;
        }

        if (state.tokens.length === 1 && state.tokens[0].itemId === state.activeLevel.goal_item_id) {
            setStatus(dom, "Level cleared.", "good");
        } else {
            setStatus(dom, "", "");
        }
    }

    const board = createBoardEngine(dom, state, { evaluateWinLose });

    function startTimer(seconds) {
        if (state.timerHandle) {
            clearInterval(state.timerHandle);
        }
        state.remainingSeconds = seconds;
        dom.timerLabel.textContent = String(state.remainingSeconds);
        state.timerHandle = setInterval(() => {
            state.remainingSeconds -= 1;
            dom.timerLabel.textContent = String(Math.max(state.remainingSeconds, 0));
            if (state.remainingSeconds <= 0) {
                clearInterval(state.timerHandle);
                state.timerHandle = null;
                evaluateWinLose(true);
            }
        }, 1000);
    }

    async function loadLevel(levelId) {
        const level = await api(`/api/levels/${levelId}`);
        state.activeLevel = level;
        dom.goalLabel.textContent = `${level.goal_name}`;
        board.resetBoard();
        setStatus(dom, "", "");

        const boardRect = dom.board.getBoundingClientRect();
        for (const entry of level.start_items) {
            for (let i = 0; i < entry.quantity; i += 1) {
                board.createToken(
                    entry.item_id,
                    entry.item_name,
                    rand(12, Math.max(20, boardRect.width - 120)),
                    rand(12, Math.max(20, boardRect.height - 70)),
                );
            }
        }

        startTimer(level.timer_seconds);
    }

    async function renderLevels() {
        const levels = await api("/api/levels");
        dom.levelsEl.innerHTML = "";

        for (const level of levels) {
            const card = document.createElement("div");
            card.className = "level-item";
            card.innerHTML = `
      <strong>${level.name}</strong><br>
      Goal: ${level.goal_name}<br>
      ${level.timer_seconds}s
    `;

            const startBtn = document.createElement("button");
            startBtn.textContent = "Play";
            startBtn.addEventListener("click", () => loadLevel(level.id));

            card.appendChild(document.createElement("br"));
            card.appendChild(startBtn);
            dom.levelsEl.appendChild(card);
        }

        if (levels.length > 0) {
            loadLevel(levels[0].id);
        }
    }

    renderLevels().catch(() => setStatus(dom, "Failed to load levels", "bad"));
}
