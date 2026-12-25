(function (root) {
  'use strict';

  const ns = (root.EHReader = root.EHReader || {});

  const POPOVER_HOST_ID = 'eh-favorites-popover-host';
  const LIBRARY_HOST_ID = 'eh-favorites-library-host';
  const BACKFILL_COOLDOWN_MS = 1200;

  const CATEGORY_COLORS = {
    doujinshi: '#9e2720',
    manga: '#db6c24',
    'artist cg': '#d38f1d',
    'game cg': '#6a936d',
    western: '#ab9f60',
    'non-h': '#5fa9cf',
    'image set': '#325ca2',
    cosplay: '#6a32a2',
    'asian porn': '#a23282',
    misc: '#777777',
  };

  function getCategoryColor(siteCategory) {
    const key = String(siteCategory || '').trim().toLowerCase();
    return CATEGORY_COLORS[key] || '#5b6274';
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function buildResumeUrl(url, page) {
    if (ns.Parser && typeof ns.Parser.buildResumeGalleryUrl === 'function') {
      return ns.Parser.buildResumeGalleryUrl(url, page);
    }
    if (!url || typeof url !== 'string') return '#';
    const n = Math.floor(Number(page));
    const cleanPage = Number.isFinite(n) && n >= 1 ? n : 1;
    return `${url.replace(/#.*$/, '')}#eh-resume=${cleanPage}`;
  }

  function navigateToResume(url, page, e) {
    const target = buildResumeUrl(url, page);
    if (!target || target === '#') return;
    if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      window.open(target, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = target;
    }
  }

  const FAVORITES_CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
  color: #e8eaed;
  font-size: 13px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}
*, *::before, *::after { box-sizing: border-box; }

/* Popover */
.fav-pop-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483644;
  background: transparent;
}
.fav-pop {
  position: fixed;
  z-index: 2147483645;
  width: 268px;
  max-height: 400px;
  display: flex;
  flex-direction: column;
  background: #23262e;
  border: 1px solid #4d5466;
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  color: #e8eaed;
}
.fav-pop-head {
  padding: 10px 12px 8px;
  border-bottom: 1px solid #383d4a;
  background: #1d2027;
}
.fav-pop-title {
  font-size: 12px;
  font-weight: 700;
  color: #f1f3f8;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fav-pop-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fav-pop-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
  user-select: none;
  font-size: 12px;
  color: #dbe0ea;
}
.fav-pop-item:hover { background: #303542; }
.fav-pop-item input[type="checkbox"] {
  accent-color: #7aa2f7;
  width: 15px;
  height: 15px;
  cursor: pointer;
  margin: 0;
}
.fav-pop-item-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-pop-new {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #383d4a;
}
.fav-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid #484f61;
  background: #181a20;
  color: #f1f3f8;
  font-size: 12px;
  font-family: inherit;
}
.fav-input:focus { outline: none; border-color: #7aa2f7; }
.fav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 5px;
  border: 1px solid #4a5163;
  background: #333742;
  color: #e8eaed;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  text-decoration: none;
}
.fav-btn:hover { background: #414656; border-color: #656f87; }
.fav-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  pointer-events: none;
}
.fav-btn.active {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #e6efff;
}
.fav-btn.primary {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #e6efff;
}
.fav-btn.primary:hover { background: #3b5387; }
.fav-btn.warn {
  background: #3f3321;
  border-color: #c99742;
  color: #ffe2a4;
}
.fav-btn.warn:hover { background: #524129; }
.fav-btn.danger {
  background: #42222b;
  border-color: #6b3340;
  color: #ffb8c6;
}
.fav-btn.danger:hover { background: #5a2c38; border-color: #f7768e; }
.fav-btn.fav-active {
  background: #4e2231;
  border-color: #f7768e;
  color: #ffd0da;
}
.fav-btn.fav-active:hover { background: #612a3d; }

/* Mode Switcher Tabs in Sidebar */
.fav-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  padding: 10px 10px 8px;
  border-bottom: 1px solid #3a3f4d;
  background: #20232b;
}
.fav-mode-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 32px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid #3f4657;
  background: #2b2f3a;
  color: #c5ccd9;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.fav-mode-tab:hover {
  background: #363b49;
  color: #f1f3f8;
}
.fav-mode-tab.active {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #eef4ff;
}
.fav-progress-badge {
  position: absolute;
  bottom: 6px;
  left: 6px;
  z-index: 4;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(15, 17, 22, 0.88);
  border: 1px solid rgba(122, 162, 247, 0.55);
  color: #dbe8ff;
  font-size: 10px;
  font-weight: 700;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  pointer-events: auto;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.fav-progress-badge:hover {
  background: rgba(47, 67, 110, 0.96);
  border-color: #7aa2f7;
  color: #ffffff;
}
.fav-progress-badge.completed {
  border-color: rgba(115, 218, 202, 0.65);
  background: rgba(20, 48, 45, 0.9);
  color: #9ff0e4;
}
.fav-progress-badge.completed:hover {
  background: rgba(28, 70, 64, 0.96);
  border-color: #73daca;
  color: #e2fff9;
}
.fav-hist-meta {
  font-size: 11px;
  color: #96a0b5;
  font-variant-numeric: tabular-nums;
}
.fav-pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #383d4a;
  background: #1d2027;
}

/* Full Library Modal */
.fav-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 12, 16, 0.78);
  backdrop-filter: blur(4px);
  padding: 18px;
}
.fav-modal-overlay.fullscreen {
  padding: 0;
}
.fav-modal {
  display: flex;
  width: min(1320px, 96vw);
  height: min(880px, 93vh);
  background: #1e2027;
  border: 1px solid #454b5c;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
}
.fav-modal-overlay.fullscreen .fav-modal {
  width: 100vw;
  height: 100vh;
  max-width: none;
  max-height: none;
  border-radius: 0;
  border: none;
}
.fav-size-group {
  display: inline-flex;
  align-items: stretch;
  flex-shrink: 0;
}
.fav-size-group .fav-btn {
  padding: 0 8px;
  border-radius: 0;
  border-left: none;
}
.fav-size-group .fav-btn:first-child {
  border-top-left-radius: 5px;
  border-bottom-left-radius: 5px;
  border-left: 1px solid #4a5163;
}
.fav-size-group .fav-btn:last-child {
  border-top-right-radius: 5px;
  border-bottom-right-radius: 5px;
}
.fav-sidebar {
  width: 248px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #252831;
  border-right: 1px solid #3a3f4d;
}
.fav-sb-head {
  padding: 14px 14px 10px;
  border-bottom: 1px solid #3a3f4d;
  font-size: 14px;
  font-weight: 700;
  color: #f1f3f8;
  display: flex;
  align-items: center;
  gap: 6px;
}
.fav-sb-hint {
  padding: 6px 12px;
  font-size: 10px;
  color: #8c95a9;
  border-bottom: 1px solid #323643;
  background: #21242c;
}
.fav-cat-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fav-cat-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  cursor: pointer;
  color: #cfd4de;
  font-size: 12px;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}
.fav-cat-row:hover { background: #313542; color: #f1f3f8; }
.fav-cat-row.active {
  background: #2f436e;
  color: #e6efff;
  font-weight: 600;
}
.fav-cat-row.drag-over {
  background: rgba(122, 162, 247, 0.25);
  border-color: #7aa2f7;
  color: #ffffff;
}
.fav-cat-row.drag-copy {
  background: rgba(115, 218, 202, 0.22);
  border-color: #73daca;
  color: #e2fff9;
}
.fav-drop-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 4px;
  background: #7aa2f7;
  color: #141722;
  flex-shrink: 0;
}
.fav-cat-row.drag-copy .fav-drop-badge {
  background: #73daca;
}
.fav-cat-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-cat-count {
  font-size: 11px;
  color: #9aa2b4;
  font-variant-numeric: tabular-nums;
}
.fav-cat-row.active .fav-cat-count { color: #b9d2ff; }
.fav-cat-actions {
  display: none;
  align-items: center;
  gap: 2px;
}
.fav-cat-row:hover .fav-cat-actions { display: flex; }
.fav-mini-btn {
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #aeb6c7;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  padding: 0;
}
.fav-mini-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
.fav-mini-btn.del:hover { background: rgba(247,118,142,0.22); color: #ffb8c6; }
.fav-sb-add {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #3a3f4d;
}
.fav-sb-foot {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #3a3f4d;
  background: #20232b;
}
.fav-sb-foot .fav-btn { flex: 1; font-size: 11px; padding: 0 6px; }

.fav-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #1b1d23;
}
.fav-toolbar {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-bottom: 1px solid #353a46;
  background: #23262e;
  flex-wrap: wrap;
}
.fav-search {
  flex: 1;
  min-width: 170px;
  max-width: 340px;
}
.fav-select {
  height: 28px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid #484f61;
  background: #181a20;
  color: #e8eaed;
  font-size: 12px;
  font-family: inherit;
}

/* Bulk Action Bar */
.fav-bulk-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 14px;
  border-bottom: 1px solid #3e4e72;
  background: #232c40;
  flex-wrap: wrap;
  font-size: 12px;
}
.fav-bulk-count {
  font-weight: 700;
  color: #b7d0ff;
  margin-right: 4px;
}
.fav-bulk-sep {
  width: 1px;
  height: 18px;
  background: #42506d;
}

/* Active Tag Filter Bar & Collapsible Tag Panel */
.fav-active-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 14px;
  border-bottom: 1px solid #313644;
  background: #1f222a;
}
.fav-active-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  cursor: pointer;
  border: 1px solid rgba(122, 162, 247, 0.55);
  background: rgba(122, 162, 247, 0.2);
  color: #dce8ff;
}
.fav-active-chip.exclude {
  border-color: rgba(247, 118, 142, 0.65);
  background: rgba(247, 118, 142, 0.2);
  color: #ffd0da;
  text-decoration: line-through;
}

