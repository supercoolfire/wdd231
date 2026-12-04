/**
 * thankyou.mjs — Personal Finance Dashboard: thank-you confirmation page
 * Author: Jayser Pilapil
 * Date: 2026-12-04
 * Description: Reads URLSearchParams from the newsletter form submission
 *              and displays the confirmed name, email, and interests.
 * Version: 1.0
 *
 * Usage: <script src="scripts/thankyou.mjs" type="module"></script>
 */

const params = new URLSearchParams(window.location.search);

const nameEl      = document.querySelector('#confirmed-name');
const emailEl     = document.querySelector('#confirmed-email');
const interestsEl = document.querySelector('#confirmed-interests');

if (nameEl)      nameEl.textContent      = params.get('name')       || 'Subscriber';
if (emailEl)     emailEl.textContent     = params.get('email')      || '(no email provided)';
if (interestsEl) interestsEl.textContent = params.getAll('interests').join(', ') || 'General updates';
