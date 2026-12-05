/**
 * stocks.mjs — Personal Finance Dashboard: Stocks browse page
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Renders all 23 stocks from tickers.json (W06 15+ items requirement),
 *              fetches live quotes via Twelve Data (batch), provides grid/table toggle,
 *              live search, sector filter, watchlist star, and opens the stock detail modal.
 * Version: 1.0
 *
 * Features:
 * - 23 stocks from tickers.json — static render first (instant), live prices fill in
 * - Grid / List toggle with aria-pressed
 * - Live search + sector filter composing together
 * - Watchlist star (localStorage)
 * - Track Investment shortcut opens investment modal from modal.mjs
 *
 * Usage: <script src="scripts/stocks.mjs" type="module"></script>
 * Requires: Chart.js CDN loaded on stocks.html
 */

import { fetchQuotesHarmony, clearQuoteCache, formatPrice, formatChange, dirClass,
         getMsUntilFirstApiAvailable, bothApisOnCooldown } from './api.mjs';
import { inWatchlist, addToWatchlist, removeFromWatchlist } from './watchlist.mjs';
import { openStockModal, initStockModal } from './modal.mjs';
import { openInvestmentModal, initInvestmentModal } from './budget.mjs';

let allStocks    = [];
let activeFilter = 'All';
let searchQuery  = '';
let activeView   = 'grid';

/**
 * Load tickers, render static cards immediately, then fill in live prices.
 */
const loadStocks = async () => {
    const container = document.querySelector('#stock-cards');
    const tbody     = document.querySelector('#stock-tbody');
    if (!container) return;

    try {
        const res = await fetch('data/tickers.json');
        if (!res.ok) throw new Error(`tickers.json: ${res.status}`);
        const tickers = await res.json();

        // Seed allStocks with static data — quotes start as placeholder
        allStocks = tickers.map(t => ({ ...t, quote: null }));

        // Render immediately (no API wait)
        renderFilterButtons();
        renderAll();
        updateCount();

        // Fetch live quotes — TD primary, per-symbol Finnhub fallback via orchestrator
        const symbols  = tickers.map(t => t.symbol);
        const quoteMap = await fetchQuotesHarmony(symbols);

        allStocks = allStocks.map(s => ({ ...s, quote: quoteMap[s.symbol] || null }));
        renderAll();
        updateCount();

    } catch (error) {
        // tickers.json fetch failed — show error in rate badge, keep static cards
        const badge = document.querySelector('#td-rate-badge');
        if (badge) {
            badge.textContent = `Error loading stocks: ${error.message}`;
            badge.className = 'rate-badge rate-limit-warning';
        }
        console.error('loadStocks error:', error);
    }
};

/**
 * Build sector filter buttons.
 */
const renderFilterButtons = () => {
    const wrap = document.querySelector('#sector-filters');
    if (!wrap) return;

    const sectors = ['All', ...[...new Set(allStocks.map(s => s.sector))].sort()];

    wrap.innerHTML = sectors.map(sector =>
        `<button class="filter-btn${sector === activeFilter ? ' active' : ''}"
                 data-sector="${sector}"
                 aria-pressed="${sector === activeFilter}">${sector}</button>`
    ).join('');

    wrap.querySelectorAll('.filter-btn').forEach(btn =>
        btn.addEventListener('click', () => {
            activeFilter = btn.dataset.sector;
            wrap.querySelectorAll('.filter-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.sector === activeFilter);
                b.setAttribute('aria-pressed', b.dataset.sector === activeFilter);
            });
            renderAll();
            updateCount();
        })
    );
};

/**
 * Returns stocks matching both active sector filter and search query.
 */
const getFiltered = () =>
    allStocks.filter(s => {
        const matchSector = activeFilter === 'All' || s.sector === activeFilter;
        const q = searchQuery.toLowerCase();
        const matchSearch = !q ||
            s.symbol.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.sector.toLowerCase().includes(q);
        return matchSector && matchSearch;
    });

/**
 * Build a card HTML string.
 */
