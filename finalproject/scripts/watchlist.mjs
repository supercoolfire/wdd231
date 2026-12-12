const KEY = 'pfd-watchlist';

/** @returns {string[]} */
export const getWatchlist = () => JSON.parse(localStorage.getItem(KEY)) || [];

const save = (list) => localStorage.setItem(KEY, JSON.stringify(list));

/** @param {string} symbol @returns {boolean} */
export const inWatchlist = (symbol) => getWatchlist().includes(symbol.toUpperCase());

export const addToWatchlist = (symbol) => {
    const list = getWatchlist();
    const sym  = symbol.toUpperCase();
    if (!list.includes(sym)) save([...list, sym]);
};

export const removeFromWatchlist = (symbol) => {
    save(getWatchlist().filter(s => s !== symbol.toUpperCase()));
};

export const clearWatchlist = () => localStorage.removeItem(KEY);
