(function (root) {
  'use strict';

  const ns = (root.EHReader = root.EHReader || {});

  const POPOVER_HOST_ID = 'eh-favorites-popover-host';
  const LIBRARY_HOST_ID = 'eh-favorites-library-host';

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
.fav-pop-item:hover {
  background: #303542;
}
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
.fav-input:focus {
  outline: none;
  border-color: #7aa2f7;
}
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
}
.fav-btn:hover { background: #414656; border-color: #656f87; }
.fav-btn.primary {
  background: #2f436e;
  border-color: #7aa2f7;
  color: #e6efff;
}
.fav-btn.primary:hover { background: #3b5387; }
.fav-btn.danger {
  background: #42222b;
  border-color: #6b3340;
  color: #ffb8c6;
}
.fav-btn.danger:hover { background: #5a2c38; border-color: #f7768e; }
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
  padding: 20px;
}
.fav-modal {
  display: flex;
  width: min(1240px, 96vw);
  height: min(860px, 92vh);
  background: #1e2027;
  border: 1px solid #454b5c;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
}
.fav-sidebar {
  width: 240px;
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
.fav-cat-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fav-cat-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 6px;
  cursor: pointer;
  color: #cfd4de;
  font-size: 12px;
}
.fav-cat-row:hover { background: #313542; color: #f1f3f8; }
.fav-cat-row.active {
  background: #2f436e;
  color: #e6efff;
  font-weight: 600;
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
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid #353a46;
  background: #23262e;
  flex-wrap: wrap;
}
.fav-search {
  flex: 1;
  min-width: 160px;
  max-width: 360px;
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
.fav-grid-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
}
.fav-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
}
.fav-card {
  display: flex;
  flex-direction: column;
  background: #262932;
  border: 1px solid #383d4a;
  border-radius: 8px;
  overflow: hidden;
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.fav-card:hover {
  transform: translateY(-2px);
  border-color: #7aa2f7;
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
.fav-site-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 6px;
  border-radius: 4px;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0,0,0,0.45);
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
}
.fav-card-body {
  padding: 8px 9px;
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  gap: 4px;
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
@media (max-width: 720px) {
  .fav-modal { flex-direction: column; width: 96vw; height: 94vh; }
  .fav-sidebar { width: 100%; max-height: 200px; border-right: none; border-bottom: 1px solid #3a3f4d; }
}
`;

  class FavoritesUI {
    constructor(favoritesStore) {
      this.store = favoritesStore || ns.Favorites;
      this.popoverHost = null;
      this.libraryHost = null;
      this.libraryState = {
        selectedCategoryId: 'all',
        search: '',
        sort: 'newest',
      };
      this.libraryUnsub = null;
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

      // Smart positioning inside viewport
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
      this.closePopover();
      if (this.libraryUnsub) {
        this.libraryUnsub();
        this.libraryUnsub = null;
      }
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
      if (this.libraryHost) return;
      const opts = options || {};
      if (opts.categoryId) this.libraryState.selectedCategoryId = opts.categoryId;

      let data = await this.store.getData();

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
      sidebar.appendChild(el('div', 'fav-sb-head', '★ 漫畫收藏庫'));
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

      // Main Panel
      const main = el('section', 'fav-main');
      const toolbar = el('div', 'fav-toolbar');

      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'fav-input fav-search';
      searchInput.placeholder = '搜尋標題或標籤…';
      searchInput.value = this.libraryState.search;
      searchInput.addEventListener('input', () => {
        this.libraryState.search = searchInput.value;
        renderGrid();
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

      const countLabel = el('span', '', '');
      countLabel.style.fontSize = '12px';
      countLabel.style.color = '#9aa2b4';

      const closeBtn = el('button', 'fav-btn danger', '✕ 關閉');
      closeBtn.addEventListener('click', () => this.closeLibrary());

      toolbar.append(searchInput, sortSelect, countLabel, closeBtn);
      main.appendChild(toolbar);

      const gridScroll = el('div', 'fav-grid-scroll');
      const grid = el('div', 'fav-grid');
      gridScroll.appendChild(grid);
      main.appendChild(gridScroll);

      modal.append(sidebar, main);
      overlay.appendChild(modal);
      shadow.appendChild(overlay);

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
        }, 2000);
      };

      const renderCategories = () => {
        catList.textContent = '';
        const allItems = Object.values(data.items);

        // Validate selected category
        if (
          this.libraryState.selectedCategoryId !== 'all' &&
          !data.categories.some((c) => c.id === this.libraryState.selectedCategoryId)
        ) {
          this.libraryState.selectedCategoryId = 'all';
        }

        const makeRow = (id, name, count, isCustom) => {
          const row = el('div', 'fav-cat-row');
          if (this.libraryState.selectedCategoryId === id) row.classList.add('active');
          row.append(el('span', 'fav-cat-name', name), el('span', 'fav-cat-count', String(count)));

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
            renderCategories();
            renderGrid();
          });
          return row;
        };

        catList.appendChild(makeRow('all', '全部收藏', allItems.length, false));
        for (const cat of data.categories) {
          const count = allItems.filter((item) => item.categoryIds.includes(cat.id)).length;
          catList.appendChild(makeRow(cat.id, cat.name, count, cat.id !== this.store.DEFAULT_CATEGORY_ID));
        }
      };

      const renderGrid = () => {
        grid.textContent = '';
        const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
        const q = this.libraryState.search.trim().toLowerCase();

        let items = Object.values(data.items);
        if (this.libraryState.selectedCategoryId !== 'all') {
          items = items.filter((it) => it.categoryIds.includes(this.libraryState.selectedCategoryId));
        }
        if (q) {
          items = items.filter(
            (it) =>
              it.title.toLowerCase().includes(q) ||
              it.siteCategory.toLowerCase().includes(q) ||
              (it.tags || []).some((t) => t.toLowerCase().includes(q))
          );
        }

        if (this.libraryState.sort === 'oldest') {
          items.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        } else if (this.libraryState.sort === 'title') {
          items.sort((a, b) => a.title.localeCompare(b.title));
        } else if (this.libraryState.sort === 'pages') {
          items.sort((a, b) => (b.pages || 0) - (a.pages || 0));
        } else {
          items.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        }

        countLabel.textContent = `共 ${items.length} 本`;

        if (items.length === 0) {
          gridScroll.querySelector('.fav-empty')?.remove();
          const empty = el('div', 'fav-empty', q ? '找不到符合搜尋條件的收藏。' : '這個分類目前還沒有收藏任何漫畫。');
          gridScroll.appendChild(empty);
          return;
        }
        gridScroll.querySelector('.fav-empty')?.remove();

        for (const item of items) {
          const card = el('div', 'fav-card');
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
          if (item.pages > 0) {
            coverLink.appendChild(el('span', 'fav-pages-badge', `${item.pages}P`));
          }

          const body = el('div', 'fav-card-body');
          const titleLink = el('a', 'fav-card-title', item.title);
          titleLink.href = item.url || '#';
          titleLink.title = item.title;

          const pills = el('div', 'fav-pills');
          for (const cid of item.categoryIds) {
            const cname = catMap.get(cid);
            if (cname) pills.appendChild(el('span', 'fav-pill', cname));
          }

          const actions = el('div', 'fav-card-actions');
          const btnCat = el('button', 'fav-btn', '分類');
          btnCat.addEventListener('click', () => {
            this.openCategoryPopover(btnCat.getBoundingClientRect(), item);
          });
          const btnDel = el('button', 'fav-btn danger', '移除');
          btnDel.addEventListener('click', async () => {
            await this.store.removeFavorite(item.gid);
            showToast('已從收藏移除');
          });
          actions.append(btnCat, btnDel);

          body.append(titleLink, pills, actions);
          card.append(coverLink, body);
          grid.appendChild(card);
        }
      };

      renderCategories();
      renderGrid();

      document.documentElement.appendChild(host);
      this.libraryHost = host;

      this.libraryUnsub = this.store.onChange((nextData) => {
        data = nextData;
        renderCategories();
        renderGrid();
      });

      this.libraryKeyHandler = (e) => {
        if (e.key === 'Escape') {
          if (this.popoverHost) return; // popover handles its own Escape first
          e.preventDefault();
          e.stopPropagation();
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
