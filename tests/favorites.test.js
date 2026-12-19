'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Favorites = require('../src/shared/favorites-store');

test('normalizeData always preserves default category and cleans invalid categoryIds', () => {
  const data = Favorites.normalizeData({
    lastCategoryId: 'missing',
    categories: [{ id: 'c1', name: '收藏A' }],
    items: {
      '100': {
        gid: '100',
        title: 'Comic A',
        categoryIds: ['c1', 'nonexistent', 'c1'],
      },
      '200': {
        gid: '200',
        title: 'Comic B',
        categoryIds: ['nonexistent'],
      },
    },
  });

  assert.equal(data.lastCategoryId, 'default');
  assert.ok(data.categories.some((c) => c.id === 'default'));
  assert.deepEqual(data.items['100'].categoryIds, ['c1']);
  assert.deepEqual(data.items['200'].categoryIds, ['default']);
});

test('quickAddInData adds into default/last category and avoids duplicating existing item', () => {
  const base = Favorites.makeDefaultData();
  const r1 = Favorites.quickAddInData(base, {
    gid: '4416583',
    token: 'baa2be8524',
    url: 'https://exhentai.org/g/4416583/baa2be8524/',
    title: 'Sample Gallery',
    coverUrl: 'https://s.exhentai.org/w/02/889/77028-1t4w6xlr.webp',
    siteCategory: 'Misc',
    pages: 94,
  });

  assert.equal(r1.added, true);
  assert.deepEqual(r1.item.categoryIds, ['default']);
  assert.equal(r1.data.items['4416583'].pages, 94);

  const r2 = Favorites.quickAddInData(r1.data, { gid: '4416583', title: 'Sample Gallery' });
  assert.equal(r2.added, false);
});

test('create, rename, delete category and multi-category assignment work correctly', () => {
  let data = Favorites.makeDefaultData();

  const c1 = Favorites.createCategoryInData(data, '彩圖集');
  assert.equal(c1.existed, false);
  data = c1.data;

  const dup = Favorites.createCategoryInData(data, '彩圖集');
  assert.equal(dup.existed, true);
  assert.equal(dup.category.id, c1.category.id);

  const c2 = Favorites.createCategoryInData(data, '精選');
  data = c2.data;

  const assign = Favorites.setItemCategoriesInData(
    data,
    { gid: '123', title: 'Artbook', coverUrl: 'https://example/1.jpg', pages: 40 },
    [c1.category.id, c2.category.id]
  );
  data = assign.data;
  assert.deepEqual(data.items['123'].categoryIds, [c1.category.id, c2.category.id]);
  assert.equal(data.lastCategoryId, c2.category.id);

  const rename = Favorites.renameCategoryInData(data, c1.category.id, '高畫質彩圖');
  assert.equal(rename.category.name, '高畫質彩圖');
  data = rename.data;

  // Deleting default category is forbidden
  const badDel = Favorites.deleteCategoryInData(data, 'default');
  assert.equal(badDel.deleted, false);

  // Deleting c2 leaves item in c1
  const del2 = Favorites.deleteCategoryInData(data, c2.category.id);
  assert.equal(del2.deleted, true);
  data = del2.data;
  assert.deepEqual(data.items['123'].categoryIds, [c1.category.id]);
  assert.equal(data.lastCategoryId, 'default');

  // Deleting c1 moves orphaned item safely back to default
  const del1 = Favorites.deleteCategoryInData(data, c1.category.id);
  assert.equal(del1.deleted, true);
  data = del1.data;
  assert.deepEqual(data.items['123'].categoryIds, ['default']);

  // Empty categoryIds removes favorite
  const removed = Favorites.setItemCategoriesInData(data, { gid: '123' }, []);
  assert.equal(removed.item, null);
  assert.equal(removed.data.items['123'], undefined);
});

test('exportJson and mergeImportedJson merge categories by name and union categoryIds', () => {
  let current = Favorites.makeDefaultData();
  const catA = Favorites.createCategoryInData(current, '喜歡');
  current = catA.data;
  current = Favorites.setItemCategoriesInData(
    current,
    { gid: '1', title: 'One', coverUrl: 'https://img/1.jpg', pages: 10 },
    [catA.category.id]
  ).data;

  let backup = Favorites.makeDefaultData();
  const backupLike = Favorites.createCategoryInData(backup, '喜歡');
  backup = backupLike.data;
  const backupNew = Favorites.createCategoryInData(backup, '待看');
  backup = backupNew.data;
  backup = Favorites.setItemCategoriesInData(
    backup,
    { gid: '1', title: 'One', coverUrl: 'https://img/1.jpg', pages: 10 },
    [backupLike.category.id, backupNew.category.id]
  ).data;
  backup = Favorites.setItemCategoriesInData(
    backup,
    { gid: '2', title: 'Two', coverUrl: 'https://img/2.jpg', pages: 22 },
    [backupNew.category.id]
  ).data;

  const json = Favorites.exportJson(backup);
  const merged = Favorites.mergeImportedJson(current, json);

  assert.equal(merged.addedCategories, 1); // only '待看' is new
  assert.equal(merged.addedItems, 1); // gid '2'
  assert.equal(merged.updatedItems, 1); // gid '1'
  assert.equal(merged.data.items['1'].categoryIds.length, 2);
  assert.equal(merged.data.items['2'].pages, 22);
});

