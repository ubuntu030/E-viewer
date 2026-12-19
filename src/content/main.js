(function () {
  'use strict';

  const ns = globalThis.EHReader;
  if (!ns || !ns.Storage || !ns.Parser || !ns.GalleryStore || !ns.ImageLoader || !ns.ReaderUI) {
    return;
  }

  const { Storage, Parser, GalleryStore, ImageLoader, ReaderUI } = ns;

  const PROGRESS_BAR_ID = 'eh-reader-resume-bar';
  const REOPEN_BTN_ID = 'eh-reader-reopen-pill';

  let currentSettings = { ...Storage.DEFAULT_SETTINGS };
  let activeReader = null;
  let reopenPill = null;

  function isExHentai() {
    return location.hostname === 'exhentai.org';
  }

  function isNormalLeftClick(e) {
    return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }

  function injectResumeBarStyle() {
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
      }
      #${PROGRESS_BAR_ID} .eh-rb-actions {
        display: flex;
        align-items: center;
        gap: 8px;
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
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn:hover {
        filter: brightness(1.12);
      }
      #${PROGRESS_BAR_ID} .eh-rb-btn.secondary {
        border-color: ${dark ? '#5b6273' : '#9c9381'};
        background: ${dark ? '#3d414d' : '#e3dfd6'};
        color: ${dark ? '#e8eaed' : '#433f38'};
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
    injectResumeBarStyle();
    if (!reopenPill) {
      reopenPill = document.createElement('button');
      reopenPill.id = REOPEN_BTN_ID;
      reopenPill.textContent = '📖 開啟連續閱讀器';
      reopenPill.addEventListener('click', onClick);
      document.body.appendChild(reopenPill);
    }
    return reopenPill;
  }

  function launchReader({ galleryStore, imageLoader, initialPage, onAfterClose }) {
    if (activeReader) return activeReader;
    if (reopenPill) reopenPill.classList.add('hidden');

    activeReader = new ReaderUI({
      galleryStore,
      imageLoader,
      storage: Storage,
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

    const openAtPage = async (pageNum) => {
      if (activeReader) return;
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
        onAfterClose: async (closedPage) => {
          lastReadPage = closedPage || lastReadPage;
          const updatedProgress = await Storage.getGalleryProgress(parsed.gid);
          renderResumeBar(updatedProgress);
        },
      });
    };

    const renderResumeBar = (progress) => {
      const existing = document.getElementById(PROGRESS_BAR_ID);
      if (existing) existing.remove();
      if (!progress || !progress.page || progress.page < 1) return;
      if (galleryStore.totalImages > 0 && progress.page > galleryStore.totalImages) return;

      injectResumeBarStyle();
      const bar = document.createElement('div');
      bar.id = PROGRESS_BAR_ID;

      const text = document.createElement('div');
      text.className = 'eh-rb-text';
      const totalLabel = galleryStore.totalImages || progress.total || '?';
      text.textContent = `上次閱讀進度：第 ${progress.page} / ${totalLabel} 頁`;

      const actions = document.createElement('div');
      actions.className = 'eh-rb-actions';

      const btnContinue = document.createElement('button');
      btnContinue.className = 'eh-rb-btn';
      btnContinue.textContent = `📖 繼續閱讀第 ${progress.page} 頁`;
      btnContinue.addEventListener('click', () => openAtPage(progress.page));

      const btnStart = document.createElement('button');
      btnStart.className = 'eh-rb-btn secondary';
      btnStart.textContent = '從第 1 頁開啟閱讀器';
      btnStart.addEventListener('click', () => openAtPage(1));

      actions.append(btnContinue, btnStart);
      bar.append(text, actions);

      // Insert cleanly right above #gdt (or its parent .gtb pagination wrapper if present)
      const parent = gdt.parentNode;
      if (parent) {
        parent.insertBefore(bar, gdt);
      }
    };

    const savedProgress = await Storage.getGalleryProgress(parsed.gid);
    renderResumeBar(savedProgress);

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
        // Fetch gallery page 0 once to learn accurate itemsPerPage + initial metadata
        await galleryStore.ensureGalleryPage(0);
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

  async function init() {
    currentSettings = await Storage.getSettings();

    Storage.onSettingsChanged((nextSettings) => {
      currentSettings = nextSettings;
      if (activeReader) {
        activeReader.applyExternalSettings(nextSettings);
      }
    });

    if (/^\/g\/\d+\/[0-9a-fA-F]+/i.test(location.pathname)) {
      initGalleryPage();
    } else if (/^\/s\/[0-9a-fA-F]+\/\d+-\d+/i.test(location.pathname)) {
      initSingleImagePage();
    }
  }

  init();
})();
