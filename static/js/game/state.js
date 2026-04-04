export function createGameState() {
    return {
        activeLevel: null,
        levels: [],
        levelSearchQuery: "",
        tokens: [],
        dragState: null,
        timerHandle: null,
        remainingSeconds: 0,
    };
}
