import { fetchCountries, fetchHolidays, fetchWeather } from './api.js';
import { initConsent } from './consent.js';
import { getPhaseIcon, getWeatherInfo, icons, starFilled, starOutline } from './icons.js';
import {
    formatClockTime,
    formatDateLong,
    getDayFraction,
    getDayPhase,
    getGreeting,
    getLocalTimeZone,
    getOffsetDiffLabel,
    getOffsetMinutes,
    getTimeParts,
    getTimezoneLongName,
} from './time.js';
import { initTimelapse, setTargetTimezone } from './timelapse.js';

const THEME_STORAGE_KEY = 'color-scheme';
const FORMAT_STORAGE_KEY = 'clockFormat24h';
const FAVORITES_STORAGE_KEY = 'clockFavorites';

const intFmt = new Intl.NumberFormat('de-DE');
const tempFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const coordFmt = new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const localTz = getLocalTimeZone();

let is24Hour = loadFormatPreference();
let favorites = loadFavorites();
let allCountries = [];
const countriesById = new Map();

// Index page state
let searchTerm = '';
let activeRegion = 'all';
let showFavoritesOnly = false;
let sortBy = 'name';
let viewMode = 'compact';

const visibleIds = new Set();
const renderedRefsById = new Map();
const svgTemplateCache = new Map();
let gridObserver = null;
let gridAbortController = null;
let searchDebounceId = null;
let renderGeneration = 0;
let cancelPendingChunk = null;

// Modal state
let modalCountry = null;
let modalRefs = null;
let modalAbortController = null;

// Details page state
let detailCountry = null;
let detailRefs = null;
let detailAbortController = null;

// Clock tick timer
let tickIntervalId = null;

function isAbortError(err) {
    return err instanceof DOMException && err.name === 'AbortError';
}

function cloneSvgNode(svgMarkup) {
    let templateNode = svgTemplateCache.get(svgMarkup);
    if (!templateNode) {
        const tpl = document.createElement('template');
        tpl.innerHTML = svgMarkup;
        templateNode = tpl.content.firstElementChild;
        svgTemplateCache.set(svgMarkup, templateNode);
    }
    return templateNode.cloneNode(true);
}

function loadFormatPreference() {
    try {
        const stored = localStorage.getItem(FORMAT_STORAGE_KEY);
        if (stored === 'false') return false;
    } catch {
        // Ignore storage errors
    }
    return true;
}

function loadFavorites() {
    try {
        const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return new Set(parsed.map((id) => String(id).toUpperCase()));
        }
    } catch {
        // Ignore storage errors
    }
    return new Set();
}

function saveFavorites() {
    try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
    } catch {
        // Ignore storage errors
    }
}

function syncFavCountBadge() {
    const badge = document.getElementById('fav-count');
    if (badge) {
        badge.textContent = String(favorites.size);
    }
}

function syncFavButton(btn, country, isFav) {
    if (!btn) return;
    btn.classList.toggle('active', isFav);
    btn.setAttribute('aria-pressed', String(isFav));
    const name = country?.name || btn.dataset.id || 'Land';
    btn.setAttribute(
        'aria-label',
        `${name} als Favorit ${isFav ? 'entfernen' : 'speichern'}`,
    );
    const desired = isFav ? '1' : '0';
    if (btn.dataset.favState !== desired) {
        btn.dataset.favState = desired;
        btn.replaceChildren(cloneSvgNode(isFav ? starFilled : starOutline));
    }
}

function syncFavoriteButtonsInPlace(countryId) {
    const id = countryId.toUpperCase();
    const country = countriesById.get(id);
    const isFav = favorites.has(id);

    const gridRef = renderedRefsById.get(id);
    if (gridRef?.favBtn) {
        syncFavButton(gridRef.favBtn, country, isFav);
    }

    if (modalCountry?.id === id && modalRefs?.favBtn) {
        syncFavButton(modalRefs.favBtn, country, isFav);
    }

    if (detailCountry?.id === id && detailRefs?.favBtn) {
        syncFavButton(detailRefs.favBtn, country, isFav);
    }
}

function toggleFavorite(countryId) {
    if (!countryId) return;
    const id = countryId.toUpperCase();
    if (favorites.has(id)) {
        favorites.delete(id);
    } else {
        favorites.add(id);
    }

    saveFavorites();
    syncFavCountBadge();

    if (showFavoritesOnly && document.getElementById('country-grid')) {
        applyFiltersAndRender();
        if (modalCountry?.id === id && modalRefs?.favBtn) {
            syncFavButton(modalRefs.favBtn, modalCountry, favorites.has(id));
        }
        return;
    }

    syncFavoriteButtonsInPlace(id);
}

