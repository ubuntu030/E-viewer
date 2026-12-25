'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Parser = require('../src/content/parser');

/**
 * Lightweight mock DOM helper supporting the exact selectors used by Parser.
 */
function makeElement({
  tag = 'div',
  text = '',
  attrs = {},
  classes = [],
  children = [],
  parent = null,
} = {}) {
  const el = {
    tagName: tag.toUpperCase(),
    textContent: text,
    attributes: { ...attrs },
    classList: {
      contains: (c) => classes.includes(c),
    },
    children,
    parentElement: parent,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll() {
      return [];
    },
  };
  for (const child of children) {
    child.parentElement = el;
  }
  return el;
}

function makeMockDoc(selectorMap) {
  return {
    querySelector(selector) {
      const list = selectorMap[selector];
      return list && list.length > 0 ? list[0] : null;
    },
    querySelectorAll(selector) {
      return selectorMap[selector] || [];
    },
  };
}

test('parseGalleryUrl parses exhentai and e-hentai gallery URLs with optional ?p=', () => {
  const g1 = Parser.parseGalleryUrl('https://exhentai.org/g/4416187/825c7e8c99/');
  assert.deepEqual(g1, {
    origin: 'https://exhentai.org',
    gid: '4416187',
    token: '825c7e8c99',
    galleryUrl: 'https://exhentai.org/g/4416187/825c7e8c99/',
    page: 0,
  });

  const g2 = Parser.parseGalleryUrl('https://e-hentai.org/g/123456/abcdef0123/?p=4');
  assert.equal(g2.origin, 'https://e-hentai.org');
  assert.equal(g2.gid, '123456');
  assert.equal(g2.page, 4);
  assert.equal(g2.galleryUrl, 'https://e-hentai.org/g/123456/abcdef0123/');

  assert.equal(Parser.parseGalleryUrl('https://exhentai.org/home.php'), null);
});

test('parseImagePageUrl parses single-image URLs', () => {
  const s = Parser.parseImagePageUrl('https://exhentai.org/s/f3b7b4a1a4/4416187-1');
  assert.deepEqual(s, {
    origin: 'https://exhentai.org',
    imgKey: 'f3b7b4a1a4',
    gid: '4416187',
    pageNumber: 1,
    url: 'https://exhentai.org/s/f3b7b4a1a4/4416187-1',
  });
});

test('parseSpriteStyle parses real ExHentai 2026 sprite CSS', () => {
  const s1 = Parser.parseSpriteStyle(
    'width:200px;height:292px;background:transparent url(https://sunvxqrqcj.hath.network/c2/5s4u8mlfnavpr51anj/4416187-0.webp) -0px 0 no-repeat'
  );
  assert.deepEqual(s1, {
    type: 'sprite',
    width: 200,
    height: 292,
    bgUrl: 'https://sunvxqrqcj.hath.network/c2/5s4u8mlfnavpr51anj/4416187-0.webp',
    bgPosX: -0,
    bgPosY: 0,
  });

  const s2 = Parser.parseSpriteStyle(
    'width:200px;height:292px;background:transparent url(https://sunvxqrqcj.hath.network/c2/5s4u8mlfnavpr51anj/4416187-0.webp) -200px 0 no-repeat'
  );
  assert.equal(s2.bgPosX, -200);
  assert.equal(s2.bgPosY, 0);
});

test('parseGpcText, parseNlToken, isBandwidthLimitUrl, appendNlParam', () => {
  assert.deepEqual(Parser.parseGpcText('Showing 1 - 20 of 172 images'), {
    start: 1,
    end: 20,
    total: 172,
  });
  assert.deepEqual(Parser.parseGpcText('Showing 161 - 172 of 172 images'), {
    start: 161,
    end: 172,
    total: 172,
  });
  assert.equal(Parser.parseNlToken("return nl('49283-499352')"), '49283-499352');
  assert.equal(Parser.parseNlToken('this.onerror=null; nl("12345-67890")'), '12345-67890');
  assert.equal(Parser.isBandwidthLimitUrl('https://ehgt.org/g/509.gif'), true);
  assert.equal(Parser.isBandwidthLimitUrl('https://exhentai.org/img/509s.gif?x=1'), true);
  assert.equal(Parser.isBandwidthLimitUrl('https://abc.hath.network/h/1234/image.webp'), false);
  assert.equal(
    Parser.appendNlParam('https://exhentai.org/s/f3b7b4a1a4/4416187-1', '49283-499352'),
    'https://exhentai.org/s/f3b7b4a1a4/4416187-1?nl=49283-499352'
  );
});

