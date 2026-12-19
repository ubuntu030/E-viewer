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
