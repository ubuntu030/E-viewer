(function (root) {
  'use strict';

  const HOST_ID = 'eh-comic-reader-host';
  const SIDEBAR_MIN = 140;
  const SIDEBAR_MAX = 420;
  const AUTO_BOUNDARY_THRESHOLD = 4;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  class ReaderUI {
    constructor(options) {
      const opts = options || {};
      this.galleryStore = opts.galleryStore;
      this.imageLoader = opts.imageLoader;
      this.storage = opts.storage || (root.EHReader && root.EHReader.Storage);
      this.favorites = opts.favorites || (root.EHReader && root.EHReader.Favorites);
      this.history = opts.history || (root.EHReader && root.EHReader.History) || null;
      this.favoritesUI = opts.favoritesUI || null;
      this.galleryMeta = opts.galleryMeta || null;
      this.favoritesData = this.favorites ? this.favorites.makeDefaultData() : null;
      this._historySessionRecorded = false;
      this.styles = opts.styles || (root.EHReader && root.EHReader.READER_STYLES) || '';
      this.initialPage = Math.max(1, Number(opts.initialPage) || 1);
      this.settings = { ...(opts.settings || (this.storage && this.storage.DEFAULT_SETTINGS) || {}) };
      this.onClose = typeof opts.onClose === 'function' ? opts.onClose : () => {};

      this.currentPage = this.initialPage;
      this.destroyed = false;
      this.prevDocOverflow = '';

      this.host = null;
      this.shadow = null;
      this.els = {};

      this.thumbCards = new Map(); // pageNum -> element
      this.pageSlots = new Map(); // pageNum -> element
      this.unsubStore = null;
      this.unsubLoader = null;
      this.unsubFav = null;
      this.sidebarObserver = null;
      this.stripGapObserver = null;
      this.resizeObserver = null;
      this.leadingGapCard = null;
      this.trailingGapCard = null;

      this.scrollRaf = 0;
      this.progressTimer = 0;
      this.toastTimer = 0;
      this.isSidebarHovered = false;
      this.pendingScrollToPage = this.initialPage;
      this.lastAnchorPreserve = false;

      const initGp = this.galleryStore.getGalleryPageForComicPage(this.initialPage);
      this.visibleWindow = this.galleryStore.expandContiguousWindow(initGp, initGp);
    }

    static computeBidirectionalBoundaryTargets({
      pageNum,
      windowStartGp,
      windowEndGp,
      itemsPerPage,
      totalImages,
      totalGalleryPages,
      threshold = AUTO_BOUNDARY_THRESHOLD,
      pausedFor509 = false,
    }) {
      if (pausedFor509) {
        return { prevGp: null, nextGp: null };
      }
      const ipp = Math.max(1, Math.floor(Number(itemsPerPage) || 20));
      const totalGp = Math.max(1, Math.floor(Number(totalGalleryPages) || 1));
      const startGp = Math.max(0, Math.min(totalGp - 1, Math.floor(Number(windowStartGp) || 0)));
      const endGp = Math.max(startGp, Math.min(totalGp - 1, Math.floor(Number(windowEndGp) || startGp)));
      const totalImg = Math.max(0, Math.floor(Number(totalImages) || 0));
      const p = Math.max(1, Math.floor(Number(pageNum) || 1));
      const th = Math.max(0, Math.floor(Number(threshold) || 0));

      const winStartPage = startGp * ipp + 1;
      const rawEnd = (endGp + 1) * ipp;
      const winEndPage = totalImg > 0 ? Math.min(totalImg, rawEnd) : rawEnd;

      const prevGp = p - winStartPage <= th && startGp - 1 >= 0 ? startGp - 1 : null;
      const nextGp = winEndPage - p <= th && endGp + 1 < totalGp ? endGp + 1 : null;
      return { prevGp, nextGp };
    }

    _syncVisibleWindowForPage(pageNum, { resetIfDisjoint = false } = {}) {
      const gp = this.galleryStore.getGalleryPageForComicPage(pageNum);
      if (
        resetIfDisjoint ||
        !this.visibleWindow ||
        gp < this.visibleWindow.startGalleryPage ||
        gp > this.visibleWindow.endGalleryPage
      ) {
        this.visibleWindow = this.galleryStore.expandContiguousWindow(gp, gp);
      } else {
        this.visibleWindow = this.galleryStore.expandContiguousWindow(
          this.visibleWindow.startGalleryPage,
          this.visibleWindow.endGalleryPage
        );
      }
      return this.visibleWindow;
    }

    _canAutoLoadGalleryPages() {
      return !this.destroyed && !(this.imageLoader && this.imageLoader.pausedFor509);
    }

    _requestGalleryPage(gp, { manual = false } = {}) {
      if (this.destroyed) return;
      const idx = Math.floor(Number(gp));
      if (!Number.isFinite(idx) || idx < 0 || idx >= this.galleryStore.totalGalleryPages) return;
      if (!manual && !this._canAutoLoadGalleryPages()) return;

      if (this.galleryStore.isGalleryPageLoaded(idx)) {
        this._syncVisibleWindowForPage(this.currentPage);
        this.renderSidebar();
        this.renderStrip({ preserveAnchor: true });
        return;
      }
      if (this.galleryStore.isGalleryPageLoading(idx)) return;
      this.galleryStore.ensureGalleryPage(idx).catch(() => {});
    }

    mount() {
      if (this.host) return;

      const existing = document.getElementById(HOST_ID);
      if (existing) existing.remove();

      this.prevDocOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';

      this.host = document.createElement('div');
      this.host.id = HOST_ID;
      this.shadow = this.host.attachShadow({ mode: 'open' });

      const styleTag = document.createElement('style');
      styleTag.textContent = this.styles;
      this.shadow.appendChild(styleTag);

      this._buildDom();
      document.documentElement.appendChild(this.host);

      this._applySettingsToDom();
      this._bindEvents();

      this.unsubStore = this.galleryStore.onChange((ev) => this._handleStoreEvent(ev));
      this.unsubLoader = this.imageLoader.onUpdate((ev) => this._handleLoaderEvent(ev));
      if (this.favorites) {
        this.favorites.getData().then((d) => {
          if (this.destroyed) return;
          this.favoritesData = d;
          this._syncFavoriteButton();
        });
        this.unsubFav = this.favorites.onChange((d) => {
          if (this.destroyed) return;
          this.favoritesData = d;
          this._syncFavoriteButton();
        });
      }

      this.renderSidebar();
      this.renderStrip({ preserveAnchor: false });

      // Ensure initial viewport sizing & scroll position after layout
      requestAnimationFrame(() => {
        if (this.destroyed) return;
        this._updateAllSlotSizes();
        this._updateThumbScales();
        this._scrollToPageInstant(this.initialPage);
        this.pendingScrollToPage = null;
        this._setActivePage(this.initialPage, { scrollSidebar: true, saveProgress: true });
        this._historySessionRecorded = true;
        this._recordHistory(this.initialPage, { incrementCount: true });
        this.imageLoader.setFocusPage(this.initialPage);
        this._checkChunkBoundaryAutoLoad(this.initialPage);
        this.els.viewport.focus({ preventScroll: true });
      });
    }

    _buildDom() {
      const rootEl = el('div', 'eh-root');

      // === Left Sidebar ===
      const sidebar = el('aside', 'eh-sidebar');
      const sbHeader = el('div', 'eh-sidebar-header');
      const sbTitle = el('div', 'eh-sidebar-title', this.galleryStore.title || '縮圖目錄');
      sbTitle.title = this.galleryStore.title || '';
      const sbMeta = el('div', 'eh-sidebar-meta', '');
      sbHeader.append(sbTitle, sbMeta);

      const sbScroll = el('div', 'eh-sidebar-scroll');
      sidebar.append(sbHeader, sbScroll);

      // === Resizer ===
      const resizer = el('div', 'eh-resizer');
      resizer.title = '拖曳調整縮圖欄寬度';

      // === Right Main Area ===
      const main = el('main', 'eh-main');

      // Top Toolbar
      const toolbar = el('header', 'eh-toolbar');

      const btnSidebar = el('button', 'eh-btn eh-btn-icon', '◧');
      btnSidebar.title = '收合／展開左側縮圖 (B)';

      const modeGroup = el('div', 'eh-tb-group');
      const btnVertical = el('button', 'eh-btn', '↕ 直向連續');
      btnVertical.title = '往下連續載入 (預設 Fit Width)';
      const btnHorizontal = el('button', 'eh-btn', '↔ 橫向連續');
      btnHorizontal.title = '左右連續載入 (預設 Fit Height)';
      modeGroup.append(btnVertical, btnHorizontal);

      const dirGroup = el('div', 'eh-tb-group eh-rtl-only');
      const btnLtr = el('button', 'eh-btn', '左→右');
      btnLtr.title = '橫向閱讀方向：左至右 (LTR)';
      const btnRtl = el('button', 'eh-btn', '右→左');
      btnRtl.title = '橫向閱讀方向：右至左 (RTL)';
      dirGroup.append(btnLtr, btnRtl);

      const fitGroup = el('div', 'eh-tb-group');
      const btnFitW = el('button', 'eh-btn', '寬度符合');
      btnFitW.title = 'Fit Width';
      const btnFitH = el('button', 'eh-btn', '高度符合');
      btnFitH.title = 'Fit Height';
      const btnOrig = el('button', 'eh-btn', '原始尺寸');
      btnOrig.title = 'Original Size';
      fitGroup.append(btnFitW, btnFitH, btnOrig);

      const zoomWrap = el('div', 'eh-zoom-wrap');
      const zoomSlider = document.createElement('input');
      zoomSlider.type = 'range';
      zoomSlider.className = 'eh-zoom-slider';
      zoomSlider.min = '50';
      zoomSlider.max = '200';
      zoomSlider.step = '5';
      const zoomVal = el('span', 'eh-zoom-value', '100%');
      zoomVal.title = '點擊重設為 100%';
      zoomWrap.append(zoomSlider, zoomVal);

      const gapWrap = el('div', 'eh-gap-wrap');
      const gapLabel = el('span', '', '間距');
      const gapSlider = document.createElement('input');
      gapSlider.type = 'range';
      gapSlider.className = 'eh-gap-slider';
      gapSlider.min = '0';
      gapSlider.max = '48';
      gapSlider.step = '2';
      gapSlider.title = '調整圖片間距 (0–48px)';
      const gapVal = el('span', 'eh-gap-value', '0px');
      gapVal.title = '點擊重設為 0px';
      gapWrap.append(gapLabel, gapSlider, gapVal);

      const scrollWrap = el('div', 'eh-gap-wrap');
      const scrollLabel = el('span', '', '捲動');
      const scrollSlider = document.createElement('input');
      scrollSlider.type = 'range';
      scrollSlider.className = 'eh-gap-slider';
      scrollSlider.min = '10';
      scrollSlider.max = '100';
      scrollSlider.step = '1';
      scrollSlider.title = '直向按鍵捲動距離 (10–100%)';
      const scrollVal = el('span', 'eh-gap-value', '39%');
      scrollVal.title = '點擊重設為 39%';
      scrollWrap.append(scrollLabel, scrollSlider, scrollVal);

      const pageJump = el('div', 'eh-page-jump');
      const pageInput = document.createElement('input');
      pageInput.type = 'number';
      pageInput.className = 'eh-page-input';
      pageInput.min = '1';
      const pageTotal = el('span', '', `/ ${this.galleryStore.totalImages || '?'}`);
      pageJump.append(pageInput, pageTotal);

      const spacer = el('div', 'eh-tb-spacer');

      const favGroup = el('div', 'eh-fav-group');
      const btnFav = el('button', 'eh-btn', '♡ 收藏');
      btnFav.title = '一鍵收藏目前漫畫（已收藏時開啟分類選單）';
      const btnFavMenu = el('button', 'eh-btn', '▾');
      btnFavMenu.title = '選擇收藏分類';
      favGroup.append(btnFav, btnFavMenu);

      const btnFavLib = el('button', 'eh-btn fav-lib', '★ 收藏庫');
      btnFavLib.title = '開啟漫畫收藏庫';

      const btnHistory = el('button', 'eh-btn', '🕒 歷史');
      btnHistory.title = '開啟閱讀歷史紀錄';

      const btnHideTb = el('button', 'eh-btn eh-btn-icon', '▲');
      btnHideTb.title = '隱藏工具列 (H)';

      const btnClose = el('button', 'eh-btn danger', '✕ 切回原網頁');
      btnClose.title = '關閉連續閱讀器 (Esc)';

      toolbar.append(
        btnSidebar,
        el('span', 'eh-tb-sep'),
        modeGroup,
        dirGroup,
        el('span', 'eh-tb-sep'),
        fitGroup,
        el('span', 'eh-tb-sep'),
        zoomWrap,
        el('span', 'eh-tb-sep'),
        gapWrap,
        el('span', 'eh-tb-sep'),
        scrollWrap,
        el('span', 'eh-tb-sep'),
        pageJump,
        spacer,
        favGroup,
        btnFavLib,
        btnHistory,
        btnHideTb,
        btnClose
      );

      // Restore toolbar pill
      const restoreTb = el('button', 'eh-toolbar-restore', '▼ 顯示工具列');

      // 509 Warning Banner
      const banner509 = el('div', 'eh-banner-509');
      const bannerText = el(
        'div',
        'eh-banner-509-text',
        '⚠ 偵測到頻寬限制 (509)，已自動暫停背景預載。您可以手動重試單頁或稍後恢復。'
      );
      const btnResume509 = el('button', 'eh-btn', '恢復自動預載');
      banner509.append(bannerText, btnResume509);

      // Scroll Viewport & Strip
      const viewport = el('div', 'eh-viewport');
      viewport.tabIndex = 0;
      const strip = el('div', 'eh-strip');
      viewport.appendChild(strip);

      // Toast
      const toast = el('div', 'eh-toast');

      main.append(toolbar, restoreTb, banner509, viewport, toast);
      rootEl.append(sidebar, resizer, main);
      this.shadow.appendChild(rootEl);

      this.els = {
        root: rootEl,
        sidebar,
        sbTitle,
        sbMeta,
        sbScroll,
        resizer,
        main,
        toolbar,
        restoreTb,
        banner509,
        btnResume509,
        btnSidebar,
        btnVertical,
        btnHorizontal,
        dirGroup,
        btnLtr,
        btnRtl,
        btnFitW,
        btnFitH,
        btnOrig,
        zoomSlider,
        zoomVal,
        gapSlider,
        gapVal,
        scrollSlider,
        scrollVal,
        pageInput,
        pageTotal,
        favGroup,
        btnFav,
        btnFavMenu,
        btnFavLib,
        btnHistory,
        btnHideTb,
        btnClose,
        viewport,
        strip,
        toast,
      };
    }

    _persistSettings(partial) {
      this.settings = { ...this.settings, ...partial };
      if (this.storage && this.storage.saveSettings) {
        this.storage.saveSettings(partial);
      }
    }

    _applySettingsToDom() {
      const s = this.settings;
      const width = clamp(Number(s.sidebarWidth) || 220, SIDEBAR_MIN, SIDEBAR_MAX);
      this.els.sidebar.style.width = `${width}px`;
      this.els.sidebar.classList.toggle('collapsed', Boolean(s.sidebarCollapsed));
      this.els.resizer.classList.toggle('hidden', Boolean(s.sidebarCollapsed));
      this.els.btnSidebar.classList.toggle('active', !s.sidebarCollapsed);

      const isHoriz = s.readingMode === 'horizontal';
      this.els.viewport.classList.toggle('mode-vertical', !isHoriz);
      this.els.viewport.classList.toggle('mode-horizontal', isHoriz);
      this.els.btnVertical.classList.toggle('active', !isHoriz);
      this.els.btnHorizontal.classList.toggle('active', isHoriz);

      this.els.dirGroup.classList.toggle('hidden', !isHoriz);
      this.els.btnLtr.classList.toggle('active', s.horizontalDirection !== 'rtl');
      this.els.btnRtl.classList.toggle('active', s.horizontalDirection === 'rtl');

      this.els.btnFitW.classList.toggle('active', s.fitMode === 'fit-width');
      this.els.btnFitH.classList.toggle('active', s.fitMode === 'fit-height');
      this.els.btnOrig.classList.toggle('active', s.fitMode === 'original');

      const zoom = clamp(Number(s.zoom) || 100, 50, 200);
      this.els.zoomSlider.value = String(zoom);
      this.els.zoomVal.textContent = `${zoom}%`;

      const gap = clamp(Number.isFinite(Number(s.pageGap)) ? Number(s.pageGap) : 0, 0, 48);
      this.els.strip.style.setProperty('--eh-page-gap', `${gap}px`);
      this.els.strip.classList.toggle('gap-zero', gap === 0);
      this.els.gapSlider.value = String(gap);
      this.els.gapVal.textContent = `${gap}px`;

      const stepRaw = isHoriz ? s.horizontalScrollStep : s.verticalScrollStep;
      const scrollStep = clamp(Number.isFinite(Number(stepRaw)) ? Number(stepRaw) : 39, 10, 100);
      this.els.scrollSlider.value = String(scrollStep);
      this.els.scrollSlider.title = isHoriz
        ? '橫向按鍵捲動距離 (10–100%)'
        : '直向按鍵捲動距離 (10–100%)';
      this.els.scrollVal.textContent = `${scrollStep}%`;
      this.els.scrollVal.title = '點擊重設為 39%';

      this.els.toolbar.classList.toggle('hidden', Boolean(s.toolbarHidden));
      this.els.restoreTb.classList.toggle('visible', Boolean(s.toolbarHidden));

      this.els.pageInput.max = String(this.galleryStore.totalImages || 99999);
      this.els.pageTotal.textContent = `/ ${this.galleryStore.totalImages || '?'}`;
    }

    _showToast(msg) {
      this.els.toast.textContent = msg;
      this.els.toast.classList.add('visible');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        if (this.els.toast) this.els.toast.classList.remove('visible');
      }, 1800);
    }

    _bindEvents() {
      // Sidebar toggle
      this.els.btnSidebar.addEventListener('click', () => this.toggleSidebar());

      // Mode toggles
      this.els.btnVertical.addEventListener('click', () => this.setReadingMode('vertical'));
      this.els.btnHorizontal.addEventListener('click', () => this.setReadingMode('horizontal'));

      // Horizontal direction toggles
      this.els.btnLtr.addEventListener('click', () => this.setHorizontalDirection('ltr'));
      this.els.btnRtl.addEventListener('click', () => this.setHorizontalDirection('rtl'));

      // Fit mode toggles
      this.els.btnFitW.addEventListener('click', () => this.setFitMode('fit-width'));
      this.els.btnFitH.addEventListener('click', () => this.setFitMode('fit-height'));
      this.els.btnOrig.addEventListener('click', () => this.setFitMode('original'));

      // Zoom
      this.els.zoomSlider.addEventListener('input', () => {
        const z = clamp(Number(this.els.zoomSlider.value) || 100, 50, 200);
        this.settings.zoom = z;
        this.els.zoomVal.textContent = `${z}%`;
        this._updateAllSlotSizes();
      });
      this.els.zoomSlider.addEventListener('change', () => {
        this._persistSettings({ zoom: clamp(Number(this.els.zoomSlider.value) || 100, 50, 200) });
      });
      this.els.zoomVal.addEventListener('click', () => {
        this._persistSettings({ zoom: 100 });
        this._applySettingsToDom();
        this._updateAllSlotSizes();
        this._showToast('縮放已重設為 100%');
      });

      // Page gap
      this.els.gapSlider.addEventListener('input', () => {
        const gap = clamp(Number.isFinite(Number(this.els.gapSlider.value)) ? Number(this.els.gapSlider.value) : 0, 0, 48);
        this.settings.pageGap = gap;
        this.els.strip.style.setProperty('--eh-page-gap', `${gap}px`);
        this.els.strip.classList.toggle('gap-zero', gap === 0);
        this.els.gapVal.textContent = `${gap}px`;
      });
      this.els.gapSlider.addEventListener('change', () => {
        const gap = clamp(Number.isFinite(Number(this.els.gapSlider.value)) ? Number(this.els.gapSlider.value) : 0, 0, 48);
        this._persistSettings({ pageGap: gap });
      });
      this.els.gapVal.addEventListener('click', () => {
        this._persistSettings({ pageGap: 0 });
        this._applySettingsToDom();
        this._showToast('圖片間距已重設為 0px');
      });

      // Mode-specific keyboard scroll distance
      this.els.scrollSlider.addEventListener('input', () => {
        const isHoriz = this.settings.readingMode === 'horizontal';
        const step = clamp(Number.isFinite(Number(this.els.scrollSlider.value)) ? Number(this.els.scrollSlider.value) : 39, 10, 100);
        if (isHoriz) {
          this.settings.horizontalScrollStep = step;
        } else {
          this.settings.verticalScrollStep = step;
        }
        this.els.scrollVal.textContent = `${step}%`;
      });
      this.els.scrollSlider.addEventListener('change', () => {
        const isHoriz = this.settings.readingMode === 'horizontal';
        const step = clamp(Number.isFinite(Number(this.els.scrollSlider.value)) ? Number(this.els.scrollSlider.value) : 39, 10, 100);
        this._persistSettings(isHoriz ? { horizontalScrollStep: step } : { verticalScrollStep: step });
      });
      this.els.scrollVal.addEventListener('click', () => {
        const isHoriz = this.settings.readingMode === 'horizontal';
        this._persistSettings(isHoriz ? { horizontalScrollStep: 39 } : { verticalScrollStep: 39 });
        this._applySettingsToDom();
        this._showToast(isHoriz ? '橫向捲動距離已重設為 39%' : '直向捲動距離已重設為 39%');
      });

      // Jump to page input
      this.els.pageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const target = parseInt(this.els.pageInput.value, 10);
          if (Number.isFinite(target)) {
            this.jumpToPage(target);
          }
          this.els.pageInput.blur();
          this.els.viewport.focus({ preventScroll: true });
        } else if (e.key === 'Escape') {
          this.els.pageInput.value = String(this.currentPage);
          this.els.pageInput.blur();
          this.els.viewport.focus({ preventScroll: true });
        }
      });
      this.els.pageInput.addEventListener('blur', () => {
        this.els.pageInput.value = String(this.currentPage);
      });

      // Toolbar favorites
      this.els.btnFav.addEventListener('click', async () => {
        if (!this.favorites) return;
        const meta = this._getFavoriteMeta();
        if (!meta.gid) return;
        const isFav = Boolean(this.favoritesData && this.favoritesData.items[meta.gid]);
        if (!isFav) {
          await this.favorites.quickAddFavorite(meta);
          this._showToast('已加入收藏');
        } else if (this.favoritesUI) {
          this.favoritesUI.openCategoryPopover(this.els.favGroup.getBoundingClientRect(), meta);
        }
      });
      this.els.btnFavMenu.addEventListener('click', () => {
        if (!this.favoritesUI) return;
        const meta = this._getFavoriteMeta();
        if (!meta.gid) return;
        this.favoritesUI.openCategoryPopover(this.els.favGroup.getBoundingClientRect(), meta);
      });
      this.els.btnFavLib.addEventListener('click', () => {
        if (this.favoritesUI) this.favoritesUI.openLibrary();
      });
      this.els.btnHistory.addEventListener('click', () => {
        if (this.favoritesUI) this.favoritesUI.openLibrary({ tab: 'history' });
      });

      // Toolbar hide/show
      this.els.btnHideTb.addEventListener('click', () => this.toggleToolbar());
      this.els.restoreTb.addEventListener('click', () => this.toggleToolbar());

      // Close
      this.els.btnClose.addEventListener('click', () => this.close());

      // 509 Resume
      this.els.btnResume509.addEventListener('click', () => {
        this.imageLoader.resumeAfter509();
        this._checkChunkBoundaryAutoLoad(this.currentPage);
        this._showToast('已恢復背景預載');
      });

      // Track sidebar hover so active-page scroll doesn't yank user's thumbnail scroll
      this.els.sbScroll.addEventListener('mouseenter', () => {
        this.isSidebarHovered = true;
      });
      this.els.sbScroll.addEventListener('mouseleave', () => {
        this.isSidebarHovered = false;
      });

      // Resizer pointer drag
      this._bindResizer();

      // Viewport scroll -> active page detection
      this.els.viewport.addEventListener('scroll', () => {
        if (this.scrollRaf) return;
        this.scrollRaf = requestAnimationFrame(() => {
          this.scrollRaf = 0;
          this._onViewportScroll();
        });
      }, { passive: true });

      // Horizontal mouse wheel -> smooth directional scroll
      this.els.viewport.addEventListener('wheel', (e) => {
        if (this.settings.readingMode !== 'horizontal') return;
        if (e.ctrlKey || e.metaKey) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta === 0) return;
        e.preventDefault();
        const dirSign = this.settings.horizontalDirection === 'rtl' ? -1 : 1;
        this.els.viewport.scrollLeft += delta * dirSign;
      }, { passive: false });

      // Horizontal click-and-drag pan
      this._bindDragPan();

      // Keyboard navigation
      this._onKeyDownBound = (e) => this._handleKeyDown(e);
      window.addEventListener('keydown', this._onKeyDownBound, true);

      // Resize observer for viewport sizing + sprite scaling
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => {
          if (this.destroyed) return;
          this._updateAllSlotSizes();
          this._updateThumbScales();
        });
        this.resizeObserver.observe(this.els.viewport);
        this.resizeObserver.observe(this.els.sidebar);
      }

      this._onWindowResizeBound = () => {
        this._updateAllSlotSizes();
        this._updateThumbScales();
      };
      window.addEventListener('resize', this._onWindowResizeBound);
    }

    _bindResizer() {
      let dragging = false;
      let startX = 0;
      let startW = 220;

      const onPointerMove = (e) => {
        if (!dragging) return;
        const nextW = clamp(startW + (e.clientX - startX), SIDEBAR_MIN, SIDEBAR_MAX);
        this.settings.sidebarWidth = nextW;
        this.els.sidebar.style.width = `${nextW}px`;
        this._updateThumbScales();
        this._updateAllSlotSizes();
      };

      const onPointerUp = (e) => {
        if (!dragging) return;
        dragging = false;
        this.els.resizer.classList.remove('dragging');
        this.els.resizer.releasePointerCapture(e.pointerId);
        this._persistSettings({ sidebarWidth: this.settings.sidebarWidth });
      };

      this.els.resizer.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startW = this.els.sidebar.getBoundingClientRect().width || this.settings.sidebarWidth || 220;
        this.els.resizer.classList.add('dragging');
        this.els.resizer.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      this.els.resizer.addEventListener('pointermove', onPointerMove);
      this.els.resizer.addEventListener('pointerup', onPointerUp);
      this.els.resizer.addEventListener('pointercancel', onPointerUp);
    }

    _bindDragPan() {
      let panning = false;
      let startX = 0;
      let startY = 0;
      let startScrollLeft = 0;
      let startScrollTop = 0;

      this.els.viewport.addEventListener('pointerdown', (e) => {
        if (this.settings.readingMode !== 'horizontal') return;
        if (e.button !== 0) return;
        const path = e.composedPath ? e.composedPath() : [];
        if (path.some((n) => n && (n.tagName === 'BUTTON' || n.tagName === 'INPUT'))) return;
        panning = true;
        startX = e.clientX;
        startY = e.clientY;
        startScrollLeft = this.els.viewport.scrollLeft;
        startScrollTop = this.els.viewport.scrollTop;
        this.els.viewport.classList.add('dragging');
        this.els.viewport.setPointerCapture(e.pointerId);
      });

      this.els.viewport.addEventListener('pointermove', (e) => {
        if (!panning) return;
        this.els.viewport.scrollLeft = startScrollLeft - (e.clientX - startX);
        this.els.viewport.scrollTop = startScrollTop - (e.clientY - startY);
      });

      const stopPan = (e) => {
        if (!panning) return;
        panning = false;
        this.els.viewport.classList.remove('dragging');
        try {
          this.els.viewport.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };

      this.els.viewport.addEventListener('pointerup', stopPan);
      this.els.viewport.addEventListener('pointercancel', stopPan);
    }

    _handleKeyDown(e) {
      if (this.destroyed) return;
      // Do not intercept keys while Favorites modal/popover is open
      if (this.favoritesUI && this.favoritesUI.isOpen()) return;
      // Inspect composedPath() to see actual target inside Shadow DOM
      const path = e.composedPath ? e.composedPath() : [e.target];
      const realTarget = path[0];
      if (
        realTarget &&
        (realTarget.tagName === 'INPUT' ||
          realTarget.tagName === 'TEXTAREA' ||
          realTarget.isContentEditable)
      ) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();

      if (key === 'Escape') {
        e.preventDefault();
        this.close();
        return;
      }
      if (lower === 'b' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.toggleSidebar();
        return;
      }
      if (lower === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.toggleToolbar();
        return;
      }

      const isHoriz = this.settings.readingMode === 'horizontal';
      const isRtl = this.settings.horizontalDirection === 'rtl';

      if (!isHoriz) {
        const vStep = Math.max(40, Math.round(this.els.viewport.clientHeight * ((Number(this.settings.verticalScrollStep) || 39) / 100)));
        if (key === 'ArrowDown' || lower === 's' || (key === ' ' && !e.shiftKey)) {
          e.preventDefault();
          this.els.viewport.scrollBy({ top: vStep, behavior: 'smooth' });
        } else if (key === 'ArrowUp' || lower === 'w' || (key === ' ' && e.shiftKey)) {
          e.preventDefault();
          this.els.viewport.scrollBy({ top: -vStep, behavior: 'smooth' });
        } else if (key === 'ArrowRight' || lower === 'd') {
          e.preventDefault();
          this.jumpToPage(this.currentPage + 1);
        } else if (key === 'ArrowLeft' || lower === 'a') {
          e.preventDefault();
          this.jumpToPage(this.currentPage - 1);
        }
      } else {
        const hStep = Math.max(40, Math.round(this.els.viewport.clientHeight * ((Number(this.settings.horizontalScrollStep) || 39) / 100)));
        const dirSign = isRtl ? -1 : 1;
        if (key === 'ArrowDown' || lower === 's') {
          e.preventDefault();
          this.els.viewport.scrollBy({ left: hStep * dirSign, behavior: 'smooth' });
        } else if (key === 'ArrowUp' || lower === 'w') {
          e.preventDefault();
          this.els.viewport.scrollBy({ left: -hStep * dirSign, behavior: 'smooth' });
        } else if (key === ' ' && !e.shiftKey) {
          e.preventDefault();
          this.jumpToPage(this.currentPage + 1);
        } else if (key === ' ' && e.shiftKey) {
          e.preventDefault();
          this.jumpToPage(this.currentPage - 1);
        } else if (key === 'ArrowRight' || lower === 'd') {
          e.preventDefault();
          this.jumpToPage(this.currentPage + (isRtl ? -1 : 1));
        } else if (key === 'ArrowLeft' || lower === 'a') {
          e.preventDefault();
          this.jumpToPage(this.currentPage + (isRtl ? 1 : -1));
        }
      }
    }

    // === Public Controls ===
    toggleSidebar() {
      const next = !this.settings.sidebarCollapsed;
      this._persistSettings({ sidebarCollapsed: next });
      this._applySettingsToDom();
      requestAnimationFrame(() => {
        this._updateAllSlotSizes();
        if (!next) this._updateThumbScales();
        this._scrollToPageInstant(this.currentPage);
      });
    }

    toggleToolbar() {
      const next = !this.settings.toolbarHidden;
      this._persistSettings({ toolbarHidden: next });
      this._applySettingsToDom();
      requestAnimationFrame(() => {
        this._updateAllSlotSizes();
        this._scrollToPageInstant(this.currentPage);
      });
    }

    setReadingMode(mode) {
      if (mode !== 'vertical' && mode !== 'horizontal') return;
      if (this.settings.readingMode === mode) return;
      const anchorPage = this.currentPage;
      const defaultFit = mode === 'horizontal' ? 'fit-height' : 'fit-width';
      this._persistSettings({ readingMode: mode, fitMode: defaultFit });
      this._applySettingsToDom();
      this.renderStrip({ preserveAnchor: false });
      requestAnimationFrame(() => {
        this._updateAllSlotSizes();
        this._scrollToPageInstant(anchorPage);
      });
    }

    setHorizontalDirection(dir) {
      if (dir !== 'ltr' && dir !== 'rtl') return;
      if (this.settings.horizontalDirection === dir) return;
      const anchorPage = this.currentPage;
      this._persistSettings({ horizontalDirection: dir });
      this._applySettingsToDom();
      this._applyStripOrders();
      requestAnimationFrame(() => {
        this._scrollToPageInstant(anchorPage);
        this._showToast(dir === 'rtl' ? '已切換：右至左 (RTL)' : '已切換：左至右 (LTR)');
      });
    }

    setFitMode(fitMode) {
      if (fitMode !== 'fit-width' && fitMode !== 'fit-height' && fitMode !== 'original') return;
      const anchorPage = this.currentPage;
      this._persistSettings({ fitMode });
      this._applySettingsToDom();
      this._updateAllSlotSizes();
      requestAnimationFrame(() => {
        this._scrollToPageInstant(anchorPage);
      });
    }

    applyExternalSettings(nextSettings) {
      if (this.destroyed || !nextSettings) return;
      const prevMode = this.settings.readingMode;
      const prevDir = this.settings.horizontalDirection;
      const prevFit = this.settings.fitMode;
      const prevZoom = this.settings.zoom;
      this.settings = { ...this.settings, ...nextSettings };
      this._applySettingsToDom();
      if (prevMode !== this.settings.readingMode) {
        this.renderStrip({ preserveAnchor: false });
      } else if (prevDir !== this.settings.horizontalDirection) {
        this._applyStripOrders();
      }
      if (prevFit !== this.settings.fitMode || prevZoom !== this.settings.zoom || prevMode !== this.settings.readingMode) {
        this._updateAllSlotSizes();
      }
    }

    async jumpToPage(pageNum) {
      if (this.destroyed) return;
      const total = this.galleryStore.totalImages || 1;
      const target = clamp(Math.floor(Number(pageNum) || 1), 1, total);

      if (!this.pageSlots.has(target)) {
        this._showToast(`正在載入第 ${target} 頁所在分頁…`);
        try {
          await this.galleryStore.ensureComicPage(target);
        } catch {
          this._showToast(`第 ${target} 頁載入失敗`);
          return;
        }
        if (this.destroyed) return;
        this._syncVisibleWindowForPage(target, { resetIfDisjoint: true });
        this.renderSidebar();
        this.renderStrip({ preserveAnchor: false });
        this._updateAllSlotSizes();
      }

      this._scrollToPageInstant(target);
      this._setActivePage(target, { scrollSidebar: true, saveProgress: true });
      this.imageLoader.setFocusPage(target);
      this._checkChunkBoundaryAutoLoad(target);
    }

    setGalleryMeta(meta) {
      this.galleryMeta = { ...(this.galleryMeta || {}), ...(meta || {}) };
      this._syncFavoriteButton();
      if (this._historySessionRecorded && !this.destroyed) {
        this._recordHistory(this.currentPage, { incrementCount: false });
      }
    }

    _recordHistory(page, { incrementCount = false } = {}) {
      if (!this.history || !this.galleryStore || !this.galleryStore.gid) return;
      this.history.recordRead(this._getFavoriteMeta(), {
        page: page || this.currentPage || 1,
        total: this.galleryStore.totalImages || 0,
        incrementCount,
      });
    }

    _getFavoriteMeta() {
      const base = this.galleryMeta || {};
      const state1 = this.imageLoader ? this.imageLoader.getState(1) : null;
      const curState = this.imageLoader ? this.imageLoader.getState(this.currentPage) : null;
      return {
        gid: String(base.gid || this.galleryStore.gid || ''),
        token: base.token || this.galleryStore.token || '',
        url: base.url || this.galleryStore.galleryUrl || '',
        title: base.title || this.galleryStore.title || '',
        coverUrl: base.coverUrl || (state1 && state1.imageUrl) || (curState && curState.imageUrl) || '',
        siteCategory: base.siteCategory || '',
        pages: base.pages || this.galleryStore.totalImages || 0,
        posted: base.posted || '',
        tags: Array.isArray(base.tags) ? base.tags : [],
      };
    }

    _syncFavoriteButton() {
      if (!this.els.btnFav || !this.favoritesData) return;
      const gid = String((this.galleryMeta && this.galleryMeta.gid) || this.galleryStore.gid || '');
      const favItem = gid ? this.favoritesData.items[gid] : null;
      this.els.btnFav.classList.toggle('fav-active', Boolean(favItem));
      this.els.btnFav.textContent = favItem ? '♥ 已收藏' : '♡ 收藏';
      const totalFavs = Object.keys(this.favoritesData.items).length;
      if (this.els.btnFavLib) {
        this.els.btnFavLib.textContent = `★ 收藏庫 (${totalFavs})`;
      }
    }

    close() {
      if (this.destroyed) return;
      if (this.progressTimer) {
        clearTimeout(this.progressTimer);
        this.progressTimer = 0;
        if (this.storage && this.galleryStore.gid) {
          this.storage.saveGalleryProgress(
            this.galleryStore.gid,
            this.currentPage,
            this.galleryStore.totalImages
          );
        }
        this._recordHistory(this.currentPage, { incrementCount: false });
      }
      this.destroyed = true;
      cancelAnimationFrame(this.scrollRaf);
      clearTimeout(this.progressTimer);
      clearTimeout(this.toastTimer);

      if (this.unsubStore) this.unsubStore();
      if (this.unsubLoader) this.unsubLoader();
      if (this.unsubFav) this.unsubFav();
      if (this.sidebarObserver) this.sidebarObserver.disconnect();
      if (this.stripGapObserver) this.stripGapObserver.disconnect();
      if (this.resizeObserver) this.resizeObserver.disconnect();
      if (this._onKeyDownBound) window.removeEventListener('keydown', this._onKeyDownBound, true);
      if (this._onWindowResizeBound) window.removeEventListener('resize', this._onWindowResizeBound);

      this.imageLoader.destroy();
      document.documentElement.style.overflow = this.prevDocOverflow;
      if (this.host && this.host.parentNode) {
        this.host.parentNode.removeChild(this.host);
      }
      this.host = null;
      this.shadow = null;
      this.onClose(this.currentPage);
    }

    // === Store & Loader Events ===
    _handleStoreEvent(ev) {
      if (this.destroyed || !ev) return;
      if (ev.type === 'gallery-page-loaded') {
        this.els.pageTotal.textContent = `/ ${this.galleryStore.totalImages || '?'}`;
        this.els.pageInput.max = String(this.galleryStore.totalImages || 99999);
        this.els.sbTitle.textContent = this.galleryStore.title || '縮圖目錄';
        const curGp = this.galleryStore.getGalleryPageForComicPage(this.currentPage);
        if (
          curGp < this.visibleWindow.startGalleryPage ||
          curGp > this.visibleWindow.endGalleryPage
        ) {
          this.visibleWindow = this.galleryStore.expandContiguousWindow(curGp, curGp);
        } else {
          this.visibleWindow = this.galleryStore.expandContiguousWindow(
            this.visibleWindow.startGalleryPage,
            this.visibleWindow.endGalleryPage
          );
        }
        this.renderSidebar();
        this.renderStrip({ preserveAnchor: !this.pendingScrollToPage });
        if (this.pendingScrollToPage) {
          this._scrollToPageInstant(this.pendingScrollToPage);
        }
      } else if (ev.type === 'gallery-page-loading') {
        this.renderSidebar();
        this.renderStrip({ preserveAnchor: true });
      } else if (ev.type === 'gallery-page-error') {
        this._showToast(`分頁 ${ev.galleryPage + 1} 載入失敗，請重試`);
        this.renderSidebar();
        this.renderStrip({ preserveAnchor: true });
      }
    }

    _handleLoaderEvent(ev) {
      if (this.destroyed || !ev) return;
      if (ev.type === 'limit509') {
        this.els.banner509.classList.toggle('visible', Boolean(ev.paused));
      } else if (ev.type === 'page-state') {
        this._updateSingleSlot(ev.page, ev.state);
        this._updateThumbStatus(ev.page, ev.state.status);
      }
    }

    // === Sidebar Rendering ===
    renderSidebar() {
      if (this.destroyed) return;
      const scrollEl = this.els.sbScroll;
      const prevScrollTop = scrollEl.scrollTop;
      const anchorThumb = this.thumbCards.get(this.currentPage);
      const oldAnchorTop = anchorThumb && anchorThumb.isConnected ? anchorThumb.getBoundingClientRect().top : null;

      if (this.sidebarObserver) {
        this.sidebarObserver.disconnect();
        this.sidebarObserver = null;
      }

      const win = this.visibleWindow;
      const segments = this.galleryStore.getWindowSegments(win.startGalleryPage, win.endGalleryPage);
      const total = this.galleryStore.totalImages || 0;
      this.els.sbMeta.textContent =
        win.startComicPage > 1
          ? `${win.startComicPage}–${win.endComicPage}/${total || '?'}`
          : `${win.endComicPage}/${total || '?'}`;

      const desiredNodes = [];
      const keptPages = new Set();
      let topSentinel = null;
      let bottomSentinel = null;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.kind === 'gap') {
          const isLeading = seg.position === 'leading';
          const targetGp = seg.targetGalleryPage;
          const isLoading = this.galleryStore.isGalleryPageLoading(targetGp);
          const btn = el(
            'button',
            'eh-chunk-btn',
            isLoading
              ? `載入第 ${targetGp + 1} 批縮圖中…`
              : isLeading
                ? `↑ 載入上一批 (${seg.startComicPage}-${seg.endComicPage})`
                : `↓ 載入下一批 (${seg.startComicPage}-${seg.endComicPage})`
          );
          btn.disabled = isLoading;
          btn.dataset.targetGp = String(targetGp);
          btn.addEventListener('click', () => {
            btn.disabled = true;
            btn.textContent = '載入中…';
            this._requestGalleryPage(targetGp, { manual: true });
          });
          desiredNodes.push(btn);

          if (isLeading) topSentinel = { el: btn, targetGp };
          else bottomSentinel = { el: btn, targetGp };
        } else {
          for (let p = seg.startComicPage; p <= seg.endComicPage; p++) {
            keptPages.add(p);
            let card = this.thumbCards.get(p);
            if (!card) {
              card = this._createThumbCard(p);
              this.thumbCards.set(p, card);
            }
            desiredNodes.push(card);
          }
        }
      }

      for (const [pageNum, card] of this.thumbCards.entries()) {
        if (!keptPages.has(pageNum)) {
          if (card.parentNode === scrollEl) scrollEl.removeChild(card);
          this.thumbCards.delete(pageNum);
        }
      }

      const desiredSet = new Set(desiredNodes);
      for (const child of Array.from(scrollEl.children)) {
        if (!desiredSet.has(child)) {
          scrollEl.removeChild(child);
        }
      }

      let cursor = scrollEl.firstChild;
      for (const node of desiredNodes) {
        if (cursor === node) {
          cursor = cursor.nextSibling;
        } else {
          scrollEl.insertBefore(node, cursor);
        }
      }

      this._updateThumbScales();

      // Restore scroll position so prepending thumbnails doesn't jump
      if (oldAnchorTop !== null && this.thumbCards.has(this.currentPage)) {
        const nextAnchor = this.thumbCards.get(this.currentPage);
        if (nextAnchor && nextAnchor.isConnected) {
          const newAnchorTop = nextAnchor.getBoundingClientRect().top;
          scrollEl.scrollTop = prevScrollTop + (newAnchorTop - oldAnchorTop);
        }
      } else {
        scrollEl.scrollTop = prevScrollTop;
      }

      // Auto-load 1 adjacent thumbnail chunk when scrolling near top/bottom sentinels
      if (typeof IntersectionObserver !== 'undefined' && (topSentinel || bottomSentinel)) {
        this.sidebarObserver = new IntersectionObserver(
          (entries) => {
            if (this.settings.sidebarCollapsed || !this._canAutoLoadGalleryPages()) return;
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const gp = Number(entry.target.dataset.targetGp);
              this._requestGalleryPage(gp, { manual: false });
            }
          },
          { root: scrollEl, rootMargin: '120px 0px' }
        );
        if (topSentinel) this.sidebarObserver.observe(topSentinel.el);
        if (bottomSentinel) this.sidebarObserver.observe(bottomSentinel.el);
      }
    }

    _createThumbCard(pageNum) {
      const item = this.galleryStore.getItem(pageNum);
      const state = this.imageLoader.getState(pageNum);

      const card = el('div', 'eh-thumb-card');
      card.dataset.page = String(pageNum);
      if (pageNum === this.currentPage) card.classList.add('active');
      card.title = (item && item.title) || `Page ${pageNum}`;

      if (item && item.thumb && item.thumb.type === 'sprite') {
        const clip = el('div', 'eh-sprite-clip');
        clip.dataset.origW = String(item.thumb.width);
        clip.dataset.origH = String(item.thumb.height);

        const inner = el('div', 'eh-sprite-inner');
        inner.style.width = `${item.thumb.width}px`;
        inner.style.height = `${item.thumb.height}px`;
        inner.style.backgroundImage = `url("${item.thumb.bgUrl}")`;
        inner.style.backgroundPosition = `${item.thumb.bgPosX}px ${item.thumb.bgPosY}px`;
        inner.style.backgroundRepeat = 'no-repeat';
        clip.appendChild(inner);
        card.appendChild(clip);
      } else if (item && item.thumb && item.thumb.type === 'img') {
        const img = el('img', 'eh-thumb-img');
        img.src = item.thumb.src;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.dataset.origW = String(item.thumb.width || 200);
        img.dataset.origH = String(item.thumb.height || 280);
        card.appendChild(img);
      } else {
        const ph = el('div', 'eh-thumb-placeholder', `${pageNum}`);
        ph.style.width = '100%';
        ph.style.height = '120px';
        card.appendChild(ph);
      }

      const label = el('div', 'eh-thumb-label');
      const numSpan = el('span', '', `#${pageNum}`);
      const dot = el('span', `eh-thumb-status ${state.status}`);
      label.append(numSpan, dot);
      card.appendChild(label);

      card.addEventListener('click', () => this.jumpToPage(pageNum));
      return card;
    }

    _updateThumbScales() {
      const sbW = this.els.sidebar.clientWidth || clamp(Number(this.settings.sidebarWidth) || 220, SIDEBAR_MIN, SIDEBAR_MAX);
      // 8px scroll padding * 2 + 6px card padding * 2 + 2px border * 2 = 32px; add small scrollbar allowance
      const targetW = Math.max(80, sbW - 40);

      for (const card of this.thumbCards.values()) {
        const clip = card.querySelector('.eh-sprite-clip');
        if (clip) {
          const origW = Number(clip.dataset.origW) || 200;
          const origH = Number(clip.dataset.origH) || 280;
          const scale = targetW / origW;
          clip.style.width = `${Math.round(targetW)}px`;
          clip.style.height = `${Math.round(origH * scale)}px`;
          const inner = clip.querySelector('.eh-sprite-inner');
          if (inner) inner.style.transform = `scale(${scale})`;
        } else {
          const img = card.querySelector('.eh-thumb-img');
          if (img) {
            const origW = Number(img.dataset.origW) || 200;
            const origH = Number(img.dataset.origH) || 280;
            const scale = targetW / origW;
            img.style.width = `${Math.round(targetW)}px`;
            img.style.height = `${Math.round(origH * scale)}px`;
          }
        }
      }
    }

    _updateThumbStatus(pageNum, status) {
      const card = this.thumbCards.get(pageNum);
      if (!card) return;
      const dot = card.querySelector('.eh-thumb-status');
      if (dot) dot.className = `eh-thumb-status ${status || 'idle'}`;
    }

    // === Strip Rendering & Anchor Preservation ===
    _captureAnchorPos(pageNum = this.currentPage) {
      const slot = this.pageSlots.get(pageNum);
      if (!slot || !slot.isConnected) return null;
      const isHoriz = this.settings.readingMode === 'horizontal';
      const rect = slot.getBoundingClientRect();
      return {
        slot,
        isHoriz,
        pos: isHoriz ? rect.left : rect.top,
      };
    }

    _restoreAnchorPos(anchor) {
      if (!anchor || !anchor.slot || !anchor.slot.isConnected) return;
      const rect = anchor.slot.getBoundingClientRect();
      const newPos = anchor.isHoriz ? rect.left : rect.top;
      const delta = newPos - anchor.pos;
      if (Math.abs(delta) > 0.5) {
        if (anchor.isHoriz) {
          this.els.viewport.scrollLeft += delta;
        } else {
          this.els.viewport.scrollTop += delta;
        }
      }
    }

    renderStrip({ preserveAnchor = true } = {}) {
      if (this.destroyed) return;
      const strip = this.els.strip;
      const anchor = preserveAnchor ? this._captureAnchorPos(this.currentPage) : null;

      if (this.stripGapObserver) {
        this.stripGapObserver.disconnect();
        this.stripGapObserver = null;
      }

      this.leadingGapCard = null;
      this.trailingGapCard = null;

      const win = this.visibleWindow;
      const segments = this.galleryStore.getWindowSegments(win.startGalleryPage, win.endGalleryPage);
      const desiredNodes = [];
      const keptPages = new Set();

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.kind === 'gap') {
          const isLeading = seg.position === 'leading';
          const targetGp = seg.targetGalleryPage;
          const gapCard = this._createGapCard(seg, targetGp, isLeading);
          gapCard.dataset.targetGp = String(targetGp);
          desiredNodes.push(gapCard);
          if (isLeading) this.leadingGapCard = gapCard;
          else this.trailingGapCard = gapCard;
        } else {
          for (let p = seg.startComicPage; p <= seg.endComicPage; p++) {
            keptPages.add(p);
            let slot = this.pageSlots.get(p);
            if (!slot) {
              slot = this._createPageSlot(p);
              this.pageSlots.set(p, slot);
              this._sizeSlot(slot, p);
            }
            desiredNodes.push(slot);
          }
        }
      }

      for (const [pageNum, slot] of this.pageSlots.entries()) {
        if (!keptPages.has(pageNum)) {
          if (slot.parentNode === strip) strip.removeChild(slot);
          this.pageSlots.delete(pageNum);
        }
      }

      const desiredSet = new Set(desiredNodes);
      for (const child of Array.from(strip.children)) {
        if (!desiredSet.has(child)) {
          strip.removeChild(child);
        }
      }

      let cursor = strip.firstChild;
      for (const node of desiredNodes) {
        if (cursor === node) {
          cursor = cursor.nextSibling;
        } else {
          strip.insertBefore(node, cursor);
        }
      }

      this._applyStripOrders();
      this._restoreAnchorPos(anchor);

      if (typeof IntersectionObserver !== 'undefined' && (this.leadingGapCard || this.trailingGapCard)) {
        this.stripGapObserver = new IntersectionObserver(
          (entries) => {
            if (!this._canAutoLoadGalleryPages()) return;
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const gp = Number(entry.target.dataset.targetGp);
              this._requestGalleryPage(gp, { manual: false });
            }
          },
          { root: this.els.viewport, rootMargin: '300px' }
        );
        if (this.leadingGapCard) this.stripGapObserver.observe(this.leadingGapCard);
        if (this.trailingGapCard) this.stripGapObserver.observe(this.trailingGapCard);
      }
    }

    _getOrderForPage(pageNum) {
      const total = Math.max(this.galleryStore.totalImages || 1, pageNum);
      if (this.settings.readingMode === 'horizontal' && this.settings.horizontalDirection === 'rtl') {
        return total - pageNum + 1;
      }
      return pageNum;
    }

    _applyStripOrders() {
      const children = this.els.strip.children;
      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        const pageNum = Number(node.dataset.orderPage);
        if (Number.isFinite(pageNum) && pageNum > 0) {
          node.style.order = String(this._getOrderForPage(pageNum));
        }
      }
    }

    _createGapCard(seg, targetGp, isLeading) {
      const card = el('div', 'eh-gap-card');
      // Place gap cleanly adjacent to its comic page range even in RTL order mode
      card.dataset.orderPage = String(isLeading ? seg.endComicPage : seg.startComicPage);

      const title = el(
        'div',
        'eh-gap-title',
        isLeading
          ? `↑ 前面未載入：第 ${seg.startComicPage} – ${seg.endComicPage} 頁`
          : `↓ 後面未載入：第 ${seg.startComicPage} – ${seg.endComicPage} 頁`
      );
      const sub = el('div', 'eh-gap-sub', '捲動接近時自動載入緊鄰 1 批；509 限流時暫停並可手動點擊');
      const isLoading = this.galleryStore.isGalleryPageLoading(targetGp);
      const btn = el(
        'button',
        'eh-retry-btn',
        isLoading
          ? '載入中…'
          : isLeading
            ? `↑ 載入上一批 (第 ${targetGp + 1} 批)`
            : `↓ 載入下一批 (第 ${targetGp + 1} 批)`
      );
      btn.disabled = isLoading;
      btn.addEventListener('click', () => {
        btn.disabled = true;
        btn.textContent = '載入中…';
        this._requestGalleryPage(targetGp, { manual: true });
      });

      card.append(title, sub, btn);
      return card;
    }

    _createPageSlot(pageNum) {
      const slot = el('div', 'eh-page-slot');
      slot.dataset.page = String(pageNum);
      slot.dataset.orderPage = String(pageNum);
      const state = this.imageLoader.getState(pageNum);
      this._renderSlotContent(slot, pageNum, state);
      return slot;
    }

    _updateSingleSlot(pageNum, state) {
      const slot = this.pageSlots.get(pageNum);
      if (!slot) return;
      const anchor = pageNum !== this.currentPage ? this._captureAnchorPos(this.currentPage) : null;
      this._renderSlotContent(slot, pageNum, state);
      this._sizeSlot(slot, pageNum, state);
      this._restoreAnchorPos(anchor);
    }

    _renderSlotContent(slot, pageNum, state) {
      slot.textContent = '';
      const total = this.galleryStore.totalImages || '?';

      if (state.status === 'loaded' && state.imageUrl) {
        slot.classList.remove('is-placeholder');
        const img = el('img', 'eh-page-img');
        img.src = state.imageUrl;
        img.alt = `Page ${pageNum}`;
        img.referrerPolicy = 'no-referrer';
        img.draggable = false;
        img.addEventListener('load', () => {
          if (img.naturalWidth && img.naturalHeight) {
            const st = this.imageLoader.getState(pageNum);
            if (!st.naturalWidth || !st.naturalHeight) {
              const anchor = pageNum !== this.currentPage ? this._captureAnchorPos(this.currentPage) : null;
              this._sizeSlot(slot, pageNum, {
                ...st,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
              });
              this._restoreAnchorPos(anchor);
            }
          }
        });
        img.addEventListener('error', () => {
          // Image rendered in DOM broke (e.g. expired keystamp); trigger retry path once
          if (!state.autoRetried) {
            this.imageLoader.retryPage(pageNum);
          }
        });
        slot.appendChild(img);
      } else {
        slot.classList.add('is-placeholder');
        const overlay = el('div', 'eh-page-overlay');
        const numBig = el('div', 'eh-page-num-big', `${pageNum}`);
        overlay.appendChild(numBig);

        if (state.status === 'resolving' || state.status === 'loading') {
          overlay.appendChild(el('div', 'eh-spinner'));
          overlay.appendChild(
            el('div', 'eh-page-msg', state.errorMessage || (state.status === 'resolving' ? '解析圖片位址中…' : '下載圖片中…'))
          );
        } else if (state.status === 'error' || state.status === 'limit509') {
          overlay.appendChild(el('div', 'eh-page-msg error', state.errorMessage || '圖片載入失敗'));
          const retryBtn = el('button', 'eh-retry-btn', '重試載入此頁');
          retryBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.imageLoader.retryPage(pageNum);
          });
          overlay.appendChild(retryBtn);
        } else {
          overlay.appendChild(el('div', 'eh-page-msg', '捲動至此處自動載入'));
        }
        slot.appendChild(overlay);
      }

      slot.appendChild(el('div', 'eh-page-badge', `${pageNum} / ${total}`));
    }

    _getViewportContentSize() {
      const vw = Math.max(200, (this.els.viewport.clientWidth || window.innerWidth) - 32);
      const vh = Math.max(200, (this.els.viewport.clientHeight || window.innerHeight) - 24);
      return { vw, vh };
    }

    _getAspectRatio(pageNum, state) {
      if (state && state.naturalWidth > 0 && state.naturalHeight > 0) {
        return state.naturalHeight / state.naturalWidth;
      }
      const item = this.galleryStore.getItem(pageNum);
      if (item && item.thumb && item.thumb.width > 0 && item.thumb.height > 0) {
        return item.thumb.height / item.thumb.width;
      }
      return 1.42;
    }

    _sizeSlot(slot, pageNum, state) {
      const { vw, vh } = this._getViewportContentSize();
      const scale = clamp(Number(this.settings.zoom) || 100, 50, 200) / 100;
      const fit = this.settings.fitMode;
      const st = state || this.imageLoader.getState(pageNum);
      const img = slot.querySelector('.eh-page-img');
      const ratio = this._getAspectRatio(pageNum, st);

      if (img) {
        slot.style.width = '';
        slot.style.height = '';
        if (fit === 'fit-width') {
          img.style.width = `${Math.round(vw * scale)}px`;
          img.style.height = 'auto';
        } else if (fit === 'fit-height') {
          img.style.height = `${Math.round(vh * scale)}px`;
          img.style.width = 'auto';
        } else {
          // original size
          if (st.naturalWidth > 0) {
            img.style.width = `${Math.round(st.naturalWidth * scale)}px`;
            img.style.height = 'auto';
          } else {
            img.style.width = 'auto';
            img.style.height = 'auto';
          }
        }
      } else {
        // Reserve consistent placeholder aspect ratio so scrolling doesn't jump
        let targetW;
        let targetH;
        if (fit === 'fit-height') {
          targetH = Math.round(vh * scale);
          targetW = Math.round(targetH / ratio);
        } else if (fit === 'original' && st.naturalWidth > 0 && st.naturalHeight > 0) {
          targetW = Math.round(st.naturalWidth * scale);
          targetH = Math.round(st.naturalHeight * scale);
        } else {
          targetW = Math.round(vw * scale);
          targetH = Math.round(targetW * ratio);
        }
        slot.style.width = `${Math.max(180, targetW)}px`;
        slot.style.height = `${Math.max(220, targetH)}px`;
      }
    }

    _updateAllSlotSizes() {
      for (const [pageNum, slot] of this.pageSlots.entries()) {
        this._sizeSlot(slot, pageNum);
      }
    }

    // === Scroll & Active Page Tracking ===
    _scrollToPageInstant(pageNum) {
      const slot = this.pageSlots.get(pageNum);
      if (!slot) return;
      const vp = this.els.viewport;
      const isHoriz = this.settings.readingMode === 'horizontal';
      const slotRect = slot.getBoundingClientRect();
      const vpRect = vp.getBoundingClientRect();

      if (isHoriz) {
        const delta = slotRect.left - vpRect.left - (vpRect.width - slotRect.width) / 2;
        vp.scrollLeft += delta;
      } else {
        const delta = slotRect.top - vpRect.top - 12;
        vp.scrollTop += delta;
      }
    }

    _onViewportScroll() {
      if (this.destroyed || this.pageSlots.size === 0) return;
      const vp = this.els.viewport;
      const vpRect = vp.getBoundingClientRect();
      const isHoriz = this.settings.readingMode === 'horizontal';
      const center = isHoriz ? vpRect.left + vpRect.width / 2 : vpRect.top + vpRect.height / 2;

      let bestPage = this.currentPage;
      let bestDist = Infinity;

      for (const [pageNum, slot] of this.pageSlots.entries()) {
        const r = slot.getBoundingClientRect();
        const slotCenter = isHoriz ? r.left + r.width / 2 : r.top + r.height / 2;
        const dist = Math.abs(slotCenter - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestPage = pageNum;
        }
      }

      if (bestPage !== this.currentPage) {
        this._setActivePage(bestPage, { scrollSidebar: !this.isSidebarHovered, saveProgress: true });
        this.imageLoader.setFocusPage(bestPage);
        this._checkChunkBoundaryAutoLoad(bestPage);
      }
    }

    _setActivePage(pageNum, { scrollSidebar = false, saveProgress = false } = {}) {
      const prevCard = this.thumbCards.get(this.currentPage);
      if (prevCard) prevCard.classList.remove('active');

      this.currentPage = pageNum;
      if (this.els.pageInput && this.shadow.activeElement !== this.els.pageInput) {
        this.els.pageInput.value = String(pageNum);
      }

      const activeCard = this.thumbCards.get(pageNum);
      if (activeCard) {
        activeCard.classList.add('active');
        if (scrollSidebar && !this.settings.sidebarCollapsed) {
          activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }

      if (saveProgress && this.storage && this.galleryStore.gid) {
        clearTimeout(this.progressTimer);
        this.progressTimer = setTimeout(() => {
          this.progressTimer = 0;
          if (this.destroyed) return;
          this.storage.saveGalleryProgress(
            this.galleryStore.gid,
            this.currentPage,
            this.galleryStore.totalImages
          );
          this._recordHistory(this.currentPage, { incrementCount: false });
        }, 500);
      }
    }

    _checkChunkBoundaryAutoLoad(pageNum) {
      if (!this._canAutoLoadGalleryPages()) return;
      const targets = ReaderUI.computeBidirectionalBoundaryTargets({
        pageNum,
        windowStartGp: this.visibleWindow.startGalleryPage,
        windowEndGp: this.visibleWindow.endGalleryPage,
        itemsPerPage: this.galleryStore.itemsPerPage,
        totalImages: this.galleryStore.totalImages,
        totalGalleryPages: this.galleryStore.totalGalleryPages,
        threshold: AUTO_BOUNDARY_THRESHOLD,
        pausedFor509: Boolean(this.imageLoader && this.imageLoader.pausedFor509),
      });

      if (targets.nextGp !== null) {
        this._requestGalleryPage(targets.nextGp, { manual: false });
      }
      if (targets.prevGp !== null) {
        this._requestGalleryPage(targets.prevGp, { manual: false });
      }
    }
  }

  root.EHReader = root.EHReader || {};
  root.EHReader.ReaderUI = ReaderUI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReaderUI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