// --- Theme Toggle (Two-state system-aware per Modern Web Guidance) ---
function initThemeToggle() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const btn = document.getElementById('toggle-theme');
    const darkQuery =
        typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-color-scheme: dark)')
            : null;

    const getStoredScheme = () => {
        try {
            const val = localStorage.getItem(THEME_STORAGE_KEY);
            return val === 'light' || val === 'dark' ? val : null;
        } catch {
            return null;
        }
    };

    const getSystemScheme = () => (darkQuery?.matches ? 'dark' : 'light');

    const syncThemeUI = () => {
        const stored = getStoredScheme();
        if (meta) {
            meta.content = stored ?? 'light dark';
        }
        btn?.removeAttribute('aria-label');
    };

    syncThemeUI();

    btn?.addEventListener('click', () => {
        const stored = getStoredScheme();
        const rendered = stored ?? getSystemScheme();
        const target = rendered === 'dark' ? 'light' : 'dark';
        const systemScheme = getSystemScheme();

        if (target === systemScheme) {
            try {
                localStorage.removeItem(THEME_STORAGE_KEY);
            } catch {
                // Ignore storage errors
            }
            if (meta) meta.content = 'light dark';
        } else {
            try {
                localStorage.setItem(THEME_STORAGE_KEY, target);
            } catch {
                // Ignore storage errors
            }
            if (meta) meta.content = target;
        }

        syncThemeUI();
    });

    darkQuery?.addEventListener('change', syncThemeUI);

    window.addEventListener('storage', (e) => {
        if (e.key === THEME_STORAGE_KEY) {
            syncThemeUI();
        } else if (e.key === FORMAT_STORAGE_KEY) {
            is24Hour = loadFormatPreference();
            syncFormatButton();
            tickClocks();
        } else if (e.key === FAVORITES_STORAGE_KEY) {
            favorites = loadFavorites();
            syncFavCountBadge();
            if (document.getElementById('country-grid')) {
                applyFiltersAndRender();
            }
            if (modalCountry && modalRefs?.favBtn) {
                syncFavButton(modalRefs.favBtn, modalCountry, favorites.has(modalCountry.id));
            }
            if (detailCountry && detailRefs?.favBtn) {
                syncFavButton(detailRefs.favBtn, detailCountry, favorites.has(detailCountry.id));
            }
        }
    });
}

// --- 24h / 12h Format Toggle ---
function syncFormatButton() {
    const btn = document.getElementById('toggle-format');
    if (!btn) return;
    btn.textContent = is24Hour ? '24h' : '12h';
    btn.setAttribute('aria-pressed', String(is24Hour));
}

function initFormatToggle() {
    const btn = document.getElementById('toggle-format');
    if (!btn) return;
    syncFormatButton();

    btn.addEventListener('click', () => {
        is24Hour = !is24Hour;
        try {
            localStorage.setItem(FORMAT_STORAGE_KEY, String(is24Hour));
        } catch {
            // Ignore storage errors
        }
        syncFormatButton();
        tickClocks();
    });
}

// --- Shared DOM Helpers ---
function setTextIfChanged(el, text) {
    if (el && el.textContent !== text) {
        el.textContent = text;
    }
}

function createMetaItem(iconSvg, labelText, initialValueText) {
    const item = document.createElement('div');
    item.className = 'meta-item';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'meta-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.replaceChildren(cloneSvgNode(iconSvg));

    const textWrap = document.createElement('div');
    textWrap.className = 'meta-text';

    const labelEl = document.createElement('span');
    labelEl.className = 'meta-label';
    labelEl.textContent = labelText;

    const valueEl = document.createElement('span');
    valueEl.className = 'meta-value';
    valueEl.textContent = initialValueText;

    textWrap.append(labelEl, valueEl);
    item.append(iconWrap, textWrap);

    return { item, iconWrap, valueEl };
}

function createDaybarStructure(container) {
    container.replaceChildren();
    container.classList.add('daybar');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', 'Tageszeit-Vergleich');

    const track = document.createElement('div');
    track.className = 'daybar-track';

    const markerTarget = document.createElement('span');
    markerTarget.className = 'daybar-marker-target';
    markerTarget.setAttribute('aria-hidden', 'true');

    const markerLocal = document.createElement('span');
    markerLocal.className = 'daybar-marker-local';
    markerLocal.setAttribute('aria-hidden', 'true');

    track.append(markerTarget, markerLocal);

    const ticks = document.createElement('div');
    ticks.className = 'daybar-ticks';
    ticks.setAttribute('aria-hidden', 'true');
    for (const label of ['00', '06', '12', '18', '24']) {
        const span = document.createElement('span');
        span.textContent = label;
        ticks.appendChild(span);
    }

    const legend = document.createElement('div');
    legend.className = 'daybar-legend';

    const targetLegend = document.createElement('span');
    targetLegend.className = 'daybar-legend-item';
    const targetSwatch = document.createElement('span');
    targetSwatch.className = 'daybar-swatch-target';
    targetSwatch.setAttribute('aria-hidden', 'true');
    const targetLabel = document.createElement('span');
    targetLegend.append(targetSwatch, targetLabel);

    const localLegend = document.createElement('span');
    localLegend.className = 'daybar-legend-item';
    const localSwatch = document.createElement('span');
    localSwatch.className = 'daybar-swatch-local';
    localSwatch.setAttribute('aria-hidden', 'true');
    const localLabel = document.createElement('span');
    localLegend.append(localSwatch, localLabel);

    legend.append(targetLegend, localLegend);
    container.append(track, ticks, legend);

    return { container, targetLabel, localLabel };
}

function updateDaybar(refs, country, now) {
    if (!refs) return;
    const targetPct = Math.min(100, Math.max(0, getDayFraction(country.tz, now) * 100));
    const localPct = Math.min(100, Math.max(0, getDayFraction(localTz, now) * 100));

    refs.container.style.setProperty('--target-pct', `${targetPct.toFixed(2)}%`);
    refs.container.style.setProperty('--local-pct', `${localPct.toFixed(2)}%`);

    const targetTime = formatClockTime(country.tz, now, is24Hour, false);
    const localTime = formatClockTime(localTz, now, is24Hour, false);
    setTextIfChanged(refs.targetLabel, `${country.name}: ${targetTime}`);
    setTextIfChanged(refs.localLabel, `Ortszeit: ${localTime}`);
}

