export function createGameState() {
    return {
        activeLevel: null,
        tokens: [],
        dragState: null,
        timerHandle: null,
        remainingSeconds: 0,
    };
}