.fav-tag-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid #383e4f;
  background: #21242d;
  max-height: 220px;
  overflow: hidden;
}
.fav-tag-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fav-ns-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.fav-ns-tab {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid #41485b;
  background: #2b2f3b;
  color: #c2c9d8;
  font-size: 11px;
  cursor: pointer;
}
.fav-ns-tab:hover { background: #363c4b; color: #fff; }
.fav-ns-tab.active {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #eef4ff;
  font-weight: 600;
}
.fav-tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  overflow-y: auto;
  max-height: 145px;
  padding-right: 4px;
}
.fav-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid #3f4657;
  background: #2b2f3a;
  color: #d6dbe6;
  font-size: 11px;
  cursor: pointer;
  user-select: none;
}
.fav-tag-chip:hover { border-color: #6b7690; background: #353b49; }
.fav-tag-chip.include {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #f0f5ff;
  font-weight: 600;
}
.fav-tag-chip.exclude {
  background: #4e222e;
  border-color: #f7768e;
  color: #ffd0da;
  text-decoration: line-through;
}
.fav-tag-chip-cnt {
  color: #8f98ac;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.fav-tag-chip.include .fav-tag-chip-cnt { color: #b9d2ff; }
.fav-tag-hint {
  font-size: 10px;
  color: #8c94a8;
}

/* Collapsible Usage Tips / Help Panel */
.fav-help-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid #3c4b68;
  background: #1e2432;
  color: #dbe2f0;
  font-size: 12px;
}
.fav-help-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fav-help-title {
  font-size: 12px;
  font-weight: 700;
  color: #b7d0ff;
}
.fav-help-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 8px 16px;
}
.fav-help-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.45;
  color: #cfd6e6;
}
.fav-help-item strong {
  color: #eef3ff;
  font-size: 12px;
}
.fav-help-kbd {
  display: inline-block;
  padding: 0 5px;
  border-radius: 3px;
  border: 1px solid #4c566e;
  background: #2b3140;
  color: #e6eeff;
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.fav-grid-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
}
.fav-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 14px;
}
.fav-grid.size-small {
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}
.fav-grid.size-medium {
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 14px;
}
.fav-grid.size-large {
  grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
  gap: 16px;
}
.fav-grid.size-small .fav-card-body {
  padding: 6px 7px;
  gap: 4px;
}
.fav-grid.size-small .fav-card-title {
  font-size: 11px;
}
.fav-grid.size-small .fav-card-actions {
  gap: 4px;
}
.fav-grid.size-small .fav-card-actions .fav-btn {
  height: 22px;
  font-size: 10px;
  padding: 0 4px;
}
.fav-card {
  position: relative;
  display: flex;
  flex-direction: column;
  background: #262932;
  border: 1.5px solid #383d4a;
  border-radius: 8px;
  overflow: hidden;
  transition: transform 0.14s ease, border-color 0.14s ease, opacity 0.14s ease, box-shadow 0.14s ease;
}
.fav-card:hover {
  transform: translateY(-2px);
  border-color: #667391;
}
.fav-card.selected {
  border-color: #7aa2f7;
  box-shadow: 0 0 0 2px rgba(122, 162, 247, 0.35);
}
.fav-card.dragging {
  opacity: 0.45;
}
.fav-cover-wrap {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 250 / 355;
  background: #16181e;
  overflow: hidden;
  text-decoration: none;
}
.fav-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  -webkit-user-drag: none;
}
.fav-cover-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  text-align: center;
  color: #7d8597;
  font-size: 11px;
}

/* Multi-select Checkbox Overlay */
.fav-select-box {
  position: absolute;
  top: 7px;
  left: 7px;
  z-index: 4;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1.5px solid rgba(255, 255, 255, 0.5);
  background: rgba(18, 20, 27, 0.8);
  color: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 14px;
  font-weight: 800;
  opacity: 0;
  transition: opacity 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
  padding: 0;
}
.fav-card:hover .fav-select-box,
.fav-grid.has-selection .fav-select-box,
.fav-grid.selection-mode .fav-select-box,
.fav-card.selected .fav-select-box {
  opacity: 1;
}
.fav-grid.selection-mode .fav-card {
  cursor: pointer;
}
.fav-card.selected .fav-select-box {
  background: #7aa2f7;
  border-color: #cfe0ff;
  color: #101522;
}

