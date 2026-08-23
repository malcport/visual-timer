/* Visual Timer — clock, countdown and count-up on a ring of 60 dots. */

(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DOTS = 60;
  const CX = 200, CY = 200, RADIUS = 168, DOT_R = 10;
  const STORE_KEY = 'visual-timer/v1';

  const $ = id => document.getElementById(id);
  const app = $('app');
  const dotsGroup = $('dots');
  const timeEl = $('time');
  const subEl = $('sub');
  const liveEl = $('live');

  /* ---------- state ---------- */

  const state = {
    mode: 'clock',
    theme: 'night',
    sound: true,
    hour12: true,
    fullRing: true,        // true: 60 dots = whole countdown. false: 60 dots = 60 minutes.
    durationMs: 5 * 60000,
    remainingMs: 5 * 60000,
    endAt: 0,
    cdRunning: false,
    swElapsedMs: 0,
    swStartAt: 0,
    swRunning: false,
    done: false
  };

  function save() {
    const { mode, theme, sound, hour12, fullRing, durationMs, remainingMs,
            endAt, cdRunning, swElapsedMs, swStartAt, swRunning } = state;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        mode, theme, sound, hour12, fullRing, durationMs, remainingMs,
        endAt, cdRunning, swElapsedMs, swStartAt, swRunning
      }));
    } catch { /* private mode: run without persistence */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch { /* ignore corrupt state */ }
    state.done = false;
    if (state.cdRunning) {
      state.remainingMs = Math.max(0, state.endAt - Date.now());
      if (state.remainingMs === 0) state.cdRunning = false;
    }
    if (state.swRunning) state.swElapsedMs = Date.now() - state.swStartAt;
  }

  /* ---------- the ring ---------- */

  const dots = [];
  const OFF_R = DOT_R * 0.42;
  const OFF_FILL = 'var(--dot-off)';

  function buildRing() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < DOTS; i++) {
      const angle = (i / DOTS) * Math.PI * 2 - Math.PI / 2;
      const el = document.createElementNS(SVG_NS, 'circle');
      el.setAttribute('cx', (CX + Math.cos(angle) * RADIUS).toFixed(2));
      el.setAttribute('cy', (CY + Math.sin(angle) * RADIUS).toFixed(2));
      el.setAttribute('r', OFF_R);
      el.setAttribute('fill', OFF_FILL);
      el.setAttribute('class', 'dot');
      frag.appendChild(el);
      dots.push({ el, r: OFF_R, fill: OFF_FILL });
    }
    dotsGroup.appendChild(frag);
  }

  function paintDot(i, radius, fill) {
    const dot = dots[i];
    if (Math.abs(dot.r - radius) > 0.05) { dot.r = radius; dot.el.setAttribute('r', radius.toFixed(2)); }
    if (dot.fill !== fill) { dot.fill = fill; dot.el.setAttribute('fill', fill); }
  }

  /**
   * Light `lit` dots clockwise from 12 o'clock. A fractional value grows or
   * shrinks the leading dot, so the ring glides instead of stepping.
   */
  function paintRing(lit, colorAt) {
    const full = Math.floor(lit + 1e-9);
    const frac = lit - full;
    for (let i = 0; i < DOTS; i++) {
      if (i < full) {
        paintDot(i, DOT_R, colorAt(i));
      } else if (i === full && frac > 0.02) {
        paintDot(i, OFF_R + (DOT_R - OFF_R) * frac, colorAt(i));
      } else {
        paintDot(i, OFF_R, OFF_FILL);
      }
    }
  }

  const rainbowAt = i => `hsl(${Math.round((i / DOTS) * 360)} 88% 62%)`;

  function countdownColor(fraction) {
    const hue = Math.max(0, Math.min(145, 145 * fraction * 1.6));
    const color = `hsl(${Math.round(hue)} 82% 58%)`;
    return () => color;
  }

  /* ---------- formatting ---------- */

  const pad = n => String(n).padStart(2, '0');

  function clockTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  /* ---------- renderers ---------- */

  function renderClock() {
    const now = new Date();
    paintRing(now.getSeconds() + now.getMilliseconds() / 1000, rainbowAt);

    let hours = now.getHours();
    let suffix = '';
    if (state.hour12) {
      suffix = hours < 12 ? ' · AM' : ' · PM';
      hours = hours % 12 || 12;
    }
    setText(timeEl, `${state.hour12 ? hours : pad(hours)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
    setText(subEl, now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) + suffix);
  }

  function renderCountdown() {
    const remaining = state.cdRunning
      ? Math.max(0, state.endAt - Date.now())
      : state.remainingMs;

    if (state.cdRunning) {
      state.remainingMs = remaining;
      if (remaining === 0) finishCountdown();
    }

    const total = Math.max(1, state.durationMs);
    const scaleMs = state.fullRing ? total : 3600000;   // whole timer, or a 60 minute face
    const lit = Math.max(0, Math.min(DOTS, (remaining / scaleMs) * DOTS));
    paintRing(lit, countdownColor(remaining / total));

    setText(timeEl, clockTime(remaining));
    setText(subEl, state.done ? 'Time is up!' : `of ${clockTime(state.durationMs)}`);
  }

  function renderStopwatch() {
    const elapsed = state.swRunning ? Date.now() - state.swStartAt : state.swElapsedMs;
    if (state.swRunning) state.swElapsedMs = elapsed;

    paintRing((elapsed / 1000) % 60, rainbowAt);
    setText(timeEl, clockTime(elapsed - (elapsed % 1000)));

    const minutes = Math.floor(elapsed / 60000);
    setText(subEl, minutes === 0 ? 'first minute' : `${minutes} full ${minutes === 1 ? 'minute' : 'minutes'}`);
  }

  function render() {
    if (state.mode === 'clock') renderClock();
    else if (state.mode === 'countdown') renderCountdown();
    else renderStopwatch();
  }

  function frame() {
    render();
    requestAnimationFrame(frame);
  }

  // requestAnimationFrame stops in a hidden tab, so a slow interval keeps the
  // countdown honest — it still notices "time is up" while the app is in the
  // background. Painting is guarded by cached values, so this stays cheap.
  setInterval(render, 250);

  /* ---------- sound ---------- */

  let audioCtx = null;

  function chime() {
    if (!state.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      [880, 1108, 1318].forEach((freq, i) => {
        const at = audioCtx.currentTime + i * 0.28;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(at);
        osc.stop(at + 0.55);
      });
    } catch { /* audio unavailable */ }
  }

  /* ---------- screen wake lock ---------- */

  let wakeLock = null;

  async function updateWakeLock() {
    const want = state.cdRunning || state.swRunning;
    try {
      if (want && !wakeLock && 'wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!want && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch { /* denied or unsupported */ }
  }

  /* ---------- actions ---------- */

  function setMode(mode) {
    state.mode = mode;
    app.dataset.mode = mode;
    document.querySelectorAll('.tab').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
    });
    clearDone();
    syncButtons();
    save();
  }

  function setDuration(ms) {
    state.durationMs = Math.max(1000, Math.min(3600000, Math.round(ms)));
    state.remainingMs = state.durationMs;
    state.cdRunning = false;
    state.endAt = 0;
    clearDone();
    syncButtons();
    save();
  }

  function startCountdown() {
    if (state.remainingMs <= 0) state.remainingMs = state.durationMs;
    state.endAt = Date.now() + state.remainingMs;
    state.cdRunning = true;
    clearDone();
    syncButtons();
    updateWakeLock();
    save();
    announce(`Timer started, ${clockTime(state.remainingMs)}`);
  }

  function pauseCountdown() {
    state.remainingMs = Math.max(0, state.endAt - Date.now());
    state.cdRunning = false;
    syncButtons();
    updateWakeLock();
    save();
  }

  function finishCountdown() {
    state.cdRunning = false;
    state.remainingMs = 0;
    state.done = true;
    app.classList.add('done');
    chime();
    syncButtons();
    updateWakeLock();
    save();
    announce('Time is up');
    setTimeout(clearDone, 12000);
  }

  function clearDone() {
    if (!state.done) return;
    state.done = false;
    app.classList.remove('done');
  }

  function resetCountdown() {
    clearDone();
    state.cdRunning = false;
    state.remainingMs = state.durationMs;
    state.endAt = 0;
    syncButtons();
    updateWakeLock();
    save();
  }

  function startStopwatch() {
    state.swStartAt = Date.now() - state.swElapsedMs;
    state.swRunning = true;
    syncButtons();
    updateWakeLock();
    save();
  }

  function pauseStopwatch() {
    state.swElapsedMs = Date.now() - state.swStartAt;
    state.swRunning = false;
    syncButtons();
    updateWakeLock();
    save();
  }

  function resetStopwatch() {
    state.swRunning = false;
    state.swElapsedMs = 0;
    state.swStartAt = 0;
    syncButtons();
    updateWakeLock();
    save();
  }

  function announce(text) { liveEl.textContent = text; }

  /* ---------- buttons ---------- */

  const cdStart = $('cdStart');
  const swStart = $('swStart');
  const soundBtn = $('soundBtn');
  const themeBtn = $('themeBtn');
  const scaleBtn = $('scaleBtn');

  function syncButtons() {
    cdStart.textContent = state.cdRunning
      ? 'Pause'
      : (state.remainingMs < state.durationMs && state.remainingMs > 0 ? 'Resume' : 'Start');
    swStart.textContent = state.swRunning ? 'Pause' : (state.swElapsedMs > 0 ? 'Resume' : 'Start');

    document.querySelectorAll('#presets .chip').forEach(chip => {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.secs) * 1000 === state.durationMs));
    });
    document.querySelectorAll('#clockChips .chip').forEach(chip => {
      chip.setAttribute('aria-pressed', String((chip.dataset.hourfmt === '12') === state.hour12));
    });

    soundBtn.setAttribute('aria-pressed', String(state.sound));
    soundBtn.textContent = state.sound ? '🔔' : '🔕';
    themeBtn.textContent = state.theme === 'day' ? '☀️' : '🌙';
    scaleBtn.textContent = state.fullRing ? '◕' : '◔';
    scaleBtn.title = state.fullRing ? 'Ring = whole timer' : 'Ring = 60 minutes';
    app.dataset.theme = state.theme;
  }

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => setMode(tab.dataset.mode));
  });

  document.querySelectorAll('#presets .chip').forEach(chip => {
    chip.addEventListener('click', () => setDuration(Number(chip.dataset.secs) * 1000));
  });

  document.querySelectorAll('#clockChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.hour12 = chip.dataset.hourfmt === '12';
      syncButtons();
      save();
    });
  });

  /** The +/- buttons step in whole minutes and never go below one minute. */
  function nudgeMinutes(delta) {
    const exact = state.durationMs / 60000;
    if (delta < 0 && exact <= 1) return;
    const minutes = delta > 0 ? Math.floor(exact) + 1 : Math.ceil(exact) - 1;
    setDuration(Math.min(60, Math.max(1, minutes)) * 60000);
  }

  $('plusBtn').addEventListener('click', () => nudgeMinutes(1));
  $('minusBtn').addEventListener('click', () => nudgeMinutes(-1));
  cdStart.addEventListener('click', () => (state.cdRunning ? pauseCountdown() : startCountdown()));
  $('cdReset').addEventListener('click', resetCountdown);
  swStart.addEventListener('click', () => (state.swRunning ? pauseStopwatch() : startStopwatch()));
  $('swReset').addEventListener('click', resetStopwatch);

  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    syncButtons();
    save();
    if (state.sound) chime();
  });

  themeBtn.addEventListener('click', () => {
    state.theme = state.theme === 'day' ? 'night' : 'day';
    syncButtons();
    save();
  });

  scaleBtn.addEventListener('click', () => {
    state.fullRing = !state.fullRing;
    announce(state.fullRing ? 'Ring shows the whole timer' : 'Ring shows sixty minutes');
    syncButtons();
    save();
  });

  $('fsBtn').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  });

  /* ---------- drag around the ring to set the countdown ---------- */

  const dial = $('dial');
  let dragging = false;

  function minutesFromPointer(event) {
    const rect = dial.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    let angle = Math.atan2(y, x) + Math.PI / 2;          // 0 at 12 o'clock, growing clockwise
    if (angle < 0) angle += Math.PI * 2;
    const minutes = Math.round((angle / (Math.PI * 2)) * 60);
    return Math.min(60, Math.max(1, minutes));
  }

  dial.addEventListener('pointerdown', event => {
    if (state.mode !== 'countdown' || state.cdRunning) return;
    dragging = true;
    dial.setPointerCapture(event.pointerId);
    setDuration(minutesFromPointer(event) * 60000);
  });

  dial.addEventListener('pointermove', event => {
    if (dragging) setDuration(minutesFromPointer(event) * 60000);
  });

  const endDrag = () => { dragging = false; };
  dial.addEventListener('pointerup', endDrag);
  dial.addEventListener('pointercancel', endDrag);

  /* ---------- keyboard shortcuts ---------- */

  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (key === ' ' && event.target.closest('button')) return;   // let the focused button handle it
    switch (key) {
      case ' ':
        event.preventDefault();
        if (state.mode === 'countdown') state.cdRunning ? pauseCountdown() : startCountdown();
        else if (state.mode === 'stopwatch') state.swRunning ? pauseStopwatch() : startStopwatch();
        break;
      case 'r':
        if (state.mode === 'countdown') resetCountdown();
        else if (state.mode === 'stopwatch') resetStopwatch();
        break;
      case '1': setMode('clock'); break;
      case '2': setMode('countdown'); break;
      case '3': setMode('stopwatch'); break;
      case 'f': $('fsBtn').click(); break;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateWakeLock();
  });

  /* ---------- install prompt (Android / desktop Chrome) ---------- */

  let installEvent = null;
  const installBtn = $('installBtn');

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installEvent = event;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!installEvent) return;
    installBtn.hidden = true;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
  });

  window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

  /* ---------- boot ---------- */

  load();
  buildRing();
  setMode(state.mode);
  updateWakeLock();
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