const buildCard = (s) => {
    const q       = s.quote;
    const dir     = q ? dirClass(q.changeAmount)        : 'flat';
    const price   = q ? formatPrice(q.currentPrice)     : '<span class="loading-dots">Loading</span>';
    const chg     = q ? formatChange(q.changePercent)   : '-';
    const watched = inWatchlist(s.symbol);

    return `
        <div class="stock-card" data-symbol="${s.symbol}">
            <div class="card-header">
                <span class="card-symbol">${s.symbol}</span>
                <span class="card-exchange">${s.exchange}</span>
            </div>
            <p class="card-name">${s.name}</p>
            <p class="card-price ${dir}">${price}</p>
            <span class="card-change ${dir}">${chg}</span>
            <p class="card-desc">${s.description}</p>
            <span class="card-sector">${s.sector}</span>
            ${q ? `<dl class="card-stats">
                <dt>Open</dt><dd>${formatPrice(q.todayOpen)}</dd>
                <dt>Prev Close</dt><dd>${formatPrice(q.previousClose)}</dd>
                <dt>High</dt><dd>${formatPrice(q.todayHigh)}</dd>
                <dt>Low</dt><dd>${formatPrice(q.todayLow)}</dd>
            </dl>` : ''}
            <div class="card-actions">
                <button class="action-button button-details" data-symbol="${s.symbol}">Details</button>
                <button class="action-button button-track"   data-symbol="${s.symbol}" data-price="${q ? q.currentPrice : 0}">Track</button>
                <button class="action-button button-watchlist${watched ? ' saved' : ''}"
                    data-symbol="${s.symbol}" aria-pressed="${watched}">
                    ${watched ? '\u2605 Saved' : '\u2606 Watch'}
                </button>
            </div>
        </div>`;
};

/**
 * Build a table row HTML string.
 */
const buildRow = (s) => {
    const q   = s.quote;
    const dir = q ? dirClass(q.changeAmount) : 'flat';
    const watched = inWatchlist(s.symbol);

    return `
        <tr data-symbol="${s.symbol}">
            <td data-label="Ticker"><strong>${s.symbol}</strong></td>
            <td data-label="Company">${s.name}</td>
            <td data-label="Sector">${s.sector}</td>
            <td data-label="Price" class="${dir}">${q ? formatPrice(q.currentPrice) : '<span class="loading-dots">...</span>'}</td>
            <td data-label="Change" class="${dir}">${q ? formatChange(q.changePercent) : '-'}</td>
            <td data-label="Exchange">${s.exchange}</td>
            <td class="table-actions">
                <button class="action-button button-details" data-symbol="${s.symbol}">Details</button>
                <button class="action-button button-track"   data-symbol="${s.symbol}" data-price="${q ? q.currentPrice : 0}">Track</button>
                <button class="action-button button-watchlist${watched ? ' saved' : ''}"
                    data-symbol="${s.symbol}" aria-pressed="${watched}">
                    ${watched ? '\u2605' : '\u2606'}
                </button>
            </td>
        </tr>`;
};

/**
 * Re-render both the card grid and the table body from filtered data.
 */
const renderAll = () => {
    const cards  = document.querySelector('#stock-cards');
    const tableWrap = document.querySelector('#stock-table-wrap');
    const filtered = getFiltered();

    if (cards) {
        cards.innerHTML = filtered.length
            ? filtered.map(buildCard).join('')
            : '<p class="empty-state">No stocks match your search.</p>';

        cards.querySelectorAll('.button-details').forEach(btn =>
            btn.addEventListener('click', () => openStockModal(btn.dataset.symbol, allStocks))
        );
        cards.querySelectorAll('.button-track').forEach(btn =>
            btn.addEventListener('click', () =>
                openInvestmentModal(btn.dataset.symbol, parseFloat(btn.dataset.price) || 0, 'add'))
        );
        cards.querySelectorAll('.button-watchlist').forEach(btn =>
            btn.addEventListener('click', () => toggleWatchlist(btn))
        );
    }

    const tbody = tableWrap ? tableWrap.querySelector('tbody') : null;

    if (tbody) {
        tbody.innerHTML = filtered.length
            ? filtered.map(buildRow).join('')
            : '<tr><td colspan="7" class="empty-state">No stocks match your search.</td></tr>';

        tbody.querySelectorAll('.button-details').forEach(btn =>
            btn.addEventListener('click', () => openStockModal(btn.dataset.symbol, allStocks))
        );
        tbody.querySelectorAll('.button-track').forEach(btn =>
            btn.addEventListener('click', () =>
                openInvestmentModal(btn.dataset.symbol, parseFloat(btn.dataset.price) || 0, 'add'))
        );
        tbody.querySelectorAll('.button-watchlist').forEach(btn =>
            btn.addEventListener('click', () => toggleWatchlist(btn))
        );
    }
};

