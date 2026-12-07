/**
 * Geo-IP provider registry.
 *
 * Free-tier rate limits (verified 2025-08):
 *   ipinfo.io  — Unlimited on the free "IPinfo Lite" plan (no key required).
 *                No daily/hourly cap. 429 only applies to paid-plan overages.
 *   ipwho.is   — 1,000 req / day per domain (CORS/browser requests are counted
 *                per originating domain, not per visitor IP). Resets after 24 h.
 *                Response includes Retry-After header on 429.
 *   ipapi.co   — 100 req / day on the free trial (~3,000 / month).
 *                May be further restricted by heuristics. Resets after 24 h.
 *                Returns { "error": true, "reason": "RateLimited" } on 429.
 *
 * Strategy: ipinfo.io first (unlimited), ipwho.is second (1k/day),
 * ipapi.co last-resort (100/day — only called when both primaries have failed).
 * All results are cached in localStorage for 24 h (the longest reset window)
 * so the APIs are not called again on the next page load.
 */

/** localStorage key for the detected country result cache */
const GEO_CACHE_KEY    = 'geo-country-cache';

/**
 * Cache TTL = 24 h — matches the longest reset window (ipwho.is / ipapi.co).
 * ipinfo.io is unlimited, but caching still avoids unnecessary network calls.
 */
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * localStorage keys for recording when each provider last returned a 429.
 * Used to skip a provider entirely while its cooldown window is still active.
 */
const RATE_HIT_KEY = {
    ipwho: 'geo-rate-hit-ipwho',
    ipapi: 'geo-rate-hit-ipapi',
};

/** Mark a provider as rate-limited right now. */
const recordRateHit = (providerKey) => {
    localStorage.setItem(RATE_HIT_KEY[providerKey], Date.now().toString());
};

/** Returns true if the provider is still in its 24 h cooldown window. */
const isOnCooldown = (providerKey) => {
    const hit = parseInt(localStorage.getItem(RATE_HIT_KEY[providerKey]) || '0', 10);
    if (!hit) {
        return false;
    }
    return (Date.now() - hit) < GEO_CACHE_TTL_MS;
};

/**
 * Try a single provider. Returns the 2-letter lowercase country code on success.
 * Throws on network error, timeout, non-ok HTTP status, or missing code.
 * Records a rate-limit hit to localStorage when the provider returns 429.
 *
 * @param {{ name: string, key?: string, url: string, extract: (data: object) => string|null }} provider
 * @param {AbortSignal} signal
 * @returns {Promise<string>}
 */
const tryProvider = async (provider, signal) => {
    const res = await fetch(provider.url, { signal });
    if (res.status === 429) {
        if (provider.key) {
            recordRateHit(provider.key);
        }
        throw new Error(`${provider.name}: 429 Too Many Requests`);
    }
    if (!res.ok) {
        throw new Error(`${provider.name}: HTTP ${res.status}`);
    }
    const data = await res.json();
    const code = provider.extract(data);
    if (!code) {
        throw new Error(`${provider.name}: no country code in response`);
    }
    return code.trim().toLowerCase();
};

