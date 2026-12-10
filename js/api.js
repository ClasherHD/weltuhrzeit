const WEATHER_TTL_MS = 10 * 60 * 1000;
const HOLIDAYS_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

const weatherMemCache = new Map();
const holidaysMemCache = new Map();
const weatherInFlight = new Map();
const holidaysInFlight = new Map();

let countriesCache = null;
let countriesPromise = null;

function isAbortError(err) {
    return err instanceof DOMException && err.name === 'AbortError';
}

function readSessionCache(storageKey, ttlMs) {
    try {
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.timestamp !== 'number') {
            sessionStorage.removeItem(storageKey);
            return null;
        }
        if (Date.now() - parsed.timestamp >= ttlMs) {
            sessionStorage.removeItem(storageKey);
            return null;
        }
        return parsed.data;
    } catch {
        return null;
    }
}

function writeSessionCache(storageKey, data) {
    try {
        sessionStorage.setItem(
            storageKey,
            JSON.stringify({ timestamp: Date.now(), data }),
        );
    } catch {
        // Ignore storage quota or restricted-mode errors
    }
}

function readMemCache(memCache, key, ttlMs) {
    const entry = memCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= ttlMs) {
        memCache.delete(key);
        return null;
    }
    return entry.data;
}

function writeMemCache(memCache, key, data) {
    memCache.set(key, { timestamp: Date.now(), data });
}

function runDeduplicated(inFlightMap, key, signal, task) {
    if (signal?.aborted) {
        return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    }

    let entry = inFlightMap.get(key);
    if (!entry) {
        const controller = new AbortController();
        let fallbackTimerId = null;
        let fetchSignal = controller.signal;

        if (typeof AbortSignal.timeout === 'function' && typeof AbortSignal.any === 'function') {
            fetchSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
        } else {
            fallbackTimerId = setTimeout(() => {
                controller.abort(new DOMException('Request timed out', 'TimeoutError'));
            }, REQUEST_TIMEOUT_MS);
        }

        const promise = Promise.resolve()
            .then(() => task(fetchSignal))
            .finally(() => {
                if (fallbackTimerId !== null) clearTimeout(fallbackTimerId);
                inFlightMap.delete(key);
            });

        entry = { controller, waiters: 0, promise };
        inFlightMap.set(key, entry);
    }

    entry.waiters += 1;

    return new Promise((resolve, reject) => {
        let settled = false;

        const finishWaiter = () => {
            if (settled) return false;
            settled = true;
            if (signal) signal.removeEventListener('abort', onAbort);
            entry.waiters -= 1;
            return true;
        };

        const onAbort = () => {
            if (!finishWaiter()) return;
            if (entry.waiters <= 0) {
                entry.controller.abort(signal.reason);
            }
            reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        };

        if (signal) {
            signal.addEventListener('abort', onAbort, { once: true });
        }

        entry.promise.then(
            (result) => {
                if (finishWaiter()) resolve(result);
            },
            (err) => {
                if (finishWaiter()) reject(err);
            },
        );
    });
}

function normalizeCountry(raw) {
    const id = String(raw.id || '').toUpperCase();
    const name = raw.name || raw.englishName || id;
    const englishName = raw.englishName || raw.name || id;
    const tz = raw.tz || 'UTC';
    const flag = raw.flag || `https://flagcdn.com/w40/${id.toLowerCase()}.png`;
    const capital = raw.capital || 'Unbekannt';
    const language = raw.language || 'Unbekannt';
    const currency = raw.currency || 'Unbekannt';
    const lat = Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : 0;
    const lng = Number.isFinite(Number(raw.lng)) ? Number(raw.lng) : 0;
    const population = Number.isFinite(Number(raw.population)) ? Number(raw.population) : 0;
    const region = raw.region || 'Unbekannt';
    const subregion = raw.subregion || '';
    const area = Number.isFinite(Number(raw.area)) ? Number(raw.area) : 0;
    const tld = raw.tld || 'Unbekannt';
    const idd = raw.idd || 'Unbekannt';
    const car = raw.car || 'Rechtsverkehr';

    const searchText = [name, englishName, capital, id, region, subregion, tz]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    return {
        id,
        name,
        englishName,
        tz,
        flag,
        capital,
        language,
        currency,
        lat,
        lng,
        population,
        region,
        subregion,
        area,
        tld,
        idd,
        car,
        searchText,
    };
}

