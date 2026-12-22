'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Storage = require('../src/shared/storage');
const History = require('../src/shared/history-store');

test('Storage bumps MAX_PROGRESS_ENTRIES to 1000 and exports removeGalleryProgress', () => {
  assert.equal(Storage.MAX_PROGRESS_ENTRIES, 1000);
  assert.equal(typeof Storage.removeGalleryProgress, 'function');
});

test('normalizeData normalizes items, tags, clamps lastPage, and evicts oldest over 1000 entries', () => {
  const rawItems = {};
  for (let i = 1; i <= 1005; i++) {
    rawItems[String(i)] = {
      gid: String(i),
      title: `Comic ${i}`,
      pages: 20,
      lastPage: 99,
      tags: ['  Artist:Foo  ', 'artist:foo', 'female:glasses'],
      lastReadAt: i * 1000,
    };
  }

  const normalized = History.normalizeData({ items: rawItems });
  const keys = Object.keys(normalized.items);
  assert.equal(keys.length, 1000);
  assert.equal(normalized.items['1'], undefined);
  assert.equal(normalized.items['5'], undefined);
  assert.ok(normalized.items['6']);
  assert.ok(normalized.items['1005']);
  assert.equal(normalized.items['1005'].lastPage, 20);
  assert.deepEqual(normalized.items['1005'].tags, ['artist:foo', 'female:glasses']);
});

test('recordReadInData handles creation, progress update, readCount increment, metadata enrichment, and eviction', () => {
  const base = History.makeDefaultData();

  // First open from /s/* with partial metadata
  const r1 = History.recordReadInData(
    base,
    { gid: '555', token: 'abc', url: 'https://exhentai.org/g/555/abc/', title: 'Partial Title' },
    { page: 3, total: 40, incrementCount: true, now: 10000 }
  );
  assert.equal(r1.item.readCount, 1);
  assert.equal(r1.item.lastPage, 3);
  assert.equal(r1.item.pages, 40);
  assert.equal(r1.item.firstReadAt, 10000);
  assert.equal(r1.item.lastReadAt, 10000);
  assert.equal(r1.item.coverUrl, '');

  // Lazy metadata enrichment (should not increment readCount)
  const r2 = History.recordReadInData(
    r1.data,
    {
      gid: '555',
      title: 'Full Title',
      coverUrl: 'https://s.exhentai.org/cover.webp',
      siteCategory: 'Doujinshi',
      tags: ['parody:test', 'language:chinese'],
    },
    { page: 3, total: 40, incrementCount: false, now: 11000 }
  );
  assert.equal(r2.item.readCount, 1);
  assert.equal(r2.item.title, 'Full Title');
  assert.equal(r2.item.coverUrl, 'https://s.exhentai.org/cover.webp');
  assert.equal(r2.item.siteCategory, 'Doujinshi');
  assert.deepEqual(r2.item.tags, ['parody:test', 'language:chinese']);
  assert.equal(r2.item.firstReadAt, 10000);
  assert.equal(r2.item.lastReadAt, 11000);

  // Page flip with empty metadata preserves existing cover/tags and updates lastPage
  const r3 = History.recordReadInData(
    r2.data,
    { gid: '555', coverUrl: '', tags: [] },
    { page: 18, total: 40, incrementCount: false, now: 12000 }
  );
  assert.equal(r3.item.readCount, 1);
  assert.equal(r3.item.lastPage, 18);
  assert.equal(r3.item.coverUrl, 'https://s.exhentai.org/cover.webp');
  assert.deepEqual(r3.item.tags, ['parody:test', 'language:chinese']);

  // Reopen reader increments readCount
  const r4 = History.recordReadInData(
    r3.data,
    { gid: '555' },
    { page: 40, total: 40, incrementCount: true, now: 15000 }
  );
  assert.equal(r4.item.readCount, 2);
  assert.equal(r4.item.lastPage, 40);
  assert.equal(History.isCompleted(r4.item), true);

  // Eviction when adding beyond MAX_HISTORY_ENTRIES
  let full = History.makeDefaultData();
  for (let i = 1; i <= 1000; i++) {
    full = History.recordReadInData(
      full,
      { gid: String(i), title: `Item ${i}` },
      { page: 1, total: 10, incrementCount: true, now: i * 10 }
    ).data;
  }
  full = History.recordReadInData(
    full,
    { gid: '1001', title: 'Item 1001' },
    { page: 1, total: 10, incrementCount: true, now: 20000 }
  ).data;
  assert.equal(Object.keys(full.items).length, 1000);
  assert.equal(full.items['1'], undefined);
  assert.ok(full.items['1001']);
});