test('parseGalleryDocument parses updated ExHentai #gdt > a > div sprite markup', () => {
  const div1 = makeElement({
    tag: 'div',
    attrs: {
      title: 'Page 1: 1_00004_.jpg',
      style:
        'width:200px;height:292px;background:transparent url(https://sunvxqrqcj.hath.network/c2/abc/4416187-0.webp) -0px 0 no-repeat',
    },
  });
  const a1 = makeElement({
    tag: 'a',
    attrs: { href: 'https://exhentai.org/s/f3b7b4a1a4/4416187-1' },
    children: [div1],
  });
  a1.querySelector = (sel) => (sel === 'div[style*="url("]' ? div1 : null);

  const div2 = makeElement({
    tag: 'div',
    attrs: {
      title: 'Page 2: 1_00006_.jpg',
      style:
        'width:200px;height:292px;background:transparent url(https://sunvxqrqcj.hath.network/c2/abc/4416187-0.webp) -200px 0 no-repeat',
    },
  });
  const a2 = makeElement({
    tag: 'a',
    attrs: { href: 'https://exhentai.org/s/d903ded8ed/4416187-2' },
    children: [div2],
  });
  a2.querySelector = (sel) => (sel === 'div[style*="url("]' ? div2 : null);

  const tdActive = makeElement({ tag: 'td', text: '1', classes: ['ptds'] });
  const tdPage9 = makeElement({ tag: 'td', children: [makeElement({ tag: 'a', attrs: { href: 'https://exhentai.org/g/4416187/825c7e8c99/?p=8' } })] });
  tdPage9.querySelector = (sel) => (sel === 'a' ? tdPage9.children[0] : null);
  const ptt = makeElement({ tag: 'table', classes: ['ptt'] });
  ptt.querySelectorAll = (sel) => (sel === 'td' ? [tdActive, tdPage9] : []);

  const doc = makeMockDoc({
    '#gn': [makeElement({ tag: 'h1', text: 'Kim - Kim Possible (2026-05-13)' })],
    '#gj': [makeElement({ tag: 'h1', text: '' })],
    '.gpc': [makeElement({ tag: 'p', text: 'Showing 1 - 20 of 172 images' })],
    'table.ptt, table.ptb': [ptt],
    '#gdt > a[href*="/s/"]': [a1, a2],
  });

  const parsed = Parser.parseGalleryDocument(doc, 'https://exhentai.org/g/4416187/825c7e8c99/');
  assert.equal(parsed.gid, '4416187');
  assert.equal(parsed.title, 'Kim - Kim Possible (2026-05-13)');
  assert.equal(parsed.currentGalleryPage, 0);
  assert.equal(parsed.totalImages, 172);
  assert.equal(parsed.itemsPerPage, 20);
  assert.equal(parsed.totalGalleryPages, 9);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].page, 1);
  assert.equal(parsed.items[0].filename, '1_00004_.jpg');
  assert.equal(parsed.items[0].thumb.type, 'sprite');
  assert.equal(parsed.items[1].page, 2);
  assert.equal(parsed.items[1].thumb.bgPosX, -200);
});

test('parseGalleryDocument computes accurate itemsPerPage on last partial gallery page', () => {
  const img = makeElement({
    tag: 'img',
    attrs: { src: 'https://ehgt.org/t/161.jpg', title: 'Page 161: last.jpg', width: '200', height: '300' },
  });
  const a161 = makeElement({
    tag: 'a',
    attrs: { href: 'https://exhentai.org/s/aaaa111111/4416187-161' },
    children: [img],
  });
  a161.querySelector = (sel) => (sel === 'img' ? img : null);

  const tdActive = makeElement({ tag: 'td', text: '9', classes: ['ptds'] });
  const ptt = makeElement({ tag: 'table', classes: ['ptt'] });
  ptt.querySelectorAll = (sel) => (sel === 'td' ? [tdActive] : []);

  const doc = makeMockDoc({
    '#gn': [makeElement({ tag: 'h1', text: 'Gallery' })],
    '.gpc': [makeElement({ tag: 'p', text: 'Showing 161 - 172 of 172 images' })],
    'table.ptt, table.ptb': [ptt],
    '#gdt > a[href*="/s/"]': [],
    '#gdt .gdtm a[href*="/s/"], #gdt .gdtl a[href*="/s/"]': [a161],
  });

  const parsed = Parser.parseGalleryDocument(doc, 'https://exhentai.org/g/4416187/825c7e8c99/?p=8');
  assert.equal(parsed.currentGalleryPage, 8);
  assert.equal(parsed.itemsPerPage, 20);
  assert.equal(parsed.totalGalleryPages, 9);
  assert.equal(parsed.items[0].thumb.type, 'img');
  assert.equal(parsed.items[0].thumb.src, 'https://ehgt.org/t/161.jpg');
});

