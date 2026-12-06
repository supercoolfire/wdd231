/**
 * api-twelvedata.mjs — Personal Finance Dashboard: Twelve Data API helpers
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Shared async fetch utilities using the Twelve Data REST API.
 *              Quotes cached in localStorage (24h TTL) — survives page reloads.
 *              Candles cached in localStorage per symbol per calendar day.
 *              Rate limit badge: #td-rate-badge tracks calls this minute.
 * Version: 1.1
 *
 * Features:
 * - fetchQuotes(symbols[])    — batch real-time quotes, 1 credit per 8 symbols
 * - fetchQuote(symbol)        — single-symbol convenience wrapper
 * - fetchCandles(symbol,days) — daily time series up to 2 years, localStorage cached
 * - formatPrice, formatChange, formatVolume, dirClass — display helpers
 *
 * Usage: import { fetchQuotes, fetchCandles, formatPrice, formatChange, dirClass } from './api-twelvedata.mjs';
 *
 * Free tier (Basic): 8 API credits/min, 800/day
 * One /quote batch for up to 8 symbols = 1 credit
 * One /time_series call for any outputsize = 1 credit
 */

import { recordRateLimitHit } from './api.mjs';
// Note: circular import is safe here — api.mjs does not call back into api-twelvedata.mjs at module load time

const TWELVEDATA_API_KEY   = 'ddc10ba2cc084255bb75ed79ec212501';
const TWELVEDATA_BASE_URL  = 'https://api.twelvedata.com';
const QUOTE_CACHE_TTL_MS   = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
const BATCH_SIZE           = 3;                    // Twelve Data free tier: 8 req/min

const TD_CALLS_STORAGE_KEY = 'pfd-td-calls';

/**
 * Read current TD call state from localStorage, resetting if the 60s window expired.
 * @returns {{ count: number, windowStart: number }}
 */
const readTdCallState = () => {
    const stored = JSON.parse(localStorage.getItem(TD_CALLS_STORAGE_KEY) || 'null');
    if (!stored) return { count: 0, windowStart: Date.now() };
    const windowExpired = (Date.now() - stored.windowStart) > 60_000;
    if (windowExpired) {
        const reset = { count: 0, windowStart: Date.now() };
        localStorage.setItem(TD_CALLS_STORAGE_KEY, JSON.stringify(reset));
        return reset;
    }
    return stored;
};

const updateRateBadge = () => {};  // Legacy no-op — rate-status.mjs handles display

/**
 * Core fetch wrapper — async/await + try/catch + response.ok check.
 * Returns null on failure so fetchQuotes can collect partial results across batches
 * without throwing away symbols that were already fetched successfully.
 * Checks the call count BEFORE sending — if the limit is already reached, records
 * the cooldown and returns null immediately so no 429 is ever sent to TD.
 * @param {string} url
 * @returns {Promise<object|null>}
 */
const apiFetch = async (url) => {
    // Claim a slot atomically — increment first, then check.
    // Reading then separately incrementing is a race condition when multiple
    // batch calls are in-flight simultaneously: both pass the check at count=7
    // before either has written count=8, and both fire requests, causing a 429.
    // Incrementing first means each concurrent call claims its own slot and the
    // first call that pushes count above BATCH_SIZE blocks itself without sending.
    const state = readTdCallState();
    state.count++;
    localStorage.setItem(TD_CALLS_STORAGE_KEY, JSON.stringify(state));

    // console.log(`api-twelvedata state.count: ${state.count}`);

    if (state.count >= BATCH_SIZE) {
        recordRateLimitHit('td');
        // console.warn('Twelve Data: call limit reached — request blocked, Finnhub will fill gap');
        return null;
    }

    try {
        const httpResponse = await fetch(url);
        if (!httpResponse.ok) {
            throw new Error(`TD ${httpResponse.status} ${httpResponse.statusText}`);
        }
        const responseData = await httpResponse.json();
        // Twelve Data returns { code, message } for API-level errors (bad symbol, over limit)
        if (responseData.code && responseData.message) {
            throw new Error(`Twelve Data API error: ${responseData.message}`);
        }
        return responseData;
    } catch (fetchError) {
        // If this was a rate limit (429), record the timestamp so the countdown can display
        if (fetchError.message.includes('429') || fetchError.message.includes('Too Many')) {
            recordRateLimitHit('td');
        }
        // Return null — caller skips this batch, those symbols go to Finnhub gap-fill
        console.warn('Twelve Data fetch failed:', fetchError.message);
        return null;
    }
};

