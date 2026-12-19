'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const GalleryStore = require('../src/content/gallery-store');
const ImageLoader = require('../src/content/image-loader');

function createMockParser(galleryPagesData, singlePagesData) {
  return {
    parseHtmlString(html) {
      return { __mockHtml: html };
    },
    parseImagePageUrl(url) {
      const m = String(url).match(/\/s\/([0-9a-f]+)\/(\d+)-(\d+)/i);
      if (!m) return null;
      return { url, imgKey: m[1], gid: m[2], pageNumber: parseInt(m[3], 10) };
    },
    parseGalleryDocument(doc, url) {
      const u = new URL(url);
      const gp = parseInt(u.searchParams.get('p') || '0', 10) || 0;
      return galleryPagesData[gp];
    },
    parseSinglePageDocument(doc, url) {
      const m = String(url).match(/\/s\/[0-9a-f]+\/\d+-(\d+)/i);
      const page = m ? parseInt(m[1], 10) : 1;
      const isNl = String(url).includes('nl=');
      const data = singlePagesData[page];
      if (!data) throw new Error(`Missing mock single page ${page}`);
      return isNl && data.nlVariant ? data.nlVariant : data;
    },
    isBandwidthLimitUrl(url) {
      return /509\.gif/i.test(url || '');
    },
    appendNlParam(url, token) {
      return `${url}?nl=${encodeURIComponent(token)}`;
    },
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('GalleryStore deduplicates concurrent ?p=N fetches and builds gap segments', async () => {
  const fetchCalls = [];
  const gp0 = {
    gid: '100',
    token: 'abc',
    galleryUrl: 'https://exhentai.org/g/100/abc/',
    title: 'Test',
    currentGalleryPage: 0,
    totalGalleryPages: 5,
    itemsPerPage: 20,
    totalImages: 95,
    items: [{ page: 1, url: 'https://exhentai.org/s/a1/100-1', title: 'Page 1', thumb: null }],
  };
  const gp3 = {
    ...gp0,
    currentGalleryPage: 3,
    items: [{ page: 61, url: 'https://exhentai.org/s/a61/100-61', title: 'Page 61', thumb: null }],
  };

  const store = new GalleryStore({
    galleryUrl: 'https://exhentai.org/g/100/abc/',
    gid: '100',
    totalImages: 95,
    itemsPerPage: 20,
    totalGalleryPages: 5,
    parser: createMockParser({ 0: gp0, 3: gp3 }, {}),
    fetcher: async (url) => {
      fetchCalls.push(url);
      await delay(20);
      return url;
    },
  });

  store.seedFromParsedGallery(gp0);
  // Concurrent calls for the same gallery page 3 must only trigger 1 fetch
  const [r1, r2] = await Promise.all([store.ensureGalleryPage(3), store.ensureGalleryPage(3)]);
  assert.ok(r1 && r2);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0], 'https://exhentai.org/g/100/abc/?p=3');

  const ranges = store.getLoadedRanges();
  assert.equal(ranges.length, 4);
  assert.deepEqual(ranges[0], { kind: 'chunk', startGalleryPage: 0, endGalleryPage: 0, startComicPage: 1, endComicPage: 20 });
  assert.deepEqual(ranges[1], { kind: 'gap', startGalleryPage: 1, endGalleryPage: 2, startComicPage: 21, endComicPage: 60 });
  assert.deepEqual(ranges[2], { kind: 'chunk', startGalleryPage: 3, endGalleryPage: 3, startComicPage: 61, endComicPage: 80 });
  assert.deepEqual(ranges[3], { kind: 'gap', startGalleryPage: 4, endGalleryPage: 4, startComicPage: 81, endComicPage: 95 });
});

