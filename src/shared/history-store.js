(function (root) {
  'use strict';

  const HISTORY_KEY = 'ehReaderHistory';
  const MAX_HISTORY_ENTRIES = 1000;
  const MAX_TAGS_PER_ITEM = 100;
  const DAY_MS = 86400000;

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function makeDefaultData() {
    return {
      version: 1,
      items: {},
    };
  }

  function normalizeTagList(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of rawTags) {
      const t = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (t && !seen.has(t)) {
        seen.add(t);
        out.push(t);
        if (out.length >= MAX_TAGS_PER_ITEM) break;
      }
    }
    return out;
  }

  function evictExcessEntries(items) {
    const keys = Object.keys(items);
    if (keys.length <= MAX_HISTORY_ENTRIES) return;
    keys.sort((a, b) => (Number(items[a] && items[a].lastReadAt) || 0) - (Number(items[b] && items[b].lastReadAt) || 0));
    const excess = keys.length - MAX_HISTORY_ENTRIES;
    for (let i = 0; i < excess; i++) {
      delete items[keys[i]];
    }
  }

  function normalizeItem(gidKey, raw) {
    if (!raw || typeof raw !== 'object') return null;
    const gid = String(raw.gid || gidKey || '').trim();
    if (!gid) return null;

    const pages = Math.max(0, Math.floor(Number(raw.pages) || 0));
    let lastPage = Math.max(1, Math.floor(Number(raw.lastPage) || 1));
    if (pages > 0 && lastPage > pages) {
      lastPage = pages;
    }

    const now = Date.now();
    const lastReadAt = Number(raw.lastReadAt) || Number(raw.updatedAt) || now;
    const firstReadAt = Number(raw.firstReadAt) || Number(raw.addedAt) || lastReadAt;
    const readCount = Math.max(1, Math.floor(Number(raw.readCount) || 1));

    return {
      gid,
      token: String(raw.token || '').trim(),
      url: String(raw.url || '').trim(),
      title: String(raw.title || `Gallery ${gid}`).trim(),
      coverUrl: String(raw.coverUrl || '').trim(),
      siteCategory: String(raw.siteCategory || '').trim(),
      pages,
      tags: normalizeTagList(raw.tags),
      lastPage,
      firstReadAt,
      lastReadAt,
      readCount,
    };
  }

  function normalizeData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const items = {};
    const rawItems = src.items && typeof src.items === 'object' ? src.items : {};
    for (const key of Object.keys(rawItems)) {
      const item = normalizeItem(key, rawItems[key]);
      if (item) {
        items[item.gid] = item;
      }
    }
    evictExcessEntries(items);
    return {
      version: 1,
      items,
    };
  }

  function isCompleted(item) {
    return Boolean(item && Number(item.pages) > 0 && Number(item.lastPage) >= Number(item.pages));
  }

  function recordReadInData(data, meta, options) {
    const next = normalizeData(data);
    const m = meta && typeof meta === 'object' ? meta : {};
    const opts = options && typeof options === 'object' ? options : {};
    const gid = String(m.gid || '').trim();
    if (!gid) return { data: next, item: null };

    const existing = next.items[gid] || null;
    const base = existing || {};
    const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();

    const pages = Math.max(
      Math.floor(Number(opts.total) || 0),
      Math.floor(Number(m.pages) || 0),
      Math.floor(Number(base.pages) || 0)
    );

    let lastPage = Math.max(1, Math.floor(Number(opts.page) || Number(base.lastPage) || 1));
    if (pages > 0 && lastPage > pages) {
      lastPage = pages;
    }

    const incomingTags = Array.isArray(m.tags) && m.tags.length > 0 ? normalizeTagList(m.tags) : [];
    const existingTags = normalizeTagList(base.tags);
    const tags =
      incomingTags.length > 0 &&
      (existingTags.length === 0 ||
        incomingTags.length >= existingTags.length ||
        (existingTags.some((t) => !t.includes(':')) && incomingTags.some((t) => t.includes(':'))))
        ? incomingTags
        : existingTags;

    const item = {
      gid,
      token: String(m.token || base.token || '').trim(),
      url: String(m.url || base.url || '').trim(),
      title: String(m.title || base.title || `Gallery ${gid}`).trim(),
      coverUrl: String(m.coverUrl || base.coverUrl || '').trim(),
      siteCategory: String(m.siteCategory || base.siteCategory || '').trim(),
      pages,
      tags,
      lastPage,
      firstReadAt: Number(base.firstReadAt) || now,
      lastReadAt: now,
      readCount: existing ? Math.max(1, Number(existing.readCount) || 1) + (opts.incrementCount ? 1 : 0) : 1,
    };

    next.items[gid] = item;
    evictExcessEntries(next.items);
    return { data: next, item };
  }

  function removeHistoryInData(data, gid) {
    const next = normalizeData(data);
    const key = String(gid || '').trim();
    if (key && next.items[key]) {
      delete next.items[key];
    }
    return next;
  }

  function clearHistoryInData() {
    return makeDefaultData();
  }

  function getStartOfToday(now) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function filterHistory(items, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const list = Array.isArray(items) ? items : Object.values(items || {});
    const filter = String(opts.filter || 'all');
    const q = String(opts.search || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
    const todayStart = getStartOfToday(now);
    const weekStart = now - 7 * DAY_MS;
    const monthStart = now - 30 * DAY_MS;

    return list.filter((item) => {
      if (!item) return false;
      const readAt = Number(item.lastReadAt) || 0;

      if (filter === 'today' && readAt < todayStart) return false;
      else if (filter === 'week' && readAt < weekStart) return false;
      else if (filter === 'month' && readAt < monthStart) return false;
      else if (filter === 'reading' && isCompleted(item)) return false;
      else if (filter === 'completed' && !isCompleted(item)) return false;

      if (q) {
        const titleHit = String(item.title || '').toLowerCase().includes(q);
        const catHit = String(item.siteCategory || '').toLowerCase().includes(q);
        const tagHit = (item.tags || []).some((t) => String(t || '').toLowerCase().includes(q));
        if (!titleHit && !catHit && !tagHit) return false;
      }

      return true;
    });
  }

  function getFilterCounts(items, nowInput) {
    const list = Array.isArray(items) ? items : Object.values(items || {});
    const now = Number.isFinite(Number(nowInput)) ? Number(nowInput) : Date.now();
    const todayStart = getStartOfToday(now);
    const weekStart = now - 7 * DAY_MS;
    const monthStart = now - 30 * DAY_MS;

    const counts = {
      all: 0,
      today: 0,
      week: 0,
      month: 0,
      reading: 0,
      completed: 0,
    };

    for (const item of list) {
      if (!item) continue;
      counts.all++;
      const readAt = Number(item.lastReadAt) || 0;
      if (readAt >= todayStart) counts.today++;
      if (readAt >= weekStart) counts.week++;
      if (readAt >= monthStart) counts.month++;
      if (isCompleted(item)) counts.completed++;
      else counts.reading++;
    }
    return counts;
  }

  function formatRelativeTime(ts, nowInput) {
    const t = Number(ts);
    if (!Number.isFinite(t) || t <= 0) return '';
    const now = Number.isFinite(Number(nowInput)) ? Number(nowInput) : Date.now();
    const diff = now - t;

    if (diff < 60 * 1000) return '剛剛';
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / (60 * 1000))} 分鐘前`;
    if (diff < DAY_MS) return `${Math.floor(diff / (60 * 60 * 1000))} 小時前`;
    if (diff < 30 * DAY_MS) return `${Math.floor(diff / DAY_MS)} 天前`;

    const d = new Date(t);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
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
      chrome.storage.local.set(items, () => resolve());
    });
  }

  const localListeners = new Set();

  function notifyLocal(data) {
    for (const cb of localListeners) {
      try {
        cb(data);
      } catch {
        // ignore listener error
      }
    }
  }

  async function getData(adapter) {
    if (adapter && typeof adapter.get === 'function') {
      return normalizeData(await adapter.get());
    }
    const res = await storageGet([HISTORY_KEY]);
    return normalizeData(res[HISTORY_KEY]);
  }

  async function saveData(data, adapter) {
    const normalized = normalizeData(data);
    if (adapter && typeof adapter.set === 'function') {
      await adapter.set(normalized);
      notifyLocal(normalized);
      return normalized;
    }
    await storageSet({ [HISTORY_KEY]: normalized });
    notifyLocal(normalized);
    return normalized;
  }

  function onChange(callback) {
    if (typeof callback !== 'function') return () => {};
    localListeners.add(callback);
    let chromeUnsub = () => {};
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== 'local' || !changes[HISTORY_KEY]) return;
        callback(normalizeData(changes[HISTORY_KEY].newValue));
      };
      chrome.storage.onChanged.addListener(listener);
      chromeUnsub = () => chrome.storage.onChanged.removeListener(listener);
    }
    return () => {
      localListeners.delete(callback);
      chromeUnsub();
    };
  }

  async function recordRead(meta, options, adapter) {
    const data = await getData(adapter);
    const res = recordReadInData(data, meta, options);
    if (res.item) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function removeEntry(gid, adapter) {
    const data = await getData(adapter);
    const next = removeHistoryInData(data, gid);
    await saveData(next, adapter);
    if (!adapter && root.EHReader && root.EHReader.Storage && typeof root.EHReader.Storage.removeGalleryProgress === 'function') {
      await root.EHReader.Storage.removeGalleryProgress(gid);
    }
    return next;
  }

  async function clearAll(adapter) {
    const next = clearHistoryInData();
    await saveData(next, adapter);
    if (!adapter && root.EHReader && root.EHReader.Storage && typeof root.EHReader.Storage.clearAllProgress === 'function') {
      await root.EHReader.Storage.clearAllProgress();
    }
    return next;
  }

  const HistoryAPI = {
    HISTORY_KEY,
    MAX_HISTORY_ENTRIES,
    MAX_TAGS_PER_ITEM,
    makeDefaultData,
    normalizeTagList,
    normalizeData,
    isCompleted,
    recordReadInData,
    removeHistoryInData,
    clearHistoryInData,
    filterHistory,
    getFilterCounts,
    formatRelativeTime,
    getData,
    saveData,
    onChange,
    recordRead,
    removeEntry,
    clearAll,
  };

  root.EHReader = root.EHReader || {};
  root.EHReader.History = HistoryAPI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HistoryAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
