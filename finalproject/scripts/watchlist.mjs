/**
 * watchlist.mjs — Personal Finance Dashboard: watchlist localStorage helpers
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Get, add, remove, and check the user saved watchlist,
 *              stored as a JSON array of ticker symbols in localStorage.
 * Version: 1.0
 *
 * Usage: import { getWatchlist, addToWatchlist, removeFromWatchlist, inWatchlist } from './watchlist.mjs';
 */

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