test('bulk move, bulk add, bulk remove, and updateItemTags work properly', () => {
  let data = Favorites.makeDefaultData();
  const c1 = Favorites.createCategoryInData(data, 'A');
  data = c1.data;
  const c2 = Favorites.createCategoryInData(data, 'B');
  data = c2.data;

  data = Favorites.setItemCategoriesInData(data, { gid: '1', title: 'One', tags: ['parody:one piece'] }, [c1.category.id]).data;
  data = Favorites.setItemCategoriesInData(data, { gid: '2', title: 'Two', tags: [] }, [c1.category.id]).data;
  data = Favorites.setItemCategoriesInData(data, { gid: '3', title: 'Three', tags: [] }, [c1.category.id, c2.category.id]).data;

  // Bulk add gid 1 -> c2 (keeps c1)
  const addRes = Favorites.bulkAddItemsToCategoryInData(data, ['1'], c2.category.id);
  data = addRes.data;
  assert.equal(addRes.updatedCount, 1);
  assert.deepEqual(data.items['1'].categoryIds, [c1.category.id, c2.category.id]);

  // Bulk move gid 2 from c1 -> c2 (removes c1, adds c2)
  const moveRes = Favorites.bulkMoveItemsInData(data, ['2'], c2.category.id, c1.category.id);
  data = moveRes.data;
  assert.equal(moveRes.movedCount, 1);
  assert.deepEqual(data.items['2'].categoryIds, [c2.category.id]);

  // Bulk move from 'all' replaces categoryIds with [c1]
  const moveAllRes = Favorites.bulkMoveItemsInData(data, ['3'], c1.category.id, 'all');
  data = moveAllRes.data;
  assert.deepEqual(data.items['3'].categoryIds, [c1.category.id]);

  // Update tags without altering categories
  const tagRes = Favorites.updateItemTagsInData(data, '2', [
    'parody:one piece',
    'character:nico robin',
    'other:ai generated',
  ]);
  assert.equal(tagRes.updated, true);
  data = tagRes.data;
  assert.deepEqual(data.items['2'].tags, ['parody:one piece', 'character:nico robin', 'other:ai generated']);
  assert.deepEqual(data.items['2'].categoryIds, [c2.category.id]);

  // Bulk remove
  const remRes = Favorites.bulkRemoveFavoritesInData(data, ['1', '3']);
  assert.equal(remRes.removedCount, 2);
  assert.equal(Object.keys(remRes.data.items).length, 1);
  assert.ok(remRes.data.items['2']);
});

test('filterFavorites and collectTagFacets support namespace AND/OR/exclude filtering', () => {
  const items = [
    {
      gid: '1',
      title: 'Robin AI Set',
      siteCategory: 'Image Set',
      categoryIds: ['default'],
      tags: ['parody:one piece', 'character:nico robin', 'other:ai generated'],
    },
    {
      gid: '2',
      title: 'Robin Hand-drawn',
      siteCategory: 'Doujinshi',
      categoryIds: ['default'],
      tags: ['parody:one piece', 'character:nico robin'],
    },
    {
      gid: '3',
      title: 'Nami AI Set',
      siteCategory: 'Image Set',
      categoryIds: ['default'],
      tags: ['parody:one piece', 'character:nami', 'other:ai generated'],
    },
  ];

  // AND include
  assert.deepEqual(
    Favorites.filterFavorites(items, {
      includeTags: ['parody:one piece', 'character:nico robin'],
      tagMatchMode: 'and',
    }).map((i) => i.gid),
    ['1', '2']
  );

  // AND include + exclude other:ai generated
  assert.deepEqual(
    Favorites.filterFavorites(items, {
      includeTags: ['parody:one piece', 'character:nico robin'],
      excludeTags: ['other:ai generated'],
      tagMatchMode: 'and',
    }).map((i) => i.gid),
    ['2']
  );

  // OR include
  assert.deepEqual(
    Favorites.filterFavorites(items, {
      includeTags: ['character:nico robin', 'character:nami'],
      tagMatchMode: 'or',
    }).map((i) => i.gid),
    ['1', '2', '3']
  );

  // Search box supports both full namespace tag and bare name
  assert.deepEqual(
    Favorites.filterFavorites(items, { search: 'parody:one piece' }).map((i) => i.gid),
    ['1', '2', '3']
  );
  assert.deepEqual(
    Favorites.filterFavorites(items, { search: 'nico robin' }).map((i) => i.gid),
    ['1', '2']
  );

  // Facets grouped by namespace
  const facets = Favorites.collectTagFacets(items);
  assert.deepEqual(
    facets.namespaces.map((n) => n.name),
    ['parody', 'character', 'other']
  );
  const charNs = facets.namespaces.find((n) => n.name === 'character');
  assert.equal(charNs.tags[0].tag, 'character:nico robin');
  assert.equal(charNs.tags[0].count, 2);
});
