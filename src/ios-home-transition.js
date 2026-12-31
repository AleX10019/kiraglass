(() => {
  'use strict';

  // Chỉ chạy trên frame trang chính YouTube (không chạy trong iframe chat hay embed)
  if (window.self !== window.top) return;

  const { STORAGE_KEY, DEFAULT_SETTINGS, mergeSettings } = window.YTLiquidGlassConfig || {};
  const i18n = window.YTLiquidGlassI18n || null;
  if (!STORAGE_KEY || !mergeSettings) return;

  let settings = mergeSettings(DEFAULT_SETTINGS);
  let audioCtx = null;

  function t(key) {
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(settings.language || 'vi', key);
    }
    return key;
  }

  function playTransitionSfx(kind) {
    if (!settings.enabled || !settings.hapticSounds) return;
    const vol = Math.max(0.05, Math.min(1, Number(settings.hapticVolume) || 0.65));
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';

      if (kind === 'open') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(195, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
        filter.frequency.setValueAtTime(920, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (kind === 'grab') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.045);
        filter.frequency.setValueAtTime(1100, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04 * vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (kind === 'close') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(145, now + 0.15);
        filter.frequency.setValueAtTime(840, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.06 * vol, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (kind === 'land') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(92, now + 0.09);
        filter.frequency.setValueAtTime(480, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'cancel') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.08);
        filter.frequency.setValueAtTime(800, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.038 * vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (kind === 'switcherTick') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.038);
        filter.frequency.setValueAtTime(1400, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.048 * vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
      } else if (kind === 'peelTick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(175, now + 0.035);
        filter.frequency.setValueAtTime(700, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.03 * vol, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.048);
      } else if (kind === 'dismissCard') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(290, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.11);
        filter.frequency.setValueAtTime(1350, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.05 * vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      }
    } catch (_err) {
      // Ignore Web Audio restriction errors
    }
  }

  const RECENT_STORAGE_KEY = 'ytLgIosRecentVideosV1';
  const MAX_RECENT_VIDEOS = 20;

  function formatTimeSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    const ss = String(rem).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function loadRecentVideosFromSession() {
    try {
      const raw = window.sessionStorage.getItem(RECENT_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((it) => it && typeof it.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(it.videoId))
        .slice(-MAX_RECENT_VIDEOS)
        .map((it) => ({
          videoId: it.videoId,
          title: typeof it.title === 'string' ? it.title : '',
          channel: typeof it.channel === 'string' ? it.channel : '',
          thumbSrc: typeof it.thumbSrc === 'string' && it.thumbSrc
            ? it.thumbSrc
            : `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`,
          timeSec: Math.max(0, Number(it.timeSec) || 0),
          durationSec: Math.max(0, Number(it.durationSec) || 0),
          updatedAt: Number(it.updatedAt) || Date.now()
        }));
    } catch (_err) {
      return [];
    }
  }

  function saveRecentVideosToSession(list) {
    try {
      window.sessionStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(-MAX_RECENT_VIDEOS)));
    } catch (_err) { /* ignore */ }
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function extractVideoId(href) {
    if (!href) return '';
    try {
      const u = new URL(href, window.location.origin);
      if (u.pathname === '/watch') {
        return u.searchParams.get('v') || '';
      }
    } catch (_err) {
      // ignore
    }
    return '';
  }

  function isWatchUrl() {
    return window.location.pathname === '/watch' && Boolean(new URLSearchParams(window.location.search).get('v'));
  }

  function isHomeUrl() {
    return window.location.pathname === '/' || window.location.pathname === '';
  }

  function getHomeBrowseEl() {
    const nodes = document.querySelectorAll('ytd-browse[page-subtype="home"]');
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i] && nodes[i].isConnected) return nodes[i];
    }
    return null;
  }

  function getWatchFlexyEl() {
    const el = document.querySelector('ytd-watch-flexy');
    return el && el.isConnected ? el : null;
  }

  function isWatchVisible(watchEl) {
    if (!watchEl || !watchEl.isConnected || watchEl.hidden) return false;
    const cs = window.getComputedStyle(watchEl);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function findThumbContainer(cardEl) {
    if (!cardEl) return null;
    // Ưu tiên khối bọc ngoài đầy đủ (gồm cả thẻ Danh sách kết hợp / Mix) để ẩn trọn vẹn không bị nhân đôi ảnh bìa!
    const cand = cardEl.querySelector(
      'yt-collection-thumbnail-view-model, .yt-lockup-view-model__content-image, ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail, #thumbnail'
    );
    if (cand && cand.offsetWidth >= 60 && cand.offsetHeight >= 35) return cand;
    const img = cardEl.querySelector('img');
    if (img && img.offsetWidth >= 60 && img.offsetHeight >= 35) return img;
    return cardEl;
  }

  function getThumbImgSrc(cardEl, videoId) {
    if (cardEl) {
      const imgs = cardEl.querySelectorAll('img');
      for (let i = 0; i < imgs.length; i++) {
        const src = imgs[i].currentSrc || imgs[i].src || '';
        if (src && !src.startsWith('data:') && imgs[i].naturalWidth >= 120) {
          return src;
        }
      }
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    }
    return '';
  }

  // Tìm lại đúng thẻ thumbnail trên Trang chủ theo videoId (dùng khi vuốt về Trang chủ!)
  function findHomeThumbByVideoId(homeEl, videoId) {
    if (!homeEl || !videoId) return null;
    const links = homeEl.querySelectorAll(`a[href*="/watch?v=${CSS.escape(videoId)}"]`);
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const card = link.closest('ytd-rich-item-renderer, ytd-rich-grid-media, yt-lockup-view-model, ytd-video-renderer, ytd-grid-video-renderer');
      const thumb = findThumbContainer(card || link);
      if (thumb) {
        const r = thumb.getBoundingClientRect();
        if (r.width >= 60 && r.height >= 35) {
          return { card: card || thumb, thumb };
        }
      }
    }
    return null;
  }

  // WWDC Spring step: 2nd-order harmonic oscillator with sub-stepping (framerate-independent 60/120/144/240Hz!)
  function stepSpringScalar(val, vel, target, response, dampingRatio, dt) {
    const omega = (2 * Math.PI) / Math.max(0.08, response);
    const k = omega * omega;
    const c = 2 * dampingRatio * omega;
    let x = val;
    let v = vel;
    const steps = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const acc = -k * (x - target) - c * v;
      v += acc * h;
      x += v * h;
    }
    return { val: x, vel: v };
  }

  class IosHomeTransitionController {
    constructor() {
      this.state = 'idle'; // 'idle' | 'opening' | 'dragging' | 'closing' | 'canceling'
      this.rafId = 0;
      this.lastMs = 0;
      this.stateStartMs = 0;

      // Home screen memory (KHÔNG reload trang chủ khi vuốt về!)
      this.cameFromHome = false;
      this.watchDepth = 0;          // đếm chính xác mọi bước pushState kể từ Trang chủ (kể cả autoplay / click sidebar!)
      this.lastTrackedWatchUrl = '';
      this.lastPopStateMs = 0;
      this.savedHomeScrollY = 0;
      this.savedWatchScrollY = 0;   // giữ nguyên vị trí cuộn bình luận của trang Watch khi nắm thanh Home vuốt về!
      this.savedHomeLeft = 72;      // giữ đúng tọa độ X gốc của ytd-browse (72px mini-guide hoặc 240px guide) để không xô lệch!
      this.savedHomeWidth = 0;      // giữ đúng bề rộng pixel gốc của ytd-browse (tránh chênh 17px scrollbar & đổi width khi ẩn guide!)
      this.savedHomeTop = 56;
      this.savedHomeGuideKind = 'mini'; // 'full' | 'mini' | 'none' -> nhớ loại thanh trái trên Trang chủ để trượt ra/vào bằng WWDC Spring!
      this.guideSpring = {
        pos: 1,       // 1 = hiện đủ (0%), 0 = ẩn gọn ngoài mép trái (-100%)
        vel: 0,       // vận tốc liên tục -> đảo chiều giữa không trung cực mượt không khựng!
        target: 1,
        mode: 'none', // 'none' | 'transition' | 'drawer'
        rafId: 0,
        lastMs: 0,
        el: null,
        scrimEl: null
      };
      this.guideDrawerObserver = null;
      this.tickGuideSpring = this.tickGuideSpring.bind(this);
      this.homeBrowseEl = null;
      this.pendingHomeLaunch = null; // ghi nhận ngay lúc pointerdown (bắt cả #inline-preview-player khi đang hover!)
      this.watchReadySinceMs = 0;   // mốc thời điểm ytd-watch-flexy thật sự hiện xong -> cross-fade màng thumbnail không bao giờ nháy về Home!
      this.sourceVideoId = '';
      this.sourceThumbEl = null;
      this.sourceCardEl = null;
      this.sourceThumbSrc = '';
      this.originRect = null;       // { cx, cy, w, h }
      // Lưu cố định thẻ video gốc đã mở từ Trang chủ -> kể cả bấm sang nhiều video đề xuất bên cạnh, vuốt về vẫn đáp đúng vị trí thẻ gốc!
      this.launchHomeVideoId = '';
      this.launchHomeThumbEl = null;
      this.launchHomeCardEl = null;
      this.launchHomeThumbSrc = '';
      this.launchHomeOriginRect = null;
      this.lockHomeScrollUntil = 0;
      this.cachedPlayerRect = null; // { cx, cy, w, h, vw, vh } — vị trí thật của khung #movie_player trên trang Watch!

      // Live continuous spring state (100% interruptible non-linear + iOS 27 Genie Bend!)
      this.cur = {
        cx: 0, cy: 0, w: 0, h: 0,
        vcx: 0, vcy: 0, vw: 0, vh: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        skX: 0, skY: 0,
        vskX: 0, vskY: 0,
        homeBlur: 0, homeScale: 1,
        veilOpacity: 0
      };
      this.target = {
        cx: 0, cy: 0, w: 0, h: 0,
        rx: 0, ry: 0, rz: 0,
        skX: 0, skY: 0
      };
      // Spring riêng cho màng thumbnail lúc mở -> bay cắm thẳng vào đúng khung video player (không tràn ra cột đề xuất!)
      this.vCur = { cx: 0, cy: 0, w: 0, h: 0, vcx: 0, vcy: 0, vw: 0, vh: 0 };
      this.vTarget = { cx: 0, cy: 0, w: 0, h: 0 };

      // Drag gesture state on Home Indicator
      this.drag = null;
      this.closeNavFired = false;
      this.pendingBackOnceWatchLoads = false; // tránh gọi history.go(-1) khi URL vẫn đang ở / lúc spam Backspace cực nhanh!
      this.pendingBackExpiresMs = 0;
      this.pendingHomeHandoff = false;        // giữ nền Home + veil trong ~50-200ms sau khi đóng xong để history.go(-steps) chuyển URL 0 nháy!
      this.homeHandoffTimer = 0;
      this.openingReuseLiveWatch = false;     // khi đang đóng dở mà bấm lại đúng video đó -> đảo chiều trực tiếp trên Watch đang có (0ms SPA!)
      this.closeFromUnreadyOpen = false;
      this.watchEl = null;

      // Recent Videos (iOS App Switcher) + lưu chính xác mốc thời gian từng video khi chuyển đề xuất!
      this.recentVideos = loadRecentVideosFromSession();
      this.pendingResumeSeek = null;          // { videoId, timeSec, applied, rechecked, expiresMs }
      this.switcherLayerEl = null;
      this.liveSwitcherHitEl = null;          // hộp tương tác trong suốt + tiêu đề nằm trên ytd-watch-flexy đang chạy sống!
      this.dragPeekCards = [];                // các thẻ video gần đây đang thu vào phía sau khi nắm giữ thanh Home
      this.switcherCards = [];                // toàn bộ thẻ trong chế độ App Switcher tương tác
      this.switcherScroll = 0;
      this.switcherTargetScroll = 0;
      this.switcherScrollVel = 0;
      this.switcherDrag = null;               // kéo ngang lướt thẻ HOẶC kéo dọc lên trên để xoá 1 thẻ!
      this.switcherHomeDrag = null;           // vuốt 1 lần thanh Home đáy trong Recent -> bay thẻ chính giữa về đúng chỗ cũ trên Trang chủ!
      this.homeDrag = null;                   // nắm thanh điều hướng ngay trên Trang chủ -> mở Recent Videos nếu có, hoặc căng lò xo tự buông ra nếu trống!
      this.homeSpring = { scale: 1, vScale: 0, ty: 0, vTy: 0, blur: 0 };
      this.switcherOpenedFromHome = false;
      this.activeVideoDismissedInSwitcher = false;
      this.progressSaveTimer = 0;

      // 3D Depth Wind Particles nền sau Recent Videos (tự đổi hướng gió mượt theo hướng kéo/lăn chuột/vuốt xoá thẻ!)
      this.particleCanvas = null;
      this.particleCtx = null;
      this.particleSprites = null;
      this.particles = [];
      this.particleOpacity = 0;
      this.particleWindX = 0;
      this.particleWindY = 0;
      this.particleTime = 0;
      this.particleLastW = 0;
      this.particleLastH = 0;
      this.particleLastScroll = 0;

      // Miniplayer PiP Handoff (vuốt về nhảy vào Miniplayer nếu video hỗ trợ -> đóng Miniplayer mới bay về thumbnail Home!)
      this.closingToMiniplayer = false;
      this.cachedMiniplayerRect = null;
      this.miniplayerActive = false;
      this.miniplayerVideoId = '';
      this.miniplayerThumbSrc = '';
      this.miniplayerHomeThumbEl = null;
      this.miniplayerObserver = null;
      this.miniplayerCloseTriggeredMs = 0;

      // DOM overlays
      this.scrimEl = null;
      this.openFrameEl = null;
      this.veilEl = null;
      this.veilImg = null;
      this.indicatorWrap = null;
      this.indicatorPill = null;
      this.indicatorTip = null;
      this.openNormX = 0;
      this.openNormY = 0;
      this.closeNormX = 0;
      this.closeNormY = 0;
      this.measuredLivePlayer = false;
      this.lastHomeScale = 1;
      this.awaitHomeTimer = 0;

      this.tick = this.tick.bind(this);
      this.onDocumentPointerDown = this.onDocumentPointerDown.bind(this);
      this.onDocumentClick = this.onDocumentClick.bind(this);
      this.onNavigateStart = this.onNavigateStart.bind(this);
      this.onNavigateFinish = this.onNavigateFinish.bind(this);
      this.onPopState = this.onPopState.bind(this);
      this.onHomeRefreshBlocked = this.onHomeRefreshBlocked.bind(this);
      this.onFullscreenChange = this.onFullscreenChange.bind(this);
      this.onIndicatorPointerDown = this.onIndicatorPointerDown.bind(this);
      this.onWindowPointerMove = this.onWindowPointerMove.bind(this);
      this.onWindowPointerUp = this.onWindowPointerUp.bind(this);
      this.onKeyDown = this.onKeyDown.bind(this);
      this.onWindowScrollGuard = this.onWindowScrollGuard.bind(this);
      this.onUserScrollIntent = this.onUserScrollIntent.bind(this);
      this.onSwitcherPointerDown = this.onSwitcherPointerDown.bind(this);
      this.onSwitcherWheel = this.onSwitcherWheel.bind(this);
      this.onMediaEventForResume = this.onMediaEventForResume.bind(this);

      this.init();
    }

    init() {
      this.ensureOverlayElements();
      document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
      document.addEventListener('click', this.onDocumentClick, true);
      window.addEventListener('yt-navigate-start', this.onNavigateStart);
      window.addEventListener('yt-navigate-finish', this.onNavigateFinish);
      window.addEventListener('popstate', this.onPopState);
      window.addEventListener('yt-lg-ios-home-refresh-blocked', this.onHomeRefreshBlocked);
      document.addEventListener('fullscreenchange', this.onFullscreenChange);
      window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
      window.addEventListener('pointerup', this.onWindowPointerUp, { passive: true });
      window.addEventListener('pointercancel', this.onWindowPointerUp, { passive: true });
      document.addEventListener('keydown', this.onKeyDown, true);
      window.addEventListener('scroll', this.onWindowScrollGuard, { passive: true });
      window.addEventListener('wheel', this.onUserScrollIntent, { passive: true });
      document.addEventListener('loadedmetadata', this.onMediaEventForResume, true);
      document.addEventListener('canplay', this.onMediaEventForResume, true);
      document.addEventListener('playing', this.onMediaEventForResume, true);
      // Tự động cập nhật mốc thời gian video đang xem mỗi ~900ms + đồng bộ trạng thái Miniplayer & thanh trái!
      this.progressSaveTimer = window.setInterval(() => {
        if (this.state === 'idle' && isWatchUrl()) {
          this.saveCurrentVideoProgress({ promoteToNewest: false });
        }
        this.syncMiniplayerObserver();
        this.syncGuideDrawerObserver();
      }, 900);
      this.syncMiniplayerObserver();
      this.syncGuideDrawerObserver();
      if (isWatchUrl()) {
        this.saveCurrentVideoProgress({ promoteToNewest: true });
      }
      this.syncIndicatorVisibility();
    }

    /* -----------------------------------------------------------------------
       Miniplayer PiP: phát hiện hỗ trợ, gắn khung "Mini-Player" trên Home & bay về khi đóng Miniplayer!
       ----------------------------------------------------------------------- */
    canEnterMiniplayer() {
      if (!isWatchUrl() || this.closeFromUnreadyOpen) return false;
      const miniBtn = document.querySelector('#movie_player .ytp-miniplayer-button');
      if (!miniBtn || miniBtn.disabled || miniBtn.hidden) return false;
      const cs = window.getComputedStyle(miniBtn);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    }

    measureLiveMiniplayerRect() {
      const miniEl = document.querySelector('ytd-miniplayer[active], ytd-miniplayer.active');
      if (!miniEl || !miniEl.isConnected) return null;
      const box = miniEl.querySelector('.miniplayer, #card, #player-container') || miniEl;
      const r = box.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 120) {
        const res = {
          cx: r.left + r.width * 0.5,
          cy: r.top + r.height * 0.5,
          w: r.width,
          h: r.height,
          vw: this.getViewportW(),
          vh: window.innerHeight
        };
        this.cachedMiniplayerRect = res;
        return res;
      }
      return null;
    }

    computeMiniplayerTargetRect() {
      const vw = this.getViewportW();
      const vh = window.innerHeight;
      const live = this.measureLiveMiniplayerRect();
      if (live) return live;
      if (this.cachedMiniplayerRect && Math.abs(this.cachedMiniplayerRect.vw - vw) < 24 && Math.abs(this.cachedMiniplayerRect.vh - vh) < 24) {
        return this.cachedMiniplayerRect;
      }
      // Vị trí gốc góc dưới-phải của YouTube Desktop Miniplayer (400×293px cách lề phải/đáy 24px)
      const w = clamp(Math.round(vw * 0.22), 340, 400);
      const h = Math.round(w * (9 / 16)) + 68;
      return {
        cx: vw - 24 - w * 0.5,
        cy: vh - 24 - h * 0.5,
        w,
        h,
        vw,
        vh
      };
    }

    attachMiniplayerPlaceholder(thumbEl, videoId, thumbSrc) {
      this.clearMiniplayerPlaceholder();
      this.miniplayerActive = true;
      this.miniplayerVideoId = videoId || '';
      this.miniplayerThumbSrc = thumbSrc || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');
      this.miniplayerHomeThumbEl = thumbEl && thumbEl.isConnected ? thumbEl : null;

      if (this.miniplayerHomeThumbEl) {
        this.miniplayerHomeThumbEl.classList.remove('yt-lg-ios-source-hidden');
        this.miniplayerHomeThumbEl.classList.add('yt-lg-ios-thumb-in-miniplayer');
        const slot = document.createElement('div');
        slot.className = 'yt-lg-ios-miniplayer-slot';
        slot.setAttribute('aria-hidden', 'true');
        slot.innerHTML =
          '<svg class="yt-lg-ios-miniplayer-slot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="2.5" y="4" width="19" height="15" rx="2.5"></rect>' +
          '<rect x="11.5" y="10.5" width="7.5" height="5.5" rx="1.2" fill="currentColor" stroke="none"></rect>' +
          '</svg>' +
          '<span class="yt-lg-ios-miniplayer-slot-label">Mini-Player</span>';
        this.miniplayerHomeThumbEl.appendChild(slot);
      }
    }

    clearMiniplayerPlaceholder() {
      this.miniplayerActive = false;
      const oldSlots = document.querySelectorAll('.yt-lg-ios-miniplayer-slot');
      for (let i = 0; i < oldSlots.length; i++) {
        oldSlots[i].remove();
      }
      const oldThumbs = document.querySelectorAll('.yt-lg-ios-thumb-in-miniplayer');
      for (let i = 0; i < oldThumbs.length; i++) {
        oldThumbs[i].classList.remove('yt-lg-ios-thumb-in-miniplayer');
      }
      this.miniplayerHomeThumbEl = null;
    }

    syncMiniplayerObserver() {
      const miniEl = document.querySelector('ytd-miniplayer');
      if (!miniEl) return;
      if (miniEl.hasAttribute('active')) {
        this.measureLiveMiniplayerRect();
      }
      if (this.miniplayerObserver && this.miniplayerObserver.__target === miniEl) return;
      if (this.miniplayerObserver) {
        try { this.miniplayerObserver.disconnect(); } catch (_err) { /* ignore */ }
      }
      const obs = new MutationObserver(() => {
        const isActiveNow = miniEl.hasAttribute('active');
        if (isActiveNow) {
          this.measureLiveMiniplayerRect();
        } else if (this.miniplayerActive) {
          // Miniplayer vừa tắt! Nếu đang ở Trang chủ và chưa chạy hoạt ảnh bay về từ click X -> kích hoạt bay về ngay!
          if (isHomeUrl() && this.state === 'idle' && (performance.now() - this.miniplayerCloseTriggeredMs) > 400) {
            this.beginMiniplayerCloseToHome(this.cachedMiniplayerRect);
          } else if (!isHomeUrl()) {
            this.clearMiniplayerPlaceholder();
          }
        }
      });
      obs.__target = miniEl;
      obs.observe(miniEl, { attributes: true, attributeFilter: ['active'] });
      this.miniplayerObserver = obs;
    }

    beginMiniplayerCloseToHome(startRect) {
      if (!this.miniplayerActive) return;
      this.miniplayerCloseTriggeredMs = performance.now();
      this.ensureOverlayElements();

      const vw = this.getViewportW();
      const vh = window.innerHeight;
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, vh - topH);
      const sheetCy = topH + sheetH * 0.5;

      const sr = startRect || this.cachedMiniplayerRect || this.computeMiniplayerTargetRect();
      const startW = sr.w || 380;
      const startH = Math.round(startW * (9 / 16));
      const startCx = sr.cx;
      const startCy = sr.cy - Math.max(0, (sr.h - startH) * 0.35);

      // Tìm thẻ thumbnail đích đang mang nhãn "Mini-Player" trên Trang chủ
      const homeEl = getHomeBrowseEl();
      let destThumb = this.miniplayerHomeThumbEl && this.miniplayerHomeThumbEl.isConnected
        ? this.miniplayerHomeThumbEl
        : null;
      if (!destThumb && homeEl && this.miniplayerVideoId) {
        const found = findHomeThumbByVideoId(homeEl, this.miniplayerVideoId);
        if (found) destThumb = found.thumb;
      }

      let destRect = null;
      let destVisible = false;
      if (destThumb) {
        const r = destThumb.getBoundingClientRect();
        if (r.width >= 60 && r.height >= 35 && r.bottom > 0 && r.top < vh) {
          destRect = {
            cx: r.left + r.width * 0.5,
            cy: r.top + r.height * 0.5,
            w: r.width,
            h: r.height
          };
          destVisible = true;
        }
      }

      if (!destVisible) {
        // Nếu người dùng đã cuộn xa khỏi vị trí thẻ cũ -> dọn sạch nhãn Mini-Player ngay
        this.clearMiniplayerPlaceholder();
        return;
      }

      this.state = 'miniplayer-closing';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.cur.cx = startCx;
      this.cur.cy = startCy;
      this.cur.w = startW;
      this.cur.h = startH;
      this.cur.vcx = (destRect.cx - startCx) * 1.1;
      this.cur.vcy = (destRect.cy - startCy) * 1.1;
      this.cur.vw = 0;
      this.cur.vh = 0;
      this.cur.rx = 0;
      this.cur.ry = 0;
      this.cur.rz = 0;
      this.cur.skX = 0;
      this.cur.skY = 0;
      this.cur.vrx = 0;
      this.cur.vskX = 0;
      this.cur.veilOpacity = 1;

      this.target.cx = destRect.cx;
      this.target.cy = destRect.cy;
      this.target.w = destRect.w;
      this.target.h = destRect.h;
      this.target.rx = 0;
      this.target.skX = 0;

      this.closeNormX = clamp((destRect.cx - vw * 0.5) / Math.max(1, vw * 0.5), -1, 1);
      this.closeNormY = clamp((destRect.cy - sheetCy) / Math.max(1, sheetH * 0.5), -1, 1);

      if (this.veilImg) {
        this.veilImg.src = this.miniplayerThumbSrc || (this.miniplayerVideoId ? `https://i.ytimg.com/vi/${this.miniplayerVideoId}/hqdefault.jpg` : '');
      }
      if (this.veilEl) {
        this.veilEl.classList.add('is-active');
      }

      playTransitionSfx('close');
      this.startLoop();
    }

    /* -----------------------------------------------------------------------
       Quản lý ngăn xếp Recent Videos & tự động lưu / khôi phục mốc thời gian
       ----------------------------------------------------------------------- */
    readActiveWatchMeta(explicitVid = '') {
      const vid = explicitVid || (isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || '') : '');
      if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) return null;
      const titleEl = document.querySelector('ytd-watch-metadata h1 yt-formatted-string, ytd-watch-metadata h1, #title h1 yt-formatted-string');
      let title = titleEl ? String(titleEl.textContent || '').trim() : '';
      if (!title) {
        title = String(document.title || '').replace(/\s*-\s*YouTube\s*$/i, '').trim();
      }
      const chEl = document.querySelector('ytd-watch-metadata ytd-channel-name #text a, ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a');
      const channel = chEl ? String(chEl.textContent || '').trim() : '';
      const vEl = document.querySelector('ytd-watch-flexy video.html5-main-video');
      let timeSec = -1;
      let durationSec = 0;
      if (vEl && vEl.readyState >= 1) {
        if (Number.isFinite(vEl.currentTime) && vEl.currentTime >= 0) {
          timeSec = vEl.currentTime;
        }
        if (Number.isFinite(vEl.duration) && vEl.duration > 0) {
          durationSec = vEl.duration;
        }
      }
      return {
        videoId: vid,
        title,
        channel,
        thumbSrc: `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`,
        fallbackThumbSrc: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        timeSec,
        durationSec
      };
    }

    saveCurrentVideoProgress({ promoteToNewest = false, explicitVid = '' } = {}) {
      const meta = this.readActiveWatchMeta(explicitVid);
      if (!meta) return null;
      const idx = this.recentVideos.findIndex((it) => it.videoId === meta.videoId);
      const existing = idx >= 0 ? this.recentVideos[idx] : null;
      const waitingResumeSameVid = Boolean(
        this.pendingResumeSeek &&
        !this.pendingResumeSeek.applied &&
        this.pendingResumeSeek.videoId === meta.videoId &&
        performance.now() < this.pendingResumeSeek.expiresMs
      );
      const nextTimeSec = waitingResumeSameVid
        ? (existing ? existing.timeSec : this.pendingResumeSeek.timeSec)
        : (meta.timeSec >= 0 ? meta.timeSec : (existing ? existing.timeSec : 0));
      const nextDurSec = meta.durationSec > 0 ? meta.durationSec : (existing ? existing.durationSec : 0);
      const entry = {
        videoId: meta.videoId,
        title: meta.title || (existing && existing.title) || meta.videoId,
        channel: meta.channel || (existing && existing.channel) || '',
        thumbSrc: (existing && existing.thumbSrc) || meta.thumbSrc,
        timeSec: nextTimeSec,
        durationSec: nextDurSec,
        updatedAt: Date.now()
      };
      if (idx >= 0) {
        if (promoteToNewest && idx !== this.recentVideos.length - 1) {
          this.recentVideos.splice(idx, 1);
          this.recentVideos.push(entry);
        } else {
          this.recentVideos[idx] = entry;
        }
      } else {
        this.recentVideos.push(entry);
        if (this.recentVideos.length > MAX_RECENT_VIDEOS) {
          this.recentVideos.splice(0, this.recentVideos.length - MAX_RECENT_VIDEOS);
        }
      }
      saveRecentVideosToSession(this.recentVideos);
      return entry;
    }

    onMediaEventForResume(e) {
      if (!this.pendingResumeSeek) return;
      const target = e && e.target;
      if (!target || target.tagName !== 'VIDEO' || !target.classList.contains('html5-main-video')) return;
      this.applyPendingResumeSeekIfReady();
    }

    applyPendingResumeSeekIfReady() {
      const req = this.pendingResumeSeek;
      if (!req) return;
      if (performance.now() > req.expiresMs) {
        this.pendingResumeSeek = null;
        return;
      }
      if (!isWatchUrl()) return;
      const curVid = new URLSearchParams(window.location.search).get('v') || '';
      if (curVid !== req.videoId) return;
      const vEl = document.querySelector('ytd-watch-flexy video.html5-main-video');
      if (!vEl || vEl.readyState < 1) return;
      const targetSec = Math.max(0, Number(req.timeSec) || 0);
      if (targetSec < 0.8) {
        this.pendingResumeSeek = null;
        return;
      }
      if (!req.applied) {
        req.applied = true;
        if (Math.abs((vEl.currentTime || 0) - targetSec) > 1.2) {
          try {
            window.dispatchEvent(new CustomEvent('yt-lg-ios-seek-video', {
              detail: { videoId: req.videoId, timeSec: targetSec }
            }));
          } catch (_err) { /* ignore */ }
        }
        // Xác nhận lại sau 380ms phòng trường hợp bộ nhớ tự động của YouTube kéo lại về 0
        window.setTimeout(() => {
          const stillReq = this.pendingResumeSeek;
          if (!stillReq || stillReq.videoId !== req.videoId) return;
          const vNow = document.querySelector('ytd-watch-flexy video.html5-main-video');
          if (vNow && Math.abs((vNow.currentTime || 0) - targetSec) > 2.2) {
            try {
              window.dispatchEvent(new CustomEvent('yt-lg-ios-seek-video', {
                detail: { videoId: req.videoId, timeSec: targetSec }
              }));
            } catch (_err) { /* ignore */ }
          }
          this.pendingResumeSeek = null;
        }, 380);
      }
    }

    buildSwitcherCardDom(entry) {
      const wrap = document.createElement('div');
      wrap.className = 'yt-lg-ios-sw-card-wrap';
      wrap.dataset.vid = entry.videoId;

      // Chỉ tiêu đề video ở phía trên thẻ (KHÔNG thêm icon theo đúng yêu cầu!)
      const header = document.createElement('div');
      header.className = 'yt-lg-ios-sw-header';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'yt-lg-ios-sw-title';
      titleSpan.textContent = entry.title || entry.videoId;
      header.appendChild(titleSpan);

      const card = document.createElement('div');
      card.className = 'yt-lg-ios-sw-card';

      const thumbBox = document.createElement('div');
      thumbBox.className = 'yt-lg-ios-sw-thumb-box';
      const img = document.createElement('img');
      img.className = 'yt-lg-ios-sw-thumb-img';
      img.alt = '';
      img.draggable = false;
      img.src = entry.thumbSrc || `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
      img.addEventListener('error', () => {
        const fallback = `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
        if (img.src !== fallback) {
          img.src = fallback;
          entry.thumbSrc = fallback;
        }
      }, { once: true });
      thumbBox.appendChild(img);

      if (entry.timeSec >= 1 || entry.durationSec > 0) {
        const timePill = document.createElement('div');
        timePill.className = 'yt-lg-ios-sw-time-pill';
        timePill.textContent = entry.durationSec > 0
          ? `${formatTimeSec(entry.timeSec)} / ${formatTimeSec(entry.durationSec)}`
          : formatTimeSec(entry.timeSec);
        thumbBox.appendChild(timePill);
      }

      const pct = entry.durationSec > 0
        ? clamp((entry.timeSec / entry.durationSec) * 100, 0, 100)
        : 0;
      const track = document.createElement('div');
      track.className = 'yt-lg-ios-sw-progress-track';
      const fill = document.createElement('div');
      fill.className = 'yt-lg-ios-sw-progress-fill';
      fill.style.width = `${pct.toFixed(1)}%`;
      track.appendChild(fill);
      thumbBox.appendChild(track);

      const body = document.createElement('div');
      body.className = 'yt-lg-ios-sw-body';
      const cTitle = document.createElement('div');
      cTitle.className = 'yt-lg-ios-sw-card-title';
      cTitle.textContent = entry.title || entry.videoId;
      const cChan = document.createElement('div');
      cChan.className = 'yt-lg-ios-sw-card-channel';
      cChan.textContent = entry.channel || 'YouTube';
      body.append(cTitle, cChan);

      card.append(thumbBox, body);
      wrap.append(header, card);
      return wrap;
    }

    clearSwitcherLayer() {
      this.dragPeekCards = [];
      this.switcherCards = [];
      this.switcherDrag = null;
      this.switcherHomeDrag = null;
      this.particleOpacity = 0;
      this.particleWindX = 0;
      this.particleWindY = 0;
      if (this.particleCanvas) {
        this.particleCanvas.classList.remove('is-active');
        this.particleCanvas.style.opacity = '0';
        if (this.particleCtx && this.particleLastW > 0 && this.particleLastH > 0) {
          this.particleCtx.clearRect(0, 0, this.particleLastW, this.particleLastH);
        }
      }
      if (this.switcherLayerEl) {
        this.switcherLayerEl.classList.remove('is-active', 'is-interactive', 'is-panning');
        this.switcherLayerEl.textContent = '';
      }
      if (this.liveSwitcherHitEl) {
        this.liveSwitcherHitEl.classList.remove('is-active', 'is-dismissing', 'is-panning');
        this.liveSwitcherHitEl.style.transform = '';
        this.liveSwitcherHitEl.style.opacity = '0';
        this.liveSwitcherHitEl.textContent = '';
      }
      document.documentElement.classList.remove('yt-lg-ios-switcher-open', 'yt-lg-ios-switcher-live-dismissed');
    }

    /* -----------------------------------------------------------------------
       Hệ thống hạt chiều sâu 3D có hướng gió động theo hướng kéo Recent Videos
       (dùng bokeh sprite vẽ sẵn -> < 0.4ms/frame, 144fps mượt mà!)
       ----------------------------------------------------------------------- */
    ensureParticleSprites() {
      if (this.particleSprites) return this.particleSprites;
      const palettes = [
        // 0: Trắng sao tinh khiết (tầm xa & trung)
        ['rgba(255,255,255,0.95)', 'rgba(230,242,255,0.42)', 'rgba(200,225,255,0)'],
        // 1: Ánh kính xanh lam băng (Liquid Glass tint)
        ['rgba(220,242,255,0.92)', 'rgba(130,200,255,0.36)', 'rgba(90,170,255,0)'],
        // 2: Bokeh ngọc trai mềm (cận cảnh DoF 3D)
        ['rgba(255,248,238,0.82)', 'rgba(255,232,214,0.28)', 'rgba(255,220,195,0)']
      ];
      this.particleSprites = palettes.map((stops) => {
        const size = 64;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (ctx) {
          const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
          g.addColorStop(0, stops[0]);
          g.addColorStop(0.32, stops[1]);
          g.addColorStop(1, stops[2]);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, size, size);
        }
        return c;
      });
      return this.particleSprites;
    }

    initParticlesField(vw, vh) {
      this.ensureParticleSprites();
      if (this.particles.length > 0) return;
      const count = 72;
      for (let i = 0; i < count; i++) {
        // Phân bố chiều sâu 3D (z: 0.16 xa tít -> 1.00 cận cảnh bokeh lớn)
        const u = (i + Math.random()) / count;
        const z = 0.16 + Math.pow(u, 1.35) * 0.84;
        const spriteIdx = z > 0.78 ? (Math.random() < 0.55 ? 2 : 1) : (Math.random() < 0.42 ? 1 : 0);
        this.particles.push({
          x: Math.random() * vw,
          y: Math.random() * vh,
          z,
          baseR: 1.6 + Math.pow(z, 1.9) * 11.5,
          baseAlpha: 0.16 + Math.pow(z, 0.85) * 0.46,
          phase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.9 + Math.random() * 1.6,
          driftAngle: Math.random() * Math.PI * 2,
          driftAmp: 6 + z * 16,
          spriteIdx
        });
      }
    }

    stepAndRenderParticles(dt, vw, vh, targetOpacity, targetWindX, targetWindY) {
      if (!this.particleCanvas || !this.particleCtx) return;
      const opK = 1 - Math.exp(-(targetOpacity > this.particleOpacity ? 10 : 14) * dt);
      this.particleOpacity += (targetOpacity - this.particleOpacity) * opK;

      if (this.particleOpacity < 0.008 && targetOpacity < 0.01) {
        this.particleCanvas.classList.remove('is-active');
        this.particleCanvas.style.opacity = '0';
        return;
      }

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(vw * dpr));
      const ch = Math.max(1, Math.round(vh * dpr));
      if (this.particleLastW !== cw || this.particleLastH !== ch) {
        this.particleCanvas.width = cw;
        this.particleCanvas.height = ch;
        this.particleLastW = cw;
        this.particleLastH = ch;
      }

      this.initParticlesField(vw, vh);
      this.particleCanvas.classList.add('is-active');
      this.particleCanvas.style.opacity = clamp(this.particleOpacity, 0, 1).toFixed(3);

      // Lọc gió khí động học: bắt hướng kéo nhanh mượt, thả tay thì lướt trớn gió tan dần êm ái!
      const accelX = Math.abs(targetWindX) > Math.abs(this.particleWindX);
      const accelY = Math.abs(targetWindY) > Math.abs(this.particleWindY);
      const kx = 1 - Math.exp(-(accelX ? 11.5 : 3.6) * dt);
      const ky = 1 - Math.exp(-(accelY ? 11.5 : 3.8) * dt);
      this.particleWindX += (clamp(targetWindX, -2200, 2200) - this.particleWindX) * kx;
      this.particleWindY += (clamp(targetWindY, -1600, 1600) - this.particleWindY) * ky;
      this.particleTime += dt;

      const ctx = this.particleCtx;
      const sprites = this.particleSprites;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = 'lighter';

      const pad = 44;
      const spanW = vw + pad * 2;
      const spanH = vh + pad * 2;
      const t = this.particleTime;
      const wx = this.particleWindX;
      const wy = this.particleWindY;

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        // Thị sai chiều sâu 3D thật: hạt gần (z lớn) bị gió cuốn mạnh và nhanh hơn hẳn hạt xa!
        const depthMul = 0.14 + p.z * p.z * 1.15;
        const curlX = Math.cos(t * 0.48 + p.phase + p.y * 0.0028) * p.driftAmp;
        const curlY = Math.sin(t * 0.42 + p.phase * 1.3 + p.x * 0.0022) * (p.driftAmp * 0.72) - (5 + p.z * 12);

        const vx = wx * depthMul + curlX;
        const vy = wy * depthMul + curlY;

        p.x += vx * dt;
        p.y += vy * dt;

        // Cuốn vòng 3D mượt qua 4 cạnh màn hình
        if (p.x < -pad) {
          p.x += spanW;
          p.y = Math.random() * vh;
        } else if (p.x > vw + pad) {
          p.x -= spanW;
          p.y = Math.random() * vh;
        }
        if (p.y < -pad) {
          p.y += spanH;
          p.x = Math.random() * vw;
        } else if (p.y > vh + pad) {
          p.y -= spanH;
          p.x = Math.random() * vw;
        }

        const twinkle = 0.74 + 0.26 * Math.sin(t * p.twinkleSpeed + p.phase);
        const speed = Math.hypot(vx, vy);
        const streak = clamp((speed - 35) / 420, 0, 1.9) * (0.45 + p.z * 0.65);
        const alpha = clamp(p.baseAlpha * twinkle * (1 + streak * 0.22), 0.04, 0.85);
        const r = p.baseR;
        const sprite = sprites[p.spriteIdx];

        ctx.globalAlpha = alpha;
        if (streak > 0.04) {
          const ang = Math.atan2(vy, vx);
          const sx = 1 + streak * 1.65;
          const sy = Math.max(0.55, 1 - streak * 0.18);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          ctx.scale(sx, sy);
          ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.drawImage(sprite, p.x - r, p.y - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    onHomeRefreshBlocked() {
      // Nếu YouTube cố tự refresh Trang chủ khi vừa vuốt về -> giữ nguyên DOM Trang chủ cũ, tắt thanh đỏ & khóa cuộn!
      const navProg = document.querySelector('yt-page-navigation-progress');
      if (navProg) {
        navProg.setAttribute('hidden', '');
      }
      if (this.pendingHomeHandoff) {
        this.completePendingHomeHandoff();
      } else {
        this.ensureHomeDomConsistent();
      }
      if (isHomeUrl() && this.savedHomeScrollY > 0) {
        window.scrollTo({ top: this.savedHomeScrollY, left: 0, behavior: 'instant' });
      }
    }

    onUserScrollIntent() {
      // Hủy ngay khóa cuộn nếu người dùng chủ động lăn chuột sau khi về Trang chủ
      if (this.lockHomeScrollUntil && this.state === 'idle') {
        this.lockHomeScrollUntil = 0;
      }
    }

    onWindowScrollGuard() {
      // Chặn YouTube tự kéo window.scrollY về 0 muộn (150-800ms) sau khi vuốt về từ video đã dừng lâu!
      if (
        this.lockHomeScrollUntil &&
        performance.now() < this.lockHomeScrollUntil &&
        isHomeUrl() &&
        this.savedHomeScrollY > 20 &&
        (window.scrollY || 0) < 12
      ) {
        window.scrollTo({ top: this.savedHomeScrollY, left: 0, behavior: 'instant' });
      }
    }

    isEnabled() {
      return Boolean(settings.enabled && settings.iosHomeTransition);
    }

    getViewportW() {
      return document.documentElement.clientWidth || window.innerWidth;
    }

    ensureOverlayElements() {
      if (!this.scrimEl && document.body) {
        const scrim = document.createElement('div');
        scrim.className = 'yt-lg-ios-dim-scrim';
        scrim.setAttribute('aria-hidden', 'true');
        document.body.appendChild(scrim);
        this.scrimEl = scrim;
      }
      if (!this.switcherLayerEl && document.body) {
        const sw = document.createElement('div');
        sw.className = 'yt-lg-ios-switcher-layer';
        sw.addEventListener('pointerdown', this.onSwitcherPointerDown, { passive: false });
        sw.addEventListener('wheel', this.onSwitcherWheel, { passive: false });
        document.body.appendChild(sw);
        this.switcherLayerEl = sw;
      }
      if (!this.liveSwitcherHitEl && document.body) {
        const lh = document.createElement('div');
        lh.className = 'yt-lg-ios-live-hit';
        lh.addEventListener('pointerdown', this.onSwitcherPointerDown, { passive: false });
        lh.addEventListener('wheel', this.onSwitcherWheel, { passive: false });
        document.body.appendChild(lh);
        this.liveSwitcherHitEl = lh;
      }
      if (!this.particleCanvas && document.body) {
        const cv = document.createElement('canvas');
        cv.className = 'yt-lg-ios-switcher-particles';
        cv.setAttribute('aria-hidden', 'true');
        document.body.appendChild(cv);
        this.particleCanvas = cv;
        this.particleCtx = cv.getContext('2d', { alpha: true, desynchronized: true });
      }
      if (!this.openFrameEl && document.body) {
        const frame = document.createElement('div');
        frame.className = 'yt-lg-ios-open-frame';
        frame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(frame);
        this.openFrameEl = frame;
      }
      if (!this.veilEl && document.body) {
        const veil = document.createElement('div');
        veil.className = 'yt-lg-ios-hero-veil';
        veil.setAttribute('aria-hidden', 'true');
        const img = document.createElement('img');
        img.className = 'yt-lg-ios-hero-img';
        img.alt = '';
        veil.appendChild(img);
        document.body.appendChild(veil);
        this.veilEl = veil;
        this.veilImg = img;
      }

      if (!this.indicatorWrap && document.body) {
        const wrap = document.createElement('div');
        wrap.className = 'yt-lg-ios-home-indicator';
        wrap.setAttribute('role', 'button');
        wrap.setAttribute('tabindex', '-1');
        wrap.setAttribute('aria-label', t('iosSwipeHomeHint'));

        const tip = document.createElement('div');
        tip.className = 'yt-lg-ios-home-tip';
        tip.textContent = t('iosSwipeHomeHint');

        const pill = document.createElement('div');
        pill.className = 'yt-lg-ios-home-pill';

        wrap.append(tip, pill);
        wrap.addEventListener('pointerdown', this.onIndicatorPointerDown, { passive: false });
        document.body.appendChild(wrap);
        this.indicatorWrap = wrap;
        this.indicatorPill = pill;
        this.indicatorTip = tip;
      }
    }

    updateLocalizedText() {
      const hint = t('iosSwipeHomeHint');
      if (this.indicatorWrap) this.indicatorWrap.setAttribute('aria-label', hint);
      if (this.indicatorTip) this.indicatorTip.textContent = hint;
    }

    syncIndicatorVisibility() {
      this.ensureOverlayElements();
      document.documentElement.classList.toggle('yt-lg-ios-enabled', this.isEnabled());
      document.documentElement.classList.toggle('yt-lg-ios-on-home', isHomeUrl() && this.state !== 'opening');
      if (!this.indicatorWrap) return;
      const isFs = Boolean(document.fullscreenElement);
      // Hiện thanh Home trên CẢ Trang chủ chính, trang Video lẫn Recent Videos chuẩn iOS 27!
      const show = Boolean(
        this.isEnabled() &&
        (
          isHomeUrl() ||
          isWatchUrl() ||
          this.state === 'opening' ||
          this.state === 'dragging' ||
          this.state === 'canceling' ||
          this.state === 'switcher' ||
          this.state === 'home-dragging' ||
          this.state === 'home-springback'
        ) &&
        !isFs &&
        this.state !== 'closing' &&
        this.state !== 'miniplayer-closing'
      );
      this.indicatorWrap.classList.toggle('is-visible', show);
      this.indicatorWrap.classList.toggle(
        'is-dragging',
        this.state === 'dragging' || this.state === 'home-dragging' || Boolean(this.switcherHomeDrag)
      );
    }

    /* -----------------------------------------------------------------------
       1. Bắt cú click vào video trên Trang chủ YouTube (kể cả khi đang hover #inline-preview-player!)
          -> Phóng mở nguyên trang Watch kiểu App iOS 27!
       ----------------------------------------------------------------------- */
    captureHomeLaunchCandidate(target, clientX, clientY) {
      if ((!isHomeUrl() && this.state !== 'closing' && !this.pendingHomeHandoff) || !target || typeof target.closest !== 'function') return null;
      if (target.closest('button, ytd-menu-renderer, yt-icon-button, #avatar-link, ytd-channel-name, #channel-name, .yt-lg-ios-home-indicator, #masthead-container, tp-yt-app-drawer, ytd-mini-guide-renderer')) {
        return null;
      }
      const homeBrowse = getHomeBrowseEl();
      if (!homeBrowse) return null;

      // Trường hợp 1: Click vào lớp xem trước khi hover (ytd-video-preview / #inline-preview-player nằm NGOÀI ytd-browse!)
      const previewHost = target.closest('ytd-video-preview, #video-preview, #inline-preview-player');
      if (previewHost) {
        const previewBox = target.closest('ytd-video-preview') || previewHost;
        const link = previewBox.querySelector('a[href*="/watch?v="]') || target.closest('a[href*="/watch?v="]');
        const href = link ? (link.getAttribute('href') || link.href || '') : '';
        if (href.includes('/shorts/')) return null;
        let vid = extractVideoId(href);
        const pr = (previewBox.querySelector('#media-container, #player-container, #inline-preview-player') || previewBox).getBoundingClientRect();
        // Tìm thẻ gốc bên dưới lớp preview trên Home bằng tọa độ điểm bấm hoặc videoId
        let underlyingCard = null;
        let underlyingThumb = null;
        if (vid) {
          const found = findHomeThumbByVideoId(homeBrowse, vid);
          if (found) {
            underlyingCard = found.card;
            underlyingThumb = found.thumb;
          }
        }
        if (!underlyingCard && Number.isFinite(clientX) && Number.isFinite(clientY) && typeof document.elementsFromPoint === 'function') {
          const stack = document.elementsFromPoint(clientX, clientY);
          for (let i = 0; i < stack.length; i++) {
            const el = stack[i];
            if (!el || !homeBrowse.contains(el)) continue;
            const c = el.closest('ytd-rich-item-renderer, ytd-rich-grid-media, yt-lockup-view-model, ytd-video-renderer, ytd-grid-video-renderer');
            if (c) {
              if (c.closest('ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer')) return null;
              underlyingCard = c;
              underlyingThumb = findThumbContainer(c);
              if (!vid) {
                const clink = c.querySelector('a[href*="/watch?v="]');
                if (clink) vid = extractVideoId(clink.getAttribute('href') || clink.href || '');
              }
              break;
            }
          }
        }
        const rect = (underlyingThumb && underlyingThumb.getBoundingClientRect().width >= 60)
          ? underlyingThumb.getBoundingClientRect()
          : pr;
        if (!rect || rect.width < 60 || rect.height < 35) return null;
        return {
          homeBrowse,
          scrollY: window.scrollY || document.documentElement.scrollTop || 0,
          vid,
          card: underlyingCard,
          thumb: underlyingThumb,
          thumbSrc: getThumbImgSrc(underlyingCard || previewBox, vid),
          originRect: {
            cx: rect.left + rect.width * 0.5,
            cy: rect.top + rect.height * 0.5,
            w: rect.width,
            h: rect.height
          },
          ts: performance.now()
        };
      }

      // Trường hợp 2: Click trực tiếp vào thẻ video trong ytd-browse[page-subtype="home"]
      const link = target.closest('a[href*="/watch?v="]');
      if (!link || !homeBrowse.contains(link)) return null;
      const href = link.getAttribute('href') || link.href || '';
      if (!href || href.includes('/shorts/')) return null;
      if (link.closest('ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer')) return null;
      const vid = extractVideoId(href);
      if (!vid) return null;

      const card = link.closest('ytd-rich-item-renderer, ytd-rich-grid-media, yt-lockup-view-model, ytd-video-renderer, ytd-grid-video-renderer') || link;
      const thumb = findThumbContainer(card);
      const tr = thumb.getBoundingClientRect();
      if (tr.width < 60 || tr.height < 35) return null;

      return {
        homeBrowse,
        scrollY: window.scrollY || document.documentElement.scrollTop || 0,
        vid,
        card,
        thumb,
        thumbSrc: getThumbImgSrc(card, vid),
        originRect: {
          cx: tr.left + tr.width * 0.5,
          cy: tr.top + tr.height * 0.5,
          w: tr.width,
          h: tr.height
        },
        ts: performance.now()
      };
    }

    commitHomeLaunch(cand, overrideVid = '', clickEvent = null) {
      if (!cand) return;
      const nextVid = overrideVid || cand.vid || '';
      const curWatchVid = isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || '') : '';
      const interruptingClose = this.state === 'closing';
      const interruptingCloseSameVideo = Boolean(
        interruptingClose &&
        nextVid &&
        (nextVid === this.sourceVideoId || nextVid === this.launchHomeVideoId || nextVid === curWatchVid)
      );

      // Nếu đang đóng dở (chưa hề gọi history.go về Home!) mà bấm lại ĐÚNG video hiện tại trên /watch:
      // chặn điều hướng thừa & đảo chiều lò xo ngay trên trang Watch đang sống (0ms độ trễ, 144fps!)
      const canReuseLiveWatch = Boolean(
        interruptingCloseSameVideo &&
        !this.closeNavFired &&
        !this.closeFromUnreadyOpen &&
        isWatchUrl() &&
        curWatchVid === nextVid
      );
      if (canReuseLiveWatch && clickEvent) {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
        if (vid && vid.paused) {
          try { vid.play().catch(() => {}); } catch (_err) { /* ignore */ }
        }
      }

      if (this.pendingHomeHandoff) {
        this.pendingHomeHandoff = false;
        if (this.homeHandoffTimer) {
          window.clearTimeout(this.homeHandoffTimer);
          this.homeHandoffTimer = 0;
        }
      }
      if (this.miniplayerActive) {
        this.clearMiniplayerPlaceholder();
      }
      this.closingToMiniplayer = false;
      this.cancelGuideTimers();

      // Nếu đang đóng dở mà bấm sang video KHÁC -> hiện lại thumbnail cũ trước khi mở video mới!
      if (interruptingClose && !interruptingCloseSameVideo) {
        const hiddenThumbs = document.querySelectorAll('.yt-lg-ios-source-hidden');
        for (let i = 0; i < hiddenThumbs.length; i++) {
          hiddenThumbs[i].classList.remove('yt-lg-ios-source-hidden');
        }
      }
      // Làm mới dấu thời gian (entryTime) của history.state Trang chủ NGAY trước khi rời Home
      if (isHomeUrl()) {
        try {
          window.dispatchEvent(new CustomEvent('yt-lg-ios-refresh-home-state'));
        } catch (_err) { /* ignore */ }
      }
      this.homeBrowseEl = cand.homeBrowse;
      const mast = document.querySelector('#masthead-container');
      const mastH = (mast && mast.offsetHeight >= 40) ? Math.round(mast.offsetHeight) : 56;
      if (!interruptingClose) {
        this.savedHomeScrollY = cand.scrollY;
        this.captureHomeGuideState();
        if (cand.homeBrowse && cand.homeBrowse.isConnected) {
          const hr = cand.homeBrowse.getBoundingClientRect();
          if (hr.width >= 200) {
            this.savedHomeLeft = Math.max(0, Math.round(hr.left));
            this.savedHomeWidth = Math.round(hr.width);
          }
        }
      }
      this.savedHomeTop = mastH;
      this.cameFromHome = true;
      if (!interruptingClose) {
        this.watchDepth = 1;
        this.lastTrackedWatchUrl = '';
      }
      this.sourceVideoId = nextVid;
      this.sourceCardEl = cand.card;
      this.sourceThumbEl = cand.thumb;
      this.sourceThumbSrc = cand.thumbSrc || (this.sourceVideoId ? `https://i.ytimg.com/vi/${this.sourceVideoId}/hqdefault.jpg` : '');
      this.originRect = cand.originRect;
      // Ghi nhớ cố định tọa độ gốc 100% chính xác trên Trang chủ trước khi có bất kỳ scale/fixed nào!
      this.launchHomeVideoId = this.sourceVideoId;
      this.launchHomeCardEl = cand.card;
      this.launchHomeThumbEl = cand.thumb;
      this.launchHomeThumbSrc = this.sourceThumbSrc;
      this.launchHomeOriginRect = cand.originRect
        ? { ...cand.originRect, vw: this.getViewportW(), vh: window.innerHeight }
        : null;
      this.pendingHomeLaunch = null;
      this.openingReuseLiveWatch = canReuseLiveWatch;
      this.beginAppOpen(interruptingCloseSameVideo);
    }

    onDocumentPointerDown(e) {
      if (!this.isEnabled()) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const target = e.target;
      // Bắt nút đóng (X) trên ytd-miniplayer NGAY lúc bấm để đo đúng tọa độ hộp Miniplayer trước khi YouTube ẩn nó!
      if (this.miniplayerActive && isHomeUrl() && target && typeof target.closest === 'function') {
        const closeBtn = target.closest(
          'ytd-miniplayer .ytp-miniplayer-close-button, ytd-miniplayer #close-button, ytd-miniplayer button[aria-label*="Close" i], ytd-miniplayer button[aria-label*="Đóng" i], ytd-miniplayer button[aria-label*="閉じる"], ytd-miniplayer button[aria-label*="关闭"], ytd-miniplayer button[aria-label*="닫기"]'
        );
        if (closeBtn) {
          this.measureLiveMiniplayerRect();
        }
      }
      // Khi đang ở trang Watch mà bấm vào video đề xuất -> lưu NGAY mốc thời gian video hiện tại trước khi YouTube đổi src!
      if (isWatchUrl() && this.state === 'idle' && target && typeof target.closest === 'function') {
        const recLink = target.closest('a[href*="/watch?v="], .ytp-videowall-still, .ytp-suggestion-set');
        if (recLink) {
          this.saveCurrentVideoProgress({ promoteToNewest: false });
        }
      }
      if (!isHomeUrl() && this.state !== 'closing' && !this.pendingHomeHandoff) return;
      const cand = this.captureHomeLaunchCandidate(target, e.clientX, e.clientY);
      if (cand) {
        this.pendingHomeLaunch = cand;
      }
    }

    onDocumentClick(e) {
      if (!this.isEnabled()) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      // Nút Logo YouTube ở góc trên-trái (CHỈ chặn click thật từ người dùng e.isTrusted để không bao giờ lặp đệ quy với click nội bộ!):
      // - Đang xem Video / Recent Videos -> quay về Trang chủ kèm animation vuốt về (0 làm mới!)
      // - Đã ở sẵn Trang chủ -> chỉ cuộn êm lên đầu Trang chủ, TUYỆT ĐỐI KHÔNG làm mới đề xuất!
      const logoBtn = e.isTrusted ? target.closest('ytd-topbar-logo-renderer, a#logo') : null;
      if (logoBtn && !document.fullscreenElement && !this.pendingHomeHandoff) {
        if (this.state === 'switcher') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeSwitcherToHome();
          return;
        }
        if (isWatchUrl() || this.state === 'opening' || this.state === 'canceling') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (this.state !== 'closing') {
            this.triggerKeyboardSwipeHome();
          }
          return;
        }
        if (isHomeUrl() && this.state === 'idle') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if ((window.scrollY || 0) > 10) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
      }

      // Khi bấm đóng Miniplayer (X) trên Trang chủ -> bay thumbnail từ Miniplayer về đúng ô "Mini-Player" trên Trang chủ!
      if (this.miniplayerActive && isHomeUrl()) {
        const closeBtn = target.closest(
          'ytd-miniplayer .ytp-miniplayer-close-button, ytd-miniplayer #close-button, ytd-miniplayer button[aria-label*="Close" i], ytd-miniplayer button[aria-label*="Đóng" i], ytd-miniplayer button[aria-label*="閉じる"], ytd-miniplayer button[aria-label*="关闭"], ytd-miniplayer button[aria-label*="닫기"]'
        );
        if (closeBtn) {
          const rectNow = this.measureLiveMiniplayerRect() || this.cachedMiniplayerRect;
          window.requestAnimationFrame(() => {
            if (this.miniplayerActive && this.state === 'idle') {
              this.beginMiniplayerCloseToHome(rectNow);
            }
          });
          return;
        }
      }

      if (isWatchUrl() && this.state === 'idle') {
        const recLink = target.closest('a[href*="/watch?v="], .ytp-videowall-still, .ytp-suggestion-set');
        if (recLink) {
          this.saveCurrentVideoProgress({ promoteToNewest: false });
        }
      }

      if (isHomeUrl() || this.state === 'closing' || this.pendingHomeHandoff) {
        const cand = this.captureHomeLaunchCandidate(target, e.clientX, e.clientY) ||
          (this.pendingHomeLaunch && (performance.now() - this.pendingHomeLaunch.ts) < 600 ? this.pendingHomeLaunch : null);
        if (cand && this.state !== 'opening') {
          if (this.miniplayerActive) {
            this.clearMiniplayerPlaceholder();
          }
          this.commitHomeLaunch(cand, '', e);
          return;
        }
      }
    }

    onNavigateStart(e) {
      if (!this.isEnabled()) return;
      // Lưu ngay mốc thời gian video hiện tại trước khi YouTube chuyển sang video đề xuất / autoplay!
      if (isWatchUrl()) {
        this.saveCurrentVideoProgress({ promoteToNewest: false });
      }
      // Dự phòng siêu chắc: bắt mọi điều hướng SPA từ Trang chủ -> /watch (kể cả click JS trên #inline-preview-player không có <a>!)
      const detail = e && e.detail ? e.detail : null;
      const nextUrl = (detail && detail.url) || '';
      const nextVid = extractVideoId(nextUrl);
      if (isHomeUrl() && nextVid) {
        if (this.state !== 'opening') {
          const freshPending = this.pendingHomeLaunch && (performance.now() - this.pendingHomeLaunch.ts) < 1200
            ? this.pendingHomeLaunch
            : null;
          if (freshPending) {
            this.commitHomeLaunch(freshPending, nextVid);
          } else {
            const homeBrowse = getHomeBrowseEl();
            const found = findHomeThumbByVideoId(homeBrowse, nextVid);
            if (homeBrowse && found) {
              const tr = found.thumb.getBoundingClientRect();
              this.commitHomeLaunch({
                homeBrowse,
                scrollY: window.scrollY || document.documentElement.scrollTop || 0,
                vid: nextVid,
                card: found.card,
                thumb: found.thumb,
                thumbSrc: getThumbImgSrc(found.card, nextVid),
                originRect: {
                  cx: tr.left + tr.width * 0.5,
                  cy: tr.top + tr.height * 0.5,
                  w: tr.width,
                  h: tr.height
                }
              }, nextVid);
            } else {
              this.homeBrowseEl = homeBrowse;
              this.savedHomeScrollY = window.scrollY || document.documentElement.scrollTop || 0;
              this.watchDepth = 1;
              this.sourceVideoId = nextVid;
            }
          }
        } else if (!this.sourceVideoId) {
          this.sourceVideoId = nextVid;
        }
      }
    }

    measureWatchPlayerRect(watchEl, vw, topH, sheetH) {
      // 1. Nếu trang Watch đang hiện, đo trực tiếp khung #movie_player rồi khử transform của watchEl để lấy tọa độ đích chính xác 0.00px!
      if (watchEl && isWatchVisible(watchEl)) {
        const player = watchEl.querySelector('#movie_player, #player-container-inner, #player');
        if (player) {
          const pr = player.getBoundingClientRect();
          if (pr.width >= 180 && pr.height >= 100) {
            const isSheetActive = document.documentElement.classList.contains('yt-lg-ios-watch-active');
            if (!isSheetActive) {
              const res = {
                cx: pr.left + pr.width * 0.5,
                cy: pr.top + pr.height * 0.5,
                w: pr.width,
                h: pr.height,
                vw,
                vh: window.innerHeight
              };
              this.cachedPlayerRect = res;
              return res;
            }
            // Khử scale/translate hiện tại của watchEl để suy ra tọa độ đích của #movie_player khi watchEl = 100%
            const sx = clamp(this.cur.w / Math.max(1, vw), 0.12, 1.35);
            const sy = clamp(this.cur.h / Math.max(1, sheetH), 0.12, 1.35);
            const sheetCy = topH + sheetH * 0.5;
            const liveCx = pr.left + pr.width * 0.5;
            const liveCy = pr.top + pr.height * 0.5;
            const restW = pr.width / sx;
            const restH = pr.height / sy;
            const restCx = vw * 0.5 + (liveCx - this.cur.cx) / sx;
            const restCy = sheetCy + (liveCy - this.cur.cy) / sy;
            if (restW >= 320 && restH >= 180 && restW <= vw + 20) {
              const res = { cx: restCx, cy: restCy, w: restW, h: restH, vw, vh: window.innerHeight };
              this.cachedPlayerRect = res;
              return res;
            }
          }
        }
      }
      // 2. Dùng lại tọa độ #movie_player đã lưu cùng kích thước cửa sổ
      if (this.cachedPlayerRect && Math.abs(this.cachedPlayerRect.vw - vw) < 24 && Math.abs(this.cachedPlayerRect.vh - window.innerHeight) < 24) {
        return this.cachedPlayerRect;
      }
      // 3. Ước lượng chuẩn bố cục YouTube Watch Desktop (16:9 bên trái, chừa cột đề xuất 426px bên phải)
      const padL = vw >= 1016 ? 24 : 16;
      const padT = topH + 24;
      const sideW = vw >= 1016 ? 450 : 32;
      const maxW = Math.max(360, vw - padL - sideW);
      const maxH = Math.max(200, window.innerHeight - padT - 130);
      let w = Math.min(maxW, maxH * (16 / 9));
      let h = w * (9 / 16);
      return { cx: padL + w * 0.5, cy: padT + h * 0.5, w, h, vw, vh: window.innerHeight };
    }

    onNavigateFinish() {
      if (isHomeUrl()) {
        this.cameFromHome = false;
        this.watchDepth = 0;
        this.lastTrackedWatchUrl = '';
        this.pendingBackOnceWatchLoads = false;
        if (this.awaitHomeTimer) {
          window.clearTimeout(this.awaitHomeTimer);
          this.awaitHomeTimer = 0;
        }
        document.documentElement.classList.remove('yt-lg-ios-await-home');
        if (this.pendingHomeHandoff) {
          this.completePendingHomeHandoff();
        } else {
          // Nếu vừa vuốt về Trang chủ: chốt ngay window.scrollY = savedHomeScrollY (0 nháy về đầu trang!)
          if ((this.state === 'closing' || performance.now() < this.lockHomeScrollUntil) && this.savedHomeScrollY > 0) {
            window.scrollTo({ top: this.savedHomeScrollY, left: 0, behavior: 'instant' });
          }
          if (this.state !== 'closing') {
            this.cleanupTransitionClasses();
            this.ensureHomeDomConsistent();
          }
        }
      } else if (isWatchUrl()) {
        // Nếu người dùng spam bấm video rồi bấm Backspace quá nhanh trước khi YouTube kịp đổi URL sang /watch:
        // ngay khi /watch vừa tới thì lập tức dừng video & nhảy thẳng về Trang chủ gọn gàng, không kẹt trang!
        if (this.pendingBackOnceWatchLoads && performance.now() < this.pendingBackExpiresMs) {
          this.pendingBackOnceWatchLoads = false;
          const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
          if (vid && !vid.paused) {
            try { vid.pause(); } catch (_err) { /* ignore */ }
          }
          try {
            window.dispatchEvent(new CustomEvent('yt-lg-ios-go-home', {
              detail: { fallbackSteps: 1 }
            }));
          } catch (_err) {
            window.history.back();
          }
          return;
        }
        this.pendingBackOnceWatchLoads = false;
        document.documentElement.classList.remove('yt-lg-ios-await-home');
        const hrefNow = window.location.href;
        const curVid = new URLSearchParams(window.location.search).get('v') || '';
        const isPop = (performance.now() - this.lastPopStateMs) < 350;
        if (this.cameFromHome) {
          if (!this.lastTrackedWatchUrl) {
            this.lastTrackedWatchUrl = hrefNow;
            if (this.watchDepth < 1) this.watchDepth = 1;
          } else if (hrefNow !== this.lastTrackedWatchUrl) {
            this.lastTrackedWatchUrl = hrefNow;
            if (!isPop) {
              this.watchDepth += 1;
            }
          }
        }
        if (curVid && this.sourceVideoId && curVid !== this.sourceVideoId) {
          this.sourceVideoId = curVid;
        }
        // Ghi nhận video mới vào ngăn xếp Recent Videos & khôi phục mốc thời gian nếu mở lại từ App Switcher!
        if (curVid) {
          if (this.miniplayerActive) {
            this.clearMiniplayerPlaceholder();
          }
          this.saveCurrentVideoProgress({ promoteToNewest: true, explicitVid: curVid });
          this.applyPendingResumeSeekIfReady();
          // Đọc lại tiêu đề/kênh sau 450ms khi Polymer metadata tải xong hoàn toàn
          window.setTimeout(() => {
            if (isWatchUrl() && (new URLSearchParams(window.location.search).get('v') || '') === curVid) {
              this.saveCurrentVideoProgress({ promoteToNewest: false, explicitVid: curVid });
            }
          }, 450);
        }
        if (this.state === 'idle') {
          const wEl = getWatchFlexyEl();
          const topH = this.savedHomeTop || 56;
          this.measureWatchPlayerRect(wEl, this.getViewportW(), topH, Math.max(200, window.innerHeight - topH));
        }
      }
      this.syncIndicatorVisibility();
    }

    onPopState() {
      this.lastPopStateMs = performance.now();
      if (isHomeUrl()) {
        this.cameFromHome = false;
        this.watchDepth = 0;
        this.lastTrackedWatchUrl = '';
        if (this.pendingHomeHandoff) {
          // Chờ 1 frame để YouTube đồng bộ DOM Trang chủ xong rồi gỡ nền Home không nháy!
          window.requestAnimationFrame(() => {
            if (this.pendingHomeHandoff) this.completePendingHomeHandoff();
          });
        } else if (this.state === 'opening' || this.state === 'dragging' || this.state === 'canceling') {
          this.hardReset();
        }
      } else if (isWatchUrl()) {
        this.lastTrackedWatchUrl = window.location.href;
        if (this.watchDepth > 1 && !this.pendingHomeHandoff) {
          this.watchDepth = Math.max(1, this.watchDepth - 1);
        }
      }
      this.syncIndicatorVisibility();
    }

    cancelGuideTimers() {
      if (this.guideSpring && this.guideSpring.rafId) {
        window.cancelAnimationFrame(this.guideSpring.rafId);
        this.guideSpring.rafId = 0;
      }
    }

    getGuideTargetElement(kind) {
      if (kind === 'full') {
        const drawer = document.querySelector('tp-yt-app-drawer#guide');
        return drawer ? drawer.querySelector('#contentContainer') : null;
      }
      if (kind === 'mini') {
        return document.querySelector('ytd-mini-guide-renderer');
      }
      return null;
    }

    syncGuideDrawerObserver() {
      const drawer = document.querySelector('tp-yt-app-drawer#guide');
      if (!drawer) return;
      if (this.guideDrawerObserver && this.guideDrawerObserver.__target === drawer) return;
      if (this.guideDrawerObserver) {
        try { this.guideDrawerObserver.disconnect(); } catch (_err) { /* ignore */ }
      }
      let prevOpened = drawer.hasAttribute('opened');
      const obs = new MutationObserver(() => {
        const nowOpened = drawer.hasAttribute('opened');
        if (nowOpened === prevOpened) return;
        prevOpened = nowOpened;
        // Chỉ chạy drawer spring độc lập khi người dùng bấm spam nút ≡ mở/đóng thanh trái ngoài lúc chuyển cảnh Home<->Watch!
        if (!this.isEnabled() || this.state !== 'idle' || document.documentElement.classList.contains('yt-lg-ios-guide-keep')) return;
        if (drawer.hasAttribute('persistent')) return; // trên Home dạng persistent thì để YouTube quản lý layout
        const content = drawer.querySelector('#contentContainer');
        if (!content) return;
        const scrim = drawer.querySelector('#scrim');
        const gs = this.guideSpring;
        if (gs.mode !== 'drawer') {
          gs.pos = nowOpened ? 0 : 1;
          gs.vel = 0;
        }
        gs.mode = 'drawer';
        gs.el = content;
        gs.scrimEl = scrim;
        gs.target = nowOpened ? 1 : 0;
        document.documentElement.classList.add('yt-lg-ios-guide-drawer-spring');
        this.startGuideSpringLoop();
      });
      obs.__target = drawer;
      obs.observe(drawer, { attributes: true, attributeFilter: ['opened'] });
      this.guideDrawerObserver = obs;
    }

    startGuideSpringLoop() {
      const gs = this.guideSpring;
      if (gs.rafId) return;
      gs.lastMs = performance.now();
      gs.rafId = window.requestAnimationFrame(this.tickGuideSpring);
    }

    tickGuideSpring(nowMs) {
      const gs = this.guideSpring;
      gs.rafId = 0;
      if (gs.mode === 'none') return;

      const dt = Math.min(0.034, Math.max(0.001, (nowMs - gs.lastMs) / 1000));
      gs.lastMs = nowMs;

      // WWDC Spring 100% phi tuyến: phản hồi nhanh mượt (0.28s mở, 0.26s đóng), giữ trọn vận tốc sống khi spam đảo chiều!
      const resp = gs.target > 0.5 ? 0.30 : 0.25;
      const damp = gs.target > 0.5 ? 0.86 : 0.90;
      const sp = stepSpringScalar(gs.pos, gs.vel, gs.target, resp, damp, dt);
      gs.pos = clamp(sp.val, -0.04, 1.04);
      gs.vel = sp.vel;

      const el = (gs.el && gs.el.isConnected)
        ? gs.el
        : (gs.mode === 'drawer' ? this.getGuideTargetElement('full') : this.getGuideTargetElement(this.savedHomeGuideKind));
      if (el) {
        gs.el = el;
        const pct = (-1 + gs.pos) * 100;
        el.style.transform = `translate3d(${pct.toFixed(2)}%, 0, 0)`;
        el.style.opacity = clamp(gs.pos * 1.15, 0, 1).toFixed(3);
      }
      if (gs.mode === 'drawer' && gs.scrimEl && gs.scrimEl.isConnected) {
        gs.scrimEl.style.opacity = clamp(gs.pos * 0.5, 0, 0.5).toFixed(3);
      }

      const settled = Math.abs(gs.pos - gs.target) < 0.003 && Math.abs(gs.vel) < 0.04;
      if (settled) {
        gs.pos = gs.target;
        gs.vel = 0;
        if (gs.mode === 'drawer') {
          this.clearGuideClasses();
        } else if (gs.target >= 0.99) {
          // Đã trượt vào hoàn chỉnh trên Trang chủ -> dọn sạch inline transform về native!
          this.clearGuideClasses();
        } else if (el) {
          // Đang giữ ẩn ở -100% trong suốt lúc chuyển cảnh -> dừng rAF tiết kiệm 100% CPU!
          el.style.transform = 'translate3d(-100%, 0, 0)';
          el.style.opacity = '0';
        }
        return;
      }

      gs.rafId = window.requestAnimationFrame(this.tickGuideSpring);
    }

    captureHomeGuideState() {
      // Nếu thanh trái đang giữa chừng spring trượt vào/ra (spam mở đóng cực nhanh!), GIỮ NGUYÊN savedHomeGuideKind đang hoạt động!
      if (this.guideSpring.mode === 'transition' && (this.savedHomeGuideKind === 'full' || this.savedHomeGuideKind === 'mini')) {
        return;
      }
      const fullDrawer = document.querySelector('tp-yt-app-drawer#guide');
      const fullContent = fullDrawer ? fullDrawer.querySelector('#contentContainer') : null;
      if (fullDrawer && fullContent) {
        const cs = window.getComputedStyle(fullDrawer);
        const r = fullContent.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width >= 150 && r.right > 40) {
          this.savedHomeGuideKind = 'full';
          return;
        }
      }
      const miniGuide = document.querySelector('ytd-mini-guide-renderer');
      if (miniGuide) {
        const cs = window.getComputedStyle(miniGuide);
        const r = miniGuide.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width >= 40 && r.right > 10) {
          this.savedHomeGuideKind = 'mini';
          return;
        }
      }
      this.savedHomeGuideKind = 'none';
    }

    slideGuideOut(immediate = false) {
      const root = document.documentElement;
      const kind = this.savedHomeGuideKind;
      const gs = this.guideSpring;
      root.classList.remove('yt-lg-ios-guide-drawer-spring');
      if (kind !== 'full' && kind !== 'mini') {
        this.clearGuideClasses();
        return;
      }
      const el = this.getGuideTargetElement(kind);
      const wasTransition = gs.mode === 'transition';
      root.classList.remove('yt-lg-ios-guide-full', 'yt-lg-ios-guide-mini');
      root.classList.add('yt-lg-ios-guide-keep', kind === 'full' ? 'yt-lg-ios-guide-full' : 'yt-lg-ios-guide-mini');

      gs.mode = 'transition';
      gs.el = el;
      gs.scrimEl = null;
      gs.target = 0;

      if (immediate) {
        this.cancelGuideTimers();
        gs.pos = 0;
        gs.vel = 0;
        if (el) {
          el.style.transform = 'translate3d(-100%, 0, 0)';
          el.style.opacity = '0';
        }
        return;
      }

      // True Non-Linear: nếu thanh trái đang trượt dở (spam mở/đóng) -> GIỮ NGUYÊN pos & vel sống rồi đảo chiều mượt sang trái!
      if (!wasTransition) {
        gs.pos = 1;
        gs.vel = -0.6;
      }
      this.startGuideSpringLoop();
    }

    slideGuideInAfterClose() {
      const root = document.documentElement;
      const kind = this.savedHomeGuideKind;
      const gs = this.guideSpring;
      root.classList.remove('yt-lg-ios-guide-drawer-spring');
      if (kind !== 'full' && kind !== 'mini') {
        this.clearGuideClasses();
        return;
      }
      const el = this.getGuideTargetElement(kind);
      const wasTransition = gs.mode === 'transition';
      root.classList.remove('yt-lg-ios-guide-full', 'yt-lg-ios-guide-mini');
      root.classList.add('yt-lg-ios-guide-keep', kind === 'full' ? 'yt-lg-ios-guide-full' : 'yt-lg-ios-guide-mini');

      gs.mode = 'transition';
      gs.el = el;
      gs.scrimEl = null;
      gs.target = 1;
      // Giữ nguyên pos & vel hiện tại nếu đang trượt dở; nếu đang ẩn kín ở 0 thì phóng mượt từ 0 -> 1!
      if (!wasTransition) {
        gs.pos = 0;
        gs.vel = 0.5;
      }
      if (el) {
        const pct = (-1 + gs.pos) * 100;
        el.style.transform = `translate3d(${pct.toFixed(2)}%, 0, 0)`;
        el.style.opacity = clamp(gs.pos * 1.15, 0, 1).toFixed(3);
      }
      this.startGuideSpringLoop();
    }

    clearGuideClasses() {
      this.cancelGuideTimers();
      const gs = this.guideSpring;
      if (gs.el && gs.el.isConnected) {
        gs.el.style.transform = '';
        gs.el.style.opacity = '';
      }
      if (gs.scrimEl && gs.scrimEl.isConnected) {
        gs.scrimEl.style.opacity = '';
      }
      const fullContent = this.getGuideTargetElement('full');
      if (fullContent) {
        fullContent.style.transform = '';
        fullContent.style.opacity = '';
      }
      const miniGuide = this.getGuideTargetElement('mini');
      if (miniGuide) {
        miniGuide.style.transform = '';
        miniGuide.style.opacity = '';
      }
      gs.mode = 'none';
      gs.pos = 1;
      gs.vel = 0;
      gs.target = 1;
      gs.el = null;
      gs.scrimEl = null;
      document.documentElement.classList.remove(
        'yt-lg-ios-guide-keep',
        'yt-lg-ios-guide-full',
        'yt-lg-ios-guide-mini',
        'yt-lg-ios-guide-drawer-spring'
      );
    }

    completePendingHomeHandoff() {
      this.pendingHomeHandoff = false;
      if (this.homeHandoffTimer) {
        window.clearTimeout(this.homeHandoffTimer);
        this.homeHandoffTimer = 0;
      }
      const restoreScroll = this.savedHomeScrollY;
      this.cleanupTransitionClasses({ keepGuideOutForSlideIn: true });
      this.ensureHomeDomConsistent();
      if (restoreScroll > 0 && isHomeUrl()) {
        window.scrollTo({ top: restoreScroll, left: 0, behavior: 'instant' });
        window.requestAnimationFrame(() => {
          if (isHomeUrl() && Math.abs((window.scrollY || 0) - restoreScroll) > 4) {
            window.scrollTo({ top: restoreScroll, left: 0, behavior: 'instant' });
          }
        });
        window.setTimeout(() => {
          if (isHomeUrl() && performance.now() < this.lockHomeScrollUntil && Math.abs((window.scrollY || 0) - restoreScroll) > 4) {
            window.scrollTo({ top: restoreScroll, left: 0, behavior: 'instant' });
          }
        }, 120);
      }
      // Animation vuốt về đã xong hoàn toàn -> bây giờ mới cho thanh điều hướng cạnh trái trượt mượt vào lại!
      if (isHomeUrl()) {
        this.slideGuideInAfterClose();
      } else {
        this.clearGuideClasses();
      }
      this.syncIndicatorVisibility();
    }

    onFullscreenChange() {
      if (document.fullscreenElement && this.state !== 'idle') {
        this.hardReset();
      }
      this.syncIndicatorVisibility();
    }

    onKeyDown(e) {
      if (!this.isEnabled() || document.fullscreenElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape' && this.state === 'dragging') {
        e.preventDefault();
        this.cancelSwipeToWatch();
        return;
      }
      if ((e.key === 'Escape' || e.key === 'Backspace') && this.state === 'switcher') {
        e.preventDefault();
        e.stopPropagation();
        this.closeSwitcherToHome();
        return;
      }
      // Phím tắt Esc hoặc Backspace để vuốt đóng nhanh về Trang chủ (hỗ trợ spam đóng/mở ngay giữa animation!)
      if (e.key !== 'Escape' && e.key !== 'Backspace') return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
      // Không chặn Esc nếu đang có popup/menu Cài đặt/Chia sẻ/Video khác đang mở
      if (e.key === 'Escape') {
        const openPopup = document.querySelector(
          '.ytp-settings-menu:not([style*="display: none"]), .ytp-contextmenu:not([style*="display: none"]), .yt-lg-more-videos-panel, ytd-popup-container tp-yt-paper-dialog:not([aria-hidden="true"]):not([style*="display: none"])'
        );
        if (openPopup && openPopup.offsetWidth > 30) return;
      }
      if (e.key === 'Escape' && isHomeUrl() && this.miniplayerActive) {
        // Ghi nhớ tọa độ Miniplayer trước khi YouTube xử lý phím Esc đóng Miniplayer
        this.measureLiveMiniplayerRect();
      }
      if (this.state === 'closing' || this.state === 'miniplayer-closing') return;
      if (isWatchUrl() || this.state === 'opening' || this.state === 'canceling') {
        e.preventDefault();
        e.stopPropagation();
        this.triggerKeyboardSwipeHome();
      }
    }

    triggerKeyboardSwipeHome() {
      if (isWatchUrl()) {
        this.saveCurrentVideoProgress({ promoteToNewest: true });
      }
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const watchEl = getWatchFlexyEl();
      this.watchEl = watchEl;

      const wasActive = this.state === 'opening' || this.state === 'canceling';
      if (!wasActive) {
        this.savedWatchScrollY = window.scrollY || document.documentElement.scrollTop || 0;
        this.cur.cx = vw * 0.5;
        this.cur.cy = sheetCy;
        this.cur.w = vw;
        this.cur.h = sheetH;
        this.cur.vcx = 0;
        this.cur.vcy = 0;
        this.cur.vw = 0;
        this.cur.vh = 0;
        this.cur.rx = 0;
        this.cur.ry = 0;
        this.cur.rz = 0;
        this.cur.vrx = 0;
        this.cur.vry = 0;
        this.cur.vrz = 0;
        this.cur.skX = 0;
        this.cur.skY = 0;
        this.cur.vskX = 0;
        this.cur.vskY = 0;
        this.cur.homeBlur = 1;
        this.cur.homeScale = 0.935;
        this.cur.veilOpacity = 0;
        this.activateHomeBackdrop();
        document.documentElement.classList.add('yt-lg-ios-watch-active', 'yt-lg-ios-transitioning');
        if (watchEl && this.savedWatchScrollY > 0) {
          watchEl.scrollTop = this.savedWatchScrollY;
        }
      }
      // Giả lập cú hất tay nhanh lên trên (vy = -780) để đóng mượt hệt vuốt thanh Home!
      this.commitSwipeToHome(0, -780);
    }

    /* -----------------------------------------------------------------------
       2. Khởi chạy Animation mở App iOS 27 (WWDC Spring + iOS 27 Genie Bend!)
       ----------------------------------------------------------------------- */
    beginAppOpen(preserveLivePose = false) {
      this.ensureOverlayElements();
      document.documentElement.classList.remove('yt-lg-ios-closing', 'yt-lg-ios-await-home');
      document.documentElement.classList.add('yt-lg-ios-transitioning');
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const o = this.originRect || { cx: vw * 0.5, cy: sheetCy, w: 320, h: 180 };

      // True Non-Linear Interruptible: nếu đang thu đóng dở cùng video đó -> giữ nguyên tọa độ & vận tốc sống để uốn cong bật ngược lên!
      this.state = 'opening';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.watchReadySinceMs = this.openingReuseLiveWatch ? this.stateStartMs : 0;
      this.measuredLivePlayer = false;
      this.lastHomeScale = -1;
      this.awaitHomeTimer = 0;
      this.closeNavFired = false;
      this.closeFromUnreadyOpen = false;
      this.pendingBackOnceWatchLoads = false;
      this.lockHomeScrollUntil = 0;

      // Tọa độ chuẩn hóa của thẻ nguồn so với tâm màn hình -> sinh iOS 27 Genie Bend phẳng 2D chuẩn xác (0 rotateY/rotateZ/skewY!)
      const normX = clamp((o.cx - vw * 0.5) / Math.max(1, vw * 0.5), -1, 1);
      const normY = clamp((o.cy - sheetCy) / Math.max(1, sheetH * 0.5), -1, 1);
      this.openNormX = normX;
      this.openNormY = normY;
      const taperY = clamp(-normY * 1.4, -1, 1);
      const cornerSign = clamp(normX * 1.35, -1, 1) * (-taperY);

      if (!preserveLivePose) {
        this.cur.cx = o.cx;
        this.cur.cy = o.cy;
        this.cur.w = o.w;
        this.cur.h = o.h;
        this.cur.vcx = (vw * 0.5 - o.cx) * 1.65;
        this.cur.vcy = (sheetCy - o.cy) * 1.65;
        this.cur.vw = (vw - o.w) * 1.55;
        this.cur.vh = (sheetH - o.h) * 1.55;
        // Khởi tạo Genie Bend tinh tế chuẩn iOS 26/27 (chỉ thu hẹp cạnh gần + uốn cạnh xa, giữ 100% phẳng ngang 2D!)
        this.cur.rx = taperY * 6.5;
        this.cur.ry = 0;
        this.cur.rz = 0;
        this.cur.skX = cornerSign * 3.8;
        this.cur.skY = 0;
        this.cur.vrx = taperY * 18;
        this.cur.vry = 0;
        this.cur.vrz = 0;
        this.cur.vskX = cornerSign * 11;
        this.cur.vskY = 0;
        this.cur.homeBlur = 0;
        this.cur.homeScale = 1.0;
        this.cur.veilOpacity = 1.0;
      }

      this.target.cx = vw * 0.5;
      this.target.cy = sheetCy;
      this.target.w = vw;
      this.target.h = sheetH;
      this.target.rx = 0;
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.skX = 0;
      this.target.skY = 0;

      // Khởi tạo đích bay của màng thumbnail vào ĐÚNG vị trí khung video player (không tràn ra cột đề xuất!)
      const pTarget = this.measureWatchPlayerRect(getWatchFlexyEl(), vw, topH, sheetH);
      if (preserveLivePose) {
        this.vCur.cx = this.cur.cx;
        this.vCur.cy = this.cur.cy;
        this.vCur.w = this.cur.w;
        this.vCur.h = this.cur.h;
        this.vCur.vcx = this.cur.vcx;
        this.vCur.vcy = this.cur.vcy;
        this.vCur.vw = this.cur.vw;
        this.vCur.vh = this.cur.vh;
      } else {
        this.vCur.cx = o.cx;
        this.vCur.cy = o.cy;
        this.vCur.w = o.w;
        this.vCur.h = o.h;
        this.vCur.vcx = (pTarget.cx - o.cx) * 1.65;
        this.vCur.vcy = (pTarget.cy - o.cy) * 1.65;
        this.vCur.vw = (pTarget.w - o.w) * 1.55;
        this.vCur.vh = (pTarget.h - o.h) * 1.55;
      }
      this.vTarget.cx = pTarget.cx;
      this.vTarget.cy = pTarget.cy;
      this.vTarget.w = pTarget.w;
      this.vTarget.h = pTarget.h;

      this.activateHomeBackdrop();
      // Trượt ẩn mượt thanh điều hướng cạnh trái sang trái trong lúc mở video (0 giật bố cục đề xuất!)
      this.slideGuideOut(preserveLivePose);
      if (this.sourceThumbEl && this.sourceThumbEl.isConnected) {
        this.sourceThumbEl.classList.add('yt-lg-ios-source-hidden');
      }

      if (this.openingReuseLiveWatch) {
        // Đảo chiều mượt ngay trên trang Watch sống (không cần ẩn/dựng lại ytd-watch-flexy!)
        document.documentElement.classList.remove('yt-lg-ios-opening-preload');
        document.documentElement.classList.add('yt-lg-ios-watch-active');
      } else {
        // Mở video mới: chỉ bay 2 lớp GPU siêu nhẹ (openFrameEl + veilEl) để 0 khựng frame trong lúc YouTube tải Polymer Watch!
        document.documentElement.classList.remove('yt-lg-ios-watch-active');
        document.documentElement.classList.add('yt-lg-ios-opening-preload');
        if (this.openFrameEl) {
          this.openFrameEl.classList.add('is-active');
        }
        if (this.veilImg && this.sourceThumbSrc) {
          this.veilImg.src = this.sourceThumbSrc;
        }
        if (this.veilEl) {
          this.veilEl.classList.add('is-active');
        }
      }

      playTransitionSfx('open');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    activateHomeBackdrop() {
      const homeEl = (this.homeBrowseEl && this.homeBrowseEl.isConnected) ? this.homeBrowseEl : getHomeBrowseEl();
      if (!homeEl) return;
      this.homeBrowseEl = homeEl;
      const alreadyOn = document.documentElement.classList.contains('yt-lg-ios-home-bg-on');
      if (!alreadyOn) {
        const vw = this.getViewportW();
        const leftPx = this.savedHomeLeft || 0;
        const widthPx = this.savedHomeWidth >= 200 ? this.savedHomeWidth : Math.max(200, vw - leftPx);
        document.documentElement.style.setProperty('--yt-lg-home-left', `${leftPx}px`);
        document.documentElement.style.setProperty('--yt-lg-home-width', `${widthPx}px`);
        document.documentElement.style.setProperty('--yt-lg-home-top', `${this.savedHomeTop || 56}px`);
        document.documentElement.classList.add('yt-lg-ios-home-bg-on');
        // Khi quay từ Watch về (kéo/đóng/switcher): giữ thanh trái ẩn sẵn ngoài mép trái cho đến khi đóng xong mới trượt vào!
        if (this.state !== 'opening') {
          this.slideGuideOut(true);
        }
        // Giữ nguyên đúng vị trí cuộn cũ của Trang chủ YouTube (0px nhảy dọc nhờ top: 56px + padding-top: 0!)
        homeEl.scrollTop = this.savedHomeScrollY;
      }
    }

    /* -----------------------------------------------------------------------
       3. Tương tác vuốt thanh Home Indicator ở đáy màn hình tab!
       ----------------------------------------------------------------------- */
    onIndicatorPointerDown(e) {
      if (!this.isEnabled() || document.fullscreenElement) return;
      if (e.button !== 0) return;

      // Khi đang ở Recent Videos: nắm thanh điều hướng đáy để vuốt 1 lần đưa đúng thẻ chính giữa bay về vị trí cũ trên Trang chủ!
      if (this.state === 'switcher') {
        e.preventDefault();
        e.stopPropagation();
        const liveCards = this.switcherCards.filter((c) => !c.dismissing && !c.removed);
        const focusIdx = clamp(Math.round(this.switcherScroll), 0, Math.max(0, liveCards.length - 1));
        const focusCard = liveCards[focusIdx] || null;
        this.switcherDrag = null;
        this.switcherHomeDrag = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          lastMs: performance.now(),
          vx: 0,
          vy: 0,
          pull: 0,
          focusCard
        };
        playTransitionSfx('grab');
        this.syncIndicatorVisibility();
        return;
      }

      if (!isWatchUrl() && this.state !== 'opening' && this.state !== 'canceling') {
        // Đang ở ngay Trang chủ chính: nắm thanh Home để kéo mở Recent Videos (nếu có) hoặc căng scale rồi tự buông ra (nếu trống)!
        if (isHomeUrl() && (this.state === 'idle' || this.state === 'home-springback')) {
          e.preventDefault();
          e.stopPropagation();
          this.beginHomeScreenBarDrag(e);
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      this.ensureOverlayElements();
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const watchEl = getWatchFlexyEl();
      this.watchEl = watchEl;

      // Ngắt ngang phi tuyến: nếu đang mở/hủy dở thì bắt ngay tọa độ sống!
      const wasActive = this.state === 'opening' || this.state === 'canceling';
      if (!wasActive) {
        this.cur.cx = vw * 0.5;
        this.cur.cy = sheetCy;
        this.cur.w = vw;
        this.cur.h = sheetH;
        this.cur.vcx = 0;
        this.cur.vcy = 0;
        this.cur.vw = 0;
        this.cur.vh = 0;
        this.cur.rx = 0;
        this.cur.ry = 0;
        this.cur.rz = 0;
        this.cur.vrx = 0;
        this.cur.vry = 0;
        this.cur.vrz = 0;
        this.cur.skX = 0;
        this.cur.skY = 0;
        this.cur.vskX = 0;
        this.cur.vskY = 0;
        this.cur.homeBlur = 1;
        this.cur.homeScale = 0.935;
        this.cur.veilOpacity = 0;
        // Đặt target trùng 100% vị trí hiện tại để lúc vừa chạm tay (chưa kéo) KHÔNG có bất kỳ cú nháy hay viền nào!
        this.target.cx = vw * 0.5;
        this.target.cy = sheetCy;
        this.target.w = vw;
        this.target.h = sheetH;
        this.target.rx = 0;
        this.target.ry = 0;
        this.target.rz = 0;
        this.target.skX = 0;
        this.target.skY = 0;
        this.lastHomeScale = -1;
      }

      // Lưu đúng vị trí cuộn hiện tại của trang Watch (vd đang đọc bình luận) TRƯỚC khi cố định ytd-watch-flexy!
      if (!wasActive) {
        this.savedWatchScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      }
      this.activateHomeBackdrop();
      document.documentElement.classList.remove('yt-lg-ios-opening-preload');
      document.documentElement.classList.add('yt-lg-ios-watch-active', 'yt-lg-ios-transitioning');
      if (watchEl && this.savedWatchScrollY > 0) {
        watchEl.scrollTop = this.savedWatchScrollY;
      }

      // Tìm đúng thẻ đích trên Trang chủ: ưu tiên thẻ video gốc (launchHomeThumbEl) nếu video hiện tại là video đề xuất không nằm trên Home!
      const curVid = new URLSearchParams(window.location.search).get('v') || this.sourceVideoId;
      if (curVid) this.sourceVideoId = curVid;
      let matchedThumb = null;
      let matchedCard = null;
      let matchedSrc = '';
      if (this.homeBrowseEl && curVid) {
        const foundCur = findHomeThumbByVideoId(this.homeBrowseEl, curVid);
        if (foundCur) {
          matchedCard = foundCur.card;
          matchedThumb = foundCur.thumb;
          matchedSrc = getThumbImgSrc(foundCur.card, curVid);
        }
      }
      if (!matchedThumb && this.launchHomeThumbEl && this.launchHomeThumbEl.isConnected) {
        matchedThumb = this.launchHomeThumbEl;
        matchedCard = this.launchHomeCardEl;
        matchedSrc = this.launchHomeThumbSrc;
      } else if (!matchedThumb && this.homeBrowseEl && this.launchHomeVideoId) {
        const foundOrig = findHomeThumbByVideoId(this.homeBrowseEl, this.launchHomeVideoId);
        if (foundOrig) {
          matchedCard = foundOrig.card;
          matchedThumb = foundOrig.thumb;
          matchedSrc = getThumbImgSrc(foundOrig.card, this.launchHomeVideoId) || this.launchHomeThumbSrc;
        }
      }
      if (matchedThumb) {
        this.sourceCardEl = matchedCard;
        this.sourceThumbEl = matchedThumb;
        this.sourceThumbEl.classList.add('yt-lg-ios-source-hidden');
        if (matchedSrc) this.sourceThumbSrc = matchedSrc;
      }
      if (this.veilImg && this.sourceThumbSrc) {
        this.veilImg.src = this.sourceThumbSrc;
      }

      // Lưu ngay mốc thời gian chính xác của video hiện tại + chuẩn bị các thẻ video gần đây phía sau khi nắm giữ thanh Home!
      if (isWatchUrl()) {
        this.saveCurrentVideoProgress({ promoteToNewest: true });
      }
      this.clearSwitcherLayer();
      const earlierVideos = this.recentVideos.filter((it) => it.videoId !== curVid);
      if (this.switcherLayerEl && earlierVideos.length > 0) {
        const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);
        for (let i = 0; i < earlierVideos.length; i++) {
          const entry = earlierVideos[i];
          const el = this.buildSwitcherCardDom(entry);
          el.style.width = `${cardW}px`;
          el.style.height = `${cardH}px`;
          el.style.opacity = '0';
          el.style.zIndex = String(10 + i);
          this.switcherLayerEl.appendChild(el);
          this.dragPeekCards.push({
            entry,
            el,
            vis: 0,
            vVis: 0,
            cardW,
            cardH
          });
        }
        this.switcherLayerEl.classList.add('is-active');
      }

      this.state = 'dragging';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.drag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastMs: this.stateStartMs,
        vx: 0,
        vy: 0,
        maxUp: 0,
        switcherEngaged: false,
        holdSinceMs: 0,
        peeledCount: 0,
        peelNorm: 0
      };

      playTransitionSfx('grab');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    onWindowPointerMove(e) {
      if (this.state === 'home-dragging' && this.homeDrag) {
        this.onHomeBarPointerMove(e);
        return;
      }
      if (this.state === 'switcher' && this.switcherHomeDrag) {
        const hd = this.switcherHomeDrag;
        const now = performance.now();
        const dt = Math.max(0.004, Math.min(0.05, (now - hd.lastMs) / 1000));
        const ivx = (e.clientX - hd.lastX) / dt;
        const ivy = (e.clientY - hd.lastY) / dt;
        hd.vx = hd.vx * 0.52 + ivx * 0.48;
        hd.vy = hd.vy * 0.52 + ivy * 0.48;
        hd.lastX = e.clientX;
        hd.lastY = e.clientY;
        hd.lastMs = now;
        const dy = e.clientY - hd.startY;
        const upDist = Math.max(0, -dy);
        hd.pull = clamp(upDist / 135, 0, 1);
        if (hd.focusCard && !hd.focusCard.dismissing && !hd.focusCard.removed) {
          hd.focusCard.yOff = dy < 0 ? (-upDist * 0.65) : (dy * 0.14);
          hd.focusCard.vyOff = 0;
        }
        return;
      }
      if (this.state === 'switcher' && this.switcherDrag) {
        this.onSwitcherPointerMove(e);
        return;
      }
      if (this.state !== 'dragging' || !this.drag) return;
      const now = performance.now();
      const dt = Math.max(0.004, Math.min(0.05, (now - this.drag.lastMs) / 1000));
      const instVx = (e.clientX - this.drag.lastX) / dt;
      const instVy = (e.clientY - this.drag.lastY) / dt;
      // Làm mượt vận tốc kiểu iOS UIPanGestureRecognizer
      this.drag.vx = this.drag.vx * 0.55 + instVx * 0.45;
      this.drag.vy = this.drag.vy * 0.55 + instVy * 0.45;
      this.drag.lastX = e.clientX;
      this.drag.lastY = e.clientY;
      this.drag.lastMs = now;

      const dx = e.clientX - this.drag.startX;
      const dy = e.clientY - this.drag.startY;
      const upDist = Math.max(0, -dy);
      this.drag.maxUp = Math.max(this.drag.maxUp, upDist);

      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;

      // Đường cong đàn hồi rubber-band chuẩn iOS 27
      const pull = 1 - Math.exp(-upDist / 260);
      const downRubber = dy > 0 ? Math.min(24, dy * 0.14) : 0;
      const scale = clamp(1 - 0.54 * pull, 0.42, 1.0);

      this.target.w = vw * scale;
      this.target.h = sheetH * scale;
      this.target.cx = vw * 0.5 + dx * (0.42 + 0.36 * pull);
      this.target.cy = sheetCy - upDist * 0.44 + downRubber;

      // Genie Bend phẳng 2D tinh tế khi kéo thanh Home lên (giữ ngang phẳng tuyệt đối, không nghiêng 3D giả!)
      const normDx = clamp(dx / Math.max(220, vw * 0.38), -1, 1);
      this.target.rx = clamp(pull * 6.5, 0, 8.5);
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.skX = clamp(-normDx * 4.2 * pull, -5.5, 5.5);
      this.target.skY = 0;
    }

    onWindowPointerUp(e) {
      if (this.state === 'home-dragging' && this.homeDrag) {
        this.onHomeBarPointerUp(e);
        return;
      }
      if (this.state === 'switcher' && this.switcherHomeDrag) {
        const hd = this.switcherHomeDrag;
        this.switcherHomeDrag = null;
        this.syncIndicatorVisibility();
        const dy = (e && Number.isFinite(e.clientY) ? e.clientY : hd.lastY) - hd.startY;
        const upDist = Math.max(0, -dy);
        if (upDist >= 30 || hd.vy < -280) {
          this.closeSwitcherToHome(hd.vx, Math.min(hd.vy, -460), hd.focusCard);
        }
        return;
      }
      if (this.state === 'switcher' && this.switcherDrag) {
        this.onSwitcherPointerUp(e);
        return;
      }
      if (this.state !== 'dragging' || !this.drag) return;
      const dragRef = this.drag;
      const dx = (e && Number.isFinite(e.clientX) ? e.clientX : dragRef.lastX) - dragRef.startX;
      const dy = (e && Number.isFinite(e.clientY) ? e.clientY : dragRef.lastY) - dragRef.startY;
      const upDist = Math.max(0, -dy);
      const vx = dragRef.vx;
      const vy = dragRef.vy;
      const engaged = Boolean(dragRef.switcherEngaged);
      const peelNorm = Number(dragRef.peelNorm) || 0;
      this.drag = null;

      // Nếu chỉ tap nhẹ (< 10px) -> nhún gợi ý nhẹ lên rồi nẩy về Watch
      if (upDist < 10 && Math.abs(dx) < 12) {
        this.clearSwitcherLayer();
        this.cur.vcy -= 380;
        this.cur.vrx += 34;
        this.cancelSwipeToWatch();
        return;
      }

      // Quy tắc 1: Đang nắm giữ để các Video gần đây thu vào (chưa kéo xa tách hết ra & không hất quá nhanh) -> khóa vào iOS App Switcher!
      if (engaged && peelNorm < 0.55 && vy > -460) {
        this.enterAppSwitcher();
        return;
      }

      // Quy tắc 2: Đã kéo xa tách lần lượt video gần đây ra khỏi nó HOẶC hất nhanh lên trên -> đóng thẳng về Trang chủ chính!
      this.clearSwitcherLayer();
      const shouldGoHome = (upDist > 135 && vy < 240) || (upDist > 42 && vy < -360);
      if (shouldGoHome) {
        this.commitSwipeToHome(vx, vy);
      } else {
        this.cancelSwipeToWatch(vx, vy);
      }
    }

    /* -----------------------------------------------------------------------
       3b. Chế độ iOS App Switcher (Recent Videos: lướt ngang, vuốt lên xoá, bấm xem tiếp đúng mốc thời gian!)
       ----------------------------------------------------------------------- */
    getSwitcherCardSize(vw, sheetH) {
      const cardW = clamp(Math.round(vw * 0.64), 460, 1080);
      const cardH = Math.min(Math.round(window.innerHeight * 0.68), Math.round(cardW * (sheetH / Math.max(1, vw))));
      return { cardW, cardH };
    }

    /* -----------------------------------------------------------------------
       3c. Nắm giữ thanh điều hướng NGAY TẠI TRANG CHỦ CHÍNH (chuẩn iOS 27):
           - Có Recent Videos -> scale nền Trang chủ + thu trượt Recent Videos vào từ mép trái -> thả ra mở App Switcher!
           - Không có Recent Videos -> nén scale Trang chủ đàn hồi theo lực kéo; cố kéo xa quá ngưỡng -> tự buông ra nẩy về 1.0!
       ----------------------------------------------------------------------- */
    beginHomeScreenBarDrag(e) {
      this.ensureOverlayElements();
      const homeEl = getHomeBrowseEl();
      if (!homeEl) return;
      const vw = this.getViewportW();
      const mast = document.querySelector('#masthead-container');
      this.savedHomeTop = (mast && mast.offsetHeight >= 40) ? Math.round(mast.offsetHeight) : 56;
      const topH = this.savedHomeTop;
      const sheetH = Math.max(200, window.innerHeight - topH);

      if (this.state !== 'home-springback') {
        this.savedHomeScrollY = window.scrollY || document.documentElement.scrollTop || 0;
        this.captureHomeGuideState();
        const hr = homeEl.getBoundingClientRect();
        if (hr.width >= 200) {
          this.savedHomeLeft = Math.max(0, Math.round(hr.left));
          this.savedHomeWidth = Math.round(hr.width);
        }
        this.homeSpring = { scale: 1, vScale: 0, ty: 0, vTy: 0, blur: 0 };
      }

      this.homeBrowseEl = homeEl;
      this.lastHomeScale = -1;
      const leftPx = this.savedHomeLeft || 0;
      const widthPx = this.savedHomeWidth >= 200 ? this.savedHomeWidth : Math.max(200, vw - leftPx);
      document.documentElement.style.setProperty('--yt-lg-home-left', `${leftPx}px`);
      document.documentElement.style.setProperty('--yt-lg-home-width', `${widthPx}px`);
      document.documentElement.style.setProperty('--yt-lg-home-top', `${topH}px`);
      document.documentElement.classList.add('yt-lg-ios-home-bg-on', 'yt-lg-ios-transitioning');
      homeEl.scrollTop = this.savedHomeScrollY;

      const hasRecent = this.recentVideos.length > 0;
      this.clearSwitcherLayer();
      if (hasRecent && this.switcherLayerEl) {
        const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);
        for (let i = 0; i < this.recentVideos.length; i++) {
          const entry = this.recentVideos[i];
          const el = this.buildSwitcherCardDom(entry);
          el.style.width = `${cardW}px`;
          el.style.height = `${cardH}px`;
          el.style.opacity = '0';
          el.style.zIndex = String(10 + i);
          this.switcherLayerEl.appendChild(el);
          this.dragPeekCards.push({
            entry,
            el,
            vis: 0,
            vVis: 0,
            cardW,
            cardH
          });
        }
        this.switcherLayerEl.classList.add('is-active');
      }

      this.state = 'home-dragging';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.homeDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastMs: this.stateStartMs,
        vx: 0,
        vy: 0,
        hasRecent,
        switcherEngaged: false,
        guideSlidOut: false,
        holdSinceMs: 0
      };

      playTransitionSfx('grab');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    onHomeBarPointerMove(e) {
      const hd = this.homeDrag;
      if (!hd) return;
      const now = performance.now();
      const dt = Math.max(0.004, Math.min(0.05, (now - hd.lastMs) / 1000));
      const ivx = (e.clientX - hd.lastX) / dt;
      const ivy = (e.clientY - hd.lastY) / dt;
      hd.vx = hd.vx * 0.52 + ivx * 0.48;
      hd.vy = hd.vy * 0.52 + ivy * 0.48;
      hd.lastX = e.clientX;
      hd.lastY = e.clientY;
      hd.lastMs = now;

      const dy = e.clientY - hd.startY;
      const upDist = Math.max(0, -dy);
      const vh = window.innerHeight;

      if (!hd.guideSlidOut && hd.hasRecent && upDist > 22) {
        hd.guideSlidOut = true;
        this.slideGuideOut(false);
      }

      // Nếu KHÔNG có Recent Videos nào: cố vuốt vượt quá ngưỡng căng (~170px) -> TỰ BUÔNG RA đàn hồi bật về 1.0 chuẩn iOS 27!
      const emptyBreakawayY = Math.min(175, Math.max(125, vh * 0.21));
      if (!hd.hasRecent && upDist > emptyBreakawayY) {
        this.releaseHomeBarSpringback(true);
      }
    }

    onHomeBarPointerUp(e) {
      const hd = this.homeDrag;
      if (!hd) return;
      const dy = (e && Number.isFinite(e.clientY) ? e.clientY : hd.lastY) - hd.startY;
      const upDist = Math.max(0, -dy);
      const engaged = Boolean(hd.switcherEngaged);
      const hasRecent = Boolean(hd.hasRecent);
      const guideSlid = Boolean(hd.guideSlidOut);
      this.homeDrag = null;

      if (hasRecent && (engaged || upDist >= 52)) {
        // Mở thẳng giao diện Recent Videos từ Trang chủ chính!
        this.switcherOpenedFromHome = true;
        this.cur.homeScale = this.homeSpring.scale;
        this.cur.homeBlur = this.homeSpring.blur;
        this.enterAppSwitcher();
        return;
      }

      this.releaseHomeBarSpringback(false, guideSlid);
    }

    releaseHomeBarSpringback(autoReleased = false, hadGuideSlid = false) {
      const wasGuideSlid = hadGuideSlid || Boolean(this.homeDrag && this.homeDrag.guideSlidOut);
      this.homeDrag = null;
      this.clearSwitcherLayer();
      this.state = 'home-springback';
      this.stateStartMs = performance.now();
      this.homeSpring.hadGuideSlid = wasGuideSlid;
      if (autoReleased) {
        // Lực bật nẩy khi tự buông ra vì kéo quá ngưỡng lúc không có Recent Videos!
        this.homeSpring.vScale += 1.05;
        this.homeSpring.vTy += 160;
      }
      playTransitionSfx('cancel');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    stepHomeBarDragFrame(nowMs, dt, vw, topH, sheetH) {
      const vh = window.innerHeight;
      const sheetCy = topH + sheetH * 0.5;

      if (this.state === 'home-dragging' && this.homeDrag) {
        const hd = this.homeDrag;
        const idleMs = nowMs - hd.lastMs;
        if (idleMs > 40) {
          const kd = Math.exp(-18 * dt);
          hd.vx *= kd;
          hd.vy *= kd;
        }
        const dx = hd.lastX - hd.startX;
        const dy = hd.lastY - hd.startY;
        const upDist = Math.max(0, -dy);
        const speed = Math.hypot(hd.vx, hd.vy);

        // Trang chủ chính co scale & nâng nhẹ theo lực kéo từ thanh điều hướng (giống iOS 27!)
        const pull = 1 - Math.exp(-upDist / (hd.hasRecent ? 210 : 250));
        const downRubber = dy > 0 ? Math.min(12, dy * 0.08) : 0;
        const targetScale = hd.hasRecent
          ? clamp(1.0 - 0.072 * pull, 0.922, 1.0)
          : clamp(1.0 - 0.056 * pull, 0.940, 1.0);
        const targetTy = hd.hasRecent
          ? (-upDist * 0.04 + downRubber)
          : (-upDist * 0.085 + downRubber);
        const targetBlur = hd.hasRecent ? clamp(pull * 0.96, 0, 1) : clamp(pull * 0.24, 0, 0.28);

        const ss = stepSpringScalar(this.homeSpring.scale, this.homeSpring.vScale, targetScale, 0.11, 0.92, dt);
        this.homeSpring.scale = ss.val;
        this.homeSpring.vScale = ss.vel;
        const st = stepSpringScalar(this.homeSpring.ty, this.homeSpring.vTy, targetTy, 0.11, 0.92, dt);
        this.homeSpring.ty = st.val;
        this.homeSpring.vTy = st.vel;
        this.homeSpring.blur += (targetBlur - this.homeSpring.blur) * (1 - Math.exp(-18 * dt));

        if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
          this.homeBrowseEl.style.transform = `translate3d(0, ${this.homeSpring.ty.toFixed(2)}px, 0) scale(${this.homeSpring.scale.toFixed(4)})`;
        }
        if (this.scrimEl) {
          if (this.homeSpring.blur > 0.01) {
            this.scrimEl.classList.add('is-active');
            this.scrimEl.style.opacity = this.homeSpring.blur.toFixed(3);
          } else {
            this.scrimEl.classList.remove('is-active');
            this.scrimEl.style.opacity = '0';
          }
        }

        // Nếu có Recent Videos: nắm giữ hoặc kéo lên đủ ngưỡng -> trượt các thẻ video gần đây vào từ cạnh trái kèm hạt 3D!
        if (hd.hasRecent) {
          if ((upDist >= 34 && (speed < 280 || idleMs > 65)) || upDist >= 64) {
            if (!hd.holdSinceMs) hd.holdSinceMs = nowMs;
            if (!hd.switcherEngaged && (upDist >= 64 || (nowMs - hd.holdSinceMs) >= 75)) {
              hd.switcherEngaged = true;
              playTransitionSfx('switcherTick');
            }
          } else if (upDist < 20) {
            hd.holdSinceMs = 0;
            hd.switcherEngaged = false;
          }

          const cards = this.dragPeekCards;
          const M = cards.length;
          for (let i = 0; i < M; i++) {
            const c = cards[i];
            const targetVis = hd.switcherEngaged ? 1 : clamp((upDist - 18) / 55, 0, 0.45);
            const sp = stepSpringScalar(c.vis, c.vVis, targetVis, 0.22, 0.86, dt);
            c.vis = clamp(sp.val, 0, 1.05);
            c.vVis = sp.vel;

            const distFromNewest = (M - 1) - i;
            const targetX = vw * 0.5 - c.cardW * 0.36 * Math.pow(distFromNewest, 0.80) + dx * 0.24;
            const entryShift = c.cardW * 0.85 * (1 - clamp(c.vis, 0, 1));
            const cx = targetX - entryShift;
            const cy = sheetCy + 18 - upDist * 0.14;
            const scale = clamp(1 / (1 + distFromNewest * 0.115), 0.64, 1.0) * (0.86 + 0.14 * clamp(c.vis, 0, 1));
            const opacity = clamp(c.vis, 0, 1) * clamp(1 - distFromNewest * 0.18, 0.22, 1);

            c.lastCx = cx;
            c.lastCy = cy;
            c.lastScale = scale;
            c.lastOpacity = opacity;

            if (opacity > 0.01) {
              const tx = cx - c.cardW * 0.5;
              const ty = cy - c.cardH * 0.5;
              c.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
              c.el.style.opacity = opacity.toFixed(3);
            } else {
              c.el.style.opacity = '0';
            }
          }
          const partOp = hd.switcherEngaged ? 0.9 : clamp(pull * 0.5, 0, 0.5);
          this.stepAndRenderParticles(dt, vw, vh, partOp, hd.vx * 0.65, hd.vy * 0.55);
        }
        return;
      }

      // Pha home-springback: nẩy đàn hồi mượt Trang chủ về đúng scale(1.0) sau khi buông tay hoặc tự buông ra!
      const ss = stepSpringScalar(this.homeSpring.scale, this.homeSpring.vScale, 1.0, 0.30, 0.72, dt);
      this.homeSpring.scale = ss.val;
      this.homeSpring.vScale = ss.vel;
      const st = stepSpringScalar(this.homeSpring.ty, this.homeSpring.vTy, 0, 0.30, 0.74, dt);
      this.homeSpring.ty = st.val;
      this.homeSpring.vTy = st.vel;
      this.homeSpring.blur *= Math.exp(-18 * dt);

      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        this.homeBrowseEl.style.transform = `translate3d(0, ${this.homeSpring.ty.toFixed(2)}px, 0) scale(${this.homeSpring.scale.toFixed(4)})`;
      }
      if (this.scrimEl) {
        if (this.homeSpring.blur > 0.008) {
          this.scrimEl.classList.add('is-active');
          this.scrimEl.style.opacity = this.homeSpring.blur.toFixed(3);
        } else {
          this.scrimEl.classList.remove('is-active');
          this.scrimEl.style.opacity = '0';
        }
      }

      const settled =
        Math.abs(this.homeSpring.scale - 1.0) < 0.0012 &&
        Math.abs(this.homeSpring.vScale) < 0.025 &&
        Math.abs(this.homeSpring.ty) < 0.6 &&
        Math.abs(this.homeSpring.vTy) < 12;

      if (settled || (nowMs - this.stateStartMs) > 900) {
        const hadGuideSlid = Boolean(this.homeSpring.hadGuideSlid);
        this.state = 'idle';
        this.stopLoop();
        const restoreScroll = this.savedHomeScrollY;
        this.cleanupTransitionClasses({ keepGuideOutForSlideIn: hadGuideSlid });
        if (restoreScroll > 0 && isHomeUrl()) {
          window.scrollTo({ top: restoreScroll, left: 0, behavior: 'instant' });
        }
        if (hadGuideSlid && isHomeUrl()) {
          this.slideGuideInAfterClose();
        }
        this.syncIndicatorVisibility();
      }
    }

    enterAppSwitcher() {
      this.ensureOverlayElements();
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);

      // GIỮ NGUYÊN video hiện tại đang phát sống trong khung Watch (KHÔNG dừng video, KHÔNG biến thành thumbnail tĩnh!)
      if (isWatchUrl()) {
        this.saveCurrentVideoProgress({ promoteToNewest: true });
      }

      // Lưu lại vị trí đang hiển thị của các thẻ peek cũ để nối animation liền mạch không giật
      const prevPosByVid = new Map();
      for (let i = 0; i < this.dragPeekCards.length; i++) {
        const pc = this.dragPeekCards[i];
        prevPosByVid.set(pc.entry.videoId, {
          x: pc.lastCx !== undefined ? pc.lastCx : (vw * 0.2),
          y: pc.lastCy !== undefined ? pc.lastCy : sheetCy,
          scale: pc.lastScale || 0.85,
          opacity: pc.lastOpacity !== undefined ? pc.lastOpacity : 0.8
        });
      }

      const curVid = isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || this.sourceVideoId) : this.sourceVideoId;
      if (curVid) {
        prevPosByVid.set(curVid, {
          x: this.cur.cx || vw * 0.5,
          y: this.cur.cy || sheetCy,
          scale: clamp((this.cur.w || cardW) / Math.max(1, cardW), 0.55, 1.35),
          opacity: 1
        });
      }

      const keepParticleOp = this.particleOpacity;
      const keepWindX = this.particleWindX;
      const keepWindY = this.particleWindY;
      this.clearSwitcherLayer();
      this.particleOpacity = keepParticleOp;
      this.particleWindX = keepWindX;
      this.particleWindY = keepWindY;
      if (!this.switcherLayerEl) return;

      const list = this.recentVideos.slice();
      if (list.length === 0 && curVid) {
        const fallbackEntry = this.saveCurrentVideoProgress({ promoteToNewest: true, explicitVid: curVid });
        if (fallbackEntry) list.push(fallbackEntry);
      }

      this.switcherCards = [];
      const liveWatchAvailable = Boolean(isWatchUrl() && curVid && getWatchFlexyEl());
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const isLiveWatch = Boolean(liveWatchAvailable && entry.videoId === curVid);
        let el;
        if (isLiveWatch && this.liveSwitcherHitEl) {
          // Thẻ video hiện tại dùng chính ytd-watch-flexy đang chạy sống + hộp bắt tương tác trong suốt & tiêu đề phía trên!
          el = this.liveSwitcherHitEl;
          el.textContent = '';
          el.dataset.vid = entry.videoId;
          el.style.width = `${cardW}px`;
          el.style.height = `${cardH}px`;
          const header = document.createElement('div');
          header.className = 'yt-lg-ios-sw-header';
          const titleSpan = document.createElement('span');
          titleSpan.className = 'yt-lg-ios-sw-title';
          titleSpan.textContent = entry.title || entry.videoId;
          header.appendChild(titleSpan);
          el.appendChild(header);
          el.classList.add('is-active');
        } else {
          el = this.buildSwitcherCardDom(entry);
          el.style.width = `${cardW}px`;
          el.style.height = `${cardH}px`;
          this.switcherLayerEl.appendChild(el);
        }
        const prev = prevPosByVid.get(entry.videoId);
        this.switcherCards.push({
          entry,
          el,
          isLiveWatch,
          slot: i,
          vSlot: 0,
          x: prev ? prev.x : (vw * 0.15),
          vx: 0,
          y: prev ? prev.y : sheetCy,
          vy: 0,
          yOff: 0,
          vyOff: 0,
          scale: prev ? prev.scale : 0.84,
          vScale: 0,
          opacity: prev ? prev.opacity : 0,
          dismissing: false,
          removed: false
        });
      }

      this.activeVideoDismissedInSwitcher = false;
      const lastIdx = Math.max(0, this.switcherCards.length - 1);
      this.switcherScroll = lastIdx;
      this.switcherTargetScroll = lastIdx;
      this.switcherScrollVel = 0;
      this.particleLastScroll = lastIdx;
      this.switcherDrag = null;

      this.state = 'switcher';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.activateHomeBackdrop();
      document.documentElement.classList.add('yt-lg-ios-switcher-open', 'yt-lg-ios-transitioning');
      document.documentElement.classList.remove('yt-lg-ios-closing', 'yt-lg-ios-opening-preload', 'yt-lg-ios-switcher-live-dismissed');
      if (liveWatchAvailable) {
        document.documentElement.classList.add('yt-lg-ios-watch-active');
      } else {
        document.documentElement.classList.remove('yt-lg-ios-watch-active');
      }
      this.switcherLayerEl.classList.add('is-active', 'is-interactive');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    onSwitcherPointerDown(e) {
      if (this.state !== 'switcher' || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const wrap = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('.yt-lg-ios-sw-card-wrap, .yt-lg-ios-live-hit')
        : null;
      const cardObj = wrap
        ? this.switcherCards.find((c) => c.el === wrap && !c.dismissing && !c.removed)
        : null;

      this.switcherDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastMs: performance.now(),
        vx: 0,
        vy: 0,
        axis: '', // 'x' (lướt ngang deck) | 'y' (vuốt dọc lên để xoá 1 thẻ!)
        card: cardObj,
        startScroll: this.switcherScroll,
        moved: false
      };
      this.switcherScrollVel = 0;
      if (this.switcherLayerEl) {
        this.switcherLayerEl.classList.add('is-panning');
      }
      if (this.liveSwitcherHitEl) {
        this.liveSwitcherHitEl.classList.add('is-panning');
      }
    }

    onSwitcherPointerMove(e) {
      const sd = this.switcherDrag;
      if (!sd) return;
      const now = performance.now();
      const dt = Math.max(0.004, Math.min(0.05, (now - sd.lastMs) / 1000));
      const ivx = (e.clientX - sd.lastX) / dt;
      const ivy = (e.clientY - sd.lastY) / dt;
      sd.vx = sd.vx * 0.52 + ivx * 0.48;
      sd.vy = sd.vy * 0.52 + ivy * 0.48;
      sd.lastX = e.clientX;
      sd.lastY = e.clientY;
      sd.lastMs = now;

      const dx = e.clientX - sd.startX;
      const dy = e.clientY - sd.startY;
      if (!sd.moved && Math.hypot(dx, dy) > 8) {
        sd.moved = true;
      }
      if (!sd.axis && Math.hypot(dx, dy) > 10) {
        if (sd.card && dy < 0 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          sd.axis = 'y';
        } else {
          sd.axis = 'x';
        }
      }

      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const { cardW } = this.getSwitcherCardSize(vw, sheetH);
      const stepPx = Math.max(180, cardW * 0.56);

      if (sd.axis === 'y' && sd.card) {
        // Kéo thẻ lên để xoá (nhún nhẹ nếu kéo xuống)
        sd.card.yOff = dy < 0 ? dy : dy * 0.16;
        sd.card.vyOff = 0;
      } else if (sd.axis === 'x') {
        const liveCount = this.switcherCards.filter((c) => !c.dismissing && !c.removed).length;
        const maxIdx = Math.max(0, liveCount - 1);
        let rawScroll = sd.startScroll - dx / stepPx;
        // Đàn hồi rubber-band ở 2 đầu danh sách thẻ
        if (rawScroll < 0) rawScroll = rawScroll * 0.28;
        else if (rawScroll > maxIdx) rawScroll = maxIdx + (rawScroll - maxIdx) * 0.28;
        this.switcherScroll = rawScroll;
        this.switcherTargetScroll = clamp(rawScroll, 0, maxIdx);
      }
    }

    onSwitcherPointerUp(e) {
      const sd = this.switcherDrag;
      this.switcherDrag = null;
      if (this.switcherLayerEl) {
        this.switcherLayerEl.classList.remove('is-panning');
      }
      if (this.liveSwitcherHitEl) {
        this.liveSwitcherHitEl.classList.remove('is-panning');
      }
      if (!sd) return;

      const dx = (e && Number.isFinite(e.clientX) ? e.clientX : sd.lastX) - sd.startX;
      const dy = (e && Number.isFinite(e.clientY) ? e.clientY : sd.lastY) - sd.startY;
      const liveCards = this.switcherCards.filter((c) => !c.dismissing && !c.removed);
      const maxIdx = Math.max(0, liveCards.length - 1);

      // 1. Chạm / click (không kéo)
      if (!sd.moved) {
        if (sd.card) {
          this.selectSwitcherCard(sd.card);
        } else {
          // Chạm ra vùng nền mờ ngoài thẻ -> đóng về Trang chủ chính!
          this.closeSwitcherToHome();
        }
        return;
      }

      // 2. Vuốt dọc lên trên 1 thẻ -> kiểm tra ngưỡng xoá thẻ!
      if (sd.axis === 'y' && sd.card) {
        const shouldDismiss = dy < -95 || (dy < -36 && sd.vy < -440);
        if (shouldDismiss) {
          this.dismissSwitcherCard(sd.card, sd.vy);
        } else {
          sd.card.vyOff = clamp(sd.vy * 0.35, -600, 600);
        }
        return;
      }

      // 3. Thả sau khi lướt ngang -> quán tính + snap nhẹ về thẻ gần nhất
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const { cardW } = this.getSwitcherCardSize(vw, sheetH);
      const stepPx = Math.max(180, cardW * 0.56);
      const scrollVel = -sd.vx / stepPx;
      this.switcherScrollVel = clamp(scrollVel, -14, 14);
      const projected = this.switcherScroll + this.switcherScrollVel * 0.14;
      this.switcherTargetScroll = clamp(Math.round(projected), 0, maxIdx);
    }

    onSwitcherWheel(e) {
      if (this.state !== 'switcher') return;
      e.preventDefault();
      e.stopPropagation();
      const liveCount = this.switcherCards.filter((c) => !c.dismissing && !c.removed).length;
      const maxIdx = Math.max(0, liveCount - 1);
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this.switcherTargetScroll = clamp(this.switcherTargetScroll + delta * 0.0042, 0, maxIdx);
    }

    dismissSwitcherCard(cardObj, flickVy = -800) {
      if (!cardObj || cardObj.dismissing || cardObj.removed) return;
      cardObj.dismissing = true;
      cardObj.vyOff = Math.min(-1350, flickVy * 0.85);
      cardObj.el.classList.add('is-dismissing');
      // Tạo luồng gió hất lên mượt theo cú vuốt xoá thẻ!
      this.particleWindY = Math.min(this.particleWindY - 520, clamp(flickVy * 0.75, -1350, -420));
      playTransitionSfx('dismissCard');

      const curWatchVid = isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || '') : '';
      if (cardObj.isLiveWatch || cardObj.entry.videoId === curWatchVid) {
        this.activeVideoDismissedInSwitcher = true;
        // Chỉ khi người dùng vuốt lên XOÁ chính thẻ đang phát mới tắt âm thanh video đó
        const vEl = document.querySelector('ytd-watch-flexy video.html5-main-video');
        if (vEl && !vEl.paused) {
          try { vEl.pause(); } catch (_err) { /* ignore */ }
        }
      }

      // Xoá khỏi danh sách Recent Videos & đồng bộ sessionStorage
      const rmIdx = this.recentVideos.findIndex((it) => it.videoId === cardObj.entry.videoId);
      if (rmIdx >= 0) {
        this.recentVideos.splice(rmIdx, 1);
        saveRecentVideosToSession(this.recentVideos);
      }

      // Đánh lại vị trí slot cho các thẻ còn lại để bên nào xoá thì video còn lại trượt mượt ngay vào tâm mắt!
      const remaining = this.switcherCards.filter((c) => !c.dismissing && !c.removed);
      if (remaining.length === 0) {
        // Đã xoá hết toàn bộ video gần đây -> tự đóng mượt về Trang chủ chính!
        window.setTimeout(() => {
          if (this.state === 'switcher') {
            this.closeSwitcherToHome();
          }
        }, 170);
        return;
      }
      const maxIdx = Math.max(0, remaining.length - 1);
      this.switcherTargetScroll = clamp(Math.round(this.switcherTargetScroll), 0, maxIdx);
    }

    selectSwitcherCard(cardObj) {
      if (!cardObj || cardObj.dismissing || cardObj.removed) return;
      const entry = cardObj.entry;
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);
      const curWatchVid = isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || '') : '';

      const startRect = {
        cx: cardObj.x,
        cy: cardObj.y + cardObj.yOff,
        w: cardW * cardObj.scale,
        h: cardH * cardObj.scale
      };

      // Trường hợp 1: Bấm lại đúng video hiện đang tải sẵn trên trang Watch -> đưa về cuối danh sách & phóng mượt về lại ngay không tải lại!
      if (entry.videoId === curWatchVid && !this.activeVideoDismissedInSwitcher) {
        const curIdx = this.recentVideos.findIndex((it) => it.videoId === entry.videoId);
        if (curIdx >= 0 && curIdx !== this.recentVideos.length - 1) {
          this.recentVideos.splice(curIdx, 1);
          this.recentVideos.push(entry);
          saveRecentVideosToSession(this.recentVideos);
        }
        this.clearSwitcherLayer();
        this.cur.cx = startRect.cx;
        this.cur.cy = startRect.cy;
        this.cur.w = startRect.w;
        this.cur.h = startRect.h;
        this.cur.vcx = 0;
        this.cur.vcy = 0;
        this.cur.vw = 0;
        this.cur.vh = 0;
        this.cur.rx = 0;
        this.cur.skX = 0;
        this.cur.homeBlur = 1;
        this.cur.homeScale = 0.935;
        document.documentElement.classList.add('yt-lg-ios-watch-active', 'yt-lg-ios-transitioning');
        const vEl = document.querySelector('ytd-watch-flexy video.html5-main-video');
        if (vEl && vEl.paused) {
          try { vEl.play().catch(() => {}); } catch (_err) { /* ignore */ }
        }
        this.cancelSwipeToWatch(0, 0);
        return;
      }

      // Trường hợp 2: Bấm chọn một video khác trong Recent Videos -> mở mượt từ đúng vị trí thẻ & tiếp tục đúng mốc thời gian đã lưu!
      const idx = this.recentVideos.findIndex((it) => it.videoId === entry.videoId);
      if (idx >= 0) {
        this.recentVideos.splice(idx, 1);
      }
      this.recentVideos.push(entry);
      saveRecentVideosToSession(this.recentVideos);

      this.clearSwitcherLayer();
      this.cameFromHome = true;
      this.switcherOpenedFromHome = false;
      this.sourceVideoId = entry.videoId;
      this.sourceThumbSrc = entry.thumbSrc || `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
      this.originRect = startRect;
      this.openingReuseLiveWatch = false;

      // Đăng ký mốc thời gian cần tua tiếp ngay khi video tải xong metadata!
      this.pendingResumeSeek = {
        videoId: entry.videoId,
        timeSec: Math.max(0, Number(entry.timeSec) || 0),
        applied: false,
        expiresMs: performance.now() + 9000
      };

      // Điều hướng SPA sang video đó kèm &t=...s
      try {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-open-video', {
          detail: { videoId: entry.videoId, timeSec: entry.timeSec }
        }));
      } catch (_err) { /* ignore */ }

      this.beginAppOpen(false);
    }

    closeSwitcherToHome(flickVx = 0, flickVy = -480, explicitFocusCard = null) {
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);
      const liveCards = this.switcherCards.filter((c) => !c.dismissing && !c.removed);
      const focusIdx = clamp(Math.round(this.switcherScroll), 0, Math.max(0, liveCards.length - 1));
      const focusCard = (explicitFocusCard && !explicitFocusCard.dismissing && !explicitFocusCard.removed)
        ? explicitFocusCard
        : (liveCards[focusIdx] || null);

      if (!focusCard) {
        // Trường hợp vừa vuốt xoá nốt thẻ cuối cùng -> về thẳng Trang chủ mượt không cần thu lại thẻ ảo!
        document.documentElement.classList.add('yt-lg-ios-await-home');
        this.clearSwitcherLayer();
        this.state = 'idle';
        this.stopLoop();
        if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
          this.homeBrowseEl.style.transform = 'translate3d(0,0,0) scale(1)';
        }
        if (this.scrimEl) {
          this.scrimEl.classList.remove('is-active');
          this.scrimEl.style.opacity = '0';
        }
        if (!isHomeUrl()) {
          this.pendingHomeHandoff = true;
          if (this.homeHandoffTimer) window.clearTimeout(this.homeHandoffTimer);
          this.homeHandoffTimer = window.setTimeout(() => {
            this.homeHandoffTimer = 0;
            if (this.pendingHomeHandoff) this.completePendingHomeHandoff();
          }, 420);
          this.triggerBackToHomeNoReload();
        } else {
          this.completePendingHomeHandoff();
        }
        return;
      }

      // Định vị đúng vị trí cũ trên Trang chủ của chính video đang ở chính giữa Recent!
      const focusVid = focusCard.entry.videoId;
      let matchedFocusOnHome = false;
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected && focusVid) {
        const found = findHomeThumbByVideoId(this.homeBrowseEl, focusVid);
        if (found) {
          this.sourceVideoId = focusVid;
          this.sourceCardEl = found.card;
          this.sourceThumbEl = found.thumb;
          matchedFocusOnHome = true;
          // Nếu thẻ chính giữa là video khác trên Trang chủ (không trùng thẻ mở ban đầu) -> cập nhật launchHomeOriginRect để đáp 0.00px!
          if (focusVid !== this.launchHomeVideoId) {
            const r = found.thumb.getBoundingClientRect();
            const hs = Math.max(0.5, this.cur.homeScale || 1);
            if (r.width >= 40 && r.height >= 25) {
              const vh = window.innerHeight;
              const liveCx = r.left + r.width * 0.5;
              const liveCy = r.top + r.height * 0.5;
              const homeLeft = this.savedHomeLeft || 72;
              const originX = homeLeft + (vw - homeLeft) * 0.5;
              const originY = vh * 0.5;
              this.launchHomeVideoId = focusVid;
              this.launchHomeCardEl = found.card;
              this.launchHomeThumbEl = found.thumb;
              this.launchHomeOriginRect = {
                cx: originX + (liveCx - originX) / hs,
                cy: originY + (liveCy - originY) / hs,
                w: r.width / hs,
                h: r.height / hs,
                vw,
                vh
              };
            }
          }
        }
      }

      const useLiveWatchFlight = Boolean(focusCard.isLiveWatch && !this.activeVideoDismissedInSwitcher);
      if (!useLiveWatchFlight) {
        document.documentElement.classList.add('yt-lg-ios-await-home');
      }

      this.cur.cx = focusCard.x;
      this.cur.cy = focusCard.y + focusCard.yOff;
      this.cur.w = cardW * focusCard.scale;
      this.cur.h = cardH * focusCard.scale;
      this.cur.vcx = 0;
      this.cur.vcy = 0;
      this.cur.vw = 0;
      this.cur.vh = 0;
      this.cur.rx = 0;
      this.cur.skX = 0;
      this.cur.veilOpacity = useLiveWatchFlight ? 0 : 1;
      this.sourceThumbSrc = focusCard.entry.thumbSrc || (focusVid ? `https://i.ytimg.com/vi/${focusVid}/hqdefault.jpg` : this.sourceThumbSrc);
      if (this.veilImg && this.sourceThumbSrc) {
        this.veilImg.src = this.sourceThumbSrc;
      }
      this.clearSwitcherLayer();
      // Đóng trực tiếp khung video chính giữa đó bay về đúng vị trí cũ trên Trang chủ (chuẩn iOS 27!)
      this.commitSwipeToHome(flickVx, flickVy, { allowMiniplayer: false });
      if (!useLiveWatchFlight) {
        this.closeFromUnreadyOpen = true;
      }
      void matchedFocusOnHome;
    }

    stepDragPeekCards(nowMs, dt, vw, sheetH) {
      if (!this.drag) return;
      const vh = window.innerHeight;
      const holdMinY = 44;
      const holdMaxY = Math.min(215, vh * 0.25);
      const peelFullY = Math.min(365, vh * 0.44);

      // Giảm dần vận tốc nếu người dùng đã dừng tay (vì pointermove ngừng bắn khi giữ yên!)
      const idlePointerMs = nowMs - this.drag.lastMs;
      if (idlePointerMs > 40) {
        const kDecay = Math.exp(-18 * dt);
        this.drag.vx *= kDecay;
        this.drag.vy *= kDecay;
      }

      const dx = this.drag.lastX - this.drag.startX;
      const dy = this.drag.lastY - this.drag.startY;
      const upDist = Math.max(0, -dy);
      const speed = Math.hypot(this.drag.vx, this.drag.vy);

      // Quy tắc nắm giữ: kéo lên vùng giữa [holdMinY..holdMaxY] rồi dừng tay ~90ms (hoặc lắc ngang) -> thu các video gần đây vào!
      if (upDist >= holdMinY && upDist <= holdMaxY && (speed < 270 || idlePointerMs > 70)) {
        if (!this.drag.holdSinceMs) {
          this.drag.holdSinceMs = nowMs;
        }
        if (!this.drag.switcherEngaged && (nowMs - this.drag.holdSinceMs) >= 90) {
          this.drag.switcherEngaged = true;
          playTransitionSfx('switcherTick');
        }
      } else if (upDist >= 38 && Math.abs(dx) >= 48 && upDist <= holdMaxY) {
        if (!this.drag.switcherEngaged) {
          this.drag.switcherEngaged = true;
          playTransitionSfx('switcherTick');
        }
      } else if (upDist < 24) {
        this.drag.holdSinceMs = 0;
        this.drag.switcherEngaged = false;
        this.drag.peeledCount = 0;
      }

      // Quy tắc kéo xa hơn nữa: lần lượt từng thẻ video gần đây tách dần khỏi khung (cũ nhất ra trước -> mới nhất ra sau!)
      const peelNorm = this.drag.switcherEngaged
        ? clamp((upDist - holdMaxY) / Math.max(90, peelFullY - holdMaxY), 0, 1)
        : 0;
      this.drag.peelNorm = peelNorm;

      const cards = this.dragPeekCards;
      const M = cards.length;
      if (M === 0) return;

      let peeledNow = 0;
      for (let i = 0; i < M; i++) {
        const c = cards[i];
        let targetVis = 0;
        if (this.drag.switcherEngaged) {
          const slotStart = (i / Math.max(1, M)) * 0.68;
          const slotSpan = 0.32;
          targetVis = clamp(1 - (peelNorm - slotStart) / slotSpan, 0, 1);
          if (targetVis < 0.35) peeledNow += 1;
        }
        const sp = stepSpringScalar(c.vis, c.vVis, targetVis, 0.22, 0.86, dt);
        c.vis = clamp(sp.val, 0, 1.05);
        c.vVis = sp.vel;

        const distFromActive = M - i; // 1 = ngay sát bên trái thẻ đang cầm, 2 = lùi sau nữa...
        const baseScale = clamp((this.cur.w / Math.max(1, c.cardW)) * Math.pow(0.90, distFromActive), 0.35, 1.15);
        const fanShiftX = c.cardW * baseScale * 0.42 * distFromActive;
        const retractX = c.cardW * 0.65 * (1 - clamp(c.vis, 0, 1));
        const cx = this.cur.cx - fanShiftX - retractX;
        const cy = this.cur.cy + distFromActive * 6;
        const scale = baseScale * (0.86 + 0.14 * clamp(c.vis, 0, 1));
        const opacity = clamp(c.vis, 0, 1) * clamp(1 - 0.16 * distFromActive, 0.3, 0.92);

        c.lastCx = cx;
        c.lastCy = cy;
        c.lastScale = scale;
        c.lastOpacity = opacity;

        if (opacity > 0.01) {
          const tx = cx - c.cardW * 0.5;
          const ty = cy - c.cardH * 0.5;
          c.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
          c.el.style.opacity = opacity.toFixed(3);
        } else {
          c.el.style.opacity = '0';
        }
      }

      if (peeledNow > this.drag.peeledCount) {
        playTransitionSfx('peelTick');
      }
      this.drag.peeledCount = peeledNow;

      // Hiện nhẹ hạt 3D ngay khi nắm giữ làm các video gần đây thu vào, và mờ dần khi kéo xa tách hết thẻ
      const peekOp = this.drag.switcherEngaged ? clamp(1 - peelNorm * 1.15, 0, 0.85) : 0;
      this.stepAndRenderParticles(dt, vw, vh, peekOp, this.drag.vx * 0.65, this.drag.vy * 0.55);
    }

    stepAppSwitcherFrame(dt, vw, topH, sheetH) {
      const vh = window.innerHeight;
      const sheetCy = topH + sheetH * 0.5;
      const { cardW, cardH } = this.getSwitcherCardSize(vw, sheetH);
      const stepPx = Math.max(180, cardW * 0.56);

      // Giữ nền Trang chủ thu nhẹ phía sau
      const kBg = 1 - Math.exp(-18 * dt);
      this.cur.homeBlur += (1 - this.cur.homeBlur) * kBg;
      this.cur.homeScale += (0.935 - this.cur.homeScale) * kBg;
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        if (Math.abs(this.cur.homeScale - this.lastHomeScale) >= 0.0004) {
          this.lastHomeScale = this.cur.homeScale;
          this.homeBrowseEl.style.transform = `translate3d(0,0,0) scale(${this.cur.homeScale.toFixed(4)})`;
        }
      }
      if (this.scrimEl) {
        this.scrimEl.classList.add('is-active');
        this.scrimEl.style.opacity = clamp(this.cur.homeBlur, 0, 1).toFixed(3);
      }

      // Cập nhật vị trí cuộn ngang của bộ thẻ khi không giữ tay kéo ngang
      const prevScroll = this.switcherScroll;
      if (!this.switcherDrag || this.switcherDrag.axis !== 'x') {
        const sp = stepSpringScalar(this.switcherScroll, this.switcherScrollVel, this.switcherTargetScroll, 0.28, 0.88, dt);
        this.switcherScroll = sp.val;
        this.switcherScrollVel = sp.vel;
      }

      // Tính vận tốc gió 3D bám sát hướng kéo tay, hướng lăn chuột & hướng vuốt xoá thẻ!
      const scrollDeltaVx = -((this.switcherScroll - prevScroll) / Math.max(0.004, dt)) * stepPx;
      let targetWindX = scrollDeltaVx * 0.82;
      let targetWindY = 0;
      if (this.switcherHomeDrag) {
        targetWindX = this.switcherHomeDrag.vx * 0.45;
        targetWindY = this.switcherHomeDrag.vy * 0.85;
      } else if (this.switcherDrag) {
        if (this.switcherDrag.axis === 'x') {
          targetWindX = this.switcherDrag.vx * 0.88;
        } else if (this.switcherDrag.axis === 'y') {
          targetWindX = this.switcherDrag.vx * 0.28;
          targetWindY = this.switcherDrag.vy * 0.85;
        }
      }
      this.stepAndRenderParticles(dt, vw, vh, 1, targetWindX, targetWindY);

      // Đánh chỉ số liên tục cho các thẻ còn sống (chưa bị xoá)
      let liveIdx = 0;
      for (let i = 0; i < this.switcherCards.length; i++) {
        const c = this.switcherCards[i];
        if (c.removed) continue;
        if (!c.dismissing) {
          const targetSlot = liveIdx;
          liveIdx += 1;
          const spSlot = stepSpringScalar(c.slot, c.vSlot, targetSlot, 0.28, 0.86, dt);
          c.slot = spSlot.val;
          c.vSlot = spSlot.vel;
        }
      }

      for (let i = 0; i < this.switcherCards.length; i++) {
        const c = this.switcherCards[i];
        if (c.removed) continue;

        const rel = c.slot - this.switcherScroll;
      // Bố cục chồng thẻ iOS lớn sắc nét: bên trái nén nhẹ xếp lớp chiều sâu, bên phải mở thoáng cạnh thẻ kế tiếp!
        let offsetX;
        if (rel < 0) {
          const d = -rel;
          offsetX = -(cardW * 0.36 * Math.pow(d, 0.80));
        } else {
          offsetX = cardW * 0.66 * rel;
        }
        const targetX = vw * 0.5 + offsetX;
        const targetY = sheetCy + 18;
        const targetScale = rel < 0
          ? clamp(1 / (1 + Math.abs(rel) * 0.115), 0.64, 1.0)
          : clamp(1 + Math.min(rel, 1) * 0.04, 1.0, 1.05);

        const sx = stepSpringScalar(c.x, c.vx, targetX, 0.24, 0.88, dt);
        c.x = sx.val; c.vx = sx.vel;
        const sy = stepSpringScalar(c.y, c.vy, targetY, 0.24, 0.88, dt);
        c.y = sy.val; c.vy = sy.vel;
        const ss = stepSpringScalar(c.scale, c.vScale, targetScale, 0.24, 0.88, dt);
        c.scale = ss.val; c.vScale = ss.vel;

        if (c.dismissing) {
          c.vyOff -= 2400 * dt;
          c.yOff += c.vyOff * dt;
          c.opacity = clamp(1 - Math.abs(c.yOff) / 360, 0, 1);
          if (c.opacity <= 0.02 || c.yOff < -window.innerHeight * 0.9) {
            c.removed = true;
            if (c.isLiveWatch) {
              document.documentElement.classList.add('yt-lg-ios-switcher-live-dismissed');
              if (this.liveSwitcherHitEl) {
                this.liveSwitcherHitEl.classList.remove('is-active');
                this.liveSwitcherHitEl.style.opacity = '0';
              }
            } else if (c.el && c.el.parentNode) {
              c.el.remove();
            }
            continue;
          }
        } else {
          const isBeingLifted = Boolean(
            (this.switcherDrag && this.switcherDrag.axis === 'y' && this.switcherDrag.card === c) ||
            (this.switcherHomeDrag && this.switcherHomeDrag.focusCard === c)
          );
          if (!isBeingLifted) {
            const syo = stepSpringScalar(c.yOff, c.vyOff, 0, 0.24, 0.82, dt);
            c.yOff = syo.val; c.vyOff = syo.vel;
          }
          const baseOp = rel < 0
            ? clamp(1 - Math.abs(rel) * 0.18, 0.22, 1)
            : clamp(1 - Math.max(0, rel - 0.8) * 0.65, 0.2, 1);
          const homeDragSideFade = (this.switcherHomeDrag && this.switcherHomeDrag.focusCard !== c)
            ? clamp(1 - this.switcherHomeDrag.pull * 0.9, 0.08, 1)
            : 1;
          const liftFade = (c.yOff < -40 && !(this.switcherHomeDrag && this.switcherHomeDrag.focusCard === c))
            ? clamp(1 - (-c.yOff - 40) / 320, 0.35, 1)
            : 1;
          c.opacity += (baseOp * liftFade * homeDragSideFade - c.opacity) * (1 - Math.exp(-22 * dt));
        }

        const tx = c.x - cardW * 0.5;
        const ty = (c.y + c.yOff) - cardH * 0.5;
        if (c.isLiveWatch) {
          // Cố định khung ytd-watch-flexy thật đang phát video khớp 100% với vị trí thẻ hiện tại trong Recent!
          const wEl = getWatchFlexyEl();
          if (wEl) {
            const wsx = clamp((cardW * c.scale) / Math.max(1, vw), 0.05, 1.35);
            const wsy = clamp((cardH * c.scale) / Math.max(1, sheetH), 0.05, 1.35);
            const wtx = c.x - vw * 0.5;
            const wty = (c.y + c.yOff) - sheetCy;
            wEl.style.transform = `translate3d(${wtx.toFixed(2)}px, ${wty.toFixed(2)}px, 0) scale(${wsx.toFixed(4)}, ${wsy.toFixed(4)})`;
            wEl.style.opacity = c.opacity.toFixed(3);
          }
          c.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${c.scale.toFixed(4)})`;
          c.el.style.opacity = c.opacity.toFixed(3);
        } else {
          c.el.style.zIndex = String(100 + i);
          c.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${c.scale.toFixed(4)})`;
          c.el.style.opacity = c.opacity.toFixed(3);
        }
      }
    }

    cancelSwipeToWatch(vx = 0, vy = 0) {
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      this.state = 'canceling';
      this.stateStartMs = performance.now();
      this.cur.vcx = clamp(vx * 0.35, -900, 900);
      this.cur.vcy = clamp(vy * 0.35, -900, 900);
      this.target.cx = vw * 0.5;
      this.target.cy = topH + sheetH * 0.5;
      this.target.w = vw;
      this.target.h = sheetH;
      this.target.rx = 0;
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.skX = 0;
      this.target.skY = 0;
      playTransitionSfx('cancel');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    computeRestHomeTargetRect() {
      const vw = this.getViewportW();
      const vh = window.innerHeight;
      // 1. Luôn tìm & đồng bộ lại tham chiếu thẻ gốc trên Trang chủ (để ẩn chính xác ô trống không bị nhân đôi bìa!)
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        let thumb = this.launchHomeThumbEl && this.launchHomeThumbEl.isConnected
          ? this.launchHomeThumbEl
          : (this.sourceThumbEl && this.sourceThumbEl.isConnected ? this.sourceThumbEl : null);
        if (!thumb && this.launchHomeVideoId) {
          const foundOrig = findHomeThumbByVideoId(this.homeBrowseEl, this.launchHomeVideoId);
          if (foundOrig) {
            this.launchHomeCardEl = foundOrig.card;
            this.launchHomeThumbEl = foundOrig.thumb;
            thumb = foundOrig.thumb;
          }
        }
        if (!thumb && this.sourceVideoId) {
          const found = findHomeThumbByVideoId(this.homeBrowseEl, this.sourceVideoId);
          if (found) {
            this.sourceCardEl = found.card;
            this.sourceThumbEl = found.thumb;
            thumb = found.thumb;
          }
        }
        if (thumb) {
          this.sourceThumbEl = thumb;
        }
      }

      // 2. Ưu tiên tuyệt đối tọa độ tĩnh cố định đã đo trên Trang chủ gốc lúc mở (0.00px sai lệch, không bị lệch do scale!)
      if (
        this.launchHomeOriginRect &&
        (!this.launchHomeOriginRect.vw || Math.abs(this.launchHomeOriginRect.vw - vw) < 20) &&
        (!this.launchHomeOriginRect.vh || Math.abs(this.launchHomeOriginRect.vh - vh) < 20)
      ) {
        return {
          cx: this.launchHomeOriginRect.cx,
          cy: this.launchHomeOriginRect.cy,
          w: this.launchHomeOriginRect.w,
          h: this.launchHomeOriginRect.h,
          matchedThumb: true
        };
      }

      // 3. Dự phòng nếu người dùng vừa đổi kích thước cửa sổ: đo trực tiếp thẻ nguồn và khử ngược homeScale
      if (this.sourceThumbEl && this.sourceThumbEl.isConnected) {
        const r = this.sourceThumbEl.getBoundingClientRect();
        const hs = Math.max(0.5, this.cur.homeScale || 1);
        if (r.width >= 40 && r.height >= 25) {
          const liveCx = r.left + r.width * 0.5;
          const liveCy = r.top + r.height * 0.5;
          const homeLeft = this.savedHomeLeft || 72;
          const originX = homeLeft + (vw - homeLeft) * 0.5;
          const originY = vh * 0.5;
          const restCx = originX + (liveCx - originX) / hs;
          const restCy = originY + (liveCy - originY) / hs;
          const restW = r.width / hs;
          const restH = r.height / hs;
          if (restCy > -restH && restCy < vh + restH) {
            return { cx: restCx, cy: restCy, w: restW, h: restH, matchedThumb: true };
          }
        }
      }
      if (this.originRect) {
        return { ...this.originRect, matchedThumb: true };
      }
      return { cx: vw * 0.5, cy: vh * 0.58, w: 180, h: 102, matchedThumb: false };
    }

    commitSwipeToHome(vx, vy, { allowMiniplayer = true } = {}) {
      const wasOpening = this.state === 'opening';
      const unreadyOpen = Boolean(wasOpening && !this.openingReuseLiveWatch && !this.watchReadySinceMs);
      const goMini = Boolean(allowMiniplayer && !unreadyOpen && this.canEnterMiniplayer());
      this.state = 'closing';
      this.stateStartMs = performance.now();
      this.closeNavFired = false;
      this.closeFromUnreadyOpen = unreadyOpen;
      this.closingToMiniplayer = goMini;
      this.openingReuseLiveWatch = false;
      this.lastHomeScale = -1;

      // Nếu video hỗ trợ Miniplayer -> KHÔNG dừng video để phát liền mạch vào Miniplayer!
      // Nếu không hỗ trợ Miniplayer -> dừng ngay âm thanh video như cũ.
      if (!goMini) {
        const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
        if (vid && !vid.paused) {
          try { vid.pause(); } catch (_err) { /* ignore */ }
        }
      }
      try {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-block-home-refresh', {
          detail: { until: Date.now() + 12000 }
        }));
      } catch (_err) { /* ignore */ }
      try {
        if ('scrollRestoration' in window.history) {
          window.history.scrollRestoration = 'manual';
        }
      } catch (_err) { /* ignore */ }

      // Mở khóa pointer-events trên Trang chủ ngay khi bắt đầu thu đóng -> bấm lại vào video giữa chừng sẽ ngắt ngang phi tuyến tức thì!
      document.documentElement.classList.add('yt-lg-ios-closing', 'yt-lg-ios-transitioning');

      // Nếu ngắt ngang giữa lúc đang mở (video chưa kịp vẽ) -> nối trực tiếp từ tọa độ & vận tốc sống của màng thumbnail (0px nhảy, 0 bụp!)
      if (unreadyOpen) {
        this.cur.cx = this.vCur.cx;
        this.cur.cy = this.vCur.cy;
        this.cur.w = this.vCur.w;
        this.cur.h = this.vCur.h;
        this.cur.vcx = this.vCur.vcx + clamp(vx * 0.35, -900, 900);
        this.cur.vcy = this.vCur.vcy + clamp(vy * 0.35, -900, 900);
        this.cur.vw = this.vCur.vw;
        this.cur.vh = this.vCur.vh;
        this.cur.veilOpacity = 1;
      } else {
        // Giữ nguyên vận tốc hất tay (iOS continuous velocity handoff!)
        this.cur.vcx = clamp(vx * 0.55, -1800, 1800);
        this.cur.vcy = clamp(vy * 0.55, -1800, 1200);
      }

      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const homeDest = this.computeRestHomeTargetRect();

      if (goMini) {
        // Bay vào khung Miniplayer góc dưới-phải + gắn ngay ô trống báo "Mini-Player" lên thumbnail gốc ở Trang chủ!
        const miniDest = this.computeMiniplayerTargetRect();
        this.target.cx = miniDest.cx;
        this.target.cy = miniDest.cy;
        this.target.w = miniDest.w;
        this.target.h = miniDest.h;
        this.closingHasThumb = false;
        const curVid = (isWatchUrl() ? (new URLSearchParams(window.location.search).get('v') || '') : '') || this.sourceVideoId;
        const thumbSrcForMini = (curVid ? `https://i.ytimg.com/vi/${curVid}/hqdefault.jpg` : '') || this.sourceThumbSrc;
        this.attachMiniplayerPlaceholder(this.sourceThumbEl || this.launchHomeThumbEl, curVid, thumbSrcForMini);
      } else {
        this.target.cx = homeDest.cx;
        this.target.cy = homeDest.cy;
        this.target.w = homeDest.w;
        this.target.h = homeDest.h;
        this.closingHasThumb = homeDest.matchedThumb;
        // Đảm bảo LUÔN ẩn trống ô thumbnail gốc trên Trang chủ (kể cả khi bấm Esc / Backspace / Logo YouTube -> 0 nhân đôi bìa!)
        const slotThumb = (this.sourceThumbEl && this.sourceThumbEl.isConnected)
          ? this.sourceThumbEl
          : (this.launchHomeThumbEl && this.launchHomeThumbEl.isConnected ? this.launchHomeThumbEl : null);
        if (slotThumb) {
          slotThumb.classList.add('yt-lg-ios-source-hidden');
        }
      }

      this.target.rx = 0;
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.skX = 0;
      this.target.skY = 0;
      // Ghi nhận góc đích (Miniplayer góc dưới-phải hoặc thumbnail trên Trang chủ) để uốn cong Genie Bend hút chuẩn!
      this.closeNormX = clamp((this.target.cx - vw * 0.5) / Math.max(1, vw * 0.5), -1, 1);
      this.closeNormY = clamp((this.target.cy - sheetCy) / Math.max(1, sheetH * 0.5), -1, 1);

      if (!goMini && this.veilEl) {
        if (this.veilImg && this.sourceThumbSrc && !this.veilImg.src) {
          this.veilImg.src = this.sourceThumbSrc;
        }
        this.veilEl.classList.add('is-active');
      }

      playTransitionSfx('close');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    triggerBackToHomeNoReload({ enterMiniplayer = false } = {}) {
      if (this.closeNavFired) return;
      this.closeNavFired = true;
      this.lockHomeScrollUntil = performance.now() + 2600;
      try {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-block-home-refresh', {
          detail: { until: Date.now() + 12000 }
        }));
      } catch (_err) { /* ignore */ }
      try {
        if ('scrollRestoration' in window.history) {
          window.history.scrollRestoration = 'manual';
        }
      } catch (_err) { /* ignore */ }
      if (!enterMiniplayer) {
        const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
        if (vid && !vid.paused) {
          try { vid.pause(); } catch (_err) { /* ignore */ }
        }
      }
      // Nếu người dùng bấm Backspace/vuốt đóng QUÁ NHANH khi URL vẫn đang là '/' (YouTube chưa kịp pushState sang /watch):
      // KHÔNG gọi history.go(-1) -> gắn cờ chờ đúng lúc /watch vừa đáp thì lùi về Trang chủ!
      if (isHomeUrl()) {
        this.pendingBackOnceWatchLoads = true;
        this.pendingBackExpiresMs = performance.now() + 1800;
        this.watchDepth = 0;
        this.cameFromHome = false;
        this.lastTrackedWatchUrl = '';
        return;
      }

      // Ủy quyền toàn bộ cho MAIN world bridge (quality-bridge.js) kích hoạt Miniplayer hoặc nhảy thẳng về Trang chủ!
      const fallbackSteps = this.watchDepth > 0 ? this.watchDepth : 0;
      this.watchDepth = 0;
      this.cameFromHome = false;
      this.lastTrackedWatchUrl = '';
      const evtName = enterMiniplayer ? 'yt-lg-ios-enter-miniplayer' : 'yt-lg-ios-go-home';
      try {
        window.dispatchEvent(new CustomEvent(evtName, {
          detail: { fallbackSteps }
        }));
      } catch (_err) {
        if (fallbackSteps > 0) {
          window.history.go(-fallbackSteps);
        } else {
          window.history.back();
        }
      }
    }

    /* -----------------------------------------------------------------------
       4. Vòng lặp vật lý Spring 60–240fps + iOS 27 Genie Bend thuần GPU!
       ----------------------------------------------------------------------- */
    startLoop() {
      if (this.rafId) return;
      this.lastMs = performance.now();
      this.rafId = window.requestAnimationFrame(this.tick);
    }

    stopLoop() {
      if (this.rafId) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    tick(nowMs) {
      this.rafId = 0;
      if (this.state === 'idle') return;

      const dt = Math.min(0.034, Math.max(0.001, (nowMs - this.lastMs) / 1000));
      this.lastMs = nowMs;
      const elapsed = nowMs - this.stateStartMs;
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;

      // Chế độ kéo thanh Home ngay tại Trang chủ chính hoặc nẩy đàn hồi về 1.0
      if (this.state === 'home-dragging' || this.state === 'home-springback') {
        this.stepHomeBarDragFrame(nowMs, dt, vw, topH, sheetH);
        if (this.state === 'home-dragging' || this.state === 'home-springback') {
          this.rafId = window.requestAnimationFrame(this.tick);
        }
        return;
      }

      // Chế độ iOS App Switcher (Recent Videos tương tác toàn màn hình)
      if (this.state === 'switcher') {
        this.stepAppSwitcherFrame(dt, vw, topH, sheetH);
        this.rafId = window.requestAnimationFrame(this.tick);
        return;
      }

      // Chọn tham số WWDC Spring chuẩn iOS 27 cho từng pha
      let respPos = 0.36;
      let dampPos = 0.87;
      let respSize = 0.34;
      let dampSize = 0.88;
      let respTilt = 0.25;
      let dampTilt = 0.84;

      if (this.state === 'dragging') {
        respPos = 0.085;
        dampPos = 0.94;
        respSize = 0.095;
        dampSize = 0.94;
        respTilt = 0.11;
        dampTilt = 0.90;
      } else if (this.state === 'opening') {
        // Spring mở nhanh gọn dứt khoát chuẩn iOS 26/27 + Genie Bend phẳng 2D (đỉnh uốn lúc nhỏ 35–60% -> thẳng 1.00 khi bung kín!)
        respPos = 0.27;
        dampPos = 0.89;
        respSize = 0.26;
        dampSize = 0.90;
        respTilt = 0.22;
        dampTilt = 0.88;
        this.target.cx = vw * 0.5;
        this.target.cy = sheetCy;
        this.target.w = vw;
        this.target.h = sheetH;
        const sizeProg = clamp(this.cur.w / Math.max(1, vw), 0, 1);
        // Đường cong Genie Bend đúng biểu đồ video: đạt đỉnh ở ~35–55% size (bend ~0.88), thẳng dần về 1.00 lúc 95–100%
        const genieEnv = Math.sin(sizeProg * Math.PI) * (1 - 0.42 * sizeProg);
        const nx = clamp((this.openNormX || 0) * 1.35, -1, 1);
        const ny = clamp((this.openNormY || 0) * 1.40, -1, 1);
        const taperDir = -ny; // +1 khi thẻ ở trên (đỉnh trên hẹp lại), -1 khi thẻ ở dưới (đáy dưới hẹp lại)
        // Ghép rx nhẹ (perspective 1450px -> gần như 2D phẳng, mọi dòng ngang phẳng 100%) + skX khớp tỷ lệ khung hình
        // -> cạnh gần góc nguồn gần như thẳng đứng, cạnh xa uốn cong hút về góc nguồn y hệt iOS 26/27 trong video!
        this.target.rx = clamp(taperDir * 11.5 * genieEnv, -12.5, 12.5);
        this.target.ry = 0;
        this.target.rz = 0;
        this.target.skX = clamp((nx * ny) * 6.2 * genieEnv, -6.8, 6.8);
        this.target.skY = 0;
      } else if (this.state === 'closing') {
        respPos = 0.31;
        dampPos = 0.86;
        respSize = 0.30;
        dampSize = 0.87;
        respTilt = 0.24;
        dampTilt = 0.86;
        const sizeProg = clamp((this.cur.w - this.target.w) / Math.max(40, vw - this.target.w), 0, 1);
        const genieEnv = Math.sin(sizeProg * Math.PI) * (1 - 0.38 * sizeProg);
        const nx = clamp((this.closeNormX || 0) * 1.35, -1, 1);
        const ny = clamp((this.closeNormY || 0) * 1.40, -1, 1);
        const taperDir = -ny;
        // Genie Bend khi đóng (bend ~0.85–0.90): giữ 100% phẳng ngang, cạnh gần thẳng đứng, cạnh xa uốn phễu hút vào góc thumbnail!
        this.target.rx = clamp(taperDir * 12.5 * genieEnv, -13.5, 13.5);
        this.target.ry = 0;
        this.target.rz = 0;
        this.target.skX = clamp((nx * ny) * 6.8 * genieEnv, -7.5, 7.5);
        this.target.skY = 0;
      } else if (this.state === 'miniplayer-closing') {
        // Bay mượt thumbnail từ góc Miniplayer về đúng vị trí cũ ("Mini-Player") trên Trang chủ!
        respPos = 0.28;
        dampPos = 0.86;
        respSize = 0.27;
        dampSize = 0.88;
        respTilt = 0.22;
        dampTilt = 0.86;
        const distNow = Math.hypot(this.cur.cx - this.target.cx, this.cur.cy - this.target.cy);
        const arcEnv = clamp(Math.sin(clamp(distNow / Math.max(220, vw * 0.45), 0, 1) * Math.PI), 0, 1);
        const nx = clamp((this.closeNormX || 0) * 1.2, -1, 1);
        const ny = clamp((this.closeNormY || 0) * 1.2, -1, 1);
        this.target.rx = clamp(-ny * 8.0 * arcEnv, -9, 9);
        this.target.ry = 0;
        this.target.rz = 0;
        this.target.skX = clamp((nx * ny) * 4.5 * arcEnv, -5.5, 5.5);
        this.target.skY = 0;
      } else if (this.state === 'canceling') {
        respPos = 0.30;
        dampPos = 0.87;
        respSize = 0.30;
        dampSize = 0.87;
        respTilt = 0.26;
        dampTilt = 0.85;
      }

      // Tích phân lò xo WWDC cho vị trí, kích thước và Genie Bend (rx, ry, rz, skX, skY)
      let s;
      s = stepSpringScalar(this.cur.cx, this.cur.vcx, this.target.cx, respPos, dampPos, dt);
      this.cur.cx = s.val; this.cur.vcx = s.vel;

      s = stepSpringScalar(this.cur.cy, this.cur.vcy, this.target.cy, respPos, dampPos, dt);
      this.cur.cy = s.val; this.cur.vcy = s.vel;

      s = stepSpringScalar(this.cur.w, this.cur.vw, this.target.w, respSize, dampSize, dt);
      this.cur.w = Math.max(40, s.val); this.cur.vw = s.vel;

      s = stepSpringScalar(this.cur.h, this.cur.vh, this.target.h, respSize, dampSize, dt);
      this.cur.h = Math.max(24, s.val); this.cur.vh = s.vel;

      s = stepSpringScalar(this.cur.rx, this.cur.vrx, this.target.rx, respTilt, dampTilt, dt);
      this.cur.rx = s.val; this.cur.vrx = s.vel;

      s = stepSpringScalar(this.cur.ry, this.cur.vry, this.target.ry, respTilt, dampTilt, dt);
      this.cur.ry = s.val; this.cur.vry = s.vel;

      s = stepSpringScalar(this.cur.rz, this.cur.vrz, this.target.rz, respTilt, dampTilt, dt);
      this.cur.rz = s.val; this.cur.vrz = s.vel;

      s = stepSpringScalar(this.cur.skX, this.cur.vskX, this.target.skX, respTilt, dampTilt, dt);
      this.cur.skX = s.val; this.cur.vskX = s.vel;

      s = stepSpringScalar(this.cur.skY, this.cur.vskY, this.target.skY, respTilt, dampTilt, dt);
      this.cur.skY = s.val; this.cur.vskY = s.vel;

      // Cập nhật spring riêng cho màng thumbnail khi đang mở -> đo #movie_player ĐÚNG 1 LẦN (tránh layout thrash mỗi frame!)
      if (this.state === 'opening' && !this.openingReuseLiveWatch) {
        if (!this.measuredLivePlayer) {
          const wNow = getWatchFlexyEl();
          if (wNow && isWatchVisible(wNow)) {
            const liveP = this.measureWatchPlayerRect(wNow, vw, topH, sheetH);
            this.vTarget.cx = liveP.cx;
            this.vTarget.cy = liveP.cy;
            this.vTarget.w = liveP.w;
            this.vTarget.h = liveP.h;
            this.measuredLivePlayer = true;
          }
        }
        let vs;
        vs = stepSpringScalar(this.vCur.cx, this.vCur.vcx, this.vTarget.cx, respPos, dampPos, dt);
        this.vCur.cx = vs.val; this.vCur.vcx = vs.vel;
        vs = stepSpringScalar(this.vCur.cy, this.vCur.vcy, this.vTarget.cy, respPos, dampPos, dt);
        this.vCur.cy = vs.val; this.vCur.vcy = vs.vel;
        vs = stepSpringScalar(this.vCur.w, this.vCur.vw, this.vTarget.w, respSize, dampSize, dt);
        this.vCur.w = Math.max(40, vs.val); this.vCur.vw = vs.vel;
        vs = stepSpringScalar(this.vCur.h, this.vCur.vh, this.vTarget.h, respSize, dampSize, dt);
        this.vCur.h = Math.max(24, vs.val); this.vCur.vh = vs.vel;
      }

      // Tính tiến độ mở chung (0 = thu gọn ở Home, 1 = mở toàn trang Watch)
      const minW = Math.min(this.originRect ? this.originRect.w : 280, this.target.w || 280);
      const openness = clamp((this.cur.w - minW) / Math.max(80, vw - minW), 0, 1);

      // Trang chủ nền phía sau: CHỈ animate GPU scale + opacity của scrim mờ tĩnh (0 blur pass!)
      const wantBlur = openness;
      const wantScale = 1.0 - 0.065 * openness;
      const kBg = 1 - Math.exp(-22 * dt);
      this.cur.homeBlur += (wantBlur - this.cur.homeBlur) * kBg;
      this.cur.homeScale += (wantScale - this.cur.homeScale) * kBg;

      this.applyVisualFrame(vw, sheetH, topH, openness, elapsed, nowMs);

      // Khi đang kéo thanh Home: cập nhật bộ máy nắm giữ thu Video gần đây & kéo xa hơn để tách dần từng thẻ ra!
      if (this.state === 'dragging' && this.drag) {
        this.stepDragPeekCards(nowMs, dt, vw, sheetH);
      }

      // Kiểm tra điều kiện dừng cho các trạng thái không phải đang kéo tay
      if (this.state !== 'dragging') {
        const settled =
          elapsed > 95 &&
          Math.abs(this.cur.cx - this.target.cx) < 0.9 &&
          Math.abs(this.cur.cy - this.target.cy) < 0.9 &&
          Math.abs(this.cur.w - this.target.w) < 1.4 &&
          Math.abs(this.cur.h - this.target.h) < 1.4 &&
          Math.abs(this.cur.vcx) < 22 &&
          Math.abs(this.cur.vcy) < 22 &&
          Math.abs(this.cur.vw) < 26 &&
          Math.abs(this.cur.vh) < 26 &&
          Math.abs(this.cur.rx - this.target.rx) < 0.45 &&
          Math.abs(this.cur.skX - this.target.skX) < 0.45;

        const openStillWaitingWatch =
          this.state === 'opening' &&
          !this.openingReuseLiveWatch &&
          elapsed < 1200 &&
          (!this.watchReadySinceMs || (nowMs - this.watchReadySinceMs) < 135);

        if ((!openStillWaitingWatch && settled) || elapsed > 1350) {
          this.finishCurrentState();
          return;
        }
      }

      this.rafId = window.requestAnimationFrame(this.tick);
    }

    applyVisualFrame(vw, sheetH, topH, openness, elapsed, nowMs) {
      const sx = clamp(this.cur.w / Math.max(1, vw), 0.05, 1.35);
      const sy = clamp(this.cur.h / Math.max(1, sheetH), 0.05, 1.35);
      const sheetCy = topH + sheetH * 0.5;
      const tx = this.cur.cx - vw * 0.5;
      const ty = this.cur.cy - sheetCy;

      // Ma trận Genie Bend phẳng 2D chuẩn iOS 26/27: CHỈ perspective(1450px) rotateX nhẹ (tạo độ thắt hình thang 0.88–0.92 mà KHÔNG tạo cảm giác 3D lật!)
      // + skewX tinh tế để cạnh gần góc nguồn thẳng đứng và cạnh xa uốn phễu hút gọn, mọi đường ngang phẳng tuyệt đối 0°!
      const bendStr =
        `perspective(1450px) ` +
        `rotateX(${this.cur.rx.toFixed(2)}deg) ` +
        `skewX(${this.cur.skX.toFixed(2)}deg)`;
      const tr = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ${bendStr} scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

      // 1. Kiểm tra sẵn sàng trang Watch khi mở mới: đợi video vẽ xong + openFrameEl phủ kín (>= 96.5%) rồi mới hạ nền Home -> 0 hở mép, 0 giật!
      const watchEl = getWatchFlexyEl();
      if (this.state === 'opening' && !this.openingReuseLiveWatch && !this.watchReadySinceMs) {
        const wVis = Boolean(watchEl && isWatchVisible(watchEl));
        const mainVideo = wVis ? watchEl.querySelector('video.html5-main-video') : null;
        const videoPainted = Boolean(mainVideo && mainVideo.readyState >= 2 && mainVideo.videoWidth > 0);
        if ((videoPainted && openness >= 0.965) || (wVis && openness >= 0.965 && elapsed >= 340) || elapsed >= 760) {
          this.watchReadySinceMs = nowMs;
          // Lộ trang Watch native ngay phía sau openFrameEl (opacity 1) -> ZERO layout reflow position:fixed lúc mở!
          document.documentElement.classList.remove('yt-lg-ios-home-bg-on', 'yt-lg-ios-opening-preload');
          if (this.scrimEl) {
            this.scrimEl.classList.remove('is-active');
            this.scrimEl.style.opacity = '0';
          }
        }
      }

      // 1b. Cập nhật lớp nền Trang chủ YouTube phía sau: CHỈ thuần GPU scale + opacity scrim (skip nếu đổi < 0.0004!)
      if (document.documentElement.classList.contains('yt-lg-ios-home-bg-on')) {
        if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
          if (Math.abs(this.cur.homeScale - this.lastHomeScale) >= 0.0004) {
            this.lastHomeScale = this.cur.homeScale;
            this.homeBrowseEl.style.transform = `translate3d(0,0,0) scale(${this.cur.homeScale.toFixed(4)})`;
          }
        }
        if (this.scrimEl) {
          const scrimOp = clamp(this.cur.homeBlur, 0, 1);
          if (scrimOp > 0.01) {
            this.scrimEl.classList.add('is-active');
            this.scrimEl.style.opacity = scrimOp.toFixed(3);
          } else {
            this.scrimEl.classList.remove('is-active');
            this.scrimEl.style.opacity = '0';
          }
        }
      }

      // 2. Khung nền Watch bung đồng bộ cùng lúc khi mở mới (và tan mượt 135ms khi trang Watch sẵn sàng — 0 khựng, 0 bụp!)
      if (this.openFrameEl) {
        if (this.state === 'opening' && !this.openingReuseLiveWatch) {
          let frameOp = 1;
          if (this.watchReadySinceMs) {
            frameOp = clamp(1 - (nowMs - this.watchReadySinceMs) / 135, 0, 1);
          }
          if (frameOp > 0.008) {
            this.openFrameEl.classList.add('is-active');
            this.openFrameEl.style.transform = tr;
            this.openFrameEl.style.opacity = frameOp.toFixed(3);
          } else {
            this.openFrameEl.classList.remove('is-active');
            this.openFrameEl.style.opacity = '0';
          }
        } else if (this.state === 'closing' && this.closeFromUnreadyOpen) {
          const frameOp = clamp(openness * 1.15, 0, 1);
          if (frameOp > 0.01) {
            this.openFrameEl.classList.add('is-active');
            this.openFrameEl.style.transform = tr;
            this.openFrameEl.style.opacity = frameOp.toFixed(3);
          } else {
            this.openFrameEl.classList.remove('is-active');
            this.openFrameEl.style.opacity = '0';
          }
        } else {
          this.openFrameEl.classList.remove('is-active');
          this.openFrameEl.style.opacity = '0';
        }
      }

      // 3. Cập nhật trang Watch (`ytd-watch-flexy`) CHỈ khi kéo tay / đóng / hủy / đảo chiều nóng (CHỈ mutate transform & opacity, 0 border-radius!)
      const shouldTransformWatch =
        this.state === 'dragging' ||
        this.state === 'canceling' ||
        (this.state === 'closing' && !this.closeFromUnreadyOpen) ||
        (this.state === 'opening' && this.openingReuseLiveWatch);
      if (shouldTransformWatch && watchEl && watchEl.isConnected) {
        this.watchEl = watchEl;
        document.documentElement.classList.add('yt-lg-ios-watch-active');
        watchEl.style.transform = tr;
        if (this.state === 'closing' && !this.closingHasThumb && !this.closingToMiniplayer) {
          watchEl.style.opacity = clamp(openness * 1.4, 0, 1).toFixed(3);
        } else {
          watchEl.style.opacity = '1';
        }
      }

      // 4. Cập nhật Hero Thumbnail Veil (hộp 1600×900 tỷ lệ 16:9 chuẩn, bo góc cố định 54px tự co theo GPU!)
      if (this.veilEl) {
        let veilOp = 0;
        if (this.state === 'miniplayer-closing') {
          veilOp = 1;
        } else if (this.state === 'opening' && !this.openingReuseLiveWatch) {
          if (!this.watchReadySinceMs) {
            veilOp = 1;
          } else {
            veilOp = clamp(1 - (nowMs - this.watchReadySinceMs) / 135, 0, 1);
          }
        } else if (this.state === 'opening' && this.openingReuseLiveWatch) {
          veilOp = clamp(this.cur.veilOpacity * 0.72, 0, 1);
        } else if (this.state === 'closing') {
          if (this.closingToMiniplayer) {
            veilOp = 0;
          } else if (this.closeFromUnreadyOpen) {
            veilOp = 1;
          } else if (this.closingHasThumb) {
            veilOp = Math.max(this.cur.veilOpacity, clamp((0.46 - openness) / 0.30, 0, 1));
          } else {
            veilOp = 0;
          }
        } else if (this.state === 'dragging') {
          veilOp = 0;
        }
        this.cur.veilOpacity = veilOp;

        if (veilOp > 0.008) {
          this.veilEl.classList.add('is-active');
          const VEIL_W = 1600;
          const VEIL_H = 900;
          if (this.state === 'opening' && !this.openingReuseLiveWatch) {
            const vsx = clamp(this.vCur.w / VEIL_W, 0.04, 2.0);
            const vsy = clamp(this.vCur.h / VEIL_H, 0.04, 2.0);
            const vtx = this.vCur.cx - VEIL_W * 0.5;
            const vty = this.vCur.cy - VEIL_H * 0.5;
            this.veilEl.style.transform = `translate3d(${vtx.toFixed(2)}px, ${vty.toFixed(2)}px, 0) ${bendStr} scale(${vsx.toFixed(4)}, ${vsy.toFixed(4)})`;
          } else {
            const csx = clamp(this.cur.w / VEIL_W, 0.04, 2.0);
            const csy = clamp(this.cur.h / VEIL_H, 0.04, 2.0);
            const ctx = this.cur.cx - VEIL_W * 0.5;
            const cty = this.cur.cy - VEIL_H * 0.5;
            this.veilEl.style.transform = `translate3d(${ctx.toFixed(2)}px, ${cty.toFixed(2)}px, 0) ${bendStr} scale(${csx.toFixed(4)}, ${csy.toFixed(4)})`;
          }
          this.veilEl.style.opacity = veilOp.toFixed(3);
        } else {
          this.veilEl.classList.remove('is-active');
          this.veilEl.style.opacity = '0';
        }
      }
    }

    finishCurrentState() {
      const prevState = this.state;
      const wasToMiniplayer = Boolean(this.closingToMiniplayer);
      this.closingToMiniplayer = false;
      this.state = 'idle';
      this.stopLoop();

      if (prevState === 'miniplayer-closing') {
        playTransitionSfx('land');
        this.clearMiniplayerPlaceholder();
        if (this.veilEl) {
          this.veilEl.classList.remove('is-active');
          this.veilEl.style.transform = '';
          this.veilEl.style.opacity = '0';
        }
        this.syncIndicatorVisibility();
        return;
      }

      if (prevState === 'closing') {
        playTransitionSfx('land');
        const cameFromHomeSwitcher = Boolean(this.switcherOpenedFromHome);
        this.switcherOpenedFromHome = false;
        const needNavHome = !isHomeUrl();
        // Kích hoạt Miniplayer hoặc nhảy thẳng về Trang chủ SAU KHI animation đóng đã đáp hoàn chỉnh -> 0 khựng frame trong suốt lúc bay!
        if (needNavHome) {
          document.documentElement.classList.add('yt-lg-ios-await-home');
          document.documentElement.classList.remove('yt-lg-ios-watch-active', 'yt-lg-ios-closing');
          this.pendingHomeHandoff = true;
          if (this.homeHandoffTimer) window.clearTimeout(this.homeHandoffTimer);
          this.homeHandoffTimer = window.setTimeout(() => {
            this.homeHandoffTimer = 0;
            if (this.pendingHomeHandoff) {
              this.completePendingHomeHandoff();
            }
          }, (this.closingHasThumb || wasToMiniplayer) ? 450 : 1200);
          this.triggerBackToHomeNoReload({ enterMiniplayer: wasToMiniplayer });
          if (wasToMiniplayer) {
            window.setTimeout(() => this.syncMiniplayerObserver(), 220);
          }
        } else {
          // Nếu mở Recent Videos trực tiếp từ Trang chủ rồi vuốt đóng về -> KHÔNG đặt cờ pendingBackOnceWatchLoads!
          if (!cameFromHomeSwitcher) {
            this.triggerBackToHomeNoReload({ enterMiniplayer: false });
          }
          this.completePendingHomeHandoff();
        }
      } else if (prevState === 'canceling' || (prevState === 'opening' && this.openingReuseLiveWatch)) {
        const restoreWatchScroll = this.savedWatchScrollY;
        this.openingReuseLiveWatch = false;
        this.cleanupTransitionClasses();
        if (restoreWatchScroll > 0 && isWatchUrl()) {
          window.scrollTo(0, restoreWatchScroll);
        }
      } else {
        this.openingReuseLiveWatch = false;
        this.cleanupTransitionClasses();
      }
      this.syncIndicatorVisibility();
    }

    // Tự phục hồi nếu spam cực nhanh làm YouTube để sót ytd-watch-flexy hiện trên URL Trang chủ '/'
    ensureHomeDomConsistent() {
      if (!isHomeUrl() || this.state !== 'idle') return;
      const wNow = getWatchFlexyEl();
      const homeEl = getHomeBrowseEl();
      if (wNow && !wNow.hidden && homeEl) {
        const vid = wNow.querySelector('video.html5-main-video');
        if (vid && !vid.paused) {
          try { vid.pause(); } catch (_err) { /* ignore */ }
        }
        wNow.setAttribute('hidden', '');
        homeEl.removeAttribute('hidden');
      }
    }

    cleanupTransitionClasses({ keepGuideOutForSlideIn = false } = {}) {
      this.clearSwitcherLayer();
      if (!keepGuideOutForSlideIn) {
        this.clearGuideClasses();
      }
      document.documentElement.classList.remove(
        'yt-lg-ios-home-bg-on',
        'yt-lg-ios-watch-active',
        'yt-lg-ios-closing',
        'yt-lg-ios-opening-preload',
        'yt-lg-ios-transitioning',
        'yt-lg-ios-await-home',
        'yt-lg-ios-switcher-open'
      );
      this.lastHomeScale = -1;
      if (this.scrimEl) {
        this.scrimEl.classList.remove('is-active');
        this.scrimEl.style.opacity = '0';
      }
      if (this.openFrameEl) {
        this.openFrameEl.classList.remove('is-active');
        this.openFrameEl.style.transform = '';
        this.openFrameEl.style.opacity = '0';
      }
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        this.homeBrowseEl.style.transform = '';
        this.homeBrowseEl.style.filter = '';
        this.homeBrowseEl.scrollTop = 0;
      }
      if (this.watchEl && this.watchEl.isConnected) {
        this.watchEl.style.transform = '';
        this.watchEl.style.boxShadow = '';
        this.watchEl.style.opacity = '';
        this.watchEl.scrollTop = 0;
      }
      const wNow = getWatchFlexyEl();
      if (wNow) {
        wNow.style.transform = '';
        wNow.style.boxShadow = '';
        wNow.style.opacity = '';
        wNow.scrollTop = 0;
      }
      if (this.sourceThumbEl && this.sourceThumbEl.isConnected) {
        this.sourceThumbEl.classList.remove('yt-lg-ios-source-hidden');
      }
      const hiddenThumbs = document.querySelectorAll('.yt-lg-ios-source-hidden');
      for (let i = 0; i < hiddenThumbs.length; i++) {
        hiddenThumbs[i].classList.remove('yt-lg-ios-source-hidden');
      }
      if (this.veilEl) {
        this.veilEl.classList.remove('is-active');
        this.veilEl.style.transform = '';
        this.veilEl.style.opacity = '0';
      }
    }

    hardReset() {
      this.state = 'idle';
      this.drag = null;
      this.homeDrag = null;
      this.switcherHomeDrag = null;
      this.switcherOpenedFromHome = false;
      this.pendingHomeHandoff = false;
      this.openingReuseLiveWatch = false;
      if (this.homeHandoffTimer) {
        window.clearTimeout(this.homeHandoffTimer);
        this.homeHandoffTimer = 0;
      }
      this.stopLoop();
      this.cleanupTransitionClasses();
      this.syncIndicatorVisibility();
    }

    applySettings(next) {
      settings = mergeSettings(next);
      this.updateLocalizedText();
      if (!this.isEnabled() && this.state !== 'idle') {
        this.hardReset();
      }
      this.syncIndicatorVisibility();
    }
  }

  let controller = null;

  function boot() {
    if (controller) return;
    controller = new IosHomeTransitionController();
    try {
      chrome.storage.sync.get([STORAGE_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (res && res[STORAGE_KEY]) {
          controller.applySettings(res[STORAGE_KEY]);
        }
      });
    } catch (_err) { /* ignore */ }

    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'sync' || !changes[STORAGE_KEY]) return;
          controller.applySettings(changes[STORAGE_KEY].newValue);
        });
      }
    } catch (_err) { /* ignore */ }
  }

  if (document.body) {
    boot();
  } else {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  }
})();
