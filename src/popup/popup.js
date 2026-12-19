(function () {
  'use strict';

  const Storage = globalThis.EHReader && globalThis.EHReader.Storage;
  if (!Storage) return;

  const els = {
    siteStatus: document.getElementById('site-status'),
    toggleEnabled: document.getElementById('toggle-enabled'),
    modeGroup: document.getElementById('mode-group'),
    dirGroup: document.getElementById('dir-group'),
    zoomSlider: document.getElementById('zoom-slider'),
    zoomDisplay: document.getElementById('zoom-display'),
    gapSlider: document.getElementById('gap-slider'),
    gapDisplay: document.getElementById('gap-display'),
    vScrollSlider: document.getElementById('vscroll-slider'),
    vScrollDisplay: document.getElementById('vscroll-display'),
    hScrollSlider: document.getElementById('hscroll-slider'),
    hScrollDisplay: document.getElementById('hscroll-display'),
    historyCount: document.getElementById('history-count'),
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
    const count = await Storage.getProgressCount();
    els.historyCount.textContent = `已記錄 ${count} 本相簿`;
  }

  function renderSettings(settings) {
    els.toggleEnabled.checked = Boolean(settings.enabled);
    setSegmentedActive(els.modeGroup, settings.readingMode);
    setSegmentedActive(els.dirGroup, settings.horizontalDirection);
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

    els.btnClearHistory.addEventListener('click', async () => {
      const count = await Storage.getProgressCount();
      if (count === 0) {
        showToast('目前沒有可清除的紀錄');
        return;
      }
      await Storage.clearAllProgress();
      await refreshHistoryCount();
      showToast('已清除所有閱讀進度');
    });
  }

  init();
})();