function applyWeatherResult(weatherEl, weatherIconEl, weather) {
    if (!weather) {
        if (weatherIconEl) weatherIconEl.replaceChildren(cloneSvgNode(icons.thermometer));
        setTextIfChanged(weatherEl, 'Keine Daten');
        return;
    }

    const info = getWeatherInfo(weather.weathercode);
    if (weatherIconEl) weatherIconEl.replaceChildren(cloneSvgNode(info.iconSvg));
    setTextIfChanged(weatherEl, `${tempFmt.format(weather.temperature)} °C · ${info.label}`);
}

async function hydrateDynamicMeta(country, refs, signal, onHolidaysLoaded = null) {
    const weatherPromise = fetchWeather(country, signal)
        .then((weather) => {
            if (signal?.aborted) return;
            applyWeatherResult(refs.weatherEl, refs.weatherIconEl, weather);
        })
        .catch((err) => {
            if (isAbortError(err)) return;
            applyWeatherResult(refs.weatherEl, refs.weatherIconEl, null);
        });

    const holidaysPromise = fetchHolidays(country, signal)
        .then((holidays) => {
            if (signal?.aborted) return;
            setTextIfChanged(refs.holidayEl, holidays.nextText);
            if (onHolidaysLoaded) onHolidaysLoaded(holidays);
        })
        .catch((err) => {
            if (isAbortError(err)) return;
            setTextIfChanged(refs.holidayEl, 'Keine Daten');
        });

    await Promise.allSettled([weatherPromise, holidaysPromise]);
}

// --- Compact Tile Builder ---
function createCompactTile(country, index) {
    const idLower = country.id.toLowerCase();
    const isFav = favorites.has(country.id);

    const article = document.createElement('article');
    article.className = 'country-tile';
    article.dataset.id = country.id;

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'tile-open';
    openBtn.dataset.action = 'open';
    openBtn.dataset.id = country.id;

    const header = document.createElement('span');
    header.className = 'tile-header';

    const flag = document.createElement('img');
    flag.className = 'tile-flag';
    flag.src = `https://flagcdn.com/w40/${idLower}.png`;
    flag.srcset = `https://flagcdn.com/w40/${idLower}.png 1x, https://flagcdn.com/w80/${idLower}.png 2x`;
    flag.width = 32;
    flag.height = 24;
    flag.alt = '';
    flag.decoding = 'async';
    if (index >= 24) {
        flag.loading = 'lazy';
    }

    const code = document.createElement('span');
    code.className = 'tile-code';
    code.textContent = country.id;

    header.append(flag, code);

    const nameEl = document.createElement('span');
    nameEl.className = 'tile-name';
    nameEl.textContent = country.name;

    const capitalEl = document.createElement('span');
    capitalEl.className = 'tile-capital';
    capitalEl.textContent = country.capital;

    const timeRow = document.createElement('span');
    timeRow.className = 'tile-time-row';

    const timeEl = document.createElement('time');
    timeEl.className = 'tile-time clock-time';
    timeEl.textContent = '--:--';

    const phaseEl = document.createElement('span');
    phaseEl.className = 'tile-phase';
    phaseEl.setAttribute('aria-hidden', 'true');

    const offsetEl = document.createElement('span');
    offsetEl.className = 'tile-offset';
    offsetEl.textContent = '--';

    timeRow.append(timeEl, phaseEl, offsetEl);
    openBtn.append(header, nameEl, capitalEl, timeRow);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn';
    favBtn.dataset.action = 'fav';
    favBtn.dataset.id = country.id;
    syncFavButton(favBtn, country, isFav);

    article.append(openBtn, favBtn);

    return {
        element: article,
        refs: {
            mode: 'compact',
            country,
            favBtn,
            timeEl,
            phaseEl,
            offsetEl,
            lastPhase: null,
        },
    };
}

