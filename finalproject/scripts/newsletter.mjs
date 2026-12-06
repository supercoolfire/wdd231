/**
 * newsletter.mjs — Personal Finance Dashboard: Newsletter form
 * Author: Jayser Pilapil
 * Description: Handles the newsletter subscription form on the home page.
 *   - Sets the hidden timestamp field on page load
 *   - Loads dial codes + auto-detects user country (chamber join pattern)
 *   - Updates flag image and dial code display on country change
 *   - Auto-formats phone number as 555 555 5555
 */

import { detectAndLoadDialCodes } from './detectAndLoadDialCodes.mjs';

// -- Timestamp -------------------------------------------------------
const timestampField = document.querySelector('#nl-timestamp');
if (timestampField) {
    timestampField.value = new Date().toLocaleDateString();
}

// -- Dial codes (flag + country code select) -------------------------
// detectAndLoadDialCodes.mjs queries #country-code, #country-flag, #dial-code-display
detectAndLoadDialCodes();

// -- Country select: update flag + dial code display on change -------
const countrySelect = document.querySelector('#country-code');
const countryFlag   = document.querySelector('#country-flag');
const dialDisplay   = document.querySelector('#dial-code-display');

if (countrySelect) {
    countrySelect.addEventListener('change', () => {
        const selected = countrySelect.selectedOptions[0];
        if (!selected) return;
        if (countryFlag && selected.dataset.flag) {
            countryFlag.src = selected.dataset.flag;
            countryFlag.alt = selected.textContent.split('(')[0].trim() + ' flag';
        }
        if (dialDisplay) dialDisplay.textContent = selected.value;
    });
}

// -- Phone auto-format (spaces: 555 555 5555) ------------------------
const phoneInput = document.querySelector('#phone');
if (phoneInput) {
    phoneInput.addEventListener('input', () => {
        const digits    = phoneInput.value.replace(/\D/g, '').slice(0, 10);
        let formatted   = digits.slice(0, 3);
        if (digits.length > 3) formatted += ' ' + digits.slice(3, 6);
        if (digits.length > 6) formatted += ' ' + digits.slice(6, 10);
        phoneInput.value = formatted;
    });
}
