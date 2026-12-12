// ── Hamburger toggle ──────────────────────────────────────────
const navButton = document.querySelector('#ham-btn');
const navBar = document.querySelector('#nav-bar');

if (navButton && navBar) {
    navButton.addEventListener('click', () => {
        const isOpen = navButton.classList.toggle('show');
        navButton.setAttribute('aria-expanded', isOpen);
        navBar.classList.toggle('show');
    });
}

// ── Wayfinding ────────────────────────────────────────────────
const setActiveNavLink = () => {
    const pathname = window.location.pathname;
    document.querySelectorAll('nav ul li a').forEach(link => {
        const href = link.getAttribute('href').replace(/^\.\//, '');
        if (pathname.endsWith('/' + href)) {
            link.parentElement.classList.add('current');
            link.setAttribute('aria-current', 'page');
        }
    });
};

document.addEventListener('hydrationComplete', setActiveNavLink);
document.addEventListener('hydrationFinished', setActiveNavLink);
document.addEventListener('DOMContentLoaded', setActiveNavLink);
setTimeout(setActiveNavLink, 100);
setTimeout(setActiveNavLink, 500);

// ── Submenu toggle (injected nav links) ───────────────────────
const initSubmenus = () => {
    const submenus = document.querySelectorAll('nav ul li.has-submenu > a.submenu-toggle');
    if (!submenus.length) return; // no submenus on this page — nothing to do

    submenus.forEach(toggle => {
        toggle.addEventListener('click', (e) => {
            e.preventDefault();
            const parentLi = toggle.closest('li.has-submenu');
            const isOpen = parentLi.classList.toggle('open');
            toggle.setAttribute('aria-expanded', isOpen);
        });
    });
};

document.addEventListener('hydrationComplete', initSubmenus);
document.addEventListener('hydrationFinished', initSubmenus);
// Fallback in case hydration already fired before this script ran
document.addEventListener('DOMContentLoaded', () => setTimeout(initSubmenus, 200));
