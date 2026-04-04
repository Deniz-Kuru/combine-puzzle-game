import { api } from "../shared/api.js";
import { rand } from "../shared/math.js";
import { CommonSearchBar, normalizeSearchText } from "../shared/searchbar.js";
import { getGameDom, setStatus } from "./dom.js";
import { createBoardEngine } from "./board.js";
import { createGameState } from "./state.js";

const WORD_SPLIT_REGEX = /[^a-z0-9]+/;

function hasWordPrefixMatch(query, candidate) {
    const normalizedQuery = normalizeSearchText(query);
    const normalizedCandidate = normalizeSearchText(candidate);

    if (!normalizedQuery) {
        return true;
    }

    if (!normalizedCandidate) {
        return false;
    }

    if (normalizedCandidate.startsWith(normalizedQuery)) {
        return true;
    }

    return normalizedCandidate
        .split(WORD_SPLIT_REGEX)
        .filter(Boolean)
        .some((word) => word.startsWith(normalizedQuery));
}

export function initGame() {
    const dom = getGameDom();
    const state = createGameState();

    function levelMatchesQuery(level, query) {
        return [level.name, level.goal_name, `level ${level.id}`].some((candidate) => hasWordPrefixMatch(query, candidate));
    }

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

    function renderLevelCards() {
        const query = state.levelSearchQuery;
        const levelsToRender = query
            ? state.levels.filter((level) => levelMatchesQuery(level, query))
            : state.levels;

        dom.levelsEl.innerHTML = "";

        if (!levelsToRender.length) {
            const empty = document.createElement("div");
            empty.className = "level-item";
            empty.textContent = "No levels match this search.";
            dom.levelsEl.appendChild(empty);
            return;
        }

        for (const level of levelsToRender) {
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
    }

    if (dom.levelSearch) {
        new CommonSearchBar({
            input: dom.levelSearch,
            searchSubject: "levels",
            onQueryChange: async (query) => {
                state.levelSearchQuery = query;
                renderLevelCards();
            },
            getResults: () => state.levels,
            getSearchText: (level) => [level.name, level.goal_name, `level ${level.id}`],
            renderResult: (level) => `${level.name} — Goal: ${level.goal_name}`,
            onSelect: async (level) => {
                dom.levelSearch.value = level.name;
                state.levelSearchQuery = normalizeSearchText(level.name);
                renderLevelCards();
                await loadLevel(level.id);
            },
        });
    }

    async function renderLevels() {
        state.levels = await api("/api/levels");
        renderLevelCards();

        if (state.levels.length > 0) {
            await loadLevel(state.levels[0].id);
        }
    }

    renderLevels().catch(() => setStatus(dom, "Failed to load levels", "bad"));
}