test('parseSinglePageDocument parses real ExHentai /s/ structure', () => {
  const imgEl = makeElement({
    tag: 'img',
    attrs: {
      id: 'img',
      src: 'https://rushhcr.lwklywthiohi.hath.network/h/abc/1_00004_.webp',
      style: 'width: 1260px; height: 1842px;',
      onerror: "this.onerror=null; nl('49283-499352')",
    },
  });

  const doc = makeMockDoc({
    '#i1 h1': [makeElement({ tag: 'h1', text: 'Kim - Kim Possible (2026-05-13)' })],
    '#i2 .sn > div > span:first-child, .sn > div > span:first-child': [makeElement({ tag: 'span', text: '1' })],
    '#i2 .sn > div > span:last-child, .sn > div > span:last-child': [makeElement({ tag: 'span', text: '172' })],
    '#i5 a[href*="/g/"]': [makeElement({ tag: 'a', attrs: { href: 'https://exhentai.org/g/4416187/825c7e8c99/' } })],
    'img#img': [imgEl],
    '#loadfail': [makeElement({ tag: 'a', attrs: { onclick: "return nl('49283-499352')" } })],
    'a#prev': [makeElement({ tag: 'a', attrs: { href: 'https://exhentai.org/s/f3b7b4a1a4/4416187-1' } })],
    'a#next': [makeElement({ tag: 'a', attrs: { href: 'https://exhentai.org/s/d903ded8ed/4416187-2' } })],
    '#i2 > div:nth-child(2)': [makeElement({ tag: 'div', text: '1_00004_.jpg :: 1280 x 1871 :: 120.5 KiB' })],
  });

  const parsed = Parser.parseSinglePageDocument(doc, 'https://exhentai.org/s/f3b7b4a1a4/4416187-1');
  assert.equal(parsed.gid, '4416187');
  assert.equal(parsed.currentPage, 1);
  assert.equal(parsed.totalImages, 172);
  assert.equal(parsed.galleryUrl, 'https://exhentai.org/g/4416187/825c7e8c99/');
  assert.equal(parsed.nlToken, '49283-499352');
  assert.equal(parsed.naturalWidth, 1280);
  assert.equal(parsed.naturalHeight, 1871);
  assert.equal(parsed.filename, '1_00004_.jpg');
  assert.equal(parsed.isBandwidthLimit, false);
  assert.equal(parsed.nextUrl, 'https://exhentai.org/s/d903ded8ed/4416187-2');
});

test('Storage defaults pageGap to 0 and normalizes bounds', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.pageGap, 0);
  assert.equal(Storage.normalizeSettings({}).pageGap, 0);
  assert.equal(Storage.normalizeSettings({ pageGap: 0 }).pageGap, 0);
  assert.equal(Storage.normalizeSettings({ pageGap: -5 }).pageGap, 0);
  assert.equal(Storage.normalizeSettings({ pageGap: 100 }).pageGap, 48);
  assert.equal(Storage.normalizeSettings({ pageGap: 12 }).pageGap, 12);
});

test('Storage defaults scroll steps to 39% and normalizes them independently', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.verticalScrollStep, 39);
  assert.equal(Storage.DEFAULT_SETTINGS.horizontalScrollStep, 39);

  const defaults = Storage.normalizeSettings({});
  assert.equal(defaults.verticalScrollStep, 39);
  assert.equal(defaults.horizontalScrollStep, 39);

  const independent = Storage.normalizeSettings({
    verticalScrollStep: 25,
    horizontalScrollStep: 70,
  });
  assert.equal(independent.verticalScrollStep, 25);
  assert.equal(independent.horizontalScrollStep, 70);

  const clamped = Storage.normalizeSettings({
    verticalScrollStep: 3,
    horizontalScrollStep: 150,
  });
  assert.equal(clamped.verticalScrollStep, 10);
  assert.equal(clamped.horizontalScrollStep, 100);
});

