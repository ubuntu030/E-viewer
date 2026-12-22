(function () {
  'use strict';

  const Storage = globalThis.EHReader && globalThis.EHReader.Storage;
  const Favorites = globalThis.EHReader && globalThis.EHReader.Favorites;
  const History = globalThis.EHReader && globalThis.EHReader.History;
  if (!Storage) return;

  const els = {
    siteStatus: document.getElementById('site-status'),
    toggleEnabled: document.getElementById('toggle-enabled'),
    favCount: document.getElementById('fav-count'),
    btnOpenFavorites: document.getElementById('btn-open-favorites'),
    modeGroup: document.getElementById('mode-group'),
    dirGroup: document.getElementById('dir-group'),
    homeModeGroup: document.getElementById('home-mode-group'),
    homeInfGroup: document.getElementById('home-inf-group'),
    homeFloatGroup: document.getElementById('home-float-group'),
    homeScrollSlider: document.getElementById('home-scroll-slider'),
    homeScrollDisplay: document.getElementById('home-scroll-display'),
    homeFastSlider: document.getElementById('home-fast-slider'),
    homeFastDisplay: document.getElementById('home-fast-display'),
    zoomSlider: document.getElementById('zoom-slider'),
    zoomDisplay: document.getElementById('zoom-display'),
    gapSlider: document.getElementById('gap-slider'),
    gapDisplay: document.getElementById('gap-display'),
    vScrollSlider: document.getElementById('vscroll-slider'),
    vScrollDisplay: document.getElementById('vscroll-display'),
    hScrollSlider: document.getElementById('hscroll-slider'),
    hScrollDisplay: document.getElementById('hscroll-display'),
    historyCount: document.getElementById('history-count'),
    btnOpenHistory: document.getElementById('btn-open-history'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    toast: document.getElementById('popup-toast'),
  };

  let toastTimer = 0;

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 1600);
  }

  function setSegmentedActive(groupEl, value) {
    const buttons = groupEl.querySelectorAll('button');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === value);
    });
  }

  function updateSiteBadge() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) {
      els.siteStatus.textContent = '就緒';
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const urlStr = tabs && tabs[0] && tabs[0].url ? tabs[0].url : '';
      try {
        const u = new URL(urlStr);
        if (u.hostname === 'exhentai.org') {
          els.siteStatus.textContent = '已偵測：ExHentai.org';
          els.siteStatus.className = 'status-badge supported';
          return;
        }
        if (u.hostname === 'e-hentai.org') {
          els.siteStatus.textContent = '已偵測：E-Hentai.org';
          els.siteStatus.className = 'status-badge supported';
          return;
        }
      } catch {
        // ignore invalid url
      }
      els.siteStatus.textContent = '目前分頁非支援網站';
      els.siteStatus.className = 'status-badge unsupported';
    });
  }

  async function refreshHistoryCount() {
    const progressCount = await Storage.getProgressCount();
    const histCount = History ? Object.keys((await History.getData()).items || {}).length : 0;
    const count = Math.max(histCount, progressCount);
    els.historyCount.textContent = `已記錄 ${count} 本漫畫`;
  }

  async function refreshFavoritesCount() {
    if (!Favorites || !els.favCount) return;
    const data = await Favorites.getData();
    const count = Object.keys(data.items).length;
    els.favCount.textContent = `已收藏 ${count} 本漫畫`;
  }

  function renderSettings(settings) {
    els.toggleEnabled.checked = Boolean(settings.enabled);
    setSegmentedActive(els.modeGroup, settings.readingMode);
    setSegmentedActive(els.dirGroup, settings.horizontalDirection);
    setSegmentedActive(els.homeModeGroup, settings.homeEnhanced !== false ? 'on' : 'off');
    setSegmentedActive(els.homeInfGroup, settings.homeInfiniteScroll !== false ? 'on' : 'off');
    setSegmentedActive(els.homeFloatGroup, settings.homeFloatingScrollBtn !== false ? 'on' : 'off');
    els.homeScrollSlider.value = String(settings.homeScrollStep);
    els.homeScrollDisplay.textContent = `${settings.homeScrollStep}%`;
    els.homeFastSlider.value = String(settings.homeFastScrollStep);
    els.homeFastDisplay.textContent = `${settings.homeFastScrollStep}%`;
    els.zoomSlider.value = String(settings.zoom);
    els.zoomDisplay.textContent = `${settings.zoom}%`;
    els.gapSlider.value = String(settings.pageGap);
    els.gapDisplay.textContent = `${settings.pageGap}px`;
    els.vScrollSlider.value = String(settings.verticalScrollStep);
    els.vScrollDisplay.textContent = `${settings.verticalScrollStep}%`;
    els.hScrollSlider.value = String(settings.horizontalScrollStep);
    els.hScrollDisplay.textContent = `${settings.horizontalScrollStep}%`;
  }

  async function init() {
    updateSiteBadge();
    const settings = await Storage.getSettings();
    renderSettings(settings);
    await refreshHistoryCount();
    await refreshFavoritesCount();

    els.btnOpenFavorites.addEventListener('click', () => {
      if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id) {
          showToast('請先切換到 ExHentai / E-Hentai 分頁');
          return;
        }
        chrome.tabs.sendMessage(tab.id, { type: 'OPEN_FAVORITES' }, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            showToast('請先重新整理或前往 ExHentai / E-Hentai 頁面');
            return;
          }
          window.close();
        });
      });
    });

    els.homeModeGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.value) return;
      const homeEnhanced = btn.dataset.value === 'on';
      const next = await Storage.saveSettings({ homeEnhanced });
      renderSettings(next);
      showToast(homeEnhanced ? '首頁強化大圖網格：開啟' : '首頁已切回原版排版');
    });

    els.homeInfGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.value) return;
      const homeInfiniteScroll = btn.dataset.value === 'on';
      const next = await Storage.saveSettings({ homeInfiniteScroll });
      renderSettings(next);
      showToast(homeInfiniteScroll ? '首頁自動無限捲動：開啟' : '首頁自動無限捲動：關閉');
    });

    els.homeFloatGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.value) return;
      const homeFloatingScrollBtn = btn.dataset.value === 'on';
      const next = await Storage.saveSettings({ homeFloatingScrollBtn });
      renderSettings(next);
      showToast(homeFloatingScrollBtn ? '首頁浮動捲動按鈕：顯示' : '首頁浮動捲動按鈕：隱藏');
    });

    els.homeScrollSlider.addEventListener('input', () => {
      els.homeScrollDisplay.textContent = `${els.homeScrollSlider.value}%`;
    });

    els.homeScrollSlider.addEventListener('change', async () => {
      const homeScrollStep = Number(els.homeScrollSlider.value) || 40;
      await Storage.saveSettings({ homeScrollStep });
      showToast(`首頁上下捲動距離：${homeScrollStep}%`);
    });

    els.homeFastSlider.addEventListener('input', () => {
      els.homeFastDisplay.textContent = `${els.homeFastSlider.value}%`;
    });

    els.homeFastSlider.addEventListener('change', async () => {
      const homeFastScrollStep = Number(els.homeFastSlider.value) || 100;
      await Storage.saveSettings({ homeFastScrollStep });
      showToast(`首頁左右快捲距離：${homeFastScrollStep}%`);
    });

    els.toggleEnabled.addEventListener('change', async () => {
      await Storage.saveSettings({ enabled: els.toggleEnabled.checked });
      showToast(els.toggleEnabled.checked ? '已啟用連續閱讀器' : '已停用連續閱讀器');
    });

    els.modeGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.value) return;
      const mode = btn.dataset.value;
      const fitMode = mode === 'horizontal' ? 'fit-height' : 'fit-width';
      const next = await Storage.saveSettings({ readingMode: mode, fitMode });
      renderSettings(next);
      showToast(mode === 'horizontal' ? '預設：橫向連續 (高度符合)' : '預設：直向連續 (寬度符合)');
    });

    els.dirGroup.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.dataset.value) return;
      const dir = btn.dataset.value;
      const next = await Storage.saveSettings({ horizontalDirection: dir });
      renderSettings(next);
      showToast(dir === 'rtl' ? '預設橫向：右至左 (RTL)' : '預設橫向：左至右 (LTR)');
    });

    els.zoomSlider.addEventListener('input', () => {
      els.zoomDisplay.textContent = `${els.zoomSlider.value}%`;
    });

    els.zoomSlider.addEventListener('change', async () => {
      const zoom = Number(els.zoomSlider.value) || 100;
      await Storage.saveSettings({ zoom });
      showToast(`預設縮放：${zoom}%`);
    });

    els.gapSlider.addEventListener('input', () => {
      els.gapDisplay.textContent = `${els.gapSlider.value}px`;
    });

    els.gapSlider.addEventListener('change', async () => {
      const raw = Number(els.gapSlider.value);
      const pageGap = Number.isFinite(raw) ? raw : 0;
      await Storage.saveSettings({ pageGap });
      showToast(`圖片間距：${pageGap}px`);
    });

    els.vScrollSlider.addEventListener('input', () => {
      els.vScrollDisplay.textContent = `${els.vScrollSlider.value}%`;
    });

    els.vScrollSlider.addEventListener('change', async () => {
      const verticalScrollStep = Number(els.vScrollSlider.value) || 39;
      await Storage.saveSettings({ verticalScrollStep });
      showToast(`直向按鍵捲動距離：${verticalScrollStep}%`);
    });

    els.hScrollSlider.addEventListener('input', () => {
      els.hScrollDisplay.textContent = `${els.hScrollSlider.value}%`;
    });

    els.hScrollSlider.addEventListener('change', async () => {
      const horizontalScrollStep = Number(els.hScrollSlider.value) || 39;
      await Storage.saveSettings({ horizontalScrollStep });
      showToast(`橫向按鍵捲動距離：${horizontalScrollStep}%`);
    });

    if (els.btnOpenHistory) {
      els.btnOpenHistory.addEventListener('click', () => {
        if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return;
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const tab = tabs && tabs[0];
          if (!tab || !tab.id) {
            showToast('請先切換到 ExHentai / E-Hentai 分頁');
            return;
          }
          chrome.tabs.sendMessage(tab.id, { type: 'OPEN_HISTORY' }, () => {
            if (chrome.runtime && chrome.runtime.lastError) {
              showToast('請先重新整理或前往 ExHentai / E-Hentai 頁面');
              return;
            }
            window.close();
          });
        });
      });
    }

    els.btnClearHistory.addEventListener('click', async () => {
      const progressCount = await Storage.getProgressCount();
      const histCount = History ? Object.keys((await History.getData()).items || {}).length : 0;
      if (progressCount === 0 && histCount === 0) {
        showToast('目前沒有可清除的紀錄');
        return;
      }
      if (History) {
        await History.clearAll();
      }
      await Storage.clearAllProgress();
      await refreshHistoryCount();
      showToast('已清除所有閱讀歷史與進度');
    });
  }

  init();
})();
