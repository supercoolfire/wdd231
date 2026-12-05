/**
 * budget.mjs — Personal Finance Dashboard: Budget Planner page + investment modal
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Full investment CRUD with localStorage, candle-based purchase price lookup,
 *              portfolio summary (reduce()), and sell planner (Future section).
 *              The investment modal (Add / Edit / Delete / Plan Sale) is a single <dialog>
 *              shared by all three pages via import/export.
 * Version: 1.0
 *
 * Features:
 * - Investment entry form: symbol, shares, date (limited to candle range), price (auto from candle)
 * - Candle lookup: fetchCandles(symbol) stores 2 years of daily prices in localStorage
 * - Portfolio snapshot: totalInvested, currentValue, netGainLoss, returnPct via Array.reduce()
 * - Per-position gain/loss vs current live quote
 * - Sell planner: target price + planned date → projected gain/loss
 * - Load Demo Data: seeds 15+ positions so the page always has content for grading
 * - Exports openInvestmentModal for use in home.mjs, stocks.mjs, and modal.mjs
 *
 * Usage:
 *   Budget page:  <script src="scripts/budget.mjs" type="module"></script>
 *   Other pages:  import { openInvestmentModal, initInvestmentModal } from './budget.mjs';
 */

import { fetchQuotes, fetchCandles, formatPrice, formatChange, getPriceOnDate,
         getCandleMinDate, getCandleMaxDate, dirClass } from './api-twelvedata.mjs';
import { stocks as tickerSymbols } from '../data/ticker-symbols.mjs';

const STORAGE_KEY = 'pfd-investments';

/** @returns {object[]} */
const loadInvestments = () => JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

/** @param {object[]} list */
const saveInvestments = (list) => localStorage.setItem(STORAGE_KEY, JSON.stringify(list));

/** Generate a simple unique id. */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Load tickers for the select dropdown — synchronous, from static ES module. */
const getTickers = () => tickerSymbols;

/* ============================================================
   Investment Modal (Add / Edit / Delete / Plan Sale)
   ============================================================ */

let currentModalMode  = 'add';
let currentModalEntry = null;

/**
 * Open the investment modal.
 * @param {string|null} symbol — pre-fills symbol dropdown when provided
 * @param {number} currentPrice — pre-fills purchase price field
 * @param {'add'|'edit'|'delete'|'sell'} mode
 * @param {object|null} existingEntry — required for edit/delete/sell
 */
export const openInvestmentModal = async (symbol, currentPrice, mode, existingEntry = null) => {
    const modal = document.querySelector('#investment-modal');
    const body  = document.querySelector('#investment-modal-body');
    if (!modal || !body) return;

    currentModalMode  = mode;
    currentModalEntry = existingEntry;

    if (mode === 'delete') {
        body.innerHTML = renderDeleteConfirm(existingEntry);
        modal.showModal();
        wireDeleteConfirm();
        return;
    }

    if (mode === 'sell') {
        body.innerHTML = renderSellForm(existingEntry);
        modal.showModal();
        wireSellForm();
        return;
    }

    // Add or Edit — load tickers from static module
    try {
        const tickers = getTickers();
        body.innerHTML = renderInvForm(symbol, currentPrice, mode, existingEntry, tickers);
        modal.showModal();
        wireInvForm(tickers);
    } catch (error) {
        body.innerHTML = `<p class="empty-state">Error loading form: ${error.message}</p>`;
        modal.showModal();
    }
};

/**
 * Wire close button, backdrop click, Esc for the investment modal.
 */
export const initInvestmentModal = () => {
    const modal    = document.querySelector('#investment-modal');
    const closeBtn = document.querySelector('#inv-modal-close');
    if (!modal) return;

    closeBtn?.addEventListener('click', () => modal.close());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
};

// Expose openInvestmentModal globally so modal.mjs can reach it via window.__pfd_budget__
window.__pfd_budget__ = { openInvestmentModal };

/**
 * Build Add/Edit form HTML.
 */
