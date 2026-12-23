(() => {
  'use strict';

  const { STORAGE_KEY, DEFAULT_SETTINGS, mergeSettings } = window.YTLiquidGlassConfig;
  const { createLiquidGlassRenderer } = window.YTLiquidGlassRenderer;
  const i18nT = (key, vars) =>
    window.YTLiquidGlassI18n
      ? window.YTLiquidGlassI18n.t(currentSettings.language, key, vars)
      : key;

  let currentSettings = mergeSettings(DEFAULT_SETTINGS);
  const controllers = new Map(); // playerEl -> PlayerGlassController

  // ---------------------------------------------------------------------------
  // Center Control Crisp Vector Icons (No Drop Shadows)
  // ---------------------------------------------------------------------------

  const SVG_PLAY = `
    <svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
      <path d="M9.4 5.9c0-1.15 1.24-1.87 2.24-1.3l12.1 7.08c.99.58.99 2.02 0 2.6l-12.1 7.08c-1 .58-2.24-.14-2.24-1.3V5.9z"/>
    </svg>`;

  const SVG_PAUSE = `
    <svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
      <rect x="7" y="5.5" width="4.8" height="17" rx="1.8"/>
      <rect x="16.2" y="5.5" width="4.8" height="17" rx="1.8"/>
    </svg>`;

  const SVG_REPLAY = `
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M13.5 6.0 A 8.5 8.5 0 1 1 6.7 10.1"/>
      <polyline points="14.6,3.2 10.9,6.0 14.6,8.8"/>
    </svg>`;

  function makeSeekSvg(direction, seconds) {
    const label = String(seconds);
    if (direction === 'back') {
      return `
        <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path d="M13.5 6.0 A 8.5 8.5 0 1 1 6.7 10.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <polyline points="14.8,3.1 11.1,6.0 14.8,8.9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="14" y="18.1" text-anchor="middle" fill="currentColor" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="8.4" font-weight="700">${label}</text>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M14.5 6.0 A 8.5 8.5 0 1 0 21.3 10.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <polyline points="13.2,3.1 16.9,6.0 13.2,8.9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="14" y="18.1" text-anchor="middle" fill="currentColor" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="8.4" font-weight="700">${label}</text>
      </svg>`;
  }

  // ---------------------------------------------------------------------------
  // Geometry & DOM Helpers
  // ---------------------------------------------------------------------------

  function parseRadiusPair(value, width, height) {
    if (!value) return 0;
    const parts = value.trim().split(/\s+/);
    const rxRaw = parts[0] || '0';
    const ryRaw = parts[1] || rxRaw;

    const toPx = (raw, ref) => {
      const s = raw.trim();
      if (s.endsWith('%')) {
        const pct = Number.parseFloat(s.slice(0, -1));
        return Number.isFinite(pct) ? (pct / 100) * ref : 0;
      }
      const n = Number.parseFloat(s);
      return Number.isFinite(n) ? n : 0;
    };

    return Math.min(toPx(rxRaw, width), toPx(ryRaw, height));
  }

  function parseComputedBorderRadius(cs, width, height) {
    const rTL = parseRadiusPair(cs.borderTopLeftRadius, width, height);
    const rTR = parseRadiusPair(cs.borderTopRightRadius, width, height);
    const rBR = parseRadiusPair(cs.borderBottomRightRadius, width, height);
    const rBL = parseRadiusPair(cs.borderBottomLeftRadius, width, height);
    return Math.max(0, Math.min(rTL, rTR, rBR, rBL));
  }

  function parseTransformTranslate(transformStr) {
    if (!transformStr || transformStr === 'none') return { tx: 0, ty: 0 };
    const m2d = transformStr.match(/^matrix\(([^)]+)\)$/);
    if (m2d) {
      const parts = m2d[1].split(',').map((v) => Number.parseFloat(v.trim()));
      if (parts.length === 6 && Number.isFinite(parts[4]) && Number.isFinite(parts[5])) {
        return { tx: parts[4], ty: parts[5] };
      }
    }
    const m3d = transformStr.match(/^matrix3d\(([^)]+)\)$/);
    if (m3d) {
      const parts = m3d[1].split(',').map((v) => Number.parseFloat(v.trim()));
      if (parts.length === 16 && Number.isFinite(parts[12]) && Number.isFinite(parts[13])) {
        return { tx: parts[12], ty: parts[13] };
      }
    }
    return { tx: 0, ty: 0 };
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number.parseFloat(cs.opacity) < 0.02) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width >= 10 && rect.height >= 10;
  }

  function getPaintedVideoRect(video) {
    const rect = video.getBoundingClientRect();
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || rect.width <= 0 || rect.height <= 0) {
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }

    const cs = window.getComputedStyle(video);
    const objectFit = cs.objectFit || 'contain';
    if (objectFit === 'fill') {
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }

    const scale =
      objectFit === 'cover'
        ? Math.max(rect.width / vw, rect.height / vh)
        : Math.min(rect.width / vw, rect.height / vh);

    const drawW = vw * scale;
    const drawH = vh * scale;
    return {
      left: rect.left + (rect.width - drawW) * 0.5,
      top: rect.top + (rect.height - drawH) * 0.5,
      width: drawW,
      height: drawH
    };
  }

  /**
   * Measure the actual pill shape of a YouTube control element.
   * Handles both direct rounded elements AND Delhi Modern pseudo-element (::before / ::after) pills.
   */
  function measurePillRect(el, isDelhiModern, isPopup = false) {
    const elRect = el.getBoundingClientRect();
    if (elRect.width < 10 || elRect.height < 10) return null;

    const cs = window.getComputedStyle(el);
    const elRadius = parseComputedBorderRadius(cs, elRect.width, elRect.height);

    // Inspect ::after / ::before for Delhi Modern pill backdrops
    if (!isPopup && isDelhiModern) {
      for (const pseudo of ['::after', '::before']) {
        const pcs = window.getComputedStyle(el, pseudo);
        if (!pcs || pcs.content === 'none' || pcs.display === 'none' || pcs.visibility === 'hidden') {
          continue;
        }
        const pw = Number.parseFloat(pcs.width);
        const ph = Number.parseFloat(pcs.height);
        if (!Number.isFinite(pw) || !Number.isFinite(ph) || pw < 18 || ph < 18) continue;
        if (pw > elRect.width + 14 || ph > elRect.height + 14) continue;

        const pr = parseComputedBorderRadius(pcs, pw, ph);
        // Only treat pseudo as the pill backdrop if it's rounded and covers most of the button height/width
        if (pr >= 8 && ph >= elRect.height * 0.55) {
          const { tx, ty } = parseTransformTranslate(pcs.transform);
          const topVal = Number.parseFloat(pcs.top);
          const leftVal = Number.parseFloat(pcs.left);
          const rightVal = Number.parseFloat(pcs.right);
          const bottomVal = Number.parseFloat(pcs.bottom);

          let left = elRect.left + (elRect.width - pw) * 0.5;
          let top = elRect.top + (elRect.height - ph) * 0.5;

          if (pcs.position === 'absolute') {
            if (Number.isFinite(leftVal) && !Number.isFinite(rightVal)) {
              left = elRect.left + leftVal + tx;
            } else if (Number.isFinite(leftVal) && Number.isFinite(rightVal)) {
              left = elRect.left + leftVal + tx;
            }
            if (Number.isFinite(topVal) && !Number.isFinite(bottomVal)) {
              top = elRect.top + topVal + ty;
            } else if (Number.isFinite(topVal) && Number.isFinite(bottomVal)) {
              top = elRect.top + topVal + ty;
            }
          }

          // Fallback to centered if computed offsets drifted weirdly outside the element
          const cxDiff = Math.abs(left + pw * 0.5 - (elRect.left + elRect.width * 0.5));
          const cyDiff = Math.abs(top + ph * 0.5 - (elRect.top + elRect.height * 0.5));
          if (cxDiff > elRect.width * 0.45) left = elRect.left + (elRect.width - pw) * 0.5;
          if (cyDiff > elRect.height * 0.45) top = elRect.top + (elRect.height - ph) * 0.5;

          return {
            left,
            top,
            width: pw,
            height: ph,
            borderRadius: pr
          };
        }
      }
    }

    // Direct element pill
    let left = elRect.left;
    let top = elRect.top;
    let width = elRect.width;
    let height = elRect.height;

    // On classic (non-Delhi) YouTube players, buttons fill the full 48px chrome height;
    // slightly inset vertically so rounded glass pills float cleanly under the progress bar.
    if (!isPopup && !isDelhiModern && height >= 42) {
      const insetY = 4;
      top += insetY;
      height -= insetY * 2;
    }

    const defaultRadius = isPopup ? 12 : Math.min(width, height) * 0.5;
    const borderRadius = elRadius >= 4 ? elRadius : defaultRadius;

    return { left, top, width, height, borderRadius };
  }

  function unionRects(rects) {
    if (!rects.length) return null;
    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    for (const r of rects) {
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.left + r.width > maxR) maxR = r.left + r.width;
      if (r.top + r.height > maxB) maxB = r.top + r.height;
    }
    const width = maxR - minL;
    const height = maxB - minT;
    if (width < 10 || height < 10) return null;
    return {
      left: minL,
      top: minT,
      width,
      height,
      borderRadius: Math.min(width, height) * 0.5
    };
  }

  // ---------------------------------------------------------------------------
  // Per-Player Liquid Glass Controller
  // ---------------------------------------------------------------------------

  class PlayerGlassController {
    constructor(playerEl) {
      this.playerEl = playerEl;
      this.canvas = null;
      this.renderer = null;
      this.rafId = null;
      this.disposed = false;
      this.isPointerOverControls = false;
      this.dirtyFrames = 4;
      this.lastVideoTime = -1;
      this.lastGeometrySig = '';
      this.taggedElements = new Set();
      this.taggedChildren = new Set();
      this.videoFrameCbId = null;
      this.boundVideo = null;
      this.lastVideoUploadFailed = false;

      // Center overlay state (created lazily when playButtonPosition === 'center')
      this.centerCanvas = null;
      this.centerRenderer = null;
      this.centerContainer = null;
      this.centerPlayBtn = null;
      this.centerBackBtn = null;
      this.centerFwdBtn = null;
      this.lastCenterGeometrySig = '';
      this.lastPlayState = '';
      this.lastSeekStepRendered = -1;

      // Dedicated Popup Liquid Glass layers (Settings Menu inside player + Right-Click Context Menu in body/player)
      this.popupCanvas = null;
      this.popupRenderer = null;
      this.contextCanvas = null;
      this.contextRenderer = null;
      this.popupChildObserver = null;
      this.lastPopupGeometrySig = '';
      this.lastContextGeometrySig = '';

      // Cursor-reactive Fresnel light & iOS 27 per-pill spring bounce state
      this.pointer = {
        targetX: -9999,
        targetY: -9999,
        x: -9999,
        y: -9999,
        targetActive: 0,
        active: 0,
        initialized: false
      };
      this.pillSprings = new Map(); // DOM pill el -> { scale, vel, target, pressed, pulse }
      this.pressedPillEl = null;
      this.lastStepMs = 0;

      this.init();
    }

    init() {
      const chromeBottom = this.playerEl.querySelector('.ytp-chrome-bottom');
      if (!chromeBottom) return;

      this.chromeBottom = chromeBottom;
      this.chromeControls = chromeBottom.querySelector('.ytp-chrome-controls');
      if (!this.chromeControls) return;

      this.canvas = document.createElement('canvas');
      this.canvas.className = 'yt-lg-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');

      // Insert as a direct sibling right BEFORE .ytp-chrome-bottom inside .html5-video-player
      // (z-index: 59 vs .ytp-chrome-bottom z-index: 60) so .ytp-chrome-bottom can use
      // mix-blend-mode: plus-lighter ("Add") over BOTH the Liquid Glass pills AND the <video>!
      const hostParent = this.chromeBottom.parentNode || this.playerEl;
      hostParent.insertBefore(this.canvas, this.chromeBottom);

      try {
        this.renderer = createLiquidGlassRenderer(this.canvas);
      } catch (err) {
        console.warn('[YouTube Liquid Glass] WebGL init failed:', err);
        this.dispose();
        return;
      }

      // Context loss recovery
      this.onContextLost = (e) => {
        e.preventDefault();
        this.clearTags();
        this.playerEl.classList.remove('yt-lg-active');
      };
      this.onContextRestored = () => {
        try {
          this.renderer = createLiquidGlassRenderer(this.canvas);
          this.markDirty(6);
        } catch (_err) {
          // Ignore
        }
      };
      this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

      // Observe player class changes (ytp-autohide, ytp-big-mode, ytp-delhi-modern, playing/paused)
      this.classObserver = new MutationObserver(() => {
        this.markDirty(8);
        this.ensureLoop();
      });
      this.classObserver.observe(this.playerEl, {
        attributes: true,
        attributeFilter: ['class']
      });

      // Observe control bar child mutations (chapters, playlist buttons, volume expansion, popup menu)
      this.controlsObserver = new MutationObserver(() => {
        this.markDirty(10);
        this.ensureLoop();
      });
      this.controlsObserver.observe(this.chromeControls, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'aria-expanded', 'hidden']
      });

      // Observe size changes
      this.resizeObserver = new ResizeObserver(() => {
        this.markDirty(10);
        this.ensureLoop();
      });
      this.resizeObserver.observe(this.playerEl);
      this.resizeObserver.observe(this.chromeBottom);
      this.resizeObserver.observe(this.chromeControls);

      // Pointer hover tracking inside controls + global smooth cursor for Fresnel specular
      const updatePointerPos = (e) => {
        if (!e || typeof e.clientX !== 'number') return;
        this.pointer.targetX = e.clientX;
        this.pointer.targetY = e.clientY;
        this.pointer.targetActive = 1;
        if (!this.pointer.initialized) {
          this.pointer.x = e.clientX;
          this.pointer.y = e.clientY;
          this.pointer.initialized = true;
        }
      };

      this.onPointerEnter = (e) => {
        this.isPointerOverControls = true;
        updatePointerPos(e);
        this.markDirty(20);
        this.ensureLoop();
      };
      this.onPointerMove = (e) => {
        this.isPointerOverControls = true;
        updatePointerPos(e);
        this.markDirty(12);
        this.ensureLoop();
      };
      this.onPointerLeave = () => {
        this.isPointerOverControls = false;
        this.markDirty(20);
        this.ensureLoop();
      };
      this.chromeBottom.addEventListener('pointerenter', this.onPointerEnter, { passive: true });
      this.chromeBottom.addEventListener('pointermove', this.onPointerMove, { passive: true });
      this.chromeBottom.addEventListener('pointerleave', this.onPointerLeave, { passive: true });

      this.onPlayerPointerMove = (e) => {
        updatePointerPos(e);
        this.markDirty(10);
        this.ensureLoop();
      };
      this.onPlayerPointerLeave = () => {
        this.pointer.targetActive = 0;
        this.markDirty(24);
        this.ensureLoop();
      };
      this.onPlayerInteract = (e) => {
        updatePointerPos(e);
        this.markDirty(14);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('pointerdown', this.onPlayerInteract, { passive: true });
      this.playerEl.addEventListener('click', this.onPlayerInteract, { passive: true });
      this.playerEl.addEventListener('pointerenter', this.onPlayerPointerMove, { passive: true });
      this.playerEl.addEventListener('pointermove', this.onPlayerPointerMove, { passive: true });
      this.playerEl.addEventListener('pointerleave', this.onPlayerPointerLeave, { passive: true });

      // iOS 27 whole-pill liquid drag-stretch + spring snap-back (capture phase catches all buttons & popups)
      this.suppressClickUntil = 0;
      this.activeContextEl = null;
      this.onPillPointerDown = (e) => {
        if (!currentSettings.enabled || e.button !== 0) return;
        const target = e.target;
        const inPlayer = Boolean(target && this.playerEl.contains(target));
        const inContext = Boolean(
          !inPlayer &&
          this.activeContextEl &&
          this.activeContextEl.isConnected &&
          target &&
          this.activeContextEl.contains(target)
        );
        if (!inPlayer && !inContext) return;
        updatePointerPos(e);
        const pillEl = this.findPillElementForTarget(target);
        if (!pillEl) return;
        const isSlider = Boolean(
          target &&
          typeof target.closest === 'function' &&
          target.closest('.ytp-volume-panel, .ytp-volume-slider, .ytp-menuitem-range, [role="slider"]')
        );
        const sp = this.getOrCreateSpring(pillEl);
        sp.pressed = true;
        sp.canDrag = !isSlider;
        sp.startX = e.clientX;
        sp.startY = e.clientY;
        sp.dragDist = 0;
        sp.target = 0.945;
        sp.vel = Math.min(sp.vel, -0.8);
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.pulse = Math.max(sp.pulse, 0.42);
        this.pressedPillEl = pillEl;
        this.markDirty(36);
        this.ensureLoop();
      };
      this.onPillPointerMove = (e) => {
        if (!currentSettings.enabled) return;
        if (!this.pressedPillEl) {
          // Keep cursor-reactive Fresnel active when hovering body-mounted right-click context menu
          if (this.activeContextEl && this.activeContextEl.isConnected && e.target && this.activeContextEl.contains(e.target)) {
            updatePointerPos(e);
            this.markDirty(4);
            this.ensureLoop();
          }
          return;
        }
        updatePointerPos(e);
        const sp = this.pillSprings.get(this.pressedPillEl);
        if (!sp || !sp.pressed || !sp.canDrag) return;

        const dx = e.clientX - sp.startX;
        const dy = e.clientY - sp.startY;
        const dist = Math.hypot(dx, dy);
        sp.dragDist = Math.max(sp.dragDist, dist);

        // Smooth Apple-style rubber-band resistance (tanh never hits a harsh stop)
        const maxShiftX = 18;
        const maxShiftY = 15;
        sp.targetTx = maxShiftX * Math.tanh(dx / (maxShiftX * 1.65));
        sp.targetTy = maxShiftY * Math.tanh(dy / (maxShiftY * 1.65));

        // Volume-preserving anisotropic liquid stretch along the drag axis
        const pullX = Math.tanh(Math.abs(dx) / 52);
        const pullY = Math.tanh(Math.abs(dy) / 52);
        const pullTotal = Math.tanh(dist / 58);
        sp.targetSx = 0.19 * pullX - 0.085 * pullY;
        sp.targetSy = 0.19 * pullY - 0.085 * pullX;
        // Gently lifts out of pressed state into glossy stretched droplet as you tug it
        sp.target = 0.945 + 0.085 * pullTotal;
        sp.pulse = Math.max(sp.pulse, 0.35 + 0.48 * pullTotal);

        this.markDirty(12);
        this.ensureLoop();
      };
      this.onPillPointerUp = (e) => {
        if (!this.pressedPillEl) return;
        const sp = this.pillSprings.get(this.pressedPillEl);
        if (sp) {
          const wasDragged = sp.dragDist > 6;
          if (sp.dragDist > 20) {
            // Suppress accidental button/menuitem activation when user intentionally dragged far to stretch
            this.suppressClickUntil = performance.now() + 90;
          }
          sp.pressed = false;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          if (e.type === 'pointerup') {
            if (wasDragged) {
              sp.vel += 1.25 * Math.min(1, sp.dragDist / 45);
            } else {
              sp.vel = Math.max(sp.vel, 2.65);
            }
            sp.pulse = 1.0;
          }
        }
        this.pressedPillEl = null;
        this.markDirty(56);
        this.ensureLoop();
      };
      this.onPillClickSuppress = (e) => {
        if (this.suppressClickUntil && performance.now() < this.suppressClickUntil) {
          this.suppressClickUntil = 0;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      };
      this.onPillDragStart = (e) => {
        if (this.pressedPillEl) {
          e.preventDefault();
        }
      };
      document.addEventListener('pointerdown', this.onPillPointerDown, true);
      document.addEventListener('click', this.onPillClickSuppress, true);
      document.addEventListener('dragstart', this.onPillDragStart, true);
      window.addEventListener('pointermove', this.onPillPointerMove, { passive: true });
      window.addEventListener('pointerup', this.onPillPointerUp, { passive: true });
      window.addEventListener('pointercancel', this.onPillPointerUp, { passive: true });

      // When center Play/Pause + Seek mode is active, disable clicking anywhere on the bare
      // video surface so only the center Liquid Glass buttons trigger Play/Pause/Seek.
      const INTERACTIVE_UI_SELECTOR = [
        '.yt-lg-center-controls',
        '.ytp-chrome-bottom',
        '.ytp-chrome-top',
        '.ytp-popup',
        '.ytp-contextmenu',
        '.ytp-cued-thumbnail-overlay',
        '.ytp-large-play-button',
        '.ytp-ad-module',
        '.ytp-ce-element',
        '.ytp-endscreen-content',
        '.ytp-cards-button',
        '.ytp-cards-teaser',
        '.ytp-iv-video-content',
        '.ytp-paid-content-overlay',
        '.ytp-autonav-endscreen-upnext-container',
        '.ytp-pause-overlay',
        '.ytp-suggested-action',
        'a',
        'button',
        'input'
      ].join(',');

      this.onVideoSurfaceBlock = (e) => {
        if (!currentSettings.enabled || currentSettings.playButtonPosition !== 'center') return;
        if (!this.playerEl.classList.contains('yt-lg-center-mode')) return;
        if (this.playerEl.classList.contains('unstarted-mode') || this.playerEl.classList.contains('ad-showing')) return;
        if (e.button !== 0) return;

        const target = e.target;
        if (target && typeof target.closest === 'function' && target.closest(INTERACTIVE_UI_SELECTOR)) {
          return;
        }

        // Allow clicking the video background to dismiss an already-open Settings menu or context menu
        const gearBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
        if (gearBtn && gearBtn.getAttribute('aria-expanded') === 'true') return;
        const ctxMenus = document.querySelectorAll('.ytp-popup.ytp-contextmenu, .ytp-contextmenu');
        for (const cm of ctxMenus) {
          if (isElementVisible(cm)) return;
        }

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.markDirty(12);
        this.ensureLoop();
      };

      this.playerEl.addEventListener('click', this.onVideoSurfaceBlock, true);
      this.playerEl.addEventListener('dblclick', this.onVideoSurfaceBlock, true);

      // Wake popup layer immediately on right-click or dynamically inserted/toggled popups
      this.onContextMenuOpen = () => {
        this.markDirty(36);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('contextmenu', this.onContextMenuOpen, { passive: true });

      this.popupChildObserver = new MutationObserver(() => {
        this.markDirty(12);
        this.ensureLoop();
      });
      // Observe ONLY direct child additions/removals on playerEl (zero subtree/attribute storm!)
      this.popupChildObserver.observe(this.playerEl, {
        childList: true
      });

      // Fullscreen & window resize
      this.onWindowResize = () => {
        this.markDirty(10);
        this.ensureLoop();
      };
      window.addEventListener('resize', this.onWindowResize, { passive: true });
      document.addEventListener('fullscreenchange', this.onWindowResize, { passive: true });
      document.addEventListener('visibilitychange', this.onWindowResize, { passive: true });

      this.syncEnabledState();
    }

    syncEnabledState() {
      if (this.disposed) return;
      if (currentSettings.enabled) {
        this.playerEl.classList.add('yt-lg-active');
        this.playerEl.classList.toggle('yt-lg-popup-glass', Boolean(currentSettings.targets.settingsPopup));
        this.playerEl.style.setProperty('--yt-lg-ui-opacity', String(currentSettings.iconOpacity));
        this.playerEl.style.setProperty('--yt-lg-ui-blend', currentSettings.blendMode);
        if (this.canvas) this.canvas.style.display = 'block';

        const isMini = this.isMiniplayerActive();
        this.playerEl.classList.toggle('yt-lg-miniplayer', isMini);

        if (currentSettings.playButtonPosition === 'center' || isMini) {
          this.ensureCenterOverlay();
          this.updateCenterSeekLabels();
          this.updateCenterPlayIcon(this.boundVideo || this.playerEl.querySelector('video'));
        } else {
          this.destroyCenterOverlay();
          this.playerEl.classList.remove('yt-lg-center-mode', 'yt-lg-center-hidden');
        }

        if (!currentSettings.targets.settingsPopup) {
          this.destroyPopupOverlay();
        }

        this.markDirty(12);
        this.ensureLoop();
      } else {
        this.playerEl.classList.remove('yt-lg-active', 'yt-lg-popup-glass', 'yt-lg-miniplayer', 'yt-lg-center-mode', 'yt-lg-center-hidden');
        this.playerEl.style.removeProperty('--yt-lg-ui-opacity');
        this.playerEl.style.removeProperty('--yt-lg-ui-blend');
        this.destroyCenterOverlay();
        this.destroyPopupOverlay();
        this.clearTags();
        if (this.renderer) this.renderer.clear();
        if (this.canvas) this.canvas.style.display = 'none';
        this.stopLoop();
      }
    }

    isMiniplayerActive() {
      if (this.playerEl.closest('ytd-miniplayer')) return true;
      if (this.playerEl.classList.contains('ytp-miniplayer-ui')) return true;
      const miniUi = this.playerEl.querySelector('.ytp-miniplayer-ui');
      if (miniUi && window.getComputedStyle(miniUi).display !== 'none') return true;
      return false;
    }

    ensurePopupCanvas() {
      if (this.popupCanvas && this.popupRenderer) return true;
      this.popupCanvas = document.createElement('canvas');
      this.popupCanvas.className = 'yt-lg-popup-canvas';
      this.popupCanvas.setAttribute('aria-hidden', 'true');
      this.playerEl.appendChild(this.popupCanvas);

      try {
        this.popupRenderer = createLiquidGlassRenderer(this.popupCanvas);
      } catch (err) {
        console.warn('[YouTube Liquid Glass] Popup WebGL init failed:', err);
        this.popupCanvas.remove();
        this.popupCanvas = null;
        this.popupRenderer = null;
        return false;
      }

      this.onPopupContextLost = (e) => {
        e.preventDefault();
      };
      this.onPopupContextRestored = () => {
        try {
          this.popupRenderer = createLiquidGlassRenderer(this.popupCanvas);
          this.markDirty(6);
        } catch (_err) {
          // Ignore
        }
      };
      this.popupCanvas.addEventListener('webglcontextlost', this.onPopupContextLost, false);
      this.popupCanvas.addEventListener('webglcontextrestored', this.onPopupContextRestored, false);
      return true;
    }

    ensureContextCanvas(ctxEl) {
      const targetParent = (ctxEl && ctxEl.parentNode) || document.body;
      if (this.contextCanvas && this.contextRenderer) {
        if (this.contextCanvas.parentNode !== targetParent) {
          targetParent.insertBefore(this.contextCanvas, ctxEl || null);
        }
        return true;
      }

      this.contextCanvas = document.createElement('canvas');
      this.contextCanvas.className = 'yt-lg-context-canvas';
      this.contextCanvas.setAttribute('aria-hidden', 'true');
      targetParent.insertBefore(this.contextCanvas, ctxEl || null);

      try {
        this.contextRenderer = createLiquidGlassRenderer(this.contextCanvas);
      } catch (err) {
        console.warn('[YouTube Liquid Glass] Context menu WebGL init failed:', err);
        this.contextCanvas.remove();
        this.contextCanvas = null;
        this.contextRenderer = null;
        return false;
      }

      this.onCtxCanvasLost = (e) => {
        e.preventDefault();
      };
      this.onCtxCanvasRestored = () => {
        try {
          this.contextRenderer = createLiquidGlassRenderer(this.contextCanvas);
          this.markDirty(6);
        } catch (_err) {
          // Ignore
        }
      };
      this.contextCanvas.addEventListener('webglcontextlost', this.onCtxCanvasLost, false);
      this.contextCanvas.addEventListener('webglcontextrestored', this.onCtxCanvasRestored, false);
      return true;
    }

    destroyPopupOverlay() {
      if (this.popupCanvas) {
        this.popupCanvas.removeEventListener('webglcontextlost', this.onPopupContextLost);
        this.popupCanvas.removeEventListener('webglcontextrestored', this.onPopupContextRestored);
        this.popupCanvas.remove();
        this.popupCanvas = null;
      }
      if (this.popupRenderer) {
        this.popupRenderer.dispose();
        this.popupRenderer = null;
      }
      if (this.contextCanvas) {
        this.contextCanvas.removeEventListener('webglcontextlost', this.onCtxCanvasLost);
        this.contextCanvas.removeEventListener('webglcontextrestored', this.onCtxCanvasRestored);
        this.contextCanvas.remove();
        this.contextCanvas = null;
      }
      if (this.contextRenderer) {
        this.contextRenderer.dispose();
        this.contextRenderer = null;
      }
      this.lastPopupGeometrySig = '';
      this.lastContextGeometrySig = '';
    }

    getOpenPopups() {
      if (!currentSettings.targets.settingsPopup) return { settingsEl: null, contextEl: null };

      // 1. Settings menu (lives inside playerEl)
      // Do NOT wait for cs.opacity >= 0.02 — detect at Frame 0 when YouTube starts fading in!
      let settingsEl = null;
      const sCand = this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
      const gearBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
      const gearClosed = gearBtn && gearBtn.getAttribute('aria-expanded') === 'false';
      if (sCand && !gearClosed && sCand.style.display !== 'none') {
        const cs = window.getComputedStyle(sCand);
        if (
          cs.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          sCand.offsetWidth >= 30 &&
          sCand.offsetHeight >= 30
        ) {
          settingsEl = sCand;
        }
      }

      // 2. Right-click context menu (YouTube mounts this in document.body in normal mode, or inside fullscreen element!)
      let contextEl = null;
      const pRect = this.playerEl.getBoundingClientRect();
      if (pRect.width >= 100 && pRect.height >= 80) {
        const ctxCands = document.querySelectorAll('.ytp-popup.ytp-contextmenu, .ytp-contextmenu');
        for (const cand of ctxCands) {
          if (cand.style.display === 'none') continue;
          const cs = window.getComputedStyle(cand);
          if (
            cs.display === 'none' ||
            cs.visibility === 'hidden' ||
            cand.offsetWidth < 30 ||
            cand.offsetHeight < 30
          ) {
            continue;
          }
          const cr = cand.getBoundingClientRect();
          // Verify this context menu overlaps this player (with generous edge tolerance)
          const overlaps =
            cr.right >= pRect.left - 40 &&
            cr.left <= pRect.right + 40 &&
            cr.bottom >= pRect.top - 40 &&
            cr.top <= pRect.bottom + 40;
          if (overlaps) {
            contextEl = cand;
            break;
          }
        }
      }

      return { settingsEl, contextEl };
    }

    renderPopups(popups, video, videoRect, dpr, isPlaying, videoChanged) {
      const { settingsEl, contextEl } = popups || {};
      this.activeContextEl = contextEl || null;
      const controlsRect = this.chromeControls ? this.chromeControls.getBoundingClientRect() : { height: 48 };
      const isBigMode = this.playerEl.classList.contains('ytp-big-mode') || controlsRect.height >= 56;
      const baseRadius = isBigMode ? 24 : 20;
      const MARGIN_PX = 28;
      let changed = false;

      // 1. Settings menu Liquid Glass (always display:block; toggle .yt-lg-visible for 0-lag GPU compositing!)
      if (!settingsEl) {
        if (this.popupCanvas) this.popupCanvas.classList.remove('yt-lg-visible');
        this.lastPopupGeometrySig = '';
      } else if (this.ensurePopupCanvas()) {
        const r = settingsEl.getBoundingClientRect();
        if (r.width >= 16 && r.height >= 16) {
          const pill = {
            el: settingsEl,
            isPopup: true,
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
            borderRadius: Math.min(Math.min(r.width, r.height) * 0.5, baseRadius),
            clickPulse: 0
          };
          this.applySpringToPill(pill);

          const offsetRefEl = this.popupCanvas.offsetParent || this.playerEl;
          const offsetRefRect = offsetRefEl.getBoundingClientRect();
          const pLeft = Math.floor(pill.left - MARGIN_PX);
          const pTop = Math.floor(pill.top - MARGIN_PX);
          const pW = Math.ceil(pill.width + MARGIN_PX * 2);
          const pH = Math.ceil(pill.height + MARGIN_PX * 2);

          const pSig = `${pLeft},${pTop},${pW},${pH},${Math.round(pill.left * 2)},${Math.round(pill.top * 2)},${Math.round(pill.width * 2)},${Math.round(pill.height * 2)},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${dpr}`;
          const pGeomChanged = pSig !== this.lastPopupGeometrySig;
          if (pGeomChanged) changed = true;

          if (isPlaying || videoChanged || pGeomChanged || this.dirtyFrames > 0) {
            if (pGeomChanged) {
              this.popupCanvas.style.left = `${pLeft - offsetRefRect.left}px`;
              this.popupCanvas.style.top = `${pTop - offsetRefRect.top}px`;
              this.popupCanvas.style.width = `${pW}px`;
              this.popupCanvas.style.height = `${pH}px`;
              this.lastPopupGeometrySig = pSig;
            }
            if (this.popupRenderer.updateSource(video)) {
              this.popupRenderer.resize(pW, pH, dpr, currentSettings.blurDownscale);
              this.popupRenderer.render({
                dpr,
                canvasRect: { left: pLeft, top: pTop, width: pW, height: pH },
                videoRect,
                pills: [
                  {
                    x: pill.left - pLeft,
                    y: pill.top - pTop,
                    width: pill.width,
                    height: pill.height,
                    borderRadius: pill.borderRadius,
                    clickPulse: pill.clickPulse || 0
                  }
                ],
                pointer: this.pointer,
                settings: currentSettings
              });
            }
          }
          // Reveal in lockstep with YouTube's native 0.1s opacity transition AFTER pixels are ready!
          this.popupCanvas.classList.add('yt-lg-visible');
        }
      }

      // 2. Right-click Context menu Liquid Glass (position: fixed right behind body > .ytp-contextmenu!)
      if (!contextEl) {
        if (this.contextCanvas) this.contextCanvas.classList.remove('yt-lg-visible');
        this.lastContextGeometrySig = '';
      } else if (this.ensureContextCanvas(contextEl)) {
        const r = contextEl.getBoundingClientRect();
        if (r.width >= 16 && r.height >= 16) {
          const pill = {
            el: contextEl,
            isPopup: true,
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
            borderRadius: Math.min(Math.min(r.width, r.height) * 0.5, baseRadius),
            clickPulse: 0
          };
          this.applySpringToPill(pill);

          const cs = window.getComputedStyle(contextEl);
          const ctxZ = Number.parseInt(cs.zIndex, 10);
          if (Number.isFinite(ctxZ) && ctxZ > 1) {
            this.contextCanvas.style.zIndex = String(ctxZ - 1);
          }

          const cLeft = Math.floor(pill.left - MARGIN_PX);
          const cTop = Math.floor(pill.top - MARGIN_PX);
          const cW = Math.ceil(pill.width + MARGIN_PX * 2);
          const cH = Math.ceil(pill.height + MARGIN_PX * 2);

          const cSig = `${cLeft},${cTop},${cW},${cH},${Math.round(pill.left * 2)},${Math.round(pill.top * 2)},${Math.round(pill.width * 2)},${Math.round(pill.height * 2)},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${dpr}`;
          const cGeomChanged = cSig !== this.lastContextGeometrySig;
          if (cGeomChanged) changed = true;

          if (isPlaying || videoChanged || cGeomChanged || this.dirtyFrames > 0) {
            if (cGeomChanged) {
              this.contextCanvas.style.left = `${cLeft}px`;
              this.contextCanvas.style.top = `${cTop}px`;
              this.contextCanvas.style.width = `${cW}px`;
              this.contextCanvas.style.height = `${cH}px`;
              this.lastContextGeometrySig = cSig;
            }
            if (this.contextRenderer.updateSource(video)) {
              this.contextRenderer.resize(cW, cH, dpr, currentSettings.blurDownscale);
              this.contextRenderer.render({
                dpr,
                canvasRect: { left: cLeft, top: cTop, width: cW, height: cH },
                videoRect,
                pills: [
                  {
                    x: pill.left - cLeft,
                    y: pill.top - cTop,
                    width: pill.width,
                    height: pill.height,
                    borderRadius: pill.borderRadius,
                    clickPulse: pill.clickPulse || 0
                  }
                ],
                pointer: this.pointer,
                settings: currentSettings
              });
            }
          }
          this.contextCanvas.classList.add('yt-lg-visible');
        }
      }

      return changed;
    }

    ensureCenterOverlay() {
      if (this.centerContainer && this.centerCanvas) return;

      const hostParent = this.chromeBottom.parentNode || this.playerEl;

      this.centerCanvas = document.createElement('canvas');
      this.centerCanvas.className = 'yt-lg-center-canvas';
      this.centerCanvas.setAttribute('aria-hidden', 'true');
      hostParent.insertBefore(this.centerCanvas, this.chromeBottom);

      try {
        this.centerRenderer = createLiquidGlassRenderer(this.centerCanvas);
      } catch (err) {
        console.warn('[YouTube Liquid Glass] Center WebGL init failed:', err);
        this.centerCanvas.remove();
        this.centerCanvas = null;
        this.centerRenderer = null;
        return;
      }

      this.onCenterContextLost = (e) => {
        e.preventDefault();
      };
      this.onCenterContextRestored = () => {
        try {
          this.centerRenderer = createLiquidGlassRenderer(this.centerCanvas);
          this.markDirty(6);
        } catch (_err) {
          // Ignore
        }
      };
      this.centerCanvas.addEventListener('webglcontextlost', this.onCenterContextLost, false);
      this.centerCanvas.addEventListener('webglcontextrestored', this.onCenterContextRestored, false);

      const container = document.createElement('div');
      container.className = 'yt-lg-center-controls';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'yt-lg-center-btn yt-lg-seek-btn yt-lg-seek-back';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'yt-lg-center-btn yt-lg-center-play';
      playBtn.setAttribute('aria-label', 'Phát / Tạm dừng');

      const fwdBtn = document.createElement('button');
      fwdBtn.type = 'button';
      fwdBtn.className = 'yt-lg-center-btn yt-lg-seek-btn yt-lg-seek-fwd';

      const blockPlayerBubble = (e) => {
        e.stopPropagation();
      };
      const wakeForHover = () => {
        this.markDirty(16);
        this.ensureLoop();
      };

      const bindBtnEvents = (btn, onAction) => {
        btn.addEventListener('mousedown', blockPlayerBubble);
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          wakeForHover();
        });
        btn.addEventListener('pointerup', wakeForHover, { passive: true });
        btn.addEventListener('pointerenter', wakeForHover, { passive: true });
        btn.addEventListener('pointerleave', wakeForHover, { passive: true });
        btn.addEventListener('dblclick', (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          onAction();
          wakeForHover();
        });
      };

      bindBtnEvents(backBtn, () => this.seekBy(-currentSettings.centerSeekSeconds, backBtn, 'yt-lg-pulse-back'));
      bindBtnEvents(playBtn, () => this.togglePlayPause());
      bindBtnEvents(fwdBtn, () => this.seekBy(currentSettings.centerSeekSeconds, fwdBtn, 'yt-lg-pulse-fwd'));

      container.appendChild(backBtn);
      container.appendChild(playBtn);
      container.appendChild(fwdBtn);

      hostParent.insertBefore(container, this.chromeBottom);

      this.centerContainer = container;
      this.centerBackBtn = backBtn;
      this.centerPlayBtn = playBtn;
      this.centerFwdBtn = fwdBtn;
      this.lastCenterGeometrySig = '';
      this.lastPlayState = '';
      this.lastSeekStepRendered = -1;
    }

    destroyCenterOverlay() {
      if (this.centerContainer) {
        this.centerContainer.remove();
        this.centerContainer = null;
        this.centerBackBtn = null;
        this.centerPlayBtn = null;
        this.centerFwdBtn = null;
      }
      if (this.centerCanvas) {
        this.centerCanvas.removeEventListener('webglcontextlost', this.onCenterContextLost);
        this.centerCanvas.removeEventListener('webglcontextrestored', this.onCenterContextRestored);
        this.centerCanvas.remove();
        this.centerCanvas = null;
      }
      if (this.centerRenderer) {
        this.centerRenderer.dispose();
        this.centerRenderer = null;
      }
      this.lastCenterGeometrySig = '';
      this.lastPlayState = '';
      this.lastSeekStepRendered = -1;
    }

    updateCenterSeekLabels() {
      if (!this.centerBackBtn || !this.centerFwdBtn) return;
      const step = currentSettings.centerSeekSeconds;
      const key = `${step}_${currentSettings.language}`;
      if (key === this.lastSeekStepRendered) return;
      this.lastSeekStepRendered = key;

      const backText = i18nT('playerSeekBack', { sec: step });
      this.centerBackBtn.innerHTML = makeSeekSvg('back', step);
      this.centerBackBtn.title = backText;
      this.centerBackBtn.setAttribute('aria-label', backText);

      const fwdText = i18nT('playerSeekFwd', { sec: step });
      this.centerFwdBtn.innerHTML = makeSeekSvg('fwd', step);
      this.centerFwdBtn.title = fwdText;
      this.centerFwdBtn.setAttribute('aria-label', fwdText);
    }

    updateCenterPlayIcon(video) {
      if (!this.centerPlayBtn) return;
      let state = 'play';
      if (video) {
        if (video.ended) state = 'replay';
        else if (!video.paused) state = 'pause';
      }
      const key = `${state}_${currentSettings.language}`;
      if (key === this.lastPlayState) return;
      this.lastPlayState = key;

      this.centerPlayBtn.setAttribute('aria-label', i18nT('playerPlayPause'));
      if (state === 'pause') {
        this.centerPlayBtn.innerHTML = SVG_PAUSE;
        this.centerPlayBtn.title = i18nT('playerPause');
      } else if (state === 'replay') {
        this.centerPlayBtn.innerHTML = SVG_REPLAY;
        this.centerPlayBtn.title = i18nT('playerReplay');
      } else {
        this.centerPlayBtn.innerHTML = SVG_PLAY;
        this.centerPlayBtn.title = i18nT('playerPlay');
      }
    }

    togglePlayPause() {
      if (this.isMiniplayerActive()) {
        const miniPlay = this.playerEl.querySelector('.ytp-miniplayer-ui .ytp-play-button, .ytp-miniplayer-controls .ytp-play-button');
        if (miniPlay) {
          miniPlay.click();
          return;
        }
      }
      const nativeBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-play-button');
      if (nativeBtn) {
        nativeBtn.click();
        return;
      }
      const video = this.boundVideo || this.playerEl.querySelector('video');
      if (!video) return;
      if (video.paused || video.ended) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    seekBy(deltaSeconds, btnEl, animClass) {
      const video = this.boundVideo || this.playerEl.querySelector('video');
      if (!video) return;
      const dur = Number.isFinite(video.duration) ? video.duration : Infinity;
      const target = Math.max(0, Math.min(dur, (video.currentTime || 0) + deltaSeconds));
      video.currentTime = target;

      if (btnEl && animClass) {
        btnEl.classList.remove(animClass);
        void btnEl.offsetWidth;
        btnEl.classList.add(animClass);
      }
    }

    markDirty(frames = 4) {
      this.dirtyFrames = Math.max(this.dirtyFrames, frames);
    }

    clearTags() {
      for (const el of this.taggedElements) {
        if (el && el.isConnected) el.removeAttribute('data-yt-lg-pill');
      }
      this.taggedElements.clear();

      for (const el of this.taggedChildren) {
        if (el && el.isConnected) el.removeAttribute('data-yt-lg-pill-child');
      }
      this.taggedChildren.clear();
    }

    updateTags(newPills, newChildren) {
      for (const el of this.taggedElements) {
        if (!newPills.has(el) && el.isConnected) {
          el.removeAttribute('data-yt-lg-pill');
        }
      }
      for (const el of newPills) {
        if (!this.taggedElements.has(el)) {
          el.setAttribute('data-yt-lg-pill', '1');
        }
      }
      this.taggedElements = newPills;

      for (const el of this.taggedChildren) {
        if (!newChildren.has(el) && el.isConnected) {
          el.removeAttribute('data-yt-lg-pill-child');
        }
      }
      for (const el of newChildren) {
        if (!this.taggedChildren.has(el)) {
          el.setAttribute('data-yt-lg-pill-child', '1');
        }
      }
      this.taggedChildren = newChildren;
    }

    collectPills() {
      const s = currentSettings;
      const t = s.targets;
      const isDelhiModern = this.playerEl.classList.contains('ytp-delhi-modern');
      const pills = [];
      const tagged = new Set();
      const taggedKids = new Set();

      // Compute ONE uniform pill height & vertical centerline across the entire control bar
      // so every button (Prev, Next, Play, Volume, Time, Chapter, Right Controls) aligns identically!
      const controlsRect = this.chromeControls.getBoundingClientRect();
      const isBigMode = this.playerEl.classList.contains('ytp-big-mode') || controlsRect.height >= 56;
      const uniformH = isBigMode
        ? Math.round(Math.max(44, Math.min(50, controlsRect.height * 0.78)))
        : Math.round(Math.max(36, Math.min(40, controlsRect.height - 8)));

      // Measure shared vertical centerline from visible control anchors
      const cySamples = [];
      const sampleSelectors = [
        '.ytp-left-controls .ytp-mute-button',
        '.ytp-left-controls .ytp-time-wrapper',
        '.ytp-right-controls .ytp-settings-button',
        '.ytp-right-controls .ytp-fullscreen-button'
      ];
      for (const sel of sampleSelectors) {
        const el = this.chromeControls.querySelector(sel);
        if (el && isElementVisible(el)) {
          const r = el.getBoundingClientRect();
          cySamples.push(r.top + r.height * 0.5);
        }
      }
      let uniformCy = controlsRect.top + controlsRect.height * 0.5;
      if (cySamples.length > 0) {
        cySamples.sort((a, b) => a - b);
        uniformCy = cySamples[Math.floor(cySamples.length * 0.5)];
      }

      const addControlPill = (el, kind, customRect = null) => {
        if (!el || !isElementVisible(el)) return;
        const isPopup = kind === 'popup';
        const rect = customRect || measurePillRect(el, isDelhiModern, isPopup);
        if (!rect) return;

        let left = rect.left;
        let top = rect.top;
        let width = rect.width;
        let height = rect.height;
        let borderRadius = rect.borderRadius;

        if (!isPopup) {
          height = uniformH;
          top = uniformCy - uniformH * 0.5;

          if (kind === 'circle') {
            const cx = rect.left + rect.width * 0.5;
            width = uniformH;
            left = cx - uniformH * 0.5;
          } else {
            width = Math.max(uniformH, rect.width);
          }

          // Full capsule / true circle roundness so every control shape matches seamlessly
          borderRadius = Math.min(width, height) * 0.5;
        }

        const pad = isPopup ? 0 : s.shapePaddingPx;
        const finalW = Math.max(12, width + pad * 2);
        const finalH = Math.max(12, height + pad * 2);
        const finalR = isPopup
          ? Math.min(Math.min(finalW, finalH) * 0.5, uniformH * 0.5)
          : Math.min(finalW, finalH) * 0.5;

        pills.push({
          el,
          left: left - pad,
          top: top - pad,
          width: finalW,
          height: finalH,
          borderRadius: finalR,
          isPopup
        });
        tagged.add(el);
      };

      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      if (leftControls) {
        // 1. Play / Prev / Next buttons — crisp uniform circles
        if (t.playControls) {
          const hideBottomPlay = this.playerEl.classList.contains('yt-lg-center-mode');
          const selector = hideBottomPlay
            ? ':scope > .ytp-prev-button, :scope > .ytp-next-button'
            : ':scope > .ytp-play-button, :scope > .ytp-prev-button, :scope > .ytp-next-button';
          const playBtns = leftControls.querySelectorAll(selector);
          for (const btn of playBtns) {
            addControlPill(btn, 'circle');
          }
        }

        // 2. Volume pill — perfect circle when collapsed, smooth uniform capsule when expanded
        if (t.volume) {
          const volArea = leftControls.querySelector('.ytp-volume-area');
          if (volArea && isElementVisible(volArea)) {
            const muteBtn = volArea.querySelector('.ytp-mute-button');
            const volPanel = volArea.querySelector('.ytp-volume-panel');
            if (muteBtn) taggedKids.add(muteBtn);

            const volRect = volArea.getBoundingClientRect();
            const muteRect = muteBtn && isElementVisible(muteBtn) ? muteBtn.getBoundingClientRect() : volRect;
            const panelRect = volPanel ? volPanel.getBoundingClientRect() : null;
            const isExpanded = panelRect && panelRect.width >= 4;

            const muteCx = muteRect.left + muteRect.width * 0.5;
            const pillLeft = muteCx - uniformH * 0.5;
            const pillRight = isExpanded
              ? Math.max(pillLeft + uniformH, volRect.right, panelRect.right + 10)
              : pillLeft + uniformH;

            addControlPill(volArea, 'capsule', {
              left: pillLeft,
              top: uniformCy - uniformH * 0.5,
              width: pillRight - pillLeft,
              height: uniformH,
              borderRadius: uniformH * 0.5
            });
          }
        }

        // 3. Time display pill — uniform height full capsule
        if (t.time) {
          const timeWrapper = leftControls.querySelector('.ytp-time-wrapper');
          const timeDisplay = leftControls.querySelector('.ytp-time-display');
          if (timeWrapper && isElementVisible(timeWrapper)) {
            const tr = timeWrapper.getBoundingClientRect();
            addControlPill(timeWrapper, 'capsule', {
              left: tr.left,
              top: uniformCy - uniformH * 0.5,
              width: tr.width,
              height: uniformH,
              borderRadius: uniformH * 0.5
            });
            if (timeDisplay && timeDisplay !== timeWrapper) {
              if (!timeDisplay.querySelector('.ytp-chapter-container')) {
                taggedKids.add(timeDisplay);
              }
            }
          } else if (timeDisplay && isElementVisible(timeDisplay)) {
            const tr = timeDisplay.getBoundingClientRect();
            addControlPill(timeDisplay, 'capsule', {
              left: tr.left,
              top: uniformCy - uniformH * 0.5,
              width: tr.width,
              height: uniformH,
              borderRadius: uniformH * 0.5
            });
          }
        }

        // 4. Chapter pill — uniform height full capsule
        if (t.chapter) {
          const chapter = leftControls.querySelector('.ytp-chapter-container');
          if (chapter && isElementVisible(chapter)) {
            const titleEl = chapter.querySelector('.ytp-chapter-title-content');
            const hasText = titleEl && titleEl.textContent && titleEl.textContent.trim().length > 0;
            if (hasText) {
              const btn = chapter.querySelector('.ytp-chapter-title') || chapter;
              const cr = btn.getBoundingClientRect();
              addControlPill(btn, 'capsule', {
                left: cr.left,
                top: uniformCy - uniformH * 0.5,
                width: cr.width,
                height: uniformH,
                borderRadius: uniformH * 0.5
              });
              if (btn !== chapter) taggedKids.add(chapter);
            }
          }
        }
      }

      // 5. Right controls bar — exact same uniformH and capsule roundness
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (t.rightControls && rightControls && isElementVisible(rightControls)) {
        const mode = s.rightControlsMode || 'grouped';

        if (mode === 'individual') {
          const buttons = rightControls.querySelectorAll('.ytp-button, button');
          taggedKids.add(rightControls);
          const rcLeft = rightControls.querySelector('.ytp-right-controls-left');
          const rcRight = rightControls.querySelector('.ytp-right-controls-right');
          if (rcLeft) taggedKids.add(rcLeft);
          if (rcRight) taggedKids.add(rcRight);

          for (const btn of buttons) {
            if (isElementVisible(btn)) {
              addControlPill(btn, 'circle');
            }
          }
        } else if (mode === 'split') {
          const rcLeft = rightControls.querySelector(':scope > .ytp-right-controls-left');
          const rcRight = rightControls.querySelector(':scope > .ytp-right-controls-right');

          if (rcLeft && rcRight && (isElementVisible(rcLeft) || isElementVisible(rcRight))) {
            taggedKids.add(rightControls);
            for (const child of rightControls.children) {
              if (child === rcLeft || child === rcRight) continue;
              if (isElementVisible(child)) addControlPill(child, 'circle');
            }
            if (isElementVisible(rcLeft)) {
              this.addRightGroupPill(rcLeft, uniformH, uniformCy, addControlPill, taggedKids);
            }
            if (isElementVisible(rcRight)) {
              this.addRightGroupPill(rcRight, uniformH, uniformCy, addControlPill, taggedKids);
            }
          } else {
            this.addGroupedRightControls(rightControls, uniformH, uniformCy, addControlPill, taggedKids);
          }
        } else {
          this.addGroupedRightControls(rightControls, uniformH, uniformCy, addControlPill, taggedKids);
        }
      }

      // Note: Settings & Right-click context popups are rendered on their own dedicated
      // .yt-lg-popup-canvas (z-index: 61) so they sit cleanly above bottom/center controls!

      // Prevent adjacent control-bar pills (e.g. Prev & Next) from touching/overlapping
      const barPills = pills.filter((p) => !p.isPopup).sort((a, b) => a.left - b.left);
      const minGap = s.shapePaddingPx <= 0 ? 3 : 1;
      for (let i = 0; i < barPills.length - 1; i++) {
        const cur = barPills[i];
        const next = barPills[i + 1];
        const overlap = cur.left + cur.width + minGap - next.left;
        if (overlap > 0 && overlap < uniformH * 0.45) {
          const trim = overlap * 0.5;
          cur.width = Math.max(16, cur.width - trim);
          next.left += trim;
          next.width = Math.max(16, next.width - trim);
          cur.borderRadius = Math.min(cur.width, cur.height) * 0.5;
          next.borderRadius = Math.min(next.width, next.height) * 0.5;
        }
      }

      this.updateTags(tagged, taggedKids);
      return pills;
    }

    addRightGroupPill(groupEl, uniformH, uniformCy, addControlPill, taggedKids) {
      const visibleBtns = [];
      for (const btn of groupEl.querySelectorAll('.ytp-button, button, a.ytp-button')) {
        if (isElementVisible(btn)) {
          visibleBtns.push(btn);
          taggedKids.add(btn);
        }
      }
      const gr = groupEl.getBoundingClientRect();
      let left = gr.left;
      let right = gr.right;
      if (visibleBtns.length > 0) {
        const btnRects = visibleBtns.map((b) => b.getBoundingClientRect());
        const u = unionRects(btnRects);
        if (u) {
          left = Math.max(gr.left, u.left - 4);
          right = Math.min(gr.right, u.left + u.width + 4);
        }
      }
      addControlPill(groupEl, 'capsule', {
        left,
        top: uniformCy - uniformH * 0.5,
        width: Math.max(uniformH, right - left),
        height: uniformH,
        borderRadius: uniformH * 0.5
      });
    }

    addGroupedRightControls(rightControls, uniformH, uniformCy, addControlPill, taggedKids) {
      const visibleBtns = [];
      for (const btn of rightControls.querySelectorAll('.ytp-button, button, a.ytp-button')) {
        if (isElementVisible(btn)) {
          visibleBtns.push(btn);
          taggedKids.add(btn);
        }
      }
      const rcLeft = rightControls.querySelector('.ytp-right-controls-left');
      const rcRight = rightControls.querySelector('.ytp-right-controls-right');
      if (rcLeft) taggedKids.add(rcLeft);
      if (rcRight) taggedKids.add(rcRight);

      const directRect = rightControls.getBoundingClientRect();
      let left = directRect.left;
      let right = directRect.right;

      if (visibleBtns.length > 0) {
        const btnRects = visibleBtns.map((b) => b.getBoundingClientRect());
        const united = unionRects(btnRects);
        if (united) {
          left = Math.max(directRect.left, united.left - 4);
          right = Math.min(directRect.right, united.left + united.width + 4);
        }
      }

      addControlPill(rightControls, 'capsule', {
        left,
        top: uniformCy - uniformH * 0.5,
        width: Math.max(uniformH, right - left),
        height: uniformH,
        borderRadius: uniformH * 0.5
      });
    }

    isControlsHidden(isMiniplayer) {
      if (document.hidden) return true;
      if (isMiniplayer) {
        const pr = this.playerEl.getBoundingClientRect();
        if (pr.width < 160 || pr.height < 90) return true;
        const miniUi = this.playerEl.querySelector('.ytp-miniplayer-ui');
        const miniHover =
          this.playerEl.matches(':hover') ||
          (miniUi && Number.parseFloat(window.getComputedStyle(miniUi).opacity) > 0.05) ||
          (!this.playerEl.classList.contains('ytp-autohide') && !this.playerEl.classList.contains('ytp-autohide-active'));
        return !miniHover;
      }
      if (this.playerEl.classList.contains('ytp-autohide')) {
        const op = Number.parseFloat(window.getComputedStyle(this.chromeBottom).opacity);
        if (op <= 0.01) return true;
      }
      const bottomRect = this.chromeBottom.getBoundingClientRect();
      return bottomRect.width < 120 || bottomRect.height < 16;
    }

    ensureVideoBinding(video) {
      if (this.boundVideo === video) return;
      const evts = ['play', 'pause', 'playing', 'ended', 'seeked', 'loadeddata', 'timeupdate'];
      if (this.boundVideo && this.onVideoEvent) {
        for (const ev of evts) {
          this.boundVideo.removeEventListener(ev, this.onVideoEvent);
        }
      }
      this.boundVideo = video;
      if (!video) return;

      this.onVideoEvent = () => {
        this.updateCenterPlayIcon(video);
        this.markDirty(4);
        this.ensureLoop();
      };
      for (const ev of evts) {
        video.addEventListener(ev, this.onVideoEvent, { passive: true });
      }
      this.updateCenterPlayIcon(video);
    }

    ensureLoop() {
      if (this.disposed || !currentSettings.enabled || this.rafId !== null) return;
      this.rafId = window.requestAnimationFrame(this.tick);
    }

    stopLoop() {
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    tick = () => {
      this.rafId = null;
      this.renderFrame(false);
    };

    findPillElementForTarget(target) {
      if (!target || typeof target.closest !== 'function') return null;
      // Do not bounce the whole bar when typing inside a text input (e.g. Danmaku comment input)
      if (target.closest('input, textarea')) return null;
      const centerBtn = target.closest('.yt-lg-center-btn');
      if (centerBtn) return centerBtn;
      if (currentSettings.targets.settingsPopup) {
        const settingsPopup = target.closest('.ytp-popup.ytp-settings-menu');
        if (settingsPopup && this.playerEl.contains(settingsPopup)) return settingsPopup;
        const ctxPopup = target.closest('.ytp-popup.ytp-contextmenu, .ytp-contextmenu');
        if (ctxPopup && (ctxPopup === this.activeContextEl || this.playerEl.contains(ctxPopup))) {
          return ctxPopup;
        }
      }
      const pill = target.closest('[data-yt-lg-pill="1"]');
      if (pill && !pill.classList.contains('ytp-popup') && !pill.classList.contains('ytp-contextmenu')) {
        return pill;
      }
      return null;
    }

    getOrCreateSpring(el) {
      let sp = this.pillSprings.get(el);
      if (!sp) {
        sp = {
          scale: 1, vel: 0, target: 1,
          tx: 0, vtx: 0, targetTx: 0,
          ty: 0, vty: 0, targetTy: 0,
          sx: 0, vsx: 0, targetSx: 0,
          sy: 0, vsy: 0, targetSy: 0,
          startX: 0, startY: 0, dragDist: 0, canDrag: true,
          pressed: false, pulse: 0
        };
        this.pillSprings.set(el, sp);
      }
      return sp;
    }

    clearSpringTransforms() {
      for (const el of this.pillSprings.keys()) {
        if (el && el.isConnected) {
          el.style.transform = '';
          el.style.transformOrigin = '';
        }
      }
    }

    stepPhysics(nowMs) {
      const dt = this.lastStepMs > 0
        ? Math.min(0.033, Math.max(0.001, (nowMs - this.lastStepMs) / 1000))
        : 0.016;
      this.lastStepMs = nowMs;

      let activeAnim = false;

      // 1. Smooth cursor tracking for Fresnel specular highlight
      const ptr = this.pointer;
      if (ptr.initialized) {
        const prevX = ptr.x;
        const prevY = ptr.y;
        const prevA = ptr.active;
        const kPos = 1 - Math.exp(-24 * dt);
        const kVis = 1 - Math.exp(-10 * dt);
        ptr.x += (ptr.targetX - ptr.x) * kPos;
        ptr.y += (ptr.targetY - ptr.y) * kPos;
        ptr.active += (ptr.targetActive - ptr.active) * kVis;
        if (ptr.active < 0.002 && ptr.targetActive === 0) ptr.active = 0;
        if (
          Math.abs(ptr.x - prevX) > 0.15 ||
          Math.abs(ptr.y - prevY) > 0.15 ||
          Math.abs(ptr.active - prevA) > 0.002
        ) {
          activeAnim = true;
        }
      }

      // 2. Damped harmonic spring physics per interacted pill (iOS 27 rubber-band drag + elastic snap-back)
      for (const [el, sp] of this.pillSprings.entries()) {
        if (!el || !el.isConnected) {
          this.pillSprings.delete(el);
          continue;
        }
        // Tight tracking spring while held & dragging; lively underdamped elastic spring on release
        const k = sp.pressed ? 520 : 350;
        const d = sp.pressed ? 38.0 : 15.5;

        sp.vel += (-k * (sp.scale - sp.target) - d * sp.vel) * dt;
        sp.scale = Math.max(0.84, Math.min(1.22, sp.scale + sp.vel * dt));

        sp.vtx += (-k * (sp.tx - sp.targetTx) - d * sp.vtx) * dt;
        sp.tx = Math.max(-28, Math.min(28, sp.tx + sp.vtx * dt));

        sp.vty += (-k * (sp.ty - sp.targetTy) - d * sp.vty) * dt;
        sp.ty = Math.max(-24, Math.min(24, sp.ty + sp.vty * dt));

        sp.vsx += (-k * (sp.sx - sp.targetSx) - d * sp.vsx) * dt;
        sp.sx = Math.max(-0.22, Math.min(0.26, sp.sx + sp.vsx * dt));

        sp.vsy += (-k * (sp.sy - sp.targetSy) - d * sp.vsy) * dt;
        sp.sy = Math.max(-0.22, Math.min(0.26, sp.sy + sp.vsy * dt));

        if (!sp.pressed) {
          sp.pulse *= Math.exp(-7.2 * dt);
          if (sp.pulse < 0.004) sp.pulse = 0;
        }

        const settled =
          !sp.pressed &&
          Math.abs(sp.scale - 1.0) < 0.0007 &&
          Math.abs(sp.vel) < 0.003 &&
          Math.abs(sp.tx) < 0.06 &&
          Math.abs(sp.vtx) < 0.25 &&
          Math.abs(sp.ty) < 0.06 &&
          Math.abs(sp.vty) < 0.25 &&
          Math.abs(sp.sx) < 0.0007 &&
          Math.abs(sp.vsx) < 0.003 &&
          Math.abs(sp.sy) < 0.0007 &&
          Math.abs(sp.vsy) < 0.003 &&
          sp.pulse < 0.004;
        if (settled) {
          el.style.transform = '';
          el.style.transformOrigin = '';
          this.pillSprings.delete(el);
        } else {
          activeAnim = true;
        }
      }

      return activeAnim;
    }

    applySpringToPill(pill) {
      const el = pill && pill.el;
      if (!el) return;
      const sp = this.pillSprings.get(el);
      if (!sp) return;

      const delta = sp.scale - 1.0;
      const aspect = pill.width / Math.max(1, pill.height);
      let sX;
      let sY;
      if (pill.isPopup) {
        // Large glass menus (Settings / Right-click) get weighted iOS 27 popover stretch
        const gain = 0.42;
        sX = Math.max(0.9, Math.min(1.12, 1.0 + delta * gain + sp.sx * gain));
        sY = Math.max(0.9, Math.min(1.12, 1.0 + delta * gain + sp.sy * gain));
      } else {
        // Wide grouped capsules swell/stretch proportionally softer in width; circles stretch isotropically
        const xGain = aspect > 1.6 ? Math.max(0.35, 1.45 / aspect) : 1.0;
        sX = Math.max(0.82, Math.min(1.26, 1.0 + delta * xGain + sp.sx * xGain));
        sY = Math.max(0.82, Math.min(1.26, 1.0 + delta + sp.sy));
      }

      const cx = pill.left + pill.width * 0.5;
      const cy = pill.top + pill.height * 0.5;
      const elRect = el.getBoundingClientRect();
      const origX = cx - elRect.left;
      const origY = cy - elRect.top;
      const newCx = cx + sp.tx;
      const newCy = cy + sp.ty;
      const newW = pill.width * sX;
      const newH = pill.height * sY;
      pill.left = newCx - newW * 0.5;
      pill.top = newCy - newH * 0.5;
      pill.width = newW;
      pill.height = newH;
      pill.borderRadius = pill.isPopup
        ? Math.min(Math.min(newW, newH) * 0.5, pill.borderRadius * Math.min(sX, sY))
        : Math.min(newW, newH) * 0.5;
      const stretchEnergy = (Math.abs(sp.sx) + Math.abs(sp.sy)) * (pill.isPopup ? 1.5 : 2.2);
      pill.clickPulse = Math.min(1.0, sp.pulse + Math.max(0, delta) * 3.5 + stretchEnergy);

      el.style.transformOrigin = `${origX.toFixed(1)}px ${origY.toFixed(1)}px`;
      el.style.transform = `translate3d(${sp.tx.toFixed(2)}px, ${sp.ty.toFixed(2)}px, 0) scale(${sX.toFixed(4)}, ${sY.toFixed(4)})`;
    }

    renderFrame(isSyncPrePaint = false) {
      if (this.disposed || !currentSettings.enabled || !this.renderer) return;

      if (!this.playerEl.isConnected || !this.chromeBottom.isConnected) {
        this.dispose();
        return;
      }

      if (this.renderer.isContextLost()) return;

      const physicsActive = this.stepPhysics(performance.now());

      const isMiniplayer = this.isMiniplayerActive();
      this.playerEl.classList.toggle('yt-lg-miniplayer', isMiniplayer);
      if (isMiniplayer) {
        this.renderer.clear();
        this.clearTags();
      }

      const openPopups = this.getOpenPopups();
      const hasOpenPopup = Boolean(openPopups.settingsEl || openPopups.contextEl);
      const controlsHidden = this.isControlsHidden(isMiniplayer);

      if (controlsHidden && !hasOpenPopup) {
        // Controls and all popups are invisible — idle with 0 GPU usage
        this.clearSpringTransforms();
        this.pillSprings.clear();
        if (isMiniplayer) {
          this.playerEl.classList.add('yt-lg-center-hidden');
        }
        if (this.popupCanvas) this.popupCanvas.classList.remove('yt-lg-visible');
        if (this.contextCanvas) this.contextCanvas.classList.remove('yt-lg-visible');
        return;
      }

      const video = this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
      if (!video) return;
      this.ensureVideoBinding(video);

      const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
      const videoTime = video.currentTime;
      const videoChanged = Math.abs(videoTime - this.lastVideoTime) > 1e-4;
      const videoRect = getPaintedVideoRect(video);
      const dpr = Math.min(currentSettings.maxDpr, window.devicePixelRatio || 1);
      const MARGIN_PX = 28;

      let anyGeomChanged = physicsActive;

      // Temporarily clear DOM spring transforms BEFORE measuring popups & pills so there is zero double-scaling
      this.clearSpringTransforms();

      // Render Settings & Right-Click Context Menu Liquid Glass popups (even if bottom controls autohid!)
      const popupActive = this.renderPopups(openPopups, video, videoRect, dpr, isPlaying, videoChanged || physicsActive);
      if (popupActive) anyGeomChanged = true;

      if (controlsHidden) {
        if (isMiniplayer) this.playerEl.classList.add('yt-lg-center-hidden');
        if (videoChanged) this.lastVideoTime = videoTime;
        if (this.dirtyFrames > 0) this.dirtyFrames -= 1;
        if (isPlaying || anyGeomChanged || this.dirtyFrames > 0) this.ensureLoop();
        return;
      }

      // Sync center mode eligibility (works in normal player, fullscreen, AND Miniplayer!)
      const playerBox = this.playerEl.getBoundingClientRect();
      const wantsCenter =
        (currentSettings.playButtonPosition === 'center' || isMiniplayer) &&
        playerBox.width >= 200 &&
        playerBox.height >= 110;

      if (wantsCenter) {
        this.playerEl.classList.add('yt-lg-center-mode');
        this.ensureCenterOverlay();
        this.updateCenterSeekLabels();
        this.updateCenterPlayIcon(video);

        const hideCenterNow =
          this.playerEl.classList.contains('unstarted-mode') ||
          this.playerEl.classList.contains('ad-showing');
        this.playerEl.classList.toggle('yt-lg-center-hidden', hideCenterNow);
      } else {
        this.playerEl.classList.remove('yt-lg-center-mode');
        this.playerEl.classList.add('yt-lg-center-hidden');
        if (this.centerRenderer) this.centerRenderer.clear();
      }

      const pillsViewport = isMiniplayer ? [] : this.collectPills();
      for (let i = 0; i < pillsViewport.length; i++) {
        this.applySpringToPill(pillsViewport[i]);
      }

      // 1. Render bottom control bar Liquid Glass pills
      if (pillsViewport.length === 0) {
        this.renderer.clear();
      } else {
        const union = unionRects(pillsViewport);
        if (union) {
          const offsetRefEl = this.canvas.offsetParent || this.playerEl;
          const offsetRefRect = offsetRefEl.getBoundingClientRect();
          const canvasViewportLeft = Math.floor(union.left - MARGIN_PX);
          const canvasViewportTop = Math.floor(union.top - MARGIN_PX);
          const canvasWidthCss = Math.ceil(union.width + MARGIN_PX * 2);
          const canvasHeightCss = Math.ceil(union.height + MARGIN_PX * 2);

          const relLeft = canvasViewportLeft - offsetRefRect.left;
          const relTop = canvasViewportTop - offsetRefRect.top;

          let geomSig = `${canvasViewportLeft},${canvasViewportTop},${canvasWidthCss},${canvasHeightCss},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${Math.round(videoRect.width)},${Math.round(videoRect.height)},${dpr}`;
          for (let i = 0; i < pillsViewport.length; i++) {
            const p = pillsViewport[i];
            geomSig += `|${Math.round(p.left * 2)},${Math.round(p.top * 2)},${Math.round(p.width * 2)},${Math.round(p.height * 2)},${Math.round(p.borderRadius * 2)}`;
          }

          const geomChanged = geomSig !== this.lastGeometrySig;
          if (geomChanged) anyGeomChanged = true;
          const shouldRender = isPlaying || videoChanged || geomChanged || physicsActive || this.dirtyFrames > 0;

          if (shouldRender) {
            if (geomChanged) {
              this.canvas.style.left = `${relLeft}px`;
              this.canvas.style.top = `${relTop}px`;
              this.canvas.style.width = `${canvasWidthCss}px`;
              this.canvas.style.height = `${canvasHeightCss}px`;
              this.lastGeometrySig = geomSig;
            }

            const uploaded = this.renderer.updateSource(video);
            if (!uploaded && !this.lastVideoUploadFailed && video.readyState >= 2) {
              this.lastVideoUploadFailed = true;
              this.playerEl.classList.remove('yt-lg-active', 'yt-lg-center-mode');
              this.clearTags();
              this.renderer.clear();
              if (this.centerRenderer) this.centerRenderer.clear();
              return;
            }
            if (uploaded) {
              if (this.lastVideoUploadFailed) {
                this.lastVideoUploadFailed = false;
                this.playerEl.classList.add('yt-lg-active');
              }

              const pillsLocal = pillsViewport.map((p) => ({
                x: p.left - canvasViewportLeft,
                y: p.top - canvasViewportTop,
                width: p.width,
                height: p.height,
                borderRadius: p.borderRadius,
                clickPulse: p.clickPulse || 0
              }));

              this.renderer.resize(canvasWidthCss, canvasHeightCss, dpr, currentSettings.blurDownscale);
              this.renderer.render({
                dpr,
                canvasRect: {
                  left: canvasViewportLeft,
                  top: canvasViewportTop,
                  width: canvasWidthCss,
                  height: canvasHeightCss
                },
                videoRect,
                pills: pillsLocal,
                pointer: this.pointer,
                settings: currentSettings
              });
            }
          }
        }
      }

      // 2. Render center overlay Liquid Glass circles (Rewind · Play/Pause · Forward)
      if (
        wantsCenter &&
        this.centerContainer &&
        this.centerCanvas &&
        this.centerRenderer &&
        !this.centerRenderer.isContextLost() &&
        !this.playerEl.classList.contains('yt-lg-center-hidden')
      ) {
        const centerBtns = [this.centerBackBtn, this.centerPlayBtn, this.centerFwdBtn];
        const centerPills = [];
        const pad = currentSettings.shapePaddingPx;
        for (const btn of centerBtns) {
          if (!btn || !btn.isConnected) continue;
          const r = btn.getBoundingClientRect();
          if (r.width < 12 || r.height < 12) continue;
          const w = Math.max(12, r.width + pad * 2);
          const h = Math.max(12, r.height + pad * 2);
          const pill = {
            el: btn,
            left: r.left - pad,
            top: r.top - pad,
            width: w,
            height: h,
            borderRadius: Math.min(w, h) * 0.5
          };
          this.applySpringToPill(pill);
          centerPills.push(pill);
        }

        const cUnion = unionRects(centerPills);
        if (cUnion) {
          const offsetRefEl = this.centerCanvas.offsetParent || this.playerEl;
          const offsetRefRect = offsetRefEl.getBoundingClientRect();
          const cLeft = Math.floor(cUnion.left - MARGIN_PX);
          const cTop = Math.floor(cUnion.top - MARGIN_PX);
          const cW = Math.ceil(cUnion.width + MARGIN_PX * 2);
          const cH = Math.ceil(cUnion.height + MARGIN_PX * 2);

          let cSig = `${cLeft},${cTop},${cW},${cH},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${Math.round(videoRect.width)},${Math.round(videoRect.height)},${dpr}`;
          for (let i = 0; i < centerPills.length; i++) {
            const p = centerPills[i];
            cSig += `|${Math.round(p.left * 2)},${Math.round(p.top * 2)},${Math.round(p.width * 2)},${Math.round(p.height * 2)}`;
          }

          const cGeomChanged = cSig !== this.lastCenterGeometrySig;
          if (cGeomChanged) anyGeomChanged = true;
          const shouldRenderCenter = isPlaying || videoChanged || cGeomChanged || physicsActive || this.dirtyFrames > 0;

          if (shouldRenderCenter) {
            if (cGeomChanged) {
              this.centerCanvas.style.left = `${cLeft - offsetRefRect.left}px`;
              this.centerCanvas.style.top = `${cTop - offsetRefRect.top}px`;
              this.centerCanvas.style.width = `${cW}px`;
              this.centerCanvas.style.height = `${cH}px`;
              this.lastCenterGeometrySig = cSig;
            }

            if (this.centerRenderer.updateSource(video)) {
              const localCenterPills = centerPills.map((p) => ({
                x: p.left - cLeft,
                y: p.top - cTop,
                width: p.width,
                height: p.height,
                borderRadius: p.borderRadius,
                clickPulse: p.clickPulse || 0
              }));

              this.centerRenderer.resize(cW, cH, dpr, currentSettings.blurDownscale);
              this.centerRenderer.render({
                dpr,
                canvasRect: { left: cLeft, top: cTop, width: cW, height: cH },
                videoRect,
                pills: localCenterPills,
                pointer: this.pointer,
                settings: currentSettings
              });
            }
          }
        }
      }

      if (videoChanged) {
        this.lastVideoTime = videoTime;
      }

      if (!isSyncPrePaint && this.dirtyFrames > 0) this.dirtyFrames -= 1;

      if (!isSyncPrePaint && (isPlaying || this.isPointerOverControls || anyGeomChanged || this.dirtyFrames > 0)) {
        this.ensureLoop();
      }
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.stopLoop();
      this.clearTags();
      this.destroyCenterOverlay();
      this.destroyPopupOverlay();
      if (this.popupChildObserver) this.popupChildObserver.disconnect();
      if (this.onContextMenuOpen) {
        this.playerEl.removeEventListener('contextmenu', this.onContextMenuOpen);
      }
      this.playerEl.classList.remove('yt-lg-active', 'yt-lg-popup-glass', 'yt-lg-miniplayer', 'yt-lg-center-mode', 'yt-lg-center-hidden');
      this.playerEl.style.removeProperty('--yt-lg-ui-opacity');
      this.playerEl.style.removeProperty('--yt-lg-ui-blend');

      if (this.classObserver) this.classObserver.disconnect();
      if (this.controlsObserver) this.controlsObserver.disconnect();
      if (this.resizeObserver) this.resizeObserver.disconnect();

      if (this.chromeBottom) {
        this.chromeBottom.removeEventListener('pointerenter', this.onPointerEnter);
        this.chromeBottom.removeEventListener('pointermove', this.onPointerMove);
        this.chromeBottom.removeEventListener('pointerleave', this.onPointerLeave);
      }

      if (this.onPlayerInteract) {
        this.playerEl.removeEventListener('pointerdown', this.onPlayerInteract);
        this.playerEl.removeEventListener('click', this.onPlayerInteract);
      }
      if (this.onPlayerPointerMove) {
        this.playerEl.removeEventListener('pointerenter', this.onPlayerPointerMove);
        this.playerEl.removeEventListener('pointermove', this.onPlayerPointerMove);
      }
      if (this.onPlayerPointerLeave) {
        this.playerEl.removeEventListener('pointerleave', this.onPlayerPointerLeave);
      }
      if (this.onPillPointerDown) {
        document.removeEventListener('pointerdown', this.onPillPointerDown, true);
      }
      if (this.onPillClickSuppress) {
        document.removeEventListener('click', this.onPillClickSuppress, true);
      }
      if (this.onPillDragStart) {
        document.removeEventListener('dragstart', this.onPillDragStart, true);
      }
      if (this.onPillPointerMove) {
        window.removeEventListener('pointermove', this.onPillPointerMove);
      }
      if (this.onPillPointerUp) {
        window.removeEventListener('pointerup', this.onPillPointerUp);
        window.removeEventListener('pointercancel', this.onPillPointerUp);
      }
      this.clearSpringTransforms();
      this.pillSprings.clear();

      if (this.onVideoSurfaceBlock) {
        this.playerEl.removeEventListener('click', this.onVideoSurfaceBlock, true);
        this.playerEl.removeEventListener('dblclick', this.onVideoSurfaceBlock, true);
      }

      window.removeEventListener('resize', this.onWindowResize);
      document.removeEventListener('fullscreenchange', this.onWindowResize);
      document.removeEventListener('visibilitychange', this.onWindowResize);

      if (this.boundVideo && this.onVideoEvent) {
        for (const ev of ['play', 'pause', 'playing', 'ended', 'seeked', 'loadeddata', 'timeupdate']) {
          this.boundVideo.removeEventListener(ev, this.onVideoEvent);
        }
      }

      if (this.canvas) {
        this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
        this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
        this.canvas.remove();
      }

      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }

      controllers.delete(this.playerEl);
    }
  }

  // ---------------------------------------------------------------------------
  // Player Discovery & Lifecycle across YouTube SPA Navigations
  // ---------------------------------------------------------------------------

  function scanForPlayers() {
    // Cleanup detached players
    for (const [el, ctrl] of controllers.entries()) {
      if (!el.isConnected) {
        ctrl.dispose();
      }
    }

    const candidates = document.querySelectorAll('.html5-video-player');
    for (const playerEl of candidates) {
      if (controllers.has(playerEl)) continue;
      // Skip tiny hidden hover-preview players without a control bar
      if (playerEl.id === 'inline-preview-player') continue;
      if (!playerEl.querySelector('.ytp-chrome-bottom .ytp-chrome-controls')) continue;

      const ctrl = new PlayerGlassController(playerEl);
      if (!ctrl.disposed) {
        controllers.set(playerEl, ctrl);
      }
    }
  }

  function applySettings(newSettings) {
    currentSettings = mergeSettings(newSettings);
    document.documentElement.classList.toggle(
      'yt-lg-popup-glass',
      Boolean(currentSettings.enabled && currentSettings.targets.settingsPopup)
    );
    for (const ctrl of controllers.values()) {
      ctrl.syncEnabledState();
      ctrl.markDirty(12);
      ctrl.ensureLoop();
    }
  }

  // Load persisted settings
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get([STORAGE_KEY], (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      applySettings(res ? res[STORAGE_KEY] : DEFAULT_SETTINGS);
      scanForPlayers();
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'sync' || !changes[STORAGE_KEY]) return;
      applySettings(changes[STORAGE_KEY].newValue);
    });
  } else {
    scanForPlayers();
  }

  // Instant real-time messages from Popup (zero storage debounce latency while dragging sliders!)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'YT_LG_UPDATE_SETTINGS') {
        applySettings(msg.settings);
        sendResponse({ ok: true, players: controllers.size });
      } else if (msg.type === 'YT_LG_PING') {
        scanForPlayers();
        sendResponse({ ok: true, players: controllers.size });
      }
    });
  }

  // Watch DOM for dynamically injected YouTube players (SPA navigation, embeds, miniplayer)
  let scanScheduled = false;
  const scheduleScan = () => {
    if (scanScheduled) return;
    scanScheduled = true;
    window.setTimeout(() => {
      scanScheduled = false;
      scanForPlayers();
    }, 250);
  };

  const wakeAllForPopups = () => {
    for (const ctrl of controllers.values()) {
      ctrl.markDirty(12);
      ctrl.ensureLoop();
    }
  };

  // Lightweight direct-child observer on document.body (NO subtree, NO attributes — zero CPU overhead!)
  const bodyObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof Element && (node.classList.contains('ytp-contextmenu') || node.classList.contains('ytp-popup'))) {
          wakeAllForPopups();
          return;
        }
      }
    }
    scheduleScan();
  });
  if (document.body) {
    bodyObserver.observe(document.body, { childList: true });
  }
  document.addEventListener('contextmenu', wakeAllForPopups, { passive: true });
  document.addEventListener('mousedown', wakeAllForPopups, { passive: true });

  window.addEventListener('yt-navigate-finish', scheduleScan, { passive: true });
  window.addEventListener('yt-page-data-updated', scheduleScan, { passive: true });
  // Periodic lightweight fallback scan for SPA player mounts
  window.setInterval(scanForPlayers, 2000);
  scanForPlayers();
})();
