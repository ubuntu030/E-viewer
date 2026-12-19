(function (root) {
  'use strict';

  const READER_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
  color: #e8eaed;
  font-size: 13px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.eh-root {
  display: flex;
  width: 100vw;
  height: 100vh;
  background: #1b1c20;
  overflow: hidden;
  user-select: none;
}

/* Custom thin dark scrollbars */
.eh-sidebar-scroll::-webkit-scrollbar,
.eh-viewport::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.eh-sidebar-scroll::-webkit-scrollbar-track,
.eh-viewport::-webkit-scrollbar-track {
  background: #1f2127;
}

.eh-sidebar-scroll::-webkit-scrollbar-thumb,
.eh-viewport::-webkit-scrollbar-thumb {
  background: #484c57;
  border-radius: 4px;
}

.eh-sidebar-scroll::-webkit-scrollbar-thumb:hover,
.eh-viewport::-webkit-scrollbar-thumb:hover {
  background: #616777;
}

/* Left Thumbnail Sidebar */
.eh-sidebar {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 220px;
  min-width: 140px;
  max-width: 420px;
  height: 100%;
  background: #272930;
  border-right: 1px solid #3c3f49;
  flex-shrink: 0;
  overflow: hidden;
}

.eh-sidebar.collapsed {
  display: none;
}

.eh-sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  min-height: 44px;
  background: #23252b;
  border-bottom: 1px solid #3c3f49;
  flex-shrink: 0;
}

.eh-sidebar-title {
  font-size: 12px;
  font-weight: 600;
  color: #e8eaed;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.eh-sidebar-meta {
  font-size: 11px;
  color: #9aa0ae;
  white-space: nowrap;
  flex-shrink: 0;
}

.eh-sidebar-scroll {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.eh-thumb-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  background: #34353b;
  border: 2px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.12s ease, background-color 0.12s ease;
  flex-shrink: 0;
}

.eh-thumb-card:hover {
  background: #3d4049;
  border-color: #565c6b;
}

.eh-thumb-card.active {
  background: #32394a;
  border-color: #7aa2f7;
  box-shadow: 0 0 0 1px rgba(122, 162, 247, 0.35);
}

.eh-sprite-clip {
  position: relative;
  overflow: hidden;
  border-radius: 4px;
  background: #1e2026;
  flex-shrink: 0;
}

.eh-sprite-inner {
  transform-origin: top left;
  will-change: transform;
}

.eh-thumb-img {
  display: block;
  border-radius: 4px;
  background: #1e2026;
  object-fit: cover;
}

.eh-thumb-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: #1e2026;
  color: #7c8394;
  font-size: 12px;
  font-weight: 600;
}

.eh-thumb-label {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #cfd4de;
  padding: 0 2px;
}

.eh-thumb-card.active .eh-thumb-label {
  color: #9ec0ff;
  font-weight: 600;
}

.eh-thumb-status {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: transparent;
  flex-shrink: 0;
}

.eh-thumb-status.loaded {
  background: #73daca;
}

.eh-thumb-status.loading,
.eh-thumb-status.resolving {
  background: #7aa2f7;
}

.eh-thumb-status.error,
.eh-thumb-status.limit509 {
  background: #f7768e;
}

.eh-chunk-btn {
  width: 100%;
  padding: 8px 10px;
  background: #2f333d;
  color: #cfd4de;
  border: 1px dashed #555b6c;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  text-align: center;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
  flex-shrink: 0;
}

.eh-chunk-btn:hover:not(:disabled) {
  background: #3a404f;
  border-color: #7aa2f7;
  color: #ffffff;
}

.eh-chunk-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

/* Resize Divider */
.eh-resizer {
  width: 6px;
  height: 100%;
  cursor: col-resize;
  background: transparent;
  position: relative;
  flex-shrink: 0;
  z-index: 5;
  margin-left: -3px;
  margin-right: -3px;
}

.eh-resizer::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
  background: transparent;
  transition: background-color 0.15s ease;
}

.eh-resizer:hover::after,
.eh-resizer.dragging::after {
  background: #7aa2f7;
}