export async function fetchCountries() {
    if (countriesCache) return countriesCache;
    if (countriesPromise) return countriesPromise;

    countriesPromise = (async () => {
        const response = await fetch('./countries.json');
        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }
        const data = await response.json();
        if (!Array.isArray(data)) {
            throw new Error('Ungültiges Datenformat für Länderdaten.');
        }

        countriesCache = data
            .map(normalizeCountry)
            .sort((a, b) => a.name.localeCompare(b.name, 'de'));
        return countriesCache;
    })();

    try {
        return await countriesPromise;
    } catch (err) {
        countriesPromise = null;
        throw err;
    }
}

export async function fetchWeather(country, signal) {
    const key = country.id;
    const storageKey = `wu:weather:${key}`;

    const memHit = readMemCache(weatherMemCache, key, WEATHER_TTL_MS);
    if (memHit) return memHit;

    const sessionHit = readSessionCache(storageKey, WEATHER_TTL_MS);
    if (sessionHit) {
        writeMemCache(weatherMemCache, key, sessionHit);
        return sessionHit;
    }

    return runDeduplicated(weatherInFlight, key, signal, async (fetchSignal) => {
        try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(country.lat)}&longitude=${encodeURIComponent(country.lng)}&current_weather=true`;
            const response = await fetch(url, { signal: fetchSignal });
            if (!response.ok) return null;

            const payload = await response.json();
            const current = payload?.current_weather;
            if (!current || typeof current.temperature !== 'number') {
                return null;
            }

            const result = {
                temperature: current.temperature,
                weathercode: typeof current.weathercode === 'number' ? current.weathercode : null,
            };

            writeMemCache(weatherMemCache, key, result);
            writeSessionCache(storageKey, result);
            return result;
        } catch (err) {
            if (isAbortError(err)) throw err;
            return null;
        }
    });
}

function formatHolidayDate(isoDate) {
    if (typeof isoDate !== 'string') return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export async function fetchHolidays(country, signal) {
    const key = country.id;
    const storageKey = `wu:holidays:${key}`;

    const memHit = readMemCache(holidaysMemCache, key, HOLIDAYS_TTL_MS);
    if (memHit) return memHit;

    const sessionHit = readSessionCache(storageKey, HOLIDAYS_TTL_MS);
    if (sessionHit) {
        writeMemCache(holidaysMemCache, key, sessionHit);
        return sessionHit;
    }

    return runDeduplicated(holidaysInFlight, key, signal, async (fetchSignal) => {
        try {
            const url = `https://date.nager.at/api/v3/NextPublicHolidays/${encodeURIComponent(country.id)}`;
            const response = await fetch(url, { signal: fetchSignal });

            if (response.status === 204 || response.status === 404) {
                const emptyData = { nextText: 'Keine Daten', upcoming: [] };
                writeMemCache(holidaysMemCache, key, emptyData);
                writeSessionCache(storageKey, emptyData);
                return emptyData;
            }

            if (!response.ok) {
                return { nextText: 'Keine Daten', upcoming: [] };
            }

            const list = await response.json();
            if (!Array.isArray(list)) {
                return { nextText: 'Keine Daten', upcoming: [] };
            }

            if (list.length === 0) {
                const noneSoon = { nextText: 'Keine in Kürze', upcoming: [] };
                writeMemCache(holidaysMemCache, key, noneSoon);
                writeSessionCache(storageKey, noneSoon);
                return noneSoon;
            }

            const upcoming = list.map((item) => ({
                localName: String(item.localName || item.name || ''),
                formattedDate: formatHolidayDate(item.date),
            }));

            const first = upcoming[0];
            const result = {
                nextText: first.formattedDate
                    ? `${first.localName} (${first.formattedDate})`
                    : first.localName,
                upcoming,
            };

            writeMemCache(holidaysMemCache, key, result);
            writeSessionCache(storageKey, result);
            return result;
        } catch (err) {
            if (isAbortError(err)) throw err;
            return { nextText: 'Keine Daten', upcoming: [] };
        }
    });
}
