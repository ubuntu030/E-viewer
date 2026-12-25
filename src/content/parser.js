(function (root) {
  'use strict';

  function safeUrl(rawUrl, baseUrl) {
    try {
      return baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    } catch {
      return null;
    }
  }

  function parseGalleryUrl(rawUrl) {
    const u = safeUrl(rawUrl);
    if (!u) return null;
    const match = u.pathname.match(/^\/g\/(\d+)\/([0-9a-fA-F]+)(?:\/|$)/);
    if (!match) return null;
    const pParam = u.searchParams.get('p');
    const page = pParam !== null ? Math.max(0, parseInt(pParam, 10) || 0) : 0;
    const gid = match[1];
    const token = match[2];
    return {
      origin: u.origin,
      gid,
      token,
      galleryUrl: `${u.origin}/g/${gid}/${token}/`,
      page,
    };
  }

  function parseImagePageUrl(rawUrl) {
    const u = safeUrl(rawUrl);
    if (!u) return null;
    const match = u.pathname.match(/^\/s\/([0-9a-fA-F]+)\/(\d+)-(\d+)(?:\/|$)/);
    if (!match) return null;
    return {
      origin: u.origin,
      imgKey: match[1],
      gid: match[2],
      pageNumber: Math.max(1, parseInt(match[3], 10) || 1),
      url: `${u.origin}/s/${match[1]}/${match[2]}-${match[3]}`,
    };
  }

  function parseSpriteStyle(styleStr) {
    if (!styleStr || typeof styleStr !== 'string') return null;

    const urlMatch = styleStr.match(/url\(\s*(['"]?)([^'")]+)\1\s*\)/i);
    if (!urlMatch) return null;

    const bgUrl = urlMatch[2].trim();
    const widthMatch = styleStr.match(/(?:^|;)\s*width\s*:\s*(\d+(?:\.\d+)?)px/i);
    const heightMatch = styleStr.match(/(?:^|;)\s*height\s*:\s*(\d+(?:\.\d+)?)px/i);

    const width = widthMatch ? parseFloat(widthMatch[1]) : 0;
    const height = heightMatch ? parseFloat(heightMatch[1]) : 0;

    // Extract background-position X / Y from either `background:` shorthand or `background-position:`
    let bgPosX = 0;
    let bgPosY = 0;
    const posPropMatch = styleStr.match(/background-position\s*:\s*([^;]+)/i);
    const bgPropMatch = styleStr.match(/(?:^|;)\s*background\s*:\s*([^;]+)/i);
    const afterUrl = posPropMatch
      ? posPropMatch[1]
      : bgPropMatch
        ? bgPropMatch[1].replace(/url\(\s*(['"]?)[^'")]+?\1\s*\)/i, ' ')
        : '';

    const posNums = [];
    const tokenRegex = /(-?\d+(?:\.\d+)?)(?:px)?\b/gi;
    let m;
    while ((m = tokenRegex.exec(afterUrl)) !== null) {
      posNums.push(parseFloat(m[1]));
      if (posNums.length >= 2) break;
    }
    if (posNums.length >= 1) bgPosX = posNums[0];
    if (posNums.length >= 2) bgPosY = posNums[1];

    return {
      type: 'sprite',
      width: width > 0 ? width : 200,
      height: height > 0 ? height : 280,
      bgUrl,
      bgPosX,
      bgPosY,
    };
  }

  function parseGpcText(text) {
    if (!text || typeof text !== 'string') return null;
    const m = text.match(/Showing\s+([\d,]+)\s*-\s*([\d,]+)\s+of\s+([\d,]+)/i);
    if (!m) return null;
    const start = parseInt(m[1].replace(/,/g, ''), 10);
    const end = parseInt(m[2].replace(/,/g, ''), 10);
    const total = parseInt(m[3].replace(/,/g, ''), 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(total)) return null;
    return { start, end, total };
  }

  function parseNlToken(str) {
    if (!str || typeof str !== 'string') return null;
    const m = str.match(/nl\(\s*['"]([^'"]+)['"]\s*\)/);
    return m ? m[1].trim() : null;
  }

  function isBandwidthLimitUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /\/509\.gif(?:$|\?|#)/i.test(url) || /(?:^|\/)509s?\.gif/i.test(url);
  }

  function parseTitleInfo(titleAttr, fallbackPage) {
    if (!titleAttr || typeof titleAttr !== 'string') {
      return { page: fallbackPage || 0, filename: '' };
    }
    const m = titleAttr.match(/Page\s+(\d+)\s*:\s*(.*)$/i);
    if (m) {
      return {
        page: parseInt(m[1], 10) || fallbackPage || 0,
        filename: m[2].trim(),
      };
    }
    return {
      page: fallbackPage || 0,
      filename: titleAttr.trim(),
    };
  }

  function parseDimensionPair(str) {
    if (!str || typeof str !== 'string') return { width: 0, height: 0 };
    const m = str.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
    if (!m) return { width: 0, height: 0 };
    return {
      width: parseInt(m[1], 10) || 0,
      height: parseInt(m[2], 10) || 0,
    };
  }

  function parseInlineDimensions(styleStr) {
    if (!styleStr || typeof styleStr !== 'string') return { width: 0, height: 0 };
    const w = styleStr.match(/(?:^|;)\s*width\s*:\s*(\d+(?:\.\d+)?)px/i);
    const h = styleStr.match(/(?:^|;)\s*height\s*:\s*(\d+(?:\.\d+)?)px/i);
    return {
      width: w ? Math.round(parseFloat(w[1])) : 0,
      height: h ? Math.round(parseFloat(h[1])) : 0,
    };
  }

  function extractLengthFromGdd(doc) {
    const cells = doc.querySelectorAll('#gdd tr');
    for (let i = 0; i < cells.length; i++) {
      const label = cells[i].querySelector('.gdt1');
      const val = cells[i].querySelector('.gdt2');
      if (label && val && /length/i.test(label.textContent || '')) {
        const m = (val.textContent || '').match(/([\d,]+)\s*page/i);
        if (m) return parseInt(m[1].replace(/,/g, ''), 10) || 0;
      }
    }
    const allValCells = doc.querySelectorAll('#gdd .gdt2');
    for (let i = 0; i < allValCells.length; i++) {
      const m = (allValCells[i].textContent || '').match(/([\d,]+)\s*page/i);
      if (m) return parseInt(m[1].replace(/,/g, ''), 10) || 0;
    }
    return 0;
  }

  function parsePaginationInfo(doc, baseUrl) {
    let activePage = null;
    let maxPageIdx = 0;
    const tables = doc.querySelectorAll('table.ptt, table.ptb');
    for (let t = 0; t < tables.length; t++) {
      const tds = tables[t].querySelectorAll('td');
      for (let i = 0; i < tds.length; i++) {
        const td = tds[i];
        const a = td.querySelector('a');
        if (td.classList.contains('ptds')) {
          const textNum = parseInt((td.textContent || '').trim(), 10);
          if (Number.isFinite(textNum) && textNum >= 1) {
            activePage = textNum - 1;
            if (activePage > maxPageIdx) maxPageIdx = activePage;
          }
        }
        if (a) {
          const href = a.getAttribute('href') || '';
          const parsed = safeUrl(href, baseUrl);
          if (parsed) {
            const p = parsed.searchParams.get('p');
            if (p !== null) {
              const pNum = parseInt(p, 10);
              if (Number.isFinite(pNum) && pNum > maxPageIdx) {
                maxPageIdx = pNum;
              }
            }
          }
        }
        // Fallback: check onclick prompt("Jump to page: (1-N)")
        const onclick = td.getAttribute('onclick') || '';
        const maxMatch = onclick.match(/Math\.min\(\s*(\d+)/);
        if (maxMatch) {
          const mVal = parseInt(maxMatch[1], 10);
          if (Number.isFinite(mVal) && mVal > maxPageIdx) {
            maxPageIdx = mVal;
          }
        }
      }
    }
    return { activePage, maxPageIdx };
  }

  function extractThumbFromAnchor(anchor, baseUrl) {
    const rawHref = anchor.getAttribute('href') || '';
    const resolved = safeUrl(rawHref, baseUrl);
    if (!resolved) return null;
    const urlInfo = parseImagePageUrl(resolved.href);
    if (!urlInfo) return null;

    // 1. Updated 2024+ markup: #gdt > a > div[style*="url("]
    // 2. Legacy .gdtm div[style*="url("]
    // 3. Legacy .gdtl img or direct img
    const divWithBg =
      anchor.querySelector('div[style*="url("]') ||
      (anchor.parentElement && anchor.parentElement.querySelector('div[style*="url("]')) ||
      null;
    const imgEl = anchor.querySelector('img');

    const titleAttr =
      (divWithBg && divWithBg.getAttribute('title')) ||
      (imgEl && imgEl.getAttribute('title')) ||
      anchor.getAttribute('title') ||
      (imgEl && imgEl.getAttribute('alt')) ||
      '';

    const { page: titlePage, filename } = parseTitleInfo(titleAttr, urlInfo.pageNumber);
    const page = urlInfo.pageNumber || titlePage;

    let thumb = null;
    if (divWithBg) {
      const parsedSprite = parseSpriteStyle(divWithBg.getAttribute('style') || '');
      if (parsedSprite) {
        thumb = parsedSprite;
      }
    }
    if (!thumb && imgEl) {
      const src = imgEl.getAttribute('src') || '';
      if (src) {
        const inlineDims = parseInlineDimensions(imgEl.getAttribute('style') || '');
        const attrW = parseInt(imgEl.getAttribute('width') || '0', 10) || inlineDims.width || 200;
        const attrH = parseInt(imgEl.getAttribute('height') || '0', 10) || inlineDims.height || 280;
        thumb = {
          type: 'img',
          src,
          width: attrW,
          height: attrH,
        };
      }
    }

    return {
      page,
      url: urlInfo.url,
      imgKey: urlInfo.imgKey,
      title: titleAttr || `Page ${page}`,
      filename,
      thumb,
    };
  }

  function parseGalleryDocument(doc, pageUrl) {
    const urlInfo = parseGalleryUrl(pageUrl);
    const gnEl = doc.querySelector('#gn');
    const gjEl = doc.querySelector('#gj');
    const title = ((gnEl && gnEl.textContent) || '').trim();
    const japaneseTitle = ((gjEl && gjEl.textContent) || '').trim();

    const gpcEl = doc.querySelector('.gpc');
    const gpc = gpcEl ? parseGpcText(gpcEl.textContent || '') : null;

    const pagination = parsePaginationInfo(doc, pageUrl);
    const currentGalleryPage =
      pagination.activePage !== null ? pagination.activePage : urlInfo ? urlInfo.page : 0;

    // Extract anchors in order of preference (new markup -> legacy .gdtm/.gdtl -> fallback)
    let anchors = Array.from(doc.querySelectorAll('#gdt > a[href*="/s/"]'));
    if (anchors.length === 0) {
      anchors = Array.from(doc.querySelectorAll('#gdt .gdtm a[href*="/s/"], #gdt .gdtl a[href*="/s/"]'));
    }
    if (anchors.length === 0) {
      anchors = Array.from(doc.querySelectorAll('#gdt a[href*="/s/"]'));
    }

    const items = [];
    const seenPages = new Set();
    for (let i = 0; i < anchors.length; i++) {
      const item = extractThumbFromAnchor(anchors[i], pageUrl);
      if (item && !seenPages.has(item.page)) {
        seenPages.add(item.page);
        items.push(item);
      }
    }
    items.sort((a, b) => a.page - b.page);

    const gddLength = extractLengthFromGdd(doc);
    const totalImages =
      (gpc && gpc.total) || gddLength || (items.length ? items[items.length - 1].page : 0);

    // Accurately compute itemsPerPage even when starting on the last (partial) gallery page
    let itemsPerPage = 20;
    if (currentGalleryPage > 0 && gpc && gpc.start > 1) {
      itemsPerPage = Math.max(1, Math.round((gpc.start - 1) / currentGalleryPage));
    } else if (currentGalleryPage > 0 && items.length > 0 && items[0].page > 1) {
      itemsPerPage = Math.max(1, Math.round((items[0].page - 1) / currentGalleryPage));
    } else if (gpc && gpc.end < gpc.total && gpc.end >= gpc.start) {
      itemsPerPage = Math.max(1, gpc.end - gpc.start + 1);
    } else if (items.length > 0) {
      itemsPerPage = items.length;
    }

    const computedPages = totalImages > 0 ? Math.max(1, Math.ceil(totalImages / itemsPerPage)) : 1;
    const totalGalleryPages = Math.max(computedPages, pagination.maxPageIdx + 1);

    // Extract gallery cover, category, and tags for Favorites metadata
    let coverUrl = '';
    const gd1Div = doc.querySelector('#gd1 > div');
    if (gd1Div) {
      const styleStr = gd1Div.getAttribute('style') || '';
      const urlMatch = styleStr.match(/url\(\s*(['"]?)([^'")]+)\1\s*\)/i);
      if (urlMatch) coverUrl = urlMatch[2].trim();
    }
    if (!coverUrl) {
      const gd1Img = doc.querySelector('#gd1 img');
      if (gd1Img) {
        coverUrl = (gd1Img.getAttribute('data-src') || gd1Img.getAttribute('src') || '').trim();
      }
    }
    const catEl = doc.querySelector('#gdc .cs, #gdc div');
    const siteCategory = ((catEl && catEl.textContent) || '').trim();

    const tags = extractNamespaceTagsFromGalleryDoc(doc);

    return {
      origin: urlInfo ? urlInfo.origin : '',
      gid: urlInfo ? urlInfo.gid : '',
      token: urlInfo ? urlInfo.token : '',
      galleryUrl: urlInfo ? urlInfo.galleryUrl : pageUrl,
      title,
      japaneseTitle,
      coverUrl,
      siteCategory,
      tags,
      currentGalleryPage,
      totalGalleryPages,
      itemsPerPage,
      totalImages,
      gpc,
      items,
    };
  }

  function parseSinglePageDocument(doc, pageUrl) {
    const urlInfo = parseImagePageUrl(pageUrl);
    const titleEl = doc.querySelector('#i1 h1');
    const title = ((titleEl && titleEl.textContent) || '').trim();

    let currentPage = urlInfo ? urlInfo.pageNumber : 1;
    let totalImages = 0;

    const snFirst = doc.querySelector('#i2 .sn > div > span:first-child, .sn > div > span:first-child');
    const snLast = doc.querySelector('#i2 .sn > div > span:last-child, .sn > div > span:last-child');
    if (snFirst) {
      const n = parseInt((snFirst.textContent || '').trim(), 10);
      if (Number.isFinite(n) && n >= 1) currentPage = n;
    }
    if (snLast) {
      const n = parseInt((snLast.textContent || '').trim(), 10);
      if (Number.isFinite(n) && n >= 1) totalImages = n;
    }

    const backAnchor = doc.querySelector('#i5 a[href*="/g/"]');
    const rawGalleryHref = backAnchor ? backAnchor.getAttribute('href') : '';
    const resolvedGallery = rawGalleryHref ? safeUrl(rawGalleryHref, pageUrl) : null;
    const galleryInfo = resolvedGallery ? parseGalleryUrl(resolvedGallery.href) : null;

    const imgEl = doc.querySelector('img#img');
    const rawImgSrc = imgEl ? imgEl.getAttribute('src') || '' : '';
    const imageUrl = rawImgSrc ? (safeUrl(rawImgSrc, pageUrl)?.href || rawImgSrc) : '';

    const loadFailEl = doc.querySelector('#loadfail');
    const nlToken =
      parseNlToken(loadFailEl ? loadFailEl.getAttribute('onclick') || '' : '') ||
      parseNlToken(imgEl ? imgEl.getAttribute('onerror') || '' : '') ||
      null;

    const prevEl = doc.querySelector('a#prev');
    const nextEl = doc.querySelector('a#next');
    const prevHref = prevEl ? prevEl.getAttribute('href') || '' : '';
    const nextHref = nextEl ? nextEl.getAttribute('href') || '' : '';
    const prevUrl = prevHref ? (safeUrl(prevHref, pageUrl)?.href || '') : '';
    const nextUrl = nextHref ? (safeUrl(nextHref, pageUrl)?.href || '') : '';

    const metaDiv = doc.querySelector('#i2 > div:nth-child(2)');
    const metaText = ((metaDiv && metaDiv.textContent) || '').trim();
    const metaDims = parseDimensionPair(metaText);
    const styleDims = parseInlineDimensions(imgEl ? imgEl.getAttribute('style') || '' : '');
    const naturalWidth = metaDims.width || styleDims.width || 0;
    const naturalHeight = metaDims.height || styleDims.height || 0;

    const filenameMatch = metaText.split('::')[0];
    const filename = filenameMatch ? filenameMatch.trim() : '';

    const isBandwidthLimit = isBandwidthLimitUrl(imageUrl);

    return {
      origin: urlInfo ? urlInfo.origin : galleryInfo ? galleryInfo.origin : '',
      gid: urlInfo ? urlInfo.gid : galleryInfo ? galleryInfo.gid : '',
      token: galleryInfo ? galleryInfo.token : '',
      galleryUrl: galleryInfo ? galleryInfo.galleryUrl : '',
      pageUrl: urlInfo ? urlInfo.url : pageUrl,
      title,
      filename,
      currentPage,
      totalImages,
      imageUrl,
      nlToken,
      prevUrl,
      nextUrl,
      naturalWidth,
      naturalHeight,
      isBandwidthLimit,
    };
  }

  function extractPageCount(text) {
    if (!text || typeof text !== 'string') return 0;
    const m = text.match(/([\d,]+)\s*page/i);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) || 0 : 0;
  }

  function normalizeTagString(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function extractTagFromAnchor(anchor, rowNamespace) {
    if (!anchor) return '';
    const ns = normalizeTagString(rowNamespace || '').replace(/:+$/, '');
    const text = normalizeTagString(anchor.textContent || '');
    if (text) {
      return ns && !text.includes(':') ? `${ns}:${text}` : text;
    }
    const href = anchor.getAttribute ? anchor.getAttribute('href') || '' : '';
    const hrefMatch = href.match(/\/tag\/([^?#]+)/i);
    if (hrefMatch) {
      try {
        return normalizeTagString(decodeURIComponent(hrefMatch[1]).replace(/\+/g, ' '));
      } catch {
        return normalizeTagString(hrefMatch[1].replace(/\+/g, ' '));
      }
    }
    const id = anchor.getAttribute ? anchor.getAttribute('id') || '' : '';
    if (id.startsWith('ta_')) {
      return normalizeTagString(id.slice(3).replace(/_/g, ' '));
    }
    return '';
  }

  function extractNamespaceTagsFromGalleryDoc(doc) {
    const tags = [];
    const seen = new Set();
    const pushTag = (raw) => {
      if (tags.length >= 100) return;
      const t = normalizeTagString(raw);
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    };

    const rows = doc.querySelectorAll('#taglist tr');
    if (rows && rows.length > 0) {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const tc = row.querySelector ? row.querySelector('td.tc') : null;
        const rowNs = tc ? normalizeTagString(tc.textContent || '').replace(/:+$/, '') : '';
        const anchors = row.querySelectorAll
          ? row.querySelectorAll('.gt a, .gtl a, .gtw a')
          : [];
        for (let j = 0; j < anchors.length; j++) {
          pushTag(extractTagFromAnchor(anchors[j], rowNs));
        }
      }
    }

    if (tags.length === 0) {
      const fallbackEls = doc.querySelectorAll('#taglist .gt a, #taglist .gtl a');
      for (let i = 0; i < fallbackEls.length; i++) {
        pushTag(extractTagFromAnchor(fallbackEls[i], ''));
      }
    }

    return tags;
  }

  function extractTagsFromContainer(container) {
    const tagEls = container.querySelectorAll('.gt, .gtl');
    const tags = [];
    const seen = new Set();
    for (let i = 0; i < tagEls.length && tags.length < 100; i++) {
      const el = tagEls[i];
      const rawTitle = el.getAttribute ? el.getAttribute('title') || '' : '';
      const t = normalizeTagString(rawTitle || el.textContent || '');
      if (t && !seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
    }
    return tags;
  }

  function parseListThumbnailItem(card, pageUrl) {
    const anchor = card.querySelector('a[href*="/g/"]');
    if (!anchor) return null;
    const resolved = safeUrl(anchor.getAttribute('href') || '', pageUrl);
    if (!resolved) return null;
    const gInfo = parseGalleryUrl(resolved.href);
    if (!gInfo) return null;

    const titleEl = card.querySelector('.gl4t, .glink');
    const imgEl = card.querySelector('.gl3t img, img');
    const title = ((titleEl && titleEl.textContent) || (imgEl && imgEl.getAttribute('title')) || `Gallery ${gInfo.gid}`).trim();
    const coverRaw = imgEl ? (imgEl.getAttribute('data-src') || imgEl.getAttribute('src') || '').trim() : '';
    const coverUrl = coverRaw ? (safeUrl(coverRaw, pageUrl)?.href || coverRaw) : '';

    const catEl = card.querySelector('.cs');
    const siteCategory = ((catEl && catEl.textContent) || '').trim();

    const postedEl = card.querySelector('[id^="posted_"], .glnew');
    const posted = ((postedEl && postedEl.textContent) || '').trim();

    const pages = extractPageCount(card.textContent || '');
    const tags = extractTagsFromContainer(card);

    return {
      gid: gInfo.gid,
      token: gInfo.token,
      url: gInfo.galleryUrl,
      title,
      coverUrl,
      siteCategory,
      pages,
      posted,
      tags,
    };
  }

  function parseListTableRow(row, pageUrl) {
    const anchor = row.querySelector('a[href*="/g/"]');
    if (!anchor) return null;
    const resolved = safeUrl(anchor.getAttribute('href') || '', pageUrl);
    if (!resolved) return null;
    const gInfo = parseGalleryUrl(resolved.href);
    if (!gInfo) return null;

    const titleEl = row.querySelector('.glink, .gl4e > a > div');
    const imgEl = row.querySelector('.glthumb img, .gl1e img, img[data-src], img[src*="/w/"], img[src*="/t/"]');
    const title = ((titleEl && titleEl.textContent) || (imgEl && imgEl.getAttribute('title')) || `Gallery ${gInfo.gid}`).trim();
    const coverRaw = imgEl ? (imgEl.getAttribute('data-src') || imgEl.getAttribute('src') || '').trim() : '';
    const coverUrl = coverRaw ? (safeUrl(coverRaw, pageUrl)?.href || coverRaw) : '';

    const catEl = row.querySelector('.cs, .cn');
    const siteCategory = ((catEl && catEl.textContent) || '').trim();

    const postedEl = row.querySelector('[id^="posted_"]');
    const posted = ((postedEl && postedEl.textContent) || '').trim();

    const pages = extractPageCount(row.textContent || '');
    const tags = extractTagsFromContainer(row);

    return {
      gid: gInfo.gid,
      token: gInfo.token,
      url: gInfo.galleryUrl,
      title,
      coverUrl,
      siteCategory,
      pages,
      posted,
      tags,
    };
  }

  function parseListDocument(doc, pageUrl) {
    const gridEl = doc.querySelector('.itg.gld');
    const tableEl = doc.querySelector('table.itg');
    const hasList = Boolean(gridEl || tableEl);
    const items = [];
    const seenGids = new Set();

    if (gridEl) {
      const cards = gridEl.querySelectorAll('.gl1t');
      for (let i = 0; i < cards.length; i++) {
        const item = parseListThumbnailItem(cards[i], pageUrl);
        if (item && !seenGids.has(item.gid)) {
          seenGids.add(item.gid);
          items.push(item);
        }
      }
    } else if (tableEl) {
      const rows = tableEl.querySelectorAll('tr');
      for (let i = 0; i < rows.length; i++) {
        const item = parseListTableRow(rows[i], pageUrl);
        if (item && !seenGids.has(item.gid)) {
          seenGids.add(item.gid);
          items.push(item);
        }
      }
    }

    const nextAnchor = doc.querySelector('a#unext, a#dnext');
    const nextHref = nextAnchor ? (nextAnchor.getAttribute('href') || '').trim() : '';
    const nextUrl = nextHref ? (safeUrl(nextHref, pageUrl)?.href || null) : null;

    return {
      hasList,
      mode: gridEl ? 'thumbnail' : tableEl ? 'table' : 'none',
      items,
      nextUrl,
    };
  }

  function parseHtmlString(html) {
    return new DOMParser().parseFromString(html, 'text/html');
  }

  function appendNlParam(pageUrl, nlToken) {
    if (!nlToken) return pageUrl;
    const u = safeUrl(pageUrl);
    if (!u) {
      const sep = pageUrl.includes('?') ? '&' : '?';
      return `${pageUrl}${sep}nl=${encodeURIComponent(nlToken)}`;
    }
    u.searchParams.set('nl', nlToken);
    return u.href;
  }

  function parseResumePageFromHash(hashStr) {
    if (!hashStr || typeof hashStr !== 'string') return null;
    const raw = hashStr.trim().replace(/^#/, '');
    const m = raw.match(/(?:^|&)eh-resume=(\d+)(?:&|$)/i);
    if (!m) return null;
    const page = parseInt(m[1], 10);
    if (!Number.isFinite(page) || page < 1) return null;
    return page;
  }

  function buildResumeGalleryUrl(galleryUrl, page) {
    if (!galleryUrl || typeof galleryUrl !== 'string') return '#';
    const n = Math.floor(Number(page));
    const cleanPage = Number.isFinite(n) && n >= 1 ? n : 1;
    const base = galleryUrl.replace(/#.*$/, '');
    return `${base}#eh-resume=${cleanPage}`;
  }

  const ParserAPI = {
    parseGalleryUrl,
    parseImagePageUrl,
    parseSpriteStyle,
    parseGpcText,
    parseNlToken,
    isBandwidthLimitUrl,
    parseTitleInfo,
    parseDimensionPair,
    parseInlineDimensions,
    parseGalleryDocument,
    parseSinglePageDocument,
    parseListDocument,
    parseHtmlString,
    appendNlParam,
    parseResumePageFromHash,
    buildResumeGalleryUrl,
  };

  root.EHReader = root.EHReader || {};
  root.EHReader.Parser = ParserAPI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ParserAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
