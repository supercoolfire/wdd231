const RATE_WINDOW_MS = 60 * 1000;  // Both APIs reset every 60 seconds
const TD_MAX_CALLS   = 6;
const FH_MAX_CALLS   = 60;

const TD_CALLS_KEY   = 'pfd-td-calls';
const FH_CALLS_KEY   = 'pfd-fh-calls';
const TD_HIT_KEY     = 'pfd-td-rate-limit-hit';
const FH_HIT_KEY     = 'pfd-fh-rate-limit-hit';

/**
 * Read the current call state for one API from localStorage.
 * Resets the count if the 60-second window has expired.
 * @param {string} storageKey
 * @returns {{ count: number, windowStart: number }}
 */
const readCallState = (storageKey) => {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!stored) return { count: 0, windowStart: Date.now() };

    const windowExpired = (Date.now() - stored.windowStart) > RATE_WINDOW_MS;
    if (windowExpired) {
        const reset = { count: 0, windowStart: Date.now() };
        localStorage.setItem(storageKey, JSON.stringify(reset));
        return reset;
    }
    return stored;
};

/**
 * Returns seconds until a rate-limit window resets, or 0 if already reset.
 * @param {string} hitKey
 * @returns {number}
 */
const secondsUntilReset = (hitKey) => {
    const hitTime = parseInt(localStorage.getItem(hitKey) || '0', 10);
    if (!hitTime) return 0;
    const msRemaining = RATE_WINDOW_MS - (Date.now() - hitTime);
    return msRemaining > 0 ? Math.ceil(msRemaining / 1000) : 0;
};

/**
 * Build the HTML string for one API row in the status bar.
 * @param {string} label        Display name e.g. "Twelve Data"
 * @param {number} callCount    Calls made this minute
 * @param {number} maxCalls     Max calls per minute
 * @param {number} secsLeft     Seconds until rate limit resets (0 = no active limit)
 * @returns {string}
 */
const buildStatusRow = (label, callCount, maxCalls, secsLeft) => {
    const remaining      = Math.max(0, maxCalls - callCount);
    const isWarning      = remaining <= Math.ceil(maxCalls * 0.25); // warn at 25% remaining
    const isLimitHit     = secsLeft > 0;
    const statusClass    = isLimitHit ? 'rate-status-row limit-hit' : (isWarning ? 'rate-status-row warning' : 'rate-status-row');
    const countDisplay   = isLimitHit
        ? `Rate limit hit — resets in ${secsLeft}s`
        : `${callCount}/${maxCalls} calls this minute -- ${remaining} remaining`;

    return `<span class="${statusClass}" data-api="${label.toLowerCase().replace(' ','-')}">
        <strong>${label}:</strong> ${countDisplay}
    </span>`;
};

/**
 * Render the current status into the #api-status-bar element.
 * Creates the element if it does not exist.
 */
const renderStatusBar = () => {
    let bar = document.querySelector('#api-status-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'api-status-bar';
        bar.className = 'api-status-bar';
        bar.setAttribute('aria-live', 'polite');
        // Insert at the top of <main> so it appears on every page
        const mainEl = document.querySelector('main');
        if (mainEl) {
            mainEl.insertBefore(bar, mainEl.firstChild);
        } else {
            document.body.insertBefore(bar, document.body.firstChild);
        }
    }

    const tdState     = readCallState(TD_CALLS_KEY);
    const fhState     = readCallState(FH_CALLS_KEY);
    const tdSecsLeft  = secondsUntilReset(TD_HIT_KEY);
    const fhSecsLeft  = secondsUntilReset(FH_HIT_KEY);

    // Always show — user needs remaining call counts at all times
    bar.hidden = false;
    bar.innerHTML =
        buildStatusRow('Twelve Data', tdState.count, TD_MAX_CALLS, tdSecsLeft) +
        buildStatusRow('Finnhub',     fhState.count, FH_MAX_CALLS, fhSecsLeft);
};

// Render immediately and then update every second
renderStatusBar();
setInterval(renderStatusBar, 1000);