// --- Full Card Builder ---
function createCountryCard(country, index) {
    const idLower = country.id.toLowerCase();
    const isFav = favorites.has(country.id);

    const article = document.createElement('article');
    article.className = 'country-card';
    article.dataset.id = country.id;

    const header = document.createElement('div');
    header.className = 'card-header';

    const flag = document.createElement('img');
    flag.className = 'card-flag';
    flag.src = `https://flagcdn.com/w80/${idLower}.png`;
    flag.srcset = `https://flagcdn.com/w80/${idLower}.png 1x, https://flagcdn.com/w160/${idLower}.png 2x`;
    flag.width = 48;
    flag.height = 36;
    flag.alt = '';
    flag.decoding = 'async';
    if (index >= 6) {
        flag.loading = 'lazy';
    }

    const headingWrap = document.createElement('div');
    const titleEl = document.createElement('h2');
    titleEl.className = 'card-title';
    titleEl.textContent = country.name;

    const greetingEl = document.createElement('p');
    greetingEl.className = 'card-greeting';
    greetingEl.textContent = '…';
    headingWrap.append(titleEl, greetingEl);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn';
    favBtn.dataset.action = 'fav';
    favBtn.dataset.id = country.id;
    syncFavButton(favBtn, country, isFav);

    header.append(flag, headingWrap, favBtn);

    const clockRow = document.createElement('div');
    clockRow.className = 'card-clock-row';

    const timeEl = document.createElement('time');
    timeEl.className = 'card-clock clock-time';
    timeEl.textContent = '--:--:--';

    const offsetEl = document.createElement('span');
    offsetEl.className = 'card-offset';
    offsetEl.textContent = '--';

    const dateEl = document.createElement('span');
    dateEl.className = 'card-date';
    dateEl.textContent = '--';

    clockRow.append(timeEl, offsetEl, dateEl);

    const metaGrid = document.createElement('div');
    metaGrid.className = 'meta-grid';

    const capitalItem = createMetaItem(icons.capital, 'Hauptstadt', country.capital);
    const weatherItem = createMetaItem(icons.thermometer, 'Wetter', 'Lade…');
    weatherItem.valueEl.dataset.weather = '';
    const tzItem = createMetaItem(icons.globe, 'Zeitzone', 'Lade…');
    tzItem.valueEl.dataset.tz = '';
    const currencyItem = createMetaItem(icons.currency, 'Währung', country.currency);
    const languageItem = createMetaItem(icons.language, 'Sprache', country.language);
    const holidayItem = createMetaItem(icons.holiday, 'Nächster Feiertag', 'Lade…');
    holidayItem.valueEl.dataset.holiday = '';

    metaGrid.append(
        capitalItem.item,
        weatherItem.item,
        tzItem.item,
        currencyItem.item,
        languageItem.item,
        holidayItem.item,
    );

    const detailsLink = document.createElement('a');
    detailsLink.className = 'details-link';
    detailsLink.href = `details.html?country=${encodeURIComponent(country.id)}`;
    detailsLink.textContent = 'Mehr Infos (Basisdaten) →';

    article.append(header, clockRow, metaGrid, detailsLink);

    return {
        element: article,
        refs: {
            mode: 'cards',
            country,
            favBtn,
            greetingEl,
            timeEl,
            dateEl,
            offsetEl,
            tzEl: tzItem.valueEl,
            weatherEl: weatherItem.valueEl,
            weatherIconEl: weatherItem.iconWrap,
            holidayEl: holidayItem.valueEl,
            dynamicRequested: false,
        },
    };
}

// --- Clock Updating ---
function updateGridItemClock(ref, now) {
    if (!ref) return;
    const { country } = ref;
    const { hour } = getTimeParts(country.tz, now);

    if (ref.mode === 'compact') {
        setTextIfChanged(ref.timeEl, formatClockTime(country.tz, now, is24Hour, false));
        setTextIfChanged(ref.offsetEl, getOffsetDiffLabel(country.tz, now));

        const phase = getDayPhase(hour);
        if (ref.lastPhase !== phase) {
            ref.lastPhase = phase;
            ref.phaseEl.replaceChildren(cloneSvgNode(getPhaseIcon(phase)));
        }
        return;
    }

    setTextIfChanged(ref.timeEl, formatClockTime(country.tz, now, is24Hour, true));
    setTextIfChanged(ref.dateEl, formatDateLong(country.tz, now));
    setTextIfChanged(ref.greetingEl, getGreeting(hour));
    setTextIfChanged(ref.offsetEl, getOffsetDiffLabel(country.tz, now));
    setTextIfChanged(ref.tzEl, getTimezoneLongName(country.tz, now));
}

function updateModalClock(now) {
    if (!modalCountry || !modalRefs) return;
    const { hour } = getTimeParts(modalCountry.tz, now);

    setTextIfChanged(
        modalRefs.timeEl,
        formatClockTime(modalCountry.tz, now, is24Hour, true),
    );
    setTextIfChanged(modalRefs.dateEl, formatDateLong(modalCountry.tz, now));
    setTextIfChanged(modalRefs.greetingEl, getGreeting(hour));
    setTextIfChanged(modalRefs.offsetEl, getOffsetDiffLabel(modalCountry.tz, now));
    setTextIfChanged(modalRefs.tzEl, getTimezoneLongName(modalCountry.tz, now));
    updateDaybar(modalRefs.daybarRefs, modalCountry, now);
}

function updateDetailClock(now) {
    if (!detailCountry || !detailRefs) return;
    const { hour } = getTimeParts(detailCountry.tz, now);

    setTextIfChanged(
        detailRefs.timeEl,
        formatClockTime(detailCountry.tz, now, is24Hour, true),
    );
    setTextIfChanged(detailRefs.dateEl, formatDateLong(detailCountry.tz, now));
    setTextIfChanged(detailRefs.greetingEl, getGreeting(hour));
    setTextIfChanged(detailRefs.offsetEl, getOffsetDiffLabel(detailCountry.tz, now));
    setTextIfChanged(detailRefs.tzEl, getTimezoneLongName(detailCountry.tz, now));
    updateDaybar(detailRefs.daybarRefs, detailCountry, now);
}

function tickClocks() {
    const now = new Date();

    const localTimeEl = document.getElementById('local-time');
    if (localTimeEl) {
        setTextIfChanged(localTimeEl, formatClockTime(localTz, now, is24Hour, true));
    }

    for (const id of visibleIds) {
        updateGridItemClock(renderedRefsById.get(id), now);
    }

    if (modalCountry) {
        updateModalClock(now);
    }

    if (detailCountry) {
        updateDetailClock(now);
    }
}

function startClockTimer() {
    if (tickIntervalId !== null || document.hidden) return;
    tickIntervalId = setInterval(tickClocks, 1000);
}

function stopClockTimer() {
    if (tickIntervalId !== null) {
        clearInterval(tickIntervalId);
        tickIntervalId = null;
    }
}