const renderInvForm = (symbol, currentPrice, mode, entry, tickers) => {
    const isEdit  = mode === 'edit';
    const e       = entry || {};
    const today   = new Date().toISOString().slice(0, 10);
    const twoYearsAgo = new Date(Date.now() - 2 * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10);

    const options = tickers.map(t =>
        `<option value="${t.symbol}"${(symbol || e.symbol) === t.symbol ? ' selected' : ''}>${t.symbol} — ${t.name}</option>`
    ).join('');

    return `
        <h2 class="inv-form-title">${isEdit ? 'Edit Position' : 'Add Investment'} ${(symbol || e.symbol) ? '— ' + (symbol || e.symbol) : ''}</h2>
        <form id="inv-form" class="inv-form">
            <label>
                <span>Stock Symbol</span>
                <select name="symbol" required aria-required="true" id="inv-symbol">
                    <option value="">— Select a stock —</option>
                    ${options}
                </select>
            </label>
            <label>
                <span>Shares Purchased</span>
                <input type="number" name="shares" min="0.001" step="0.001"
                    value="${isEdit ? e.shares : ''}" required aria-required="true"
                    placeholder="e.g. 10">
            </label>
            <label>
                <span>Purchase Date</span>
                <input type="date" name="purchaseDate" id="inv-date"
                    min="${twoYearsAgo}" max="${today}"
                    value="${isEdit ? e.purchaseDate : today}" required aria-required="true">
                <span class="inv-form-hint">Date must be within the last 2 years (available candle data).</span>
            </label>
            <label>
                <span>Purchase Price per Share ($)</span>
                <input type="number" name="purchasePrice" id="inv-price" step="0.01" min="0.01"
                    value="${isEdit ? e.purchasePrice : (currentPrice || '')}"
                    required aria-required="true" placeholder="Fetched from historical data">
                <span class="inv-form-hint" id="inv-price-hint">Select a symbol and date to auto-fill price from historical data.</span>
            </label>
            <label>
                <span>Notes (optional)</span>
                <input type="text" name="notes" value="${isEdit ? (e.notes || '') : ''}" placeholder="e.g. Long-term hold">
            </label>
            <div class="inv-form-actions">
                <button type="submit" class="cta-btn">${isEdit ? 'Update Position' : 'Save Position'}</button>
                <button type="button" class="btn-secondary" id="inv-cancel-btn">Cancel</button>
            </div>
        </form>`;
};

const renderDeleteConfirm = (entry) => `
    <h2 class="inv-form-title">Delete Position</h2>
    <p class="delete-confirm-msg">Are you sure you want to delete your <strong>${entry?.symbol}</strong> position (${entry?.shares} shares bought on ${entry?.purchaseDate})?</p>
    <div class="inv-form-actions">
        <button class="btn-danger" id="inv-confirm-delete-btn">Confirm Delete</button>
        <button class="btn-secondary" id="inv-cancel-btn">Cancel</button>
    </div>`;

const renderSellForm = (entry) => {
    const today = new Date().toISOString().slice(0, 10);
    return `
        <h2 class="inv-form-title">Plan Sale — ${entry?.symbol}</h2>
        <p class="section-hint">Set your target sell price and planned date.</p>
        <form id="sell-form" class="inv-form">
            <label>
                <span>Target Sell Price per Share ($)</span>
                <input type="number" name="sellTarget" step="0.01" min="0.01"
                    value="${entry?.sellTarget || ''}" required aria-required="true"
                    placeholder="e.g. 250.00">
            </label>
            <label>
                <span>Planned Sell Date</span>
                <input type="date" name="sellDate"
                    min="${today}"
                    value="${entry?.sellDate || ''}" required aria-required="true">
            </label>
            <div class="inv-form-actions">
                <button type="submit" class="cta-btn">Save Plan</button>
                <button type="button" class="btn-secondary" id="inv-cancel-btn">Cancel</button>
            </div>
        </form>`;
};

/**
 * Wire the Add/Edit form submit + auto-fill price from candle data.
 */