test('parseListDocument parses real ExHentai 2026 .itg.gld thumbnail markup and next cursor', () => {
  const title1 = makeElement({ tag: 'div', text: 'fourT2 futa Sukoya Kana [AI Generated]' });
  const img1 = makeElement({
    tag: 'img',
    attrs: {
      src: 'https://s.exhentai.org/w/02/889/77028-1t4w6xlr.webp',
      title: 'fourT2 futa Sukoya Kana [AI Generated]',
    },
  });
  const cat1 = makeElement({ tag: 'div', text: 'Misc', classes: ['cs', 'ct1'] });
  const posted1 = makeElement({ tag: 'div', text: '2026-12-19 08:44', attrs: { id: 'posted_4416583' } });
  const a1 = makeElement({ tag: 'a', attrs: { href: 'https://exhentai.org/g/4416583/baa2be8524/' } });

  const card1 = makeElement({ tag: 'div', text: 'Misc 2026-12-19 08:44 94 pages' });
  card1.querySelector = (sel) => {
    if (sel === 'a[href*="/g/"]') return a1;
    if (sel === '.gl4t, .glink') return title1;
    if (sel === '.gl3t img, img') return img1;
    if (sel === '.cs') return cat1;
    if (sel === '[id^="posted_"], .glnew') return posted1;
    return null;
  };
  card1.querySelectorAll = () => [];

  const gridEl = makeElement({ tag: 'div', classes: ['itg', 'gld'] });
  gridEl.querySelectorAll = (sel) => (sel === '.gl1t' ? [card1] : []);

  const nextEl = makeElement({ tag: 'a', attrs: { id: 'unext', href: 'https://exhentai.org/?next=4416559' } });

  const doc = makeMockDoc({
    '.itg.gld': [gridEl],
    'a#unext, a#dnext': [nextEl],
  });

  const parsed = Parser.parseListDocument(doc, 'https://exhentai.org/');
  assert.equal(parsed.hasList, true);
  assert.equal(parsed.mode, 'thumbnail');
  assert.equal(parsed.nextUrl, 'https://exhentai.org/?next=4416559');
  assert.equal(parsed.items.length, 1);
  assert.deepEqual(parsed.items[0], {
    gid: '4416583',
    token: 'baa2be8524',
    url: 'https://exhentai.org/g/4416583/baa2be8524/',
    title: 'fourT2 futa Sukoya Kana [AI Generated]',
    coverUrl: 'https://s.exhentai.org/w/02/889/77028-1t4w6xlr.webp',
    siteCategory: 'Misc',
    pages: 94,
    posted: '2026-12-19 08:44',
    tags: [],
  });
});

test('parseListDocument parses table.itg fallback with data-src cover and tags', () => {
  const a1 = makeElement({ tag: 'a', attrs: { href: 'https://e-hentai.org/g/999001/abcdef1234/' } });
  const title1 = makeElement({ tag: 'div', text: 'Fallback Table Comic' });
  const img1 = makeElement({
    tag: 'img',
    attrs: { 'data-src': 'https://ehgt.org/t/99/90/999001.jpg', title: 'Fallback Table Comic' },
  });
  const cat1 = makeElement({ tag: 'div', text: 'Doujinshi' });
  const posted1 = makeElement({ tag: 'div', text: '2026-12-01 12:00' });
  const tag1 = makeElement({ tag: 'div', text: 'full color' });

  const row = makeElement({ tag: 'tr', text: 'Doujinshi 2026-12-01 12:00 32 pages' });
  row.querySelector = (sel) => {
    if (sel === 'a[href*="/g/"]') return a1;
    if (sel === '.glink, .gl4e > a > div') return title1;
    if (sel.includes('img')) return img1;
    if (sel === '.cs, .cn') return cat1;
    if (sel === '[id^="posted_"]') return posted1;
    return null;
  };
  row.querySelectorAll = (sel) => (sel === '.gt, .gtl' ? [tag1] : []);

  const tableEl = makeElement({ tag: 'table', classes: ['itg'] });
  tableEl.querySelectorAll = (sel) => (sel === 'tr' ? [row] : []);

  const doc = makeMockDoc({
    'table.itg': [tableEl],
  });

  const parsed = Parser.parseListDocument(doc, 'https://e-hentai.org/home.php');
  assert.equal(parsed.hasList, true);
  assert.equal(parsed.mode, 'table');
  assert.equal(parsed.nextUrl, null);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].coverUrl, 'https://ehgt.org/t/99/90/999001.jpg');
  assert.equal(parsed.items[0].pages, 32);
  assert.deepEqual(parsed.items[0].tags, ['full color']);
});