.eh-resizer.hidden {
  display: none;
}

/* Right Main Reader Area */
.eh-main {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #1b1c20;
  overflow: hidden;
}

/* Top Toolbar */
.eh-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  min-height: 44px;
  background: #272930;
  border-bottom: 1px solid #3c3f49;
  flex-shrink: 0;
  flex-wrap: wrap;
  z-index: 20;
}

.eh-toolbar.hidden {
  display: none;
}

.eh-tb-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.eh-tb-sep {
  width: 1px;
  height: 20px;
  background: #424653;
  margin: 0 2px;
  flex-shrink: 0;
}

.eh-tb-spacer {
  flex: 1;
  min-width: 4px;
}

.eh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 9px;
  border-radius: 5px;
  border: 1px solid #454a57;
  background: #34353b;
  color: #e8eaed;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.eh-btn:hover {
  background: #40434d;
  border-color: #5b6274;
}

.eh-btn.active {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #cfe0ff;
}

.eh-btn.danger:hover {
  background: #5a2c38;
  border-color: #f7768e;
  color: #ffd6de;
}

.eh-btn.fav-active {
  background: #4d2232;
  border-color: #f7768e;
  color: #ff9cb2;
}

.eh-btn.fav-lib {
  background: #3b301f;
  border-color: #c99742;
  color: #ffe2a4;
}

.eh-btn.fav-lib:hover {
  background: #4c3d27;
}

.eh-fav-group {
  display: inline-flex;
  align-items: stretch;
}

.eh-fav-group .eh-btn:first-child {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.eh-fav-group .eh-btn:last-child {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-left: none;
  padding: 0 6px;
  min-width: 22px;
}

.eh-btn-icon {
  min-width: 28px;
  padding: 0 6px;
}

.eh-zoom-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #cfd4de;
  font-size: 12px;
}

.eh-zoom-slider {
  width: 82px;
  height: 4px;
  accent-color: #7aa2f7;
  cursor: pointer;
}

.eh-zoom-value {
  min-width: 38px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  color: #e8eaed;
}

.eh-zoom-value:hover {
  color: #7aa2f7;
}

.eh-gap-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #cfd4de;
  font-size: 12px;
}

.eh-gap-slider {
  width: 64px;
  height: 4px;
  accent-color: #7aa2f7;
  cursor: pointer;
}

.eh-gap-value {
  min-width: 32px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  color: #e8eaed;
}

.eh-gap-value:hover {
  color: #7aa2f7;
}

.eh-page-jump {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #cfd4de;
  font-variant-numeric: tabular-nums;
}