.fav-site-badge {
  position: absolute;
  top: 7px;
  right: 7px;
  padding: 2px 6px;
  border-radius: 4px;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0,0,0,0.45);
  pointer-events: none;
}
.fav-pages-badge {
  position: absolute;
  bottom: 6px;
  right: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(15, 17, 22, 0.82);
  color: #e8eaed;
  font-size: 10px;
  font-weight: 600;
  pointer-events: none;
}
.fav-card-body {
  padding: 8px 9px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
}
.fav-card-title {
  color: #eceff5;
  text-decoration: none;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fav-card-title:hover { color: #9ec0ff; }
.fav-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}
.fav-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(122, 162, 247, 0.16);
  border: 1px solid rgba(122, 162, 247, 0.35);
  color: #a9c7ff;
  font-size: 10px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-card-tag {
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid #3c4252;
  background: #303440;
  color: #c2c8d6;
  font-size: 10px;
  cursor: pointer;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-card-tag:hover {
  border-color: #7aa2f7;
  color: #eaf1ff;
}
.fav-card-actions {
  margin-top: auto;
  display: flex;
  gap: 6px;
  padding-top: 2px;
}
.fav-card-actions .fav-btn {
  flex: 1;
  height: 25px;
  font-size: 11px;
  padding: 0 6px;
}
.fav-card-actions .fav-btn.open-tab {
  flex: 0 0 auto;
  min-width: 28px;
  padding: 0 7px;
  text-decoration: none;
  color: #b7d0ff;
  border-color: #4b5c82;
  background: #26314a;
}
.fav-card-actions .fav-btn.open-tab:hover {
  background: #334366;
  border-color: #7aa2f7;
  color: #ffffff;
}
.fav-empty {
  padding: 64px 20px;
  text-align: center;
  color: #8c94a6;
  font-size: 14px;
}
.fav-toast {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483647;
  padding: 7px 14px;
  border-radius: 6px;
  background: rgba(20, 22, 28, 0.94);
  border: 1px solid #52596d;
  color: #e8eaed;
  font-size: 12px;
  pointer-events: none;
}

/* Interactive Hover Tag Popup */
.fav-hover-pop {
  position: fixed;
  z-index: 2147483646;
  width: 310px;
  max-width: calc(100vw - 24px);
  max-height: 340px;
  display: flex;
  flex-direction: column;
  background: #20232c;
  border: 1px solid #535d76;
  border-radius: 10px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65);
  overflow: hidden;
  color: #e8eaed;
}
.fav-hp-head {
  padding: 9px 12px 7px;
  border-bottom: 1px solid #353b4a;
  background: #1a1d24;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fav-hp-title {
  font-size: 12px;
  font-weight: 700;
  color: #f1f3f8;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fav-hp-sub {
  font-size: 10px;
  color: #8f98ac;
}
.fav-hp-body {
  flex: 1;
  overflow-y: auto;
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fav-hp-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fav-hp-ns {
  font-size: 10px;
  font-weight: 700;
  color: #9ec0ff;
  text-transform: lowercase;
  letter-spacing: 0.02em;
}
.fav-hp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
@media (max-width: 780px) {
  .fav-modal { flex-direction: column; width: 96vw; height: 94vh; }
  .fav-sidebar { width: 100%; max-height: 200px; border-right: none; border-bottom: 1px solid #3a3f4d; }
}
`;

  class FavoritesUI {
    constructor(favoritesStore, historyStore) {
      this.store = favoritesStore || ns.Favorites;
      this.history = historyStore || ns.History || null;
      this.storage = ns.Storage;
      this.popoverHost = null;
      this.libraryHost = null;
      this.libraryState = {
        activeTab: 'favorites',
        selectedCategoryId: 'all',
        historyFilter: 'all',
        historySort: 'recent',
        search: '',
        sort: 'newest',
        helpOpen: false,
        hoverTagsEnabled: true,
        fullscreen: true,
        cardSize: 'medium',
        selectionMode: false,
        tagPanelOpen: false,
        selectedNamespace: 'all',
        includeTags: [],
        excludeTags: [],
        tagMatchMode: 'and',
      };
      this.hoverShowTimer = 0;
      this.hoverHideTimer = 0;
      this.selectedGids = new Set();
      this.lastClickedGid = null;
      this.backfillRunning = false;
      this.backfillAbort = false;
      this.backfillProgress = { done: 0, total: 0 };

      this.libraryUnsub = null;
      this.historyUnsub = null;
      this._switchTabFn = null;
      this.popoverKeyHandler = null;
      this.libraryKeyHandler = null;
    }

    isOpen() {
      return Boolean(this.libraryHost || this.popoverHost);
    }

    closePopover() {
      if (this.popoverKeyHandler) {
        window.removeEventListener('keydown', this.popoverKeyHandler, true);
        this.popoverKeyHandler = null;
      }
      if (this.popoverHost && this.popoverHost.parentNode) {
        this.popoverHost.parentNode.removeChild(this.popoverHost);
      }
      this.popoverHost = null;
    }

    async openCategoryPopover(anchorRect, galleryMeta) {
      this.closePopover();
      if (!galleryMeta || !galleryMeta.gid) return;

      const data = await this.store.getData();
      const host = document.createElement('div');
      host.id = POPOVER_HOST_ID;
      const shadow = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = FAVORITES_CSS;
      shadow.appendChild(style);

      const backdrop = el('div', 'fav-pop-backdrop');
      backdrop.addEventListener('click', () => this.closePopover());
      shadow.appendChild(backdrop);

      const pop = el('div', 'fav-pop');
      const head = el('div', 'fav-pop-head');
      head.appendChild(el('div', 'fav-pop-title', galleryMeta.title || `Gallery ${galleryMeta.gid}`));
      pop.appendChild(head);

      const listEl = el('div', 'fav-pop-list');
      pop.appendChild(listEl);

      let currentData = data;
      const renderList = () => {
        listEl.textContent = '';
        const item = currentData.items[String(galleryMeta.gid)];
        const selected = new Set(item ? item.categoryIds : []);

        for (const cat of currentData.categories) {
          const row = el('label', 'fav-pop-item');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = selected.has(cat.id);
          cb.addEventListener('change', async () => {
            const nextIds = new Set(selected);
            if (cb.checked) nextIds.add(cat.id);
            else nextIds.delete(cat.id);
            const res = await this.store.setItemCategories(galleryMeta, Array.from(nextIds));
            currentData = res.data;
            renderList();
            removeBtn.style.display = currentData.items[String(galleryMeta.gid)] ? '' : 'none';
          });
          row.append(cb, el('span', 'fav-pop-item-name', cat.name));
          listEl.appendChild(row);
        }
      };

      const newRow = el('form', 'fav-pop-new');
      const newInput = document.createElement('input');
      newInput.type = 'text';
      newInput.className = 'fav-input';
      newInput.placeholder = '+ 新分類名稱';
      const addBtn = el('button', 'fav-btn primary', '新增');
      addBtn.type = 'submit';
      newRow.append(newInput, addBtn);
      newRow.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = newInput.value.trim();
        if (!name) return;
        const created = await this.store.createCategory(name);
        if (created && created.category) {
          const curItem = created.data.items[String(galleryMeta.gid)];
          const nextIds = curItem ? [...curItem.categoryIds] : [];
          if (!nextIds.includes(created.category.id)) nextIds.push(created.category.id);
          const updated = await this.store.setItemCategories(galleryMeta, nextIds);
          currentData = updated.data;
          newInput.value = '';
          renderList();
          removeBtn.style.display = currentData.items[String(galleryMeta.gid)] ? '' : 'none';
        }
      });
      pop.appendChild(newRow);

      const foot = el('div', 'fav-pop-foot');
      const removeBtn = el('button', 'fav-btn danger', '移除收藏');
      removeBtn.type = 'button';
      removeBtn.style.display = currentData.items[String(galleryMeta.gid)] ? '' : 'none';
      removeBtn.addEventListener('click', async () => {
        await this.store.removeFavorite(galleryMeta.gid);
        this.closePopover();
      });
      const openLibBtn = el('button', 'fav-btn', '開啟收藏庫');
      openLibBtn.type = 'button';
      openLibBtn.addEventListener('click', () => {
        this.closePopover();
        this.openLibrary();
      });
      foot.append(removeBtn, openLibBtn);
      pop.appendChild(foot);

      renderList();
      shadow.appendChild(pop);
      document.documentElement.appendChild(host);
      this.popoverHost = host;

      const rect = anchorRect || { left: window.innerWidth / 2 - 134, bottom: 80, top: 60, right: window.innerWidth / 2 + 134 };
      const popW = 268;
      const popH = Math.min(400, pop.getBoundingClientRect().height || 260);
      let left = rect.right - popW;
      if (left < 12) left = Math.max(12, rect.left);
      if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
      let top = rect.bottom + 6;
      if (top + popH > window.innerHeight - 12) {
        top = Math.max(12, rect.top - popH - 6);
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      this.popoverKeyHandler = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closePopover();
        }
      };
      window.addEventListener('keydown', this.popoverKeyHandler, true);
    }

    closeLibrary() {
      this.backfillAbort = true;
      clearTimeout(this.hoverShowTimer);
      clearTimeout(this.hoverHideTimer);
      this.hoverShowTimer = 0;
      this.hoverHideTimer = 0;
      this.closePopover();
      if (this.libraryUnsub) {
        this.libraryUnsub();
        this.libraryUnsub = null;
      }
      if (this.historyUnsub) {
        this.historyUnsub();
        this.historyUnsub = null;
      }
      this._switchTabFn = null;
      if (this.libraryKeyHandler) {
        window.removeEventListener('keydown', this.libraryKeyHandler, true);
        this.libraryKeyHandler = null;
      }
      if (this.libraryHost && this.libraryHost.parentNode) {
        this.libraryHost.parentNode.removeChild(this.libraryHost);
      }
      this.libraryHost = null;
    }

    async openLibrary(options) {
      const opts = options || {};
      if (this.libraryHost) {
        if ((opts.tab === 'history' || opts.tab === 'favorites') && typeof this._switchTabFn === 'function') {
          this._switchTabFn(opts.tab);
        }
        return;
      }
      if (opts.tab === 'history' && this.history) {
        this.libraryState.activeTab = 'history';
      } else if (opts.tab === 'favorites' || !this.history) {
        this.libraryState.activeTab = 'favorites';
      }
      if (opts.categoryId) this.libraryState.selectedCategoryId = opts.categoryId;
      this.libraryState.selectionMode = false;
      this.selectedGids.clear();
      this.lastClickedGid = null;
      this.backfillAbort = false;

      let data = await this.store.getData();
      let historyData = this.history ? await this.history.getData() : { version: 1, items: {} };
      if (this.storage && typeof this.storage.getSettings === 'function') {
        const s = await this.storage.getSettings();
        this.libraryState.hoverTagsEnabled = s.favoritesHoverTags !== false;
        this.libraryState.fullscreen = s.favoritesFullscreen !== false;
        this.libraryState.cardSize =
          s.favoritesCardSize === 'small' || s.favoritesCardSize === 'large'
            ? s.favoritesCardSize
            : 'medium';
      }
      let visibleItems = [];
      let draggingGids = [];
      let activeHoverItem = null;
      let activeHoverCard = null;

      const host = document.createElement('div');
      host.id = LIBRARY_HOST_ID;
      const shadow = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = FAVORITES_CSS;
      shadow.appendChild(style);

      const overlay = el('div', 'fav-modal-overlay');
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.closeLibrary();
      });

      const modal = el('div', 'fav-modal');

      // Sidebar
      const sidebar = el('aside', 'fav-sidebar');
      const modeTabs = el('div', 'fav-mode-tabs');
      const btnModeFav = el('button', 'fav-mode-tab', '★ 收藏庫');
      btnModeFav.type = 'button';
      const btnModeHist = el('button', 'fav-mode-tab', '🕒 閱讀歷史');
      btnModeHist.type = 'button';
      if (!this.history) btnModeHist.style.display = 'none';
      modeTabs.append(btnModeFav, btnModeHist);
      sidebar.appendChild(modeTabs);

      const switchTab = (nextTab) => {
        const target = nextTab === 'history' && this.history ? 'history' : 'favorites';
        if (this.libraryState.activeTab === target) return;
        this.libraryState.activeTab = target;
        this.libraryState.selectionMode = false;
        this.selectedGids.clear();
        this.lastClickedGid = null;
        hideHoverPop(true);
        renderAll();
      };
      this._switchTabFn = switchTab;
      btnModeFav.addEventListener('click', () => switchTab('favorites'));
      btnModeHist.addEventListener('click', () => switchTab('history'));

      const sbHint = el('div', 'fav-sb-hint', '拖曳卡片至分類可移動（Ctrl＋拖曳為加入）');
      sidebar.appendChild(sbHint);
      const catList = el('div', 'fav-cat-list');
      sidebar.appendChild(catList);

      const addCatForm = el('form', 'fav-sb-add');
      const addCatInput = document.createElement('input');
      addCatInput.type = 'text';
      addCatInput.className = 'fav-input';
      addCatInput.placeholder = '新增分類…';
      const addCatBtn = el('button', 'fav-btn primary', '新增');
      addCatBtn.type = 'submit';
      addCatForm.append(addCatInput, addCatBtn);
      addCatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = addCatInput.value.trim();
        if (!name) return;
        const res = await this.store.createCategory(name);
        if (res.category) {
          addCatInput.value = '';
          this.libraryState.selectedCategoryId = res.category.id;
          showToast(res.existed ? `分類「${res.category.name}」已存在` : `已新增分類「${res.category.name}」`);
        }
      });
      sidebar.appendChild(addCatForm);

      const sbFoot = el('div', 'fav-sb-foot');
      const btnExport = el('button', 'fav-btn', '匯出 JSON');
      const btnImport = el('button', 'fav-btn', '匯入 JSON');
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'application/json,.json';
      fileInput.style.display = 'none';

      btnExport.addEventListener('click', async () => {
        const latest = await this.store.getData();
        const blob = new Blob([this.store.exportJson(latest)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `eh-favorites-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('已匯出收藏備份 JSON');
      });

      btnImport.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const current = await this.store.getData();
          const merged = this.store.mergeImportedJson(current, text);
          await this.store.saveData(merged.data);
          showToast(`匯入完成：新增 ${merged.addedItems} 筆、更新 ${merged.updatedItems} 筆`);
        } catch (err) {
          showToast(`匯入失敗：${(err && err.message) || '檔案無效'}`);
        } finally {
          fileInput.value = '';
        }
      });

      sbFoot.append(btnExport, btnImport, fileInput);
      sidebar.appendChild(sbFoot);

      const histFoot = el('div', 'fav-sb-foot');
      const btnClearHist = el('button', 'fav-btn danger', '🗑 清空全部歷史');
      btnClearHist.type = 'button';
      btnClearHist.addEventListener('click', async () => {
        if (!this.history) return;
        const count = Object.keys(historyData.items || {}).length;
        if (count === 0) {
          showToast('目前沒有閱讀歷史');
          return;
        }
        if (!window.confirm(`確定要清空全部 ${count} 筆閱讀歷史與對應的閱讀進度嗎？`)) return;
        await this.history.clearAll();
        showToast('已清空所有閱讀歷史與進度');
      });
      histFoot.appendChild(btnClearHist);
      sidebar.appendChild(histFoot);

      // Main Panel
      const main = el('section', 'fav-main');
      const toolbar = el('div', 'fav-toolbar');

      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'fav-input fav-search';
      searchInput.placeholder = '搜尋標題或標籤 (例：parody:one piece)…';
      searchInput.value = this.libraryState.search;
      searchInput.addEventListener('input', () => {
        this.libraryState.search = searchInput.value;
        renderAll();
      });

      const btnTagToggle = el('button', 'fav-btn', '🏷 標籤篩選');
      btnTagToggle.addEventListener('click', () => {
        this.libraryState.tagPanelOpen = !this.libraryState.tagPanelOpen;
        renderTagPanel();
      });

      const btnSelectMode = el('button', 'fav-btn', '☑ 選擇模式');
      btnSelectMode.title = '開啟後點擊卡片直接選取（不進入漫畫），方便批次篩選與拖曳移動';
      const updateSelectModeButton = () => {
        const active = Boolean(this.libraryState.selectionMode);
        btnSelectMode.classList.toggle('active', active);
        btnSelectMode.textContent = active ? '☑ 選擇模式：開' : '☑ 選擇模式';
      };
      btnSelectMode.addEventListener('click', () => {
        const next = !this.libraryState.selectionMode;
        this.libraryState.selectionMode = next;
        if (!next) {
          this.selectedGids.clear();
          this.lastClickedGid = null;
        }
        renderAll();
        showToast(next ? '已開啟選擇模式（點擊卡片直接選取）' : '已退出選擇模式');
      });

      const btnHoverTags = el('button', 'fav-btn', '👁 懸停標籤：開');
      btnHoverTags.title = '切換滑鼠懸停在收藏卡片時是否彈出全部標籤';
      const updateHoverTagsButton = () => {
        const enabled = this.libraryState.hoverTagsEnabled !== false;
        btnHoverTags.classList.toggle('active', enabled);
        btnHoverTags.textContent = enabled ? '👁 懸停標籤：開' : '👁 懸停標籤：關';
      };
      btnHoverTags.addEventListener('click', async () => {
        const next = !(this.libraryState.hoverTagsEnabled !== false);
        this.libraryState.hoverTagsEnabled = next;
        updateHoverTagsButton();
        if (!next) hideHoverPop(true);
        if (this.storage && typeof this.storage.saveSettings === 'function') {
          await this.storage.saveSettings({ favoritesHoverTags: next });
        }
        showToast(next ? '已開啟懸停顯示全部標籤' : '已關閉懸停顯示全部標籤');
      });

      const btnHelp = el('button', 'fav-btn', '❓ 操作說明');
      btnHelp.title = '展開／收合收藏庫操作方式提示';
      btnHelp.addEventListener('click', () => {
        this.libraryState.helpOpen = !this.libraryState.helpOpen;
        renderHelpPanel();
      });

      const btnBackfill = el('button', 'fav-btn warn', '🏷 補齊標籤');
      btnBackfill.style.display = 'none';
      btnBackfill.addEventListener('click', () => {
        if (this.backfillRunning) {
          this.backfillAbort = true;
          showToast('正在暫停標籤補齊…');
        } else {
          runTagBackfill();
        }
      });

      const sortSelect = document.createElement('select');
      sortSelect.className = 'fav-select';
      for (const [val, label] of [
        ['newest', '最新收藏'],
        ['oldest', '最舊收藏'],
        ['title', '標題 A-Z'],
        ['pages', '頁數最多'],
      ]) {
        const opt = el('option', '', label);
        opt.value = val;
        if (val === this.libraryState.sort) opt.selected = true;
        sortSelect.appendChild(opt);
      }
      sortSelect.addEventListener('change', () => {
        this.libraryState.sort = sortSelect.value;
        renderGrid();
      });

      const histSortSelect = document.createElement('select');
      histSortSelect.className = 'fav-select';
      for (const [val, label] of [
        ['recent', '最近閱讀'],
        ['oldest', '最早閱讀'],
        ['title', '標題 A-Z'],
        ['pages', '頁數最多'],
      ]) {
        const opt = el('option', '', label);
        opt.value = val;
        if (val === this.libraryState.historySort) opt.selected = true;
        histSortSelect.appendChild(opt);
      }
      histSortSelect.addEventListener('change', () => {
        this.libraryState.historySort = histSortSelect.value;
        renderHistoryGrid();
      });

      const countLabel = el('span', '', '');
      countLabel.style.fontSize = '12px';
      countLabel.style.color = '#9aa2b4';

      const sizeGroup = el('div', 'fav-size-group');
      const sizeBtns = new Map();
      const setCardSize = async (size) => {
        const next = size === 'small' || size === 'large' ? size : 'medium';
        this.libraryState.cardSize = next;
        updateLayoutControls();
        if (this.storage && typeof this.storage.saveSettings === 'function') {
          await this.storage.saveSettings({ favoritesCardSize: next });
        }
      };
      for (const [val, label, title] of [
        ['small', '小', '緊湊封面尺寸 (約 140px)'],
        ['medium', '中', '標準封面尺寸 (約 195px)'],
        ['large', '大', '大型封面尺寸 (約 275px)'],
      ]) {
        const b = el('button', 'fav-btn', label);
        b.type = 'button';
        b.title = title;
        b.addEventListener('click', () => setCardSize(val));
        sizeBtns.set(val, b);
        sizeGroup.appendChild(b);
      }

      const btnFullscreen = el('button', 'fav-btn', '⛶ 滿版');
      btnFullscreen.title = '切換滿版／視窗模式';
      btnFullscreen.addEventListener('click', async () => {
        const next = !this.libraryState.fullscreen;
        this.libraryState.fullscreen = next;
        updateLayoutControls();
        if (this.storage && typeof this.storage.saveSettings === 'function') {
          await this.storage.saveSettings({ favoritesFullscreen: next });
        }
        showToast(next ? '已切換為滿版面' : '已切換為視窗模式');
      });

      const updateLayoutControls = () => {
        const fs = this.libraryState.fullscreen !== false;
        overlay.classList.toggle('fullscreen', fs);
        btnFullscreen.classList.toggle('active', fs);
        btnFullscreen.textContent = fs ? '⛶ 滿版' : '🗗 視窗';

        const curSize =
          this.libraryState.cardSize === 'small' || this.libraryState.cardSize === 'large'
            ? this.libraryState.cardSize
            : 'medium';
        grid.classList.remove('size-small', 'size-medium', 'size-large');
        grid.classList.add(`size-${curSize}`);
        for (const [val, btn] of sizeBtns.entries()) {
          btn.classList.toggle('active', val === curSize);
        }
      };

      const closeBtn = el('button', 'fav-btn danger', '✕ 關閉');
      closeBtn.addEventListener('click', () => this.closeLibrary());

      toolbar.append(
        searchInput,
        btnSelectMode,
        btnTagToggle,
        btnHoverTags,
        sizeGroup,
        btnFullscreen,
        btnHelp,
        btnBackfill,
        sortSelect,
        histSortSelect,
        countLabel,
        closeBtn
      );
      main.appendChild(toolbar);

      // Collapsible Help / Tips Panel
      const helpPanel = el('div', 'fav-help-panel');
      helpPanel.style.display = 'none';
      const helpHead = el('div', 'fav-help-head');
      helpHead.appendChild(el('span', 'fav-help-title', '💡 收藏庫操作提示'));
      const btnCloseHelp = el('button', 'fav-btn', '收合說明');
      btnCloseHelp.style.height = '22px';
      btnCloseHelp.style.fontSize = '11px';
      btnCloseHelp.addEventListener('click', () => {
        this.libraryState.helpOpen = false;
        renderHelpPanel();
      });
      helpHead.appendChild(btnCloseHelp);

      const helpGrid = el('div', 'fav-help-grid');
      const tipDefs = [
        {
          title: '多選與選擇模式',
          parts: [
            '開啟 ',
            { kbd: '☑ 選擇模式' },
            ' 後，點擊卡片封面或標題即直接選取（不會跳轉），卡片下方會出現 ',
            { kbd: '↗' },
            ' 小按鈕可開新分頁瀏覽。一般模式下仍可懸停左上角勾選框或使用 ',
            { kbd: 'Ctrl/Cmd+點擊' },
            '、',
            { kbd: 'Shift+連選' },
            '。按 ',
            { kbd: 'Esc' },
            ' 依序清空已選 → 退出選擇模式 → 關閉。',
          ],
        },
        {
          title: '拖曳至左側收藏夾',
          parts: [
            '拖曳單張或多選卡片放開至左側分類＝',
            '移動',
            '（全部收藏檢視中為歸類）；按住 ',
            { kbd: 'Ctrl' },
            ' 拖曳＝',
            '額外加入',
            '（保留原分類）。',
          ],
        },
        {
          title: '命名空間標籤篩選',
          parts: [
            '點「標籤篩選」可依 parody、character、other 等分類篩選。',
            { kbd: '左鍵' },
            ' 包含、',
            { kbd: '右鍵 / Alt+左鍵' },
            ' 排除，並支援 AND / OR 切換與搜尋框輸入 ',
            { kbd: 'parody:one piece' },
            '。',
          ],
        },
        {
          title: '補齊標籤與備份',
          parts: [
            '開啟已收藏的相簿頁 (/g/) 會自動補齊標籤，也可點「補齊缺少標籤」以 1.2 秒間隔低速抓取（可隨時暫停）。左下角支援 JSON 匯出／匯入備份。',
          ],
        },
      ];
      for (const tip of tipDefs) {
        const itemEl = el('div', 'fav-help-item');
        itemEl.appendChild(el('strong', '', tip.title));
        const desc = el('div', '');
        for (const p of tip.parts) {
          if (typeof p === 'string') {
            desc.appendChild(document.createTextNode(p));
          } else if (p.kbd) {
            desc.appendChild(el('span', 'fav-help-kbd', p.kbd));
          }
        }
        itemEl.appendChild(desc);
        helpGrid.appendChild(itemEl);
      }
      helpPanel.append(helpHead, helpGrid);
      main.appendChild(helpPanel);

      const renderHelpPanel = () => {
        const open = Boolean(this.libraryState.helpOpen);
        btnHelp.classList.toggle('active', open);
        helpPanel.style.display = open ? 'flex' : 'none';
      };

      // Bulk Action Bar (shown when >= 1 selected)
      const bulkBar = el('div', 'fav-bulk-bar');
      bulkBar.style.display = 'none';
      main.appendChild(bulkBar);

      // Active Tag Filter Chips Bar
      const activeTagsBar = el('div', 'fav-active-tags');
      activeTagsBar.style.display = 'none';
      main.appendChild(activeTagsBar);

      // Collapsible Tag Panel
      const tagPanel = el('div', 'fav-tag-panel');
      tagPanel.style.display = 'none';
      main.appendChild(tagPanel);

      const gridScroll = el('div', 'fav-grid-scroll');
      const grid = el('div', 'fav-grid');
      gridScroll.appendChild(grid);
      main.appendChild(gridScroll);

      modal.append(sidebar, main);
      overlay.appendChild(modal);
      shadow.appendChild(overlay);

      // Reusable interactive hover tag popup
      const hoverPop = el('div', 'fav-hover-pop');
      hoverPop.style.display = 'none';
      shadow.appendChild(hoverPop);

      const HOVER_SHOW_DELAY_MS = 250;
      const HOVER_HIDE_DELAY_MS = 140;

      const hideHoverPop = (immediate) => {
        clearTimeout(this.hoverShowTimer);
        this.hoverShowTimer = 0;
        const doHide = () => {
          hoverPop.style.display = 'none';
          activeHoverItem = null;
          activeHoverCard = null;
        };
        if (immediate) {
          clearTimeout(this.hoverHideTimer);
          this.hoverHideTimer = 0;
          doHide();
        } else {
          clearTimeout(this.hoverHideTimer);
          this.hoverHideTimer = setTimeout(doHide, HOVER_HIDE_DELAY_MS);
        }
      };

      const renderHoverPopContent = (item) => {
        hoverPop.textContent = '';
        const head = el('div', 'fav-hp-head');
        head.appendChild(el('div', 'fav-hp-title', item.title || `Gallery ${item.gid}`));
        const tagCount = Array.isArray(item.tags) ? item.tags.length : 0;
        head.appendChild(
          el('div', 'fav-hp-sub', tagCount > 0 ? `共 ${tagCount} 個標籤（左鍵包含／右鍵或 Alt+左鍵排除）` : '尚未儲存標籤')
        );

        const body = el('div', 'fav-hp-body');
        if (tagCount === 0) {
          body.appendChild(el('div', 'fav-tag-hint', '尚未有標籤，可點進相簿頁自動補齊或點「補齊缺少標籤」。'));
        } else {
          const facets = this.store.collectTagFacets([item]);
          for (const bucket of facets.namespaces) {
            const row = el('div', 'fav-hp-row');
            row.appendChild(el('div', 'fav-hp-ns', `${bucket.name}:`));
            const tagWrap = el('div', 'fav-hp-tags');
            for (const entry of bucket.tags) {
              const chip = el('button', 'fav-tag-chip');
              chip.type = 'button';
              if (this.libraryState.includeTags.includes(entry.tag)) chip.classList.add('include');
              if (this.libraryState.excludeTags.includes(entry.tag)) chip.classList.add('exclude');
              chip.textContent = entry.label;
              chip.title = entry.tag;
              chip.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.altKey) toggleExcludeTag(entry.tag);
                else toggleIncludeTag(entry.tag);
                renderHoverPopContent(item);
              });
              chip.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleExcludeTag(entry.tag);
                renderHoverPopContent(item);
              });
              tagWrap.appendChild(chip);
            }
            row.appendChild(tagWrap);
            body.appendChild(row);
          }
        }
        hoverPop.append(head, body);
      };

      const showHoverPop = (card, item) => {
        if (!this.libraryHost || !this.libraryState.hoverTagsEnabled || draggingGids.length > 0) return;
        activeHoverItem = item;
        activeHoverCard = card;
        renderHoverPopContent(item);
        hoverPop.style.display = 'flex';

        const rect = card.getBoundingClientRect();
        const popW = 310;
        const measuredH = Math.min(340, hoverPop.getBoundingClientRect().height || 220);
        let left = rect.right + 8;
        if (left + popW > window.innerWidth - 12) {
          left = rect.left - popW - 8;
        }
        if (left < 12) {
          left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
        }
        const top = Math.max(12, Math.min(window.innerHeight - measuredH - 12, rect.top));
        hoverPop.style.left = `${Math.round(left)}px`;
        hoverPop.style.top = `${Math.round(top)}px`;
      };

      hoverPop.addEventListener('mouseenter', () => {
        clearTimeout(this.hoverHideTimer);
        this.hoverHideTimer = 0;
      });
      hoverPop.addEventListener('mouseleave', () => {
        hideHoverPop(false);
      });
      gridScroll.addEventListener('scroll', () => {
        hideHoverPop(true);
      }, { passive: true });

      let toastEl = null;
      let toastTimer = 0;
      const showToast = (msg) => {
        if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
        toastEl = el('div', 'fav-toast', msg);
        shadow.appendChild(toastEl);
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
          toastEl = null;
        }, 2200);
      };

      const toggleIncludeTag = (tag) => {
        const clean = String(tag || '').trim().toLowerCase();
        if (!clean) return;
        this.libraryState.excludeTags = this.libraryState.excludeTags.filter((t) => t !== clean);
        if (this.libraryState.includeTags.includes(clean)) {
          this.libraryState.includeTags = this.libraryState.includeTags.filter((t) => t !== clean);
        } else {
          this.libraryState.includeTags = [...this.libraryState.includeTags, clean];
        }
        renderAll();
      };

      const toggleExcludeTag = (tag) => {
        const clean = String(tag || '').trim().toLowerCase();
        if (!clean) return;
        this.libraryState.includeTags = this.libraryState.includeTags.filter((t) => t !== clean);
        if (this.libraryState.excludeTags.includes(clean)) {
          this.libraryState.excludeTags = this.libraryState.excludeTags.filter((t) => t !== clean);
        } else {
          this.libraryState.excludeTags = [...this.libraryState.excludeTags, clean];
        }
        renderAll();
      };

      const clearTagFilters = () => {
        this.libraryState.includeTags = [];
        this.libraryState.excludeTags = [];
        renderAll();
      };

      const updateBackfillButton = () => {
        if (this.backfillRunning) {
          btnBackfill.style.display = '';
          btnBackfill.textContent = `⏸ 補齊中 (${this.backfillProgress.done}/${this.backfillProgress.total})`;
          return;
        }
        const missing = Object.values(data.items).filter(
          (it) => (!Array.isArray(it.tags) || it.tags.length === 0) && it.url
        );
        if (missing.length > 0) {
          btnBackfill.style.display = '';
          btnBackfill.textContent = `🏷 補齊缺少標籤 (${missing.length})`;
          btnBackfill.title = '低速單連線補齊缺少標籤的相簿（每次間隔 1.2 秒，可隨時暫停）';
        } else {
          btnBackfill.style.display = 'none';
        }
      };

      const runTagBackfill = async () => {
        const Parser = ns.Parser;
        if (!Parser || this.backfillRunning) return;
        const missing = Object.values(data.items).filter(
          (it) => (!Array.isArray(it.tags) || it.tags.length === 0) && it.url
        );
        if (missing.length === 0) {
          showToast('所有收藏皆已有標籤');
          return;
        }

        this.backfillRunning = true;
        this.backfillAbort = false;
        this.backfillProgress = { done: 0, total: missing.length };
        updateBackfillButton();

        let updatedTotal = 0;
        for (let i = 0; i < missing.length; i++) {
          if (this.backfillAbort || !this.libraryHost) break;
          const target = missing[i];
          try {
            const res = await fetch(target.url, { credentials: 'include' });
            if (res.ok) {
              const html = await res.text();
              const doc = Parser.parseHtmlString(html);
              const parsed = Parser.parseGalleryDocument(doc, target.url);
              if (parsed.tags && parsed.tags.length > 0) {
                await this.store.updateItemTags(target.gid, parsed.tags);
                updatedTotal++;
              }
            }
          } catch {
            // Continue safely to next item
          }
          this.backfillProgress.done = i + 1;
          updateBackfillButton();
          if (i < missing.length - 1 && !this.backfillAbort && this.libraryHost) {
            await sleep(BACKFILL_COOLDOWN_MS);
          }
        }

        const wasAborted = this.backfillAbort;
        this.backfillRunning = false;
        this.backfillAbort = false;
        updateBackfillButton();
        if (this.libraryHost) {
          showToast(
            wasAborted
              ? `已暫停補齊（已更新 ${updatedTotal} 本）`
              : `標籤補齊完成（共更新 ${updatedTotal} 本）`
          );
        }
      };

      const toggleSelectGid = (gid, shiftKey) => {
        if (shiftKey && this.lastClickedGid && this.lastClickedGid !== gid) {
          const ids = visibleItems.map((it) => it.gid);
          const idxA = ids.indexOf(this.lastClickedGid);
          const idxB = ids.indexOf(gid);
          if (idxA !== -1 && idxB !== -1) {
            const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
            for (let i = lo; i <= hi; i++) this.selectedGids.add(ids[i]);
            this.lastClickedGid = gid;
            renderBulkBar();
            renderGrid();
            return;
          }
        }
        if (this.selectedGids.has(gid)) this.selectedGids.delete(gid);
        else this.selectedGids.add(gid);
        this.lastClickedGid = gid;
        renderBulkBar();
        renderGrid();
      };

      const clearSelection = () => {
        this.selectedGids.clear();
        this.lastClickedGid = null;
        renderBulkBar();
        renderGrid();
      };

      const performDrop = async (targetCatId, gids, isCopy) => {
        const list = Array.from(new Set(gids.filter((g) => data.items[g])));
        if (list.length === 0) return;
        const cat = data.categories.find((c) => c.id === targetCatId);
        const catName = cat ? cat.name : targetCatId;

        if (isCopy) {
          await this.store.bulkAddItemsToCategory(list, targetCatId);
          showToast(`已將 ${list.length} 本加入「${catName}」`);
        } else {
          await this.store.bulkMoveItems(list, targetCatId, this.libraryState.selectedCategoryId);
          showToast(`已將 ${list.length} 本移動至「${catName}」`);
        }
        this.selectedGids.clear();
        this.lastClickedGid = null;
      };

      const renderCategories = () => {
        catList.textContent = '';
        const allItems = Object.values(data.items);

        if (
          this.libraryState.selectedCategoryId !== 'all' &&
          !data.categories.some((c) => c.id === this.libraryState.selectedCategoryId)
        ) {
          this.libraryState.selectedCategoryId = 'all';
        }

        const makeRow = (id, name, count, isCustom) => {
          const row = el('div', 'fav-cat-row');
          row.dataset.catId = id;
          if (this.libraryState.selectedCategoryId === id) row.classList.add('active');
          const nameSpan = el('span', 'fav-cat-name', name);
          const countSpan = el('span', 'fav-cat-count', String(count));
          const dropBadge = el('span', 'fav-drop-badge', '');
          dropBadge.style.display = 'none';
          row.append(nameSpan, dropBadge, countSpan);

          if (isCustom) {
            const actions = el('div', 'fav-cat-actions');
            const renameBtn = el('button', 'fav-mini-btn', '✎');
            renameBtn.title = '重新命名';
            renameBtn.addEventListener('click', async (e) => {
              e.stopPropagation();
              const nextName = window.prompt('輸入新的分類名稱：', name);
              if (nextName === null) return;
              const res = await this.store.renameCategory(id, nextName);
              if (res.error) showToast(res.error);
              else showToast(`已重新命名為「${res.category.name}」`);
            });
            const delBtn = el('button', 'fav-mini-btn del', '✕');
            delBtn.title = '刪除分類（作品將保留於預設收藏）';
            delBtn.addEventListener('click', async (e) => {
              e.stopPropagation();
              if (!window.confirm(`確定要刪除分類「${name}」嗎？\n僅屬於此分類的漫畫將移至「預設收藏」。`)) return;
              await this.store.deleteCategory(id);
              showToast(`已刪除分類「${name}」`);
            });
            actions.append(renameBtn, delBtn);
            row.appendChild(actions);
          }

          row.addEventListener('click', () => {
            this.libraryState.selectedCategoryId = id;
            this.selectedGids.clear();
            this.lastClickedGid = null;
            renderAll();
          });

          // Drop target for dragging cards onto real categories
          if (id !== 'all') {
            row.addEventListener('dragover', (e) => {
              if (draggingGids.length === 0) return;
              e.preventDefault();
              const isCopy = Boolean(e.ctrlKey || e.metaKey);
              e.dataTransfer.dropEffect = isCopy ? 'copy' : 'move';
              row.classList.toggle('drag-over', !isCopy);
              row.classList.toggle('drag-copy', isCopy);
              dropBadge.style.display = '';
              dropBadge.textContent = isCopy ? `+加入 ${draggingGids.length}` : `移動 ${draggingGids.length}`;
            });
            row.addEventListener('dragleave', (e) => {
              if (row.contains(e.relatedTarget)) return;
              row.classList.remove('drag-over', 'drag-copy');
              dropBadge.style.display = 'none';
            });
            row.addEventListener('drop', async (e) => {
              e.preventDefault();
              row.classList.remove('drag-over', 'drag-copy');
              dropBadge.style.display = 'none';
              let gids = draggingGids;
              if (gids.length === 0) {
                try {
                  const raw = e.dataTransfer.getData('application/x-eh-gids');
                  if (raw) gids = JSON.parse(raw);
                } catch {
                  // ignore
                }
              }
              const isCopy = Boolean(e.ctrlKey || e.metaKey);
              draggingGids = [];
              await performDrop(id, gids, isCopy);
            });
          }

          return row;
        };

        catList.appendChild(makeRow('all', '全部收藏', allItems.length, false));
        for (const cat of data.categories) {
          const count = allItems.filter((item) => item.categoryIds.includes(cat.id)).length;
          catList.appendChild(makeRow(cat.id, cat.name, count, cat.id !== this.store.DEFAULT_CATEGORY_ID));
        }
      };

      const renderBulkBar = () => {
        // Prune selected gids that no longer exist
        for (const gid of Array.from(this.selectedGids)) {
          if (!data.items[gid]) this.selectedGids.delete(gid);
        }
        const count = this.selectedGids.size;
        const inSelMode = Boolean(this.libraryState.selectionMode);
        if (!inSelMode && count === 0) {
          bulkBar.style.display = 'none';
          return;
        }
        bulkBar.style.display = 'flex';
        bulkBar.textContent = '';

        bulkBar.appendChild(
          el('span', 'fav-bulk-count', inSelMode ? `選擇模式：已選 ${count} 本` : `已選 ${count} 本`)
        );

        const btnSelectAll = el('button', 'fav-btn', '全選目前列表');
        btnSelectAll.addEventListener('click', () => {
          for (const it of visibleItems) this.selectedGids.add(it.gid);
          renderBulkBar();
          renderGrid();
        });

        const btnInvert = el('button', 'fav-btn', '反選');
        btnInvert.addEventListener('click', () => {
          for (const it of visibleItems) {
            if (this.selectedGids.has(it.gid)) this.selectedGids.delete(it.gid);
            else this.selectedGids.add(it.gid);
          }
          renderBulkBar();
          renderGrid();
        });

        const targetSelect = document.createElement('select');
        targetSelect.className = 'fav-select';
        for (const cat of data.categories) {
          const opt = el('option', '', cat.name);
          opt.value = cat.id;
          targetSelect.appendChild(opt);
        }
        if (data.categories.some((c) => c.id === data.lastCategoryId)) {
          targetSelect.value = data.lastCategoryId;
        }

        const btnMove = el('button', 'fav-btn primary', '移動至');
        btnMove.disabled = count === 0;
        btnMove.addEventListener('click', async () => {
          const gids = Array.from(this.selectedGids);
          await performDrop(targetSelect.value, gids, false);
        });

        const btnAdd = el('button', 'fav-btn', '加入至');
        btnAdd.disabled = count === 0;
        btnAdd.addEventListener('click', async () => {
          const gids = Array.from(this.selectedGids);
          await performDrop(targetSelect.value, gids, true);
        });

        const btnDel = el('button', 'fav-btn danger', '批次移除');
        btnDel.disabled = count === 0;
        btnDel.addEventListener('click', async () => {
          const gids = Array.from(this.selectedGids);
          if (!window.confirm(`確定要從收藏庫移除這 ${gids.length} 本漫畫嗎？`)) return;
          await this.store.bulkRemoveFavorites(gids);
          this.selectedGids.clear();
          showToast(`已移除 ${gids.length} 本收藏`);
        });

        const btnCancel = el('button', 'fav-btn', inSelMode ? '清空已選' : '取消選取');
        btnCancel.disabled = count === 0;
        btnCancel.addEventListener('click', clearSelection);

        bulkBar.append(
          btnSelectAll,
          btnInvert,
          el('span', 'fav-bulk-sep'),
          targetSelect,
          btnMove,
          btnAdd,
          el('span', 'fav-bulk-sep'),
          btnDel,
          btnCancel
        );

        if (inSelMode) {
          const btnExitSel = el('button', 'fav-btn', '退出選擇模式');
          btnExitSel.addEventListener('click', () => {
            this.libraryState.selectionMode = false;
            this.selectedGids.clear();
            this.lastClickedGid = null;
            renderAll();
            showToast('已退出選擇模式');
          });
          bulkBar.appendChild(btnExitSel);
        }
      };

      const renderActiveTagsBar = () => {
        const inc = this.libraryState.includeTags;
        const exc = this.libraryState.excludeTags;
        if (inc.length === 0 && exc.length === 0) {
          activeTagsBar.style.display = 'none';
          return;
        }
        activeTagsBar.style.display = 'flex';
        activeTagsBar.textContent = '';

        for (const t of inc) {
          const chip = el('button', 'fav-active-chip', `✓ ${t} ×`);
          chip.type = 'button';
          chip.addEventListener('click', () => toggleIncludeTag(t));
          activeTagsBar.appendChild(chip);
        }
        for (const t of exc) {
          const chip = el('button', 'fav-active-chip exclude', `− ${t} ×`);
          chip.type = 'button';
          chip.addEventListener('click', () => toggleExcludeTag(t));
          activeTagsBar.appendChild(chip);
        }
        const btnClear = el('button', 'fav-btn', '清除標籤篩選');
        btnClear.style.height = '22px';
        btnClear.style.fontSize = '11px';
        btnClear.addEventListener('click', clearTagFilters);
        activeTagsBar.appendChild(btnClear);
      };

      const renderTagPanel = () => {
        const totalActive = this.libraryState.includeTags.length + this.libraryState.excludeTags.length;
        btnTagToggle.classList.toggle('active', this.libraryState.tagPanelOpen || totalActive > 0);
        btnTagToggle.textContent = totalActive > 0 ? `🏷 標籤篩選 (${totalActive})` : '🏷 標籤篩選';

        if (!this.libraryState.tagPanelOpen) {
          tagPanel.style.display = 'none';
          return;
        }

        const categoryItems = Object.values(data.items).filter(
          (it) =>
            this.libraryState.selectedCategoryId === 'all' ||
            it.categoryIds.includes(this.libraryState.selectedCategoryId)
        );
        const facets = this.store.collectTagFacets(categoryItems);

        tagPanel.style.display = 'flex';
        tagPanel.textContent = '';

        const head = el('div', 'fav-tag-panel-head');
        const tabs = el('div', 'fav-ns-tabs');

        const makeTab = (nsName, label) => {
          const t = el('button', 'fav-ns-tab', label);
          t.type = 'button';
          if (this.libraryState.selectedNamespace === nsName) t.classList.add('active');
          t.addEventListener('click', () => {
            this.libraryState.selectedNamespace = nsName;
            renderTagPanel();
          });
          return t;
        };

        tabs.appendChild(makeTab('all', `全部 (${facets.allTags.length})`));
        for (const nsBucket of facets.namespaces) {
          tabs.appendChild(makeTab(nsBucket.name, `${nsBucket.name} (${nsBucket.tags.length})`));
        }

        const rightControls = el('div', 'fav-ns-tabs');
        const btnAnd = el('button', 'fav-ns-tab', 'AND 交集');
        btnAnd.classList.toggle('active', this.libraryState.tagMatchMode === 'and');
        btnAnd.addEventListener('click', () => {
          this.libraryState.tagMatchMode = 'and';
          renderAll();
        });
        const btnOr = el('button', 'fav-ns-tab', 'OR 聯集');
        btnOr.classList.toggle('active', this.libraryState.tagMatchMode === 'or');
        btnOr.addEventListener('click', () => {
          this.libraryState.tagMatchMode = 'or';
          renderAll();
        });
        rightControls.append(btnAnd, btnOr);
        head.append(tabs, rightControls);

        const hint = el('div', 'fav-tag-hint', '左鍵：包含標籤　｜　右鍵或 Alt＋左鍵：排除標籤');
        const cloud = el('div', 'fav-tag-cloud');

        const sourceTags =
          this.libraryState.selectedNamespace === 'all'
            ? facets.allTags
            : (facets.namespaces.find((b) => b.name === this.libraryState.selectedNamespace) || { tags: [] }).tags;

        if (sourceTags.length === 0) {
          cloud.appendChild(el('span', 'fav-tag-hint', '目前分類尚無已儲存的標籤。可開啟相簿頁自動補齊，或點擊上方「補齊缺少標籤」。'));
        } else {
          for (const entry of sourceTags.slice(0, 120)) {
            const label = this.libraryState.selectedNamespace === 'all' ? entry.tag : entry.label;
            const chip = el('button', 'fav-tag-chip');
            chip.type = 'button';
            if (this.libraryState.includeTags.includes(entry.tag)) chip.classList.add('include');
            if (this.libraryState.excludeTags.includes(entry.tag)) chip.classList.add('exclude');
            chip.append(el('span', '', label), el('span', 'fav-tag-chip-cnt', String(entry.count)));
            chip.title = entry.tag;
            chip.addEventListener('click', (e) => {
              if (e.altKey) toggleExcludeTag(entry.tag);
              else toggleIncludeTag(entry.tag);
            });
            chip.addEventListener('contextmenu', (e) => {
              e.preventDefault();
              toggleExcludeTag(entry.tag);
            });
            cloud.appendChild(chip);
          }
        }

        tagPanel.append(head, hint, cloud);
      };

      const renderGrid = () => {
        grid.textContent = '';
        grid.classList.toggle('has-selection', this.selectedGids.size > 0);
        grid.classList.toggle('selection-mode', Boolean(this.libraryState.selectionMode));
        const catMap = new Map(data.categories.map((c) => [c.id, c.name]));

        const items = this.store.filterFavorites(data.items, {
          categoryId: this.libraryState.selectedCategoryId,
          search: this.libraryState.search,
          includeTags: this.libraryState.includeTags,
          excludeTags: this.libraryState.excludeTags,
          tagMatchMode: this.libraryState.tagMatchMode,
        });

        if (this.libraryState.sort === 'oldest') {
          items.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        } else if (this.libraryState.sort === 'title') {
          items.sort((a, b) => a.title.localeCompare(b.title));
        } else if (this.libraryState.sort === 'pages') {
          items.sort((a, b) => (b.pages || 0) - (a.pages || 0));
        } else {
          items.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        }

        visibleItems = items;
        countLabel.textContent = `共 ${items.length} 本`;

        if (items.length === 0) {
          gridScroll.querySelector('.fav-empty')?.remove();
          const hasFilter =
            this.libraryState.search.trim() ||
            this.libraryState.includeTags.length > 0 ||
            this.libraryState.excludeTags.length > 0;
          const empty = el('div', 'fav-empty', hasFilter ? '找不到符合篩選條件的收藏。' : '這個分類目前還沒有收藏任何漫畫。');
          gridScroll.appendChild(empty);
          return;
        }
        gridScroll.querySelector('.fav-empty')?.remove();

        for (const item of items) {
          const card = el('div', 'fav-card');
          card.dataset.gid = item.gid;
          card.draggable = true;
          if (this.selectedGids.has(item.gid)) card.classList.add('selected');

          card.addEventListener('mouseenter', () => {
            if (!this.libraryState.hoverTagsEnabled || draggingGids.length > 0) return;
            clearTimeout(this.hoverHideTimer);
            this.hoverHideTimer = 0;
            clearTimeout(this.hoverShowTimer);
            this.hoverShowTimer = setTimeout(() => {
              showHoverPop(card, item);
            }, HOVER_SHOW_DELAY_MS);
          });
          card.addEventListener('mouseleave', () => {
            hideHoverPop(false);
          });

          card.addEventListener('dragstart', (e) => {
            hideHoverPop(true);
            if (this.selectedGids.has(item.gid)) {
              draggingGids = Array.from(this.selectedGids);
            } else {
              draggingGids = [item.gid];
            }
            card.classList.add('dragging');
            try {
              e.dataTransfer.setData('application/x-eh-gids', JSON.stringify(draggingGids));
              e.dataTransfer.effectAllowed = 'copyMove';
            } catch {
              // ignore
            }
          });
          card.addEventListener('dragend', () => {
            card.classList.remove('dragging');
            draggingGids = [];
            const allRows = catList.querySelectorAll('.fav-cat-row');
            for (let i = 0; i < allRows.length; i++) {
              allRows[i].classList.remove('drag-over', 'drag-copy');
              const b = allRows[i].querySelector('.fav-drop-badge');
              if (b) b.style.display = 'none';
            }
          });

          // In selection mode, clicking anywhere on the card (except action buttons / new-tab link) selects it
          card.addEventListener('click', (e) => {
            if (this.libraryState.selectionMode) {
              const interactive = e.target && e.target.closest ? e.target.closest('button, a.open-tab, a.fav-resume-btn') : null;
              if (interactive) return;
              e.preventDefault();
              e.stopPropagation();
              toggleSelectGid(item.gid, e.shiftKey);
              return;
            }
            if (e.ctrlKey || e.metaKey || e.shiftKey) {
              e.preventDefault();
              e.stopPropagation();
              toggleSelectGid(item.gid, e.shiftKey);
            }
          });

          const coverLink = el('a', 'fav-cover-wrap');
          coverLink.href = item.url || '#';
          coverLink.title = item.title;
          coverLink.draggable = false;

          const selectBox = el('button', 'fav-select-box', '✓');
          selectBox.type = 'button';
          selectBox.title = '勾選多選（Shift 可連選）';
          selectBox.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSelectGid(item.gid, e.shiftKey);
          });
          coverLink.appendChild(selectBox);

          if (item.coverUrl) {
            const img = el('img', 'fav-cover-img');
            img.src = item.coverUrl;
            img.alt = item.title;
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => {
              img.replaceWith(el('div', 'fav-cover-fallback', '封面暫時無法載入'));
            });
            coverLink.appendChild(img);
          } else {
            coverLink.appendChild(el('div', 'fav-cover-fallback', '無封面預覽'));
          }

          if (item.siteCategory) {
            const badge = el('span', 'fav-site-badge', item.siteCategory);
            badge.style.background = getCategoryColor(item.siteCategory);
            coverLink.appendChild(badge);
          }
          const histItem = historyData && historyData.items ? historyData.items[item.gid] : null;
          let resumeBtnEl = null;
          if (histItem) {
            const completed =
              this.history && typeof this.history.isCompleted === 'function'
                ? this.history.isCompleted(histItem)
                : Boolean(histItem.pages > 0 && histItem.lastPage >= histItem.pages);
            const targetPage = completed ? 1 : histItem.lastPage;
            const baseUrl = item.url || histItem.url || '';
            const resumeUrl = buildResumeUrl(baseUrl, targetPage);
            const badgeText = completed
              ? '✓ 已讀完 · 重讀'
              : histItem.pages > 0
                ? `▶ 續讀 ${histItem.lastPage}/${histItem.pages}`
                : `▶ 續讀第 ${histItem.lastPage} 頁`;
            const progressBadge = el('button', `fav-progress-badge${completed ? ' completed' : ''}`, badgeText);
            progressBadge.type = 'button';
            progressBadge.title = completed
              ? '從第 1 頁重新開啟閱讀器'
              : `從第 ${histItem.lastPage} 頁繼續閱讀`;
            progressBadge.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              navigateToResume(baseUrl, targetPage, e);
            });
            coverLink.appendChild(progressBadge);

            resumeBtnEl = el(
              'a',
              'fav-btn primary fav-resume-btn',
              completed ? '↻ 重讀' : `▶ P.${histItem.lastPage}`
            );
            resumeBtnEl.href = resumeUrl;
            resumeBtnEl.draggable = false;
            resumeBtnEl.title = completed
              ? '從第 1 頁重新開啟閱讀器'
              : `從第 ${histItem.lastPage} 頁繼續閱讀`;
            resumeBtnEl.addEventListener('click', (e) => {
              e.stopPropagation();
            });
          }

          if (item.pages > 0) {
            coverLink.appendChild(el('span', 'fav-pages-badge', `${item.pages}P`));
          }

          const body = el('div', 'fav-card-body');
          const titleLink = el('a', 'fav-card-title', item.title);
          titleLink.href = item.url || '#';
          titleLink.title = item.title;
          titleLink.draggable = false;

          const pills = el('div', 'fav-pills');
          for (const cid of item.categoryIds) {
            const cname = catMap.get(cid);
            if (cname) pills.appendChild(el('span', 'fav-pill', cname));
          }

          body.append(titleLink, pills);

          if (Array.isArray(item.tags) && item.tags.length > 0) {
            const tagRow = el('div', 'fav-pills');
            for (const tag of item.tags.slice(0, 3)) {
              const tBtn = el('button', 'fav-card-tag', tag);
              tBtn.type = 'button';
              tBtn.title = `篩選標籤：${tag}`;
              tBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.libraryState.tagPanelOpen = true;
                toggleIncludeTag(tag);
              });
              tagRow.appendChild(tBtn);
            }
            if (item.tags.length > 3) {
              tagRow.appendChild(el('span', 'fav-tag-hint', `+${item.tags.length - 3}`));
            }
            body.appendChild(tagRow);
          }

          const actions = el('div', 'fav-card-actions');
          const btnCat = el('button', 'fav-btn', '分類');
          btnCat.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openCategoryPopover(btnCat.getBoundingClientRect(), item);
          });
          const btnDel = el('button', 'fav-btn danger', '移除');
          btnDel.addEventListener('click', async (e) => {
            e.stopPropagation();
            await this.store.removeFavorite(item.gid);
            this.selectedGids.delete(item.gid);
            showToast('已從收藏移除');
          });
          if (resumeBtnEl) {
            actions.append(resumeBtnEl, btnCat, btnDel);
          } else {
            actions.append(btnCat, btnDel);
          }
          if (this.libraryState.selectionMode) {
            const openTabLink = el('a', 'fav-btn open-tab', '↗');
            openTabLink.href = item.url || '#';
            openTabLink.target = '_blank';
            openTabLink.rel = 'noopener noreferrer';
            openTabLink.title = '開新分頁開啟此漫畫';
            openTabLink.draggable = false;
            openTabLink.addEventListener('click', (e) => {
              e.stopPropagation();
            });
            actions.appendChild(openTabLink);
          }

          body.appendChild(actions);
          card.append(coverLink, body);
          grid.appendChild(card);
        }
      };

      const renderHistorySidebar = () => {
        catList.textContent = '';
        const counts = this.history
          ? this.history.getFilterCounts(Object.values(historyData.items || {}))
          : { all: 0, today: 0, week: 0, month: 0, reading: 0, completed: 0 };

        const filterDefs = [
          ['all', '全部歷史', counts.all],
          ['today', '今天', counts.today],
          ['week', '最近 7 天', counts.week],
          ['month', '最近 30 天', counts.month],
          ['reading', '未讀完', counts.reading],
          ['completed', '已讀完', counts.completed],
        ];
        for (const [id, label, count] of filterDefs) {
          const row = el('div', 'fav-cat-row');
          if (this.libraryState.historyFilter === id) row.classList.add('active');
          row.append(
            el('span', 'fav-cat-name', label),
            el('span', 'fav-cat-count', String(count))
          );
          row.addEventListener('click', () => {
            this.libraryState.historyFilter = id;
            renderAll();
          });
          catList.appendChild(row);
        }
      };

      const renderHistoryGrid = () => {
        grid.textContent = '';
        grid.classList.remove('has-selection', 'selection-mode');
        if (!this.history) {
          visibleItems = [];
          countLabel.textContent = '共 0 本';
          return;
        }

        const items = this.history.filterHistory(Object.values(historyData.items || {}), {
          filter: this.libraryState.historyFilter,
          search: this.libraryState.search,
        });

        if (this.libraryState.historySort === 'oldest') {
          items.sort((a, b) => (a.lastReadAt || 0) - (b.lastReadAt || 0));
        } else if (this.libraryState.historySort === 'title') {
          items.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
        } else if (this.libraryState.historySort === 'pages') {
          items.sort((a, b) => (b.pages || 0) - (a.pages || 0));
        } else {
          items.sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0));
        }

        visibleItems = items;
        countLabel.textContent = `共 ${items.length} 本`;

        if (items.length === 0) {
          gridScroll.querySelector('.fav-empty')?.remove();
          const hasFilter = Boolean(this.libraryState.search.trim() || this.libraryState.historyFilter !== 'all');
          const empty = el(
            'div',
            'fav-empty',
            hasFilter ? '找不到符合條件的閱讀紀錄。' : '目前還沒有閱讀歷史紀錄，打開漫畫閱讀器後會自動記錄。'
          );
          gridScroll.appendChild(empty);
          return;
        }
        gridScroll.querySelector('.fav-empty')?.remove();

        for (const item of items) {
          const card = el('div', 'fav-card');
          card.dataset.gid = item.gid;

          card.addEventListener('mouseenter', () => {
            if (!this.libraryState.hoverTagsEnabled) return;
            clearTimeout(this.hoverHideTimer);
            this.hoverHideTimer = 0;
            clearTimeout(this.hoverShowTimer);
            this.hoverShowTimer = setTimeout(() => {
              showHoverPop(card, item);
            }, HOVER_SHOW_DELAY_MS);
          });
          card.addEventListener('mouseleave', () => {
            hideHoverPop(false);
          });

          const coverLink = el('a', 'fav-cover-wrap');
          coverLink.href = item.url || '#';
          coverLink.title = item.title;

          if (item.coverUrl) {
            const img = el('img', 'fav-cover-img');
            img.src = item.coverUrl;
            img.alt = item.title;
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => {
              img.replaceWith(el('div', 'fav-cover-fallback', '封面暫時無法載入'));
            });
            coverLink.appendChild(img);
          } else {
            coverLink.appendChild(el('div', 'fav-cover-fallback', '無封面預覽'));
          }

          if (item.siteCategory) {
            const badge = el('span', 'fav-site-badge', item.siteCategory);
            badge.style.background = getCategoryColor(item.siteCategory);
            coverLink.appendChild(badge);
          }

          const completed = this.history.isCompleted(item);
          const targetPage = completed ? 1 : item.lastPage;
          const resumeUrl = buildResumeUrl(item.url, targetPage);
          const progressText = completed
            ? '✓ 已讀完 · 重讀'
            : item.pages > 0
              ? `▶ 續讀 ${item.lastPage}/${item.pages}`
              : `▶ 續讀第 ${item.lastPage} 頁`;
          const progressBadge = el('button', `fav-progress-badge${completed ? ' completed' : ''}`, progressText);
          progressBadge.type = 'button';
          progressBadge.title = completed
            ? '從第 1 頁重新開啟閱讀器'
            : `從第 ${item.lastPage} 頁繼續閱讀`;
          progressBadge.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            navigateToResume(item.url, targetPage, e);
          });
          coverLink.appendChild(progressBadge);

          const body = el('div', 'fav-card-body');
          const titleLink = el('a', 'fav-card-title', item.title);
          titleLink.href = item.url || '#';
          titleLink.title = item.title;

          const relTime = this.history.formatRelativeTime(item.lastReadAt);
          const metaText = item.readCount > 1 ? `${relTime} · 已讀 ${item.readCount} 次` : relTime;
          const histMeta = el('div', 'fav-hist-meta', metaText);
          body.append(titleLink, histMeta);

          if (Array.isArray(item.tags) && item.tags.length > 0) {
            const tagRow = el('div', 'fav-pills');
            for (const tag of item.tags.slice(0, 3)) {
              const tBtn = el('button', 'fav-card-tag', tag);
              tBtn.type = 'button';
              tBtn.title = `搜尋標籤：${tag}`;
              tBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                searchInput.value = tag;
                this.libraryState.search = tag;
                renderAll();
              });
              tagRow.appendChild(tBtn);
            }
            if (item.tags.length > 3) {
              tagRow.appendChild(el('span', 'fav-tag-hint', `+${item.tags.length - 3}`));
            }
            body.appendChild(tagRow);
          }

          const actions = el('div', 'fav-card-actions');
          const btnResume = el(
            'a',
            'fav-btn primary fav-resume-btn',
            completed ? '↻ 重讀' : `▶ 續讀 P.${item.lastPage}`
          );
          btnResume.href = resumeUrl;
          btnResume.draggable = false;
          btnResume.title = completed
            ? '從第 1 頁重新開啟閱讀器'
            : `從第 ${item.lastPage} 頁繼續閱讀`;
          btnResume.addEventListener('click', (e) => {
            e.stopPropagation();
          });
          const isFav = Boolean(data.items[item.gid]);
          const btnFav = el('button', `fav-btn${isFav ? ' fav-active' : ''}`, isFav ? '♥ 已收藏' : '♡ 收藏');
          btnFav.type = 'button';
          btnFav.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!data.items[item.gid]) {
              await this.store.quickAddFavorite(item);
              showToast('已加入收藏');
            } else {
              this.openCategoryPopover(btnFav.getBoundingClientRect(), item);
            }
          });
          const btnDel = el('button', 'fav-btn danger', '移除');
          btnDel.type = 'button';
          btnDel.addEventListener('click', async (e) => {
            e.stopPropagation();
            await this.history.removeEntry(item.gid);
            showToast('已從閱讀歷史移除');
          });
          actions.append(btnResume, btnFav, btnDel);

          body.appendChild(actions);
          card.append(coverLink, body);
          grid.appendChild(card);
        }
      };

      const renderAll = () => {
        const isHist = this.libraryState.activeTab === 'history' && Boolean(this.history);
        const favCount = Object.keys(data.items || {}).length;
        const histCount = Object.keys((historyData && historyData.items) || {}).length;
        btnModeFav.classList.toggle('active', !isHist);
        btnModeFav.textContent = `★ 收藏 (${favCount})`;
        btnModeHist.classList.toggle('active', isHist);
        btnModeHist.textContent = `🕒 歷史 (${histCount})`;

        updateHoverTagsButton();
        updateLayoutControls();

        if (isHist) {
          sbHint.textContent = '依閱讀時間記錄，上限 1,000 筆';
          addCatForm.style.display = 'none';
          sbFoot.style.display = 'none';
          histFoot.style.display = 'flex';
          btnSelectMode.style.display = 'none';
          btnTagToggle.style.display = 'none';
          btnHelp.style.display = 'none';
          btnBackfill.style.display = 'none';
          sortSelect.style.display = 'none';
          histSortSelect.style.display = '';
          bulkBar.style.display = 'none';
          activeTagsBar.style.display = 'none';
          tagPanel.style.display = 'none';
          helpPanel.style.display = 'none';

          renderHistorySidebar();
          renderHistoryGrid();
        } else {
          sbHint.textContent = '拖曳卡片至分類可移動（Ctrl＋拖曳為加入）';
          addCatForm.style.display = 'flex';
          sbFoot.style.display = 'flex';
          histFoot.style.display = 'none';
          btnSelectMode.style.display = '';
          btnTagToggle.style.display = '';
          btnHelp.style.display = '';
          sortSelect.style.display = '';
          histSortSelect.style.display = 'none';

          updateBackfillButton();
          updateSelectModeButton();
          renderHelpPanel();
          renderCategories();
          renderBulkBar();
          renderActiveTagsBar();
          renderTagPanel();
          renderGrid();
        }

        if (activeHoverItem && activeHoverCard && hoverPop.style.display === 'flex') {
          const sourceMap = isHist ? (historyData.items || {}) : (data.items || {});
          const latest = sourceMap[activeHoverItem.gid];
          if (latest) {
            activeHoverItem = latest;
            renderHoverPopContent(latest);
          } else {
            hideHoverPop(true);
          }
        }
      };

      renderAll();

      document.documentElement.appendChild(host);
      this.libraryHost = host;

      this.libraryUnsub = this.store.onChange((nextData) => {
        data = nextData;
        renderAll();
      });
      if (this.history) {
        this.historyUnsub = this.history.onChange((nextHist) => {
          historyData = nextHist;
          renderAll();
        });
      }

      this.libraryKeyHandler = (e) => {
        if (e.key === 'Escape') {
          if (this.popoverHost) return;
          e.preventDefault();
          e.stopPropagation();
          if (this.selectedGids.size > 0) {
            clearSelection();
            return;
          }
          if (this.libraryState.selectionMode) {
            this.libraryState.selectionMode = false;
            renderAll();
            showToast('已退出選擇模式');
            return;
          }
          this.closeLibrary();
        }
      };
      window.addEventListener('keydown', this.libraryKeyHandler, true);
    }
  }

  FavoritesUI.getCategoryColor = getCategoryColor;
  ns.FavoritesUI = FavoritesUI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FavoritesUI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