test('ImageLoader strictly enforces MAX_CONCURRENT=2 and PRELOAD_RADIUS=3', async () => {
  const singlePages = {};
  const galleryItems = [];
  for (let p = 1; p <= 15; p++) {
    galleryItems.push({ page: p, url: `https://exhentai.org/s/k${p}/200-${p}`, title: `Page ${p}`, thumb: null });
    singlePages[p] = {
      currentPage: p,
      totalImages: 15,
      imageUrl: `https://img.example/${p}.webp`,
      nlToken: `nl-${p}`,
      naturalWidth: 1000,
      naturalHeight: 1400,
      isBandwidthLimit: false,
    };
  }

  const mockParser = createMockParser(
    { 0: { gid: '200', currentGalleryPage: 0, totalGalleryPages: 1, itemsPerPage: 20, totalImages: 15, items: galleryItems } },
    singlePages
  );
  const store = new GalleryStore({
    galleryUrl: 'https://exhentai.org/g/200/def/',
    gid: '200',
    totalImages: 15,
    itemsPerPage: 20,
    totalGalleryPages: 1,
    parser: mockParser,
    fetcher: async () => '',
  });
  store.seedFromParsedGallery({
    gid: '200',
    currentGalleryPage: 0,
    totalGalleryPages: 1,
    itemsPerPage: 20,
    totalImages: 15,
    items: galleryItems,
  });

  let active = 0;
  let maxObservedActive = 0;
  const requestedPages = [];

  const loader = new ImageLoader({
    galleryStore: store,
    totalImages: 15,
    parser: mockParser,
    fetcher: async (url) => {
      const m = url.match(/-(\d+)$/);
      if (m) requestedPages.push(parseInt(m[1], 10));
      active++;
      if (active > maxObservedActive) maxObservedActive = active;
      await delay(15);
      active--;
      return url;
    },
    loadImageBinary: async () => {
      await delay(5);
      return { naturalWidth: 1000, naturalHeight: 1400 };
    },
  });

  loader.setFocusPage(5);
  await delay(250);

  assert.ok(maxObservedActive <= 2, `Expected max concurrent <= 2, got ${maxObservedActive}`);
  // Only pages within [5-3, 5+3] = [2..8] should be fetched
  const uniqueRequested = [...new Set(requestedPages)].sort((a, b) => a - b);
  assert.deepEqual(uniqueRequested, [2, 3, 4, 5, 6, 7, 8]);
  assert.equal(loader.getState(1).status, 'idle');
  assert.equal(loader.getState(9).status, 'idle');
  // Priority order should start with 5, 6
  assert.equal(requestedPages[0], 5);
  assert.equal(requestedPages[1], 6);
});

test('ImageLoader drops stale queued jobs when focus jumps far away', async () => {
  const singlePages = {};
  const galleryItems = [];
  for (let p = 1; p <= 20; p++) {
    galleryItems.push({ page: p, url: `https://exhentai.org/s/k${p}/300-${p}`, title: `Page ${p}`, thumb: null });
    singlePages[p] = {
      currentPage: p,
      totalImages: 20,
      imageUrl: `https://img.example/${p}.webp`,
      nlToken: `nl-${p}`,
      naturalWidth: 800,
      naturalHeight: 1200,
      isBandwidthLimit: false,
    };
  }
  const mockParser = createMockParser({}, singlePages);
  const store = new GalleryStore({
    galleryUrl: 'https://exhentai.org/g/300/aaa/',
    gid: '300',
    totalImages: 20,
    itemsPerPage: 20,
    totalGalleryPages: 1,
    parser: mockParser,
    fetcher: async () => '',
  });
  store.seedFromParsedGallery({
    gid: '300',
    currentGalleryPage: 0,
    totalGalleryPages: 1,
    itemsPerPage: 20,
    totalImages: 20,
    items: galleryItems,
  });

  const fetched = [];
  const loader = new ImageLoader({
    galleryStore: store,
    totalImages: 20,
    parser: mockParser,
    fetcher: async (url) => {
      const m = url.match(/-(\d+)$/);
      if (m) fetched.push(parseInt(m[1], 10));
      await delay(30);
      return url;
    },
    loadImageBinary: async () => ({ naturalWidth: 800, naturalHeight: 1200 }),
  });

  loader.setFocusPage(1);
  // Immediately jump to page 15 before page 3,4 even leave queue
  await delay(5);
  loader.setFocusPage(15);
  await delay(300);

  assert.equal(fetched.includes(3), false, 'Stale page 3 should have been dropped from queue');
  assert.equal(fetched.includes(4), false, 'Stale page 4 should have been dropped from queue');
  assert.equal(loader.getState(15).status, 'loaded');
});

