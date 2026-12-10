function svg(body, { size = 18, fill = 'none' } = {}) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const starFilled = svg(
    '<polygon points="12 2.5 14.94 8.46 21.5 9.42 16.75 14.05 17.87 20.58 12 17.5 6.13 20.58 7.25 14.05 2.5 9.42 9.06 8.46 12 2.5" />',
    { size: 18, fill: 'currentColor' },
);

export const starOutline = svg(
    '<polygon points="12 2.5 14.94 8.46 21.5 9.42 16.75 14.05 17.87 20.58 12 17.5 6.13 20.58 7.25 14.05 2.5 9.42 9.06 8.46 12 2.5" />',
    { size: 18 },
);

export const close = svg('<path d="M18 6L6 18M6 6l12 12" />', { size: 18 });

export const sun = svg(
    '<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />',
    { size: 16 },
);

export const sunrise = svg(
    '<path d="M12 2v6M8.5 5.5L12 2l3.5 3.5" /><path d="M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 18a4 4 0 0 1 8 0" />',
    { size: 16 },
);

export const sunset = svg(
    '<path d="M12 8V2M8.5 4.5L12 8l3.5-3.5" /><path d="M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 18a4 4 0 0 1 8 0" />',
    { size: 16 },
);

export const moon = svg('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />', { size: 16 });

export const capital = svg(
    '<path d="M3 21h18M5 21V11M9 21V11M15 21V11M19 21V11M2 11h20L12 4 2 11z" />',
    { size: 18 },
);

export const globe = svg(
    '<circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5a14.5 14.5 0 0 1 0 19M12 2.5a14.5 14.5 0 0 0 0 19" />',
    { size: 18 },
);

export const currency = svg(
    '<circle cx="12" cy="12" r="9.5" /><path d="M15.2 8.8a4.2 4.2 0 0 0-6.4 3.2 4.2 4.2 0 0 0 6.4 3.2M7.5 10.5h5M7.5 13.5h5" />',
    { size: 18 },
);

export const language = svg(
    '<path d="M21 12a8 8 0 0 1-8 8c-1.4 0-2.7-.35-3.85-.97L4 20.5l1.47-4.35A8 8 0 1 1 21 12z" /><path d="M8.5 11.5h7M8.5 14.5h4.5" />',
    { size: 18 },
);

export const holiday = svg(
    '<rect x="3" y="4.5" width="18" height="16.5" rx="2" /><path d="M16 2.5v4M8 2.5v4M3 9.5h18M9.5 14.5l1.7 1.7 3.3-3.4" />',
    { size: 18 },
);

export const population = svg(
    '<path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="3.5" /><path d="M22 20v-2a4 4 0 0 0-3-3.87M16 3.5a3.5 3.5 0 0 1 0 6.8" />',
    { size: 18 },
);

export const region = svg(
    '<path d="M3 6l6-2.5L15 6l6-2.5v14.5L15 20.5 9 18l-6 2.5V6zM9 3.5V18M15 6v14.5" />',
    { size: 18 },
);

export const area = svg(
    '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />',
    { size: 18 },
);

export const tld = svg(
    '<circle cx="12" cy="12" r="4" /><path d="M16 8v5a2.5 2.5 0 0 0 5 0v-1a9 9 0 1 0-3.5 7.1" />',
    { size: 18 },
);

export const phone = svg(
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />',
    { size: 18 },
);

export const car = svg(
    '<path d="M5 17H3v-5l2-5h14l2 5v5h-2M5 17a2 2 0 1 0 4 0m6 0a2 2 0 1 0 4 0M9 17h6M3.5 12h17" />',
    { size: 18 },
);

export const coords = svg(
    '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.2" />',
    { size: 18 },
);

export const video = svg(
    '<rect x="2" y="6" width="14" height="12" rx="2" /><path d="M16 10l6-3.5v11L16 14" />',
    { size: 18 },
);