// --- Modal Dialog ---
function openModal(countryId) {
    const modal = document.getElementById('country-modal');
    const modalBody = document.getElementById('modal-body');
    const country = countriesById.get(countryId.toUpperCase());
    if (!modal || !modalBody || !country) return;

    modalAbortController?.abort();
    modalAbortController = new AbortController();

    modalCountry = country;
    const idLower = country.id.toLowerCase();
    const isFav = favorites.has(country.id);

    const header = document.createElement('div');
    header.className = 'modal-header';

    const flag = document.createElement('img');
    flag.className = 'modal-flag';
    flag.src = `https://flagcdn.com/w80/${idLower}.png`;
    flag.srcset = `https://flagcdn.com/w80/${idLower}.png 1x, https://flagcdn.com/w160/${idLower}.png 2x`;
    flag.width = 56;
    flag.height = 42;
    flag.alt = '';
    flag.decoding = 'async';

    const headingGroup = document.createElement('div');
    headingGroup.className = 'modal-heading-group';

    const titleEl = document.createElement('h1');
    titleEl.id = 'modal-country-name';
    titleEl.className = 'modal-title';
    titleEl.textContent = country.name;

    const greetingEl = document.createElement('p');
    greetingEl.className = 'modal-greeting';
    greetingEl.textContent = '…';

    headingGroup.append(titleEl, greetingEl);

    const actions = document.createElement('div');
    actions.className = 'modal-actions';

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn';
    favBtn.dataset.action = 'fav';
    favBtn.dataset.id = country.id;
    syncFavButton(favBtn, country, isFav);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'close-btn';
    closeBtn.dataset.action = 'close-modal';
    closeBtn.setAttribute('aria-label', 'Schließen');
    closeBtn.replaceChildren(cloneSvgNode(icons.close));

    actions.append(favBtn, closeBtn);
    header.append(flag, headingGroup, actions);

    const clockBlock = document.createElement('div');
    clockBlock.className = 'modal-clock-block';

    const timeEl = document.createElement('time');
    timeEl.className = 'clock-time modal-clock';
    timeEl.textContent = '--:--:--';

    const offsetEl = document.createElement('span');
    offsetEl.className = 'modal-offset';
    offsetEl.textContent = '--';

    const dateEl = document.createElement('p');
    dateEl.className = 'modal-date';
    dateEl.textContent = '--';

    clockBlock.append(timeEl, offsetEl, dateEl);

    const daybarEl = document.createElement('div');
    const daybarRefs = createDaybarStructure(daybarEl);

    const metaGrid = document.createElement('div');
    metaGrid.className = 'meta-grid';

    const capitalItem = createMetaItem(icons.capital, 'Hauptstadt', country.capital);
    const weatherItem = createMetaItem(icons.thermometer, 'Wetter', 'Lade…');
    const tzItem = createMetaItem(icons.globe, 'Zeitzone', 'Lade…');
    const currencyItem = createMetaItem(icons.currency, 'Währung', country.currency);
    const languageItem = createMetaItem(icons.language, 'Sprache', country.language);
    const holidayItem = createMetaItem(icons.holiday, 'Nächster Feiertag', 'Lade…');

    metaGrid.append(
        capitalItem.item,
        weatherItem.item,
        tzItem.item,
        currencyItem.item,
        languageItem.item,
        holidayItem.item,
    );

    const footer = document.createElement('div');
    footer.className = 'modal-footer';

    const detailsLink = document.createElement('a');
    detailsLink.className = 'details-link primary-action';
    detailsLink.href = `details.html?country=${encodeURIComponent(country.id)}`;
    detailsLink.textContent = 'Alle Basisinformationen ansehen →';

    footer.appendChild(detailsLink);

    modalBody.replaceChildren(header, clockBlock, daybarEl, metaGrid, footer);

    modalRefs = {
        favBtn,
        greetingEl,
        timeEl,
        offsetEl,
        dateEl,
        daybarRefs,
        tzEl: tzItem.valueEl,
        weatherEl: weatherItem.valueEl,
        weatherIconEl: weatherItem.iconWrap,
        holidayEl: holidayItem.valueEl,
    };

    updateModalClock(new Date());
    setTargetTimezone(country.tz);

    if (!modal.open) {
        modal.showModal();
    }

    hydrateDynamicMeta(country, modalRefs, modalAbortController.signal);
}

function initModal() {
    const modal = document.getElementById('country-modal');
    if (!modal) return;

    modal.addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl) return;

        const action = actionEl.dataset.action;
        if (action === 'close-modal') {
            modal.close();
        } else if (action === 'fav') {
            toggleFavorite(actionEl.dataset.id);
        }
    });

    modal.addEventListener('close', () => {
        modalAbortController?.abort();
        modalAbortController = null;
        modalCountry = null;
        modalRefs = null;
        modal.returnValue = '';
        setTargetTimezone(null);
    });

    // Safari fallback for declarative closedby="any"
    if (!('closedBy' in HTMLDialogElement.prototype)) {
        const isOutsideDialog = (e) => {
            const rect = modal.getBoundingClientRect();
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            );
        };

        let pressedOutside = false;
        modal.addEventListener('pointerdown', (e) => {
            pressedOutside = isOutsideDialog(e);
        });
        modal.addEventListener('pointerup', (e) => {
            if (pressedOutside && isOutsideDialog(e)) {
                modal.close();
            }
            pressedOutside = false;
        });
    }
}

