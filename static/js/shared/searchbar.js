const WORD_SPLIT_REGEX = /[^a-z0-9]+/;

export function normalizeSearchText(value) {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
}

function asArray(value) {
    if (Array.isArray(value)) {
        return value;
    }
    if (value === undefined || value === null) {
        return [];
    }
    return [value];
}

function getPrefixMatchRank(query, candidate) {
    const normalizedQuery = normalizeSearchText(query);
    const normalizedCandidate = normalizeSearchText(candidate);

    if (!normalizedQuery || !normalizedCandidate) {
        return null;
    }

    if (normalizedCandidate.startsWith(normalizedQuery)) {
        return 0;
    }

    const words = normalizedCandidate.split(WORD_SPLIT_REGEX).filter(Boolean);
    for (let index = 0; index < words.length; index += 1) {
        if (words[index].startsWith(normalizedQuery)) {
            return index + 1;
        }
    }

    return null;
}

export class CommonSearchBar {
    constructor({
        input,
        searchSubject = "results",
        maxResults = 6,
        onQueryChange = null,
        getResults = () => [],
        getSearchText = (item) => item?.name ?? "",
        renderResult = (item) => item?.name ?? "",
        onSelect = null,
    }) {
        if (!input) {
            throw new Error("CommonSearchBar requires an input element.");
        }

        this.input = input;
        this.searchSubject = searchSubject;
        this.maxResults = maxResults;
        this.onQueryChange = onQueryChange;
        this.getResults = getResults;
        this.getSearchText = getSearchText;
        this.renderResult = renderResult;
        this.onSelect = onSelect;
        this.requestToken = 0;

        this.attachDropdown();
        this.bindEvents();
    }

    attachDropdown() {
        let wrapper = this.input.parentElement;
        if (!wrapper || !wrapper.classList.contains("searchbar-wrap")) {
            wrapper = document.createElement("div");
            wrapper.className = "searchbar-wrap";
            this.input.parentNode.insertBefore(wrapper, this.input);
            wrapper.appendChild(this.input);
        }

        this.input.setAttribute("autocomplete", "off");

        this.resultsEl = document.createElement("div");
        this.resultsEl.className = "searchbar-results hidden";
        wrapper.appendChild(this.resultsEl);
    }

    bindEvents() {
        this.input.addEventListener("input", () => {
            void this.handleInput();
        });

        this.input.addEventListener("focus", () => {
            if (normalizeSearchText(this.input.value)) {
                this.renderMatches(normalizeSearchText(this.input.value));
            }
        });

        this.input.addEventListener("blur", () => {
            window.setTimeout(() => this.hideMatches(), 120);
        });
    }

    async handleInput() {
        const query = normalizeSearchText(this.input.value);
        if (this.input.value !== query) {
            this.input.value = query;
        }

        const token = ++this.requestToken;
        if (this.onQueryChange) {
            await this.onQueryChange(query);
        }

        if (token !== this.requestToken) {
            return;
        }

        this.renderMatches(query);
    }

    renderMatches(query) {
        const normalizedQuery = normalizeSearchText(query);
        if (!normalizedQuery) {
            this.hideMatches();
            return;
        }

        const source = Array.isArray(this.getResults?.()) ? this.getResults() : [];
        const matches = source
            .map((item) => {
                const candidates = asArray(this.getSearchText(item));
                const ranks = candidates
                    .map((candidate) => getPrefixMatchRank(normalizedQuery, candidate))
                    .filter((rank) => rank !== null);

                if (!ranks.length) {
                    return null;
                }

                return {
                    item,
                    rank: Math.min(...ranks),
                    label: this.renderResult(item),
                };
            })
            .filter(Boolean)
            .sort((left, right) => {
                if (left.rank !== right.rank) {
                    return left.rank - right.rank;
                }
                return left.label.localeCompare(right.label);
            })
            .slice(0, this.maxResults);

        this.resultsEl.innerHTML = "";

        if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "searchbar-empty";
            empty.textContent = `No ${this.searchSubject} match \"${normalizedQuery}\".`;
            this.resultsEl.appendChild(empty);
            this.resultsEl.classList.remove("hidden");
            return;
        }

        for (const match of matches) {
            const row = document.createElement(this.onSelect ? "button" : "div");
            row.className = "searchbar-result";
            row.textContent = match.label;

            if (this.onSelect) {
                row.type = "button";
                row.addEventListener("click", async () => {
                    this.input.value = normalizeSearchText(match.label);
                    await this.onSelect(match.item, normalizedQuery);
                    this.hideMatches();
                });
            }

            this.resultsEl.appendChild(row);
        }

        this.resultsEl.classList.remove("hidden");
    }

    hideMatches() {
        this.resultsEl.classList.add("hidden");
    }
}