const wireInvForm = (tickers) => {
    const modal    = document.querySelector('#investment-modal');
    const form     = document.querySelector('#inv-form');
    const symbolEl = document.querySelector('#inv-symbol');
    const dateEl   = document.querySelector('#inv-date');
    const priceEl  = document.querySelector('#inv-price');
    const hintEl   = document.querySelector('#inv-price-hint');

    document.querySelector('#inv-cancel-btn')?.addEventListener('click', () => modal?.close());

    // Auto-fetch price when symbol or date changes
    const autoFillPrice = async () => {
        const sym  = symbolEl?.value;
        const date = dateEl?.value;
        if (!sym || !date) return;
        if (hintEl) hintEl.textContent = 'Looking up price...';
        try {
            const candles = await fetchCandles(sym);
            const price   = getPriceOnDate(candles, date);
            if (price && priceEl) {
                priceEl.value = price.toFixed(2);
                if (hintEl) hintEl.textContent = `Historical closing price on ${date}: $${price.toFixed(2)}`;
            } else {
                if (hintEl) hintEl.textContent = 'No data for that date. Enter price manually.';
            }
        } catch (error) {
            if (hintEl) hintEl.textContent = 'Could not load price data. Enter manually.';
            console.warn('autoFillPrice error:', error);
        }
    };

    symbolEl?.addEventListener('change', autoFillPrice);
    dateEl?.addEventListener('change', autoFillPrice);

    form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        const investments = loadInvestments();

        if (currentModalMode === 'edit' && currentModalEntry) {
            const idx = investments.findIndex(inv => inv.id === currentModalEntry.id);
            if (idx >= 0) {
                investments[idx] = {
                    ...investments[idx],
                    symbol:        data.symbol,
                    shares:        parseFloat(data.shares),
                    purchaseDate:  data.purchaseDate,
                    purchasePrice: parseFloat(data.purchasePrice),
                    notes:         data.notes || '',
                };
            }
        } else {
            investments.push({
                id:            uid(),
                symbol:        data.symbol,
                name:          tickers.find(t => t.symbol === data.symbol)?.name || data.symbol,
                shares:        parseFloat(data.shares),
                purchaseDate:  data.purchaseDate,
                purchasePrice: parseFloat(data.purchasePrice),
                notes:         data.notes || '',
                sellTarget:    null,
                sellDate:      null,
            });
        }

        saveInvestments(investments);
        modal?.close();
        if (typeof refreshBudgetPage === 'function') refreshBudgetPage();
    });
};

const wireDeleteConfirm = () => {
    const modal = document.querySelector('#investment-modal');
    document.querySelector('#inv-cancel-btn')?.addEventListener('click', () => modal?.close());
    document.querySelector('#inv-confirm-delete-btn')?.addEventListener('click', () => {
        if (!currentModalEntry) return;
        const investments = loadInvestments().filter(inv => inv.id !== currentModalEntry.id);
        saveInvestments(investments);
        modal?.close();
        if (typeof refreshBudgetPage === 'function') refreshBudgetPage();
    });
};

const wireSellForm = () => {
    const modal = document.querySelector('#investment-modal');
    const form  = document.querySelector('#sell-form');
    document.querySelector('#inv-cancel-btn')?.addEventListener('click', () => modal?.close());

    form?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!currentModalEntry) return;
        const data        = Object.fromEntries(new FormData(form));
        const investments = loadInvestments();
        const idx         = investments.findIndex(inv => inv.id === currentModalEntry.id);
        if (idx >= 0) {
            investments[idx].sellTarget = parseFloat(data.sellTarget);
            investments[idx].sellDate   = data.sellDate;
        }
        saveInvestments(investments);
        modal?.close();
        if (typeof refreshBudgetPage === 'function') refreshBudgetPage();
    });
};

/* ============================================================
   Budget Page rendering (only runs when #past-section exists)
   ============================================================ */

let refreshBudgetPage = null;

const initBudgetPage = async () => {
    const pastSection = document.querySelector('#past-section');
    if (!pastSection) return; // Not on budget page — skip

    const render = async () => {
        const investments = loadInvestments();
        const symbols     = [...new Set(investments.map(inv => inv.symbol))];
        let quoteMap      = {};

        if (symbols.length) {
            try { quoteMap = await fetchQuotes(symbols); }
            catch (err) { console.warn('Could not fetch quotes for portfolio:', err); }
        }

        renderInvestmentList(investments, quoteMap);
        renderPortfolioSummary(investments, quoteMap);
        renderSellPlans(investments, quoteMap);
    };

    refreshBudgetPage = render;

    // Wire Add Investment button
    document.querySelector('#add-investment-btn')?.addEventListener('click', () =>
        openInvestmentModal(null, 0, 'add')
    );

    // Wire Load Demo Data button
    document.querySelector('#load-demo-btn')?.addEventListener('click', () => {
        loadDemoData();
        render();
    });

    initInvestmentModal();
    await render();
};

/**
 * Render investment cards in the PAST section.
 */