// --- Index Page Filtering, Sorting, and Virtualized Observation ---
function getFilteredAndSortedCountries() {
    const query = searchTerm.trim().toLowerCase();

    const filtered = allCountries.filter((country) => {
        if (showFavoritesOnly && !favorites.has(country.id)) return false;
        if (activeRegion !== 'all' && country.region !== activeRegion) return false;
        if (query && !country.searchText.includes(query)) return false;
        return true;
    });

    if (sortBy === 'offset') {
        const now = new Date();
        const offsetCache = new Map();
        for (const c of filtered) {
            offsetCache.set(c.id, getOffsetMinutes(c.tz, now));
        }
        return filtered.toSorted((a, b) => {
            const diff = offsetCache.get(b.id) - offsetCache.get(a.id);
            return diff !== 0 ? diff : a.name.localeCompare(b.name, 'de');
        });
    }

    if (sortBy === 'population') {
        return filtered.toSorted((a, b) => {
            const diff = b.population - a.population;
            return diff !== 0 ? diff : a.name.localeCompare(b.name, 'de');
        });
    }

    return filtered;
}

function updateResultsStatus(filteredCount) {
    const statusEl = document.getElementById('results-status');
    if (!statusEl) return;

    const hasActiveFilter =
        searchTerm.trim().length > 0 || activeRegion !== 'all' || showFavoritesOnly;

    if (!hasActiveFilter) {
        statusEl.textContent = `${allCountries.length} von ${allCountries.length} Ländern`;
    } else {
        statusEl.textContent = `${filteredCount} Treffer`;
    }
}

function renderEmptyState(grid) {
    const box = document.createElement('div');
    box.className = 'empty-state';

    const title = document.createElement('h2');
    const message = document.createElement('p');

    if (showFavoritesOnly && favorites.size === 0 && !searchTerm.trim() && activeRegion === 'all') {
        title.textContent = 'Noch keine Favoriten gespeichert';
        message.textContent =
            'Markiere ein beliebiges Land mit dem Stern-Symbol, um deine wichtigsten Zeitzonen hier zu sammeln.';
    } else {
        title.textContent = 'Keine Länder gefunden';
        message.textContent =
            'Für deine aktuelle Suche oder Filterauswahl gibt es keine passenden Länder.';
    }

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ctrl-btn';
    resetBtn.dataset.action = 'reset-filters';
    resetBtn.textContent = 'Filter zurücksetzen';

    box.append(title, message, resetBtn);
    grid.replaceChildren(box);
}

function resetAllFilters() {
    searchTerm = '';
    activeRegion = 'all';
    showFavoritesOnly = false;

    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    if (searchInput) searchInput.value = '';
    if (searchClear) searchClear.hidden = true;

    for (const pill of document.querySelectorAll('#region-filters .pill-btn[data-region]')) {
        const isAll = pill.dataset.region === 'all';
        pill.classList.toggle('is-active', isAll);
        pill.setAttribute('aria-pressed', String(isAll));
    }

    const favFilterBtn = document.getElementById('toggle-fav-filter');
    if (favFilterBtn) {
        favFilterBtn.classList.remove('is-active');
        favFilterBtn.setAttribute('aria-pressed', 'false');
    }

    applyFiltersAndRender();
}

function createGridObserver() {
    gridObserver?.disconnect();
    gridObserver = null;

    if (typeof IntersectionObserver !== 'function') {
        return null;
    }

    gridObserver = new IntersectionObserver(
        (entries) => {
            const now = new Date();
            for (const entry of entries) {
                const id = entry.target.dataset.id;
                if (!id) continue;
                const ref = renderedRefsById.get(id);
                if (!ref) continue;

                if (entry.isIntersecting) {
                    visibleIds.add(id);
                    updateGridItemClock(ref, now);

                    if (ref.mode === 'cards' && !ref.dynamicRequested) {
                        ref.dynamicRequested = true;
                        hydrateDynamicMeta(ref.country, ref, gridAbortController?.signal);
                    }
                } else {
                    visibleIds.delete(id);
                }
            }
        },
        { rootMargin: '200px 0px', threshold: 0 },
    );

    return gridObserver;
}

