const CONSENT_STORAGE_KEY = 'cookieConsent';
const GA_MEASUREMENT_ID = 'G-F7HTCX5654';

function loadGoogleAnalytics() {
    window[`ga-disable-${GA_MEASUREMENT_ID}`] = false;
    if (document.getElementById('ga-script')) return;

    const script = document.createElement('script');
    script.id = 'ga-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    function gtag() {
        window.dataLayer.push(arguments);
    }
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', GA_MEASUREMENT_ID, { anonymize_ip: true });
}

function getStoredConsent() {
    try {
        return localStorage.getItem(CONSENT_STORAGE_KEY);
    } catch {
        return null;
    }
}

function saveConsent(choice) {
    try {
        localStorage.setItem(CONSENT_STORAGE_KEY, choice);
    } catch {
        // Ignore storage errors
    }
}

export function initConsent() {
    const bar = document.getElementById('cookie-bar');
    const acceptBtn = document.getElementById('cookie-accept');
    const declineBtn = document.getElementById('cookie-decline');
    const settingsBtn = document.getElementById('privacy-settings-btn');

    const stored = getStoredConsent();

    if (stored === 'granted') {
        loadGoogleAnalytics();
        if (bar) bar.hidden = true;
    } else if (stored === 'denied') {
        window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
        if (bar) bar.hidden = true;
    } else if (bar) {
        bar.hidden = false;
    }

    const handleChoice = (choice) => {
        saveConsent(choice);
        if (bar) bar.hidden = true;

        if (choice === 'granted') {
            loadGoogleAnalytics();
        } else {
            window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
        }
    };

    acceptBtn?.addEventListener('click', () => handleChoice('granted'));
    declineBtn?.addEventListener('click', () => handleChoice('denied'));
    settingsBtn?.addEventListener('click', () => {
        if (!bar) return;
        bar.hidden = false;
        acceptBtn?.focus();
    });
}