export const clear = svg(
    '<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />',
    { size: 18 },
);

export const partlyCloudy = svg(
    '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M17.66 6.34l1.41-1.41M15.95 10A4 4 0 0 0 8.5 8.5" /><path d="M17.5 19H7a4.5 4.5 0 0 1-.43-8.98 5.5 5.5 0 0 1 10.67-1.2A4 4 0 0 1 17.5 19z" />',
    { size: 18 },
);

export const fog = svg('<path d="M4 10h16M3 14h18M5 18h14M7 6h10" />', { size: 18 });

export const rain = svg(
    '<path d="M17.5 15H7a4.5 4.5 0 0 1-.43-8.98 5.5 5.5 0 0 1 10.67-1.2A4 4 0 0 1 17.5 15zM8 18.5l-1 3M12 18.5l-1 3M16 18.5l-1 3" />',
    { size: 18 },
);

export const snow = svg(
    '<path d="M17.5 14.5H7a4.5 4.5 0 0 1-.43-8.98 5.5 5.5 0 0 1 10.67-1.2A4 4 0 0 1 17.5 14.5zM8 18h.01M12 18h.01M16 18h.01M10 21h.01M14 21h.01" />',
    { size: 18 },
);

export const showers = svg(
    '<path d="M17.5 14.5H7a4.5 4.5 0 0 1-.43-8.98 5.5 5.5 0 0 1 10.67-1.2A4 4 0 0 1 17.5 14.5zM9 17.5l-1 2.5M14 17.5l-1 2.5" />',
    { size: 18 },
);

export const storm = svg(
    '<path d="M17.5 14.5H7a4.5 4.5 0 0 1-.43-8.98 5.5 5.5 0 0 1 10.67-1.2A4 4 0 0 1 17.5 14.5zM13 14.5l-2.5 4h3l-2 4" />',
    { size: 18 },
);

export const thermometer = svg(
    '<path d="M14 14.76V4.5a2 2 0 0 0-4 0v10.26a4 4 0 1 0 4 0z" /><circle cx="12" cy="17.5" r="1" fill="currentColor" />',
    { size: 18 },
);

export const icons = {
    starFilled,
    starOutline,
    close,
    sun,
    sunrise,
    sunset,
    moon,
    capital,
    globe,
    currency,
    language,
    holiday,
    population,
    region,
    area,
    tld,
    phone,
    car,
    coords,
    video,
    clear,
    partlyCloudy,
    fog,
    rain,
    snow,
    showers,
    storm,
    thermometer,
};

export function getPhaseIcon(phase) {
    if (phase === 'dawn') return sunrise;
    if (phase === 'day') return sun;
    if (phase === 'dusk') return sunset;
    return moon;
}

export function getWeatherInfo(wmoCode) {
    if (typeof wmoCode !== 'number' || !Number.isFinite(wmoCode)) {
        return { iconSvg: thermometer, label: 'Wetter' };
    }
    if (wmoCode === 0) {
        return { iconSvg: clear, label: 'Klar' };
    }
    if (wmoCode >= 1 && wmoCode <= 3) {
        return { iconSvg: partlyCloudy, label: 'Leicht bewölkt' };
    }
    if (wmoCode >= 45 && wmoCode <= 48) {
        return { iconSvg: fog, label: 'Nebel' };
    }
    if (wmoCode >= 51 && wmoCode <= 67) {
        return { iconSvg: rain, label: 'Regen' };
    }
    if ((wmoCode >= 71 && wmoCode <= 77) || (wmoCode >= 85 && wmoCode <= 86)) {
        return { iconSvg: snow, label: 'Schnee' };
    }
    if (wmoCode >= 80 && wmoCode <= 82) {
        return { iconSvg: showers, label: 'Schauer' };
    }
    if (wmoCode >= 95) {
        return { iconSvg: storm, label: 'Gewitter' };
    }
    return { iconSvg: thermometer, label: 'Wetter' };
}
