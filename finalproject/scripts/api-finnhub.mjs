/**
 * api-finnhub.mjs — Personal Finance Dashboard: Finnhub API helpers
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Finnhub REST API helpers. Used as a fallback quote source
 *              when Twelve Data is unavailable, and for company profile data
 *              (company name, logo, industry, market cap) in the detail modal.
 *              Quotes cached in sessionStorage (60s TTL).
 *              Rate limit badge: #finnhub-rate-badge.
 * Version: 1.1
 *
 * Features:
 * - fetchQuote(symbol)   — real-time quote, same normalised shape as api-twelvedata.mjs
 * - fetchProfile(symbol) — company profile: name, logo, exchange, industry, market cap
 * - formatPrice, formatChange, dirClass — display helpers matching api-twelvedata.mjs
 *
 * Usage: import { fetchQuote, fetchProfile } from './api-finnhub.mjs';
 *
 * Free tier: 60 requests/minute, no daily cap.
 *
 * Finnhub /quote response fields:
 *   c  — current price
 *   d  — change (absolute dollar amount)
 *   dp — change percent
 *   h  — today's high
 *   l  — today's low
 *   o  — today's open
 *   pc — previous close
 */

import { recordRateLimitHit } from './api.mjs';

const FINNHUB_API_KEY  = 'dbv7cd1r01qrflsnss20dbv7cd1r01qrflsnss2g';
const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';
const PROFILE_CACHE_TTL_MS = 60 * 1000; // 60 seconds — profile data changes rarely

const FH_CALLS_STORAGE_KEY = 'pfd-fh-calls';

/** Read Finnhub call state from localStorage, reset if 60s window expired. */
const readFhCallState = () => {
    const stored = JSON.parse(localStorage.getItem(FH_CALLS_STORAGE_KEY) || 'null');
    if (!stored) return { count: 0, windowStart: Date.now() };
    if ((Date.now() - stored.windowStart) > 60_000) {
        const reset = { count: 0, windowStart: Date.now() };
        localStorage.setItem(FH_CALLS_STORAGE_KEY, JSON.stringify(reset));
        return reset;
    }
    return stored;
};

/** Track one Finnhub call — write count+windowStart to localStorage. */
const trackCall = () => {
    const state = readFhCallState();
    state.count++;
    localStorage.setItem(FH_CALLS_STORAGE_KEY, JSON.stringify(state));
};

const updateRateBadge = () => {}; // Legacy no-op — rate-status.mjs handles display

/**
 * Core fetch wrapper — async/await + try/catch + response.ok check.
 * Profile responses are cached in sessionStorage for 60 seconds to avoid
 * repeated profile fetches when the user opens multiple stock modals.
 * @param {string} url
 * @param {boolean} [useCache=false]  enable sessionStorage caching (for profile only)
 * @returns {Promise<object>}
 */
const apiFetch = async (url, useCache = false) => {
    if (useCache) {
        const cachedItem = JSON.parse(sessionStorage.getItem(url) || 'null');
        const cacheIsValid = cachedItem && (Date.now() - cachedItem.timestamp) < PROFILE_CACHE_TTL_MS;
        if (cacheIsValid) return cachedItem.data;
    }

    trackCall();

    try {
        const httpResponse = await fetch(url);
        if (!httpResponse.ok) {
            throw new Error(`Finnhub ${httpResponse.status} ${httpResponse.statusText}`);
        }
        const responseData = await httpResponse.json();

        // console.log('api-finhub fetch');
        // console.log(responseData);

        if (useCache) {
            sessionStorage.setItem(url, JSON.stringify({ data: responseData, timestamp: Date.now() }));
        }
        return responseData;
    } catch (fetchError) {
        if (fetchError.message.includes('429') || fetchError.message.includes('Too Many')) {
            recordRateLimitHit('fh');
        }
        console.warn('Finnhub fetch failed:', fetchError.message);
        throw fetchError;
    }
};

/**
 * Real-time quote for a single symbol.
 * Finnhub returns single-letter field names (c, d, dp, h, l, o, pc).
 * This function returns those as-is — the api.mjs orchestrator normalises
 * them to the same shape as api-twelvedata.mjs before storing in cache.
 *
 * @param {string} symbol
 * @returns {Promise<{c: number, d: number, dp: number, h: number, l: number, o: number, pc: number}>}
 */
export const fetchQuote = (symbol) =>
    apiFetch(`${FINNHUB_BASE_URL}/quote?symbol=${symbol}&token=${FINNHUB_API_KEY}`);

/**
 * Company profile for a symbol.
 * Cached in sessionStorage for 60 seconds.
 *
 * Returns:
 *   name                   — company full name
 *   ticker                 — stock ticker symbol
 *   exchange               — exchange name (e.g. "NASDAQ")
 *   ipo                    — IPO date string
 *   marketCapitalization   — market cap in millions USD
 *   weburl                 — company website URL
 *   finnhubIndustry        — industry category string
 *   logo                   — company logo URL
 *   currency               — trading currency (e.g. "USD")
 *
 * @param {string} symbol
 * @returns {Promise<object>}
 */
export const fetchProfile = (symbol) =>
    apiFetch(`${FINNHUB_BASE_URL}/stock/profile2?symbol=${symbol}&token=${FINNHUB_API_KEY}`, true);

/** Format a price number as a dollar string: 182.63 → "$182.63" */
export const formatPrice = (price) =>
    price != null ? `$${Number(price).toFixed(2)}` : 'N/A';

/** Format a change percentage with sign: 1.24 → "+1.24%", -0.68 → "-0.68%" */
export const formatChange = (percentValue) => {
    if (percentValue == null) return 'N/A';
    return `${percentValue >= 0 ? '+' : ''}${Number(percentValue).toFixed(2)}%`;
};

/** Return CSS direction class based on whether a value is positive, negative, or zero. */
export const dirClass = (numericChange) => {
    if (numericChange > 0) return 'up';
    if (numericChange < 0) return 'down';
    return 'flat';
};

