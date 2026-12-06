/**
 * api.mjs — Personal Finance Dashboard: Quote orchestrator
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Harmonised quote fetching — Twelve Data primary, Finnhub per-symbol fallback.
 *              For each symbol: TD is tried first. Any symbol where TD fails or returns
 *              zero price is filled by Finnhub — no symbol is fetched twice.
 *              Both APIs write to the same localStorage cache keys so a successful
 *              Finnhub result is reused on the next page load with zero API calls.
 * Version: 1.1
 *
 * Usage:
 *   import { fetchQuotesHarmony, clearQuoteCache, fetchCandles,
 *            formatPrice, formatChange, formatVolume, dirClass, fetchProfile } from './api.mjs';
 *
 * This file re-exports everything pages need so they only require one import.
 */

import {
    fetchQuotes    as tdFetchQuotes,
    fetchCandles,
    clearQuoteCache,
    getPriceOnDate,
    getCandleMinDate,
    getCandleMaxDate,
    formatPrice,
    formatChange,
    formatVolume,
    dirClass,
} from './api-twelvedata.mjs';

import {
    fetchQuote  as finnhubFetchQuote,
    fetchProfile,
} from './api-finnhub.mjs';

// Re-export everything so pages import from api.mjs only
export { fetchCandles, clearQuoteCache, getPriceOnDate, getCandleMinDate, getCandleMaxDate };
export { formatPrice, formatChange, formatVolume, dirClass };
export { fetchProfile };

/** Cache TTL and key must match api-twelvedata.mjs so both APIs share the same cache */
const SHARED_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** How long each API rate-limit window lasts (both TD and Finnhub reset every 60 seconds) */
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

/** localStorage keys for recording when each API last hit its rate limit */
const TD_RATE_LIMIT_HIT_KEY = 'pfd-td-rate-limit-hit';
const FH_RATE_LIMIT_HIT_KEY = 'pfd-fh-rate-limit-hit';

/**
 * Record the timestamp of a rate limit failure for an API.
 * This lets the countdown know when the window resets.
 * @param {'td'|'fh'} apiSource
 */
export const recordRateLimitHit = (apiSource) => {
    let storageKey;
    if (apiSource === 'td') {
        storageKey = TD_RATE_LIMIT_HIT_KEY;
    } else {
        storageKey = FH_RATE_LIMIT_HIT_KEY;
    }
    localStorage.setItem(storageKey, Date.now().toString());
};

/**
 * Returns the milliseconds until the given API's rate limit window resets.
 * Returns 0 if the window has already expired.
 * @param {'td'|'fh'} apiSource
 * @returns {number} ms remaining, 0 if window expired
 */
export const getMsUntilReset = (apiSource) => {
    let storageKey;
    if (apiSource === 'td') {
        storageKey = TD_RATE_LIMIT_HIT_KEY;
    } else {
        storageKey = FH_RATE_LIMIT_HIT_KEY;
    }
    const hitTime   = parseInt(localStorage.getItem(storageKey) || '0', 10);
    if (!hitTime) return 0;
    const elapsed   = Date.now() - hitTime;
    const remaining = RATE_LIMIT_WINDOW_MS - elapsed;
    let result;
    if (remaining > 0) {
        result = remaining;
    } else {
        result = 0;
    }
    return result;
};

/**
 * Returns true if both APIs are currently in a rate-limit cooldown.
 */
export const bothApisOnCooldown = () => {
    const tdOnCooldown = getMsUntilReset('td') > 0;
    const fhOnCooldown = getMsUntilReset('fh') > 0;
    return tdOnCooldown && fhOnCooldown;
};

/**
 * Returns milliseconds until the FIRST API becomes available again.
 * Used by the countdown on the Refresh Quotes button.
 */
export const getMsUntilFirstApiAvailable = () => {
    const tdMs = getMsUntilReset('td');
    const fhMs = getMsUntilReset('fh');
    if (tdMs === 0 || fhMs === 0) return 0; // at least one is already available
    return Math.min(tdMs, fhMs);
};
const quoteCacheKey = (symbol) => {
    return `td-quote-${symbol}`;
};