function applyFiltersAndRender() {
    const grid = document.getElementById('country-grid');
    if (!grid) return;

    renderGeneration += 1;
    const currentGen = renderGeneration;

    if (cancelPendingChunk) {
        cancelPendingChunk();
        cancelPendingChunk = null;
    }

    gridAbortController?.abort();
    gridAbortController = new AbortController();
    gridObserver?.disconnect();
    visibleIds.clear();
    renderedRefsById.clear();

    grid.dataset.view = viewMode;

    const list = getFilteredAndSortedCountries();
    updateResultsStatus(list.length);

    if (list.length === 0) {
        renderEmptyState(grid);
        return;
    }

    const observer = createGridObserver();
    const isCompact = viewMode === 'compact';
    const initialBatchCount = Math.min(list.length, isCompact ? 24 : 6);
    const chunkSize = isCompact ? 40 : 16;
    const now = new Date();

    const initialFragment = document.createDocumentFragment();
    const initialElements = [];

    for (let i = 0; i < initialBatchCount; i++) {
        const country = list[i];
        const built = isCompact
            ? createCompactTile(country, i)
            : createCountryCard(country, i);

        renderedRefsById.set(country.id, built.refs);
        visibleIds.add(country.id);
        updateGridItemClock(built.refs, now);

        initialFragment.appendChild(built.element);
        initialElements.push(built.element);
    }

    grid.replaceChildren(initialFragment);

    if (observer) {
        for (const el of initialElements) {
            observer.observe(el);
        }
    } else {
        for (let i = 0; i < initialBatchCount; i++) {
            const ref = renderedRefsById.get(list[i].id);
            if (ref?.mode === 'cards' && !ref.dynamicRequested) {
                ref.dynamicRequested = true;
                hydrateDynamicMeta(ref.country, ref, gridAbortController?.signal);
            }
        }
    }

    if (initialBatchCount >= list.length) {
        return;
    }

    let cursor = initialBatchCount;

    const appendNextChunk = () => {
        if (renderGeneration !== currentGen) return;
        cancelPendingChunk = null;

        const end = Math.min(list.length, cursor + chunkSize);
        const chunkFragment = document.createDocumentFragment();
        const chunkElements = [];

        for (; cursor < end; cursor++) {
            const country = list[cursor];
            const built = isCompact
                ? createCompactTile(country, cursor)
                : createCountryCard(country, cursor);

            renderedRefsById.set(country.id, built.refs);
            chunkFragment.appendChild(built.element);
            chunkElements.push(built.element);
        }

        grid.appendChild(chunkFragment);

        if (observer) {
            for (const el of chunkElements) {
                observer.observe(el);
            }
        } else {
            const chunkNow = new Date();
            for (const el of chunkElements) {
                const id = el.dataset.id;
                if (!id) continue;
                visibleIds.add(id);
                const ref = renderedRefsById.get(id);
                updateGridItemClock(ref, chunkNow);
                if (ref?.mode === 'cards' && !ref.dynamicRequested) {
                    ref.dynamicRequested = true;
                    hydrateDynamicMeta(ref.country, ref, gridAbortController?.signal);
                }
            }
        }

        if (cursor < list.length) {
            scheduleNextChunk();
        }
    };

    const scheduleNextChunk = () => {
        if (renderGeneration !== currentGen) return;
        if (!document.hidden && typeof window.requestAnimationFrame === 'function') {
            const rafId = window.requestAnimationFrame(appendNextChunk);
            cancelPendingChunk = () => window.cancelAnimationFrame(rafId);
        } else {
            const timeoutId = setTimeout(appendNextChunk, 0);
            cancelPendingChunk = () => clearTimeout(timeoutId);
        }
    };

    scheduleNextChunk();
}

function initIndexPage() {
    const grid = document.getElementById('country-grid');
    if (!grid) return;

    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    const regionFilters = document.getElementById('region-filters');
    const sortSelect = document.getElementById('sort-select');
    const viewCompactBtn = document.getElementById('view-compact');
    const viewCardsBtn = document.getElementById('view-cards');

    syncFavCountBadge();
    initModal();

    searchInput?.addEventListener('input', () => {
        const value = searchInput.value;
        searchTerm = value;
        if (searchClear) {
            searchClear.hidden = value.length === 0;
        }

        clearTimeout(searchDebounceId);
        searchDebounceId = setTimeout(() => {
            applyFiltersAndRender();
        }, 150);
    });

    searchClear?.addEventListener('click', () => {
        clearTimeout(searchDebounceId);
        searchTerm = '';
        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
        searchClear.hidden = true;
        applyFiltersAndRender();
    });

    regionFilters?.addEventListener('click', (e) => {
        const favBtn = e.target.closest('#toggle-fav-filter');
        if (favBtn) {
            showFavoritesOnly = !showFavoritesOnly;
            favBtn.classList.toggle('is-active', showFavoritesOnly);
            favBtn.setAttribute('aria-pressed', String(showFavoritesOnly));
            applyFiltersAndRender();
            return;
        }

        const regionBtn = e.target.closest('.pill-btn[data-region]');
        if (!regionBtn) return;

        activeRegion = regionBtn.dataset.region || 'all';
        for (const pill of regionFilters.querySelectorAll('.pill-btn[data-region]')) {
            const isSelected = pill === regionBtn;
            pill.classList.toggle('is-active', isSelected);
            pill.setAttribute('aria-pressed', String(isSelected));
        }
        applyFiltersAndRender();
    });

    sortSelect?.addEventListener('change', () => {
        sortBy = sortSelect.value || 'name';
        applyFiltersAndRender();
    });

    const setViewMode = (mode) => {
        if (viewMode === mode) return;
        viewMode = mode;
        viewCompactBtn?.classList.toggle('is-active', mode === 'compact');
        viewCompactBtn?.setAttribute('aria-pressed', String(mode === 'compact'));
        viewCardsBtn?.classList.toggle('is-active', mode === 'cards');
        viewCardsBtn?.setAttribute('aria-pressed', String(mode === 'cards'));
        applyFiltersAndRender();
    };

    viewCompactBtn?.addEventListener('click', () => setViewMode('compact'));
    viewCardsBtn?.addEventListener('click', () => setViewMode('cards'));

    grid.addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl) return;

        const action = actionEl.dataset.action;
        if (action === 'open') {
            openModal(actionEl.dataset.id);
        } else if (action === 'fav') {
            toggleFavorite(actionEl.dataset.id);
        } else if (action === 'reset-filters') {
            resetAllFilters();
        }
    });

    applyFiltersAndRender();
}

// --- Details Page ---
function formatCoords(lat, lng) {
    const latHem = lat >= 0 ? 'N' : 'S';
    const lngHem = lng >= 0 ? 'O' : 'W';
    return `${coordFmt.format(Math.abs(lat))}° ${latHem}, ${coordFmt.format(Math.abs(lng))}° ${lngHem}`;
}

