(function (root) {
  'use strict';

  const FAVORITES_KEY = 'ehReaderFavorites';
  const DEFAULT_CATEGORY_ID = 'default';
  const DEFAULT_CATEGORY_NAME = '預設收藏';

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function makeDefaultData() {
    return {
      version: 1,
      lastCategoryId: DEFAULT_CATEGORY_ID,
      categories: [{ id: DEFAULT_CATEGORY_ID, name: DEFAULT_CATEGORY_NAME, createdAt: 0 }],
      items: {},
    };
  }

  function generateCategoryId() {
    const rand = Math.random().toString(36).slice(2, 8);
    return `cat_${Date.now()}_${rand}`;
  }

  function sanitizeCategoryName(name) {
    return String(name || '').trim().slice(0, 60);
  }

  function normalizeItem(gidKey, raw, validCatIds) {
    if (!raw || typeof raw !== 'object') return null;
    const gid = String(raw.gid || gidKey || '').trim();
    if (!gid) return null;

    const rawCatIds = Array.isArray(raw.categoryIds) ? raw.categoryIds : [];
    const seen = new Set();
    const categoryIds = [];
    for (const id of rawCatIds) {
      const s = String(id || '').trim();
      if (s && validCatIds.has(s) && !seen.has(s)) {
        seen.add(s);
        categoryIds.push(s);
      }
    }
    if (categoryIds.length === 0) {
      categoryIds.push(DEFAULT_CATEGORY_ID);
    }

    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .slice(0, 20)
      : [];

    const now = Date.now();
    return {
      gid,
      token: String(raw.token || '').trim(),
      url: String(raw.url || '').trim(),
      title: String(raw.title || `Gallery ${gid}`).trim(),
      coverUrl: String(raw.coverUrl || '').trim(),
      siteCategory: String(raw.siteCategory || '').trim(),
      pages: Math.max(0, Math.floor(Number(raw.pages) || 0)),
      posted: String(raw.posted || '').trim(),
      tags,
      categoryIds,
      addedAt: Number(raw.addedAt) || now,
      updatedAt: Number(raw.updatedAt) || now,
    };
  }

  function normalizeData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const categories = [];
    const seenIds = new Set();
    let hasDefault = false;

    const rawCats = Array.isArray(src.categories) ? src.categories : [];
    for (const cat of rawCats) {
      if (!cat || typeof cat !== 'object') continue;
      const id = String(cat.id || '').trim();
      const name = sanitizeCategoryName(cat.name);
      if (!id || !name || seenIds.has(id)) continue;
      seenIds.add(id);
      if (id === DEFAULT_CATEGORY_ID) hasDefault = true;
      categories.push({
        id,
        name,
        createdAt: Number(cat.createdAt) || 0,
      });
    }

    if (!hasDefault) {
      categories.unshift({
        id: DEFAULT_CATEGORY_ID,
        name: DEFAULT_CATEGORY_NAME,
        createdAt: 0,
      });
      seenIds.add(DEFAULT_CATEGORY_ID);
    }

    const items = {};
    const rawItems = src.items && typeof src.items === 'object' ? src.items : {};
    for (const key of Object.keys(rawItems)) {
      const item = normalizeItem(key, rawItems[key], seenIds);
      if (item) {
        items[item.gid] = item;
      }
    }

    const lastCat = String(src.lastCategoryId || '').trim();
    const lastCategoryId = seenIds.has(lastCat) ? lastCat : DEFAULT_CATEGORY_ID;

    return {
      version: 1,
      lastCategoryId,
      categories,
      items,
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
      chrome.storage.local.set(items, () => resolve());
    });
  }

  // Local in-memory subscribers so same-frame UI updates work even without chrome.storage events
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
    const res = await storageGet([FAVORITES_KEY]);
    return normalizeData(res[FAVORITES_KEY]);
  }

  async function saveData(data, adapter) {
    const normalized = normalizeData(data);
    if (adapter && typeof adapter.set === 'function') {
      await adapter.set(normalized);
      notifyLocal(normalized);
      return normalized;
    }
    await storageSet({ [FAVORITES_KEY]: normalized });
    notifyLocal(normalized);
    return normalized;
  }

  function onChange(callback) {
    if (typeof callback !== 'function') return () => {};
    localListeners.add(callback);
    let chromeUnsub = () => {};
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== 'local' || !changes[FAVORITES_KEY]) return;
        callback(normalizeData(changes[FAVORITES_KEY].newValue));
      };
      chrome.storage.onChanged.addListener(listener);
      chromeUnsub = () => chrome.storage.onChanged.removeListener(listener);
    }
    return () => {
      localListeners.delete(callback);
      chromeUnsub();
    };
  }

  function mergeMeta(existing, meta) {
    const now = Date.now();
    const base = existing || {};
    const m = meta || {};
    return {
      gid: String(m.gid || base.gid || '').trim(),
      token: String(m.token || base.token || '').trim(),
      url: String(m.url || base.url || '').trim(),
      title: String(m.title || base.title || '').trim(),
      coverUrl: String(m.coverUrl || base.coverUrl || '').trim(),
      siteCategory: String(m.siteCategory || base.siteCategory || '').trim(),
      pages: Math.max(Number(m.pages) || 0, Number(base.pages) || 0),
      posted: String(m.posted || base.posted || '').trim(),
      tags: Array.isArray(m.tags) && m.tags.length > 0 ? m.tags.slice(0, 20) : Array.isArray(base.tags) ? base.tags : [],
      addedAt: base.addedAt || now,
      updatedAt: now,
    };
  }

  // Pure state transformations (easy to unit test)
  function quickAddInData(data, meta) {
    const next = normalizeData(data);
    const gid = String((meta && meta.gid) || '').trim();
    if (!gid) return { data: next, item: null, added: false };

    if (next.items[gid]) {
      return { data: next, item: next.items[gid], added: false };
    }

    const catId = next.categories.some((c) => c.id === next.lastCategoryId)
      ? next.lastCategoryId
      : DEFAULT_CATEGORY_ID;
    const item = {
      ...mergeMeta(null, meta),
      categoryIds: [catId],
    };
    next.items[gid] = item;
    return { data: next, item, added: true };
  }

  function setItemCategoriesInData(data, meta, categoryIds) {
    const next = normalizeData(data);
    const gid = String((meta && meta.gid) || '').trim();
    if (!gid) return { data: next, item: null };

    const validIds = new Set(next.categories.map((c) => c.id));
    const filtered = [];
    const seen = new Set();
    for (const id of Array.isArray(categoryIds) ? categoryIds : []) {
      const s = String(id || '').trim();
      if (s && validIds.has(s) && !seen.has(s)) {
        seen.add(s);
        filtered.push(s);
      }
    }

    if (filtered.length === 0) {
      delete next.items[gid];
      return { data: next, item: null };
    }

    const item = {
      ...mergeMeta(next.items[gid], meta),
      categoryIds: filtered,
    };
    next.items[gid] = item;
    next.lastCategoryId = filtered[filtered.length - 1];
    return { data: next, item };
  }

  function removeFavoriteInData(data, gid) {
    const next = normalizeData(data);
    const key = String(gid || '').trim();
    if (key && next.items[key]) {
      delete next.items[key];
    }
    return next;
  }

  function createCategoryInData(data, name) {
    const next = normalizeData(data);
    const clean = sanitizeCategoryName(name);
    if (!clean) return { data: next, category: null, error: '請輸入分類名稱' };

    const existing = next.categories.find((c) => c.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      return { data: next, category: existing, existed: true };
    }

    const category = {
      id: generateCategoryId(),
      name: clean,
      createdAt: Date.now(),
    };
    next.categories.push(category);
    return { data: next, category, existed: false };
  }

  function renameCategoryInData(data, id, newName) {
    const next = normalizeData(data);
    const targetId = String(id || '').trim();
    const clean = sanitizeCategoryName(newName);
    if (!clean) return { data: next, category: null, error: '分類名稱不能為空' };

    const cat = next.categories.find((c) => c.id === targetId);
    if (!cat) return { data: next, category: null, error: '找不到分類' };

    const dup = next.categories.find(
      (c) => c.id !== targetId && c.name.toLowerCase() === clean.toLowerCase()
    );
    if (dup) return { data: next, category: null, error: '分類名稱已存在' };

    cat.name = clean;
    return { data: next, category: cat };
  }

  function deleteCategoryInData(data, id) {
    const next = normalizeData(data);
    const targetId = String(id || '').trim();
    if (!targetId || targetId === DEFAULT_CATEGORY_ID) {
      return { data: next, deleted: false, error: '無法刪除預設分類' };
    }

    const idx = next.categories.findIndex((c) => c.id === targetId);
    if (idx === -1) {
      return { data: next, deleted: false, error: '找不到分類' };
    }

    next.categories.splice(idx, 1);
    for (const gid of Object.keys(next.items)) {
      const item = next.items[gid];
      const remaining = item.categoryIds.filter((cid) => cid !== targetId);
      item.categoryIds = remaining.length > 0 ? remaining : [DEFAULT_CATEGORY_ID];
      item.updatedAt = Date.now();
    }
    if (next.lastCategoryId === targetId) {
      next.lastCategoryId = DEFAULT_CATEGORY_ID;
    }
    return { data: next, deleted: true };
  }

  function exportJson(data) {
    return JSON.stringify(normalizeData(data), null, 2);
  }

  function mergeImportedJson(currentData, jsonStr) {
    let parsed;
    try {
      parsed = JSON.parse(String(jsonStr || ''));
    } catch {
      throw new Error('JSON 格式無效');
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('備份檔案內容無效');
    }

    const next = normalizeData(currentData);
    const idMap = new Map();
    let addedCategories = 0;

    const rawCats = Array.isArray(parsed.categories) ? parsed.categories : [];
    for (const cat of rawCats) {
      if (!cat || typeof cat !== 'object') continue;
      const oldId = String(cat.id || '').trim();
      const name = sanitizeCategoryName(cat.name);
      if (!oldId || !name) continue;
      if (oldId === DEFAULT_CATEGORY_ID) {
        idMap.set(oldId, DEFAULT_CATEGORY_ID);
        continue;
      }
      const existing = next.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        idMap.set(oldId, existing.id);
      } else {
        const newCat = {
          id: generateCategoryId(),
          name,
          createdAt: Number(cat.createdAt) || Date.now(),
        };
        next.categories.push(newCat);
        idMap.set(oldId, newCat.id);
        addedCategories++;
      }
    }

    const validIds = new Set(next.categories.map((c) => c.id));
    const rawItems = parsed.items && typeof parsed.items === 'object' ? parsed.items : {};
    let addedItems = 0;
    let updatedItems = 0;

    for (const key of Object.keys(rawItems)) {
      const incoming = rawItems[key];
      if (!incoming || typeof incoming !== 'object') continue;
      const gid = String(incoming.gid || key || '').trim();
      if (!gid) continue;

      const mappedCats = [];
      const rawCatIds = Array.isArray(incoming.categoryIds) ? incoming.categoryIds : [];
      for (const cid of rawCatIds) {
        const mapped = idMap.get(String(cid || '').trim()) || (validIds.has(String(cid || '').trim()) ? String(cid).trim() : null);
        if (mapped && validIds.has(mapped) && !mappedCats.includes(mapped)) {
          mappedCats.push(mapped);
        }
      }
      if (mappedCats.length === 0) mappedCats.push(DEFAULT_CATEGORY_ID);

      const existing = next.items[gid];
      if (!existing) {
        const normalized = normalizeItem(gid, { ...incoming, gid, categoryIds: mappedCats }, validIds);
        if (normalized) {
          next.items[gid] = normalized;
          addedItems++;
        }
      } else {
        const mergedCats = [...existing.categoryIds];
        for (const cid of mappedCats) {
          if (!mergedCats.includes(cid)) mergedCats.push(cid);
        }
        next.items[gid] = {
          ...mergeMeta(existing, incoming),
          categoryIds: mergedCats,
          addedAt: Math.min(existing.addedAt || Date.now(), Number(incoming.addedAt) || Date.now()),
        };
        updatedItems++;
      }
    }

    return {
      data: next,
      addedItems,
      updatedItems,
      addedCategories,
    };
  }

  // Async convenience API using chrome.storage.local
  async function quickAddFavorite(meta, adapter) {
    const data = await getData(adapter);
    const res = quickAddInData(data, meta);
    if (res.added) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function setItemCategories(meta, categoryIds, adapter) {
    const data = await getData(adapter);
    const res = setItemCategoriesInData(data, meta, categoryIds);
    await saveData(res.data, adapter);
    return res;
  }

  async function removeFavorite(gid, adapter) {
    const data = await getData(adapter);
    const next = removeFavoriteInData(data, gid);
    await saveData(next, adapter);
    return next;
  }

  async function createCategory(name, adapter) {
    const data = await getData(adapter);
    const res = createCategoryInData(data, name);
    if (!res.error && !res.existed) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function renameCategory(id, newName, adapter) {
    const data = await getData(adapter);
    const res = renameCategoryInData(data, id, newName);
    if (!res.error) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function deleteCategory(id, adapter) {
    const data = await getData(adapter);
    const res = deleteCategoryInData(data, id);
    if (res.deleted) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  const FavoritesAPI = {
    FAVORITES_KEY,
    DEFAULT_CATEGORY_ID,
    DEFAULT_CATEGORY_NAME,
    makeDefaultData,
    normalizeData,
    getData,
    saveData,
    onChange,
    quickAddInData,
    setItemCategoriesInData,
    removeFavoriteInData,
    createCategoryInData,
    renameCategoryInData,
    deleteCategoryInData,
    quickAddFavorite,
    setItemCategories,
    removeFavorite,
    createCategory,
    renameCategory,
    deleteCategory,
    exportJson,
    mergeImportedJson,
  };

  root.EHReader = root.EHReader || {};
  root.EHReader.Favorites = FavoritesAPI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FavoritesAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