test('parseGalleryDocument extracts coverUrl, siteCategory, and tags', () => {
  const gd1Div = makeElement({
    tag: 'div',
    attrs: { style: 'width:250px;height:355px;background:transparent url(https://s.exhentai.org/w/cover.webp) 0 0 no-repeat' },
  });
  const doc = makeMockDoc({
    '#gn': [makeElement({ tag: 'h1', text: 'Meta Test Gallery' })],
    '#gd1 > div': [gd1Div],
    '#gdc .cs, #gdc div': [makeElement({ tag: 'div', text: 'Manga' })],
    '#taglist .gt a, #taglist .gtl a': [
      makeElement({ tag: 'a', text: 'chinese' }),
      makeElement({ tag: 'a', text: 'translated' }),
    ],
  });
  const parsed = Parser.parseGalleryDocument(doc, 'https://exhentai.org/g/111222/aabbccddee/');
  assert.equal(parsed.coverUrl, 'https://s.exhentai.org/w/cover.webp');
  assert.equal(parsed.siteCategory, 'Manga');
  assert.deepEqual(parsed.tags, ['chinese', 'translated']);
});

test('parseGalleryDocument extracts full namespace tags from real #taglist tr markup', () => {
  const makeTagRow = (nsLabel, tagText, href, id) => {
    const tc = makeElement({ tag: 'td', text: nsLabel, classes: ['tc'] });
    const a = makeElement({ tag: 'a', text: tagText, attrs: { href, id } });
    const tr = makeElement({ tag: 'tr' });
    tr.querySelector = (sel) => (sel === 'td.tc' ? tc : null);
    tr.querySelectorAll = (sel) => (sel.includes('.gt a') ? [a] : []);
    return tr;
  };

  const doc = makeMockDoc({
    '#gn': [makeElement({ tag: 'h1', text: 'One Piece Sample' })],
    '#taglist tr': [
      makeTagRow('parody:', 'one piece', 'https://exhentai.org/tag/parody:one+piece', 'ta_parody:one_piece'),
      makeTagRow('character:', 'nico robin', 'https://exhentai.org/tag/character:nico+robin', 'ta_character:nico_robin'),
      makeTagRow('other:', 'ai generated', 'https://exhentai.org/tag/other:ai+generated', 'ta_other:ai_generated'),
    ],
  });

  const parsed = Parser.parseGalleryDocument(doc, 'https://exhentai.org/g/4416510/7f00b25f4d/');
  assert.deepEqual(parsed.tags, [
    'parody:one piece',
    'character:nico robin',
    'other:ai generated',
  ]);
});

test('Storage defaults favoritesHoverTags to true and preserves false', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.favoritesHoverTags, true);
  assert.equal(Storage.normalizeSettings({}).favoritesHoverTags, true);
  assert.equal(Storage.normalizeSettings({ favoritesHoverTags: false }).favoritesHoverTags, false);
  assert.equal(Storage.normalizeSettings({ favoritesHoverTags: true }).favoritesHoverTags, true);
});

test('Storage defaults favoritesFullscreen to true and normalizes favoritesCardSize', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.favoritesFullscreen, true);
  assert.equal(Storage.DEFAULT_SETTINGS.favoritesCardSize, 'medium');

  const defaults = Storage.normalizeSettings({});
  assert.equal(defaults.favoritesFullscreen, true);
  assert.equal(defaults.favoritesCardSize, 'medium');

  assert.equal(Storage.normalizeSettings({ favoritesFullscreen: false }).favoritesFullscreen, false);
  assert.equal(Storage.normalizeSettings({ favoritesCardSize: 'small' }).favoritesCardSize, 'small');
  assert.equal(Storage.normalizeSettings({ favoritesCardSize: 'large' }).favoritesCardSize, 'large');
  assert.equal(Storage.normalizeSettings({ favoritesCardSize: 'huge' }).favoritesCardSize, 'medium');
});