const toggleWatchlist = (btn) => {
    const sym = btn.dataset.symbol;
    if (inWatchlist(sym)) {
        removeFromWatchlist(sym);
        btn.classList.remove('saved');
        btn.setAttribute('aria-pressed', 'false');
        btn.textContent = btn.closest('.card-actions') ? '\u2606 Watch' : '\u2606';
    } else {
        addToWatchlist(sym);
        btn.classList.add('saved');
        btn.setAttribute('aria-pressed', 'true');
        btn.textContent = btn.closest('.card-actions') ? '\u2605 Saved' : '\u2605';
    }
};

const updateCount = () => {
    const el = document.querySelector('#stock-count');
    if (!el) return;
    const f = getFiltered();
    el.textContent = f.length < allStocks.length
        ? `Showing ${f.length} of ${allStocks.length} stocks`
        : `${allStocks.length} stocks`;
};

/**
 * Wire grid/table toggle buttons.
 */
const initToggle = () => {
    const gridBtn      = document.querySelector('#grid-btn');
    const listBtn     = document.querySelector('#list-btn');
    const container    = document.querySelector('#stock-container');
    if (!gridBtn || !listBtn || !container) return;

    gridBtn.addEventListener('click', () => {
        activeView = 'grid';
        container.className = 'grid';
        gridBtn.setAttribute('aria-pressed',  'true');
        listBtn.setAttribute('aria-pressed', 'false');
    });

    listBtn.addEventListener('click', () => {
        activeView = 'table';
        container.className = 'table';
        gridBtn.setAttribute('aria-pressed',  'false');
        listBtn.setAttribute('aria-pressed', 'true');
    });
};

/**
 * Wire search input.
 */
const initSearch = () => {
    const input = document.querySelector('#stock-search');
    if (!input) return;
    input.addEventListener('input', () => {
        searchQuery = input.value.trim();
        renderAll();
        updateCount();
    });
};

/** Active countdown interval — cleared when countdown finishes */
let countdownInterval = null;

/**
 * Start a live countdown on the Refresh button showing seconds until the first API resets.
 * Updates every second. Enables the button and clears itself when both APIs are available.
 */
const startCooldownCountdown = (btn) => {
    if (countdownInterval) clearInterval(countdownInterval);

    const updateLabel = () => {
        const msRemaining = getMsUntilFirstApiAvailable();
        if (msRemaining <= 0) {
            clearInterval(countdownInterval);
            countdownInterval = null;
            btn.disabled = false;
            btn.textContent = 'Refresh Quotes';
            return;
        }
        const secondsLeft = Math.ceil(msRemaining / 1000);
        btn.textContent = `Wait ${secondsLeft}s...`;
        btn.disabled = true;
    };

    updateLabel(); // run immediately
    countdownInterval = setInterval(updateLabel, 1000);
};

/**
 * Wire Refresh Quotes button — clears localStorage quote cache and re-fetches.
 * If both APIs are on cooldown, shows a live countdown until the first one resets.
 */
const initRefresh = () => {
    const btn = document.querySelector('#refresh-quotes');
    if (!btn) return;

    btn.addEventListener('click', async () => {
        // If both APIs are still rate-limited, start countdown instead of fetching
        if (bothApisOnCooldown()) {
            startCooldownCountdown(btn);
            return;
        }

        clearQuoteCache(allStocks.map(s => s.symbol));
        btn.disabled = true;
        btn.textContent = 'Refreshing...';

        try {
            const quoteMap = await fetchQuotesHarmony(allStocks.map(s => s.symbol));
            allStocks = allStocks.map(s => ({ ...s, quote: quoteMap[s.symbol] || null }));
            renderAll();
            updateCount();
        } catch (e) {
            console.error('Refresh error:', e);
        } finally {
            // Check if we ended up hitting rate limits during this refresh
            if (bothApisOnCooldown()) {
                startCooldownCountdown(btn);
            } else {
                btn.disabled = false;
                btn.textContent = 'Refresh Quotes';
            }
        }
    });
};

/**
 * Initialisation
 */
loadStocks();
initToggle();
initSearch();
initRefresh();
initStockModal();
initInvestmentModal();






