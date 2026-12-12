const params = new URLSearchParams(window.location.search);

const nameEl      = document.querySelector('#confirmed-name');
const emailEl     = document.querySelector('#confirmed-email');
const interestsEl = document.querySelector('#confirmed-interests');

if (nameEl)      nameEl.textContent      = params.get('name')       || 'Subscriber';
if (emailEl)     emailEl.textContent     = params.get('email')      || '(no email provided)';
if (interestsEl) interestsEl.textContent = params.getAll('interests').join(', ') || 'General updates';
