/**
 * home.mjs — Personal Finance Dashboard: Home page
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Randomly selects 6 stocks from tickers.json (Fisher-Yates shuffle),
 *              fetches live quotes via Twelve Data, renders featured stock cards,
 *              renders static news from news.json, and wires the stock detail modal.
 * Version: 1.0
 *
 * Features:
 * - Random 6-stock featured section — changes on every page load (W03 spotlights pattern)
 * - Live quote fetch with async/await + try/catch
 * - Static news from data/news.json (zero API credits)
 * - Detail modal imported from modal.mjs
 * - Watchlist star on each featured card
 *
 * Usage: <script src="scripts/home.mjs" type="module"></script>
 */

import { fetchQuotesHarmony, formatPrice, formatChange, dirClass } from './api.mjs';
import Carousel from './carousel.js';
import { fetchProfile } from './api-finnhub.mjs';
import { inWatchlist, addToWatchlist, removeFromWatchlist } from './watchlist.mjs';
import { openStockModal, initStockModal } from './modal.mjs';
import { openInvestmentModal, initInvestmentModal } from './budget.mjs';

/** Fisher-Yates shuffle — returns a new array in random order. */
const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

/**
 * Build a featured stock card HTML string.
 */
const buildCard = (ticker, quote) => {
    const dir     = dirClass(quote.changeAmount);
    const price   = formatPrice(quote.currentPrice);
    const chg     = formatChange(quote.changePercent);
    const watched = inWatchlist(ticker.symbol);

    return `
        <div class="stock-card" data-symbol="${ticker.symbol}">
            <div class="card-header">
                <span class="card-symbol">${ticker.symbol}</span>
                <span class="card-exchange">${ticker.exchange}</span>
            </div>
            <p class="card-name">${ticker.name}</p>
            <p class="card-price ${dir}">${price}</p>
            <span class="card-change ${dir}">${chg}</span>
            <small class="card-desc">H: ${formatPrice(quote.todayHigh)} &nbsp; L: ${formatPrice(quote.todayLow)}</small>
            <div class="card-actions">
                <button class="action-button button-details" data-symbol="${ticker.symbol}">Details</button>
                <button class="action-button button-watchlist${watched ? ' saved' : ''}"
                    data-symbol="${ticker.symbol}" aria-pressed="${watched}">
                    ${watched ? '\u2605 Saved' : '\u2606 Watch'}
                </button>
            </div>
        </div>`;
};

/**
 * Fetch tickers.json, shuffle, pick 6, fetch live quotes, render cards.
 */
const loadFeatured = async () => {
    const container = document.querySelector('#featured-cards');
    if (!container) return;

    try {
        const res = await fetch('data/tickers.json');
        if (!res.ok) throw new Error(`tickers.json: ${res.status}`);
        const tickers = await res.json();

        const featured = shuffle(tickers).slice(0, 6);
        const symbols  = featured.map(t => t.symbol);

        // Render placeholders immediately
        container.innerHTML = featured.map(t => `
            <div class="stock-card" data-symbol="${t.symbol}">
                <div class="card-header">
                    <span class="card-symbol">${t.symbol}</span>
                    <span class="card-exchange">${t.exchange}</span>
                </div>
                <p class="card-name">${t.name}</p>
                <p class="card-price loading-dots">Loading</p>
                <div class="card-actions">
                    <button class="action-button button-details" data-symbol="${t.symbol}">Details</button>
                </div>
            </div>`).join('');

        const quoteMap = await fetchQuotesHarmony(symbols);

        // Build enriched array — ticker metadata + live quote — same shape as allStocks in stocks.mjs
        const featuredWithQuotes = featured.map(ticker => ({
            ...ticker,
            quote: quoteMap[ticker.symbol] || null,
        }));

        container.innerHTML = featuredWithQuotes.map(stock =>
            buildCard(stock, stock.quote || {})
        ).join('');

        // Pass featuredWithQuotes (has quote property) not raw tickers
        container.querySelectorAll('.button-details').forEach(btn =>
            btn.addEventListener('click', () => openStockModal(btn.dataset.symbol, featuredWithQuotes))
        );
        container.querySelectorAll('.button-watchlist').forEach(btn =>
            btn.addEventListener('click', () => toggleWatchlist(btn))
        );

    } catch (error) {
        container.innerHTML = `<p class="empty-state">Could not load quotes: ${error.message}</p>`;
        console.error('loadFeatured error:', error);
    }
};

const toggleWatchlist = (btn) => {
    const sym = btn.dataset.symbol;
    if (inWatchlist(sym)) {
        removeFromWatchlist(sym);
        btn.classList.remove('saved');
        btn.setAttribute('aria-pressed', 'false');
        btn.textContent = '\u2606 Watch';
    } else {
        addToWatchlist(sym);
        btn.classList.add('saved');
        btn.setAttribute('aria-pressed', 'true');
        btn.textContent = '\u2605 Saved';
    }
};

/**
 * Render static news from data/news.json.
 */
const loadNews = async () => {
    const list = document.querySelector('#news-list');
    if (!list) return;

    try {
        const res = await fetch('data/news.json');
        if (!res.ok) throw new Error(`news.json: ${res.status}`);
        const articles = await res.json();

        list.innerHTML = articles.map(a => `
            <li class="news-item">
                <a href="${a.url}" target="_blank" rel="noopener">${a.headline}</a>
                <p class="news-meta">${a.source} &bull; ${a.date}</p>
                <p class="news-summary">${a.summary}</p>
            </li>`).join('');
    } catch (error) {
        list.innerHTML = `<li class="empty-state">Could not load news.</li>`;
        console.error('loadNews error:', error);
    }
};

/**
 * Initialisation
 */
// Hero image carousel — stalkyard pattern (JS-injected CSS, JSON-driven)
new Carousel({
    target: '#carousel',
    images: './images/heroes',
    dataSource: 'data/heroes.json'
});

loadFeatured();
loadNews();
initStockModal();
initInvestmentModal();