const renderInvestmentList = (investments, quoteMap) => {
    const container = document.querySelector('#investment-list');
    if (!container) return;

    if (!investments.length) {
        container.innerHTML = '<p class="empty-state">No investments logged yet. Click &ldquo;+ Add Investment&rdquo; or &ldquo;Load Demo Data&rdquo; to get started.</p>';
        return;
    }

    container.innerHTML = investments.map(inv => {
        const q            = quoteMap[inv.symbol];
        const currentPrice = q ? q.currentPrice : null;
        const costBasis    = inv.shares * inv.purchasePrice;
        const currentVal   = currentPrice ? inv.shares * currentPrice : null;
        const gainLoss     = currentVal !== null ? currentVal - costBasis : null;
        const gainPct      = gainLoss !== null ? (gainLoss / costBasis) * 100 : null;
        const dir          = gainLoss !== null ? dirClass(gainLoss) : 'flat';

        const daysHeld = Math.floor((Date.now() - new Date(inv.purchaseDate)) / (1000 * 60 * 60 * 24));

        return `
            <div class="investment-card" data-id="${inv.id}">
                <div class="inv-card-header">
                    <div>
                        <span class="inv-card-symbol">${inv.symbol}</span>
                        <span class="inv-card-name">${inv.name || inv.symbol}</span>
                    </div>
                </div>
                <div class="inv-card-meta">
                    <span>${inv.shares} shares</span>
                    <span>Bought ${inv.purchaseDate}</span>
                    <span>At ${formatPrice(inv.purchasePrice)}</span>
                    <span>${daysHeld} days held</span>
                </div>
                <div class="inv-card-value">Cost: ${formatPrice(costBasis)}</div>
                ${currentVal !== null
                    ? `<div class="inv-card-value">Now: ${formatPrice(currentVal)}</div>
                       <div class="inv-card-gain ${dir}">
                           ${gainLoss >= 0 ? '+' : ''}${formatPrice(gainLoss)} (${gainLoss >= 0 ? '+' : ''}${gainPct.toFixed(2)}%)
                       </div>`
                    : '<div class="inv-card-gain flat">Live price unavailable</div>'}
                ${inv.notes ? `<p class="card-desc">${inv.notes}</p>` : ''}
                <div class="inv-card-actions">
                    <button class="action-button inv-edit-btn"   data-id="${inv.id}">Edit</button>
                    <button class="action-button inv-plan-btn"   data-id="${inv.id}">Plan Sale</button>
                    <button class="action-button btn-danger inv-delete-btn" data-id="${inv.id}">Delete</button>
                </div>
            </div>`;
    }).join('');

    // Wire card buttons
    container.querySelectorAll('.inv-edit-btn').forEach(btn => {
        const entry = investments.find(inv => inv.id === btn.dataset.id);
        btn.addEventListener('click', () => openInvestmentModal(entry?.symbol, 0, 'edit', entry));
    });
    container.querySelectorAll('.inv-delete-btn').forEach(btn => {
        const entry = investments.find(inv => inv.id === btn.dataset.id);
        btn.addEventListener('click', () => openInvestmentModal(null, 0, 'delete', entry));
    });
    container.querySelectorAll('.inv-plan-btn').forEach(btn => {
        const entry = investments.find(inv => inv.id === btn.dataset.id);
        btn.addEventListener('click', () => openInvestmentModal(null, 0, 'sell', entry));
    });
};

/**
 * Portfolio summary (PRESENT section) — uses Array.reduce().
 */
