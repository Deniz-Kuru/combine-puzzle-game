export function getGameDom() {
    return {
        board: document.getElementById("board"),
        levelSearch: document.getElementById("levelSearch"),
        levelsEl: document.getElementById("levels"),
        goalLabel: document.getElementById("goalLabel"),
        timerLabel: document.getElementById("timerLabel"),
        tokenCountLabel: document.getElementById("tokenCountLabel"),
        statusLabel: document.getElementById("statusLabel"),
    };
}

export function setStatus(dom, text, mode = "") {
    dom.statusLabel.textContent = text;
    dom.statusLabel.className = `status ${mode}`;
}

export function renderTokenCount(dom, state) {
    dom.tokenCountLabel.textContent = String(state.tokens.length);
}