test('Storage defaults homepage scroll steps (40% / 100%) and clamps bounds independently', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.homeScrollStep, 40);
  assert.equal(Storage.DEFAULT_SETTINGS.homeFastScrollStep, 100);

  const defaults = Storage.normalizeSettings({});
  assert.equal(defaults.homeScrollStep, 40);
  assert.equal(defaults.homeFastScrollStep, 100);

  const custom = Storage.normalizeSettings({
    homeScrollStep: 65,
    homeFastScrollStep: 180,
  });
  assert.equal(custom.homeScrollStep, 65);
  assert.equal(custom.homeFastScrollStep, 180);

  const clamped = Storage.normalizeSettings({
    homeScrollStep: 5,
    homeFastScrollStep: 500,
  });
  assert.equal(clamped.homeScrollStep, 10);
  assert.equal(clamped.homeFastScrollStep, 300);

  const clampedHigh = Storage.normalizeSettings({
    homeScrollStep: 200,
    homeFastScrollStep: 10,
  });
  assert.equal(clampedHigh.homeScrollStep, 150);
  assert.equal(clampedHigh.homeFastScrollStep, 30);
});

test('Storage defaults homeFloatingScrollBtn to true and preserves false', () => {
  const Storage = require('../src/shared/storage');
  assert.equal(Storage.DEFAULT_SETTINGS.homeFloatingScrollBtn, true);
  assert.equal(Storage.normalizeSettings({}).homeFloatingScrollBtn, true);
  assert.equal(Storage.normalizeSettings({ homeFloatingScrollBtn: false }).homeFloatingScrollBtn, false);
  assert.equal(Storage.normalizeSettings({ homeFloatingScrollBtn: true }).homeFloatingScrollBtn, true);
});

test('HomeUI exports 2-page prefetch constants and early trigger boundary helper', () => {
  const HomeUI = require('../src/content/home-ui');
  assert.equal(HomeUI.PREFETCH_BATCH_PAGES, 2);
  assert.equal(HomeUI.PAGE_INTERVAL_MS, 800);
  // Far from bottom -> false
  assert.equal(
    HomeUI.shouldTriggerPrefetch({ scrollY: 0, innerHeight: 900, scrollHeight: 5000 }),
    false
  );
  // Within 2.5 * innerHeight (2250px) of bottom -> true
  assert.equal(
    HomeUI.shouldTriggerPrefetch({ scrollY: 2000, innerHeight: 900, scrollHeight: 5000 }),
    true
  );
  // Exactly at threshold (5000 - (1850 + 900) = 2250 <= 2250) -> true
  assert.equal(
    HomeUI.shouldTriggerPrefetch({ scrollY: 1850, innerHeight: 900, scrollHeight: 5000 }),
    true
  );
  // Slightly above threshold (remaining = 2251 > 2250) -> false
  assert.equal(
    HomeUI.shouldTriggerPrefetch({ scrollY: 1849, innerHeight: 900, scrollHeight: 5000 }),
    false
  );
});

test('Parser buildResumeGalleryUrl and parseResumePageFromHash handle valid and edge cases', () => {
  assert.equal(
    Parser.buildResumeGalleryUrl('https://exhentai.org/g/4416187/825c7e8c99/', 45),
    'https://exhentai.org/g/4416187/825c7e8c99/#eh-resume=45'
  );
  assert.equal(
    Parser.buildResumeGalleryUrl('https://exhentai.org/g/4416187/825c7e8c99/#old-hash', 12.9),
    'https://exhentai.org/g/4416187/825c7e8c99/#eh-resume=12'
  );
  assert.equal(
    Parser.buildResumeGalleryUrl('https://exhentai.org/g/4416187/825c7e8c99/', 0),
    'https://exhentai.org/g/4416187/825c7e8c99/#eh-resume=1'
  );
  assert.equal(
    Parser.buildResumeGalleryUrl('https://exhentai.org/g/4416187/825c7e8c99/', 'bad'),
    'https://exhentai.org/g/4416187/825c7e8c99/#eh-resume=1'
  );
  assert.equal(Parser.buildResumeGalleryUrl('', 5), '#');

  assert.equal(Parser.parseResumePageFromHash('#eh-resume=45'), 45);
  assert.equal(Parser.parseResumePageFromHash('eh-resume=12'), 12);
  assert.equal(Parser.parseResumePageFromHash('#foo=1&EH-RESUME=7&bar=2'), 7);
  assert.equal(Parser.parseResumePageFromHash('#eh-resume=0'), null);
  assert.equal(Parser.parseResumePageFromHash('#eh-resume=-3'), null);
  assert.equal(Parser.parseResumePageFromHash('#eh-resume=abc'), null);
  assert.equal(Parser.parseResumePageFromHash('#other=10'), null);
  assert.equal(Parser.parseResumePageFromHash(''), null);
  assert.equal(Parser.parseResumePageFromHash(null), null);
});
