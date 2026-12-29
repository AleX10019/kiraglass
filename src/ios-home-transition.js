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
      }
    } catch (_err) {
      // Ignore Web Audio restriction errors
    }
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
    const cand = cardEl.querySelector(
      'ytd-thumbnail, yt-thumbnail-view-model, .yt-lockup-view-model__content-image, a#thumbnail, #thumbnail'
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
      this.savedHomeTop = 56;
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

      // Live continuous spring state (100% interruptible non-linear!)
      this.cur = {
        cx: 0, cy: 0, w: 0, h: 0,
        vcx: 0, vcy: 0, vw: 0, vh: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        rTop: 0, rBot: 0,
        vrTop: 0, vrBot: 0,
        homeBlur: 0, homeScale: 1, homeBright: 1,
        veilOpacity: 0
      };
      this.target = {
        cx: 0, cy: 0, w: 0, h: 0,
        rx: 0, ry: 0, rz: 0,
        rTop: 0, rBot: 0
      };
      // Spring riêng cho màng thumbnail lúc mở -> bay cắm thẳng vào đúng khung video player (không tràn ra cột đề xuất!)
      this.vCur = { cx: 0, cy: 0, w: 0, h: 0, vcx: 0, vcy: 0, vw: 0, vh: 0 };
      this.vTarget = { cx: 0, cy: 0, w: 0, h: 0 };

      // Drag gesture state on Home Indicator
      this.drag = null;
      this.closeNavFired = false;
      this.pendingBackOnceWatchLoads = false; // tránh gọi history.go(-1) khi URL vẫn đang ở / lúc spam Backspace cực nhanh!
      this.watchEl = null;

      // DOM overlays
      this.scrimEl = null;
      this.openFrameEl = null;
      this.veilEl = null;
      this.veilImg = null;
      this.indicatorWrap = null;
      this.indicatorPill = null;
      this.indicatorTip = null;
      this.openPitchSign = 1; // +1 khi thẻ ở nửa trên (nghiêng trên), -1 khi thẻ ở nửa dưới (nghiêng dưới)
      this.openPitchAmp = 0;  // 0 khi thẻ nằm vùng giữa -> phóng 2D thuần!
      this.measuredLivePlayer = false;
      this.lastWatchShadowSig = '';
      this.lastWatchBorderR = '';
      this.lastOpenFrameBorderR = '';
      this.lastVeilBorderR = '';
      this.awaitHomeTimer = 0;

      this.tick = this.tick.bind(this);
      this.onDocumentPointerDown = this.onDocumentPointerDown.bind(this);
      this.onDocumentClick = this.onDocumentClick.bind(this);
      this.onNavigateStart = this.onNavigateStart.bind(this);
      this.onNavigateFinish = this.onNavigateFinish.bind(this);
      this.onPopState = this.onPopState.bind(this);
      this.onFullscreenChange = this.onFullscreenChange.bind(this);
      this.onIndicatorPointerDown = this.onIndicatorPointerDown.bind(this);
      this.onWindowPointerMove = this.onWindowPointerMove.bind(this);
      this.onWindowPointerUp = this.onWindowPointerUp.bind(this);
      this.onKeyDown = this.onKeyDown.bind(this);
      this.onWindowScrollGuard = this.onWindowScrollGuard.bind(this);
      this.onUserScrollIntent = this.onUserScrollIntent.bind(this);

      this.init();
    }

    init() {
      this.ensureOverlayElements();
      document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
      document.addEventListener('click', this.onDocumentClick, true);
      window.addEventListener('yt-navigate-start', this.onNavigateStart);
      window.addEventListener('yt-navigate-finish', this.onNavigateFinish);
      window.addEventListener('popstate', this.onPopState);
      document.addEventListener('fullscreenchange', this.onFullscreenChange);
      window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
      window.addEventListener('pointerup', this.onWindowPointerUp, { passive: true });
      window.addEventListener('pointercancel', this.onWindowPointerUp, { passive: true });
      document.addEventListener('keydown', this.onKeyDown, true);
      window.addEventListener('scroll', this.onWindowScrollGuard, { passive: true });
      window.addEventListener('wheel', this.onUserScrollIntent, { passive: true });
      this.syncIndicatorVisibility();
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
      if (!this.indicatorWrap) return;
      const isFs = Boolean(document.fullscreenElement);
      // Hiện thanh Home NGAY LẬP TỨC từ lúc bắt đầu bấm mở video (state === 'opening') để có thể kéo/spam đóng mở giữa chừng!
      const show = Boolean(
        this.isEnabled() &&
        (isWatchUrl() || this.state === 'opening' || this.state === 'dragging' || this.state === 'canceling') &&
        !isFs &&
        this.state !== 'closing'
      );
      this.indicatorWrap.classList.toggle('is-visible', show);
      this.indicatorWrap.classList.toggle('is-dragging', this.state === 'dragging');
    }

    /* -----------------------------------------------------------------------
       1. Bắt cú click vào video trên Trang chủ YouTube (kể cả khi đang hover #inline-preview-player!)
          -> Phóng mở nguyên trang Watch kiểu App iOS 27!
       ----------------------------------------------------------------------- */
    captureHomeLaunchCandidate(target, clientX, clientY) {
      if (!isHomeUrl() || !target || typeof target.closest !== 'function') return null;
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

    commitHomeLaunch(cand, overrideVid = '') {
      if (!cand) return;
      const nextVid = overrideVid || cand.vid || '';
      const interruptingCloseSameVideo = Boolean(
        this.state === 'closing' &&
        nextVid &&
        (nextVid === this.sourceVideoId || nextVid === this.launchHomeVideoId)
      );
      // Nếu đang đóng dở mà bấm sang video KHÁC -> hiện lại thumbnail cũ trước khi mở video mới!
      if (this.state === 'closing' && !interruptingCloseSameVideo) {
        const hiddenThumbs = document.querySelectorAll('.yt-lg-ios-source-hidden');
        for (let i = 0; i < hiddenThumbs.length; i++) {
          hiddenThumbs[i].classList.remove('yt-lg-ios-source-hidden');
        }
      }
      // Làm mới dấu thời gian (entryTime) của history.state Trang chủ NGAY trước khi rời Home
      try {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-refresh-home-state'));
      } catch (_err) { /* ignore */ }
      this.homeBrowseEl = cand.homeBrowse;
      if (this.state !== 'closing') {
        this.savedHomeScrollY = cand.scrollY;
        if (cand.homeBrowse && cand.homeBrowse.isConnected) {
          const hr = cand.homeBrowse.getBoundingClientRect();
          if (hr.width >= 200) {
            this.savedHomeLeft = Math.max(0, Math.round(hr.left));
          }
        }
      }
      const mast = document.querySelector('#masthead-container');
      this.savedHomeTop = (mast && mast.offsetHeight >= 40) ? Math.round(mast.offsetHeight) : 56;
      this.cameFromHome = true;
      this.watchDepth = 1;
      this.lastTrackedWatchUrl = '';
      this.sourceVideoId = nextVid;
      this.sourceCardEl = cand.card;
      this.sourceThumbEl = cand.thumb;
      this.sourceThumbSrc = cand.thumbSrc || (this.sourceVideoId ? `https://i.ytimg.com/vi/${this.sourceVideoId}/hqdefault.jpg` : '');
      this.originRect = cand.originRect;
      // Ghi nhớ cố định thẻ gốc trên Trang chủ cho cả phiên xem (kể cả khi nhảy sang nhiều video đề xuất!)
      this.launchHomeVideoId = this.sourceVideoId;
      this.launchHomeCardEl = cand.card;
      this.launchHomeThumbEl = cand.thumb;
      this.launchHomeThumbSrc = this.sourceThumbSrc;
      this.launchHomeOriginRect = cand.originRect ? { ...cand.originRect } : null;
      this.pendingHomeLaunch = null;
      this.beginAppOpen(interruptingCloseSameVideo);
    }

    onDocumentPointerDown(e) {
      if (!this.isEnabled()) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!isHomeUrl() && this.state !== 'closing') return;
      const cand = this.captureHomeLaunchCandidate(e.target, e.clientX, e.clientY);
      if (cand) {
        this.pendingHomeLaunch = cand;
      }
    }

    onDocumentClick(e) {
      if (!this.isEnabled()) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      if (isHomeUrl() || this.state === 'closing') {
        const cand = this.captureHomeLaunchCandidate(target, e.clientX, e.clientY) ||
          (this.pendingHomeLaunch && (performance.now() - this.pendingHomeLaunch.ts) < 600 ? this.pendingHomeLaunch : null);
        if (cand && this.state !== 'opening') {
          this.commitHomeLaunch(cand);
          return;
        }
      }
    }

    onNavigateStart(e) {
      if (!this.isEnabled()) return;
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
        // Nếu vừa vuốt về Trang chủ: chốt ngay window.scrollY = savedHomeScrollY TRƯỚC khi kết thúc animation (0 nháy về đầu trang!)
        if ((this.state === 'closing' || performance.now() < this.lockHomeScrollUntil) && this.savedHomeScrollY > 0) {
          window.scrollTo({ top: this.savedHomeScrollY, left: 0, behavior: 'instant' });
        }
        if (this.state !== 'closing') {
          this.cleanupTransitionClasses();
          this.ensureHomeDomConsistent();
        }
      } else if (isWatchUrl()) {
        // Nếu người dùng spam bấm video rồi bấm Backspace quá nhanh trước khi YouTube kịp đổi URL sang /watch:
        // ngay khi /watch vừa tới thì lập tức dừng video & lùi về Trang chủ gọn gàng, không kẹt trang!
        if (this.pendingBackOnceWatchLoads) {
          this.pendingBackOnceWatchLoads = false;
          const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
          if (vid && !vid.paused) {
            try { vid.pause(); } catch (_err) { /* ignore */ }
          }
          try {
            window.dispatchEvent(new CustomEvent('yt-lg-ios-block-home-refresh', {
              detail: { until: Date.now() + 5000 }
            }));
          } catch (_err) { /* ignore */ }
          window.history.back();
          return;
        }
        document.documentElement.classList.remove('yt-lg-ios-await-home');
        const hrefNow = window.location.href;
        const curVid = new URLSearchParams(window.location.search).get('v') || '';
        const isPop = (performance.now() - this.lastPopStateMs) < 350;
        // Đếm chính xác MỌI bước chuyển sang video mới (kể cả bấm đề xuất bên cạnh, autoplay, playlist...)
        // để khi vuốt về, history.go(-watchDepth) nhảy thẳng về Trang chủ, KHÔNG BAO GIỜ rewind lại video trước!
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
      // Nếu người dùng bấm nút Back trình duyệt thủ công
      if (isHomeUrl()) {
        this.cameFromHome = false;
        this.watchDepth = 0;
        this.lastTrackedWatchUrl = '';
        if (this.state === 'opening' || this.state === 'dragging' || this.state === 'canceling') {
          this.hardReset();
        }
      } else if (isWatchUrl()) {
        this.lastTrackedWatchUrl = window.location.href;
        if (this.state === 'closing' && this.cameFromHome && this.watchDepth > 0) {
          // Dự phòng tuyệt đối: nếu history.go(-steps) vì lý do nào đó vẫn dừng ở video trước -> lùi thêm 1 bước tới Trang chủ!
          window.history.back();
        } else if (this.watchDepth > 1) {
          this.watchDepth = Math.max(1, this.watchDepth - 1);
        }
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
      if (this.state === 'closing') return;
      if (isWatchUrl() || this.state === 'opening' || this.state === 'canceling') {
        e.preventDefault();
        e.stopPropagation();
        this.triggerKeyboardSwipeHome();
      }
    }

    triggerKeyboardSwipeHome() {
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
        this.cur.rTop = 0;
        this.cur.rBot = 0;
        this.cur.homeBlur = 1;
        this.cur.homeScale = 0.935;
        this.cur.veilOpacity = 0;
        this.activateHomeBackdrop();
        document.documentElement.classList.add('yt-lg-ios-watch-active');
        if (watchEl && this.savedWatchScrollY > 0) {
          watchEl.scrollTop = this.savedWatchScrollY;
        }
      }
      // Giả lập cú hất tay nhanh lên trên (vy = -780) để đóng mượt hệt vuốt thanh Home!
      this.commitSwipeToHome(0, -780);
    }

    /* -----------------------------------------------------------------------
       2. Khởi chạy Animation mở App iOS 27 (WWDC Spring + 3D Pitch trên-dưới thuần!)
       ----------------------------------------------------------------------- */
    beginAppOpen(preserveLivePose = false) {
      this.ensureOverlayElements();
      document.documentElement.classList.remove('yt-lg-ios-closing');
      const vw = this.getViewportW();
      const topH = this.savedHomeTop || 56;
      const sheetH = Math.max(200, window.innerHeight - topH);
      const sheetCy = topH + sheetH * 0.5;
      const o = this.originRect || { cx: vw * 0.5, cy: sheetCy, w: 320, h: 180 };

      // True Non-Linear Interruptible: nếu đang thu đóng dở cùng video đó -> giữ nguyên tọa độ & vận tốc sống để uốn cong bật ngược lên!
      this.state = 'opening';
      this.stateStartMs = performance.now();
      this.lastMs = this.stateStartMs;
      this.watchReadySinceMs = 0;
      this.measuredLivePlayer = false;
      this.lastWatchShadowSig = '';
      this.lastWatchBorderR = '';
      this.lastOpenFrameBorderR = '';
      this.lastVeilBorderR = '';
      this.awaitHomeTimer = 0;
      this.closeNavFired = false;
      this.closeFromUnreadyOpen = false;
      this.pendingBackOnceWatchLoads = false;
      this.lockHomeScrollUntil = 0;

      // Nghiêng 3D tự nhiên cả trục dọc & trục ngang (rotateX + rotateY + rotateZ) theo vị trí thẻ bật lên!
      const normX = clamp((o.cx - vw * 0.5) / Math.max(1, vw * 0.5), -1, 1);
      const normY = clamp((o.cy - sheetCy) / Math.max(1, sheetH * 0.5), -1, 1);
      this.openNormX = normX;
      this.openNormY = normY;

      if (!preserveLivePose) {
        this.cur.cx = o.cx;
        this.cur.cy = o.cy;
        this.cur.w = o.w;
        this.cur.h = o.h;
        this.cur.vcx = (vw * 0.5 - o.cx) * 1.45;
        this.cur.vcy = (sheetCy - o.cy) * 1.45;
        this.cur.vw = (vw - o.w) * 1.35;
        this.cur.vh = (sheetH - o.h) * 1.35;
        this.cur.rx = clamp(9 + normY * 6, -14, 16);
        this.cur.ry = clamp(-normX * 12, -14, 14);
        this.cur.rz = clamp(normX * 3.0, -4.5, 4.5);
        this.cur.vrx = -20;
        this.cur.vry = normX * 22;
        this.cur.vrz = -normX * 6;
        this.cur.rTop = 14;
        this.cur.rBot = 22;
        this.cur.vrTop = 150;
        this.cur.vrBot = 230;
        this.cur.homeBlur = 0;
        this.cur.homeScale = 1.0;
        this.cur.homeBright = 1.0;
        this.cur.veilOpacity = 1.0;
      }

      this.target.cx = vw * 0.5;
      this.target.cy = sheetCy;
      this.target.w = vw;
      this.target.h = sheetH;
      this.target.rx = 0;
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.rTop = 0;
      this.target.rBot = 0;

      // Khởi tạo đích bay của màng thumbnail vào ĐÚNG vị trí khung video player (nhanh gọn đồng bộ spring mở!)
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
        this.vCur.vcx = (pTarget.cx - o.cx) * 1.45;
        this.vCur.vcy = (pTarget.cy - o.cy) * 1.45;
        this.vCur.vw = (pTarget.w - o.w) * 1.35;
        this.vCur.vh = (pTarget.h - o.h) * 1.35;
      }
      this.vTarget.cx = pTarget.cx;
      this.vTarget.cy = pTarget.cy;
      this.vTarget.w = pTarget.w;
      this.vTarget.h = pTarget.h;

      this.activateHomeBackdrop();
      if (this.sourceThumbEl && this.sourceThumbEl.isConnected) {
        this.sourceThumbEl.classList.add('yt-lg-ios-source-hidden');
      }
      if (this.openFrameEl) {
        this.openFrameEl.classList.add('is-active');
      }
      if (this.veilImg && this.sourceThumbSrc) {
        this.veilImg.src = this.sourceThumbSrc;
      }
      if (this.veilEl) {
        this.veilEl.classList.add('is-active');
      }

      playTransitionSfx('open');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    activateHomeBackdrop() {
      const homeEl = (this.homeBrowseEl && this.homeBrowseEl.isConnected) ? this.homeBrowseEl : getHomeBrowseEl();
      if (!homeEl) return;
      this.homeBrowseEl = homeEl;
      document.documentElement.style.setProperty('--yt-lg-home-left', `${this.savedHomeLeft || 72}px`);
      document.documentElement.style.setProperty('--yt-lg-home-top', `${this.savedHomeTop || 56}px`);
      document.documentElement.classList.add('yt-lg-ios-home-bg-on');
      // Giữ nguyên đúng vị trí cuộn cũ của Trang chủ YouTube!
      homeEl.scrollTop = this.savedHomeScrollY;
    }

    /* -----------------------------------------------------------------------
       3. Tương tác vuốt thanh Home Indicator ở đáy màn hình tab!
       ----------------------------------------------------------------------- */
    onIndicatorPointerDown(e) {
      if (!this.isEnabled() || document.fullscreenElement) return;
      if (!isWatchUrl() && this.state !== 'opening' && this.state !== 'canceling') return;
      if (e.button !== 0) return;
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
        this.cur.rTop = 0;
        this.cur.rBot = 0;
        this.cur.homeBlur = 14;
        this.cur.homeScale = 0.92;
        this.cur.homeBright = 0.58;
        this.cur.veilOpacity = 0;
        // Đặt target trùng 100% vị trí hiện tại để lúc vừa chạm tay (chưa kéo) KHÔNG có bất kỳ cú nháy hay viền nào!
        this.target.cx = vw * 0.5;
        this.target.cy = sheetCy;
        this.target.w = vw;
        this.target.h = sheetH;
        this.target.rx = 0;
        this.target.ry = 0;
        this.target.rz = 0;
        this.target.rTop = 0;
        this.target.rBot = 0;
        this.lastWatchShadowSig = '';
      }

      // Chuẩn bị lớp Trang chủ phía sau ngay lập tức (0 reload!)
      // Lưu đúng vị trí cuộn hiện tại của trang Watch (vd đang đọc bình luận) TRƯỚC khi cố định ytd-watch-flexy!
      if (!wasActive) {
        this.savedWatchScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      }
      this.activateHomeBackdrop();
      document.documentElement.classList.add('yt-lg-ios-watch-active');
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
        maxUp: 0
      };

      playTransitionSfx('grab');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    onWindowPointerMove(e) {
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

      // Đường cong đàn hồi rubber-band đúng iPhone iOS 27 (ảnh 4!)
      const pull = 1 - Math.exp(-upDist / 260);
      const downRubber = dy > 0 ? Math.min(24, dy * 0.14) : 0;
      const scale = clamp(1 - 0.54 * pull, 0.42, 1.0);

      this.target.w = vw * scale;
      this.target.h = sheetH * scale;
      this.target.cx = vw * 0.5 + dx * (0.42 + 0.36 * pull);
      this.target.cy = sheetCy - upDist * 0.44 + downRubber;

      // Nghiêng 3D tự nhiên cả ngang & dọc theo hướng kéo ngón tay (rotateX + rotateY + rotateZ)
      const normDx = clamp(dx / Math.max(180, vw * 0.35), -1, 1);
      this.target.rx = clamp(pull * 13.5 + clamp(-this.drag.vy / 280, -3.5, 5.5), -6, 18);
      this.target.ry = clamp(normDx * 12.5 + clamp(this.drag.vx / 300, -4.5, 4.5), -16, 16);
      this.target.rz = clamp(normDx * 3.8, -5.5, 5.5);

      // Bo góc bất đối xứng động kiểu ảnh 4: 2 góc đáy uốn cong sâu tạo cảm giác tấm kính mềm đang bị kéo lên!
      this.target.rTop = 10 + 34 * pull;
      this.target.rBot = 14 + 78 * pull;
    }

    onWindowPointerUp(e) {
      if (this.state !== 'dragging' || !this.drag) return;
      const dx = (e && Number.isFinite(e.clientX) ? e.clientX : this.drag.lastX) - this.drag.startX;
      const dy = (e && Number.isFinite(e.clientY) ? e.clientY : this.drag.lastY) - this.drag.startY;
      const upDist = Math.max(0, -dy);
      const vx = this.drag.vx;
      const vy = this.drag.vy;
      this.drag = null;

      // Nếu chỉ tap nhẹ (< 10px) -> nhún gợi ý nhẹ lên rồi nẩy về Watch
      if (upDist < 10 && Math.abs(dx) < 12) {
        this.cur.vcy -= 380;
        this.cur.vrx += 34;
        this.cancelSwipeToWatch();
        return;
      }

      // Quy tắc commit về Trang chủ theo vị trí + vận tốc hất kiểu iPhone!
      const shouldGoHome = (upDist > 135 && vy < 240) || (upDist > 42 && vy < -360);
      if (shouldGoHome) {
        this.commitSwipeToHome(vx, vy);
      } else {
        this.cancelSwipeToWatch(vx, vy);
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
      this.target.rTop = 0;
      this.target.rBot = 0;
      playTransitionSfx('cancel');
      this.syncIndicatorVisibility();
      this.startLoop();
    }

    computeRestHomeTargetRect() {
      const vw = this.getViewportW();
      const vh = window.innerHeight;
      // Ưu tiên đo trực tiếp thẻ thumbnail sống trên Trang chủ (bù ngược lại hệ số homeScale đang áp trên homeBrowseEl!)
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        let thumb = this.sourceThumbEl && this.sourceThumbEl.isConnected ? this.sourceThumbEl : null;
        if (!thumb && this.sourceVideoId) {
          const found = findHomeThumbByVideoId(this.homeBrowseEl, this.sourceVideoId);
          if (found) {
            this.sourceCardEl = found.card;
            this.sourceThumbEl = found.thumb;
            thumb = found.thumb;
          }
        }
        if (!thumb && this.launchHomeThumbEl && this.launchHomeThumbEl.isConnected) {
          this.sourceCardEl = this.launchHomeCardEl;
          this.sourceThumbEl = this.launchHomeThumbEl;
          thumb = this.launchHomeThumbEl;
        }
        if (!thumb && this.launchHomeVideoId) {
          const foundOrig = findHomeThumbByVideoId(this.homeBrowseEl, this.launchHomeVideoId);
          if (foundOrig) {
            this.sourceCardEl = foundOrig.card;
            this.sourceThumbEl = foundOrig.thumb;
            thumb = foundOrig.thumb;
          }
        }
        if (thumb) {
          const r = thumb.getBoundingClientRect();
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
      }
      if (this.launchHomeOriginRect) {
        return { ...this.launchHomeOriginRect, matchedThumb: true };
      }
      if (this.originRect) {
        return { ...this.originRect, matchedThumb: true };
      }
      return { cx: vw * 0.5, cy: vh * 0.58, w: 180, h: 102, matchedThumb: false };
    }

    commitSwipeToHome(vx, vy) {
      const wasOpening = this.state === 'opening';
      const unreadyOpen = Boolean(wasOpening && !this.watchReadySinceMs);
      this.state = 'closing';
      this.stateStartMs = performance.now();
      this.closeNavFired = false;
      this.closeFromUnreadyOpen = unreadyOpen;
      // Mở khóa pointer-events trên Trang chủ ngay khi bắt đầu thu đóng -> bấm lại vào video giữa chừng sẽ ngắt ngang phi tuyến tức thì!
      document.documentElement.classList.add('yt-lg-ios-closing');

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

      const dest = this.computeRestHomeTargetRect();
      this.target.cx = dest.cx;
      this.target.cy = dest.cy;
      this.target.w = dest.w;
      this.target.h = dest.h;
      this.target.rx = 0;
      this.target.ry = 0;
      this.target.rz = 0;
      this.target.rTop = 12;
      this.target.rBot = 12;
      this.closingHasThumb = dest.matchedThumb;

      if (this.veilEl) {
        if (this.veilImg && this.sourceThumbSrc && !this.veilImg.src) {
          this.veilImg.src = this.sourceThumbSrc;
        }
        this.veilEl.classList.add('is-active');
      }

      playTransitionSfx('close');
      this.syncIndicatorVisibility();

      // Điều hướng SPA về đúng Trang chủ CŨ (KHÔNG làm mới feed!)
      this.triggerBackToHomeNoReload();
      this.startLoop();
    }

    triggerBackToHomeNoReload() {
      if (this.closeNavFired) return;
      this.closeNavFired = true;
      this.lockHomeScrollUntil = performance.now() + 1800;
      // Báo sang MAIN world (quality-bridge.js) chặn YouTube tự fetch làm mới FEwhat_to_watch trong 5 giây
      // -> dù xem video lâu tới đâu hay chuyển nhiều video đề xuất, vuốt về vẫn giữ NGUYÊN danh sách video Trang chủ cũ!
      try {
        window.dispatchEvent(new CustomEvent('yt-lg-ios-block-home-refresh', {
          detail: { until: Date.now() + 5000 }
        }));
      } catch (_err) { /* ignore */ }
      try {
        if ('scrollRestoration' in window.history) {
          window.history.scrollRestoration = 'manual';
        }
      } catch (_err) { /* ignore */ }
      // Tạm dừng video đang phát để âm thanh tắt mượt ngay khi vuốt về Trang chủ
      const vid = document.querySelector('ytd-watch-flexy video.html5-main-video');
      if (vid && !vid.paused) {
        try { vid.pause(); } catch (_err) { /* ignore */ }
      }
      // Nếu người dùng bấm Backspace/vuốt đóng QUÁ NHANH khi URL vẫn đang là '/' (YouTube chưa kịp pushState sang /watch):
      // KHÔNG gọi history.go(-1) kẻo làm lệch lịch sử trình duyệt -> chờ đúng lúc /watch vừa đáp rồi mới lùi về Trang chủ!
      if (isHomeUrl()) {
        this.pendingBackOnceWatchLoads = true;
        this.watchDepth = 0;
        this.cameFromHome = false;
        this.lastTrackedWatchUrl = '';
        return;
      }

      if (this.watchDepth > 0) {
        const steps = this.watchDepth;
        this.watchDepth = 0;
        this.cameFromHome = false;
        this.lastTrackedWatchUrl = '';
        try {
          window.history.go(-steps);
        } catch (_err) {
          window.history.back();
        }
      } else if (getHomeBrowseEl() && window.history.length > 1) {
        // Đã từng có Trang chủ trong cache SPA -> dùng history.back() để KHÔNG làm mới trang chủ!
        window.history.back();
      } else {
        // Trường hợp mở trực tiếp tab mới bằng link video không có lịch sử Home -> điều hướng SPA về Trang chủ
        const homeNav = document.querySelector('ytd-guide-entry-renderer a[href="/"], ytd-mini-guide-entry-renderer a[href="/"], a#logo');
        if (homeNav) {
          homeNav.click();
        } else {
          window.history.back();
        }
      }
    }

    /* -----------------------------------------------------------------------
       4. Vòng lặp vật lý Spring 60–240fps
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

      // Chọn tham số WWDC Spring chuẩn cho từng pha
      let respPos = 0.42;
      let dampPos = 0.85;
      let respSize = 0.40;
      let dampSize = 0.86;
      let respTilt = 0.36;
      let dampTilt = 0.82;

      if (this.state === 'dragging') {
        respPos = 0.085;
        dampPos = 0.94;
        respSize = 0.095;
        dampSize = 0.94;
        respTilt = 0.12;
        dampTilt = 0.90;
      } else if (this.state === 'opening') {
        // Spring mở nhanh gọn dứt khoát (response ~0.30s), nghiêng 3D tự nhiên cả ngang & dọc!
        respPos = 0.30;
        dampPos = 0.88;
        respSize = 0.28;
        dampSize = 0.89;
        respTilt = 0.29;
        dampTilt = 0.86;
        this.target.cx = vw * 0.5;
        this.target.cy = sheetCy;
        this.target.w = vw;
        this.target.h = sheetH;
        const sizeProg = clamp(this.cur.w / Math.max(1, vw), 0, 1);
        const arcEnv = Math.sin(clamp(sizeProg, 0, 1) * Math.PI);
        this.target.rTop = arcEnv * 28;
        this.target.rBot = arcEnv * 46;
        this.target.rx = arcEnv * 8.0;
        this.target.ry = -(this.openNormX || 0) * arcEnv * 8.5;
        this.target.rz = (this.openNormX || 0) * arcEnv * 2.2;
      } else if (this.state === 'closing') {
        respPos = 0.36;
        dampPos = 0.84;
        respSize = 0.34;
        dampSize = 0.85;
        respTilt = 0.34;
        dampTilt = 0.82;
        const sizeProg = clamp((this.cur.w - this.target.w) / Math.max(40, vw - this.target.w), 0, 1);
        const arcEnv = Math.sin(sizeProg * Math.PI);
        this.target.rTop = 12 + arcEnv * 26;
        this.target.rBot = 12 + arcEnv * 48;
        // Nghiêng 3D tự nhiên cả ngang & dọc theo quỹ đạo thu về thumbnail!
        this.target.rx = clamp(-this.cur.vcy / 210, -10, 14) * arcEnv;
        this.target.ry = clamp(this.cur.vcx / 230, -13, 13) * arcEnv;
        this.target.rz = clamp(this.cur.vcx / 560, -3.8, 3.8) * arcEnv;
      } else if (this.state === 'canceling') {
        respPos = 0.32;
        dampPos = 0.86;
        respSize = 0.32;
        dampSize = 0.86;
        respTilt = 0.30;
        dampTilt = 0.84;
      }

      // Tích phân lò xo WWDC cho vị trí, kích thước, nghiêng 3D và bo góc bất đối xứng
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

      s = stepSpringScalar(this.cur.rTop, this.cur.vrTop, this.target.rTop, 0.24, 0.88, dt);
      this.cur.rTop = Math.max(0, s.val); this.cur.vrTop = s.vel;

      s = stepSpringScalar(this.cur.rBot, this.cur.vrBot, this.target.rBot, 0.24, 0.88, dt);
      this.cur.rBot = Math.max(0, s.val); this.cur.vrBot = s.vel;

      // Cập nhật spring riêng cho màng thumbnail khi đang mở -> đo #movie_player ĐÚNG 1 LẦN (tránh layout thrash mỗi frame!)
      if (this.state === 'opening') {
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

      // Trang chủ nền phía sau: CHỈ animate GPU scale + opacity của scrim mờ tĩnh (KHÔNG animate filter: blur mỗi frame!)
      const wantBlur = openness;
      const wantScale = 1.0 - 0.065 * openness;
      const kBg = 1 - Math.exp(-22 * dt);
      this.cur.homeBlur += (wantBlur - this.cur.homeBlur) * kBg;
      this.cur.homeScale += (wantScale - this.cur.homeScale) * kBg;

      this.applyVisualFrame(vw, sheetH, topH, openness, elapsed, nowMs);

      // Kiểm tra điều kiện dừng cho các trạng thái không phải đang kéo tay
      if (this.state !== 'dragging') {
        const settled =
          elapsed > 100 &&
          Math.abs(this.cur.cx - this.target.cx) < 0.8 &&
          Math.abs(this.cur.cy - this.target.cy) < 0.8 &&
          Math.abs(this.cur.w - this.target.w) < 1.2 &&
          Math.abs(this.cur.h - this.target.h) < 1.2 &&
          Math.abs(this.cur.vcx) < 20 &&
          Math.abs(this.cur.vcy) < 20 &&
          Math.abs(this.cur.vw) < 24 &&
          Math.abs(this.cur.vh) < 24 &&
          Math.abs(this.cur.rx - this.target.rx) < 0.35;

        const openStillWaitingWatch =
          this.state === 'opening' &&
          elapsed < 1600 &&
          (!this.watchReadySinceMs || (nowMs - this.watchReadySinceMs) < 175);

        if ((!openStillWaitingWatch && settled) || elapsed > 1650) {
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

      // Nghiêng 3D tự nhiên cả ngang & dọc (rotateX + rotateY + rotateZ)
      const tr =
        `perspective(1100px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ` +
        `rotateX(${this.cur.rx.toFixed(2)}deg) rotateY(${this.cur.ry.toFixed(2)}deg) rotateZ(${this.cur.rz.toFixed(2)}deg) ` +
        `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

      // Bo góc làm tròn số nguyên & chỉ ghi vào DOM khi thay đổi (giảm tối đa re-clip GPU mỗi frame!)
      const rTopX = Math.round(Math.min(vw * 0.48, this.cur.rTop / sx));
      const rTopY = Math.round(Math.min(sheetH * 0.48, this.cur.rTop / sy));
      const rBotX = Math.round(Math.min(vw * 0.48, this.cur.rBot / sx));
      const rBotY = Math.round(Math.min(sheetH * 0.48, this.cur.rBot / sy));
      const borderR = (rTopX === 0 && rBotX === 0)
        ? '0px'
        : `${rTopX}px ${rTopX}px ${rBotX}px ${rBotX}px / ${rTopY}px ${rTopY}px ${rBotY}px ${rBotY}px`;

      // 1. Cập nhật lớp nền Trang chủ YouTube phía sau: CHỈ thuần GPU scale + opacity scrim (0 blur pass!)
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        this.homeBrowseEl.style.transform = `translate3d(0,0,0) scale(${this.cur.homeScale.toFixed(4)})`;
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

      // 1b. Khung nền Watch bung đồng bộ cùng lúc với thumbnail khi mở (và tan mượt nếu bị ngắt ngang sang đóng — 0 bụp!)
      if (this.openFrameEl) {
        if (this.state === 'opening') {
          this.openFrameEl.classList.add('is-active');
          this.openFrameEl.style.transform = tr;
          if (this.lastOpenFrameBorderR !== borderR) {
            this.lastOpenFrameBorderR = borderR;
            this.openFrameEl.style.borderRadius = borderR;
          }
          this.openFrameEl.style.opacity = '1';
        } else if (this.state === 'closing' && this.closeFromUnreadyOpen) {
          const frameOp = clamp(openness * 1.15, 0, 1);
          if (frameOp > 0.01) {
            this.openFrameEl.classList.add('is-active');
            this.openFrameEl.style.transform = tr;
            if (this.lastOpenFrameBorderR !== borderR) {
              this.lastOpenFrameBorderR = borderR;
              this.openFrameEl.style.borderRadius = borderR;
            }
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

      // 2. Cập nhật trang Watch (`ytd-watch-flexy`) phóng ra / thu về nguyên trang!
      const watchEl = getWatchFlexyEl();
      const watchReady = this.state === 'opening'
        ? Boolean(watchEl && isWatchVisible(watchEl))
        : Boolean(watchEl && watchEl.isConnected);
      if (watchReady) {
        if (this.state === 'opening' && !this.watchReadySinceMs) {
          const mainVideo = watchEl.querySelector('video.html5-main-video');
          const videoPainted = Boolean(mainVideo && mainVideo.readyState >= 2 && mainVideo.videoWidth > 0);
          if (videoPainted || elapsed >= 820) {
            this.watchReadySinceMs = nowMs;
          }
        }
        this.watchEl = watchEl;
        document.documentElement.classList.add('yt-lg-ios-watch-active');
        watchEl.style.transform = tr;
        if (this.lastWatchBorderR !== borderR) {
          this.lastWatchBorderR = borderR;
          watchEl.style.borderRadius = borderR;
        }
        if (this.state === 'closing' && !this.closingHasThumb) {
          watchEl.style.opacity = clamp(openness * 1.4, 0, 1).toFixed(3);
        } else {
          watchEl.style.opacity = '1';
        }
      }

      // 3. Cập nhật Hero Thumbnail Veil (chờ khung video vẽ xong mới tan mượt 170ms — 0 nháy đen lúc mở, 0 giật lúc đóng!)
      if (this.veilEl) {
        let veilOp = 0;
        if (this.state === 'opening') {
          if (!this.watchReadySinceMs) {
            veilOp = 1;
          } else {
            const sinceReady = nowMs - this.watchReadySinceMs;
            veilOp = clamp(1 - sinceReady / 170, 0, 1);
          }
        } else if (this.state === 'closing') {
          if (this.closeFromUnreadyOpen) {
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
          // Dùng hộp gốc chuẩn 16:9 (1600×900) để tỷ lệ khung hình thumbnail KHÔNG BAO GIỜ bị kéo giãn dọc cả khi mở lẫn khi đóng!
          const VEIL_W = 1600;
          const VEIL_H = 900;
          if (this.state === 'opening') {
            const vsx = clamp(this.vCur.w / VEIL_W, 0.04, 2.0);
            const vsy = clamp(this.vCur.h / VEIL_H, 0.04, 2.0);
            const vtx = this.vCur.cx - VEIL_W * 0.5;
            const vty = this.vCur.cy - VEIL_H * 0.5;
            const vTr =
              `perspective(1100px) translate3d(${vtx.toFixed(2)}px, ${vty.toFixed(2)}px, 0) ` +
              `rotateX(${this.cur.rx.toFixed(2)}deg) rotateY(${this.cur.ry.toFixed(2)}deg) rotateZ(${this.cur.rz.toFixed(2)}deg) ` +
              `scale(${vsx.toFixed(4)}, ${vsy.toFixed(4)})`;
            const vrBase = 12 + Math.sin(clamp(openness, 0, 1) * Math.PI) * 14;
            const vrx = Math.min(VEIL_W * 0.48, vrBase / vsx);
            const vry = Math.min(VEIL_H * 0.48, vrBase / vsy);
            this.veilEl.style.transform = vTr;
            this.veilEl.style.borderRadius = `${vrx.toFixed(1)}px / ${vry.toFixed(1)}px`;
          } else {
            const csx = clamp(this.cur.w / VEIL_W, 0.04, 2.0);
            const csy = clamp(this.cur.h / VEIL_H, 0.04, 2.0);
            const ctx = this.cur.cx - VEIL_W * 0.5;
            const cty = this.cur.cy - VEIL_H * 0.5;
            const cTr =
              `perspective(1100px) translate3d(${ctx.toFixed(2)}px, ${cty.toFixed(2)}px, 0) ` +
              `rotateX(${this.cur.rx.toFixed(2)}deg) rotateY(${this.cur.ry.toFixed(2)}deg) rotateZ(${this.cur.rz.toFixed(2)}deg) ` +
              `scale(${csx.toFixed(4)}, ${csy.toFixed(4)})`;
            const crTopX = Math.min(VEIL_W * 0.48, this.cur.rTop / csx);
            const crTopY = Math.min(VEIL_H * 0.48, this.cur.rTop / csy);
            const crBotX = Math.min(VEIL_W * 0.48, this.cur.rBot / csx);
            const crBotY = Math.min(VEIL_H * 0.48, this.cur.rBot / csy);
            this.veilEl.style.transform = cTr;
            this.veilEl.style.borderRadius = `${crTopX.toFixed(1)}px ${crTopX.toFixed(1)}px ${crBotX.toFixed(1)}px ${crBotX.toFixed(1)}px / ${crTopY.toFixed(1)}px ${crTopY.toFixed(1)}px ${crBotY.toFixed(1)}px ${crBotY.toFixed(1)}px`;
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
      this.state = 'idle';
      this.stopLoop();

      if (prevState === 'closing') {
        playTransitionSfx('land');
        const restoreScroll = this.savedHomeScrollY;
        // Nếu mở tab video trực tiếp (chưa có Trang chủ trong cache) và YouTube vẫn đang tải / -> giữ ẩn ytd-watch-flexy
        // cho tới khi yt-navigate-finish vào Trang chủ để KHÔNG nháy lại khung video vừa đóng!
        if (!isHomeUrl() || !this.closingHasThumb) {
          document.documentElement.classList.add('yt-lg-ios-await-home');
          if (this.awaitHomeTimer) window.clearTimeout(this.awaitHomeTimer);
          this.awaitHomeTimer = window.setTimeout(() => {
            this.awaitHomeTimer = 0;
            document.documentElement.classList.remove('yt-lg-ios-await-home');
          }, 1600);
        }
        this.cleanupTransitionClasses();
        this.ensureHomeDomConsistent();
        if (restoreScroll > 0) {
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
          }, 90);
        }
      } else if (prevState === 'canceling') {
        const restoreWatchScroll = this.savedWatchScrollY;
        this.cleanupTransitionClasses();
        if (restoreWatchScroll > 0 && isWatchUrl()) {
          window.scrollTo(0, restoreWatchScroll);
        }
      } else {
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

    cleanupTransitionClasses() {
      document.documentElement.classList.remove('yt-lg-ios-home-bg-on', 'yt-lg-ios-watch-active', 'yt-lg-ios-closing');
      this.lastWatchShadowSig = '';
      this.lastWatchBorderR = '';
      this.lastOpenFrameBorderR = '';
      this.lastVeilBorderR = '';
      if (this.scrimEl) {
        this.scrimEl.classList.remove('is-active');
        this.scrimEl.style.opacity = '0';
      }
      if (this.openFrameEl) {
        this.openFrameEl.classList.remove('is-active');
        this.openFrameEl.style.transform = '';
        this.openFrameEl.style.borderRadius = '';
        this.openFrameEl.style.opacity = '0';
      }
      if (this.homeBrowseEl && this.homeBrowseEl.isConnected) {
        this.homeBrowseEl.style.transform = '';
        this.homeBrowseEl.style.filter = '';
        this.homeBrowseEl.scrollTop = 0;
      }
      if (this.watchEl && this.watchEl.isConnected) {
        this.watchEl.style.transform = '';
        this.watchEl.style.borderRadius = '';
        this.watchEl.style.boxShadow = '';
        this.watchEl.style.opacity = '';
        this.watchEl.scrollTop = 0;
      }
      const wNow = getWatchFlexyEl();
      if (wNow) {
        wNow.style.transform = '';
        wNow.style.borderRadius = '';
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
        this.veilEl.style.borderRadius = '';
        this.veilEl.style.opacity = '0';
      }
    }

    hardReset() {
      this.state = 'idle';
      this.drag = null;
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
