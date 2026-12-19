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

  const MAX_TAGS_PER_ITEM = 100;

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

    const tags = normalizeTagList(raw.tags);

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
      tags:
        Array.isArray(m.tags) && m.tags.length > 0
          ? normalizeTagList(m.tags)
          : normalizeTagList(base.tags),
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

  function bulkMoveItemsInData(data, gids, targetCatId, fromCatId) {
    const next = normalizeData(data);
    const target = String(targetCatId || '').trim();
    const validIds = new Set(next.categories.map((c) => c.id));
    if (!target || !validIds.has(target)) {
      return { data: next, movedCount: 0, error: '找不到目標分類' };
    }

    const from = String(fromCatId || '').trim();
    const uniqueGids = Array.from(new Set((Array.isArray(gids) ? gids : []).map((g) => String(g || '').trim()).filter(Boolean)));
    const now = Date.now();
    let movedCount = 0;

    for (const gid of uniqueGids) {
      const item = next.items[gid];
      if (!item) continue;

      let nextCats;
      if (from && from !== 'all') {
        nextCats = item.categoryIds.filter((cid) => cid !== from);
        if (!nextCats.includes(target)) nextCats.push(target);
      } else {
        nextCats = [target];
      }
      item.categoryIds = nextCats;
      item.updatedAt = now;
      movedCount++;
    }

    if (movedCount > 0) {
      next.lastCategoryId = target;
    }
    return { data: next, movedCount };
  }

  function bulkAddItemsToCategoryInData(data, gids, targetCatId) {
    const next = normalizeData(data);
    const target = String(targetCatId || '').trim();
    const validIds = new Set(next.categories.map((c) => c.id));
    if (!target || !validIds.has(target)) {
      return { data: next, updatedCount: 0, error: '找不到目標分類' };
    }

    const uniqueGids = Array.from(new Set((Array.isArray(gids) ? gids : []).map((g) => String(g || '').trim()).filter(Boolean)));
    const now = Date.now();
    let updatedCount = 0;

    for (const gid of uniqueGids) {
      const item = next.items[gid];
      if (!item) continue;
      if (!item.categoryIds.includes(target)) {
        item.categoryIds.push(target);
        item.updatedAt = now;
        updatedCount++;
      }
    }

    if (uniqueGids.length > 0) {
      next.lastCategoryId = target;
    }
    return { data: next, updatedCount };
  }

  function bulkRemoveFavoritesInData(data, gids) {
    const next = normalizeData(data);
    const uniqueGids = Array.from(new Set((Array.isArray(gids) ? gids : []).map((g) => String(g || '').trim()).filter(Boolean)));
    let removedCount = 0;
    for (const gid of uniqueGids) {
      if (next.items[gid]) {
        delete next.items[gid];
        removedCount++;
      }
    }
    return { data: next, removedCount };
  }

  function updateItemTagsInData(data, gid, tags) {
    const next = normalizeData(data);
    const key = String(gid || '').trim();
    const item = next.items[key];
    if (!item) return { data: next, updated: false };

    const normalizedTags = normalizeTagList(tags);
    const prevKey = (item.tags || []).join('|');
    const nextKey = normalizedTags.join('|');
    if (prevKey === nextKey) return { data: next, updated: false };

    item.tags = normalizedTags;
    item.updatedAt = Date.now();
    return { data: next, updated: true };
  }

  function splitTagNamespace(tag) {
    const clean = String(tag || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const colonIdx = clean.indexOf(':');
    if (colonIdx > 0) {
      return {
        namespace: clean.slice(0, colonIdx).trim(),
        name: clean.slice(colonIdx + 1).trim(),
      };
    }
    return { namespace: 'other', name: clean };
  }

  function itemMatchesTag(item, rawTag) {
    const target = String(rawTag || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!target || !item || !Array.isArray(item.tags)) return false;
    const hasNs = target.includes(':');
    for (const t of item.tags) {
      const normalized = String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!normalized) continue;
      if (normalized === target) return true;
      if (!hasNs && normalized.endsWith(`:${target}`)) return true;
    }
    return false;
  }

  function filterFavorites(items, options) {
    const opts = options || {};
    const list = Array.isArray(items) ? items : Object.values(items || {});
    const categoryId = String(opts.categoryId || 'all');
    const q = String(opts.search || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const includeTags = Array.isArray(opts.includeTags)
      ? opts.includeTags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const excludeTags = Array.isArray(opts.excludeTags)
      ? opts.excludeTags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const tagMatchMode = opts.tagMatchMode === 'or' ? 'or' : 'and';

    return list.filter((item) => {
      if (!item) return false;
      if (categoryId !== 'all' && !item.categoryIds.includes(categoryId)) return false;

      if (q) {
        const titleHit = String(item.title || '').toLowerCase().includes(q);
        const catHit = String(item.siteCategory || '').toLowerCase().includes(q);
        const tagHit = (item.tags || []).some((t) => String(t || '').toLowerCase().includes(q));
        if (!titleHit && !catHit && !tagHit) return false;
      }

      if (excludeTags.length > 0) {
        for (const ex of excludeTags) {
          if (itemMatchesTag(item, ex)) return false;
        }
      }

      if (includeTags.length > 0) {
        if (tagMatchMode === 'or') {
          if (!includeTags.some((inc) => itemMatchesTag(item, inc))) return false;
        } else {
          if (!includeTags.every((inc) => itemMatchesTag(item, inc))) return false;
        }
      }

      return true;
    });
  }

  function collectTagFacets(items) {
    const list = Array.isArray(items) ? items : Object.values(items || {});
    const tagCounts = new Map();
    const nsMap = new Map();

    for (const item of list) {
      if (!item || !Array.isArray(item.tags)) continue;
      const seenInItem = new Set();
      for (const raw of item.tags) {
        const tag = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!tag || seenInItem.has(tag)) continue;
        seenInItem.add(tag);
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      }
    }

    const allTags = [];
    for (const [tag, count] of tagCounts.entries()) {
      const { namespace, name } = splitTagNamespace(tag);
      const entry = { tag, namespace, label: name || tag, count };
      allTags.push(entry);
      if (!nsMap.has(namespace)) {
        nsMap.set(namespace, { name: namespace, totalCount: 0, tags: [] });
      }
      const bucket = nsMap.get(namespace);
      bucket.totalCount += count;
      bucket.tags.push(entry);
    }

    allTags.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    const namespaces = Array.from(nsMap.values()).map((bucket) => {
      bucket.tags.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      return bucket;
    });
    const preferredOrder = ['parody', 'character', 'female', 'male', 'artist', 'group', 'language', 'reclass', 'mixed', 'other'];
    namespaces.sort((a, b) => {
      const ia = preferredOrder.indexOf(a.name);
      const ib = preferredOrder.indexOf(b.name);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.totalCount - a.totalCount || a.name.localeCompare(b.name);
    });

    return { namespaces, allTags };
  }

  async function bulkMoveItems(gids, targetCatId, fromCatId, adapter) {
    const data = await getData(adapter);
    const res = bulkMoveItemsInData(data, gids, targetCatId, fromCatId);
    if (!res.error && res.movedCount > 0) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function bulkAddItemsToCategory(gids, targetCatId, adapter) {
    const data = await getData(adapter);
    const res = bulkAddItemsToCategoryInData(data, gids, targetCatId);
    if (!res.error) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function bulkRemoveFavorites(gids, adapter) {
    const data = await getData(adapter);
    const res = bulkRemoveFavoritesInData(data, gids);
    if (res.removedCount > 0) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  async function updateItemTags(gid, tags, adapter) {
    const data = await getData(adapter);
    const res = updateItemTagsInData(data, gid, tags);
    if (res.updated) {
      await saveData(res.data, adapter);
    }
    return res;
  }

  const FavoritesAPI = {
    FAVORITES_KEY,
    DEFAULT_CATEGORY_ID,
    DEFAULT_CATEGORY_NAME,
    MAX_TAGS_PER_ITEM,
    normalizeTagList,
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
    bulkMoveItemsInData,
    bulkAddItemsToCategoryInData,
    bulkRemoveFavoritesInData,
    updateItemTagsInData,
    splitTagNamespace,
    itemMatchesTag,
    filterFavorites,
    collectTagFacets,
    quickAddFavorite,
    setItemCategories,
    removeFavorite,
    createCategory,
    renameCategory,
    deleteCategory,
    bulkMoveItems,
    bulkAddItemsToCategory,
    bulkRemoveFavorites,
    updateItemTags,
    exportJson,
    mergeImportedJson,
  };

  root.EHReader = root.EHReader || {};
  root.EHReader.Favorites = FavoritesAPI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FavoritesAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