/**
 * Convert a raw Twelve Data /quote response object into the normalised quote shape.
 * All consumer code works with this shape — not the raw API field names.
 *
 * Raw TD field → normalised name:
 *   close          → currentPrice
 *   change         → changeAmount
 *   percent_change → changePercent
 *   high           → todayHigh
 *   low            → todayLow
 *   open           → todayOpen
 *   previous_close → previousClose
 *   volume         → volume
 *   fifty_two_week.high → week52High
 *   fifty_two_week.low  → week52Low
 *   is_market_open → isMarketOpen
 *   name           → companyName
 *
 * @param {object} rawQuote — raw object from Twelve Data /quote endpoint
 * @returns {object} normalised quote
 */
const normaliseQuote = (rawQuote) => ({
    currentPrice:  parseFloat(rawQuote.close)                    || 0,
    changeAmount:  parseFloat(rawQuote.change)                   || 0,
    changePercent: parseFloat(rawQuote.percent_change)           || 0,
    todayHigh:     parseFloat(rawQuote.high)                     || 0,
    todayLow:      parseFloat(rawQuote.low)                      || 0,
    todayOpen:     parseFloat(rawQuote.open)                     || 0,
    previousClose: parseFloat(rawQuote.previous_close)           || 0,
    volume:        parseFloat(rawQuote.volume)                   || 0,
    week52High:    parseFloat(rawQuote.fifty_two_week?.high)     || 0,
    week52Low:     parseFloat(rawQuote.fifty_two_week?.low)      || 0,
    isMarketOpen:  rawQuote.is_market_open ?? false,
    companyName:   rawQuote.name || '',
});

/**
 * Batch real-time quotes for multiple symbols.
 * Checks localStorage cache first (24h TTL) — zero API calls on reload.
 * Batches uncached symbols in groups of 8 (Twelve Data free tier limit).
 * Returns partial results if some batches fail — missing symbols stay absent
 * so the api.mjs orchestrator can fill them via Finnhub.
 *
 * @param {string[]} symbols
 * @returns {Promise<Record<string, object>>} map of symbol → normalised quote
 */
export const fetchQuotes = async (symbols) => {
    const quoteMap   = {};
    const symbolsToFetch = [];

    // Serve cached quotes — only queue symbols with no valid cache entry
    for (const symbol of symbols) {
        const cached = JSON.parse(localStorage.getItem(`td-quote-${symbol}`) || 'null');
        const cacheIsValid = cached && (Date.now() - cached.timestamp) < QUOTE_CACHE_TTL_MS;
        if (cacheIsValid) {
            quoteMap[symbol] = cached.quote;
        } else {
            symbolsToFetch.push(symbol);
        }
    }

    // Fetch uncached symbols in batches of 8
    for (let batchStart = 0; batchStart < symbolsToFetch.length; batchStart += BATCH_SIZE) {
        const batchSymbols = symbolsToFetch.slice(batchStart, batchStart + BATCH_SIZE);
        const batchUrl     = `${TWELVEDATA_BASE_URL}/quote?symbol=${batchSymbols.join(',')}&apikey=${TWELVEDATA_API_KEY}`;
        const batchResult  = await apiFetch(batchUrl);

        // null means this batch failed — skip it without throwing
        // Those symbols stay absent from quoteMap; api.mjs will send them to Finnhub
        if (batchResult === null) continue;

        if (batchSymbols.length === 1) {
            // Single-symbol response is a plain object, not keyed by symbol
            const normalisedQuote = normaliseQuote(batchResult);
            quoteMap[batchSymbols[0]] = normalisedQuote;
            localStorage.setItem(
                `td-quote-${batchSymbols[0]}`,
                JSON.stringify({ quote: normalisedQuote, timestamp: Date.now() })
            );
        } else {
            // Multi-symbol response is an object keyed by symbol
            for (const symbol of batchSymbols) {
                const rawSymbolData   = batchResult[symbol] || {};
                const normalisedQuote = normaliseQuote(rawSymbolData);
                quoteMap[symbol]      = normalisedQuote;
                localStorage.setItem(
                    `td-quote-${symbol}`,
                    JSON.stringify({ quote: normalisedQuote, timestamp: Date.now() })
                );
            }
        }
    }

    return quoteMap;
};

/**
 * Single-symbol quote convenience wrapper.
 * Uses the same batch function and cache as fetchQuotes.
 * @param {string} symbol
 * @returns {Promise<object|undefined>}
 */
