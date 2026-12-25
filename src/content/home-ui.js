(function (root) {
  'use strict';

  const ns = (root.EHReader = root.EHReader || {});
  const HOST_ID = 'eh-home-enhanced-host';
  const NATIVE_HIDE_STYLE_ID = 'eh-home-native-hide-style';
  const PREFETCH_BATCH_PAGES = 2;
  const PAGE_INTERVAL_MS = 800;
  const PREFETCH_TRIGGER_VH = 2.5;
  const INITIAL_PREFETCH_DELAY_MS = 300;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function getCategoryColor(cat) {
    if (ns.FavoritesUI && ns.FavoritesUI.getCategoryColor) {
      return ns.FavoritesUI.getCategoryColor(cat);
    }
    return '#5b6274';
  }

  const HOME_CSS = `
:host {
  all: initial;
  display: block;
  width: 100%;
  max-width: 1480px;
  margin: 10px auto 24px;
  padding: 0 12px;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
  color: #e8eaed;
  font-size: 13px;
  line-height: 1.4;
}
*, *::before, *::after { box-sizing: border-box; }

.eh-home-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 12px;
  margin-bottom: 12px;
  border-radius: 8px;
  border: 1px solid #454b5c;
  background: #252831;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
}
.eh-home-bar.light {
  background: #f2efea;
  border-color: #b8b19f;
  color: #433f38;
}
.eh-hb-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.eh-hb-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 5px;
  border: 1px solid #4d5466;
  background: #333742;
  color: #e8eaed;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.eh-home-bar.light .eh-hb-btn {
  background: #e6e2d8;
  border-color: #a89f8b;
  color: #3a3630;
}
.eh-hb-btn:hover { background: #414656; border-color: #6b748d; }
.eh-home-bar.light .eh-hb-btn:hover { background: #dbd6c9; }
.eh-hb-btn.active {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #e6efff;
}
.eh-hb-btn.fav-lib {
  background: #3f3321;
  border-color: #d4a14b;
  color: #ffe3a3;
}
.eh-hb-btn.fav-lib:hover {
  background: #524129;
}
.eh-hb-btn.hist-lib {
  background: #283548;
  border-color: #6b8fc9;
  color: #cfe0ff;
}
.eh-hb-btn.hist-lib:hover {
  background: #33455e;
}
.eh-home-bar.light .eh-hb-btn.hist-lib {
  background: #e1e8f3;
  border-color: #7c96be;
  color: #263d5e;
}
.eh-hb-status {
  font-size: 12px;
  color: #9fa7b8;
  font-variant-numeric: tabular-nums;
}
.eh-home-bar.light .eh-hb-status { color: #665f52; }

.eh-hb-slider-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #cfd4de;
  padding: 0 4px;
}
.eh-home-bar.light .eh-hb-slider-wrap { color: #433f38; }
.eh-hb-slider {
  width: 64px;
  height: 4px;
  accent-color: #7aa2f7;
  cursor: pointer;
}
.eh-hb-slider-val {
  min-width: 36px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  color: #e8eaed;
}
.eh-hb-slider-val:hover { color: #7aa2f7; }
.eh-home-bar.light .eh-hb-slider-val { color: #3a3630; }
.eh-home-bar.light .eh-hb-slider-val:hover { color: #5c0d11; }

/* Enhanced Grid */
.eh-home-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}
.eh-home-grid.size-large {
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 16px;
}
.eh-home-grid.hidden {
  display: none;
}

.eh-card {
  position: relative;
  display: flex;
  flex-direction: column;
  background: #252831;
  border: 1px solid #3c4150;
  border-radius: 9px;
  overflow: hidden;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}
.eh-card:hover {
  transform: translateY(-2px);
  border-color: #7aa2f7;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.38);
}
.eh-card.light {
  background: #fbfaf7;
  border-color: #cbc4b4;
  color: #3a3630;
}
.eh-card.light:hover { border-color: #5c0d11; }

.eh-cover-box {
  position: relative;
  width: 100%;
  aspect-ratio: 250 / 355;
  background: #17191f;
  overflow: hidden;
}
.eh-cover-link {
  display: block;
  width: 100%;
  height: 100%;
  text-decoration: none;
}
.eh-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s ease;
}
.eh-card:hover .eh-cover-img {
  transform: scale(1.03);
}
.eh-cover-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #7d8597;
  font-size: 12px;
}
.eh-cat-badge {
  position: absolute;
  top: 7px;
  left: 7px;
  padding: 2px 7px;
  border-radius: 4px;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.02em;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  pointer-events: none;
}
.eh-read-badge {
  position: absolute;
  bottom: 7px;
  left: 7px;
  z-index: 4;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(15, 18, 24, 0.88);
  border: 1px solid rgba(122, 162, 247, 0.55);
  color: #dbe8ff;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-decoration: none;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, transform 0.12s ease, color 0.12s ease;
}
.eh-read-badge:hover {
  background: rgba(47, 67, 110, 0.96);
  border-color: #7aa2f7;
  color: #ffffff;
  transform: translateY(-1px);
}
.eh-read-badge.completed {
  background: rgba(20, 48, 45, 0.9);
  border-color: rgba(115, 218, 202, 0.7);
  color: #9ff0e4;
}
.eh-read-badge.completed:hover {
  background: rgba(28, 70, 64, 0.96);
  border-color: #73daca;
  color: #e2fff9;
}

/* Favorite button cluster */
.eh-fav-cluster {
  position: absolute;
  top: 7px;
  right: 7px;
  display: inline-flex;
  align-items: stretch;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(20, 22, 29, 0.78);
  backdrop-filter: blur(4px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
}
.eh-fav-cluster.active {
  background: rgba(74, 29, 44, 0.88);
  border-color: rgba(247, 118, 142, 0.75);
}
.eh-fav-heart,
.eh-fav-menu {
  border: none;
  background: transparent;
  color: #f1f3f8;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 27px;
  padding: 0;
  font-family: inherit;
  transition: background-color 0.12s ease;
}
.eh-fav-heart {
  width: 28px;
  font-size: 14px;
}
.eh-fav-cluster.active .eh-fav-heart {
  color: #ff6b8b;
}
.eh-fav-menu {
  width: 19px;
  font-size: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.16);
  color: #cfd4de;
}
.eh-fav-heart:hover,
.eh-fav-menu:hover {
  background: rgba(255, 255, 255, 0.16);
}

.eh-card-info {
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
}
.eh-card-title {
  color: #eceff5;
  text-decoration: none;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.eh-card.light .eh-card-title { color: #2b2620; }
.eh-card-title:hover { color: #9ec0ff; }
.eh-card.light .eh-card-title:hover { color: #5c0d11; }

.eh-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: #9ba3b5;
  font-variant-numeric: tabular-nums;
}
.eh-card.light .eh-card-meta { color: #6c6558; }

.eh-tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}
.eh-tag-pill {
  padding: 1px 5px;
  border-radius: 3px;
  background: #333845;
  color: #c2c8d6;
  font-size: 10px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eh-fav-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(247, 118, 142, 0.16);
  border: 1px solid rgba(247, 118, 142, 0.45);
  color: #ffb8c6;
  font-size: 10px;
}
.eh-card.light .eh-fav-pill {
  background: rgba(92, 13, 17, 0.1);
  border-color: rgba(92, 13, 17, 0.35);
  color: #5c0d11;
}

/* Infinite Scroll Footer */
.eh-home-footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 12px 24px;
  color: #9ba3b5;
  font-size: 12px;
}
.eh-home-footer.hidden {
  display: none;
}
.eh-spinner {
  width: 22px;
  height: 22px;
  border: 2.5px solid #3c4252;
  border-top-color: #7aa2f7;
  border-radius: 50%;
  animation: eh-spin 0.8s linear infinite;
}
@keyframes eh-spin { to { transform: rotate(360deg); } }

/* Top-right floating scroll settings icon & panel */
.eh-float-wrap {
  position: fixed;
  top: 14px;
  right: 4px;
  z-index: 2147483620;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.eh-float-wrap.hidden {
  display: none;
}
.eh-float-fab {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid rgba(122, 162, 247, 0.45);
  background: rgba(37, 40, 49, 0.84);
  color: #e8eaed;
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  backdrop-filter: blur(5px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
}
.eh-float-fab:hover {
  background: rgba(47, 67, 110, 0.96);
  border-color: #7aa2f7;
  transform: scale(1.05);
}
.eh-float-wrap.light .eh-float-fab {
  background: rgba(242, 239, 234, 0.9);
  border-color: #9e937f;
  color: #3a3630;
}
.eh-float-wrap.light .eh-float-fab:hover {
  background: #e5e0d4;
  border-color: #5c0d11;
}
.eh-float-fab.hidden {
  display: none;
}
.eh-float-panel {
  width: 248px;
  display: none;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #4d5466;
  background: rgba(35, 38, 46, 0.96);
  color: #e8eaed;
  backdrop-filter: blur(8px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.52);
}
.eh-float-wrap.light .eh-float-panel {
  background: rgba(248, 245, 239, 0.97);
  border-color: #b4aa96;
  color: #3a3630;
}
.eh-float-panel.open {
  display: flex;
}
.eh-fp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid #3c4252;
}
.eh-float-wrap.light .eh-fp-head {
  border-bottom-color: #d4cbb9;
}
.eh-fp-title {
  font-size: 12px;
  font-weight: 700;
}
.eh-fp-close {
  width: 24px;
  height: 24px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: #aeb6c7;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.eh-fp-close:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}
.eh-float-wrap.light .eh-fp-close { color: #665f52; }
.eh-float-wrap.light .eh-fp-close:hover {
  background: rgba(0, 0, 0, 0.08);
  color: #2b2620;
}
.eh-fp-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.eh-fp-label-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #cfd4de;
}
.eh-float-wrap.light .eh-fp-label-line { color: #4a443b; }
.eh-fp-slider {
  width: 100%;
  accent-color: #7aa2f7;
  cursor: pointer;
}
.eh-fp-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
  border-top: 1px solid #3c4252;
}
.eh-float-wrap.light .eh-fp-foot { border-top-color: #d4cbb9; }
.eh-fp-hide-btn {
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid #4d5466;
  background: #2f3440;
  color: #cfd4de;
  font-size: 11px;
  font-family: inherit;
  cursor: pointer;
}
.eh-fp-hide-btn:hover {
  background: #3d4352;
  color: #fff;
}
.eh-float-wrap.light .eh-fp-hide-btn {
  background: #e6e2d8;
  border-color: #a89f8b;
  color: #3a3630;
}

/* Top-right row with live page indicator pill + settings icon */
.eh-float-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.eh-float-page-pill {
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(122, 162, 247, 0.35);
  background: rgba(31, 34, 43, 0.86);
  color: #dce3f0;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  backdrop-filter: blur(5px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
}
.eh-float-wrap.light .eh-float-page-pill {
  background: rgba(242, 239, 234, 0.92);
  border-color: #9e937f;
  color: #3a3630;
}
.eh-float-page-pill.hidden {
  display: none;
}
.eh-pill-spinner {
  width: 10px;
  height: 10px;
  border: 2px solid #485168;
  border-top-color: #7aa2f7;
  border-radius: 50%;
  animation: eh-spin 0.8s linear infinite;
  display: none;
  flex-shrink: 0;
}
.eh-float-panel.open {
  margin-top: 6px;
}

/* Cross-column page divider inside enhanced grid */
.eh-page-divider {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 6px 0 0;
  color: #96a0b5;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}
.eh-page-divider::before,
.eh-page-divider::after {
  content: '';
  height: 1px;
  flex: 1;
  background: #383e4e;
}
.eh-page-divider.light {
  color: #665f52;
}
.eh-page-divider.light::before,
.eh-page-divider.light::after {
  background: #c7beab;
}
`;

  class HomeUI {
    constructor(options) {
      const opts = options || {};
      this.parser = opts.parser || ns.Parser;
      this.storage = opts.storage || ns.Storage;
      this.favorites = opts.favorites || ns.Favorites;
      this.history = opts.history || ns.History || null;
      this.favoritesUI = opts.favoritesUI;
      this.settings = { ...(opts.settings || (this.storage && this.storage.DEFAULT_SETTINGS) || {}) };
      this.isLightTheme = typeof location !== 'undefined' && location.hostname === 'e-hentai.org';

      this.items = [];
      this.seenGids = new Set();
      this.cardEls = new Map(); // gid -> element
      this.nativeFavBtns = new Map(); // gid -> button element
      this.pageDividers = [];
      this.nextUrl = null;
      this.pagesLoaded = 1;
      this.currentViewPage = 1;
      this.inFlight = false;
      this.cooldownUntil = 0;
      this.lastError = '';
      this.favoritesData = this.favorites.makeDefaultData();
      this.historyData = this.history ? this.history.makeDefaultData() : { version: 1, items: {} };

      this.host = null;
      this.shadow = null;
      this.els = {};
      this.observer = null;
      this.unsubFav = null;
      this.unsubHistory = null;
      this._onKeyDownBound = null;
      this._onScrollBound = null;
      this._scrollRaf = 0;
      this._initialPrefetchTimer = 0;
      this.destroyed = false;
      this.floatingPanelOpen = false;
    }

    static shouldTriggerPrefetch({ scrollY, innerHeight, scrollHeight, triggerVh = PREFETCH_TRIGGER_VH }) {
      const vh = Math.max(0, Number(innerHeight) || 0);
      const sy = Math.max(0, Number(scrollY) || 0);
      const sh = Math.max(0, Number(scrollHeight) || 0);
      const remaining = sh - (sy + vh);
      return remaining <= Math.max(1200, vh * triggerVh);
    }

    init() {
      const listEl = document.querySelector('.itg.gld, table.itg');
      if (!listEl) return false;

      const parsed = this.parser.parseListDocument(document, location.href);
      if (!parsed.hasList) return false;

      this.nextUrl = parsed.nextUrl;
      this._ensurePageStyle();
      this._mountHost(listEl);

      // Load initial items from live DOM (0 extra requests!)
      this._appendItems(parsed.items, 1);
      this._injectNativeFavoriteButtons();

      this._applyLayoutState();
      this._setupObserver();

      this.favorites.getData().then((d) => {
        if (this.destroyed) return;
        this.favoritesData = d;
        this._syncAllFavoriteStates();
      });

      this.unsubFav = this.favorites.onChange((d) => {
        if (this.destroyed) return;
        this.favoritesData = d;
        this._syncAllFavoriteStates();
      });

      if (this.history) {
        this.history.getData().then((d) => {
          if (this.destroyed) return;
          this.historyData = d;
          this._syncAllHistoryStates();
        });
        this.unsubHistory = this.history.onChange((d) => {
          if (this.destroyed) return;
          this.historyData = d;
          this._syncAllHistoryStates();
        });
      }

      this._onKeyDownBound = (e) => this._handleKeyDown(e);
      window.addEventListener('keydown', this._onKeyDownBound, true);

      // Proactively prefetch next 2 pages shortly after load so fast scrolling stays smooth
      if (this.settings.homeEnhanced !== false && this.settings.homeInfiniteScroll !== false && this.nextUrl) {
        this._initialPrefetchTimer = setTimeout(() => {
          if (this.destroyed) return;
          if (this.settings.homeEnhanced !== false && this.settings.homeInfiniteScroll !== false && this.nextUrl) {
            this.loadNextPages(PREFETCH_BATCH_PAGES, { manual: false });
          }
        }, INITIAL_PREFETCH_DELAY_MS);
      }

      return true;
    }

    _ensurePageStyle() {
      if (document.getElementById(NATIVE_HIDE_STYLE_ID)) return;
      const style = document.createElement('style');
      style.id = NATIVE_HIDE_STYLE_ID;
      style.textContent = `
        body.eh-home-enhanced-active .itg,
        body.eh-home-enhanced-active .searchnav {
          display: none !important;
        }
        .eh-native-fav-btn {
          position: absolute;
          top: 6px;
          right: 6px;
          z-index: 5;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          border: 1px solid rgba(255,255,255,0.28);
          background: rgba(20,22,29,0.8);
          color: #f1f3f8;
          font-size: 13px;
          line-height: 1;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }
        .eh-native-fav-btn.active {
          background: rgba(74,29,44,0.92);
          border-color: #f7768e;
          color: #ff6b8b;
        }
      `;
      document.head.appendChild(style);
    }

    _mountHost(listEl) {
      const existing = document.getElementById(HOST_ID);
      if (existing) existing.remove();

      const host = document.createElement('div');
      host.id = HOST_ID;
      const shadow = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = HOME_CSS;
      shadow.appendChild(style);

      // Control Toolbar
      const bar = el('div', `eh-home-bar${this.isLightTheme ? ' light' : ''}`);
      const leftGroup = el('div', 'eh-hb-group');
      const rightGroup = el('div', 'eh-hb-group');

      const btnEnhanced = el('button', 'eh-hb-btn', '強化大圖網格');
      btnEnhanced.addEventListener('click', () => this._toggleEnhanced());

      const btnSizeM = el('button', 'eh-hb-btn', '中');
      btnSizeM.title = '中等卡片尺寸';
      btnSizeM.addEventListener('click', () => this._setCardSize('medium'));

      const btnSizeL = el('button', 'eh-hb-btn', '大');
      btnSizeL.title = '大型卡片尺寸';
      btnSizeL.addEventListener('click', () => this._setCardSize('large'));

      const btnInf = el('button', 'eh-hb-btn', '無限捲動：開');
      btnInf.addEventListener('click', () => this._toggleInfinite());

      const clampLocal = (v, min, max, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
      };

      const scrollWrap = el('div', 'eh-hb-slider-wrap');
      const scrollLabel = el('span', '', '上下');
      const scrollSlider = document.createElement('input');
      scrollSlider.type = 'range';
      scrollSlider.className = 'eh-hb-slider';
      scrollSlider.min = '10';
      scrollSlider.max = '150';
      scrollSlider.step = '5';
      scrollSlider.title = '首頁 ↑/↓ (W/S) 捲動距離 (10–150%)';
      const scrollVal = el('span', 'eh-hb-slider-val', '40%');
      scrollVal.title = '點擊重設為 40%';
      scrollSlider.addEventListener('input', () => {
        const v = clampLocal(scrollSlider.value, 10, 150, 40);
        this.settings.homeScrollStep = v;
        scrollVal.textContent = `${v}%`;
        if (this.els.fpScrollSlider) {
          this.els.fpScrollSlider.value = String(v);
          this.els.fpScrollVal.textContent = `${v}%`;
        }
      });
      scrollSlider.addEventListener('change', () => {
        const v = clampLocal(scrollSlider.value, 10, 150, 40);
        this._persistSettings({ homeScrollStep: v });
      });
      scrollVal.addEventListener('click', () => {
        this._persistSettings({ homeScrollStep: 40 });
        this._applyLayoutState();
      });
      scrollWrap.append(scrollLabel, scrollSlider, scrollVal);

      const fastWrap = el('div', 'eh-hb-slider-wrap');
      const fastLabel = el('span', '', '左右');
      const fastSlider = document.createElement('input');
      fastSlider.type = 'range';
      fastSlider.className = 'eh-hb-slider';
      fastSlider.min = '30';
      fastSlider.max = '300';
      fastSlider.step = '5';
      fastSlider.title = '首頁 →/← (D/A) 快速長距離捲動 (30–300%)';
      const fastVal = el('span', 'eh-hb-slider-val', '100%');
      fastVal.title = '點擊重設為 100%';
      fastSlider.addEventListener('input', () => {
        const v = clampLocal(fastSlider.value, 30, 300, 100);
        this.settings.homeFastScrollStep = v;
        fastVal.textContent = `${v}%`;
        if (this.els.fpFastSlider) {
          this.els.fpFastSlider.value = String(v);
          this.els.fpFastVal.textContent = `${v}%`;
        }
      });
      fastSlider.addEventListener('change', () => {
        const v = clampLocal(fastSlider.value, 30, 300, 100);
        this._persistSettings({ homeFastScrollStep: v });
      });
      fastVal.addEventListener('click', () => {
        this._persistSettings({ homeFastScrollStep: 100 });
        this._applyLayoutState();
      });
      fastWrap.append(fastLabel, fastSlider, fastVal);

      leftGroup.append(btnEnhanced, btnSizeM, btnSizeL, btnInf, scrollWrap, fastWrap);

      const status = el('span', 'eh-hb-status', '');
      const btnFloatToggle = el('button', 'eh-hb-btn', '浮動鈕：開');
      btnFloatToggle.title = '顯示或隱藏右上角浮動捲動設定圖示';
      btnFloatToggle.addEventListener('click', () => {
        const next = this.settings.homeFloatingScrollBtn === false;
        if (!next) this.floatingPanelOpen = false;
        this._persistSettings({ homeFloatingScrollBtn: next });
        this._applyLayoutState();
      });

      const btnHistory = el('button', 'eh-hb-btn hist-lib', '🕒 歷史 (0)');
      btnHistory.title = '開啟閱讀歷史紀錄';
      btnHistory.addEventListener('click', () => {
        if (this.favoritesUI) this.favoritesUI.openLibrary({ tab: 'history' });
      });

      const btnLib = el('button', 'eh-hb-btn fav-lib', '★ 收藏庫 (0)');
      btnLib.addEventListener('click', () => {
        if (this.favoritesUI) this.favoritesUI.openLibrary();
      });

      rightGroup.append(status, btnFloatToggle, btnHistory, btnLib);
      bar.append(leftGroup, rightGroup);

      // Enhanced Grid
      const grid = el('div', 'eh-home-grid');

      // Footer / Infinite Scroll Sentinel
      const footer = el('div', 'eh-home-footer');
      const sentinel = el('div', '');
      sentinel.style.height = '1px';
      const footerText = el('span', '', '');
      const spinner = el('div', 'eh-spinner');
      spinner.style.display = 'none';
      const btnLoadMore = el('button', 'eh-hb-btn', '載入下 2 頁');
      btnLoadMore.addEventListener('click', () => this.loadNextPages(PREFETCH_BATCH_PAGES, { manual: true }));
      footer.append(sentinel, spinner, footerText, btnLoadMore);

      // Top-right floating row: live page indicator pill + scroll settings icon & expandable panel
      const floatWrap = el('div', `eh-float-wrap${this.isLightTheme ? ' light' : ''}`);
      const floatRow = el('div', 'eh-float-row');

      const floatPagePill = el('div', 'eh-float-page-pill');
      floatPagePill.title = '目前檢視頁數 / 已預載總頁數';
      const floatPillSpinner = el('span', 'eh-pill-spinner');
      const floatPageText = el('span', '', 'P1 / 共 1 頁');
      floatPagePill.append(floatPillSpinner, floatPageText);

      const floatFab = el('button', 'eh-float-fab', '⚙');
      floatFab.type = 'button';
      floatFab.title = '首頁上下／左右鍵捲動距離設定';
      floatFab.addEventListener('click', () => {
        this.floatingPanelOpen = true;
        this._applyLayoutState();
      });

      const floatPanel = el('div', 'eh-float-panel');
      const fpHead = el('div', 'eh-fp-head');
      fpHead.appendChild(el('span', 'eh-fp-title', '首頁按鍵捲動距離'));
      const fpClose = el('button', 'eh-fp-close', '✕');
      fpClose.type = 'button';
      fpClose.title = '收合為浮動圖示';
      fpClose.addEventListener('click', () => {
        this.floatingPanelOpen = false;
        this._applyLayoutState();
      });
      fpHead.appendChild(fpClose);

      const fpRow1 = el('div', 'eh-fp-row');
      const fpLine1 = el('div', 'eh-fp-label-line');
      const fpScrollVal = el('span', 'eh-hb-slider-val', '40%');
      fpScrollVal.title = '點擊重設為 40%';
      fpLine1.append(el('span', '', '上下鍵 (↑/↓, W/S)'), fpScrollVal);
      const fpScrollSlider = document.createElement('input');
      fpScrollSlider.type = 'range';
      fpScrollSlider.className = 'eh-fp-slider';
      fpScrollSlider.min = '10';
      fpScrollSlider.max = '150';
      fpScrollSlider.step = '5';
      fpScrollSlider.addEventListener('input', () => {
        const v = clampLocal(fpScrollSlider.value, 10, 150, 40);
        this.settings.homeScrollStep = v;
        scrollSlider.value = String(v);
        scrollVal.textContent = `${v}%`;
        fpScrollVal.textContent = `${v}%`;
      });
      fpScrollSlider.addEventListener('change', () => {
        const v = clampLocal(fpScrollSlider.value, 10, 150, 40);
        this._persistSettings({ homeScrollStep: v });
      });
      fpScrollVal.addEventListener('click', () => {
        this._persistSettings({ homeScrollStep: 40 });
        this._applyLayoutState();
      });
      fpRow1.append(fpLine1, fpScrollSlider);

      const fpRow2 = el('div', 'eh-fp-row');
      const fpLine2 = el('div', 'eh-fp-label-line');
      const fpFastVal = el('span', 'eh-hb-slider-val', '100%');
      fpFastVal.title = '點擊重設為 100%';
      fpLine2.append(el('span', '', '左右鍵快捲 (→/←, D/A)'), fpFastVal);
      const fpFastSlider = document.createElement('input');
      fpFastSlider.type = 'range';
      fpFastSlider.className = 'eh-fp-slider';
      fpFastSlider.min = '30';
      fpFastSlider.max = '300';
      fpFastSlider.step = '5';
      fpFastSlider.addEventListener('input', () => {
        const v = clampLocal(fpFastSlider.value, 30, 300, 100);
        this.settings.homeFastScrollStep = v;
        fastSlider.value = String(v);
        fastVal.textContent = `${v}%`;
        fpFastVal.textContent = `${v}%`;
      });
      fpFastSlider.addEventListener('change', () => {
        const v = clampLocal(fpFastSlider.value, 30, 300, 100);
        this._persistSettings({ homeFastScrollStep: v });
      });
      fpFastVal.addEventListener('click', () => {
        this._persistSettings({ homeFastScrollStep: 100 });
        this._applyLayoutState();
      });
      fpRow2.append(fpLine2, fpFastSlider);

      const fpFoot = el('div', 'eh-fp-foot');
      const fpHideBtn = el('button', 'eh-fp-hide-btn', '隱藏浮動按鈕');
      fpHideBtn.type = 'button';
      fpHideBtn.addEventListener('click', () => {
        this.floatingPanelOpen = false;
        this._persistSettings({ homeFloatingScrollBtn: false });
        this._applyLayoutState();
      });
      fpFoot.appendChild(fpHideBtn);

      floatPanel.append(fpHead, fpRow1, fpRow2, fpFoot);
      floatRow.append(floatPagePill, floatFab);
      floatWrap.append(floatRow, floatPanel);

      shadow.append(bar, grid, footer, floatWrap);

      // Insert cleanly before native .itg (keeps #toppane and #searchbox intact!)
      const parent = listEl.parentNode;
      if (parent) {
        parent.insertBefore(host, listEl);
      }

      this.host = host;
      this.shadow = shadow;
      this.els = {
        bar,
        btnEnhanced,
        btnSizeM,
        btnSizeL,
        btnInf,
        scrollSlider,
        scrollVal,
        fastSlider,
        fastVal,
        status,
        btnFloatToggle,
        btnHistory,
        btnLib,
        grid,
        footer,
        sentinel,
        footerText,
        spinner,
        btnLoadMore,
        floatWrap,
        floatPagePill,
        floatPillSpinner,
        floatPageText,
        floatFab,
        floatPanel,
        fpScrollSlider,
        fpScrollVal,
        fpFastSlider,
        fpFastVal,
      };
    }

    _persistSettings(partial) {
      this.settings = { ...this.settings, ...partial };
      if (this.storage && this.storage.saveSettings) {
        this.storage.saveSettings(partial);
      }
    }

    applyExternalSettings(nextSettings) {
      if (!nextSettings) return;
      this.settings = { ...this.settings, ...nextSettings };
      this._applyLayoutState();
    }

    _toggleEnhanced() {
      this._persistSettings({ homeEnhanced: !this.settings.homeEnhanced });
      this._applyLayoutState();
    }

    _setCardSize(size) {
      const next = size === 'large' ? 'large' : 'medium';
      this._persistSettings({ homeCardSize: next });
      this._applyLayoutState();
    }

    _toggleInfinite() {
      this._persistSettings({ homeInfiniteScroll: !this.settings.homeInfiniteScroll });
      this._applyLayoutState();
    }

    _applyLayoutState() {
      const enhanced = this.settings.homeEnhanced !== false;
      const inf = this.settings.homeInfiniteScroll !== false;
      const size = this.settings.homeCardSize === 'large' ? 'large' : 'medium';

      document.body.classList.toggle('eh-home-enhanced-active', enhanced);
      this.els.grid.classList.toggle('hidden', !enhanced);
      this.els.grid.classList.toggle('size-large', size === 'large');
      this.els.footer.classList.toggle('hidden', !enhanced);

      this.els.btnEnhanced.classList.toggle('active', enhanced);
      this.els.btnEnhanced.textContent = enhanced ? '強化大圖網格' : '原版排版';

      this.els.btnSizeM.style.display = enhanced ? '' : 'none';
      this.els.btnSizeL.style.display = enhanced ? '' : 'none';
      this.els.btnSizeM.classList.toggle('active', size === 'medium');
      this.els.btnSizeL.classList.toggle('active', size === 'large');

      this.els.btnInf.style.display = enhanced ? '' : 'none';
      this.els.btnInf.classList.toggle('active', inf);
      this.els.btnInf.textContent = inf ? '無限捲動：開' : '無限捲動：關';

      const sRaw = Number(this.settings.homeScrollStep);
      const sStep = Number.isFinite(sRaw) ? Math.min(150, Math.max(10, Math.round(sRaw))) : 40;
      this.els.scrollSlider.value = String(sStep);
      this.els.scrollVal.textContent = `${sStep}%`;
      this.els.fpScrollSlider.value = String(sStep);
      this.els.fpScrollVal.textContent = `${sStep}%`;

      const fRaw = Number(this.settings.homeFastScrollStep);
      const fStep = Number.isFinite(fRaw) ? Math.min(300, Math.max(30, Math.round(fRaw))) : 100;
      this.els.fastSlider.value = String(fStep);
      this.els.fastVal.textContent = `${fStep}%`;
      this.els.fpFastSlider.value = String(fStep);
      this.els.fpFastVal.textContent = `${fStep}%`;

      const showFloat = this.settings.homeFloatingScrollBtn !== false;
      this.els.btnFloatToggle.classList.toggle('active', showFloat);
      this.els.btnFloatToggle.textContent = showFloat ? '浮動鈕：開' : '浮動鈕：關';
      this.els.floatWrap.classList.toggle('hidden', !showFloat && !enhanced);
      if (!showFloat) this.floatingPanelOpen = false;
      this.els.floatPagePill.classList.toggle('hidden', !enhanced);
      this.els.floatFab.classList.toggle('hidden', !showFloat || this.floatingPanelOpen);
      this.els.floatPanel.classList.toggle('open', showFloat && this.floatingPanelOpen);

      this._updateFooter();
    }

    _updatePageIndicators() {
      if (!this.els.status) return;
      this.els.status.textContent = `已載入 ${this.items.length} 本（共 ${this.pagesLoaded} 頁）`;
      if (this.els.floatPillSpinner) {
        this.els.floatPillSpinner.style.display = this.inFlight ? 'inline-block' : 'none';
      }
      if (this.els.floatPageText) {
        this.els.floatPageText.textContent = this.inFlight
          ? `P${this.currentViewPage} / 共 ${this.pagesLoaded} 頁 · 預載第 ${this.pagesLoaded + 1} 頁…`
          : `P${this.currentViewPage} / 共 ${this.pagesLoaded} 頁 · ${this.items.length} 本`;
      }
    }

    _updateVisiblePageNumber() {
      if (this.destroyed || this.settings.homeEnhanced === false) return;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const threshold = vh * 0.45;
      let activePage = 1;
      for (const divider of this.pageDividers) {
        const rect = divider.getBoundingClientRect();
        if (rect.top <= threshold) {
          const p = Number(divider.dataset.pageNum);
          if (Number.isFinite(p) && p >= activePage) activePage = p;
        }
      }
      if (activePage !== this.currentViewPage) {
        this.currentViewPage = activePage;
        this._updatePageIndicators();
      }
    }

    _updateFooter() {
      this._updatePageIndicators();

      if (this.inFlight) {
        this.els.spinner.style.display = 'block';
        this.els.footerText.textContent = `正在預載第 ${this.pagesLoaded + 1} 頁…`;
        this.els.btnLoadMore.style.display = 'none';
        return;
      }

      this.els.spinner.style.display = 'none';

      if (!this.nextUrl) {
        this.els.footerText.textContent = '已到達最後一頁';
        this.els.btnLoadMore.style.display = 'none';
        return;
      }

      if (this.lastError) {
        this.els.footerText.textContent = `載入失敗：${this.lastError}`;
        this.els.btnLoadMore.textContent = '重試載入下 2 頁';
        this.els.btnLoadMore.style.display = '';
        return;
      }

      this.els.footerText.textContent =
        this.settings.homeInfiniteScroll !== false ? '接近底部將提前連續預載 2 頁' : '自動捲動已關閉';
      this.els.btnLoadMore.textContent = '載入下 2 頁';
      this.els.btnLoadMore.style.display = '';
    }

    _appendItems(newItems, pageNum = 1) {
      const uniqueNew = [];
      for (const item of newItems || []) {
        if (!item || !item.gid || this.seenGids.has(item.gid)) continue;
        this.seenGids.add(item.gid);
        uniqueNew.push(item);
      }

      if (uniqueNew.length > 0 && pageNum >= 2) {
        const startIdx = this.items.length + 1;
        const endIdx = this.items.length + uniqueNew.length;
        const divider = el(
          'div',
          `eh-page-divider${this.isLightTheme ? ' light' : ''}`,
          `第 ${pageNum} 頁（第 ${startIdx}–${endIdx} 本）`
        );
        divider.dataset.pageNum = String(pageNum);
        this.els.grid.appendChild(divider);
        this.pageDividers.push(divider);
      }

      for (const item of uniqueNew) {
        this.items.push(item);
        const card = this._createCard(item);
        card.dataset.pageNum = String(pageNum);
        this.cardEls.set(item.gid, card);
        this.els.grid.appendChild(card);
      }

      this._updateFooter();
    }

    _createCard(item) {
      const card = el('div', `eh-card${this.isLightTheme ? ' light' : ''}`);
      card.dataset.gid = item.gid;
      card.dataset.url = item.url || '';

      const coverBox = el('div', 'eh-cover-box');
      const coverLink = el('a', 'eh-cover-link');
      coverLink.href = item.url;
      coverLink.title = item.title;

      if (item.coverUrl) {
        const img = el('img', 'eh-cover-img');
        img.src = item.coverUrl;
        img.alt = item.title;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
          img.replaceWith(el('div', 'eh-cover-fallback', '封面無法載入'));
        });
        coverLink.appendChild(img);
      } else {
        coverLink.appendChild(el('div', 'eh-cover-fallback', '無封面預覽'));
      }
      coverBox.appendChild(coverLink);

      if (item.siteCategory) {
        const badge = el('span', 'eh-cat-badge', item.siteCategory);
        badge.style.background = getCategoryColor(item.siteCategory);
        coverBox.appendChild(badge);
      }

      // Favorite action cluster (Heart = quick add / open popover, Caret = always open category popover)
      const favCluster = el('div', 'eh-fav-cluster');
      const heartBtn = el('button', 'eh-fav-heart', '♡');
      heartBtn.type = 'button';
      heartBtn.title = '一鍵收藏（已收藏時開啟分類選單）';
      heartBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isFav = Boolean(this.favoritesData.items[item.gid]);
        if (!isFav) {
          await this.favorites.quickAddFavorite(item);
        } else if (this.favoritesUI) {
          this.favoritesUI.openCategoryPopover(favCluster.getBoundingClientRect(), item);
        }
      });

      const menuBtn = el('button', 'eh-fav-menu', '▾');
      menuBtn.type = 'button';
      menuBtn.title = '選擇收藏分類';
      menuBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.favoritesUI) {
          this.favoritesUI.openCategoryPopover(favCluster.getBoundingClientRect(), item);
        }
      });
      favCluster.append(heartBtn, menuBtn);
      coverBox.appendChild(favCluster);

      // Card info panel
      const info = el('div', 'eh-card-info');
      const titleLink = el('a', 'eh-card-title', item.title);
      titleLink.href = item.url;
      titleLink.title = item.title;

      const meta = el('div', 'eh-card-meta');
      meta.append(
        el('span', '', item.pages > 0 ? `${item.pages} 頁` : ''),
        el('span', '', item.posted || '')
      );

      info.append(titleLink, meta);

      if (Array.isArray(item.tags) && item.tags.length > 0) {
        const tagRow = el('div', 'eh-tag-row');
        for (const t of item.tags.slice(0, 4)) {
          tagRow.appendChild(el('span', 'eh-tag-pill', t));
        }
        info.appendChild(tagRow);
      }

      const favRow = el('div', 'eh-tag-row eh-fav-pills-row');
      info.appendChild(favRow);

      card.append(coverBox, info);
      this._updateCardFavoriteState(card, item.gid);
      this._updateCardHistoryState(card, item.gid);
      return card;
    }

    _updateCardFavoriteState(card, gid) {
      const favItem = this.favoritesData.items[String(gid)];
      const cluster = card.querySelector('.eh-fav-cluster');
      const heart = card.querySelector('.eh-fav-heart');
      const pillsRow = card.querySelector('.eh-fav-pills-row');
      if (cluster) cluster.classList.toggle('active', Boolean(favItem));
      if (heart) heart.textContent = favItem ? '♥' : '♡';
      if (pillsRow) {
        pillsRow.textContent = '';
        if (favItem) {
          const catMap = new Map(this.favoritesData.categories.map((c) => [c.id, c.name]));
          for (const cid of favItem.categoryIds) {
            const cname = catMap.get(cid);
            if (cname) pillsRow.appendChild(el('span', 'eh-fav-pill', `★ ${cname}`));
          }
        }
      }
    }

    _injectNativeFavoriteButtons() {
      const nativeCards = document.querySelectorAll('.itg.gld .gl1t');
      for (const node of nativeCards) {
        const meta = this.parser.parseListDocument(
          {
            querySelector: (s) => (s === '.itg.gld' ? { querySelectorAll: () => [node] } : null),
          },
          location.href
        ).items[0];
        if (!meta || !meta.gid) continue;

        const thumbWrap = node.querySelector('.gl3t') || node;
        if (getComputedStyle(thumbWrap).position === 'static') {
          thumbWrap.style.position = 'relative';
        }
        if (thumbWrap.querySelector('.eh-native-fav-btn')) continue;

        const btn = el('button', 'eh-native-fav-btn', '♡');
        btn.type = 'button';
        btn.title = '收藏 / 分類';
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const isFav = Boolean(this.favoritesData.items[meta.gid]);
          if (!isFav) {
            await this.favorites.quickAddFavorite(meta);
          } else if (this.favoritesUI) {
            this.favoritesUI.openCategoryPopover(btn.getBoundingClientRect(), meta);
          }
        });
        thumbWrap.appendChild(btn);
        this.nativeFavBtns.set(meta.gid, btn);
      }
    }

    _syncAllFavoriteStates() {
      const totalFavs = Object.keys(this.favoritesData.items).length;
      if (this.els.btnLib) {
        this.els.btnLib.textContent = `★ 收藏庫 (${totalFavs})`;
      }
      for (const [gid, card] of this.cardEls.entries()) {
        this._updateCardFavoriteState(card, gid);
      }
      for (const [gid, btn] of this.nativeFavBtns.entries()) {
        const isFav = Boolean(this.favoritesData.items[String(gid)]);
        btn.classList.toggle('active', isFav);
        btn.textContent = isFav ? '♥' : '♡';
      }
    }

    _updateCardHistoryState(card, gid) {
      const coverBox = card.querySelector('.eh-cover-box');
      if (!coverBox) return;
      const existing = coverBox.querySelector('.eh-read-badge');
      const histItem = this.historyData && this.historyData.items ? this.historyData.items[String(gid)] : null;
      if (!histItem) {
        if (existing) existing.remove();
        return;
      }
      const completed = this.history && typeof this.history.isCompleted === 'function'
        ? this.history.isCompleted(histItem)
        : Boolean(histItem.pages > 0 && histItem.lastPage >= histItem.pages);
      const targetPage = completed ? 1 : histItem.lastPage;
      const baseUrl = card.dataset.url || histItem.url || '';
      const resumeUrl =
        this.parser && typeof this.parser.buildResumeGalleryUrl === 'function'
          ? this.parser.buildResumeGalleryUrl(baseUrl, targetPage)
          : baseUrl
            ? `${baseUrl.replace(/#.*$/, '')}#eh-resume=${Math.max(1, Math.floor(Number(targetPage) || 1))}`
            : '#';
      const label = completed
        ? '✓ 已讀完 · 重讀'
        : histItem.pages > 0
          ? `▶ 續讀 ${histItem.lastPage}/${histItem.pages}`
          : `▶ 續讀第 ${histItem.lastPage} 頁`;
      const badge = existing || el('a', 'eh-read-badge', '');
      badge.className = `eh-read-badge${completed ? ' completed' : ''}`;
      badge.href = resumeUrl;
      badge.textContent = label;
      badge.title = completed
        ? '點擊從第 1 頁重新開啟閱讀器'
        : `點擊直接從第 ${histItem.lastPage} 頁繼續閱讀`;
      if (!existing) {
        badge.addEventListener('click', (e) => {
          e.stopPropagation();
        });
        coverBox.appendChild(badge);
      }
    }

    _syncAllHistoryStates() {
      const total = this.historyData && this.historyData.items ? Object.keys(this.historyData.items).length : 0;
      if (this.els.btnHistory) {
        this.els.btnHistory.textContent = `🕒 歷史 (${total})`;
      }
      for (const [gid, card] of this.cardEls.entries()) {
        this._updateCardHistoryState(card, gid);
      }
    }

    _checkPrefetchTrigger() {
      if (this.destroyed || this.inFlight || !this.nextUrl) return;
      if (this.settings.homeEnhanced === false || this.settings.homeInfiniteScroll === false) return;
      const shouldLoad = HomeUI.shouldTriggerPrefetch({
        scrollY: window.scrollY || window.pageYOffset || 0,
        innerHeight: window.innerHeight || document.documentElement.clientHeight || 800,
        scrollHeight: document.documentElement.scrollHeight || document.body.scrollHeight || 0,
      });
      if (shouldLoad) {
        this.loadNextPages(PREFETCH_BATCH_PAGES, { manual: false });
      }
    }

    _setupObserver() {
      if (typeof IntersectionObserver !== 'undefined' && this.els.sentinel) {
        this.observer = new IntersectionObserver(
          (entries) => {
            if (this.destroyed || this.settings.homeEnhanced === false) return;
            if (this.settings.homeInfiniteScroll === false) return;
            if (entries.some((e) => e.isIntersecting)) {
              this.loadNextPages(PREFETCH_BATCH_PAGES, { manual: false });
            }
          },
          { rootMargin: '2200px 0px' }
        );
        this.observer.observe(this.els.sentinel);
      }

      this._onScrollBound = () => {
        if (this._scrollRaf) return;
        this._scrollRaf = requestAnimationFrame(() => {
          this._scrollRaf = 0;
          this._updateVisiblePageNumber();
          this._checkPrefetchTrigger();
        });
      };
      window.addEventListener('scroll', this._onScrollBound, { passive: true });
    }

    async loadNextPage(opts = {}) {
      return this.loadNextPages(PREFETCH_BATCH_PAGES, opts);
    }

    async loadNextPages(count = PREFETCH_BATCH_PAGES, { manual = false } = {}) {
      if (this.destroyed || this.inFlight || !this.nextUrl) return;
      const totalSteps = Math.max(1, Math.floor(Number(count) || 1));

      this.inFlight = true;
      this.lastError = '';
      this._updateFooter();

      try {
        for (let step = 0; step < totalSteps; step++) {
          if (this.destroyed || !this.nextUrl) break;
          if (!manual && (this.settings.homeEnhanced === false || this.settings.homeInfiniteScroll === false)) {
            break;
          }

          if (step > 0 || !manual) {
            const waitMs = this.cooldownUntil - Date.now();
            if (waitMs > 0) {
              await sleep(waitMs);
              if (this.destroyed || !this.nextUrl) break;
              if (!manual && (this.settings.homeEnhanced === false || this.settings.homeInfiniteScroll === false)) {
                break;
              }
            }
          }

          const targetUrl = this.nextUrl;
          this._updateFooter();
          const res = await fetch(targetUrl, { credentials: 'include' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const html = await res.text();
          if (this.destroyed) break;
          const doc = this.parser.parseHtmlString(html);
          const parsed = this.parser.parseListDocument(doc, targetUrl);
          this.pagesLoaded++;
          this.nextUrl = parsed.nextUrl === targetUrl ? null : parsed.nextUrl;
          this._appendItems(parsed.items, this.pagesLoaded);
          this.cooldownUntil = Date.now() + PAGE_INTERVAL_MS;
        }
      } catch (err) {
        this.lastError = (err && err.message) || '網路錯誤';
      } finally {
        this.inFlight = false;
        this._updateFooter();
        this._updateVisiblePageNumber();
      }
    }

    _handleKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.favoritesUI && this.favoritesUI.isOpen()) return;
      const path = e.composedPath ? e.composedPath() : [e.target];
      const realTarget = path[0];
      if (
        realTarget &&
        (realTarget.tagName === 'INPUT' ||
          realTarget.tagName === 'TEXTAREA' ||
          realTarget.tagName === 'SELECT' ||
          realTarget.isContentEditable)
      ) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const shortPctRaw = Number(this.settings.homeScrollStep);
      const shortPct = Number.isFinite(shortPctRaw) ? Math.min(150, Math.max(10, shortPctRaw)) : 40;
      const fastPctRaw = Number(this.settings.homeFastScrollStep);
      const fastPct = Number.isFinite(fastPctRaw) ? Math.min(300, Math.max(30, fastPctRaw)) : 100;

      const shortStep = Math.max(40, Math.round(vh * (shortPct / 100)));
      const fastStep = Math.max(80, Math.round(vh * (fastPct / 100)));

      if (key === 'ArrowDown' || lower === 's') {
        e.preventDefault();
        window.scrollBy({ top: shortStep, behavior: 'smooth' });
        setTimeout(() => this._checkPrefetchTrigger(), 120);
      } else if (key === 'ArrowUp' || lower === 'w') {
        e.preventDefault();
        window.scrollBy({ top: -shortStep, behavior: 'smooth' });
      } else if (key === 'ArrowRight' || lower === 'd') {
        e.preventDefault();
        window.scrollBy({ top: fastStep, behavior: 'smooth' });
        setTimeout(() => this._checkPrefetchTrigger(), 120);
      } else if (key === 'ArrowLeft' || lower === 'a') {
        e.preventDefault();
        window.scrollBy({ top: -fastStep, behavior: 'smooth' });
      }
    }

    destroy() {
      this.destroyed = true;
      clearTimeout(this._initialPrefetchTimer);
      cancelAnimationFrame(this._scrollRaf);
      if (this.observer) this.observer.disconnect();
      if (this.unsubFav) this.unsubFav();
      if (this.unsubHistory) this.unsubHistory();
      if (this._onKeyDownBound) {
        window.removeEventListener('keydown', this._onKeyDownBound, true);
        this._onKeyDownBound = null;
      }
      if (this._onScrollBound) {
        window.removeEventListener('scroll', this._onScrollBound);
        this._onScrollBound = null;
      }
      document.body.classList.remove('eh-home-enhanced-active');
      if (this.host && this.host.parentNode) this.host.parentNode.removeChild(this.host);
    }
  }

  HomeUI.PREFETCH_BATCH_PAGES = PREFETCH_BATCH_PAGES;
  HomeUI.PAGE_INTERVAL_MS = PAGE_INTERVAL_MS;
  HomeUI.PREFETCH_TRIGGER_VH = PREFETCH_TRIGGER_VH;

  ns.HomeUI = HomeUI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HomeUI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
