export function rand(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function overlapArea(a, b) {
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return x * y;
}