export const fetchQuote = async (symbol) => {
    const quoteMap = await fetchQuotes([symbol]);
    return quoteMap[symbol];
};

/**
 * Daily closing prices for a symbol — up to 2 years of trading days.
 * Cached in localStorage by symbol + calendar date — one API call per symbol per day.
 * Returns { labels: string[], closes: number[] } ordered oldest to newest.
 *
 * @param {string} symbol
 * @param {number} [tradingDays=504]  504 ≈ 2 years of trading days
 * @returns {Promise<{labels: string[], closes: number[]}>}
 */
export const fetchCandles = async (symbol, tradingDays = 504) => {
    const todayDate  = new Date().toISOString().slice(0, 10);
    const cacheKey   = `td-candles-${symbol}-${todayDate}`;
    const cachedData = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (cachedData) return cachedData;

    const timeSeriesUrl = `${TWELVEDATA_BASE_URL}/time_series?symbol=${symbol}&interval=1day&outputsize=${tradingDays}&apikey=${TWELVEDATA_API_KEY}`;
    const responseData  = await apiFetch(timeSeriesUrl);

    if (!responseData || !responseData.values || !responseData.values.length) {
        throw new Error(`No candle data returned for ${symbol}`);
    }

    // API returns newest-first — reverse so chart timeline runs left to right
    const oldestFirst = [...responseData.values].reverse();
    const candleResult = {
        labels: oldestFirst.map(dayData => dayData.datetime),
        closes: oldestFirst.map(dayData => parseFloat(dayData.close)),
    };

    localStorage.setItem(cacheKey, JSON.stringify(candleResult));
    return candleResult;
};

/**
 * Remove localStorage quote cache entries for the given symbols.
 * Called by the "Refresh Quotes" button to force a fresh API fetch.
 * @param {string[]} symbols
 */
export const clearQuoteCache = (symbols) => {
    symbols.forEach(symbol => localStorage.removeItem(`td-quote-${symbol}`));
};

/**
 * Look up the closing price for a specific date from cached candle data.
 * If the exact date is not found (weekend, holiday), returns the nearest future date.
 * @param {{labels: string[], closes: number[]}} candleData
 * @param {string} dateString  'YYYY-MM-DD'
 * @returns {number|null}
 */
export const getPriceOnDate = (candleData, dateString) => {
    const exactIndex = candleData.labels.findIndex(label => label === dateString);
    if (exactIndex !== -1) return candleData.closes[exactIndex];

    // No exact match — find the nearest available date
    const sortedLabels = candleData.labels.slice().sort();
    const nearestLabel = sortedLabels.find(label => label >= dateString)
                      || sortedLabels[sortedLabels.length - 1];
    const nearestIndex = candleData.labels.indexOf(nearestLabel);
    return nearestIndex >= 0 ? candleData.closes[nearestIndex] : null;
};

/** Earliest date available in candle data. */
export const getCandleMinDate = (candleData) => candleData.labels[0] || null;

/** Most recent date available in candle data (last trading day). */
export const getCandleMaxDate = (candleData) => candleData.labels[candleData.labels.length - 1] || null;

/** Format a price number as a dollar string: 182.63 → "$182.63" */
export const formatPrice = (price) =>
    price != null ? `$${Number(price).toFixed(2)}` : 'N/A';

/** Format a change percentage with sign: 1.24 → "+1.24%", -0.68 → "-0.68%" */
export const formatChange = (percentValue) => {
    if (percentValue == null) return 'N/A';
    return `${percentValue >= 0 ? '+' : ''}${Number(percentValue).toFixed(2)}%`;
};

/** Format large volume numbers with suffix: 48200000 → "48.2M" */
export const formatVolume = (volumeNumber) => {
    if (!volumeNumber) return 'N/A';
    if (volumeNumber >= 1e9) return `${(volumeNumber / 1e9).toFixed(1)}B`;
    if (volumeNumber >= 1e6) return `${(volumeNumber / 1e6).toFixed(1)}M`;
    if (volumeNumber >= 1e3) return `${(volumeNumber / 1e3).toFixed(0)}K`;
    return String(volumeNumber);
};

/** Return CSS direction class based on whether a value is positive, negative, or zero. */
export const dirClass = (numericChange) => {
    if (numericChange > 0) return 'up';
    if (numericChange < 0) return 'down';
    return 'flat';
};


