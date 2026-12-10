/**
 * Geolocation, City Presets, Reverse Geocoding, and Live Weather Synchronization
 * Supports browser GPS (navigator.geolocation), IP fallback (ipapi.co),
 * reverse geocoding (BigDataCloud), and Open-Meteo 15-minute live weather updates.
 */
(function (global) {
  'use strict';

  const CITY_PRESETS = [
    { id: 'valiyora', name: 'Valiyora, Kerala', latitude: 11.0315, longitude: 75.9510, timezone: 'Asia/Kolkata', method: 'KERALA_MWL' },
    { id: 'kochi', name: 'Kochi, Kerala', latitude: 9.9312, longitude: 76.2673, timezone: 'Asia/Kolkata', method: 'KERALA_MWL' },
    { id: 'kozhikode', name: 'Kozhikode, Kerala', latitude: 11.2588, longitude: 75.7804, timezone: 'Asia/Kolkata', method: 'KERALA_MWL' },
    { id: 'malappuram', name: 'Malappuram, Kerala', latitude: 11.0510, longitude: 76.0711, timezone: 'Asia/Kolkata', method: 'KERALA_MWL' },
    { id: 'thiruvananthapuram', name: 'Thiruvananthapuram, Kerala', latitude: 8.5241, longitude: 76.9366, timezone: 'Asia/Kolkata', method: 'KERALA_MWL' },
    { id: 'dubai', name: 'Dubai, UAE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai', method: 'UMM_AL_QURA' },
    { id: 'riyadh', name: 'Riyadh, Saudi Arabia', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh', method: 'UMM_AL_QURA' }
  ];

  const WEATHER_CACHE_KEY = 'masjid_weather_cache_v1';

  /**
   * Reverse geocode coordinates via BigDataCloud free client API.
   */
  async function reverseGeocode(lat, lon) {
    try {
      const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('Reverse geocode HTTP ' + res.status);
      const data = await res.json();
      const city = data.city || data.locality || data.principalSubdivision || '';
      const region = data.principalSubdivision || data.countryName || '';
      if (city && region && city.toUpperCase() !== region.toUpperCase()) {
        return `${city}, ${region}`.toUpperCase();
      }
      return (city || region || `${lat.toFixed(2)}, ${lon.toFixed(2)}`).toUpperCase();
    } catch (err) {
      return null;
    }
  }

  /**
   * Detect location via browser GPS first, falling back to ipapi.co IP geolocation.
   * Returns { latitude, longitude, cityLabel, badge: 'LIVE GPS' | 'LIVE IP' | 'LIVE', timezone }
   */
  async function detectLocation(preferGps = true) {
    if (preferGps && typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 7000,
            maximumAge: 300000
          });
        });
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        const city = await reverseGeocode(lat, lon);
        return {
          latitude: lat,
          longitude: lon,
          cityLabel: city || `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`,
          badge: 'LIVE GPS',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto'
        };
      } catch (gpsErr) {
        // Fall through to IP geolocation
      }
    }

    try {
      const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('ipapi HTTP ' + res.status);
      const data = await res.json();
      if (data.latitude && data.longitude) {
        const lat = Number(Number(data.latitude).toFixed(4));
        const lon = Number(Number(data.longitude).toFixed(4));
        const city = data.city || '';
        const region = data.region || data.country_name || '';
        const fallbackLabel = [city, region].filter(Boolean).join(', ').toUpperCase();
        const revCity = await reverseGeocode(lat, lon);
        return {
          latitude: lat,
          longitude: lon,
          cityLabel: revCity || fallbackLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
          badge: 'LIVE IP',
          timezone: data.timezone || 'auto'
        };
      }
    } catch (ipErr) {
      // Offline or blocked
    }

    return null;
  }

  /**
   * Map WMO weather interpretation code to short description.
   */
  function describeWeatherCode(code) {
    if (code === 0) return 'Clear Sky';
    if (code === 1 || code === 2) return 'Partly Cloudy';
    if (code === 3) return 'Overcast';
    if (code === 45 || code === 48) return 'Misty';
    if (code >= 51 && code <= 67) return 'Rain';
    if (code >= 71 && code <= 77) return 'Snow';
    if (code >= 80 && code <= 82) return 'Showers';
    if (code >= 95) return 'Thunderstorm';
    return 'Clear';
  }

  /**
   * Fetch live weather from Open-Meteo API with graceful offline cache fallback.
   */
  async function fetchWeather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('Open-Meteo HTTP ' + res.status);
      const data = await res.json();
      const current = data.current || {};
      const payload = {
        temperature: typeof current.temperature_2m === 'number' ? Math.round(current.temperature_2m) : null,
        weatherCode: current.weather_code ?? 0,
        condition: describeWeatherCode(current.weather_code ?? 0),
        isDayApi: current.is_day === 1,
        updatedAt: Date.now(),
        offline: false
      };
      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
      } catch (e) {}
      return payload;
    } catch (err) {
      try {
        const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
        if (cached && typeof cached.temperature === 'number') {
          return { ...cached, offline: true };
        }
      } catch (e) {}
      return {
        temperature: 28,
        weatherCode: 1,
        condition: 'Offline',
        isDayApi: true,
        updatedAt: Date.now(),
        offline: true
      };
    }
  }

  global.LocationWeather = {
    CITY_PRESETS,
    detectLocation,
    reverseGeocode,
    fetchWeather,
    describeWeatherCode
  };
})(typeof window !== 'undefined' ? window : globalThis);
