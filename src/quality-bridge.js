(() => {
  'use strict';

  if (window.__kiraGlassQualityBridge) return;
  window.__kiraGlassQualityBridge = true;

  const HEIGHT_TO_QUALITY = {
    '4320': 'highres',
    '2160': 'hd2160',
    '1440': 'hd1440',
    '1080': 'hd1080',
    '720': 'hd720',
    '480': 'large',
    '360': 'medium',
    '240': 'small',
    '144': 'tiny'
  };

  document.addEventListener(
    'yt-lg-set-quality',
    (e) => {
      const playerEl = e.target;
      if (!playerEl || !playerEl.dataset || !playerEl.dataset.ytLgQReq) return;

      let req = null;
      try {
        req = JSON.parse(playerEl.dataset.ytLgQReq);
      } catch (_err) {
        return;
      }
      if (!req || typeof req !== 'object') return;

      const labelNorm = String(req.label || '').replace(/\s+/g, ' ').trim();
      const index = Number(req.index);
      const total = Number(req.total);
      const resMatch = labelNorm.match(/^\s*(\d{3,4})p/i);
      const isAuto =
        !resMatch &&
        (index === total - 1 || /auto|tự động|自動|自动|자동/i.test(labelNorm));

      let data = [];
      try {
        if (typeof playerEl.getAvailableQualityData === 'function') {
          const raw = playerEl.getAvailableQualityData();
          if (Array.isArray(raw)) data = raw;
        }
      } catch (_err) {
        data = [];
      }

      if (isAuto) {
        let applied = false;
        try {
          if (typeof playerEl.setPlaybackQualityRange === 'function') {
            playerEl.setPlaybackQualityRange('auto');
            applied = true;
          }
          if (typeof playerEl.setPlaybackQuality === 'function') {
            playerEl.setPlaybackQuality('auto');
            applied = true;
          }
        } catch (_err) {
          applied = false;
        }
        playerEl.dataset.ytLgQRes = JSON.stringify({
          handled: applied,
          quality: 'auto'
        });
        return;
      }

      const heightStr = resMatch ? resMatch[1] : '';
      const mappedQ = heightStr ? HEIGHT_TO_QUALITY[heightStr] || '' : '';
      const wantsPremium = /premium|enhanced|bitrate|nâng cao/i.test(labelNorm);

      let entry = null;
      if (index >= 0 && index < data.length) {
        const cand = data[index];
        if (cand) {
          const candLabel = String(cand.qualityLabel || '');
          const matchesHeight = !heightStr || candLabel.includes(`${heightStr}p`) || cand.quality === mappedQ;
          if (matchesHeight) {
            entry = cand;
          }
        }
      }

      if (!entry && data.length > 0 && (heightStr || mappedQ)) {
        for (let i = 0; i < data.length; i++) {
          const cand = data[i];
          if (!cand) continue;
          const candLabel = String(cand.qualityLabel || '');
          const matchesHeight = (heightStr && candLabel.includes(`${heightStr}p`)) || (mappedQ && cand.quality === mappedQ);
          if (!matchesHeight) continue;
          const isPaygated = Boolean(cand.paygatedQualityDetails);
          if (wantsPremium === isPaygated) {
            entry = cand;
            break;
          }
          if (!entry && !isPaygated) {
            entry = cand;
          }
        }
      }

      // Let YouTube handle paygated/unplayable Premium upsell items natively
      if (entry && entry.isPlayable === false) {
        playerEl.dataset.ytLgQRes = JSON.stringify({ handled: false });
        return;
      }

      const q = (entry && entry.quality) || mappedQ;
      if (!q) {
        playerEl.dataset.ytLgQRes = JSON.stringify({ handled: false });
        return;
      }

      let applied = false;
      try {
        if (typeof playerEl.setPlaybackQualityRange === 'function') {
          if (entry && entry.formatId) {
            playerEl.setPlaybackQualityRange(q, q, entry.formatId);
          } else {
            playerEl.setPlaybackQualityRange(q, q);
          }
          applied = true;
        }
        if (typeof playerEl.setPlaybackQuality === 'function') {
          playerEl.setPlaybackQuality(q);
          applied = true;
        }
      } catch (_err) {
        applied = false;
      }

      playerEl.dataset.ytLgQRes = JSON.stringify({
        handled: applied,
        quality: q
      });
    },
    true
  );

  // Resync YouTube's watch-flexy & internal player dimensions after fullscreen exit / theater toggle
  // so #movie_player, <video>, & .ytp-chrome-bottom never stay stuck at half-width on the left!
  document.addEventListener(
    'yt-lg-resync-size',
    (e) => {
      const playerEl = e.target;
      if (!playerEl) return;
      try {
        const flexy = document.querySelector('ytd-watch-flexy');
        if (flexy) {
          if (typeof flexy.calculateCurrentPlayerSize_ === 'function') {
            flexy.calculateCurrentPlayerSize_();
          }
          if (typeof flexy.updatePlayerSize_ === 'function') {
            flexy.updatePlayerSize_();
          }
          if (typeof flexy.onResize_ === 'function') {
            flexy.onResize_();
          }
        }
      } catch (_err) {
        // Ignore
      }
      try {
        void playerEl.offsetWidth;
        if (typeof playerEl.setSize === 'function') {
          playerEl.setSize();
        }
        if (typeof playerEl.setInternalSize === 'function') {
          playerEl.setInternalSize();
        }
      } catch (_err) {
        // Ignore
      }
      try {
        window.dispatchEvent(new Event('resize'));
      } catch (_err) {
        // Ignore
      }
    },
    true
  );

  // Ngăn YouTube tự làm mới Trang chủ (stale Home cache / FEwhat_to_watch) khi để tab Trang chủ lâu rồi mở video & vuốt về!
  let blockHomeRefreshUntil = 0;

  function refreshCurrentHistoryStateTimestamps() {
    try {
      const st = window.history && window.history.state;
      if (!st || typeof st !== 'object') return;
      const now = Date.now();
      let touched = false;
      const clone = Array.isArray(st) ? st.slice() : { ...st };
      const bumpObj = (obj, depth) => {
        if (!obj || typeof obj !== 'object' || depth > 3) return;
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const v = obj[k];
          if (typeof v === 'number' && v > 1600000000000 && v < now + 86400000 && /time|stamp|saved|entry|date/i.test(k)) {
            obj[k] = now;
            touched = true;
          } else if (v && typeof v === 'object' && depth < 3) {
            obj[k] = Array.isArray(v) ? v.slice() : { ...v };
            bumpObj(obj[k], depth + 1);
          }
        }
      };
      bumpObj(clone, 0);
      if (touched) {
        window.history.replaceState(clone, '', window.location.href);
      }
    } catch (_err) {
      // Ignore
    }
  }

  window.addEventListener('yt-lg-ios-refresh-home-state', () => {
    refreshCurrentHistoryStateTimestamps();
  });

  window.addEventListener('yt-lg-ios-block-home-refresh', (e) => {
    const until = e && e.detail && Number(e.detail.until);
    if (Number.isFinite(until) && until > Date.now()) {
      blockHomeRefreshUntil = Math.max(blockHomeRefreshUntil, until);
    }
  });

  // Chạy ở pha capture TRƯỚC router của YouTube khi history.go(-steps) kích hoạt popstate -> YouTube thấy cache Home mới 0ms, KHÔNG tự reload!
  window.addEventListener('popstate', () => {
    if (blockHomeRefreshUntil && Date.now() < blockHomeRefreshUntil) {
      refreshCurrentHistoryStateTimestamps();
    }
  }, true);

  function extractBodyText(body) {
    if (!body) return '';
    if (typeof body === 'string') return body;
    try {
      if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
        return new TextDecoder().decode(body);
      }
    } catch (_err) { /* ignore */ }
    return '';
  }

  if (typeof window.fetch === 'function' && !window.__kiraGlassHomeFetchHooked) {
    window.__kiraGlassHomeFetchHooked = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        if (blockHomeRefreshUntil && Date.now() < blockHomeRefreshUntil) {
          const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          if (url && url.includes('/youtubei/v1/browse')) {
            const bodyStr = extractBodyText(init && init.body);
            if (bodyStr.includes('"FEwhat_to_watch"') && !bodyStr.includes('"continuation"')) {
              return Promise.reject(new DOMException('KiraGlass preserved cached Home feed', 'AbortError'));
            }
          }
        }
      } catch (_err) {
        // Fall through to native fetch
      }
      return origFetch(input, init);
    };
  }

  // Chặn luôn cả XMLHttpRequest nếu YouTube dùng XHR làm mới FEwhat_to_watch trong cửa sổ vuốt về
  if (typeof window.XMLHttpRequest === 'function' && !window.__kiraGlassHomeXhrHooked) {
    window.__kiraGlassHomeXhrHooked = true;
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__ytLgUrl = typeof url === 'string' ? url : '';
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
      try {
        if (
          blockHomeRefreshUntil &&
          Date.now() < blockHomeRefreshUntil &&
          this.__ytLgUrl &&
          this.__ytLgUrl.includes('/youtubei/v1/browse')
        ) {
          const bodyStr = extractBodyText(body);
          if (bodyStr.includes('"FEwhat_to_watch"') && !bodyStr.includes('"continuation"')) {
            this.abort();
            return;
          }
        }
      } catch (_err) { /* ignore */ }
      return origSend.apply(this, arguments);
    };
  }
})();