/**
 * Read a quote from the shared localStorage cache.
 * Returns the cached quote object if valid, or null if missing/expired.
 */
const readFromCache = (symbol) => {
    const cacheKey   = quoteCacheKey(symbol);
    const rawStored  = localStorage.getItem(cacheKey) || 'null';
    const cachedItem = JSON.parse(rawStored);
    const age        = cachedItem ? Date.now() - cachedItem.timestamp : Infinity;
    const isValid    = cachedItem !== null && age < SHARED_CACHE_TTL_MS;
    let result;
    if (isValid) {
        result = cachedItem.quote;
    } else {
        result = null;
    }
    return result;
};

/**
 * Write a normalised quote to the shared localStorage cache under the TD key format.
 * Used by the Finnhub fallback so its results persist across page reloads.
 */
const writeToCache = (symbol, normalisedQuote) => {
    localStorage.setItem(
        quoteCacheKey(symbol),
        JSON.stringify({ quote: normalisedQuote, timestamp: Date.now() })
    );
};

/**
 * Update the visual rate-limit badge for either API.
 * @param {'td'|'fh'} apiSource — which badge to update
 * @param {string} message
 * @param {boolean} [isWarning=false]
 */
const updateStatusBadge = (apiSource, message, isWarning = false) => {
    let badgeId;
    if (apiSource === 'td') {
        badgeId = '#td-rate-badge';
    } else {
        badgeId = '#finnhub-rate-badge';
    }
    const badgeEl = document.querySelector(badgeId);
    if (!badgeEl) return;
    badgeEl.textContent = message;
    let badgeClass;
    if (isWarning) {
        badgeClass = 'rate-badge rate-limit-warning';
    } else {
        badgeClass = 'rate-badge';
    }
    badgeEl.className = badgeClass;
};

/**
 * Convert a raw Finnhub quote (single-letter fields) to the normalised shape
 * that api-twelvedata.mjs uses. This lets both API results be treated identically
 * by the rendering code that reads currentPrice, changeAmount, etc.
 *
 * Finnhub field → normalised name:
 *   c  → currentPrice
 *   d  → changeAmount
 *   dp → changePercent
 *   h  → todayHigh
 *   l  → todayLow
 *   o  → todayOpen
 *   pc → previousClose
 *
 * @param {object} finnhubRawQuote
 * @returns {object} normalised quote matching api-twelvedata.mjs shape
 */
const normaliseFinnhubQuote = (finnhubRawQuote) => ({
    currentPrice:  finnhubRawQuote.c  || 0,
    changeAmount:  finnhubRawQuote.d  || 0,
    changePercent: finnhubRawQuote.dp || 0,
    todayHigh:     finnhubRawQuote.h  || 0,
    todayLow:      finnhubRawQuote.l  || 0,
    todayOpen:     finnhubRawQuote.o  || 0,
    previousClose: finnhubRawQuote.pc || 0,
    // Fields Finnhub /quote does not provide — set to 0 so consumers can safely read them
    volume:        0,
    week52High:    0,
    week52Low:     0,
    isMarketOpen:  false,
    companyName:   '',
});

/**
 * Fetch quotes for all symbols using a TD-primary, Finnhub-gap-fill strategy.
 *
 * Step 1: Serve from localStorage cache (24h TTL) — no API call needed.
 * Step 2: Batch-fetch uncached symbols via Twelve Data (groups of 8).
 *         TD never throws — failed batches return null, those symbols stay missing.
 * Step 3: Collect which symbols TD could not deliver (missing from TD result).
 * Step 4: Fetch only the missing symbols from Finnhub — no symbol is fetched twice.
 *         Finnhub results are written to the shared cache so they survive the next reload.
 *
 * @param {string[]} symbols
 * @returns {Promise<Record<string, object>>} map of symbol → normalised quote
 */
