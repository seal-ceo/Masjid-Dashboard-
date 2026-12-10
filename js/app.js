/**
 * Masjid Prayer Time Dashboard — Main Controller & State Machine
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'masjid_kiosk_config_v1';

  const DEFAULT_CONFIG = {
    masjidName: 'MASJID AHLUL ISLAM',
    masjidId: 'MAI-VLY-01',
    cityLabel: 'VALIYORA, KERALA',
    locationBadge: 'LIVE',
    autoLocation: true,
    latitude: 11.0315,
    longitude: 75.9510,
    timezone: 'auto',
    hijriOffset: 0,
    weatherEnabled: true,
    method: 'KERALA_MWL',
    asrSchool: 'SHAFII',
    iqamahOffsets: {
      fajr: 25,
      dhuhr: 15,
      asr: 15,
      maghrib: 7,
      isha: 15
    },
    adhanOverrides: {
      fajr: '',
      dhuhr: '',
      asr: '',
      maghrib: '',
      isha: ''
    },
    iqamahOverrides: {
      fajr: '',
      dhuhr: '',
      asr: '',
      maghrib: '',
      isha: ''
    },
    jumuahTime: '12:45',
    adhanAlertSeconds: 90,
    screensaverMinutes: 12,
    tickerText: 'ദയവായി പള്ളിക്കകത്ത് മൊബൈൽ ഫോൺ സൈലന്റ് ആക്കുക  •  Please keep mobile phones silent inside the Masjid  •  الرجاء إغلاق أو صمت الجوال داخل المسجد  •  Keep the Masjid clean and align your Saf before Iqamah.'
  };

  let config = loadConfig();
  let dailyTimes = null;
  let lastDateKey = '';
  let langMode = 'ar-en'; // 'ar-en' | 'ml'
  let activeState = 'NORMAL';
  let lastAudioPrayerKey = '';
  let weatherState = { temperature: 28, condition: 'Clear', offline: false };
  let weatherTimer = null;

  // Demo simulation state: null when running live clock
  let demoOverride = null;

  // Screensaver physics state
  let ssPos = { x: 40, y: 120, vx: 0.7, vy: 0.55, rafId: null, running: false };

  // Cursor auto-hide timer
  let cursorTimer = null;

  const $ = (id) => document.getElementById(id);

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved) return structuredClone(DEFAULT_CONFIG);
      return {
        ...structuredClone(DEFAULT_CONFIG),
        ...saved,
        iqamahOffsets: { ...DEFAULT_CONFIG.iqamahOffsets, ...(saved.iqamahOffsets || {}) },
        adhanOverrides: { ...DEFAULT_CONFIG.adhanOverrides, ...(saved.adhanOverrides || {}) },
        iqamahOverrides: { ...DEFAULT_CONFIG.iqamahOverrides, ...(saved.iqamahOverrides || {}) }
      };
    } catch (e) {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) {}
  }

  function recalculatePrayerTimes(now) {
    const d = now || new Date();
    lastDateKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    dailyTimes = global.PrayerEngine.calculateDailyTimes(d, config);
    renderPrayerTable();
    renderDates(d);
    renderFooterTimes();
  }

  function renderHeaderIdentity() {
    $('masjid-name-display').textContent = (config.masjidName || 'MASJID AHLUL ISLAM').toUpperCase();
    $('location-city-display').textContent = (config.cityLabel || 'VALIYORA, KERALA').toUpperCase();
    $('location-status-badge').textContent = config.locationBadge || 'LIVE';
    $('masjid-id-badge').textContent = `ID: ${config.masjidId || 'MAI-VLY-01'}`;
  }

  function renderTicker() {
    const text = (config.tickerText || DEFAULT_CONFIG.tickerText).trim();
    $('ticker-text-1').textContent = text;
    $('ticker-text-2').textContent = text;
  }

  function renderPrayerTable() {
    if (!dailyTimes) return;
    for (const key of global.PrayerEngine.PRAYER_KEYS) {
      const p = dailyTimes.prayers[key];
      const adhanEl = document.querySelector(`[data-adhan="${key}"]`);
      const iqamahEl = document.querySelector(`[data-iqamah="${key}"]`);
      if (adhanEl) adhanEl.textContent = global.PrayerEngine.formatTime12h(p.adhan).full;
      if (iqamahEl) iqamahEl.textContent = global.PrayerEngine.formatTime12h(p.iqamah).full;
    }
  }

  function renderFooterTimes() {
    if (!dailyTimes) return;
    $('time-sunrise').textContent = global.PrayerEngine.formatTime12h(dailyTimes.sunrise).full;
    $('time-ishraq').textContent = global.PrayerEngine.formatTime12h(dailyTimes.ishraq).full;
    $('time-jumuah').textContent = global.PrayerEngine.formatTime12h(dailyTimes.jumuah).full;
  }

  function renderDates(now) {
    const weekday = global.PrayerEngine.getWeekdayLabels(now);
    const hijri = global.PrayerEngine.getHijriDate(now, config.hijriOffset);
    const greg = global.PrayerEngine.getGregorianDate(now);

    $('date-weekday-text').textContent = langMode === 'ml' ? weekday.ml : weekday.en;
    $('date-weekday-text').classList.toggle('lang-ml', langMode === 'ml');
    $('date-hijri-text').textContent = hijri.en.toUpperCase();
    $('date-gregorian-text').textContent = greg;
  }

  function applyBilingualLabels(now) {
    const isMl = langMode === 'ml';
    const labels = global.PrayerEngine.PRAYER_LABELS;
    const weekday = global.PrayerEngine.getWeekdayLabels(now || new Date());

    $('date-weekday-text').textContent = isMl ? weekday.ml : weekday.en;
    $('date-weekday-text').classList.toggle('lang-ml', isMl);

    $('col-prayer-label').textContent = isMl ? 'നമസ്കാരം' : 'الصلاة / PRAYER';
    $('col-adhan-label').textContent = isMl ? 'ബാങ്ക്' : 'الأذان / ADHAN';
    $('col-iqamah-label').textContent = isMl ? 'ഇഖാമത്ത്' : 'الإقامة / IQAMAH';

    $('col-prayer-label').classList.toggle('lang-ml', isMl);
    $('col-adhan-label').classList.toggle('lang-ml', isMl);
    $('col-iqamah-label').classList.toggle('lang-ml', isMl);

    for (const key of global.PrayerEngine.PRAYER_KEYS) {
      const nameEl = document.querySelector(`[data-prayer-name="${key}"]`);
      const subEl = document.querySelector(`[data-prayer-sub="${key}"]`);
      if (nameEl) {
        nameEl.textContent = isMl ? labels[key].ml : labels[key].ar;
        nameEl.classList.toggle('lang-ml', isMl);
        nameEl.classList.toggle('lang-ar', !isMl);
      }
      if (subEl) {
        subEl.textContent = labels[key].en;
      }
    }

    $('label-sunrise').textContent = isMl ? labels.sunrise.ml : `${labels.sunrise.ar} • ${labels.sunrise.en}`;
    $('label-ishraq').textContent = isMl ? labels.ishraq.ml : `${labels.ishraq.ar} • ${labels.ishraq.en}`;
    $('label-jumuah').textContent = isMl ? labels.jumuah.ml : `${labels.jumuah.ar} • ${labels.jumuah.en}`;

    $('label-sunrise').classList.toggle('lang-ml', isMl);
    $('label-ishraq').classList.toggle('lang-ml', isMl);
    $('label-jumuah').classList.toggle('lang-ml', isMl);
  }

  function startBilingualAlternator() {
    applyBilingualLabels(new Date());
    setInterval(() => {
      const root = $('dashboard-root');
      root.classList.add('bilingual-fading');
      setTimeout(() => {
        langMode = langMode === 'ar-en' ? 'ml' : 'ar-en';
        applyBilingualLabels(new Date());
        root.classList.remove('bilingual-fading');
      }, 360);
    }, 5000);
  }

  function updateWeatherUI(now) {
    const tempEl = $('weather-temp');
    const condEl = $('weather-cond');
    const iconWrap = $('weather-sky-icon');

    if (!config.weatherEnabled) {
      tempEl.textContent = '--°C';
      condEl.textContent = 'Sync Off';
    } else {
      tempEl.textContent = weatherState.temperature != null ? `${weatherState.temperature}°C` : '--°C';
      condEl.textContent = weatherState.offline ? `${weatherState.condition} (Cached)` : weatherState.condition;
    }

    // Automatic sky transition: Crescent moon + stars before Sunrise (or after Maghrib/Sunset), Sun + clouds after Sunrise
    let isDaytime = true;
    if (dailyTimes) {
      const t = now.getTime();
      isDaytime = t >= dailyTimes.sunrise.getTime() && t < dailyTimes.sunset.getTime();
    } else {
      const h = now.getHours();
      isDaytime = h >= 6 && h < 18;
    }

    iconWrap.classList.toggle('is-day', isDaytime);
    iconWrap.classList.toggle('is-night', !isDaytime);
  }

  async function syncWeather() {
    if (!config.weatherEnabled) {
      updateWeatherUI(new Date());
      return;
    }
    weatherState = await global.LocationWeather.fetchWeather(config.latitude, config.longitude);
    updateWeatherUI(new Date());
  }

  function scheduleWeatherSync() {
    if (weatherTimer) clearInterval(weatherTimer);
    syncWeather();
    weatherTimer = setInterval(syncWeather, 15 * 60 * 1000);
  }

  async function runAutoLocation(preferGps = true, userTriggered = false) {
    const feedback = $('geo-feedback');
    if (userTriggered && feedback) feedback.textContent = 'Detecting location via GPS / IP...';

    const loc = await global.LocationWeather.detectLocation(preferGps);
    if (loc) {
      config.latitude = loc.latitude;
      config.longitude = loc.longitude;
      config.cityLabel = loc.cityLabel;
      config.locationBadge = loc.badge;
      if (loc.timezone) config.timezone = loc.timezone;
      saveConfig();
      renderHeaderIdentity();
      recalculatePrayerTimes(new Date());
      syncWeather();
      syncFormFromConfig();
      if (feedback) feedback.textContent = `Updated via ${loc.badge}: ${loc.cityLabel} (${loc.latitude}, ${loc.longitude})`;
    } else if (userTriggered && feedback) {
      feedback.textContent = 'Unable to detect live GPS/IP (offline or permission denied). Using saved coordinates.';
    }
  }

  /**
   * Determine upcoming prayer key in NORMAL state for #FFD700 highlighting.
   */
  function updateUpcomingHighlight(nowMs) {
    if (!dailyTimes) return;
    let nextKey = null;
    for (const key of global.PrayerEngine.PRAYER_KEYS) {
      const p = dailyTimes.prayers[key];
      if (nowMs < p.iqamah.getTime()) {
        nextKey = key;
        break;
      }
    }
    if (!nextKey) nextKey = 'fajr'; // After Isha, Fajr of next day is upcoming

    document.querySelectorAll('.prayer-row').forEach((row) => {
      row.classList.toggle('is-upcoming', row.dataset.prayer === nextKey);
    });
  }

  /**
   * Determine automated prayer state machine phase from live clock or active demo simulation.
   */
  function evaluateStateMachine(now) {
    const nowMs = now.getTime();
    const adhanMs = Math.max(10, Number(config.adhanAlertSeconds || 90)) * 1000;
    const safMs = 20 * 1000;
    const ssMs = Math.max(1, Number(config.screensaverMinutes || 12)) * 60 * 1000;

    if (demoOverride) {
      const elapsed = nowMs - demoOverride.startedAt;
      const key = demoOverride.prayerKey;

      if (demoOverride.mode === 'ADHAN') {
        const dur = adhanMs;
        if (elapsed >= dur) {
          demoOverride = null;
        } else {
          return { state: 'ADHAN', prayerKey: key, progress: 1 - elapsed / dur };
        }
      } else if (demoOverride.mode === 'IQAMAH_MINS') {
        const total = 27 * 60 * 1000;
        const rem = Math.max(1000, total - elapsed);
        return { state: 'IQAMAH', prayerKey: key, remainingMs: rem };
      } else if (demoOverride.mode === 'IQAMAH_SECS') {
        const total = 60 * 1000;
        const rem = total - elapsed;
        if (rem <= 0) {
          demoOverride = { mode: 'SAF', prayerKey: key, startedAt: nowMs };
        } else {
          return { state: 'IQAMAH', prayerKey: key, remainingMs: rem };
        }
      } else if (demoOverride.mode === 'SAF') {
        if (elapsed >= safMs) {
          demoOverride = { mode: 'SCREENSAVER', prayerKey: key, startedAt: nowMs };
        } else {
          return { state: 'SAF', prayerKey: key, remainingSec: Math.ceil((safMs - elapsed) / 1000) };
        }
      } else if (demoOverride.mode === 'SCREENSAVER') {
        if (elapsed >= ssMs) {
          demoOverride = null;
        } else {
          return { state: 'SCREENSAVER', prayerKey: key, progress: 1 - elapsed / ssMs };
        }
      }
    }

    if (!dailyTimes) return { state: 'NORMAL' };

    for (const key of global.PrayerEngine.PRAYER_KEYS) {
      const p = dailyTimes.prayers[key];
      const adhanStart = p.adhan.getTime();
      const iqamahStart = p.iqamah.getTime();
      const adhanEnd = Math.min(adhanStart + adhanMs, iqamahStart);
      const safEnd = iqamahStart + safMs;
      const ssEnd = safEnd + ssMs;

      if (nowMs >= adhanStart && nowMs < adhanEnd) {
        return {
          state: 'ADHAN',
          prayerKey: key,
          progress: 1 - (nowMs - adhanStart) / (adhanEnd - adhanStart)
        };
      }
      if (nowMs >= adhanEnd && nowMs < iqamahStart) {
        return {
          state: 'IQAMAH',
          prayerKey: key,
          remainingMs: iqamahStart - nowMs
        };
      }
      if (nowMs >= iqamahStart && nowMs < safEnd) {
        return {
          state: 'SAF',
          prayerKey: key,
          remainingSec: Math.ceil((safEnd - nowMs) / 1000)
        };
      }
      if (nowMs >= safEnd && nowMs < ssEnd) {
        return {
          state: 'SCREENSAVER',
          prayerKey: key,
          progress: 1 - (nowMs - safEnd) / ssMs
        };
      }
    }

    return { state: 'NORMAL' };
  }

  function renderState(evalRes) {
    const labels = global.PrayerEngine.PRAYER_LABELS;
    const prevState = activeState;
    activeState = evalRes.state;

    const overlayAdhan = $('overlay-adhan');
    const overlaySaf = $('overlay-saf');
    const overlaySs = $('overlay-screensaver');
    const diamondWrap = $('iqamah-countdown-badge');

    // Toggle Demo pill
    $('demo-mode-pill').classList.toggle('hidden', !demoOverride);

    if (evalRes.state === 'ADHAN') {
      const lbl = labels[evalRes.prayerKey];
      $('adhan-ar-text').textContent = `وقت أذان صلاة ${lbl.ar}`;
      $('adhan-ml-text').textContent = `${lbl.ml} ബാങ്കിന്റെ സമയം`;
      $('adhan-sub-text').textContent = `${lbl.en} ADHAN`;
      $('adhan-progress-fill').style.height = `${Math.max(0, Math.min(100, evalRes.progress * 100))}%`;

      overlayAdhan.classList.remove('hidden');
      overlaySaf.classList.add('hidden');
      overlaySs.classList.add('hidden');
      diamondWrap.classList.add('hidden');
      stopScreensaverBounce();

      const triggerToken = `${evalRes.prayerKey}-${demoOverride ? 'demo' : lastDateKey}`;
      if (prevState !== 'ADHAN' || lastAudioPrayerKey !== triggerToken) {
        lastAudioPrayerKey = triggerToken;
        global.AudioStorage.playAdhanAudio();
      }
      return;
    }

    if (prevState === 'ADHAN') {
      global.AudioStorage.stopAudio();
    }

    if (evalRes.state === 'IQAMAH') {
      const lbl = labels[evalRes.prayerKey];
      const totalSecs = Math.max(1, Math.ceil(evalRes.remainingMs / 1000));
      const isFinalMinute = totalSecs <= 60;

      $('iqamah-badge-prayer').textContent = lbl.en;
      if (isFinalMinute) {
        $('iqamah-badge-value').textContent = String(totalSecs);
        $('iqamah-badge-unit').textContent = totalSecs === 1 ? 'SEC' : 'SECS';
      } else {
        const mins = Math.ceil(totalSecs / 60);
        $('iqamah-badge-value').textContent = String(mins);
        $('iqamah-badge-unit').textContent = mins === 1 ? 'MIN' : 'MINS';
      }

      diamondWrap.classList.toggle('is-final-minute', isFinalMinute);
      diamondWrap.classList.remove('hidden');
      overlayAdhan.classList.add('hidden');
      overlaySaf.classList.add('hidden');
      overlaySs.classList.add('hidden');
      stopScreensaverBounce();
      return;
    }

    if (evalRes.state === 'SAF') {
      const lbl = labels[evalRes.prayerKey];
      $('saf-header-text').textContent = `${lbl.ml} നമസ്കാരം | صلاة ${lbl.ar}`;
      $('saf-countdown-pill').textContent = `${evalRes.remainingSec}s`;

      overlaySaf.classList.remove('hidden');
      overlayAdhan.classList.add('hidden');
      overlaySs.classList.add('hidden');
      diamondWrap.classList.add('hidden');
      stopScreensaverBounce();
      return;
    }

    if (evalRes.state === 'SCREENSAVER') {
      const lbl = labels[evalRes.prayerKey];
      $('screensaver-title').textContent = `${lbl.ml} നമസ്കാരം | صلاة ${lbl.ar}`;
      $('screensaver-progress-fill').style.width = `${Math.max(0, Math.min(100, evalRes.progress * 100))}%`;

      overlaySs.classList.remove('hidden');
      overlayAdhan.classList.add('hidden');
      overlaySaf.classList.add('hidden');
      diamondWrap.classList.add('hidden');
      startScreensaverBounce();
      return;
    }

    // NORMAL
    overlayAdhan.classList.add('hidden');
    overlaySaf.classList.add('hidden');
    overlaySs.classList.add('hidden');
    diamondWrap.classList.add('hidden');
    stopScreensaverBounce();
  }

  function startScreensaverBounce() {
    if (ssPos.running) return;
    ssPos.running = true;
    const step = () => {
      if (!ssPos.running) return;
      const container = $('overlay-screensaver');
      const floater = $('screensaver-floater');
      const maxX = Math.max(20, container.clientWidth - floater.offsetWidth - 10);
      const maxY = Math.max(20, container.clientHeight - floater.offsetHeight - 20);

      ssPos.x += ssPos.vx;
      ssPos.y += ssPos.vy;

      if (ssPos.x <= 10) { ssPos.x = 10; ssPos.vx = Math.abs(ssPos.vx); }
      if (ssPos.x >= maxX) { ssPos.x = maxX; ssPos.vx = -Math.abs(ssPos.vx); }
      if (ssPos.y <= 10) { ssPos.y = 10; ssPos.vy = Math.abs(ssPos.vy); }
      if (ssPos.y >= maxY) { ssPos.y = maxY; ssPos.vy = -Math.abs(ssPos.vy); }

      floater.style.transform = `translate3d(${ssPos.x.toFixed(1)}px, ${ssPos.y.toFixed(1)}px, 0)`;
      ssPos.rafId = requestAnimationFrame(step);
    };
    ssPos.rafId = requestAnimationFrame(step);
  }

  function stopScreensaverBounce() {
    ssPos.running = false;
    if (ssPos.rafId) {
      cancelAnimationFrame(ssPos.rafId);
      ssPos.rafId = null;
    }
  }

  function tickClock() {
    const now = new Date();
    const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    if (dateKey !== lastDateKey) {
      recalculatePrayerTimes(now);
    }

    const formatted = global.PrayerEngine.formatTime12h(now);
    $('clock-hm').textContent = formatted.hhmm;
    $('clock-ss').textContent = String(now.getSeconds()).padStart(2, '0');
    $('clock-ampm').textContent = formatted.ampm;

    updateUpcomingHighlight(now.getTime());
    updateWeatherUI(now);

    const evalRes = evaluateStateMachine(now);
    renderState(evalRes);
  }

  // =========================================================
  // ADMIN SETTINGS DRAWER & DEMO TESTER
  // =========================================================
  function buildOverrideRows() {
    const container = $('override-rows-container');
    container.innerHTML = '';
    for (const key of global.PrayerEngine.PRAYER_KEYS) {
      const lbl = global.PrayerEngine.PRAYER_LABELS[key];
      const row = document.createElement('div');
      row.className = 'override-row';
      row.innerHTML = `
        <span>${lbl.en}</span>
        <input type="number" min="0" max="120" data-offset-key="${key}" value="${config.iqamahOffsets[key] ?? 15}" />
        <input type="time" data-adhan-ovr="${key}" value="${config.adhanOverrides[key] || ''}" />
        <input type="time" data-iqamah-ovr="${key}" value="${config.iqamahOverrides[key] || ''}" />
      `;
      container.appendChild(row);
    }

    container.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (inp.dataset.offsetKey) {
          config.iqamahOffsets[inp.dataset.offsetKey] = Number(inp.value) || 0;
        } else if (inp.dataset.adhanOvr) {
          config.adhanOverrides[inp.dataset.adhanOvr] = inp.value;
        } else if (inp.dataset.iqamahOvr) {
          config.iqamahOverrides[inp.dataset.iqamahOvr] = inp.value;
        }
        saveConfig();
        recalculatePrayerTimes(new Date());
      });
    });
  }

  function populatePresets() {
    const select = $('cfg-city-preset');
    global.LocationWeather.CITY_PRESETS.forEach((city) => {
      const opt = document.createElement('option');
      opt.value = city.id;
      opt.textContent = city.name;
      select.appendChild(opt);
    });
  }

  function syncFormFromConfig() {
    $('cfg-masjid-name').value = config.masjidName;
    $('cfg-masjid-id').value = config.masjidId;
    $('cfg-city-label').value = config.cityLabel;
    $('cfg-latitude').value = config.latitude;
    $('cfg-longitude').value = config.longitude;
    $('cfg-timezone').value = config.timezone;
    $('cfg-hijri-offset').value = String(config.hijriOffset);
    $('cfg-weather-enabled').checked = Boolean(config.weatherEnabled);
    $('cfg-method').value = config.method;
    $('cfg-asr-school').value = config.asrSchool;
    $('cfg-jumuah-time').value = config.jumuahTime;
    $('cfg-adhan-duration').value = config.adhanAlertSeconds;
    $('cfg-screensaver-mins').value = config.screensaverMinutes;
    $('cfg-ticker-text').value = config.tickerText;
    buildOverrideRows();
  }

  async function refreshAudioStatusLabel() {
    const rec = await global.AudioStorage.getCustomAudio();
    $('audio-status-label').textContent = rec
      ? `Custom Audio Loaded: ${rec.name} (${Math.round(rec.size / 1024)} KB)`
      : 'Using: Built-in Harmonic Masjid Chime';
  }

  function populateKioskSnippets() {
    const pkgSnippet = `{
  "name": "masjid-prayer-kiosk",
  "version": "2.4.0",
  "description": "9:16 Portrait Digital Masjid Prayer Time Dashboard Kiosk",
  "main": "electron/main.js",
  "scripts": {
    "start": "electron ."
  },
  "devDependencies": {
    "electron": "^32.0.0"
  }
}`;

    const mainSnippet = `const { app, BrowserWindow, powerSaveBlocker } = require('electron');
const path = require('path');

let mainWindow = null;
let blockerId = null;

function createKioskWindow() {
  mainWindow = new BrowserWindow({
    fullscreen: true,
    kiosk: true,
    frame: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    backgroundColor: '#050D1A',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));

  // Hide cursor on dashboard when idle
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.insertCSS('body { cursor: none; }');
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  // Prevent Windows display sleep / screensaver
  blockerId = powerSaveBlocker.start('prevent-display-sleep');

  // Auto-launch on Windows login (packaged builds)
  if (process.platform === 'win32' && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true });
  }

  createKioskWindow();
});

app.on('will-quit', () => {
  if (blockerId !== null && powerSaveBlocker.isStarted(blockerId)) {
    powerSaveBlocker.stop(blockerId);
  }
});`;

    $('kiosk-code-pkg').textContent = pkgSnippet;
    $('kiosk-code-main').textContent = mainSnippet;
  }

  function toggleSettings(forceOpen) {
    const drawer = $('settings-drawer');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !shouldOpen);
    if (shouldOpen) {
      document.body.classList.remove('cursor-hidden');
      syncFormFromConfig();
      refreshAudioStatusLabel();
    }
  }

  function triggerDemo(mode) {
    const prayerKey = $('demo-prayer-select').value || 'fajr';
    if (mode === 'NORMAL') {
      demoOverride = null;
      global.AudioStorage.stopAudio();
      $('demo-active-status').textContent = 'Current Mode: LIVE SYSTEM CLOCK';
    } else {
      demoOverride = { mode, prayerKey, startedAt: Date.now() };
      $('demo-active-status').textContent = `Active Demo Simulation: ${mode} (${prayerKey.toUpperCase()})`;
    }
    tickClock();
  }

  function bindEvents() {
    $('masjid-trigger-btn').addEventListener('click', () => toggleSettings(true));
    $('close-settings-btn').addEventListener('click', () => toggleSettings(false));
    $('btn-save-close').addEventListener('click', () => toggleSettings(false));
    $('demo-mode-pill').addEventListener('click', () => triggerDemo('NORMAL'));

    // Keyboard shortcuts: 'S' toggles settings, 'Escape' closes
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        toggleSettings(false);
        return;
      }
      if (!inInput && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        toggleSettings();
      }
    });

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $(btn.dataset.tab).classList.add('active');
      });
    });

    // Live Form Inputs
    $('cfg-masjid-name').addEventListener('input', (e) => {
      config.masjidName = e.target.value;
      saveConfig();
      renderHeaderIdentity();
    });
    $('cfg-masjid-id').addEventListener('input', (e) => {
      config.masjidId = e.target.value;
      saveConfig();
      renderHeaderIdentity();
    });
    $('cfg-city-label').addEventListener('input', (e) => {
      config.cityLabel = e.target.value;
      config.autoLocation = false;
      config.locationBadge = 'LIVE';
      saveConfig();
      renderHeaderIdentity();
    });

    $('cfg-city-preset').addEventListener('change', (e) => {
      const preset = global.LocationWeather.CITY_PRESETS.find(c => c.id === e.target.value);
      if (!preset) return;
      config.latitude = preset.latitude;
      config.longitude = preset.longitude;
      config.cityLabel = preset.name.toUpperCase();
      config.timezone = preset.timezone;
      config.method = preset.method;
      config.autoLocation = false;
      config.locationBadge = 'LIVE';
      saveConfig();
      syncFormFromConfig();
      renderHeaderIdentity();
      recalculatePrayerTimes(new Date());
      syncWeather();
    });

    const onCoordChange = () => {
      config.latitude = parseFloat($('cfg-latitude').value) || 11.0315;
      config.longitude = parseFloat($('cfg-longitude').value) || 75.9510;
      config.timezone = $('cfg-timezone').value.trim() || 'auto';
      config.autoLocation = false;
      config.locationBadge = 'LIVE';
      saveConfig();
      renderHeaderIdentity();
      recalculatePrayerTimes(new Date());
      syncWeather();
    };
    $('cfg-latitude').addEventListener('change', onCoordChange);
    $('cfg-longitude').addEventListener('change', onCoordChange);
    $('cfg-timezone').addEventListener('change', onCoordChange);

    $('btn-detect-gps').addEventListener('click', () => {
      config.autoLocation = true;
      runAutoLocation(true, true);
    });
    $('btn-detect-ip').addEventListener('click', () => {
      config.autoLocation = true;
      runAutoLocation(false, true);
    });

    $('cfg-hijri-offset').addEventListener('change', (e) => {
      config.hijriOffset = Number(e.target.value) || 0;
      saveConfig();
      renderDates(new Date());
    });

    $('cfg-weather-enabled').addEventListener('change', (e) => {
      config.weatherEnabled = e.target.checked;
      saveConfig();
      scheduleWeatherSync();
    });
    $('btn-refresh-weather').addEventListener('click', syncWeather);

    $('cfg-method').addEventListener('change', (e) => {
      config.method = e.target.value;
      saveConfig();
      recalculatePrayerTimes(new Date());
    });
    $('cfg-asr-school').addEventListener('change', (e) => {
      config.asrSchool = e.target.value;
      saveConfig();
      recalculatePrayerTimes(new Date());
    });
    $('cfg-jumuah-time').addEventListener('change', (e) => {
      config.jumuahTime = e.target.value || '12:45';
      saveConfig();
      recalculatePrayerTimes(new Date());
    });
    $('cfg-adhan-duration').addEventListener('change', (e) => {
      config.adhanAlertSeconds = Math.max(10, Math.min(300, Number(e.target.value) || 90));
      saveConfig();
    });
    $('cfg-screensaver-mins').addEventListener('change', (e) => {
      config.screensaverMinutes = Math.max(1, Math.min(20, Number(e.target.value) || 12));
      saveConfig();
    });
    $('cfg-ticker-text').addEventListener('input', (e) => {
      config.tickerText = e.target.value;
      saveConfig();
      renderTicker();
    });

    // Audio upload & test
    $('cfg-audio-upload').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await global.AudioStorage.saveCustomAudio(file);
      await refreshAudioStatusLabel();
    });
    $('btn-test-audio').addEventListener('click', () => global.AudioStorage.playAdhanAudio());
    $('btn-stop-audio').addEventListener('click', () => global.AudioStorage.stopAudio());
    $('btn-clear-audio').addEventListener('click', async () => {
      global.AudioStorage.stopAudio();
      await global.AudioStorage.clearCustomAudio();
      await refreshAudioStatusLabel();
    });

    // Demo Tester Buttons
    $('demo-btn-normal').addEventListener('click', () => triggerDemo('NORMAL'));
    $('demo-btn-adhan').addEventListener('click', () => { triggerDemo('ADHAN'); toggleSettings(false); });
    $('demo-btn-iqamah-mins').addEventListener('click', () => { triggerDemo('IQAMAH_MINS'); toggleSettings(false); });
    $('demo-btn-iqamah-secs').addEventListener('click', () => { triggerDemo('IQAMAH_SECS'); toggleSettings(false); });
    $('demo-btn-saf').addEventListener('click', () => { triggerDemo('SAF'); toggleSettings(false); });
    $('demo-btn-screensaver').addEventListener('click', () => { triggerDemo('SCREENSAVER'); toggleSettings(false); });

    // Copy Kiosk Code Buttons
    document.querySelectorAll('.copy-code-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pre = $(btn.dataset.copyTarget);
        if (!pre) return;
        try {
          await navigator.clipboard.writeText(pre.textContent);
          const orig = btn.textContent;
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = orig; }, 1500);
        } catch (err) {}
      });
    });

    // Reset Defaults
    $('btn-reset-defaults').addEventListener('click', async () => {
      config = structuredClone(DEFAULT_CONFIG);
      saveConfig();
      await global.AudioStorage.clearCustomAudio();
      syncFormFromConfig();
      renderHeaderIdentity();
      renderTicker();
      recalculatePrayerTimes(new Date());
      scheduleWeatherSync();
      await refreshAudioStatusLabel();
    });

    // Cursor auto-hide when settings drawer is closed
    const resetCursor = () => {
      document.body.classList.remove('cursor-hidden');
      if (cursorTimer) clearTimeout(cursorTimer);
      cursorTimer = setTimeout(() => {
        if ($('settings-drawer').classList.contains('hidden')) {
          document.body.classList.add('cursor-hidden');
        }
      }, 6000);
    };
    document.addEventListener('mousemove', resetCursor);
    resetCursor();
  }

  function init() {
    populatePresets();
    populateKioskSnippets();
    renderHeaderIdentity();
    renderTicker();
    recalculatePrayerTimes(new Date());
    startBilingualAlternator();
    scheduleWeatherSync();
    bindEvents();

    if (config.autoLocation) {
      runAutoLocation(true, false);
    }

    tickClock();
    setInterval(tickClock, 250);
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
