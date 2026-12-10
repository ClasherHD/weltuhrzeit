import {
    getDayPhase,
    getLocalTimeZone,
    getTimeParts,
    getTimelapseFraction,
} from './time.js';

const STORAGE_KEY = 'timelapseEnabled';
const UPDATE_INTERVAL_MS = 10_000;

let enabled = true;
let activeTz = null;
let lastTargetTime = -1;
let videoLoaded = false;
let videoLoadScheduled = false;
let timerId = null;
let initialized = false;

function getEffectiveTimezone() {
    return activeTz || getLocalTimeZone();
}

function getInitialEnabledState() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === 'true') return true;
        if (stored === 'false') return false;
    } catch {
        // Ignore storage errors
    }

    const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = Boolean(navigator.connection?.saveData);

    return !(prefersReducedMotion || saveData);
}

function updateToggleButton() {
    const btn = document.getElementById('toggle-timelapse');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(enabled));
    btn.classList.toggle('is-active', enabled);
}

function updateSkyBackdrop(now = new Date()) {
    const backdrop = document.getElementById('sky-backdrop');
    if (!backdrop) return;
    const { hour } = getTimeParts(getEffectiveTimezone(), now);
    const phase = getDayPhase(hour);
    if (backdrop.dataset.phase !== phase) {
        backdrop.dataset.phase = phase;
    }
}

function syncVideoFrame(force = false, now = new Date()) {
    if (!enabled) return;
    const video = document.getElementById('timelapse-video');
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;

    if (!video.paused) {
        video.pause();
    }

    const fraction = getTimelapseFraction(getEffectiveTimezone(), now);
    const maxSeek = Math.max(0, video.duration - 0.05);
    const targetTime = Math.min(maxSeek, Math.max(0, fraction * video.duration));

    if (force || lastTargetTime < 0 || Math.abs(targetTime - lastTargetTime) >= 0.25) {
        lastTargetTime = targetTime;
        video.currentTime = targetTime;
    }
}

function loadVideoSources() {
    if (videoLoaded) return;
    const video = document.getElementById('timelapse-video');
    if (!video) return;

    videoLoaded = true;

    const webmSrc = video.dataset.srcWebm;
    const mp4Src = video.dataset.srcMp4;

    if (video.children.length === 0) {
        if (webmSrc) {
            const webmSource = document.createElement('source');
            webmSource.src = webmSrc;
            webmSource.type = 'video/webm';
            video.appendChild(webmSource);
        }
        if (mp4Src) {
            const mp4Source = document.createElement('source');
            mp4Source.src = mp4Src;
            mp4Source.type = 'video/mp4';
            video.appendChild(mp4Source);
        }
    }

    const markReady = () => {
        document.body.classList.add('timelapse-ready');
    };

    video.addEventListener(
        'loadedmetadata',
        () => {
            syncVideoFrame(true);
        },
        { once: true },
    );

    video.addEventListener('loadeddata', markReady, { once: true });

    video.addEventListener('seeked', () => {
        markReady();
        syncVideoFrame(false);
    });

    video.preload = 'metadata';
    video.load();
}

function scheduleVideoLoad() {
    if (!enabled || videoLoaded || videoLoadScheduled) return;
    videoLoadScheduled = true;

    const start = () => {
        videoLoadScheduled = false;
        if (enabled && !videoLoaded) {
            loadVideoSources();
        }
    };

    if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(start, { timeout: 1000 });
    } else {
        setTimeout(start, 150);
    }
}

function tickTimelapse(forceVideo = false) {
    const now = new Date();
    updateSkyBackdrop(now);
    if (enabled) {
        syncVideoFrame(forceVideo, now);
    }
}

function startTimer() {
    if (timerId !== null || document.hidden) return;
    timerId = setInterval(() => {
        tickTimelapse(false);
    }, UPDATE_INTERVAL_MS);
}

function stopTimer() {
    if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
    }
}

export function setTargetTimezone(tz) {
    activeTz = tz || null;
    tickTimelapse(true);
}

export function initTimelapse() {
    if (initialized) return;
    initialized = true;

    enabled = getInitialEnabledState();
    document.body.classList.toggle('timelapse-active', enabled);
    updateToggleButton();
    updateSkyBackdrop();

    if (enabled) {
        scheduleVideoLoad();
    }

    const btn = document.getElementById('toggle-timelapse');
    if (btn) {
        btn.addEventListener('click', () => {
            enabled = !enabled;
            try {
                localStorage.setItem(STORAGE_KEY, String(enabled));
            } catch {
                // Ignore storage errors
            }
            document.body.classList.toggle('timelapse-active', enabled);
            updateToggleButton();

            if (enabled) {
                if (!videoLoaded) {
                    loadVideoSources();
                } else {
                    syncVideoFrame(true);
                }
            }
        });
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stopTimer();
        } else {
            tickTimelapse(false);
            startTimer();
        }
    });

    startTimer();
}
