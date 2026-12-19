(function (root) {
  'use strict';

  const MAX_CONCURRENT = 2;
  const PRELOAD_RADIUS = 3;
  const IMAGE_LOAD_TIMEOUT_MS = 30000;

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

  function defaultLoadImageBinary(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        img.onload = null;
        img.onerror = null;
        reject(new Error('Image load timeout'));
      }, IMAGE_LOAD_TIMEOUT_MS);

      img.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          naturalWidth: img.naturalWidth || 0,
          naturalHeight: img.naturalHeight || 0,
        });
      };

      img.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('Image failed to load'));
      };

      img.src = url;
    });
  }

  class ImageLoader {
    constructor(options) {
      const opts = options || {};
      this.galleryStore = opts.galleryStore;
      this.totalImages = Math.max(0, Number(opts.totalImages) || (this.galleryStore ? this.galleryStore.totalImages : 0));
      this.maxConcurrent = Math.max(1, Number(opts.maxConcurrent) || MAX_CONCURRENT);
      this.preloadRadius = Math.max(0, opts.preloadRadius !== undefined ? Number(opts.preloadRadius) : PRELOAD_RADIUS);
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
      this.loadImageBinary =
        typeof opts.loadImageBinary === 'function' ? opts.loadImageBinary : defaultLoadImageBinary;
      this.parser = opts.parser || getParser();

      this.pageStates = new Map();
      this.queue = []; // Array of { pageNum, forceNlRetry, manual }
      this.inFlightPages = new Set();
      this.activeCount = 0;
      this.focusPage = 1;
      this.pausedFor509 = false;
      this.listeners = new Set();
      this.destroyed = false;
    }

    onUpdate(listener) {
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
          // Isolate listener errors
        }
      }
    }

    _getTotalImages() {
      if (this.galleryStore && this.galleryStore.totalImages > 0) {
        return this.galleryStore.totalImages;
      }
      return this.totalImages;
    }

    _ensureState(pageNum) {
      const p = Number(pageNum);
      if (!this.pageStates.has(p)) {
        this.pageStates.set(p, {
          page: p,
          status: 'idle', // 'idle' | 'resolving' | 'loading' | 'loaded' | 'error' | 'limit509'
          imageUrl: '',
          nlToken: null,
          naturalWidth: 0,
          naturalHeight: 0,
          autoRetried: false,
          errorMessage: '',
        });
      }
      return this.pageStates.get(p);
    }

    getState(pageNum) {
      const entry = this.pageStates.get(Number(pageNum));
      if (!entry) {
        return {
          page: Number(pageNum),
          status: 'idle',
          imageUrl: '',
          nlToken: null,
          naturalWidth: 0,
          naturalHeight: 0,
          autoRetried: false,
          errorMessage: '',
        };
      }
      return { ...entry };
    }

    _emitPageState(pageNum) {
      this._emit({
        type: 'page-state',
        page: pageNum,
        state: this.getState(pageNum),
      });
    }

    seedResolvedPage(pageNum, info) {
      const p = Number(pageNum);
      if (!Number.isFinite(p) || p < 1 || !info) return;
      const entry = this._ensureState(p);
      entry.imageUrl = info.imageUrl || '';
      entry.nlToken = info.nlToken || null;
      entry.naturalWidth = Number(info.naturalWidth) || 0;
      entry.naturalHeight = Number(info.naturalHeight) || 0;

      if (info.isBandwidthLimit || (this.parser && this.parser.isBandwidthLimitUrl(entry.imageUrl))) {
        entry.status = 'limit509';
        entry.errorMessage = '已觸發頻寬限制 (509)';
        this.pausedFor509 = true;
        this._emitPageState(p);
        this._emit({ type: 'limit509', page: p, paused: true });
        return;
      }

      if (entry.imageUrl) {
        entry.status = 'loaded';
        entry.errorMessage = '';
        this._emitPageState(p);
      }
    }

    buildPriorityList(focusPage) {
      const total = this._getTotalImages();
      const center = Math.max(1, Math.floor(Number(focusPage) || 1));
      const clampedCenter = total > 0 ? Math.min(total, center) : center;

      const list = [clampedCenter];
      for (let d = 1; d <= this.preloadRadius; d++) {
        const next = clampedCenter + d;
        const prev = clampedCenter - d;
        if (total === 0 || next <= total) list.push(next);
        if (prev >= 1) list.push(prev);
      }
      return list;
    }

    setFocusPage(pageNum) {
      if (this.destroyed) return;
      const p = Math.max(1, Math.floor(Number(pageNum) || 1));
      this.focusPage = p;

      const candidates = this.buildPriorityList(p);
      const candidateSet = new Set(candidates);

      // Drop stale non-manual queued jobs outside the new preload radius
      this.queue = this.queue.filter((job) => job.manual || candidateSet.has(job.pageNum));

      if (!this.pausedFor509) {
        // Re-order existing queued non-manual jobs + enqueue new idle pages in priority order
        const manualJobs = this.queue.filter((job) => job.manual);
        const queuedAutoMap = new Map();
        for (const job of this.queue) {
          if (!job.manual) queuedAutoMap.set(job.pageNum, job);
        }

        const nextAutoJobs = [];
        for (const candidatePage of candidates) {
          if (this.inFlightPages.has(candidatePage)) continue;
          const state = this.getState(candidatePage);
          if (state.status !== 'idle') continue;
          nextAutoJobs.push(
            queuedAutoMap.get(candidatePage) || {
              pageNum: candidatePage,
              forceNlRetry: false,
              manual: false,
            }
          );
        }

        this.queue = [...manualJobs, ...nextAutoJobs];
      }

      this._pumpQueue();
    }

    retryPage(pageNum) {
      if (this.destroyed) return;
      const p = Math.max(1, Math.floor(Number(pageNum) || 1));
      if (this.inFlightPages.has(p)) return;

      const entry = this._ensureState(p);
      const useNl = Boolean(entry.nlToken);
      entry.status = 'idle';
      entry.errorMessage = '';
      entry.autoRetried = useNl; // Manual retry counts as NL retry attempt if using token
      this._emitPageState(p);

      // Put manual retry at front of queue, removing duplicates
      this.queue = this.queue.filter((job) => job.pageNum !== p);
      this.queue.unshift({
        pageNum: p,
        forceNlRetry: useNl,
        manual: true,
      });

      this._pumpQueue();
    }

    resumeAfter509() {
      if (this.destroyed) return;
      this.pausedFor509 = false;
      this._emit({ type: 'limit509', paused: false });
      this.setFocusPage(this.focusPage);
    }

    _pumpQueue() {
      if (this.destroyed) return;

      while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
        // Skip non-manual jobs while paused for 509
        const nextIdx = this.pausedFor509 ? this.queue.findIndex((j) => j.manual) : 0;
        if (nextIdx === -1) break;

        const [job] = this.queue.splice(nextIdx, 1);
        if (this.inFlightPages.has(job.pageNum)) continue;

        this.activeCount++;
        this.inFlightPages.add(job.pageNum);

        this._processPage(job.pageNum, {
          forceNlRetry: job.forceNlRetry,
          manual: job.manual,
        })
          .catch(() => {
            // Errors are handled and stored in pageState inside _processPage
          })
          .finally(() => {
            this.inFlightPages.delete(job.pageNum);
            this.activeCount = Math.max(0, this.activeCount - 1);
            this._pumpQueue();
          });
      }
    }

    async _resolveSinglePage(pageNum, useNlToken) {
      const item = await this.galleryStore.ensureComicPage(pageNum);
      if (!item || !item.url) {
        throw new Error(`Page ${pageNum} URL not found`);
      }

      let fetchUrl = item.url;
      if (useNlToken && this.parser) {
        fetchUrl = this.parser.appendNlParam(item.url, useNlToken);
      }

      const html = await this.fetcher(fetchUrl);
      if (this.destroyed) return null;

      const doc = this.parser.parseHtmlString(html);
      const parsed = this.parser.parseSinglePageDocument(doc, fetchUrl);
      if (this.galleryStore && this.galleryStore.seedSinglePage) {
        this.galleryStore.seedSinglePage(pageNum, {
          url: item.url,
          prevUrl: parsed.prevUrl,
          nextUrl: parsed.nextUrl,
        });
      }
      return parsed;
    }

    async _processPage(pageNum, options) {
      const opts = options || {};
      const entry = this._ensureState(pageNum);
      if (this.destroyed) return;

      entry.status = 'resolving';
      entry.errorMessage = '';
      this._emitPageState(pageNum);

      let parsed;
      try {
        const nlToUse = opts.forceNlRetry ? entry.nlToken : null;
        parsed = await this._resolveSinglePage(pageNum, nlToUse);
        if (this.destroyed || !parsed) return;
      } catch (err) {
        if (this.destroyed) return;
        entry.status = 'error';
        entry.errorMessage = err ? err.message || String(err) : '解析頁面失敗';
        this._emitPageState(pageNum);
        return;
      }

      entry.imageUrl = parsed.imageUrl || '';
      entry.nlToken = parsed.nlToken || entry.nlToken || null;
      if (parsed.naturalWidth > 0) entry.naturalWidth = parsed.naturalWidth;
      if (parsed.naturalHeight > 0) entry.naturalHeight = parsed.naturalHeight;

      if (parsed.isBandwidthLimit || (this.parser && this.parser.isBandwidthLimitUrl(entry.imageUrl))) {
        entry.status = 'limit509';
        entry.errorMessage = '已觸發頻寬限制 (509)';
        this.pausedFor509 = true;
        this._emitPageState(pageNum);
        this._emit({ type: 'limit509', page: pageNum, paused: true });
        return;
      }

      if (!entry.imageUrl) {
        entry.status = 'error';
        entry.errorMessage = '找不到圖片網址';
        this._emitPageState(pageNum);
        return;
      }

      entry.status = 'loading';
      this._emitPageState(pageNum);

      try {
        const dims = await this.loadImageBinary(entry.imageUrl);
        if (this.destroyed) return;
        if (dims && dims.naturalWidth > 0) entry.naturalWidth = dims.naturalWidth;
        if (dims && dims.naturalHeight > 0) entry.naturalHeight = dims.naturalHeight;
        entry.status = 'loaded';
        entry.errorMessage = '';
        if (opts.manual && this.pausedFor509) {
          this.pausedFor509 = false;
          this._emit({ type: 'limit509', paused: false });
        }
        this._emitPageState(pageNum);
      } catch (firstErr) {
        if (this.destroyed) return;

        // Automatic single retry via E-Hentai `nl` node-switch token
        if (!entry.autoRetried && entry.nlToken) {
          entry.autoRetried = true;
          entry.status = 'resolving';
          entry.errorMessage = '正在切換節點重試…';
          this._emitPageState(pageNum);

          try {
            const retriedParsed = await this._resolveSinglePage(pageNum, entry.nlToken);
            if (this.destroyed || !retriedParsed) return;

            entry.imageUrl = retriedParsed.imageUrl || '';
            if (retriedParsed.nlToken) entry.nlToken = retriedParsed.nlToken;
            if (retriedParsed.naturalWidth > 0) entry.naturalWidth = retriedParsed.naturalWidth;
            if (retriedParsed.naturalHeight > 0) entry.naturalHeight = retriedParsed.naturalHeight;

            if (
              retriedParsed.isBandwidthLimit ||
              (this.parser && this.parser.isBandwidthLimitUrl(entry.imageUrl))
            ) {
              entry.status = 'limit509';
              entry.errorMessage = '已觸發頻寬限制 (509)';
              this.pausedFor509 = true;
              this._emitPageState(pageNum);
              this._emit({ type: 'limit509', page: pageNum, paused: true });
              return;
            }

            if (!entry.imageUrl) {
              throw new Error('切換節點後找不到圖片網址');
            }

            entry.status = 'loading';
            entry.errorMessage = '';
            this._emitPageState(pageNum);

            const dims = await this.loadImageBinary(entry.imageUrl);
            if (this.destroyed) return;
            if (dims && dims.naturalWidth > 0) entry.naturalWidth = dims.naturalWidth;
            if (dims && dims.naturalHeight > 0) entry.naturalHeight = dims.naturalHeight;
            entry.status = 'loaded';
            entry.errorMessage = '';
            this._emitPageState(pageNum);
            return;
          } catch (retryErr) {
            if (this.destroyed) return;
            entry.status = 'error';
            entry.errorMessage = retryErr ? retryErr.message || String(retryErr) : '圖片載入失敗';
            this._emitPageState(pageNum);
            return;
          }
        }

        entry.status = 'error';
        entry.errorMessage = firstErr ? firstErr.message || String(firstErr) : '圖片載入失敗';
        this._emitPageState(pageNum);
      }
    }

    destroy() {
      this.destroyed = true;
      this.queue = [];
      this.listeners.clear();
    }
  }

  ImageLoader.MAX_CONCURRENT = MAX_CONCURRENT;
  ImageLoader.PRELOAD_RADIUS = PRELOAD_RADIUS;

  root.EHReader = root.EHReader || {};
  root.EHReader.ImageLoader = ImageLoader;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ImageLoader;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
