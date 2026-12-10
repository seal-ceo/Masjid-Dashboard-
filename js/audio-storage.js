/**
 * Adhan Audio Storage (IndexedDB) & Web Audio Chime Fallback
 * Persists custom .mp3/.wav audio files locally in IndexedDB so large files survive restarts,
 * and provides a serene harmonic chime via Web Audio API when no custom file is set.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'MasjidAudioDB';
  const STORE_NAME = 'audioFiles';
  const ADHAN_KEY = 'customAdhan';

  let activeAudioEl = null;
  let activeAudioCtx = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveCustomAudio(file) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record = {
        name: file.name,
        type: file.type,
        size: file.size,
        blob: file
      };
      const req = store.put(record, ADHAN_KEY);
      req.onsuccess = () => resolve({ name: file.name, size: file.size });
      req.onerror = () => reject(req.error);
    });
  }

  async function getCustomAudio() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(ADHAN_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      return null;
    }
  }

  async function clearCustomAudio() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(ADHAN_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {}
  }

  /**
   * Gentle melodic Web Audio API Masjid chime fallback.
   */
  function playChimeFallback() {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      stopAudio();
      const ctx = new AudioCtx();
      activeAudioCtx = ctx;

      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      const now = ctx.currentTime;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.35);

        gain.gain.setValueAtTime(0.001, now + idx * 0.35);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.35 + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.35 + 2.2);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.35);
        osc.stop(now + idx * 0.35 + 2.3);
      });
    } catch (e) {
      // Autoplay or audio device unavailable
    }
  }

  /**
   * Play custom Adhan audio if configured, otherwise play chime fallback.
   */
  async function playAdhanAudio() {
    stopAudio();
    try {
      const record = await getCustomAudio();
      if (record && record.blob) {
        const url = URL.createObjectURL(record.blob);
        const audio = new Audio(url);
        activeAudioEl = audio;
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
        return { source: 'custom', name: record.name };
      }
    } catch (e) {
      // Fall back to chime if custom audio fails or autoplay is blocked
    }
    playChimeFallback();
    return { source: 'chime', name: 'Built-in Masjid Chime' };
  }

  function stopAudio() {
    if (activeAudioEl) {
      try {
        activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      } catch (e) {}
      activeAudioEl = null;
    }
    if (activeAudioCtx) {
      try {
        activeAudioCtx.close();
      } catch (e) {}
      activeAudioCtx = null;
    }
  }

  global.AudioStorage = {
    saveCustomAudio,
    getCustomAudio,
    clearCustomAudio,
    playAdhanAudio,
    playChimeFallback,
    stopAudio
  };
})(typeof window !== 'undefined' ? window : globalThis);