.eh-page-input {
  width: 48px;
  height: 26px;
  padding: 0 5px;
  border-radius: 4px;
  border: 1px solid #454a57;
  background: #1d1f25;
  color: #f1f3f8;
  font-size: 12px;
  font-family: inherit;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.eh-page-input:focus {
  outline: none;
  border-color: #7aa2f7;
}

/* Floating Restore Toolbar Button */
.eh-toolbar-restore {
  position: absolute;
  top: 10px;
  right: 14px;
  z-index: 30;
  display: none;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid #4f5565;
  background: rgba(39, 41, 48, 0.9);
  color: #e8eaed;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  backdrop-filter: blur(6px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

.eh-toolbar-restore.visible {
  display: inline-flex;
}

.eh-toolbar-restore:hover {
  background: #363b47;
  border-color: #7aa2f7;
}

/* 509 Bandwidth Warning Banner */
.eh-banner-509 {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 14px;
  background: #4e222c;
  border-bottom: 1px solid #f7768e;
  color: #ffdce3;
  font-size: 12px;
  flex-shrink: 0;
  z-index: 15;
}

.eh-banner-509.visible {
  display: flex;
}

.eh-banner-509-text {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Reading Scroll Viewport */
.eh-viewport {
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: auto;
  background: #1b1c20;
  outline: none;
}

.eh-viewport.mode-vertical {
  overflow-x: auto;
  overflow-y: auto;
}

.eh-viewport.mode-horizontal {
  overflow-x: auto;
  overflow-y: auto;
  cursor: grab;
}

.eh-viewport.mode-horizontal.dragging {
  cursor: grabbing;
}

.eh-strip {
  display: flex;
  direction: ltr; /* Always keep LTR flex container so scrollLeft stays >= 0 even in RTL order mode */
  box-sizing: border-box;
  min-width: 100%;
  min-height: 100%;
}

.eh-viewport.mode-vertical .eh-strip {
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: 12px 16px 40px 16px;
  gap: var(--eh-page-gap, 0px);
}

.eh-viewport.mode-horizontal .eh-strip {
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  padding: 12px 24px;
  gap: var(--eh-page-gap, 0px);
  width: max-content;
}

/* Individual Page Slot */
.eh-page-slot {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #23252c;
  border-radius: 3px;
  flex-shrink: 0;
  overflow: hidden;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
}

.eh-strip.gap-zero .eh-page-slot {
  border-radius: 0;
}

.eh-page-img {
  display: block;
  max-width: none;
  max-height: none;
  user-select: none;
  -webkit-user-drag: none;
}

.eh-page-badge {
  position: absolute;
  bottom: 8px;
  right: 8px;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(20, 22, 28, 0.78);
  color: #e8eaed;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.eh-page-slot:hover .eh-page-badge,
.eh-page-slot.is-placeholder .eh-page-badge {
  opacity: 1;
}

.eh-page-overlay {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 100%;
  min-width: 180px;
  min-height: 240px;
  padding: 16px;
  text-align: center;
  color: #adb4c3;
}

.eh-page-num-big {
  font-size: 20px;
  font-weight: 700;
  color: #6b7488;
  font-variant-numeric: tabular-nums;
}

.eh-page-msg {
  font-size: 12px;
  color: #9aa0ae;
  max-width: 240px;
}

.eh-page-msg.error {
  color: #f998aa;
}

.eh-spinner {
  width: 24px;
  height: 24px;
  border: 2.5px solid #3c4252;
  border-top-color: #7aa2f7;
  border-radius: 50%;
  animation: eh-spin 0.8s linear infinite;
}

@keyframes eh-spin {
  to {
    transform: rotate(360deg);
  }
}

.eh-retry-btn {
  padding: 6px 14px;
  border-radius: 5px;
  border: 1px solid #7aa2f7;
  background: #2f436e;
  color: #e8efff;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}

.eh-retry-btn:hover {
  background: #3b5387;
}

/* Gap Loader Card in Main Reader */
.eh-gap-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 20px 24px;
  background: #272930;
  border: 1px dashed #52596b;
  border-radius: 8px;
  color: #cfd4de;
  flex-shrink: 0;
  text-align: center;
}

.eh-viewport.mode-vertical .eh-gap-card {
  width: min(460px, 90%);
  min-height: 96px;
}

.eh-viewport.mode-horizontal .eh-gap-card {
  width: 220px;
  min-height: 280px;
}

.eh-gap-title {
  font-size: 13px;
  font-weight: 600;
  color: #e8eaed;
}

.eh-gap-sub {
  font-size: 11px;
  color: #9aa0ae;
}

/* Toast notification */
.eh-toast {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 14px;
  border-radius: 6px;
  background: rgba(25, 27, 34, 0.92);
  border: 1px solid #4d5466;
  color: #e8eaed;
  font-size: 12px;
  z-index: 40;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.eh-toast.visible {
  opacity: 1;
}

/* Hide LTR/RTL control in vertical mode */
.eh-rtl-only.hidden {
  display: none;
}

/* Compact screen tweaks */
@media (max-width: 780px) {
  .eh-zoom-slider {
    width: 60px;
  }
  .eh-gap-slider {
    width: 48px;
  }
  .eh-toolbar {
    gap: 5px;
    padding: 6px 8px;
  }
}
`;

  root.EHReader = root.EHReader || {};
  root.EHReader.READER_STYLES = READER_STYLES;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = READER_STYLES;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