const renderPortfolioSummary = (investments, quoteMap) => {
    if (!investments.length) {
        ['total-invested','current-value','net-gain-loss','return-pct'].forEach(id => {
            const el = document.querySelector(`#${id}`);
            if (el) { el.textContent = '--'; el.className = 'summary-value'; }
        });
        document.querySelector('#positions-list')?.replaceChildren();
        return;
    }

    const totals = investments.reduce((acc, inv) => {
        const q    = quoteMap[inv.symbol];
        const cost = inv.shares * inv.purchasePrice;
        const curr = q ? inv.shares * q.currentPrice : cost; // fallback to cost if no quote
        return {
            invested: acc.invested + cost,
            current:  acc.current  + curr,
        };
    }, { invested: 0, current: 0 });

    const net     = totals.current - totals.invested;
    const retPct  = totals.invested ? (net / totals.invested) * 100 : 0;
    const dir     = net >= 0 ? 'up' : 'down';

    const set = (id, val, cls) => {
        const el = document.querySelector(`#${id}`);
        if (el) { el.textContent = val; el.className = `summary-value ${cls || ''}`; }
    };

    set('total-invested', formatPrice(totals.invested));
    set('current-value',  formatPrice(totals.current));
    set('net-gain-loss',  `${net >= 0 ? '+' : ''}${formatPrice(net)}`, dir);
    set('return-pct',     `${retPct >= 0 ? '+' : ''}${retPct.toFixed(2)}%`, dir);

    // Per-symbol breakdown
    const bySymbol = investments.reduce((acc, inv) => {
        if (!acc[inv.symbol]) acc[inv.symbol] = { cost: 0, curr: 0 };
        const q = quoteMap[inv.symbol];
        acc[inv.symbol].cost += inv.shares * inv.purchasePrice;
        acc[inv.symbol].curr += q ? inv.shares * q.currentPrice : inv.shares * inv.purchasePrice;
        return acc;
    }, {});

    const posEl = document.querySelector('#positions-list');
    if (posEl) {
        posEl.innerHTML = Object.entries(bySymbol).map(([sym, v]) => {
            const gain  = v.curr - v.cost;
            const pct   = v.cost ? (gain / v.cost) * 100 : 0;
            const d     = dirClass(gain);
            return `<div class="position-row">
                <span class="position-symbol">${sym}</span>
                <span>Invested: ${formatPrice(v.cost)}</span>
                <span>Now: ${formatPrice(v.curr)}</span>
                <span class="position-gain ${d}">${gain >= 0 ? '+' : ''}${formatPrice(gain)} (${pct.toFixed(1)}%)</span>
            </div>`;
        }).join('');
    }
};

/**
 * Sell plans (FUTURE section).
 */
const renderSellPlans = (investments, quoteMap) => {
    const container = document.querySelector('#sell-plans-list');
    if (!container) return;

    const withPlans = investments.filter(inv => inv.sellTarget && inv.sellDate);

    if (!withPlans.length) {
        container.innerHTML = '<p class="empty-state">No sell plans yet. Add a position above and click "Plan Sale".</p>';
        return;
    }

    container.innerHTML = withPlans.map(inv => {
        const q         = quoteMap[inv.symbol];
        const curPrice  = q ? q.currentPrice : inv.purchasePrice;
        const projVal   = inv.shares * inv.sellTarget;
        const cost      = inv.shares * inv.purchasePrice;
        const projGain  = projVal - cost;
        const projPct   = cost ? (projGain / cost) * 100 : 0;
        const dir       = dirClass(projGain);
        const daysUntil = Math.ceil((new Date(inv.sellDate) - Date.now()) / (1000 * 60 * 60 * 24));
        const vsNow     = inv.sellTarget - curPrice;

        return `<div class="sell-plan-row">
            <span class="position-symbol">${inv.symbol}</span>
            <span>Target: ${formatPrice(inv.sellTarget)}</span>
            <span>By: ${inv.sellDate}</span>
            <span>${daysUntil > 0 ? daysUntil + ' days away' : 'Past target date'}</span>
            <span>vs Now: ${vsNow >= 0 ? '+' : ''}${formatPrice(vsNow)}</span>
            <span class="position-gain ${dir}">Projected: ${projGain >= 0 ? '+' : ''}${formatPrice(projGain)} (${projPct.toFixed(1)}%)</span>
        </div>`;
    }).join('');
};

/**
 * Load demo data — seeds 16 positions across varied symbols and dates.
 */