test('removeHistoryInData and clearHistoryInData remove entries cleanly', () => {
  let data = History.makeDefaultData();
  data = History.recordReadInData(data, { gid: '10', title: 'A' }, { page: 1, total: 5, now: 100 }).data;
  data = History.recordReadInData(data, { gid: '20', title: 'B' }, { page: 2, total: 5, now: 200 }).data;

  const afterRemove = History.removeHistoryInData(data, '10');
  assert.equal(afterRemove.items['10'], undefined);
  assert.ok(afterRemove.items['20']);

  const cleared = History.clearHistoryInData();
  assert.deepEqual(cleared, { version: 1, items: {} });
});

test('filterHistory and getFilterCounts cover all 6 filters and keyword search', () => {
  const now = new Date(2026, 11, 22, 18, 0, 0).getTime(); // Dec 22, 2026 18:00 local
  const DAY = 86400000;

  const items = [
    {
      gid: '1',
      title: 'Today Reading',
      siteCategory: 'Doujinshi',
      tags: ['parody:naruto', 'language:chinese'],
      pages: 30,
      lastPage: 10,
      lastReadAt: now - 3600000, // 1h ago (today)
    },
    {
      gid: '2',
      title: 'This Week Completed',
      siteCategory: 'Manga',
      tags: ['artist:alpha'],
      pages: 20,
      lastPage: 20,
      lastReadAt: now - 3 * DAY,
    },
    {
      gid: '3',
      title: 'This Month Reading',
      siteCategory: 'Artist CG',
      tags: ['female:elf'],
      pages: 50,
      lastPage: 12,
      lastReadAt: now - 15 * DAY,
    },
    {
      gid: '4',
      title: 'Old Completed',
      siteCategory: 'Misc',
      tags: ['other:archive'],
      pages: 10,
      lastPage: 10,
      lastReadAt: now - 60 * DAY,
    },
  ];

  const counts = History.getFilterCounts(items, now);
  assert.deepEqual(counts, {
    all: 4,
    today: 1,
    week: 2,
    month: 3,
    reading: 2,
    completed: 2,
  });

  assert.deepEqual(
    History.filterHistory(items, { filter: 'today', now }).map((i) => i.gid),
    ['1']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'week', now }).map((i) => i.gid),
    ['1', '2']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'month', now }).map((i) => i.gid),
    ['1', '2', '3']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'reading', now }).map((i) => i.gid),
    ['1', '3']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'completed', now }).map((i) => i.gid),
    ['2', '4']
  );

  // Keyword searches: title, category, tag
  assert.deepEqual(
    History.filterHistory(items, { filter: 'all', search: 'week completed', now }).map((i) => i.gid),
    ['2']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'all', search: 'artist cg', now }).map((i) => i.gid),
    ['3']
  );
  assert.deepEqual(
    History.filterHistory(items, { filter: 'all', search: 'parody:naruto', now }).map((i) => i.gid),
    ['1']
  );
});

test('formatRelativeTime formats seconds, minutes, hours, days, and older dates', () => {
  const now = new Date(2026, 11, 22, 12, 0, 0).getTime();
  assert.equal(History.formatRelativeTime(now - 20 * 1000, now), '剛剛');
  assert.equal(History.formatRelativeTime(now - 5 * 60 * 1000, now), '5 分鐘前');
  assert.equal(History.formatRelativeTime(now - 3 * 3600 * 1000, now), '3 小時前');
  assert.equal(History.formatRelativeTime(now - 4 * 86400000, now), '4 天前');

  const old = new Date(2026, 0, 5, 10, 0, 0).getTime();
  assert.equal(History.formatRelativeTime(old, now), '2026-01-05');
});
