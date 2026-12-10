const formatterCache = new Map();
const tzNameCache = new Map();
const hoursNumberFormatter = new Intl.NumberFormat('de-DE', {
    maximumFractionDigits: 2,
});

function getCachedFormatter(tz, style, locale, options) {
    const safeInputTz = tz || getLocalTimeZone();
    const key = `${safeInputTz}|${style}`;
    let cached = formatterCache.get(key);
    if (cached) return cached;

    try {
        cached = new Intl.DateTimeFormat(locale, { ...options, timeZone: safeInputTz });
    } catch {
        cached = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    }
    formatterCache.set(key, cached);
    return cached;
}

function getDateTimeParts(tz, now = new Date()) {
    const fmt = getCachedFormatter(tz, 'parts', 'en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    });

    const parts = fmt.formatToParts(now);
    const values = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = Number(part.value);
        }
    }

    return {
        year: values.year,
        month: values.month,
        day: values.day,
        hour: (values.hour || 0) % 24,
        minute: values.minute || 0,
        second: values.second || 0,
    };
}

export function getLocalTimeZone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

export function getTimeParts(tz, now = new Date()) {
    const { hour, minute, second } = getDateTimeParts(tz, now);
    return { hour, minute, second };
}

export function formatClockTime(tz, now = new Date(), is24Hour = true, withSeconds = true) {
    if (is24Hour) {
        const style = withSeconds ? 'clock-24-sec' : 'clock-24-min';
        const options = withSeconds
            ? { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }
            : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
        return getCachedFormatter(tz, style, 'de-DE', options).format(now);
    }

    const style = withSeconds ? 'clock-12-sec' : 'clock-12-min';
    const options = withSeconds
        ? { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }
        : { hour: 'numeric', minute: '2-digit', hour12: true };
    return getCachedFormatter(tz, style, 'en-US', options).format(now);
}

export function formatDateLong(tz, now = new Date()) {
    return getCachedFormatter(tz, 'date-long', 'de-DE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(now);
}

export function getTimezoneLongName(tz, now = new Date()) {
    const safeTz = tz || getLocalTimeZone();
    const bucket = Math.floor(now.getTime() / 900_000);
    const cacheKey = `${safeTz}|${bucket}`;
    const cached = tzNameCache.get(cacheKey);
    if (cached) return cached;

    const fmt = getCachedFormatter(safeTz, 'tz-long', 'de-DE', {
        timeZoneName: 'long',
    });

    let label = safeTz;
    try {
        const part = fmt.formatToParts(now).find((p) => p.type === 'timeZoneName')?.value;
        if (part) label = part;
    } catch {
        label = safeTz;
    }

    if (tzNameCache.size > 600) {
        tzNameCache.clear();
    }
    tzNameCache.set(cacheKey, label);
    return label;
}

export function getGreeting(hour) {
    if (hour >= 5 && hour < 12) return 'Guten Morgen';
    if (hour >= 12 && hour < 18) return 'Guten Tag';
    if (hour >= 18 && hour < 22) return 'Guten Abend';
    return 'Gute Nacht';
}

export function getDayPhase(hour) {
    if (hour >= 5 && hour <= 7) return 'dawn';
    if (hour >= 8 && hour <= 17) return 'day';
    if (hour >= 18 && hour <= 20) return 'dusk';
    return 'night';
}

export function getOffsetMinutes(tz, now = new Date()) {
    const { year, month, day, hour, minute, second } = getDateTimeParts(tz, now);
    const tzUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
    const utcMs = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        now.getUTCHours(),
        now.getUTCMinutes(),
        now.getUTCSeconds(),
    );
    return Math.round((tzUtcMs - utcMs) / 60_000);
}

export function getOffsetDiffLabel(tz, now = new Date()) {
    const localOffsetMinutes = -now.getTimezoneOffset();
    const targetOffsetMinutes = getOffsetMinutes(tz, now);
    const diffMinutes = targetOffsetMinutes - localOffsetMinutes;

    if (diffMinutes === 0) return 'Gleiche Zeit';

    const sign = diffMinutes > 0 ? '+' : '−';
    const diffHours = Math.abs(diffMinutes) / 60;
    return `${sign}${hoursNumberFormatter.format(diffHours)} Std.`;
}

export function getDayFraction(tz, now = new Date()) {
    const { hour, minute, second } = getTimeParts(tz, now);
    return (hour + minute / 60 + second / 3600) / 24;
}

export function getTimelapseFraction(tz, now = new Date()) {
    const { hour, minute, second } = getTimeParts(tz, now);
    const hours = hour + minute / 60 + second / 3600;
    return hours >= 6 ? (hours - 6) / 24 : (hours + 18) / 24;
}