export const fetchQuotesHarmony = async (symbols) => {
    const quoteMap         = {};
    const symbolsNeedingTD = [];

    // Step 1 — serve from cache, queue the rest
    for (const symbol of symbols) {
        const cachedQuote = readFromCache(symbol);
        if (cachedQuote) {
            quoteMap[symbol] = cachedQuote;
        } else {
            symbolsNeedingTD.push(symbol);
        }
    }

    if (!symbolsNeedingTD.length) return quoteMap; // all from cache — zero API calls

    // Step 2 — Twelve Data batch fetch (skip entirely if rate limit window is still active)
    let tdQuoteMap = {};

    if (getMsUntilReset('td') > 0) {
        // TD cooldown is active — bypass it completely, no request will be sent
        updateStatusBadge('td', `Twelve Data: rate limited — delegating to Finnhub`, true);
    } else {
        tdQuoteMap = await tdFetchQuotes(symbolsNeedingTD);
        const tdSuccessCount = Object.keys(tdQuoteMap).length;

        if (tdSuccessCount > 0) {
            updateStatusBadge('td', `Twelve Data: loaded ${tdSuccessCount}/${symbolsNeedingTD.length} symbols`);
        } else {
            updateStatusBadge('td', `Twelve Data: no data returned — Finnhub filling all gaps`, true);
        }
    }

    // Step 3 — sort symbols into "got TD data" vs "need Finnhub"
    const symbolsNeedingFinnhub = [];

    for (const symbol of symbolsNeedingTD) {
        const tdQuote = tdQuoteMap[symbol];
        if (tdQuote && tdQuote.currentPrice > 0) {
            // TD delivered a valid price — already cached by api-twelvedata.mjs
            quoteMap[symbol] = tdQuote;
        } else {
            // TD batch that contained this symbol failed — Finnhub fills the gap
            symbolsNeedingFinnhub.push(symbol);
        }
    }

    // Step 4 — Finnhub gap-fill (only the symbols TD could not deliver)
    if (symbolsNeedingFinnhub.length) {
        updateStatusBadge('fh', `Finnhub: fetching ${symbolsNeedingFinnhub.length} missing symbol(s)`);

        const finnhubAttempts = await Promise.allSettled(
            symbolsNeedingFinnhub.map(symbol =>
                finnhubFetchQuote(symbol).then(rawQuote => ({
                    symbol,
                    normalisedQuote: normaliseFinnhubQuote(rawQuote),
                }))
            )
        );

        let finnhubSuccessCount = 0;

        for (const attempt of finnhubAttempts) {
            if (attempt.status === 'fulfilled' && attempt.value.normalisedQuote.currentPrice > 0) {
                const { symbol, normalisedQuote } = attempt.value;
                quoteMap[symbol] = normalisedQuote;
                writeToCache(symbol, normalisedQuote); // persist so next load uses cache
                finnhubSuccessCount++;
            } else if (attempt.status === 'rejected') {
                console.warn('Finnhub could not load symbol:', attempt.reason?.message);
            }
        }

        let finnhubMessage;
        if (finnhubSuccessCount > 0) {
            finnhubMessage = `Finnhub: filled ${finnhubSuccessCount}/${symbolsNeedingFinnhub.length} symbol(s)`;
        } else {
            finnhubMessage = `Finnhub: could not load any quotes`;
        }
        const finnhubIsWarning = finnhubSuccessCount < symbolsNeedingFinnhub.length;
        updateStatusBadge('fh', finnhubMessage, finnhubIsWarning);
    }

    return quoteMap;
};

/**
 * Single-symbol convenience wrapper using the full harmony strategy.
 * @param {string} symbol
 * @returns {Promise<object|null>}
 */
export const fetchQuote = async (symbol) => {
    const quoteMap = await fetchQuotesHarmony([symbol]);
    const quote    = quoteMap[symbol];
    let result;
    if (quote) {
        result = quote;
    } else {
        result = null;
    }
    return result;
};

