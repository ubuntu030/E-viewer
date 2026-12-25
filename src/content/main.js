(function () {
  'use strict';

  const ns = globalThis.EHReader;
  if (!ns || !ns.Storage || !ns.Parser || !ns.GalleryStore || !ns.ImageLoader || !ns.ReaderUI) {
    return;
  }

  const { Storage, Favorites, History, Parser, GalleryStore, ImageLoader, ReaderUI, FavoritesUI, HomeUI } = ns;

  const PROGRESS_BAR_ID = 'eh-reader-resume-bar';
  const REOPEN_BTN_ID = 'eh-reader-reopen-pill';

  let currentSettings = { ...Storage.DEFAULT_SETTINGS };
  let activeReader = null;
  let activeHome = null;
  let reopenPill = null;
  const favoritesUI = Favorites && FavoritesUI ? new FavoritesUI(Favorites, History) : null;

  function isExHentai() {
    return location.hostname === 'exhentai.org';
  }

  function isNormalLeftClick(e) {
    return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }

  function injectPageBarStyle() {
    if (document.getElementById('eh-reader-page-style')) return;
    const style = document.createElement('style');
    style.id = 'eh-reader-page-style';
    const dark = isExHentai();
    style.textContent = `
      #${PROGRESS_BAR_ID} {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        max-width: 1180px;
        margin: 10px auto;
        padding: 9px 14px;
        border-radius: 6px;
        border: 1px solid ${dark ? '#5a6275' : '#b8b19f'};
        background: ${dark ? '#2d313b' : '#f2efea'};
        color: ${dark ? '#edf0f5' : '#433f38'};
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif;
        font-size: 13px;
        box-sizing: border-box;
      }
      #${PROGRESS_BAR_ID} .eh-rb-text {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
        flex-wrap: wrap;
      }
      #${PROGRESS_BAR_ID} .eh-rb-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn {
        padding: 5px 12px;
        border-radius: 4px;
        border: 1px solid ${dark ? '#7aa2f7' : '#5c0d11'};
        background: ${dark ? '#2f436e' : '#5c0d11'};
        color: #ffffff;
        font-size: 12px;
        font-family: inherit;
        cursor: pointer;
        white-space: nowrap;
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn:hover {
        filter: brightness(1.12);
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn.secondary {
        border-color: ${dark ? '#5b6273' : '#9c9381'};
        background: ${dark ? '#3d414d' : '#e3dfd6'};
        color: ${dark ? '#e8eaed' : '#433f38'};
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn.fav-active {
        border-color: #f7768e;
        background: #5a2234;
        color: #ffd0da;
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn.fav-lib {
        border-color: #c99742;
        background: ${dark ? '#3b301f' : '#efe3c6'};
        color: ${dark ? '#ffe2a4' : '#593e10'};
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn.hist-lib {
        border-color: ${dark ? '#6b8fc9' : '#5b78a3'};
        background: ${dark ? '#283548' : '#e1e8f3'};
        color: ${dark ? '#cfe0ff' : '#263d5e'};
      }
      #${PROGRESS_BAR_ID} .eh-rb-fav-group {
        display: inline-flex;
        align-items: stretch;
      }
      #${PROGRESS_BAR_ID} .eh-rb-fav-group .eh-rb-btn:first-child {
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }
      #${PROGRESS_BAR_ID} .eh-rb-fav-group .eh-rb-btn:last-child {
        border-top-left-radius: 0;
        border-bottom-left-radius: 0;
        border-left: none;
        padding: 5px 8px;
      }
      #${REOPEN_BTN_ID} {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483630;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 9px 15px;
        border-radius: 999px;
        border: 1px solid ${dark ? '#7aa2f7' : '#5c0d11'};
        background: ${dark ? '#262b36' : '#5c0d11'};
        color: #f4f6fb;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      }
      #${REOPEN_BTN_ID}:hover {
        filter: brightness(1.12);
      }
      #${REOPEN_BTN_ID}.hidden {
        display: none;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureReopenPill(onClick) {
    injectPageBarStyle();
    if (!reopenPill) {
      reopenPill = document.createElement('button');
      reopenPill.id = REOPEN_BTN_ID;
      reopenPill.textContent = '📖 開啟連續閱讀器';
      reopenPill.addEventListener('click', onClick);
      document.body.appendChild(reopenPill);
    }
    return reopenPill;
  }

  function launchReader({ galleryStore, imageLoader, initialPage, galleryMeta, onAfterClose }) {
    if (activeReader) return activeReader;
    if (reopenPill) reopenPill.classList.add('hidden');

    activeReader = new ReaderUI({
      galleryStore,
      imageLoader,
      storage: Storage,
      favorites: Favorites,
      history: History,
      favoritesUI,
      galleryMeta,
      settings: currentSettings,
      initialPage,
      onClose: (lastPage) => {
        activeReader = null;
        if (reopenPill) reopenPill.classList.remove('hidden');
        if (typeof onAfterClose === 'function') onAfterClose(lastPage);
      },
    });
    activeReader.mount();
    return activeReader;
  }

  // === Gallery Page (/g/*) ===
  async function initGalleryPage() {
    const parsed = Parser.parseGalleryDocument(document, location.href);
    if (!parsed.gid) return;

    const gdt = document.getElementById('gdt');
    if (!gdt) return;

    const galleryMeta = {
      gid: parsed.gid,
      token: parsed.token,
      url: parsed.galleryUrl,
      title: parsed.title,
      coverUrl: parsed.coverUrl || '',
      siteCategory: parsed.siteCategory || '',
      pages: parsed.totalImages || 0,
      posted: '',
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    };

    const galleryStore = new GalleryStore({
      galleryUrl: parsed.galleryUrl,
      gid: parsed.gid,
      token: parsed.token,
      title: parsed.title,
      totalImages: parsed.totalImages,
      itemsPerPage: parsed.itemsPerPage,
      totalGalleryPages: parsed.totalGalleryPages,
      parser: Parser,
    });
    galleryStore.seedFromParsedGallery(parsed);

    let lastReadPage = parsed.items.length > 0 ? parsed.items[0].page : 1;
    let savedProgress = await Storage.getGalleryProgress(parsed.gid);
    let favData = Favorites ? await Favorites.getData() : null;
    let histData = History ? await History.getData() : null;

    // Silently backfill/upgrade namespace tags for already-favorited galleries (0 extra requests)
    if (Favorites && favData && favData.items[parsed.gid] && galleryMeta.tags.length > 0) {
      const existingTags = favData.items[parsed.gid].tags || [];
      const needsUpgrade =
        existingTags.length === 0 ||
        (existingTags.some((t) => !t.includes(':')) && galleryMeta.tags.some((t) => t.includes(':'))) ||
        existingTags.length < galleryMeta.tags.length;
      if (needsUpgrade) {
        const res = await Favorites.updateItemTags(parsed.gid, galleryMeta.tags);
        if (res && res.data) favData = res.data;
      }
    }

    let isOpeningReader = false;

    const getEffectiveProgress = () => {
      const sp =
        savedProgress && savedProgress.page >= 1
          ? { page: savedProgress.page, total: savedProgress.total || 0, updatedAt: Number(savedProgress.updatedAt) || 0 }
          : null;
      const hiRaw = histData && histData.items ? histData.items[parsed.gid] : null;
      const hi =
        hiRaw && hiRaw.lastPage >= 1
          ? { page: hiRaw.lastPage, total: hiRaw.pages || 0, updatedAt: Number(hiRaw.lastReadAt) || 0 }
          : null;
      if (sp && hi) {
        return hi.updatedAt > sp.updatedAt ? hi : sp;
      }
      return sp || hi || null;
    };

    const openAtPage = async (pageNum) => {
      if (activeReader || isOpeningReader) return;
      isOpeningReader = true;
      try {
        const target = Math.max(1, Math.min(parsed.totalImages || pageNum, pageNum));
        lastReadPage = target;

        // Ensure only the single gallery page containing target is loaded (0 fetch if already loaded)
        const targetGp = galleryStore.getGalleryPageForComicPage(target);
        if (!galleryStore.isGalleryPageLoaded(targetGp)) {
          try {
            await galleryStore.ensureGalleryPage(targetGp);
          } catch {
            // Proceed and let ImageLoader retry/report
          }
        }

        const imageLoader = new ImageLoader({
          galleryStore,
          totalImages: galleryStore.totalImages,
          parser: Parser,
        });

        launchReader({
          galleryStore,
          imageLoader,
          initialPage: target,
          galleryMeta,
          onAfterClose: async (closedPage) => {
            lastReadPage = closedPage || lastReadPage;
            savedProgress = await Storage.getGalleryProgress(parsed.gid);
            renderGalleryBar();
          },
        });
      } finally {
        isOpeningReader = false;
      }
    };

    const renderGalleryBar = () => {
      const existing = document.getElementById(PROGRESS_BAR_ID);
      if (existing) existing.remove();

      injectPageBarStyle();
      const bar = document.createElement('div');
      bar.id = PROGRESS_BAR_ID;

      const text = document.createElement('div');
      text.className = 'eh-rb-text';
      const effectiveProgress = getEffectiveProgress();
      const hasValidProgress =
        effectiveProgress &&
        effectiveProgress.page >= 1 &&
        (galleryStore.totalImages === 0 || effectiveProgress.page <= galleryStore.totalImages);
      const isCompleted = Boolean(
        hasValidProgress && galleryStore.totalImages > 0 && effectiveProgress.page >= galleryStore.totalImages
      );

      if (hasValidProgress) {
        const totalLabel = galleryStore.totalImages || effectiveProgress.total || '?';
        text.textContent = isCompleted
          ? `上次閱讀進度：已讀完（共 ${totalLabel} 頁）`
          : `上次閱讀進度：第 ${effectiveProgress.page} / ${totalLabel} 頁`;
      } else {
        text.textContent = 'EH Continuous Reader';
      }

      const actions = document.createElement('div');
      actions.className = 'eh-rb-actions';

      if (Favorites && favoritesUI && favData) {
        const favItem = favData.items[parsed.gid];
        const catMap = new Map(favData.categories.map((c) => [c.id, c.name]));
        const catLabel = favItem
          ? favItem.categoryIds
              .map((id) => catMap.get(id))
              .filter(Boolean)
              .slice(0, 2)
              .join('、')
          : '';

        const favGroup = document.createElement('div');
        favGroup.className = 'eh-rb-fav-group';

        const btnFav = document.createElement('button');
        btnFav.className = `eh-rb-btn${favItem ? ' fav-active' : ' secondary'}`;
        btnFav.textContent = favItem
          ? `♥ 已收藏${catLabel ? ` (${catLabel})` : ''}`
          : '♡ 收藏此漫畫';
        btnFav.addEventListener('click', async () => {
          if (!favData.items[parsed.gid]) {
            await Favorites.quickAddFavorite(galleryMeta);
          } else {
            favoritesUI.openCategoryPopover(favGroup.getBoundingClientRect(), galleryMeta);
          }
        });

        const btnFavMenu = document.createElement('button');
        btnFavMenu.className = `eh-rb-btn${favItem ? ' fav-active' : ' secondary'}`;
        btnFavMenu.textContent = '▾';
        btnFavMenu.title = '選擇收藏分類';
        btnFavMenu.addEventListener('click', () => {
          favoritesUI.openCategoryPopover(favGroup.getBoundingClientRect(), galleryMeta);
        });

        favGroup.append(btnFav, btnFavMenu);

        const totalFavs = Object.keys(favData.items).length;
        const btnLib = document.createElement('button');
        btnLib.className = 'eh-rb-btn fav-lib';
        btnLib.textContent = `★ 收藏庫 (${totalFavs})`;
        btnLib.addEventListener('click', () => favoritesUI.openLibrary());

        actions.append(favGroup, btnLib);
      }

      if (History && favoritesUI) {
        const totalHistory = histData && histData.items ? Object.keys(histData.items).length : 0;
        const btnHistory = document.createElement('button');
        btnHistory.className = 'eh-rb-btn hist-lib';
        btnHistory.textContent = `🕒 歷史 (${totalHistory})`;
        btnHistory.addEventListener('click', () => favoritesUI.openLibrary({ tab: 'history' }));
        actions.appendChild(btnHistory);
      }

      if (hasValidProgress && isCompleted) {
        const btnReread = document.createElement('button');
        btnReread.className = 'eh-rb-btn';
        btnReread.textContent = '📖 從第 1 頁重讀';
        btnReread.addEventListener('click', () => openAtPage(1));
        actions.appendChild(btnReread);

        const btnLast = document.createElement('button');
        btnLast.className = 'eh-rb-btn secondary';
        btnLast.textContent = `跳至最後一頁 (${effectiveProgress.page})`;
        btnLast.addEventListener('click', () => openAtPage(effectiveProgress.page));
        actions.appendChild(btnLast);
      } else if (hasValidProgress) {
        const btnContinue = document.createElement('button');
        btnContinue.className = 'eh-rb-btn';
        btnContinue.textContent = `📖 繼續閱讀第 ${effectiveProgress.page} 頁`;
        btnContinue.addEventListener('click', () => openAtPage(effectiveProgress.page));
        actions.appendChild(btnContinue);

        const btnStart = document.createElement('button');
        btnStart.className = 'eh-rb-btn secondary';
        btnStart.textContent = '從第 1 頁開啟閱讀器';
        btnStart.addEventListener('click', () => openAtPage(1));
        actions.appendChild(btnStart);
      } else {
        const btnStart = document.createElement('button');
        btnStart.className = 'eh-rb-btn';
        btnStart.textContent = '從第 1 頁開啟閱讀器';
        btnStart.addEventListener('click', () => openAtPage(1));
        actions.appendChild(btnStart);
      }

      bar.append(text, actions);

      const parent = gdt.parentNode;
      if (parent) {
        parent.insertBefore(bar, gdt);
      }
    };

    renderGalleryBar();

    const resumePage = Parser.parseResumePageFromHash(location.hash);
    if (resumePage !== null) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {
        // ignore history error
      }
      openAtPage(resumePage);
    }

    if (Favorites) {
      Favorites.onChange((nextFavData) => {
        favData = nextFavData;
        renderGalleryBar();
      });
    }
    if (History) {
      History.onChange(async (nextHistData) => {
        histData = nextHistData;
        savedProgress = await Storage.getGalleryProgress(parsed.gid);
        renderGalleryBar();
      });
    }

    // Intercept normal left-click on any thumbnail link inside #gdt
    gdt.addEventListener(
      'click',
      (e) => {
        if (!currentSettings.enabled) return;
        if (!isNormalLeftClick(e)) return;
        const anchor = e.target && e.target.closest ? e.target.closest('a[href*="/s/"]') : null;
        if (!anchor || !gdt.contains(anchor)) return;

        const info = Parser.parseImagePageUrl(anchor.href);
        if (!info) return;

        e.preventDefault();
        e.stopPropagation();
        openAtPage(info.pageNumber);
      },
      true
    );
  }

  // === Single Image Page (/s/*) ===
  async function initSingleImagePage() {
    const parsed = Parser.parseSinglePageDocument(document, location.href);
    if (!parsed.gid || !parsed.galleryUrl) return;

    const galleryMeta = {
      gid: parsed.gid,
      token: parsed.token,
      url: parsed.galleryUrl,
      title: parsed.title,
      coverUrl: parsed.currentPage === 1 ? parsed.imageUrl : '',
      siteCategory: '',
      pages: parsed.totalImages || 0,
      posted: '',
      tags: [],
    };

    const galleryStore = new GalleryStore({
      galleryUrl: parsed.galleryUrl,
      gid: parsed.gid,
      token: parsed.token,
      title: parsed.title,
      totalImages: parsed.totalImages,
      itemsPerPage: 20,
      totalGalleryPages: parsed.totalImages > 0 ? Math.ceil(parsed.totalImages / 20) : 1,
      parser: Parser,
    });

    galleryStore.seedSinglePage(parsed.currentPage, {
      url: parsed.pageUrl,
      title: `Page ${parsed.currentPage}`,
      filename: parsed.filename,
      prevUrl: parsed.prevUrl,
      nextUrl: parsed.nextUrl,
    });

    let metadataInitialized = false;
    let activeImageLoader = null;

    const initGalleryMetadataLazy = async () => {
      if (metadataInitialized) return;
      metadataInitialized = true;
      try {
        // Fetch gallery page 0 once to learn accurate itemsPerPage + cover/category/tags metadata
        const gParsed = await galleryStore.ensureGalleryPage(0);
        if (gParsed) {
          galleryMeta.title = gParsed.title || galleryMeta.title;
          galleryMeta.coverUrl = gParsed.coverUrl || galleryMeta.coverUrl;
          galleryMeta.siteCategory = gParsed.siteCategory || galleryMeta.siteCategory;
          galleryMeta.pages = gParsed.totalImages || galleryMeta.pages;
          galleryMeta.tags = Array.isArray(gParsed.tags) ? gParsed.tags : galleryMeta.tags;
          if (activeReader) {
            activeReader.setGalleryMeta(galleryMeta);
          }
        }
        // If current page lives on another gallery page, fetch strictly that 1 page too
        const targetGp = galleryStore.getGalleryPageForComicPage(parsed.currentPage);
        if (targetGp > 0 && !galleryStore.isGalleryPageLoaded(targetGp)) {
          await galleryStore.ensureGalleryPage(targetGp);
        }
        // Re-trigger focus preload now that neighboring /s/ links are seeded
        if (activeImageLoader && activeReader) {
          activeImageLoader.setFocusPage(activeReader.currentPage);
        }
      } catch {
        // Keep reader usable with prev/next links even if gallery HTML fetch fails
      }
    };

    const openReaderFromSingle = () => {
      if (activeReader) return;
      const imageLoader = new ImageLoader({
        galleryStore,
        totalImages: galleryStore.totalImages,
        parser: Parser,
      });
      activeImageLoader = imageLoader;

      // Seed current page image directly from already-loaded DOM (0 extra fetch!)
      imageLoader.seedResolvedPage(parsed.currentPage, {
        imageUrl: parsed.imageUrl,
        nlToken: parsed.nlToken,
        naturalWidth: parsed.naturalWidth,
        naturalHeight: parsed.naturalHeight,
        isBandwidthLimit: parsed.isBandwidthLimit,
      });

      launchReader({
        galleryStore,
        imageLoader,
        initialPage: parsed.currentPage,
        galleryMeta,
        onAfterClose: () => {
          activeImageLoader = null;
        },
      });

      initGalleryMetadataLazy();
    };

    ensureReopenPill(openReaderFromSingle);

    if (currentSettings.enabled) {
      openReaderFromSingle();
    } else if (reopenPill) {
      reopenPill.classList.remove('hidden');
    }
  }

  // === Homepage / List Pages ===
  function initListPage() {
    if (!HomeUI) return;
    const listCheck = Parser.parseListDocument(document, location.href);
    if (!listCheck.hasList) return;

    activeHome = new HomeUI({
      parser: Parser,
      storage: Storage,
      favorites: Favorites,
      history: History,
      favoritesUI,
      settings: currentSettings,
    });
    activeHome.init();
  }

  async function init() {
    currentSettings = await Storage.getSettings();

    Storage.onSettingsChanged((nextSettings) => {
      currentSettings = nextSettings;
      if (activeReader) {
        activeReader.applyExternalSettings(nextSettings);
      }
      if (activeHome) {
        activeHome.applyExternalSettings(nextSettings);
      }
    });

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg && msg.type === 'OPEN_FAVORITES' && favoritesUI) {
          favoritesUI.openLibrary({ tab: 'favorites' });
          sendResponse({ ok: true });
          return true;
        }
        if (msg && msg.type === 'OPEN_HISTORY' && favoritesUI) {
          favoritesUI.openLibrary({ tab: 'history' });
          sendResponse({ ok: true });
          return true;
        }
        return false;
      });
    }

    if (/^\/g\/\d+\/[0-9a-fA-F]+/i.test(location.pathname)) {
      initGalleryPage();
    } else if (/^\/s\/[0-9a-fA-F]+\/\d+-\d+/i.test(location.pathname)) {
      initSingleImagePage();
    } else {
      initListPage();
    }
  }

  init();
})();