function hydrateDetailIcons() {
    const iconEls = document.querySelectorAll('#detail-card .meta-icon[data-icon]');
    for (const el of iconEls) {
        const key = el.dataset.icon;
        if (key && icons[key]) {
            el.replaceChildren(cloneSvgNode(icons[key]));
        }
    }
}

function renderUpcomingHolidays(holidays) {
    const moreEl = document.getElementById('detail-holidays-more');
    const listEl = document.getElementById('detail-holidays-list');
    if (!moreEl || !listEl) return;

    const upcoming = holidays?.upcoming || [];
    if (upcoming.length <= 1) {
        moreEl.hidden = true;
        listEl.replaceChildren();
        return;
    }

    const items = upcoming.slice(1).map((entry) => {
        const li = document.createElement('li');
        li.textContent = entry.formattedDate
            ? `${entry.formattedDate} – ${entry.localName}`
            : entry.localName;
        return li;
    });

    listEl.replaceChildren(...items);
    moreEl.hidden = false;
}

function showDetailError() {
    const card = document.getElementById('detail-card');
    const errorBox = document.getElementById('detail-error');
    if (card) card.hidden = true;
    if (errorBox) errorBox.hidden = false;
}

function initDetailsPage() {
    const detailCard = document.getElementById('detail-card');
    if (!detailCard) return;

    const params = new URLSearchParams(window.location.search);
    const rawParam = params.get('country')?.trim();
    const country = rawParam
        ? countriesById.get(rawParam.toUpperCase())
        : null;

    if (!country) {
        showDetailError();
        return;
    }

    detailCountry = country;
    document.title = `${country.name} – Weltzeituhr`;

    hydrateDetailIcons();
    setTargetTimezone(country.tz);

    const idLower = country.id.toLowerCase();
    const flagEl = document.getElementById('detail-flag');
    if (flagEl) {
        flagEl.src = `https://flagcdn.com/w80/${idLower}.png`;
        flagEl.srcset = `https://flagcdn.com/w80/${idLower}.png 1x, https://flagcdn.com/w160/${idLower}.png 2x`;
        flagEl.alt = `Flagge von ${country.name}`;
    }

    setTextIfChanged(
        document.getElementById('detail-region-crumb'),
        country.subregion ? `${country.region} · ${country.subregion}` : country.region,
    );
    setTextIfChanged(document.getElementById('detail-name'), country.name);
    setTextIfChanged(document.getElementById('detail-capital'), country.capital);
    setTextIfChanged(document.getElementById('detail-currency'), country.currency);
    setTextIfChanged(document.getElementById('detail-language'), country.language);

    setTextIfChanged(
        document.getElementById('detail-population'),
        intFmt.format(country.population),
    );
    setTextIfChanged(
        document.getElementById('detail-region'),
        country.subregion ? `${country.region} (${country.subregion})` : country.region,
    );
    setTextIfChanged(
        document.getElementById('detail-area'),
        country.area < 0 ? 'Unbekannt' : `${intFmt.format(country.area)} km²`,
    );
    setTextIfChanged(document.getElementById('detail-tld'), country.tld);
    setTextIfChanged(document.getElementById('detail-idd'), country.idd);
    setTextIfChanged(document.getElementById('detail-driving'), country.car);
    setTextIfChanged(
        document.getElementById('detail-coords'),
        formatCoords(country.lat, country.lng),
    );

    const favBtn = document.getElementById('detail-fav');
    if (favBtn) {
        favBtn.dataset.id = country.id;
        syncFavButton(favBtn, country, favorites.has(country.id));
        favBtn.addEventListener('click', () => toggleFavorite(country.id));
    }

    const daybarContainer = document.getElementById('detail-daybar');
    const daybarRefs = daybarContainer ? createDaybarStructure(daybarContainer) : null;

    detailRefs = {
        favBtn,
        timeEl: document.getElementById('detail-time'),
        dateEl: document.getElementById('detail-date'),
        greetingEl: document.getElementById('detail-greeting'),
        offsetEl: document.getElementById('detail-offset'),
        tzEl: document.getElementById('detail-tz'),
        weatherEl: document.getElementById('detail-weather'),
        weatherIconEl: document.getElementById('detail-weather-icon'),
        holidayEl: document.getElementById('detail-holiday'),
        daybarRefs,
    };

    updateDetailClock(new Date());

    detailAbortController?.abort();
    detailAbortController = new AbortController();
    hydrateDynamicMeta(country, detailRefs, detailAbortController.signal, renderUpcomingHolidays);
}

// --- App Boot ---
async function boot() {
    initThemeToggle();
    initFormatToggle();
    initConsent();
    initTimelapse();

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stopClockTimer();
        } else {
            tickClocks();
            startClockTimer();
        }
    });

    tickClocks();
    startClockTimer();

    const loadingEl = document.getElementById('loading');
    const isDetailsPage =
        Boolean(document.getElementById('detail-card')) ||
        window.location.pathname.includes('details.html');

    try {
        allCountries = await fetchCountries();
        countriesById.clear();
        for (const country of allCountries) {
            countriesById.set(country.id, country);
        }

        if (loadingEl) {
            loadingEl.hidden = true;
        }

        if (isDetailsPage) {
            initDetailsPage();
        } else {
            initIndexPage();
        }
    } catch (err) {
        console.error('Fehler beim Laden der Länder:', err);
        if (loadingEl) {
            loadingEl.hidden = false;
            loadingEl.textContent = `Fehler beim Laden der Länderdaten: ${err.message}`;
        }
        if (isDetailsPage) {
            showDetailError();
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
    boot();
}
