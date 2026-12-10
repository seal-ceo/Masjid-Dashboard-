/**
 * Astronomical Prayer Time Engine & Hijri Date Calculator
 * Implements Jean Meeus solar position algorithms for accurate daily prayer times,
 * supporting Kerala/MWL, Umm al-Qura, Karachi, and ISNA methods, Shafi'i/Hanafi Asr,
 * configurable Iqamah offsets, manual overrides, and Umm al-Qura Hijri calendar with ±2d offset.
 */
(function (global) {
  'use strict';

  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;

  const METHODS = {
    KERALA_MWL: {
      id: 'KERALA_MWL',
      name: 'Kerala / MWL (18° / 17°)',
      fajrAngle: 18.0,
      ishaAngle: 17.0,
      ishaMinutes: null,
      maghribMinutes: 0
    },
    UMM_AL_QURA: {
      id: 'UMM_AL_QURA',
      name: 'Umm al-Qura, Makkah (18.5° / 90m)',
      fajrAngle: 18.5,
      ishaAngle: null,
      ishaMinutes: 90,
      maghribMinutes: 0
    },
    KARACHI: {
      id: 'KARACHI',
      name: 'Univ. of Islamic Sciences, Karachi (18° / 18°)',
      fajrAngle: 18.0,
      ishaAngle: 18.0,
      ishaMinutes: null,
      maghribMinutes: 0
    },
    ISNA: {
      id: 'ISNA',
      name: 'ISNA, North America (15° / 15°)',
      fajrAngle: 15.0,
      ishaAngle: 15.0,
      ishaMinutes: null,
      maghribMinutes: 0
    }
  };

  const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

  const PRAYER_LABELS = {
    fajr: { ar: 'الفجر', en: 'FAJR', ml: 'സുബഹി' },
    dhuhr: { ar: 'الظهر', en: 'DHUHR', ml: 'ളുഹർ' },
    asr: { ar: 'العصر', en: 'ASR', ml: 'അസർ' },
    maghrib: { ar: 'المغرب', en: 'MAGHRIB', ml: 'മഗ്‌രിബ്' },
    isha: { ar: 'العشاء', en: 'ISHA', ml: 'ഇശാ' },
    sunrise: { ar: 'الطلوع', en: 'SUNRISE', ml: 'ഉദയം' },
    ishraq: { ar: 'الإشراق', en: 'ISHRAQ', ml: 'ഇശ്രാഖ്' },
    jumuah: { ar: 'الجمعة', en: "JUMU'AH", ml: 'ജുമുഅ' }
  };

  function sin(deg) { return Math.sin(deg * D2R); }
  function cos(deg) { return Math.cos(deg * D2R); }
  function tan(deg) { return Math.tan(deg * D2R); }
  function arcsin(x) { return Math.asin(Math.max(-1, Math.min(1, x))) * R2D; }
  function arccos(x) { return Math.acos(Math.max(-1, Math.min(1, x))) * R2D; }
  function arctan2(y, x) { return Math.atan2(y, x) * R2D; }
  function arccot(x) { return Math.atan(1 / x) * R2D; }

  function fixAngle(a) {
    a = a - 360 * Math.floor(a / 360);
    return a < 0 ? a + 360 : a;
  }

  function fixHour(h) {
    h = h - 24 * Math.floor(h / 24);
    return h < 0 ? h + 24 : h;
  }

  /**
   * Julian Day at 0h UT for given Gregorian year, month (1-12), day.
   */
  function julianDate(year, month, day) {
    if (month <= 2) {
      year -= 1;
      month += 12;
    }
    const A = Math.floor(year / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
  }

  /**
   * Sun declination (degrees) and equation of time (hours) for Julian Day.
   */
  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));

    const e = 23.439 - 0.00000036 * D;
    const RA = fixAngle(arctan2(cos(e) * sin(L), cos(L))) / 15;
    const eqt = q / 15 - fixHour(RA);
    const decl = arcsin(sin(e) * sin(L));
    return { declination: decl, equation: eqt };
  }

  /**
   * Compute hour angle time offset (in hours) for sun reaching angle below horizon.
   */
  function sunAngleTime(jd, lat, angle, direction) {
    const decl = sunPosition(jd).declination;
    const noon = midDay(jd);
    const numerator = -sin(angle) - sin(decl) * sin(lat);
    const denominator = cos(decl) * cos(lat);
    const ratio = numerator / denominator;
    if (ratio < -1 || ratio > 1) {
      // Extreme high-latitude fallback
      return direction === 'ccw' ? noon - 5 : noon + 5;
    }
    const t = arccos(ratio) / 15;
    return noon + (direction === 'ccw' ? -t : t);
  }

  function midDay(jd) {
    const eqt = sunPosition(jd).equation;
    return fixHour(12 - eqt);
  }

  function asrTime(jd, lat, factor) {
    const decl = sunPosition(jd).declination;
    const angle = -arccot(factor + tan(Math.abs(lat - decl)));
    return sunAngleTime(jd, lat, angle, 'cw');
  }

  /**
   * Get local UTC offset in hours for a given Date (supports IANA timezone or system local).
   */
  function getTimezoneOffsetHours(date, timeZone) {
    if (!timeZone || timeZone === 'auto') {
      return -date.getTimezoneOffset() / 60;
    }
    try {
      const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
      const tzDate = new Date(date.toLocaleString('en-US', { timeZone: timeZone }));
      return (tzDate.getTime() - utcDate.getTime()) / 3600000;
    } catch (e) {
      return -date.getTimezoneOffset() / 60;
    }
  }

  /**
   * Convert fractional local hours (e.g., 5.52) on the given baseDate to a Date object (rounded to nearest minute).
   */
  function hoursToDate(baseDate, fractionalHours) {
    const totalMinutes = Math.round(fractionalHours * 60);
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 0, 0, 0, 0);
    d.setMinutes(totalMinutes);
    return d;
  }

  /**
   * Parse "HH:MM" (24h) string into a Date on baseDate. Returns null if invalid/empty.
   */
  function parseTimeOverride(baseDate, hhmm) {
    if (!hhmm || typeof hhmm !== 'string') return null;
    const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, 0, 0);
  }

  /**
   * Compute all daily prayer and sun times for a given date and config.
   * @param {Date} date
   * @param {Object} config
   * @returns {Object} Structured prayer times with Date objects & formatted strings
   */
  function calculateDailyTimes(date, config) {
    const lat = Number(config.latitude ?? 11.0315);
    const lng = Number(config.longitude ?? 75.9510);
    const method = METHODS[config.method] || METHODS.KERALA_MWL;
    const asrFactor = config.asrSchool === 'HANAFI' ? 2 : 1;
    const tzHours = getTimezoneOffsetHours(date, config.timezone || 'auto');

    const baseJd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

    // Iterative refinement for solar position at approximate prayer hour
    const refine = (initHours, fn) => fn(baseJd + initHours / 24);

    let fajrH = refine(5, (jd) => sunAngleTime(jd, lat, method.fajrAngle, 'ccw'));
    let sunriseH = refine(6, (jd) => sunAngleTime(jd, lat, 0.833, 'ccw'));
    let dhuhrH = refine(12, (jd) => midDay(jd));
    let asrH = refine(15, (jd) => asrTime(jd, lat, asrFactor));
    let maghribH = refine(18, (jd) => sunAngleTime(jd, lat, 0.833, 'cw'));
    let ishaH;
    if (method.ishaMinutes != null) {
      ishaH = maghribH + method.ishaMinutes / 60;
    } else {
      ishaH = refine(19.5, (jd) => sunAngleTime(jd, lat, method.ishaAngle, 'cw'));
    }

    // Apply timezone and longitude adjustment
    const offset = tzHours - lng / 15;
    fajrH = fixHour(fajrH + offset);
    sunriseH = fixHour(sunriseH + offset);
    dhuhrH = fixHour(dhuhrH + offset) + 1 / 60; // +1 min safety margin past zenith
    asrH = fixHour(asrH + offset);
    maghribH = fixHour(maghribH + offset) + (method.maghribMinutes || 0) / 60;
    ishaH = fixHour(ishaH + offset);

    const offsets = config.iqamahOffsets || { fajr: 25, dhuhr: 15, asr: 15, maghrib: 7, isha: 15 };
    const adhanOverrides = config.adhanOverrides || {};
    const iqamahOverrides = config.iqamahOverrides || {};

    const rawAdhan = {
      fajr: hoursToDate(date, fajrH),
      dhuhr: hoursToDate(date, dhuhrH),
      asr: hoursToDate(date, asrH),
      maghrib: hoursToDate(date, maghribH),
      isha: hoursToDate(date, ishaH)
    };

    const sunriseDate = hoursToDate(date, sunriseH);
    const ishraqDate = new Date(sunriseDate.getTime() + 15 * 60000);
    const jumuahDate = parseTimeOverride(date, config.jumuahTime || '12:45') ||
      new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 45, 0, 0);

    const prayers = {};
    for (const key of PRAYER_KEYS) {
      const adhanDate = parseTimeOverride(date, adhanOverrides[key]) || rawAdhan[key];
      const offsetMins = Number(offsets[key] ?? 15);
      const iqamahDate = parseTimeOverride(date, iqamahOverrides[key]) ||
        new Date(adhanDate.getTime() + offsetMins * 60000);

      prayers[key] = {
        key,
        labels: PRAYER_LABELS[key],
        adhan: adhanDate,
        iqamah: iqamahDate,
        iqamahOffset: offsetMins,
        isManualAdhan: Boolean(parseTimeOverride(date, adhanOverrides[key])),
        isManualIqamah: Boolean(parseTimeOverride(date, iqamahOverrides[key]))
      };
    }

    return {
      date: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
      prayers,
      sunrise: sunriseDate,
      ishraq: ishraqDate,
      jumuah: jumuahDate,
      sunset: rawAdhan.maghrib
    };
  }

  /**
   * Format Date into 12-hour "HH:MM" + "AM/PM" parts or combined string.
   */
  function formatTime12h(date) {
    let h = date.getHours();
    const m = date.getMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return {
      hhmm: `${hh}:${mm}`,
      ampm,
      full: `${hh}:${mm} ${ampm}`
    };
  }

  /**
   * Format Date into "HH:MM" 24-hour string (for <input type="time">).
   */
  function formatTime24h(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  /**
   * Compute Hijri Date string using Intl.DateTimeFormat('en-u-ca-islamic-umalqura')
   * with configurable ±2 day moon-sighting offset.
   */
  function getHijriDate(date, offsetDays) {
    const shift = Math.max(-2, Math.min(2, Number(offsetDays) || 0));
    const shifted = new Date(date.getTime() + shift * 86400000);

    try {
      const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      const parts = fmt.formatToParts(shifted);
      const day = parts.find(p => p.type === 'day')?.value || '';
      const month = parts.find(p => p.type === 'month')?.value || '';
      const year = parts.find(p => p.type === 'year')?.value || '';
      const formatted = `${day} ${month} ${year} AH`.replace(/\s+/g, ' ').trim();

      const arFmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      return {
        en: formatted,
        ar: arFmt.format(shifted)
      };
    } catch (e) {
      // Fallback if ICU data missing
      return {
        en: shifted.toDateString(),
        ar: shifted.toDateString()
      };
    }
  }

  /**
   * Format Gregorian date string.
   */
  function getGregorianDate(date) {
    return date.toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).toUpperCase();
  }

  const WEEKDAYS = [
    { en: 'SUNDAY', ar: 'الأحد', ml: 'ഞായർ' },
    { en: 'MONDAY', ar: 'الإثنين', ml: 'തിങ്കൾ' },
    { en: 'TUESDAY', ar: 'الثلاثاء', ml: 'ചൊവ്വ' },
    { en: 'WEDNESDAY', ar: 'الأربعاء', ml: 'ബുധൻ' },
    { en: 'THURSDAY', ar: 'الخميس', ml: 'വ്യാഴം' },
    { en: 'FRIDAY', ar: 'الجمعة', ml: 'വെള്ളി' },
    { en: 'SATURDAY', ar: 'السبت', ml: 'ശനി' }
  ];

  function getWeekdayLabels(date) {
    return WEEKDAYS[date.getDay()];
  }

  global.PrayerEngine = {
    METHODS,
    PRAYER_KEYS,
    PRAYER_LABELS,
    calculateDailyTimes,
    formatTime12h,
    formatTime24h,
    getHijriDate,
    getGregorianDate,
    getWeekdayLabels
  };
})(typeof window !== 'undefined' ? window : globalThis);