const loadDemoData = () => {
    const demo = [
        { id: uid(), symbol: 'AAPL',  name: 'Apple Inc.',              shares: 10,  purchaseDate: '2024-01-15', purchasePrice: 185.20, notes: 'Long-term hold', sellTarget: 220, sellDate: '2027-01-15' },
        { id: uid(), symbol: 'MSFT',  name: 'Microsoft Corporation',   shares: 5,   purchaseDate: '2024-02-20', purchasePrice: 410.50, notes: 'AI play', sellTarget: 500, sellDate: '2027-06-30' },
        { id: uid(), symbol: 'NVDA',  name: 'NVIDIA Corporation',      shares: 3,   purchaseDate: '2024-03-10', purchasePrice: 850.00, notes: 'GPU supercycle', sellTarget: 1200, sellDate: '2027-03-10' },
        { id: uid(), symbol: 'TSLA',  name: 'Tesla Inc.',              shares: 8,   purchaseDate: '2024-04-05', purchasePrice: 165.00, notes: 'EV recovery bet', sellTarget: null, sellDate: null },
        { id: uid(), symbol: 'AMZN',  name: 'Amazon.com Inc.',         shares: 4,   purchaseDate: '2024-05-12', purchasePrice: 178.00, notes: 'AWS growth', sellTarget: 220, sellDate: '2027-05-12' },
        { id: uid(), symbol: 'JPM',   name: 'JPMorgan Chase',          shares: 6,   purchaseDate: '2024-06-18', purchasePrice: 195.00, notes: 'Dividend income', sellTarget: null, sellDate: null },
        { id: uid(), symbol: 'JNJ',   name: 'Johnson and Johnson',     shares: 7,   purchaseDate: '2024-07-22', purchasePrice: 150.00, notes: 'Healthcare defensive', sellTarget: 165, sellDate: '2027-07-01' },
        { id: uid(), symbol: 'XOM',   name: 'Exxon Mobil',             shares: 9,   purchaseDate: '2024-08-30', purchasePrice: 110.00, notes: 'Energy dividend', sellTarget: null, sellDate: null },
        { id: uid(), symbol: 'WMT',   name: 'Walmart Inc.',            shares: 12,  purchaseDate: '2024-09-15', purchasePrice: 68.00,  notes: 'Consumer staple', sellTarget: 85, sellDate: '2027-09-15' },
        { id: uid(), symbol: 'DIS',   name: 'The Walt Disney Company', shares: 15,  purchaseDate: '2024-10-02', purchasePrice: 92.00,  notes: 'Streaming rebound', sellTarget: 120, sellDate: '2027-10-02' },
        { id: uid(), symbol: 'NFLX',  name: 'Netflix Inc.',            shares: 2,   purchaseDate: '2024-11-08', purchasePrice: 680.00, notes: 'Password sharing fix', sellTarget: null, sellDate: null },
        { id: uid(), symbol: 'INTC',  name: 'Intel Corporation',       shares: 20,  purchaseDate: '2024-12-14', purchasePrice: 20.00,  notes: 'Turnaround play', sellTarget: 35, sellDate: '2028-01-01' },
        { id: uid(), symbol: 'AMD',   name: 'Advanced Micro Devices',  shares: 5,   purchaseDate: '2025-01-20', purchasePrice: 170.00, notes: 'GPU competitor', sellTarget: null, sellDate: null },
        { id: uid(), symbol: 'BA',    name: 'Boeing Company',          shares: 4,   purchaseDate: '2025-02-25', purchasePrice: 165.00, notes: 'Recovery from safety issues', sellTarget: 220, sellDate: '2027-12-31' },
        { id: uid(), symbol: 'META',  name: 'Meta Platforms Inc.',     shares: 3,   purchaseDate: '2025-03-10', purchasePrice: 540.00, notes: 'AI ads efficiency', sellTarget: 700, sellDate: '2027-06-01' },
        { id: uid(), symbol: 'V',     name: 'Visa Inc.',               shares: 6,   purchaseDate: '2025-04-15', purchasePrice: 270.00, notes: 'Payments network moat', sellTarget: null, sellDate: null },
    ];
    saveInvestments(demo);
};

/**
 * Last Visit Message
 */
function displayVisitMessage() {
    const lastVisit = localStorage.getItem('lastVisit');
    const now = Date.now();
    const msgEl = document.querySelector('#visit-message');
    if (!msgEl) return;

    if (!lastVisit) {
        msgEl.textContent = 'Welcome! Let us know if you have any questions.';
    } else {
        const days = Math.floor((now - Number(lastVisit)) / (1000 * 60 * 60 * 24));
        if (days < 1) {
            msgEl.textContent = 'Back so soon! Awesome!';
        } else if (days === 1) {
            msgEl.textContent = 'You last visited 1 day ago.';
        } else {
            msgEl.textContent = `You last visited ${days} days ago.`;
        }
    }
    localStorage.setItem('lastVisit', now);
}

/**
 * Initialisation — runs only on budget.html
 */
initBudgetPage();
displayVisitMessage();