test('ImageLoader auto-retries once using nl token and falls back to error on second failure', async () => {
  const singlePages = {
    1: {
      currentPage: 1,
      totalImages: 2,
      imageUrl: 'https://bad-node.example/1.webp',
      nlToken: '49283-499352',
      isBandwidthLimit: false,
      nlVariant: {
        currentPage: 1,
        totalImages: 2,
        imageUrl: 'https://good-node.example/1.webp',
        nlToken: '49283-499352',
        isBandwidthLimit: false,
      },
    },
    2: {
      currentPage: 2,
      totalImages: 2,
      imageUrl: 'https://bad-node.example/2.webp',
      nlToken: '11111-22222',
      isBandwidthLimit: false,
      nlVariant: {
        currentPage: 2,
        totalImages: 2,
        imageUrl: 'https://still-bad-node.example/2.webp',
        nlToken: '11111-22222',
        isBandwidthLimit: false,
      },
    },
  };
  const mockParser = createMockParser({}, singlePages);
  const store = new GalleryStore({
    galleryUrl: 'https://exhentai.org/g/400/bbb/',
    gid: '400',
    totalImages: 2,
    itemsPerPage: 20,
    totalGalleryPages: 1,
    parser: mockParser,
    fetcher: async () => '',
  });
  store.seedFromParsedGallery({
    gid: '400',
    currentGalleryPage: 0,
    totalGalleryPages: 1,
    itemsPerPage: 20,
    totalImages: 2,
    items: [
      { page: 1, url: 'https://exhentai.org/s/a1/400-1', title: 'Page 1', thumb: null },
      { page: 2, url: 'https://exhentai.org/s/a2/400-2', title: 'Page 2', thumb: null },
    ],
  });

  const fetchedUrls = [];
  const loader = new ImageLoader({
    galleryStore: store,
    totalImages: 2,
    parser: mockParser,
    fetcher: async (url) => {
      fetchedUrls.push(url);
      return url;
    },
    loadImageBinary: async (imgUrl) => {
      if (imgUrl.includes('good-node')) return { naturalWidth: 900, naturalHeight: 1300 };
      throw new Error('broken node');
    },
  });

  loader.setFocusPage(1);
  await delay(120);

  assert.equal(loader.getState(1).status, 'loaded');
  assert.equal(loader.getState(1).imageUrl, 'https://good-node.example/1.webp');
  assert.equal(loader.getState(1).autoRetried, true);
  assert.ok(fetchedUrls.includes('https://exhentai.org/s/a1/400-1?nl=49283-499352'));

  assert.equal(loader.getState(2).status, 'error');
  assert.equal(loader.getState(2).autoRetried, true);
});

test('ImageLoader pauses auto-preloading on 509.gif and allows manual retry recovery', async () => {
  let return509 = true;
  const mockParser = {
    parseHtmlString: (html) => ({ html }),
    parseImagePageUrl: () => null,
    parseSinglePageDocument: (doc, url) => ({
      currentPage: 1,
      totalImages: 3,
      imageUrl: return509 ? 'https://ehgt.org/g/509.gif' : 'https://ok.example/1.webp',
      nlToken: null,
      isBandwidthLimit: return509,
    }),
    isBandwidthLimitUrl: (url) => /509\.gif/i.test(url || ''),
    appendNlParam: (url) => url,
  };
  const store = new GalleryStore({
    galleryUrl: 'https://exhentai.org/g/500/ccc/',
    gid: '500',
    totalImages: 3,
    itemsPerPage: 20,
    totalGalleryPages: 1,
    parser: mockParser,
    fetcher: async () => '',
  });
  store.seedFromParsedGallery({
    gid: '500',
    currentGalleryPage: 0,
    totalGalleryPages: 1,
    itemsPerPage: 20,
    totalImages: 3,
    items: [
      { page: 1, url: 'https://exhentai.org/s/a1/500-1', title: 'Page 1', thumb: null },
      { page: 2, url: 'https://exhentai.org/s/a2/500-2', title: 'Page 2', thumb: null },
      { page: 3, url: 'https://exhentai.org/s/a3/500-3', title: 'Page 3', thumb: null },
    ],
  });

  const events = [];
  const loader = new ImageLoader({
    galleryStore: store,
    totalImages: 3,
    maxConcurrent: 1,
    parser: mockParser,
    fetcher: async (url) => url,
    loadImageBinary: async () => ({ naturalWidth: 800, naturalHeight: 1200 }),
  });
  loader.onUpdate((e) => events.push(e));

  loader.setFocusPage(1);
  await delay(80);

  assert.equal(loader.pausedFor509, true);
  assert.equal(loader.getState(1).status, 'limit509');
  assert.equal(loader.getState(2).status, 'idle'); // Auto preload paused!
  assert.ok(events.some((e) => e.type === 'limit509' && e.paused === true));

  // Simulate user retrying after bandwidth recovers
  return509 = false;
  loader.retryPage(1);
  await delay(80);

  assert.equal(loader.getState(1).status, 'loaded');
  assert.equal(loader.pausedFor509, false);
});