const detectCountryCode = async (fallbackCountry = 'ph') => {
    // 1 — Serve from 24 h cache (zero API calls on repeat visits)
    const rawCache = localStorage.getItem(GEO_CACHE_KEY);
    if (rawCache) {
        try {
            const { code, timestamp } = JSON.parse(rawCache);
            if (code && (Date.now() - timestamp) < GEO_CACHE_TTL_MS) {
                return code;
            }
        } catch { /* corrupted cache — ignore and re-fetch */ }
    }

    /**
     * Provider list ordered by priority:
     *   1. ipinfo.io  — primary   (unlimited free tier, most reliable)
     *   2. ipwho.is   — secondary (1,000 req/day free; `key` enables cooldown tracking)
     *   3. ipapi.co   — delegate  (100 req/day — last resort only)
     *
     * Sequential, not raced — each provider is only called if the one before it failed.
     * This prevents wasting ipwho.is / ipapi.co quota on days when ipinfo.io is healthy.
     */
    const IPINFO = {
        name: 'ipinfo.io',
        url:  'https://ipinfo.io/json',
        // `key` omitted — ipinfo.io is unlimited, no cooldown tracking needed
        extract: (data) => data?.country ?? null,
    };

    const IPWHO = {
        name: 'ipwho.is',
        key:  'ipwho',
        url:  'https://ipwho.is/',
        extract: (data) => (data?.success ? data.country_code : null),
    };

    const IPAPI = {
        name: 'ipapi.co',
        key:  'ipapi',
        url:  'https://ipapi.co/json/',
        extract: (data) => {
            // ipapi.co signals quota exceeded in the JSON body (HTTP 200 or 429)
            if (data?.error) {
                throw new Error(`ipapi.co: ${data.reason ?? 'error in response'}`);
            }
            return data?.country_code ?? null;
        },
    };

    // 2 — Try ipinfo.io first (unlimited — should always succeed unless network issue)
    const ipinfoController = new AbortController();
    const ipinfoTimeout = setTimeout(() => ipinfoController.abort(), 5000);
    try {
        const code = await tryProvider(IPINFO, ipinfoController.signal);
        clearTimeout(ipinfoTimeout);
        localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ code, timestamp: Date.now() }));
        return code;
    } catch (err) {
        clearTimeout(ipinfoTimeout);
        console.warn('detectCountryCode: ipinfo.io failed —', err.message);
    }

    // 3 — ipinfo.io failed. Try ipwho.is only if not on 24 h cooldown.
    if (!isOnCooldown('ipwho')) {
        const ipwhoController = new AbortController();
        const ipwhoTimeout = setTimeout(() => ipwhoController.abort(), 5000);
        try {
            const code = await tryProvider(IPWHO, ipwhoController.signal);
            clearTimeout(ipwhoTimeout);
            localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ code, timestamp: Date.now() }));
            return code;
        } catch (err) {
            clearTimeout(ipwhoTimeout);
            console.warn('detectCountryCode: ipwho.is failed —', err.message);
        }
    } else {
        console.warn('detectCountryCode: ipwho.is on cooldown, skipping');
    }

    // 4 — Both primaries failed. Try ipapi.co only if not on 24 h cooldown.
    if (!isOnCooldown('ipapi')) {
        const ipapiController = new AbortController();
        const ipapiTimeout = setTimeout(() => ipapiController.abort(), 5000);
        try {
            const code = await tryProvider(IPAPI, ipapiController.signal);
            clearTimeout(ipapiTimeout);
            localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ code, timestamp: Date.now() }));
            return code;
        } catch (err) {
            clearTimeout(ipapiTimeout);
            console.warn('detectCountryCode: ipapi.co failed —', err.message);
        }
    } else {
        console.warn('detectCountryCode: ipapi.co also on cooldown');
    }

    // 5 — All three providers failed or on cooldown. Fall back to browser locale → static default.
    const localeRegion = navigator.language?.split('-')[1]?.toLowerCase();
    return localeRegion || fallbackCountry.toLowerCase();
};



export const detectAndLoadDialCodes = async (fallbackCountry = 'ph') => {
    try {
        // 1. Detect country with automatic fallback on 429 / network / timeout errors
        const userCountry = await detectCountryCode(fallbackCountry);

        // 2. Load local calling codes
        const codesRes = await fetch('./data/callingCodes.json');
        if (!codesRes.ok) throw new Error(`Calling codes fetch failed: ${codesRes.status}`);
        const countries = await codesRes.json();

        // 3. Build <select> options
        const select = document.querySelector('#country-code');
        const flagImg = document.querySelector('#country-flag');
        const dialDisplay = document.querySelector('#dial-code-display');
        select.innerHTML = '';

        let matchedOption = null;

        countries.forEach((c) => {
            const option = document.createElement('option');
            option.value = c.dialCode;
            option.textContent = `${c.name} (${c.dialCode})`;
            option.dataset.flag = c.flag;
            option.dataset.cca2 = c.cca2;

            const code = c.cca2?.toLowerCase();
            if (code === userCountry) {
                option.selected = true;
                matchedOption = option;
            }
            select.appendChild(option);
        });

        // If detected country isn't in callingCodes.json, fall back to fallbackCountry or first option
        if (!matchedOption && select.options.length > 0) {
            const fallbackOpt =
                Array.from(select.options).find(
                    (opt) => opt.dataset.cca2?.toLowerCase() === fallbackCountry.toLowerCase()
                ) || select.options[0];
            fallbackOpt.selected = true;
        }

        // 4. Update flag and dial code display
        const selected = select.selectedOptions[0];
        if (selected) {
            if (selected.dataset.flag && flagImg) {
                flagImg.src = selected.dataset.flag;
                flagImg.alt = `${selected.textContent.split('(')[0].trim()} flag`;
            }
            if (dialDisplay) {
                dialDisplay.classList.remove('loading-dots');
                dialDisplay.textContent = selected.value;
            }
        }
    } catch (error) {
        console.error('Phone setup failed:', error);
        const dialDisplay = document.querySelector('#dial-code-display');
        dialDisplay?.classList.remove('loading-dots');
    }
};