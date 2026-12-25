(function (root) {
  'use strict';

  const getParser = () => {
    if (root.EHReader && root.EHReader.Parser) return root.EHReader.Parser;
    if (typeof require === 'function') {
      try {
        return require('./parser');
      } catch {
        return null;
      }
    }
    return null;
  };

  class GalleryStore {
    constructor(options) {
      const opts = options || {};
      this.galleryUrl = opts.galleryUrl || '';
      this.gid = opts.gid || '';
      this.token = opts.token || '';
      this.title = opts.title || '';
      this.totalImages = Math.max(0, Number(opts.totalImages) || 0);
      this.itemsPerPage = Math.max(1, Number(opts.itemsPerPage) || 20);
      this.totalGalleryPages = Math.max(
        1,
        Number(opts.totalGalleryPages) ||
          (this.totalImages > 0 ? Math.ceil(this.totalImages / this.itemsPerPage) : 1)
      );
      this.fetcher =
        typeof opts.fetcher === 'function'
          ? opts.fetcher
          : async (url) => {
              const res = await fetch(url, { credentials: 'include' });
              if (!res.ok) {
                throw new Error(`HTTP ${res.status} fetching ${url}`);
              }
              return res.text();
            };
      this.parser = opts.parser || getParser();

      this.loadedGalleryPages = new Set();
      this.inFlightGalleryPages = new Map();
      this.failedGalleryPages = new Map();
      this.itemsByPage = new Map();
      this.listeners = new Set();
      this.destroyed = false;
    }

    onChange(listener) {
      if (typeof listener !== 'function') return () => {};
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    _emit(event) {
      if (this.destroyed) return;
      for (const listener of this.listeners) {
        try {
          listener(event);
        } catch {
          // Isolate UI listener errors
        }
      }
    }

    seedFromParsedGallery(parsed) {
      if (!parsed) return;
      if (parsed.galleryUrl && !this.galleryUrl) this.galleryUrl = parsed.galleryUrl;
      if (parsed.gid && !this.gid) this.gid = parsed.gid;
      if (parsed.token && !this.token) this.token = parsed.token;
      if (parsed.title) this.title = parsed.title;
      if (parsed.totalImages > 0) this.totalImages = parsed.totalImages;
      if (parsed.itemsPerPage > 0) {
        this.itemsPerPage = parsed.itemsPerPage;
      }
      if (parsed.totalGalleryPages > 0) {
        this.totalGalleryPages = Math.max(this.totalGalleryPages, parsed.totalGalleryPages);
      } else if (this.totalImages > 0) {
        this.totalGalleryPages = Math.max(1, Math.ceil(this.totalImages / this.itemsPerPage));
      }

      if (Array.isArray(parsed.items)) {
        for (const item of parsed.items) {
          if (item && item.page >= 1) {
            const existing = this.itemsByPage.get(item.page) || {};
            this.itemsByPage.set(item.page, { ...existing, ...item });
          }
        }
      }

      const gpIdx = Math.max(0, Number(parsed.currentGalleryPage) || 0);
      this.loadedGalleryPages.add(gpIdx);
      this.failedGalleryPages.delete(gpIdx);

      this._emit({
        type: 'gallery-page-loaded',
        galleryPage: gpIdx,
        items: parsed.items || [],
      });
    }

    seedSinglePage(pageNum, partialItem) {
      const p = Number(pageNum);
      if (!Number.isFinite(p) || p < 1 || !partialItem) return;
      const existing = this.itemsByPage.get(p) || {};
      this.itemsByPage.set(p, {
        ...existing,
        ...partialItem,
        page: p,
      });
      if (partialItem.prevUrl && p > 1 && !this.itemsByPage.has(p - 1)) {
        const parsedPrev = this.parser && this.parser.parseImagePageUrl(partialItem.prevUrl);
        if (parsedPrev && parsedPrev.pageNumber === p - 1) {
          this.itemsByPage.set(p - 1, {
            page: p - 1,
            url: parsedPrev.url,
            imgKey: parsedPrev.imgKey,
            title: `Page ${p - 1}`,
            filename: '',
            thumb: null,
          });
        }
      }
      if (partialItem.nextUrl && (this.totalImages === 0 || p < this.totalImages) && !this.itemsByPage.has(p + 1)) {
        const parsedNext = this.parser && this.parser.parseImagePageUrl(partialItem.nextUrl);
        if (parsedNext && parsedNext.pageNumber === p + 1) {
          this.itemsByPage.set(p + 1, {
            page: p + 1,
            url: parsedNext.url,
            imgKey: parsedNext.imgKey,
            title: `Page ${p + 1}`,
            filename: '',
            thumb: null,
          });
        }
      }
    }

    getGalleryPageForComicPage(pageNum) {
      const p = Math.max(1, Math.floor(Number(pageNum) || 1));
      return Math.floor((p - 1) / this.itemsPerPage);
    }

    getComicPageRangeForGalleryPage(galleryPageIdx) {
      const start = galleryPageIdx * this.itemsPerPage + 1;
      const end =
        this.totalImages > 0
          ? Math.min(this.totalImages, start + this.itemsPerPage - 1)
          : start + this.itemsPerPage - 1;
      return { start, end };
    }

    getGalleryPageUrl(galleryPageIdx) {
      if (!this.galleryUrl) return '';
      if (galleryPageIdx <= 0) return this.galleryUrl;
      const sep = this.galleryUrl.includes('?') ? '&' : '?';
      return `${this.galleryUrl}${sep}p=${galleryPageIdx}`;
    }

    getItem(pageNum) {
      return this.itemsByPage.get(Number(pageNum)) || null;
    }

    isGalleryPageLoaded(galleryPageIdx) {
      return this.loadedGalleryPages.has(galleryPageIdx);
    }

    isGalleryPageLoading(galleryPageIdx) {
      return this.inFlightGalleryPages.has(galleryPageIdx);
    }

    async ensureGalleryPage(galleryPageIdx) {
      const idx = Math.floor(Number(galleryPageIdx));
      if (!Number.isFinite(idx) || idx < 0) return null;
      if (this.totalGalleryPages > 0 && idx >= this.totalGalleryPages) return null;
      if (this.destroyed) return null;

      if (this.loadedGalleryPages.has(idx)) {
        return this.getComicPageRangeForGalleryPage(idx);
      }

      if (this.inFlightGalleryPages.has(idx)) {
        return this.inFlightGalleryPages.get(idx);
      }

      const url = this.getGalleryPageUrl(idx);
      if (!url || !this.parser) return null;

      this.failedGalleryPages.delete(idx);
      const promise = (async () => {
        this._emit({ type: 'gallery-page-loading', galleryPage: idx });
        try {
          const html = await this.fetcher(url);
          if (this.destroyed) return null;
          const doc = this.parser.parseHtmlString(html);
          const parsed = this.parser.parseGalleryDocument(doc, url);
          parsed.currentGalleryPage = idx;
          this.seedFromParsedGallery(parsed);
          return parsed;
        } catch (err) {
          if (!this.destroyed) {
            this.failedGalleryPages.set(idx, err ? err.message || String(err) : 'Failed to load');
            this._emit({
              type: 'gallery-page-error',
              galleryPage: idx,
              error: this.failedGalleryPages.get(idx),
            });
          }
          throw err;
        } finally {
          this.inFlightGalleryPages.delete(idx);
        }
      })();

      this.inFlightGalleryPages.set(idx, promise);
      return promise;
    }

    async ensureComicPage(pageNum) {
      const p = Math.floor(Number(pageNum));
      if (!Number.isFinite(p) || p < 1) return null;
      const existing = this.itemsByPage.get(p);
      if (existing && existing.url) {
        return existing;
      }
      const gpIdx = this.getGalleryPageForComicPage(p);
      await this.ensureGalleryPage(gpIdx);
      return this.itemsByPage.get(p) || null;
    }

    async loadNextAdjacentPage(fromGalleryPage) {
      const next = Math.floor(Number(fromGalleryPage)) + 1;
      if (next < 0 || next >= this.totalGalleryPages) return null;
      if (this.loadedGalleryPages.has(next)) return null;
      return this.ensureGalleryPage(next);
    }

    async loadPrevAdjacentPage(fromGalleryPage) {
      const prev = Math.floor(Number(fromGalleryPage)) - 1;
      if (prev < 0) return null;
      if (this.loadedGalleryPages.has(prev)) return null;
      return this.ensureGalleryPage(prev);
    }

    /**
     * Returns sorted contiguous chunks of loaded gallery pages and any gaps between them.
     * Example: if totalGalleryPages=9 and loaded={0, 4, 5}, returns:
     * [
     *   { kind: 'chunk', startGalleryPage: 0, endGalleryPage: 0, startComicPage: 1, endComicPage: 20 },
     *   { kind: 'gap', startGalleryPage: 1, endGalleryPage: 3, startComicPage: 21, endComicPage: 80 },
     *   { kind: 'chunk', startGalleryPage: 4, endGalleryPage: 5, startComicPage: 81, endComicPage: 120 },
     *   { kind: 'gap', startGalleryPage: 6, endGalleryPage: 8, startComicPage: 121, endComicPage: 172 },
     * ]
     */
    getLoadedRanges() {
      const sorted = Array.from(this.loadedGalleryPages).sort((a, b) => a - b);
      const segments = [];
      if (sorted.length === 0) return segments;

      const makeRange = (kind, startGp, endGp) => {
        const startComicPage = startGp * this.itemsPerPage + 1;
        const rawEnd = (endGp + 1) * this.itemsPerPage;
        const endComicPage = this.totalImages > 0 ? Math.min(this.totalImages, rawEnd) : rawEnd;
        return {
          kind,
          startGalleryPage: startGp,
          endGalleryPage: endGp,
          startComicPage,
          endComicPage,
        };
      };

      // Leading gap
      if (sorted[0] > 0) {
        segments.push(makeRange('gap', 0, sorted[0] - 1));
      }

      let chunkStart = sorted[0];
      let chunkEnd = sorted[0];
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === chunkEnd + 1) {
          chunkEnd = sorted[i];
        } else {
          segments.push(makeRange('chunk', chunkStart, chunkEnd));
          segments.push(makeRange('gap', chunkEnd + 1, sorted[i] - 1));
          chunkStart = sorted[i];
          chunkEnd = sorted[i];
        }
      }
      segments.push(makeRange('chunk', chunkStart, chunkEnd));

      // Trailing gap
      if (chunkEnd < this.totalGalleryPages - 1) {
        segments.push(makeRange('gap', chunkEnd + 1, this.totalGalleryPages - 1));
      }

      return segments;
    }

    expandContiguousWindow(startGp, endGp) {
      const maxGp = this.totalGalleryPages > 0 ? Math.max(0, this.totalGalleryPages - 1) : Infinity;
      let s = Math.max(0, Math.floor(Number(startGp) || 0));
      let e = Math.max(s, Math.floor(Number(endGp) || s));
      if (Number.isFinite(maxGp)) {
        s = Math.min(s, maxGp);
        e = Math.min(e, maxGp);
      }

      while (s > 0 && this.loadedGalleryPages.has(s - 1)) {
        s--;
      }
      while (e + 1 < this.totalGalleryPages && this.loadedGalleryPages.has(e + 1)) {
        e++;
      }

      const startComicPage = s * this.itemsPerPage + 1;
      const rawEnd = (e + 1) * this.itemsPerPage;
      const endComicPage = this.totalImages > 0 ? Math.min(this.totalImages, rawEnd) : rawEnd;
      return {
        startGalleryPage: s,
        endGalleryPage: e,
        startComicPage,
        endComicPage,
      };
    }

    getWindowSegments(startGp, endGp) {
      const maxGp = this.totalGalleryPages > 0 ? Math.max(0, this.totalGalleryPages - 1) : 0;
      const s = Math.min(maxGp, Math.max(0, Math.floor(Number(startGp) || 0)));
      const e = Math.min(maxGp, Math.max(s, Math.floor(Number(endGp) || s)));

      const segments = [];
      if (s > 0) {
        segments.push({
          kind: 'gap',
          position: 'leading',
          targetGalleryPage: s - 1,
          startGalleryPage: 0,
          endGalleryPage: s - 1,
          startComicPage: 1,
          endComicPage: s * this.itemsPerPage,
        });
      }

      const chunkStartComic = s * this.itemsPerPage + 1;
      const chunkRawEnd = (e + 1) * this.itemsPerPage;
      const chunkEndComic = this.totalImages > 0 ? Math.min(this.totalImages, chunkRawEnd) : chunkRawEnd;
      segments.push({
        kind: 'chunk',
        startGalleryPage: s,
        endGalleryPage: e,
        startComicPage: chunkStartComic,
        endComicPage: chunkEndComic,
      });

      if (e < this.totalGalleryPages - 1) {
        const trailingRawEnd = this.totalGalleryPages * this.itemsPerPage;
        const trailingEndComic =
          this.totalImages > 0 ? Math.min(this.totalImages, trailingRawEnd) : trailingRawEnd;
        segments.push({
          kind: 'gap',
          position: 'trailing',
          targetGalleryPage: e + 1,
          startGalleryPage: e + 1,
          endGalleryPage: this.totalGalleryPages - 1,
          startComicPage: (e + 1) * this.itemsPerPage + 1,
          endComicPage: trailingEndComic,
        });
      }

      return segments;
    }

    getLoadedComicPages() {
      const pages = [];
      const sortedGps = Array.from(this.loadedGalleryPages).sort((a, b) => a - b);
      for (const gp of sortedGps) {
        const { start, end } = this.getComicPageRangeForGalleryPage(gp);
        for (let p = start; p <= end; p++) {
          pages.push(p);
        }
      }
      return pages;
    }

    destroy() {
      this.destroyed = true;
      this.listeners.clear();
      this.inFlightGalleryPages.clear();
    }
  }

  root.EHReader = root.EHReader || {};
  root.EHReader.GalleryStore = GalleryStore;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GalleryStore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
