export async function api(path, options = {}) {
    const response = await fetch(path, {
        headers: { "Content-Type": "application/json" },
        ...options,
    });

    if (!response.ok) {
        let detail = "";
        try {
            const data = await response.json();
            detail = data && data.detail ? `: ${data.detail}` : "";
        } catch (_) {
            detail = "";
        }
        throw new Error(`API ${path} failed${detail}`);
    }

    return response.json();
}
