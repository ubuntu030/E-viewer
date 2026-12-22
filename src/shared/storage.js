(function (root) {
  'use strict';

  const SETTINGS_KEY = 'ehReaderSettings';
  const PROGRESS_KEY = 'ehReaderProgress';
  const MAX_PROGRESS_ENTRIES = 1000;

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    readingMode: 'vertical', // 'vertical' | 'horizontal'
    horizontalDirection: 'ltr', // 'ltr' | 'rtl'
    fitMode: 'fit-width', // 'fit-width' | 'fit-height' | 'original'
    zoom: 100, // 50..200
    pageGap: 0, // 0..48
    verticalScrollStep: 39, // 10..100 (% of viewport height)
    horizontalScrollStep: 39, // 10..100 (% of viewport height)
    sidebarWidth: 220, // 140..420
    sidebarCollapsed: false,
    toolbarHidden: false,
    homeEnhanced: true,
    homeInfiniteScroll: true,
    homeCardSize: 'medium', // 'medium' | 'large'
    homeScrollStep: 40, // 10..150 (% of window height)
    homeFastScrollStep: 100, // 30..300 (% of window height)
    homeFloatingScrollBtn: true,
    favoritesHoverTags: true,
    favoritesFullscreen: true,
    favoritesCardSize: 'medium', // 'small' | 'medium' | 'large'
  });

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const readingMode = src.readingMode === 'horizontal' ? 'horizontal' : 'vertical';
    const horizontalDirection = src.horizontalDirection === 'rtl' ? 'rtl' : 'ltr';
    const fitMode =
      src.fitMode === 'fit-height' || src.fitMode === 'original' || src.fitMode === 'fit-width'
        ? src.fitMode
        : readingMode === 'horizontal'
          ? 'fit-height'
          : 'fit-width';

    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
      readingMode,
      horizontalDirection,
      fitMode,
      zoom: clampNumber(src.zoom, 50, 200, DEFAULT_SETTINGS.zoom),
      pageGap: clampNumber(src.pageGap, 0, 48, DEFAULT_SETTINGS.pageGap),
      verticalScrollStep: clampNumber(src.verticalScrollStep, 10, 100, DEFAULT_SETTINGS.verticalScrollStep),
      horizontalScrollStep: clampNumber(src.horizontalScrollStep, 10, 100, DEFAULT_SETTINGS.horizontalScrollStep),
      sidebarWidth: clampNumber(src.sidebarWidth, 140, 420, DEFAULT_SETTINGS.sidebarWidth),
      sidebarCollapsed:
        typeof src.sidebarCollapsed === 'boolean'
          ? src.sidebarCollapsed
          : DEFAULT_SETTINGS.sidebarCollapsed,
      toolbarHidden:
        typeof src.toolbarHidden === 'boolean'
          ? src.toolbarHidden
          : DEFAULT_SETTINGS.toolbarHidden,
      homeEnhanced:
        typeof src.homeEnhanced === 'boolean'
          ? src.homeEnhanced
          : DEFAULT_SETTINGS.homeEnhanced,
      homeInfiniteScroll:
        typeof src.homeInfiniteScroll === 'boolean'
          ? src.homeInfiniteScroll
          : DEFAULT_SETTINGS.homeInfiniteScroll,
      homeCardSize: src.homeCardSize === 'large' ? 'large' : 'medium',
      homeScrollStep: clampNumber(src.homeScrollStep, 10, 150, DEFAULT_SETTINGS.homeScrollStep),
      homeFastScrollStep: clampNumber(src.homeFastScrollStep, 30, 300, DEFAULT_SETTINGS.homeFastScrollStep),
      homeFloatingScrollBtn:
        typeof src.homeFloatingScrollBtn === 'boolean'
          ? src.homeFloatingScrollBtn
          : DEFAULT_SETTINGS.homeFloatingScrollBtn,
      favoritesHoverTags:
        typeof src.favoritesHoverTags === 'boolean'
          ? src.favoritesHoverTags
          : DEFAULT_SETTINGS.favoritesHoverTags,
      favoritesFullscreen:
        typeof src.favoritesFullscreen === 'boolean'
          ? src.favoritesFullscreen
          : DEFAULT_SETTINGS.favoritesFullscreen,
      favoritesCardSize:
        src.favoritesCardSize === 'small' || src.favoritesCardSize === 'large'
          ? src.favoritesCardSize
          : 'medium',
    };
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (!hasChromeStorage()) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve({});
          return;
        }
        resolve(result || {});
      });
    });
  }

  function storageSet(items) {
    return new Promise((resolve) => {
      if (!hasChromeStorage()) {
        resolve();
        return;
      }
      chrome.storage.local.set(items, () => {
        resolve();
      });
    });
  }

  async function getSettings() {
    const data = await storageGet([SETTINGS_KEY]);
    return normalizeSettings(data[SETTINGS_KEY]);
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const next = normalizeSettings({ ...current, ...(partial || {}) });
    await storageSet({ [SETTINGS_KEY]: next });
    return next;
  }

  async function getAllProgress() {
    const data = await storageGet([PROGRESS_KEY]);
    const map = data[PROGRESS_KEY];
    return map && typeof map === 'object' ? map : {};
  }

  async function getGalleryProgress(gid) {
    if (!gid) return null;
    const map = await getAllProgress();
    const entry = map[String(gid)];
    if (!entry || typeof entry !== 'object') return null;
    const page = Number(entry.page);
    const total = Number(entry.total);
    if (!Number.isFinite(page) || page < 1) return null;
    return {
      page: Math.floor(page),
      total: Number.isFinite(total) && total > 0 ? Math.floor(total) : 0,
      updatedAt: Number(entry.updatedAt) || 0,
    };
  }

  async function saveGalleryProgress(gid, page, total) {
    if (!gid) return;
    const cleanPage = Math.floor(Number(page));
    if (!Number.isFinite(cleanPage) || cleanPage < 1) return;
    const cleanTotal = Math.max(0, Math.floor(Number(total) || 0));

    const map = { ...(await getAllProgress()) };
    map[String(gid)] = {
      page: cleanPage,
      total: cleanTotal,
      updatedAt: Date.now(),
    };

    const keys = Object.keys(map);
    if (keys.length > MAX_PROGRESS_ENTRIES) {
      keys.sort((a, b) => (Number(map[a]?.updatedAt) || 0) - (Number(map[b]?.updatedAt) || 0));
      const excess = keys.length - MAX_PROGRESS_ENTRIES;
      for (let i = 0; i < excess; i++) {
        delete map[keys[i]];
      }
    }

    await storageSet({ [PROGRESS_KEY]: map });
  }

  async function getProgressCount() {
    const map = await getAllProgress();
    return Object.keys(map).length;
  }

  async function removeGalleryProgress(gid) {
    if (!gid) return;
    const key = String(gid);
    const map = { ...(await getAllProgress()) };
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      delete map[key];
      await storageSet({ [PROGRESS_KEY]: map });
    }
  }

  async function clearAllProgress() {
    await storageSet({ [PROGRESS_KEY]: {} });
  }

  function onSettingsChanged(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const listener = (changes, areaName) => {
      if (areaName !== 'local' || !changes[SETTINGS_KEY]) return;
      callback(normalizeSettings(changes[SETTINGS_KEY].newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const StorageAPI = {
    SETTINGS_KEY,
    PROGRESS_KEY,
    MAX_PROGRESS_ENTRIES,
    DEFAULT_SETTINGS,
    normalizeSettings,
    getSettings,
    saveSettings,
    getGalleryProgress,
    saveGalleryProgress,
    getProgressCount,
    removeGalleryProgress,
    clearAllProgress,
    onSettingsChanged,
  };

  root.EHReader = root.EHReader || {};
  root.EHReader.Storage = StorageAPI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StorageAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
