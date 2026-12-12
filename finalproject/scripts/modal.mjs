/**
 * modal.mjs — Personal Finance Dashboard: shared stock detail modal
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Opens the stock detail dialog with full quote stats,
 *              Finnhub company profile, a 90-day Chart.js price chart,
 *              and a "Track Investment" button.
 *              Shared by home.mjs and stocks.mjs.
 * Version: 1.1
 *
 * Usage: import { openStockModal, initStockModal } from './modal.mjs';
 *
 * Required HTML on the page:
 *   <dialog id="stock-modal" class="stock-modal">
 *     <button class="modal-close" id="modal-close" aria-label="Close">&#x2715;</button>
 *     <div id="modal-body" class="modal-body"></div>
 *   </dialog>
 *
 * Chart.js is loaded on demand the first time a modal opens (lazy — not in <head>).
 *
 * CSS classes used: .modal-symbol, .modal-name, .modal-industry, .modal-logo,
 *   .modal-market-badge.open/.closed, .modal-price, .modal-stats-grid,
 *   .modal-chart-wrap, .modal-chart-status, .modal-track-btn
 */

import { fetchCandles, formatPrice, formatChange, formatVolume, dirClass } from './api-twelvedata.mjs';
import { fetchProfile } from './api-finnhub.mjs';

/** Active Chart.js instance — destroyed on modal close to avoid canvas reuse error. */
let activeChart = null;

/** Whether Chart.js has already been injected into the page. */
let chartJsLoaded = typeof Chart !== 'undefined';

/**
 * Lazily injects Chart.js from CDN the first time it is needed.
 * Subsequent calls resolve immediately (guard on chartJsLoaded).
 * @returns {Promise<void>}
 */
const ensureChartJs = () => {
    if (chartJsLoaded) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js';
        script.onload  = () => { chartJsLoaded = true; resolve(); };
        script.onerror = () => reject(new Error('Failed to load Chart.js'));
        document.head.appendChild(script);
    });
};

/**
 * Open the stock detail modal for a symbol.
 * @param {string} symbol
 * @param {object[]} allStocks — full ticker+quote array from the page
 */
