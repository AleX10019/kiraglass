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

  // =========================================================================
  // iOS 27 Home <-> Watch Bridge (MAIN World, chỉ chạy ở frame chính):
  // 1. Theo dõi chính xác tuyệt đối chỉ số lịch sử (pushState/replaceState/popstate)
  //    GIỮ NGUYÊN 100% history.state.entryTime gốc của YouTube để pageCache luôn HIT!
  // 2. TẮT TRIỆT ĐỂ tính năng tự động làm mới đề xuất Trang chủ của YouTube:
  //    - Tắt các cờ EXPERIMENT_FLAGS tự làm mới Home trong ytcfg
  //    - Khóa vĩnh viễn mọi fetch / XHR / yt-action / browseEl.data overwrite cho FEwhat_to_watch
  //      khi Trang chủ đã dựng sẵn (CHỈ mở khoá khi người dùng chủ động bấm chip danh mục,
  //      bấm Logo/Trang chủ khi ĐANG Ở sẵn Trang chủ, cuộn tải thêm continuation, hoặc F5!)
  // =========================================================================
  if (window.self !== window.top) return;

  let blockHomeRefreshUntil = 0;
  let allowHomeRefreshUntil = 0; // CHỈ bật 5 giây khi người dùng chủ động bấm chip danh mục hoặc bấm Logo/Home lúc đang ở Trang chủ!
  let autoBackToHomeUntil = 0;
  let autoBackHopsRemaining = 0;

  function isHomePath(path) {
    const p = typeof path === 'string' ? path : window.location.pathname;
    return p === '/' || p === '';
  }

  function getHomeBrowseElMain() {
    const el = document.querySelector('ytd-browse[page-subtype="home"]');
    return el && el.isConnected ? el : null;
  }

  function hasRenderedHomeBrowse() {
    const el = getHomeBrowseElMain();
    if (!el) return false;
    return Boolean(el.querySelector('ytd-rich-item-renderer, ytd-rich-grid-media, yt-lockup-view-model'));
  }

  // Tắt các cờ experiment tự động làm mới Trang chủ của YouTube trong window.ytcfg
  function patchYtcfgDisableHomeRefresh() {
    try {
      const cfg = window.ytcfg;
      if (!cfg) return;
      const flags = (typeof cfg.get === 'function' ? cfg.get('EXPERIMENT_FLAGS') : null) ||
        (cfg.data_ && cfg.data_.EXPERIMENT_FLAGS);
      if (!flags || typeof flags !== 'object') return;
      const keys = Object.keys(flags);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (/(home.*refresh|refresh.*home|stale.*home|home.*stale|home_feed_reload|reload_home_feed)/i.test(k)) {
          if (typeof flags[k] === 'boolean') {
            flags[k] = false;
          }
        }
      }
    } catch (_err) { /* ignore */ }
  }

  // Bảo vệ trực tiếp thuộc tính Polymer `data` trên <ytd-browse page-subtype="home">
  // -> dù YouTube lấy JSON mới từ bất kỳ cache/prefecth/Service Worker nào cũng KHÔNG thể ghi đè danh sách video đã dựng!
  function guardHomeBrowseDataProperty() {
    const el = getHomeBrowseElMain();
    if (!el || el.__ytLgDataGuarded) return;
    let proto = Object.getPrototypeOf(el);
    let desc = null;
    while (proto && proto !== Object.prototype) {
      desc = Object.getOwnPropertyDescriptor(proto, 'data');
      if (desc && typeof desc.set === 'function' && typeof desc.get === 'function') break;
      proto = Object.getPrototypeOf(proto);
    }
    if (!desc || typeof desc.set !== 'function' || typeof desc.get !== 'function') return;
    try {
      Object.defineProperty(el, 'data', {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          return desc.get.call(this);
        },
        set(nextVal) {
          try {
            const curVal = desc.get.call(this);
            if (
              nextVal &&
              curVal &&
              nextVal !== curVal &&
              this.getAttribute('page-subtype') === 'home' &&
              hasRenderedHomeBrowse() &&
              Date.now() > allowHomeRefreshUntil
            ) {
              notifyHomeRefreshBlocked();
              return;
            }
          } catch (_err) { /* ignore */ }
          return desc.set.call(this, nextVal);
        }
      });
      el.__ytLgDataGuarded = true;
    } catch (_err) { /* ignore */ }
  }

  // Kiểm tra định kỳ nhẹ trong 12 giây đầu sau tải trang để bắt đúng lúc ytcfg và ytd-browse được gắn vào DOM
  patchYtcfgDisableHomeRefresh();
  guardHomeBrowseDataProperty();
  let initGuardTicks = 0;
  const initGuardTimer = window.setInterval(() => {
    initGuardTicks += 1;
    patchYtcfgDisableHomeRefresh();
    guardHomeBrowseDataProperty();
    if (initGuardTicks >= 16) {
      window.clearInterval(initGuardTimer);
    }
  }, 750);
  window.addEventListener('yt-navigate-finish', () => {
    patchYtcfgDisableHomeRefresh();
    guardHomeBrowseDataProperty();
  });

  let currentHistIdx = 0;
  let lastHomeHistIdx = isHomePath() ? 0 : -1;

  try {
    const initSt = window.history && window.history.state;
    if (initSt && typeof initSt === 'object' && Number.isFinite(initSt.__ytLgHistIdx)) {
      currentHistIdx = initSt.__ytLgHistIdx;
      if (isHomePath()) lastHomeHistIdx = currentHistIdx;
    }
  } catch (_err) { /* ignore */ }

  function syncHomeMetaAttrs() {
    try {
      const root = document.documentElement;
      if (!root) return;
      const steps = (lastHomeHistIdx >= 0 && currentHistIdx > lastHomeHistIdx)
        ? (currentHistIdx - lastHomeHistIdx)
        : 0;
      root.dataset.ytLgHistIdx = String(currentHistIdx);
      root.dataset.ytLgHomeIdx = String(lastHomeHistIdx);
      root.dataset.ytLgHomeSteps = String(steps);
    } catch (_err) { /* ignore */ }
  }

  // CHỈ gắn thêm __ytLgHistIdx — TUYỆT ĐỐI KHÔNG sửa đổi entryTime hay các trường gốc của YouTube
  // (vì YouTube dùng history.state.entryTime làm khóa tra cứu pageCache; sửa nó sẽ gây cache miss 100%!)
  function tagStateWithIdx(st, idx) {
    if (!st || typeof st !== 'object') {
      return { __ytLgHistIdx: idx };
    }
    if (Array.isArray(st)) return st;
    if (st.__ytLgHistIdx === idx) return st;
    return { ...st, __ytLgHistIdx: idx };
  }

  const origPushState = window.history && typeof window.history.pushState === 'function'
    ? window.history.pushState.bind(window.history)
    : null;
  const origReplaceState = window.history && typeof window.history.replaceState === 'function'
    ? window.history.replaceState.bind(window.history)
    : null;

  if (origPushState && origReplaceState && !window.__kiraGlassHistoryHooked) {
    window.__kiraGlassHistoryHooked = true;
    try {
      const st0 = window.history && window.history.state;
      if (st0 && typeof st0 === 'object' && !Array.isArray(st0) && !Number.isFinite(st0.__ytLgHistIdx)) {
        origReplaceState(tagStateWithIdx(st0, currentHistIdx), '', window.location.href);
      }
    } catch (_err) { /* ignore */ }
    syncHomeMetaAttrs();

    window.history.pushState = function (state, title, url) {
      currentHistIdx += 1;
      let nextPath = window.location.pathname;
      if (url !== undefined && url !== null) {
        try {
          nextPath = new URL(String(url), window.location.origin).pathname;
        } catch (_err) { /* ignore */ }
      }
      if (isHomePath(nextPath)) {
        lastHomeHistIdx = currentHistIdx;
      }
      const res = origPushState(tagStateWithIdx(state, currentHistIdx), title, url);
      syncHomeMetaAttrs();
      return res;
    };

    window.history.replaceState = function (state, title, url) {
      let nextPath = window.location.pathname;
      if (url !== undefined && url !== null) {
        try {
          nextPath = new URL(String(url), window.location.origin).pathname;
        } catch (_err) { /* ignore */ }
      }
      if (isHomePath(nextPath)) {
        lastHomeHistIdx = currentHistIdx;
      }
      const res = origReplaceState(tagStateWithIdx(state, currentHistIdx), title, url);
      syncHomeMetaAttrs();
      return res;
    };
  }

  // CHỈ cho phép làm mới đề xuất khi người dùng CHỦ ĐỘNG bấm chip danh mục (#chips-wrapper).
  // Nút Logo YouTube trên góc trái TUYỆT ĐỐI KHÔNG bao giờ kích hoạt làm mới đề xuất Trang chủ!
  function handleManualHomeRefreshIntent(e) {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#chips-wrapper, yt-chip-cloud-chip-renderer')) {
      allowHomeRefreshUntil = Date.now() + 5000;
      blockHomeRefreshUntil = 0;
    }
  }
  document.addEventListener('pointerdown', handleManualHomeRefreshIntent, true);
  document.addEventListener('click', handleManualHomeRefreshIntent, true);

  window.addEventListener('yt-lg-ios-refresh-home-state', () => {
    if (isHomePath()) {
      lastHomeHistIdx = currentHistIdx;
      guardHomeBrowseDataProperty();
    }
    syncHomeMetaAttrs();
  });

  window.addEventListener('yt-lg-ios-block-home-refresh', (e) => {
    const until = e && e.detail && Number(e.detail.until);
    if (Number.isFinite(until) && until > Date.now()) {
      blockHomeRefreshUntil = Math.max(blockHomeRefreshUntil, until);
      allowHomeRefreshUntil = 0;
    }
    guardHomeBrowseDataProperty();
  });

  // Điều hướng SPA chuẩn về Trang chủ '/' cho trường hợp tab mở trực tiếp link /watch (chưa từng tải Home DOM)
  function navigateSpaToHome() {
    allowHomeRefreshUntil = Date.now() + 8000;
    blockHomeRefreshUntil = 0;

    let navigated = false;
    try {
      const app = document.querySelector('ytd-app');
      if (app) {
        const endpoint = {
          commandMetadata: {
            webCommandMetadata: {
              url: '/',
              webPageType: 'WEB_PAGE_TYPE_BROWSE',
              rootVe: 3854
            }
          },
          browseEndpoint: {
            browseId: 'FEwhat_to_watch'
          }
        };
        if (typeof app.fire === 'function') {
          app.fire('yt-navigate', { endpoint });
          navigated = true;
        } else {
          app.dispatchEvent(new CustomEvent('yt-navigate', {
            bubbles: true,
            composed: true,
            detail: { endpoint }
          }));
          navigated = true;
        }
      }
    } catch (_err) {
      navigated = false;
    }

    // Dự phòng 1: nếu yt-navigate chưa đổi URL về '/' sau 220ms -> click thẻ <a> ẩn trong ytd-app (KHÔNG bấm a#logo!)
    window.setTimeout(() => {
      if (isHomePath()) return;
      try {
        const host = document.querySelector('ytd-app') || document.body;
        if (host) {
          const a = document.createElement('a');
          a.href = '/';
          a.className = 'yt-simple-endpoint';
          a.style.display = 'none';
          host.appendChild(a);
          a.click();
          a.remove();
          navigated = true;
        }
      } catch (_err) { /* ignore */ }

      // Dự phòng cuối: điều hướng trực tiếp về '/' nếu SPA không phản hồi
      window.setTimeout(() => {
        if (!isHomePath()) {
          window.location.href = '/';
        }
      }, 280);
    }, navigated ? 220 : 40);
  }

  // Lệnh nhảy thẳng về đúng Trang chủ từ bất kỳ độ sâu video đề xuất nào (0% rewind, 0% làm mới Trang chủ!)
  window.addEventListener('yt-lg-ios-go-home', (e) => {
    const detail = (e && e.detail) || {};
    const now = Date.now();
    blockHomeRefreshUntil = Math.max(blockHomeRefreshUntil, now + 12000);
    allowHomeRefreshUntil = 0;
    guardHomeBrowseDataProperty();
    if (isHomePath()) {
      autoBackToHomeUntil = 0;
      autoBackHopsRemaining = 0;
      syncHomeMetaAttrs();
      return;
    }
    const exactSteps = (lastHomeHistIdx >= 0 && currentHistIdx > lastHomeHistIdx)
      ? (currentHistIdx - lastHomeHistIdx)
      : (Number(detail.fallbackSteps) > 0 ? Number(detail.fallbackSteps) : 0);

    if (exactSteps > 0) {
      autoBackToHomeUntil = now + 2600;
      autoBackHopsRemaining = Math.min(30, exactSteps + 4);
      try {
        window.history.go(-exactSteps);
      } catch (_err) {
        window.history.back();
      }
      return;
    }

    // Nếu Trang chủ cũ vẫn còn nguyên trong DOM -> TUYỆT ĐỐI KHÔNG bấm a#logo (vì a#logo luôn ép YouTube tải feed mới!),
    // mà dùng history.back() kèm autoBackToHomeUntil để lùi về đúng cache cũ!
    if (hasRenderedHomeBrowse() && window.history.length > 1) {
      autoBackToHomeUntil = now + 2600;
      autoBackHopsRemaining = 16;
      try {
        window.history.back();
      } catch (_err) { /* ignore */ }
      return;
    }

    // Chỉ khi tab mở trực tiếp link /watch (chưa từng có Trang chủ trong DOM) mới điều hướng SPA tới Trang chủ
    navigateSpaToHome();
  });

  // Kích hoạt Miniplayer gốc của YouTube khi vuốt về Trang chủ (giữ video phát mượt, KHÔNG làm mới Home & KHÔNG rewind về video trước!)
  window.addEventListener('yt-lg-ios-enter-miniplayer', (e) => {
    const detail = (e && e.detail) || {};
    const now = Date.now();
    const hasHomeCache = hasRenderedHomeBrowse();
    const exactSteps = (lastHomeHistIdx >= 0 && currentHistIdx > lastHomeHistIdx)
      ? (currentHistIdx - lastHomeHistIdx)
      : (Number(detail.fallbackSteps) > 0 ? Number(detail.fallbackSteps) : 0);

    if (exactSteps > 0 || hasHomeCache) {
      blockHomeRefreshUntil = Math.max(blockHomeRefreshUntil, now + 12000);
      allowHomeRefreshUntil = 0;
      guardHomeBrowseDataProperty();
      // Kích hoạt autoBackToHomeUntil để nếu đã xem nhiều video đề xuất, popstate sau khi vào Miniplayer sẽ nhảy thẳng về Home!
      autoBackToHomeUntil = now + 2800;
      autoBackHopsRemaining = Math.min(30, Math.max(exactSteps + 4, 16));
    } else {
      // Tab mở trực tiếp link /watch (chưa từng tải Trang chủ): mở khoá cho YouTube tải Trang chủ phía sau Miniplayer!
      allowHomeRefreshUntil = now + 8000;
      blockHomeRefreshUntil = 0;
    }

    let triggered = false;
    try {
      const miniBtn = document.querySelector('#movie_player .ytp-miniplayer-button');
      if (miniBtn) {
        const cs = window.getComputedStyle(miniBtn);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && !miniBtn.disabled) {
          miniBtn.click();
          triggered = true;
        }
      }
    } catch (_err) {
      triggered = false;
    }

    // Dự phòng nếu nút Miniplayer không tự chuyển URL về Trang chủ trong 160ms
    window.setTimeout(() => {
      if (isHomePath()) return;
      if (!triggered) {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-go-home', { detail }));
        return;
      }
      if (exactSteps > 0) {
        try {
          window.history.go(-exactSteps);
        } catch (_err) {
          window.history.back();
        }
      } else if (hasRenderedHomeBrowse() && window.history.length > 1) {
        try { window.history.back(); } catch (_err) { /* ignore */ }
      } else {
        navigateSpaToHome();
      }
    }, 160);
  });

  // Mở nhanh một video từ Recent Videos (iOS App Switcher) qua SPA gốc của YouTube kèm mốc thời gian đã lưu!
  window.addEventListener('yt-lg-ios-open-video', (e) => {
    const detail = (e && e.detail) || {};
    const videoId = typeof detail.videoId === 'string' ? detail.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return;
    const startSec = Math.max(0, Math.floor(Number(detail.timeSec) || 0));
    const url = startSec > 0 ? `/watch?v=${videoId}&t=${startSec}s` : `/watch?v=${videoId}`;

    let navigated = false;
    try {
      const app = document.querySelector('ytd-app');
      if (app) {
        const endpoint = {
          commandMetadata: {
            webCommandMetadata: {
              url,
              webPageType: 'WEB_PAGE_TYPE_WATCH',
              rootVe: 3832
            }
          },
          watchEndpoint: startSec > 0
            ? { videoId, startTimeSeconds: startSec }
            : { videoId }
        };
        if (typeof app.fire === 'function') {
          app.fire('yt-navigate', { endpoint });
          navigated = true;
        } else {
          app.dispatchEvent(new CustomEvent('yt-navigate', {
            bubbles: true,
            composed: true,
            detail: { endpoint }
          }));
          navigated = true;
        }
      }
    } catch (_err) {
      navigated = false;
    }

    // Dự phòng nếu sự kiện yt-navigate không kích hoạt chuyển trang -> click thẻ <a> ẩn trong ytd-app
    window.setTimeout(() => {
      const curVid = new URLSearchParams(window.location.search).get('v') || '';
      if (curVid === videoId) return;
      try {
        const host = document.querySelector('ytd-app') || document.body;
        if (host) {
          const a = document.createElement('a');
          a.href = url;
          a.className = 'yt-simple-endpoint';
          a.style.display = 'none';
          host.appendChild(a);
          a.click();
          a.remove();
          navigated = true;
        }
      } catch (_err) { /* ignore */ }
      if (!navigated) {
        window.location.href = url;
      }
    }, 90);
  });

  // Tua chính xác về mốc thời gian đã lưu khi mở lại video từ Recent Videos (kể cả khi YouTube tự ghi đè vị trí cũ!)
  window.addEventListener('yt-lg-ios-seek-video', (e) => {
    const detail = (e && e.detail) || {};
    const targetSec = Number(detail.timeSec);
    if (!Number.isFinite(targetSec) || targetSec < 0) return;
    try {
      const player = document.querySelector('#movie_player');
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(targetSec, true);
      }
    } catch (_err) { /* ignore */ }
    try {
      const v = document.querySelector('ytd-watch-flexy video.html5-main-video');
      if (v && Number.isFinite(v.duration) && v.duration > 0) {
        v.currentTime = Math.min(targetSec, Math.max(0, v.duration - 0.5));
      }
    } catch (_err) { /* ignore */ }
  });

  // Chạy ở pha capture TRƯỚC router của YouTube khi popstate kích hoạt!
  window.addEventListener('popstate', () => {
    try {
      const st = window.history && window.history.state;
      if (st && typeof st === 'object' && Number.isFinite(st.__ytLgHistIdx)) {
        currentHistIdx = st.__ytLgHistIdx;
      } else if (currentHistIdx > 0) {
        currentHistIdx -= 1;
      }
    } catch (_err) { /* ignore */ }

    if (isHomePath()) {
      lastHomeHistIdx = currentHistIdx;
      autoBackToHomeUntil = 0;
      autoBackHopsRemaining = 0;
      guardHomeBrowseDataProperty();
    } else if (autoBackToHomeUntil && Date.now() < autoBackToHomeUntil && autoBackHopsRemaining > 0) {
      // Dự phòng tuyệt đối: nếu popstate vô tình dừng lại ở một video trung gian -> nhảy lùi tiếp ngay lập tức!
      autoBackHopsRemaining -= 1;
      const moreSteps = (lastHomeHistIdx >= 0 && currentHistIdx > lastHomeHistIdx)
        ? (currentHistIdx - lastHomeHistIdx)
        : 1;
      if (moreSteps > 0) {
        window.setTimeout(() => {
          if (!isHomePath() && autoBackToHomeUntil && Date.now() < autoBackToHomeUntil) {
            try {
              window.history.go(-moreSteps);
            } catch (_err) {
              window.history.back();
            }
          }
        }, 0);
      }
    }
    syncHomeMetaAttrs();
  }, true);

  function extractBodyText(body) {
    if (!body) return '';
    if (typeof body === 'string') return body;
    try {
      if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
        return new TextDecoder().decode(body);
      }
      if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
        return body.toString();
      }
    } catch (_err) { /* ignore */ }
    return '';
  }

  function isFreshHomeFeedBody(bodyStr) {
    if (!bodyStr) return false;
    if (!/FEwhat_to_watch/i.test(bodyStr)) return false;
    // Luôn cho phép cuộn xuống tải thêm trang tiếp theo (continuation)
    if (/["']?continuation["']?\s*:/i.test(bodyStr)) return false;
    return true;
  }

  // TẮT VĨNH VIỄN tự động làm mới Trang chủ mỗi khi Trang chủ đã dựng sẵn
  // (CHỈ nhả khoá trong 5 giây khi người dùng chủ động bấm chip danh mục hoặc bấm Logo/Trang chủ lúc đang ở sẵn Trang chủ!)
  function shouldProtectHomeNow() {
    if (Date.now() < allowHomeRefreshUntil) return false;
    return hasRenderedHomeBrowse();
  }

  function notifyHomeRefreshBlocked() {
    try {
      const homeEl = getHomeBrowseElMain();
      if (isHomePath() && homeEl) {
        homeEl.removeAttribute('hidden');
        const wEl = document.querySelector('ytd-watch-flexy');
        if (wEl && !wEl.hidden) wEl.setAttribute('hidden', '');
      }
      const prog = document.querySelector('yt-page-navigation-progress');
      if (prog) prog.setAttribute('hidden', '');
      window.dispatchEvent(new CustomEvent('yt-lg-ios-home-refresh-blocked'));
    } catch (_err) { /* ignore */ }
  }

  // Lá chắn tầng Polymer: chặn yt-action reload danh sách đề xuất Trang chủ tự động!
  document.addEventListener('yt-action', (e) => {
    try {
      if (!shouldProtectHomeNow()) return;
      const d = e && e.detail;
      if (!d || typeof d !== 'object') return;
      const name = String(d.actionName || '');
      if (name === 'yt-reload-continuation-items-command' || name === 'yt-reload-section-list-action') {
        if (isHomePath()) {
          e.stopImmediatePropagation();
          e.preventDefault();
          notifyHomeRefreshBlocked();
        }
      } else if (name === 'yt-service-request') {
        const args = d.args || [];
        const raw = JSON.stringify(args[1] || args[0] || '');
        if (isFreshHomeFeedBody(raw)) {
          e.stopImmediatePropagation();
          e.preventDefault();
          notifyHomeRefreshBlocked();
        }
      }
    } catch (_err) { /* ignore */ }
  }, true);

  // Lá chắn tầng fetch: chặn FEwhat_to_watch tự động trên MỌI kiểu body (string, ArrayBuffer, Blob, Request)!
  if (typeof window.fetch === 'function' && !window.__kiraGlassHomeFetchHooked) {
    window.__kiraGlassHomeFetchHooked = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        if (shouldProtectHomeNow()) {
          const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          if (url && (url.includes('/youtubei/v1/browse') || url.includes('/browse_ajax'))) {
            const body = init && init.body;
            if (body) {
              if (typeof Blob !== 'undefined' && body instanceof Blob) {
                return body.text().then((bodyStr) => {
                  if (shouldProtectHomeNow() && isFreshHomeFeedBody(bodyStr)) {
                    notifyHomeRefreshBlocked();
                    throw new DOMException('KiraGlass disabled Home auto-refresh', 'AbortError');
                  }
                  return origFetch(input, init);
                }, () => origFetch(input, init));
              }
              const bodyStr = extractBodyText(body);
              if (isFreshHomeFeedBody(bodyStr)) {
                notifyHomeRefreshBlocked();
                return Promise.reject(new DOMException('KiraGlass disabled Home auto-refresh', 'AbortError'));
              }
            } else if (typeof Request !== 'undefined' && input instanceof Request) {
              const cloned = input.clone();
              return cloned.text().then((bodyStr) => {
                if (shouldProtectHomeNow() && isFreshHomeFeedBody(bodyStr)) {
                  notifyHomeRefreshBlocked();
                  throw new DOMException('KiraGlass disabled Home auto-refresh', 'AbortError');
                }
                return origFetch(input, init);
              }, () => origFetch(input, init));
            }
          }
        }
      } catch (_err) {
        // Fall through to native fetch
      }
      return origFetch(input, init);
    };
  }

  // Lá chắn tầng XMLHttpRequest: bắt cả string, ArrayBuffer & Blob!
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
          shouldProtectHomeNow() &&
          this.__ytLgUrl &&
          (this.__ytLgUrl.includes('/youtubei/v1/browse') || this.__ytLgUrl.includes('/browse_ajax'))
        ) {
          if (typeof Blob !== 'undefined' && body instanceof Blob) {
            const self = this;
            const args = arguments;
            body.text().then((bodyStr) => {
              if (shouldProtectHomeNow() && isFreshHomeFeedBody(bodyStr)) {
                notifyHomeRefreshBlocked();
                try { self.abort(); } catch (_e) { /* ignore */ }
                return;
              }
              origSend.apply(self, args);
            }, () => origSend.apply(self, args));
            return;
          }
          const bodyStr = extractBodyText(body);
          if (isFreshHomeFeedBody(bodyStr)) {
            notifyHomeRefreshBlocked();
            this.abort();
            return;
          }
        }
      } catch (_err) { /* ignore */ }
      return origSend.apply(this, arguments);
    };
  }
})();
