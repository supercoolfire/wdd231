/**
 * discover.js
 * Author: Jayser Pilapil
 * Description: Renders 8 discover cards from theme-aware ES module data,
 *              tracks the last visit date with localStorage and displays a
 *              message on return, re-renders cards when the user toggles
 *              the light/dark theme, and opens a single reusable <dialog>
 *              on "Learn More" click showing additional info not on the card.
 * Version: 1.2.0
 *
 * * *
 *
 * Usage - load in <head> as a module (defer is implicit for type="module"):
<script src="scripts/discover.js" type="module"></script>
 *
 * Required HTML containers:
<div id="discover-places"></div>
<p id="visit-message"></p>
<dialog id="discover-modal">...</dialog>
 *
 * CSS classes written to DOM:
 *   - .discover-card   -- card wrapper div
 *   - .item1 to .item8 -- grid-area placement classes on each card
 *
 * Modal fields from .mjs (additional info not shown on card):
 *   hours, cost, tips, website
 */

import { items as lightItems } from '../data/discover-light.mjs';
import { items as darkItems }  from '../data/discover-dark.mjs';

/**
 * Data Selection
 */
function getItems() {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? darkItems
    : lightItems;
}

/**
 * Modal Display
 */
const modal = document.querySelector('#discover-modal');

function displayItemDetails(item) {
  modal.innerHTML = `
    <button class="close-modal-btn" id="discover-modal-close" aria-label="Close">&#10005;</button>
    <h2>${item.name}</h2>
    <dl>
      <dt>Hours</dt>
      <dd>${item.hours}</dd>
      <dt>Cost</dt>
      <dd>${item.cost}</dd>
      <dt>Tips</dt>
      <dd>${item.tips}</dd>
      <dt>Learn More</dt>
      <dd><a href="${item.website}" target="_blank" rel="noopener noreferrer">Visit Website</a></dd>
    </dl>
  `;
  modal.querySelector('#discover-modal-close').addEventListener('click', () => modal.close());
  modal.showModal();
}

// Close on backdrop click
if (modal) {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });
}

/**
 * Card Rendering
 */
function renderCards(items) {
  const container = document.querySelector('#discover-places');
  if (!container) return;
  container.innerHTML = '';

  items.forEach((item, index) => {
    const div = document.createElement('div');
    div.classList.add('discover-card', `item${index + 1}`);

    const h2 = document.createElement('h2');
    h2.textContent = item.name;

    const figure = document.createElement('figure');
    const img = document.createElement('img');
    img.src = item.image;
    img.alt = item.name;
    img.width = 300;
    img.height = 200;
    img.loading = 'lazy';
    img.className = 'rickster-egg';
    figure.appendChild(img);

    const address = document.createElement('address');
    address.textContent = item.address;

    const p = document.createElement('p');
    p.textContent = item.description;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Learn More';
    btn.addEventListener('click', () => displayItemDetails(item));

    div.append(h2, figure, address, p, btn);
    container.appendChild(div);
  });
}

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
 * Theme Change Listener
 */
const themeObserver = new MutationObserver(() => renderCards(getItems()));
themeObserver.observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme']
});

/**
 * Initialization
 */
renderCards(getItems());
displayVisitMessage();