export const openStockModal = async (symbol, allStocks) => {
    const modal = document.querySelector('#stock-modal');
    const body  = document.querySelector('#modal-body');
    if (!modal || !body) return;

    const stock = allStocks.find(s => s.symbol === symbol);
    if (!stock) return;

    // Destroy any previous chart before rebuilding the DOM
    if (activeChart) { activeChart.destroy(); activeChart = null; }

    const q = stock.quote;

    // Show loading state immediately so the modal opens fast
    body.innerHTML = `
        <p class="modal-symbol">${symbol}</p>
        <p class="modal-name">${stock.name}</p>
        <p class="loading-dots">Loading details</p>`;
    modal.showModal();

    try {
        // Fetch profile and candles in parallel — candles are localStorage-cached (1 credit first time)
        const [profile, candles] = await Promise.allSettled([
            fetchProfile(symbol),
            fetchCandles(symbol)
        ]);

        const prof = profile.status === 'fulfilled' ? profile.value : {};
        const cand = candles.status === 'fulfilled'  ? candles.value : null;

        const dir   = q ? dirClass(q.changeAmount) : 'flat';
        const badge = q
            ? (q.isMarketOpen
                ? '<span class="modal-market-badge open">Market Open</span>'
                : '<span class="modal-market-badge closed">Market Closed</span>')
            : '';

        // Slice to last 90 days for the chart display (candles may hold up to 2 years)
        const chartLabels = cand ? cand.labels.slice(-90) : [];
        const chartCloses = cand ? cand.closes.slice(-90) : [];

        body.innerHTML = `
            ${prof.logo ? `<img class="modal-logo" src="${prof.logo}" alt="${prof.name || symbol} logo" loading="lazy">` : ''}
            <p class="modal-symbol">${symbol}</p>
            <p class="modal-name">${prof.name || stock.name}</p>
            <p class="modal-industry">${prof.finnhubIndustry || stock.sector} &bull; ${prof.exchange || stock.exchange}</p>
            ${badge}
            ${q ? `<p class="modal-price ${dir}">${formatPrice(q.currentPrice)} <span class="card-change ${dir}">${formatChange(q.changePercent)}</span></p>` : ''}
            <div class="modal-stats-grid">
                <div><div class="modal-stat-label">Open</div><div class="modal-stat-value">${q ? formatPrice(q.todayOpen) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">Prev Close</div><div class="modal-stat-value">${q ? formatPrice(q.previousClose) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">High</div><div class="modal-stat-value">${q ? formatPrice(q.todayHigh) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">Low</div><div class="modal-stat-value">${q ? formatPrice(q.todayLow) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">Volume</div><div class="modal-stat-value">${q ? formatVolume(q.volume) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">Market Cap</div><div class="modal-stat-value">${prof.marketCapitalization ? '$' + (prof.marketCapitalization / 1000).toFixed(1) + 'T' : 'N/A'}</div></div>
                <div><div class="modal-stat-label">52W High</div><div class="modal-stat-value">${q && q.week52High ? formatPrice(q.week52High) : 'N/A'}</div></div>
                <div><div class="modal-stat-label">52W Low</div><div class="modal-stat-value">${q && q.week52Low ? formatPrice(q.week52Low) : 'N/A'}</div></div>
            </div>

            <!-- 90-day price chart -->
            <div class="modal-chart-wrap">
                ${chartLabels.length
                    ? `<canvas id="price-chart" role="img" aria-label="90-day closing price chart for ${symbol}"></canvas>`
                    : `<p class="modal-chart-status">Chart data unavailable — ${candles.reason?.message || 'API limit reached'}</p>`
                }
            </div>

            <button class="modal-track-btn" id="modal-track-btn"
                data-symbol="${symbol}"
                data-price="${q ? q.currentPrice : 0}">
                + Track Investment
            </button>`;

        // Render Chart.js line chart if candle data loaded
        await ensureChartJs();
        if (chartLabels.length && typeof Chart !== 'undefined') {
            const canvas = document.querySelector('#price-chart');
            if (canvas) {
                const isUp  = chartCloses.at(-1) >= chartCloses[0];
                const color = isUp ? '#00c896' : '#c0392b';

                activeChart = new Chart(canvas, {
                    type: 'line',
                    data: {
                        labels: chartLabels,
                        datasets: [{
                            label: `${symbol} Close`,
                            data: chartCloses,
                            borderColor: color,
                            backgroundColor: color + '22',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: true,
                            tension: 0.3
                        }]
                    },
                    options: {
                        responsive: true,
                        plugins: {
                            legend: { display: false },
                            tooltip: { callbacks: { label: ctx => `$${ctx.parsed.y.toFixed(2)}` } }
                        },
                        scales: {
                            x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } },
                            y: { ticks: { callback: v => `$${v.toFixed(0)}` } }
                        }
                    }
                });
            }
        }

        // Wire Track Investment button
        document.querySelector('#modal-track-btn')?.addEventListener('click', (e) => {
            const { openInvestmentModal } = window.__pfd_budget__ || {};
            if (openInvestmentModal) {
                modal.close();
                openInvestmentModal(e.target.dataset.symbol, parseFloat(e.target.dataset.price) || 0, 'add');
            }
        });

    } catch (error) {
        body.innerHTML += `<p class="empty-state">Could not load details: ${error.message}</p>`;
        console.error('openStockModal error:', error);
    }
};

/**
 * Wire close button, backdrop click for the stock detail modal.
 * Destroys the Chart.js instance on close to avoid canvas reuse error.
 */
export const initStockModal = () => {
    const modal    = document.querySelector('#stock-modal');
    const closeBtn = document.querySelector('#modal-close');
    if (!modal) return;

    const closeModal = () => {
        if (activeChart) { activeChart.destroy(); activeChart = null; }
        modal.close();
    };

    closeBtn?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    // Esc triggers native close — also need to destroy chart
    modal.addEventListener('close', () => {
        if (activeChart) { activeChart.destroy(); activeChart = null; }
    });
};


const initRicksterEggV2 = () => {
    if (document.getElementById('video-container')) return;
    if (!document.body) return;

    document.body.insertAdjacentHTML('beforeend', `
        <div id="video-container" class="modal-rickster-egg" style="display: none;">
            <video preload="none" playsinline id="rick-video" controls>
                <source src="images/rick-roll.mp4" type="video/mp4">
                <p>Your browser does not support the video tag.</p>
            </video>
        </div>
    `);

    const modal = document.getElementById('video-container');
    const video = document.getElementById('rick-video');

    document.addEventListener('click', (event) => {
        const trigger = event.target.closest('.rickster-egg');
        const isVisible = modal.style.display === 'flex';

        if (trigger) {
            if (isVisible) {
                video.pause();
                modal.style.display = 'none';
            } else {
                modal.style.display = 'flex';
                video.play();
            }
            return;
        }

        if (event.target === modal) {
            video.pause();
            modal.style.display = 'none';
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal.style.display === 'flex') {
            video.pause();
            modal.style.display = 'none';
        }
    });
};

if (document.readyState !== 'loading') {
    initRicksterEggV2();
} else {
    document.addEventListener('DOMContentLoaded', initRicksterEggV2);
}




