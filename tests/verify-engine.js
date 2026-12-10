const assert = require('assert');
require('../js/prayer-engine.js');

const PE = globalThis.PrayerEngine;
assert(PE, 'PrayerEngine should be attached to globalThis');

const testDate = new Date(2026, 11, 11, 10, 0, 0); // Dec 11, 2026

// 1. Valiyora, Kerala (KERALA_MWL, Shafi'i)
const valiyora = PE.calculateDailyTimes(testDate, {
  latitude: 11.0315,
  longitude: 75.9510,
  timezone: 'Asia/Kolkata',
  method: 'KERALA_MWL',
  asrSchool: 'SHAFII',
  iqamahOffsets: { fajr: 25, dhuhr: 15, asr: 15, maghrib: 7, isha: 15 }
});

const fajr = valiyora.prayers.fajr.adhan.getTime();
const sunrise = valiyora.sunrise.getTime();
const ishraq = valiyora.ishraq.getTime();
const dhuhr = valiyora.prayers.dhuhr.adhan.getTime();
const asr = valiyora.prayers.asr.adhan.getTime();
const maghrib = valiyora.prayers.maghrib.adhan.getTime();
const isha = valiyora.prayers.isha.adhan.getTime();

assert(fajr < sunrise, 'Fajr must be before Sunrise');
assert.strictEqual(ishraq - sunrise, 15 * 60000, 'Ishraq must be Sunrise + 15 mins');
assert(ishraq < dhuhr, 'Ishraq must be before Dhuhr');
assert(dhuhr < asr, 'Dhuhr must be before Asr');
assert(asr < maghrib, 'Asr must be before Maghrib');
assert(maghrib < isha, 'Maghrib must be before Isha');

assert.strictEqual(
  valiyora.prayers.fajr.iqamah.getTime() - fajr,
  25 * 60000,
  'Fajr Iqamah offset should be +25 mins'
);

// 2. Hanafi Asr > Shafi'i Asr
const hanafi = PE.calculateDailyTimes(testDate, {
  latitude: 11.0315,
  longitude: 75.9510,
  timezone: 'Asia/Kolkata',
  method: 'KERALA_MWL',
  asrSchool: 'HANAFI'
});
assert(hanafi.prayers.asr.adhan.getTime() > asr, 'Hanafi Asr must be later than Shafi\'i Asr');

// 3. Umm al-Qura Isha = Maghrib + 90 mins
const riyadh = PE.calculateDailyTimes(testDate, {
  latitude: 24.7136,
  longitude: 46.6753,
  timezone: 'Asia/Riyadh',
  method: 'UMM_AL_QURA',
  asrSchool: 'SHAFII'
});
assert.strictEqual(
  riyadh.prayers.isha.adhan.getTime() - riyadh.prayers.maghrib.adhan.getTime(),
  90 * 60000,
  'Umm al-Qura Isha must be 90 minutes after Maghrib'
);

// 4. Manual override check
const manual = PE.calculateDailyTimes(testDate, {
  latitude: 11.0315,
  longitude: 75.9510,
  timezone: 'Asia/Kolkata',
  method: 'KERALA_MWL',
  adhanOverrides: { fajr: '05:00' },
  iqamahOverrides: { fajr: '05:30' }
});
assert.strictEqual(PE.formatTime24h(manual.prayers.fajr.adhan), '05:00');
assert.strictEqual(PE.formatTime24h(manual.prayers.fajr.iqamah), '05:30');

// 5. Hijri Date offset check
const h0 = PE.getHijriDate(testDate, 0);
const h1 = PE.getHijriDate(testDate, 1);
const hNeg1 = PE.getHijriDate(testDate, -1);
assert(h0.en.length > 5, 'Hijri date should be populated');
assert.notStrictEqual(h0.en, h1.en, 'Hijri +1 offset should differ from 0');
assert.notStrictEqual(h0.en, hNeg1.en, 'Hijri -1 offset should differ from 0');

console.log('Valiyora (2026-12-11) Prayer Times:');
console.log('  Fajr   :', PE.formatTime12h(valiyora.prayers.fajr.adhan).full, '-> Iqamah:', PE.formatTime12h(valiyora.prayers.fajr.iqamah).full);
console.log('  Sunrise:', PE.formatTime12h(valiyora.sunrise).full, '| Ishraq:', PE.formatTime12h(valiyora.ishraq).full);
console.log('  Dhuhr  :', PE.formatTime12h(valiyora.prayers.dhuhr.adhan).full, '-> Iqamah:', PE.formatTime12h(valiyora.prayers.dhuhr.iqamah).full);
console.log('  Asr    :', PE.formatTime12h(valiyora.prayers.asr.adhan).full, '(Hanafi:', PE.formatTime12h(hanafi.prayers.asr.adhan).full + ')');
console.log('  Maghrib:', PE.formatTime12h(valiyora.prayers.maghrib.adhan).full);
console.log('  Isha   :', PE.formatTime12h(valiyora.prayers.isha.adhan).full);
console.log('  Hijri  :', h0.en, '(+1:', h1.en + ')');
console.log('ALL ENGINE TESTS PASSED!');
