(() => {
  'use strict';

  const { STORAGE_KEY, DEFAULT_SETTINGS, mergeSettings, sanitizeCustomLayout, hasCustomLayout } = window.YTLiquidGlassConfig;
  const { createLiquidGlassRenderer, detectLiquidGlassSupport } = window.YTLiquidGlassRenderer;
  const LIQUID_SUPPORT_KEY = 'ytLgLiquidSupport';
  let liquidSupportState = { supported: true, reason: '' };
  let liquidSupportReported = null;

  function createNoopRenderer() {
    return {
      isNoop: true,
      updateSource: () => false,
      releaseVideoResources: () => {},
      resize: () => {},
      render: () => {},
      clear: () => {},
      dispose: () => {},
      getSupportInfo: () => ({ supported: false, reason: 'no_webgl', renderer: '' }),
      isContextLost: () => false
    };
  }

  function reportLiquidSupport(supported, reason = '') {
    const nextKey = `${supported ? 1 : 0}|${reason}`;
    liquidSupportState = { supported: Boolean(supported), reason: String(reason || '') };
    if (liquidSupportReported === nextKey) return;
    liquidSupportReported = nextKey;
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          [LIQUID_SUPPORT_KEY]: {
            supported: Boolean(supported),
            reason: String(reason || ''),
            updatedAt: Date.now()
          }
        });
      }
    } catch (_err) { /* ignore */ }
  }

  function enforceLiquidFallback(reason = 'unsupported') {
    reportLiquidSupport(false, reason);
    if (currentSettings.glassStyle === 'liquid') {
      persistSettingsPatch({ glassStyle: 'blur' });
    }
  }
  const i18nT = (key, vars) =>
    window.YTLiquidGlassI18n
      ? window.YTLiquidGlassI18n.t(currentSettings.language, key, vars)
      : key;

  let currentSettings = mergeSettings(DEFAULT_SETTINGS);
  const controllers = new Map(); // playerEl -> PlayerGlassController
  const VIDEO_AUDIO_BOOST = new WeakMap(); // HTMLVideoElement -> { ctx, source, gain }

  // Web Audio Micro-Haptic Glass Sound Pack (siêu nhẹ, 0 file ngoài, tắt hoàn toàn khi hapticSounds = false)
  let hapticAudioCtx = null;
  const lastHapticByKind = Object.create(null);

  function playGlassHaptic(kind = 'tap', dir = 1) {
    if (!currentSettings.enabled || !currentSettings.hapticSounds) return;
    const vol = Math.max(0, Math.min(1, Number(currentSettings.hapticVolume ?? 0.65)));
    if (vol <= 0.005) return;
    const nowMs = performance.now();
    const minGap =
      kind === 'overscroll' ? 140 :
      kind === 'slide' ? 220 :
      (kind === 'controls-in' || kind === 'controls-out') ? 260 :
      kind === 'seek' ? 55 : 26;
    if (nowMs - (lastHapticByKind[kind] || 0) < minGap) return;
    lastHapticByKind[kind] = nowMs;

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!hapticAudioCtx || hapticAudioCtx.state === 'closed') {
        hapticAudioCtx = new AC();
      }
      if (hapticAudioCtx.state === 'suspended') {
        hapticAudioCtx.resume().catch(() => {});
      }
      const ctx = hapticAudioCtx;
      const t0 = ctx.currentTime + 0.002;
      const master = ctx.createGain();
      master.gain.setValueAtTime(vol * 1.15, t0);
      master.connect(ctx.destination);

      const tone = (type, fStart, fEnd, dur, peak, delay = 0) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, t0 + delay);
        if (fEnd !== fStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t0 + delay + dur);
        }
        g.gain.setValueAtTime(0.0001, t0 + delay);
        g.gain.linearRampToValueAtTime(peak, t0 + delay + Math.min(0.006, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
        osc.connect(g);
        g.connect(master);
        osc.start(t0 + delay);
        osc.stop(t0 + delay + dur + 0.008);
      };

      if (kind === 'open') {
        // Giọt kính bung mở mềm mại
        tone('sine', 330, 610, 0.085, 0.62, 0);
        tone('triangle', 980, 1320, 0.055, 0.22, 0.012);
      } else if (kind === 'close') {
        // Hút thu giọt nước gọn
        tone('sine', 540, 250, 0.068, 0.58, 0);
        tone('triangle', 820, 420, 0.045, 0.16, 0.006);
      } else if (kind === 'toggle') {
        // Công tắc bật (dir >= 0) / tắt (dir < 0)
        if (dir >= 0) {
          tone('sine', 620, 1140, 0.046, 0.55, 0);
          tone('sine', 1480, 1680, 0.028, 0.18, 0.008);
        } else {
          tone('sine', 860, 480, 0.044, 0.52, 0);
        }
      } else if (kind === 'slide') {
        // Trượt chuyển hướng trong Hộp Cài đặt (Độ phân giải / Tốc độ / Phụ đề) & Tuỳ chọn bình luận > Dịch:
        // kết hợp tiếng gió lướt mềm qua bộ lọc bandpass (air whoosh) + âm trượt pha lê phân biệt rõ tiến/lùi!
        const dur = dir >= 0 ? 0.095 : 0.09;
        const nLen = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
        const ch = nBuf.getChannelData(0);
        for (let i = 0; i < nLen; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.sin((i / nLen) * Math.PI);
        }
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = nBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(2.6, t0);
        const ng = ctx.createGain();
        if (dir >= 0) {
          bp.frequency.setValueAtTime(1050, t0);
          bp.frequency.exponentialRampToValueAtTime(2900, t0 + dur);
          ng.gain.setValueAtTime(0.0001, t0);
          ng.gain.linearRampToValueAtTime(0.32, t0 + 0.024);
          ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          tone('sine', 580, 990, 0.068, 0.44, 0.004);
          tone('triangle', 1360, 1780, 0.048, 0.16, 0.016);
        } else {
          bp.frequency.setValueAtTime(2500, t0);
          bp.frequency.exponentialRampToValueAtTime(920, t0 + dur);
          ng.gain.setValueAtTime(0.0001, t0);
          ng.gain.linearRampToValueAtTime(0.28, t0 + 0.02);
          ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          tone('sine', 860, 500, 0.066, 0.42, 0.004);
          tone('triangle', 1320, 960, 0.045, 0.14, 0.014);
        }
        nSrc.connect(bp);
        bp.connect(ng);
        ng.connect(master);
        nSrc.start(t0);
        nSrc.stop(t0 + dur + 0.01);
      } else if (kind === 'snap') {
        // Bật nẩy đàn hồi giọt kính khi thả tay sau khi kéo giãn vượt biên
        tone('sine', 270, 560, 0.062, 0.54, 0);
        tone('sine', 560, 440, 0.045, 0.24, 0.048);
        tone('triangle', 1240, 1520, 0.032, 0.15, 0.01);
      } else if (kind === 'seek') {
        // Tua tiến (dir > 0) / tua lùi (dir < 0) bằng phím mũi tên, J/L hoặc nút -10s/+10s
        if (dir >= 0) {
          tone('sine', 540, 860, 0.036, 0.44, 0);
          tone('sine', 840, 1180, 0.038, 0.32, 0.028);
        } else {
          tone('sine', 860, 540, 0.036, 0.44, 0);
          tone('sine', 580, 380, 0.038, 0.32, 0.028);
        }
      } else if (kind === 'play-release') {
        // Thả phím Space / K để nút Play/Pause bật nẩy ra
        tone('sine', 520, 790, 0.032, 0.36, 0);
      } else if (kind === 'overscroll') {
        // Lăn chuột kịch đầu/đáy kéo giãn cao su trong Hộp Cài đặt / Chuột phải / Phản hồi
        if (dir >= 0) {
          tone('sine', 195, 132, 0.048, 0.38, 0);
        } else {
          tone('sine', 210, 275, 0.046, 0.34, 0);
        }
      } else if (kind === 'layout-on') {
        // Bật Chỉnh sửa bố cục — hợp âm thủy tinh lan tỏa đi lên (D5 → A5 → D6)
        tone('sine', 587, 620, 0.065, 0.42, 0);
        tone('sine', 880, 920, 0.072, 0.38, 0.048);
        tone('triangle', 1175, 1245, 0.095, 0.28, 0.098);
      } else if (kind === 'layout-off') {
        // Khóa cố định bố cục — tiếng chốt khóa cơ học 2 nhịp khớp cú lắc đỏ 3 lần
        tone('sine', 420, 220, 0.046, 0.50, 0);
        tone('sine', 240, 130, 0.056, 0.44, 0.054);
        tone('triangle', 640, 390, 0.035, 0.16, 0.052);
      } else if (kind === 'detach') {
        // Tách rời nút ra khỏi thanh điều khiển trong chế độ Sắp xếp bố cục
        tone('sine', 310, 760, 0.068, 0.56, 0);
        tone('triangle', 1180, 1560, 0.042, 0.20, 0.014);
      } else if (kind === 'dock') {
        // Gắn nam châm nút vừa kéo vào vị trí mới
        tone('sine', 540, 320, 0.048, 0.52, 0);
        tone('sine', 960, 1280, 0.055, 0.28, 0.022);
      } else if (kind === 'controls-in') {
        // Rê chuột vào video — làn hơi kính nhẹ nhàng khi thanh điều khiển zoom vào
        tone('sine', 420, 660, 0.062, 0.20, 0);
        tone('triangle', 980, 1180, 0.042, 0.08, 0.018);
      } else if (kind === 'controls-out') {
        // Rê chuột ra khỏi video — hơi thở hạ tông nhẹ khi thanh điều khiển thu ẩn
        tone('sine', 510, 310, 0.058, 0.15, 0);
      } else {
        // 'tap': chạm nhẹ tinh tế lên viên nhộng kính
        tone('sine', 880, 620, 0.032, 0.42, 0);
      }
    } catch (_err) { /* ignore */ }
  }

  function setVideoAudioBoostGain(video, gainVal) {
    if (!video) return;
    const clamped = Math.max(1.0, Math.min(2.0, Number(gainVal) || 1.0));
    let rec = VIDEO_AUDIO_BOOST.get(video);
    if (!rec) {
      if (clamped <= 1.001) return; // Lazy-init Web Audio ONLY when user boosts > 100%
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(video);
        const gain = ctx.createGain();
        gain.gain.value = clamped;
        source.connect(gain);
        gain.connect(ctx.destination);
        rec = { ctx, source, gain };
        VIDEO_AUDIO_BOOST.set(video, rec);
      } catch (err) {
        console.warn('[KiraGlass] Audio boost init failed:', err);
        return;
      }
    }
    try {
      if (rec.ctx && rec.ctx.state === 'suspended') {
        rec.ctx.resume().catch(() => {});
      }
      if (rec.gain && rec.ctx) {
        rec.gain.gain.setTargetAtTime(clamped, rec.ctx.currentTime, 0.015);
      }
    } catch (_err) { /* ignore */ }
  }

  let volMaxSfxAudio = null;
  let volMinBounceAudio = null;
  let volMaxBounceAudio = null;
  let popupOpenSfxAudio = null;
  let popupOpenSfxBuf = null;
  let popupOpenSfxLoading = false;
  let popupOpenSfxLim = null;

  function ensureSfxAudio(relPath, cacheSetter, cacheGetter) {
    const cached = cacheGetter();
    if (cached) return cached;
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.getURL !== 'function') return null;
    try {
      const a = new Audio(chrome.runtime.getURL(relPath));
      a.preload = 'auto';
      a.volume = 1.0; // Keep user's designed audio at 100% exact original volume
      cacheSetter(a);
      return a;
    } catch (_err) {
      return null;
    }
  }

  function playSfxAudio(a) {
    if (!a) return;
    try {
      a.volume = 1.0;
      a.currentTime = 0;
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_err) { /* ignore */ }
  }

  function ensureVolumeMaxSfx() {
    return ensureSfxAudio('assets/sfx/volume-max-shake.wav', (v) => { volMaxSfxAudio = v; }, () => volMaxSfxAudio);
  }

  function playVolumeMaxSfx() {
    playSfxAudio(ensureVolumeMaxSfx());
  }

  function playVolumeMinBounceSfx() {
    playSfxAudio(ensureSfxAudio('assets/sfx/volume-min-bounce.wav', (v) => { volMinBounceAudio = v; }, () => volMinBounceAudio));
  }

  function playVolumeMaxBounceSfx() {
    playSfxAudio(ensureSfxAudio('assets/sfx/volume-max-bounce.wav', (v) => { volMaxBounceAudio = v; }, () => volMaxBounceAudio));
  }

  function ensurePopupOpenSfxBuffer(ctx) {
    if (popupOpenSfxBuf || popupOpenSfxLoading || !ctx) return;
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.getURL !== 'function') return;
    popupOpenSfxLoading = true;
    fetch(chrome.runtime.getURL('assets/sfx/popup-open.wav'))
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((decoded) => {
        if (decoded) popupOpenSfxBuf = decoded;
      })
      .catch(() => {})
      .finally(() => {
        popupOpenSfxLoading = false;
      });
  }

  function playPopupOpenSfx() {
    if (!currentSettings.enabled || !currentSettings.hapticSounds) return;
    const vol = Math.max(0, Math.min(1, Number(currentSettings.hapticVolume ?? 0.65)));
    if (vol <= 0.005) return;
    const nowMs = performance.now();
    if (nowMs - (lastHapticByKind['popup-open'] || 0) < 28) return;
    lastHapticByKind['popup-open'] = nowMs;

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!hapticAudioCtx || hapticAudioCtx.state === 'closed') {
          hapticAudioCtx = new AC();
          popupOpenSfxBuf = null;
          popupOpenSfxLim = null;
        }
        if (hapticAudioCtx.state === 'suspended') {
          hapticAudioCtx.resume().catch(() => {});
        }
        const ctx = hapticAudioCtx;
        if (!popupOpenSfxBuf) {
          ensurePopupOpenSfxBuffer(ctx);
          playSfxAudio(ensureSfxAudio('assets/sfx/popup-open.wav', (v) => { popupOpenSfxAudio = v; }, () => popupOpenSfxAudio));
          return;
        }
        if (!popupOpenSfxLim) {
          const lim = ctx.createDynamicsCompressor();
          lim.threshold.value = -2.5;
          lim.knee.value = 6;
          lim.ratio.value = 8;
          lim.attack.value = 0.002;
          lim.release.value = 0.08;
          lim.connect(ctx.destination);
          popupOpenSfxLim = lim;
        }
        const src = ctx.createBufferSource();
        src.buffer = popupOpenSfxBuf;
        const gain = ctx.createGain();
        // Khuếch đại rõ ràng (~2.1x ở mức 65%, tối đa ~2.7x ở 100%) qua bộ limiter chống méo tiếng
        const boostGain = 0.65 + vol * 2.15;
        gain.gain.setValueAtTime(boostGain, ctx.currentTime);
        src.connect(gain);
        gain.connect(popupOpenSfxLim);
        src.start(ctx.currentTime);
        return;
      }
    } catch (_err) { /* ignore */ }
    playSfxAudio(ensureSfxAudio('assets/sfx/popup-open.wav', (v) => { popupOpenSfxAudio = v; }, () => popupOpenSfxAudio));
  }

  function persistSettingsPatch(patch) {
    currentSettings = mergeSettings({ ...currentSettings, ...patch });
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      try {
        chrome.storage.sync.set({ [STORAGE_KEY]: currentSettings });
      } catch (_err) { /* ignore */ }
    }
    applySettings(currentSettings);
  }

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
      this.lastCanvasBoxSig = '';
      this.taggedElements = new Set();
      this.taggedChildren = new Set();
      this.videoFrameCbId = null;
      this.videoFrameId = 1;
      this.lastRenderedVideoFrameId = -1;
      this.boundVideo = null;
      this.lastVideoUploadFailed = false;

      // Center overlay DOM (rendered inside the unified WebGL canvas for 1x texture upload & 0 extra contexts!)
      this.centerContainer = null;
      this.centerPlayBtn = null;
      this.centerBackBtn = null;
      this.centerFwdBtn = null;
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
      this.lastDt = 0.016;
      this.morphedSettingsEl = null;
      this.observedSettingsEl = null;
      this.settingsObserver = null;
      this.settingsObservedNode = null;
      this.popupAnims = new Map(); // el -> { anim, effect } (zero-lag Web Animation bypasses YT CSS transform transition)
      this.wasSettingsOpen = false;
      this.wasContextOpen = false;
      this.lastContextEl = null;
      this.lastContextClick = null;
      this.lastContextMorphClickTs = 0;
      this.pendingRepliesOriginRect = null;
      this.contextLiquidMorph = null;
      this.wasControlsHidden = this.playerEl.classList.contains('ytp-autohide');
      this.lastAutohide = this.wasControlsHidden;
      this.lastLayoutModeSig = '';
      this.controlsExit = null;
      this.controlsVis = 1.0; // Continuous 0..1 visibility scalar for non-linear interruptible hover transitions
      this.controlsDirPending = null; // null | 'out' | 'in'
      this.isSleeping = false; // Zero-CPU / zero-GPU deep sleep when controls, popups, & subtitles are all inactive
      this.exitTransformedEls = new Set();
      this.danmakuRipple = null; // Combo luminous liquid shockwave triggered by YouTube Danmaku comment launch
      this.iconWaves = new Map(); // Individual control icon el -> spring wave state pushed by shockwave
      this.pinBtn = null;
      this.lastPinnedSec = -1;
      this.wmEl = null;
      this.wmLiftCur = 0;
      this.lastControlsShiftY = 0;
      this.fsResyncTimers = [];
      this.volMorph = {
        initialized: false, el: null,
        lastLeft: 0, lastRight: 0,
        tx: 0, vtx: 0, sx: 0, vsx: 0, sy: 0, vsy: 0
      };
      this.tooltipTilt = {
        el: null, wasVisible: false, lastLeft: 0,
        rz: 0, vrz: 0, ry: 0, vry: 0, sc: 1, vsc: 0
      };
      this.lastSettingsEl = null;
      this.closingSettings = null;
      this.captionStates = new Map();
      this.captionSlots = []; // Persistent slots surviving YouTube's .caption-window DOM node recreation between lines!
      this.captionObserver = null;
      this.captionObservedNode = null;
      this.subSizeSaveTimer = 0;
      this.subPanelActive = false;
      this.subPanelExpandedH = 0;
      this.mainPanelLayoutActive = false;
      this.mainPanelExpandedH = 0;
      this.detachedDrag = null;
      this.dockIndicatorEl = null;
      this.nativeLayout = null;
      this.lastAppliedLayoutSig = '';
      this.isApplyingLayout = false;
      this.layoutReapplyTimer = 0;
      this.nextExtTokenIdx = 0;
      this.layoutDirty = true;
      this.cachedSnapshot = null;
      this.lastSnapshotMs = 0;
      this.lastVolMorphActive = false;
      this.captionPointerDragging = false;
      this.isTimelineScrubbing = false;
      this.scrubEndUntil = 0;
      this.scrubSyncTimers = [];
      this.wasFineScrubbing = false;
      this.fineScrubEl = null;
      this.lastFineScrubPollMs = 0;
      this.lastFineScrubResult = false;
      this.lastBlurUploadMs = 0;
      this.danmakuToggleAnimUntil = 0;
      this.volHold = null;
      this.volBoostEl = null;
      this.volBoostOpen = false;
      this.volBoostClosing = false;
      this.volBoostU = 0;
      this.volBoostVel = 0;
      this.volBoostSnapped = false;
      this.volBoostPct = 100;
      this.volBoostDragging = false;
      this.volBoostEntered = false;
      this.volBoostArmAtMs = 0;
      this.volBoostLeaveTimer = 0;
      this.volBoostOrigin = null;
      this.volBoostShakeStartMs = 0;
      this.lastVolShakeMs = 0;
      this.volBoostStretch = {
        tx: 0, vtx: 0, targetTx: 0,
        sx: 0, vsx: 0, targetSx: 0,
        sy: 0, vsy: 0, targetSy: 0
      };
      this.volSliderDrag = null;
      this.isApplyingVolBoost = false;
      this.popupMorph = {
        initialized: false,
        lastLeft: 0, lastRight: 0, lastTop: 0, lastBottom: 0,
        // Whole-box directional momentum translation (tx, ty) + elastic stretch/squash (sx, sy) + 3D tilt bend
        tx: 0, vtx: 0,
        ty: 0, vty: 0,
        sx: 0, vsx: 0,
        sy: 0, vsy: 0,
        rx: 0, vrx: 0,
        ry: 0, vry: 0,
        rz: 0, vrz: 0
      };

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
        const sup = typeof this.renderer.getSupportInfo === 'function'
          ? this.renderer.getSupportInfo()
          : { supported: true, reason: '' };
        if (!sup.supported) {
          console.warn('[KiraGlass] Liquid Glass disabled (fallback -> Blur):', sup.reason, sup.renderer || '');
          enforceLiquidFallback(sup.reason || 'software_gpu');
        } else {
          // GPU phần cứng đã sẵn sàng trở lại → xóa cờ fallback cũ ngay lập tức (kể cả khi đang ở chế độ Blur)
          reportLiquidSupport(true, '');
        }
      } catch (err) {
        console.warn('[KiraGlass] WebGL unavailable, falling back to Standard Blur:', err);
        this.renderer = createNoopRenderer();
        enforceLiquidFallback('no_webgl');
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
          this.lastRenderedVideoFrameId = -1;
          this.lastCanvasBoxSig = '';
          this.lastGeometrySig = '';
          this.markDirty(6);
        } catch (_err) {
          // Ignore
        }
      };
      this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

      // Observe player class changes (ytp-autohide, ytdm-typing, ytp-big-mode, ytp-delhi-modern, playing/paused)
      this.classObserver = new MutationObserver(() => {
        this.layoutDirty = true;
        // Detect Theater / Fullscreen transitions directly on #movie_player (works even after SPA navigation!)
        const modeSig = `${this.playerEl.classList.contains('ytp-fullscreen') ? 1 : 0}${this.playerEl.classList.contains('ytp-big-mode') ? 1 : 0}`;
        if (this.lastLayoutModeSig && modeSig !== this.lastLayoutModeSig) {
          this.schedulePlayerSizeResync(true);
        }
        this.lastLayoutModeSig = modeSig;

        // Track ONLY .ytp-autohide (NOT .ytp-autohide-active which lags ~100ms behind!) so Frame-0 is exact!
        const autohide = this.playerEl.classList.contains('ytp-autohide');
        const pinned = this.isBottomPinned();
        const effectiveHide = autohide && !pinned;
        const prevHidden = this.lastAutohide;
        this.lastAutohide = effectiveHide;

        if (pinned && this.controlsExit) {
          this.wakeFromSleep();
          this.interruptControlsExit();
          this.markDirty(16);
          this.renderFrame(true);
          this.ensureLoop();
          return;
        }
        if (!effectiveHide && prevHidden) {
          // Rising edge: wake immediately at Frame-0; if mid-exit, smoothly reverse springs in-place!
          this.playerEl.classList.remove('yt-lg-controls-sleeping');
          this.wakeFromSleep();
          this.markDirty(16);
          if (this.controlsExit) {
            this.interruptControlsExit();
          } else {
            this.wasControlsHidden = true;
          }
          this.renderFrame(true);
          this.ensureLoop();
          return;
        }
        if (effectiveHide && !prevHidden && !this.controlsExit && !this.isMiniplayerActive()) {
          // Falling edge: begin continuous non-linear spring fly-out from current live positions & velocities!
          this.playerEl.classList.remove('yt-lg-controls-sleeping');
          this.wakeFromSleep();
          this.markDirty(16);
          this.beginControlsExit();
          this.renderFrame(true);
          this.ensureLoop();
          return;
        }
        // Stay in zero-overhead Deep Sleep on unrelated player class mutations while hidden!
        if (this.isSleeping && (effectiveHide || document.hidden)) {
          return;
        }
        this.markDirty(16);
        this.ensureLoop();
      });
      this.classObserver.observe(this.playerEl, {
        attributes: true,
        attributeFilter: ['class']
      });

      // Observe control bar child mutations (chapters, playlist buttons, volume expansion, popup menu)
      this.controlsObserver = new MutationObserver(() => {
        this.layoutDirty = true;
        const gearBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
        const settingsJustOpened = Boolean(!this.wasSettingsOpen && gearBtn && gearBtn.getAttribute('aria-expanded') === 'true');
        if (this.isSleeping && !settingsJustOpened) {
          return;
        }
        this.markDirty(12);
        if (currentSettings.enabled) {
          this.ensurePinButton();
          // Debounced (never synchronous microtask!) re-apply for late-injected 3rd-party buttons
          if (!this.detachedDrag && !this.isApplyingLayout && hasCustomLayout(currentSettings.customLayout)) {
            if (this.layoutReapplyTimer) window.clearTimeout(this.layoutReapplyTimer);
            this.layoutReapplyTimer = window.setTimeout(() => {
              this.layoutReapplyTimer = 0;
              if (!this.disposed && currentSettings.enabled && !this.detachedDrag && !this.isApplyingLayout) {
                this.applyCustomLayout(false);
              }
            }, 160);
          }
        }
        // If Settings menu JUST opened, wake & apply Frame-0 launch transform synchronously BEFORE browser paint!
        if (settingsJustOpened) {
          this.wakeFromSleep();
          this.renderFrame(true);
        }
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
        this.layoutDirty = true;
        if (this.isSleeping) {
          this.lastGeometrySig = '';
          this.lastPopupGeometrySig = '';
          return;
        }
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
        this.layoutDirty = true;
        updatePointerPos(e);
        this.markDirty(20);
        if (!this.isVideoSyncLocked()) this.ensureLoop();
      };
      this.onPointerMove = (e) => {
        this.isPointerOverControls = true;
        if (currentSettings.glassStyle !== 'liquid') return;
        updatePointerPos(e);
        this.markDirty(12);
        if (!this.isVideoSyncLocked()) this.ensureLoop();
      };
      this.onPointerLeave = () => {
        this.isPointerOverControls = false;
        if (currentSettings.glassStyle !== 'liquid') return;
        updatePointerPos(null);
        this.markDirty(20);
        if (!this.isVideoSyncLocked()) this.ensureLoop();
      };
      this.chromeBottom.addEventListener('pointerenter', this.onPointerEnter, { passive: true });
      this.chromeBottom.addEventListener('pointermove', this.onPointerMove, { passive: true });
      this.chromeBottom.addEventListener('pointerleave', this.onPointerLeave, { passive: true });

      this.onPlayerPointerMove = (e) => {
        if (currentSettings.glassStyle !== 'liquid') return;
        updatePointerPos(e);
        if (
          this.isSleeping &&
          this.playerEl.classList.contains('ytp-autohide') &&
          !this.isBottomPinned() &&
          !this.isMiniplayerActive()
        ) {
          return;
        }
        this.markDirty(10);
        if (!this.isVideoSyncLocked()) this.ensureLoop();
      };
      this.onPlayerPointerLeave = () => {
        this.pointer.targetActive = 0;
        if (this.isSleeping) {
          this.pointer.active = 0;
          return;
        }
        this.markDirty(24);
        if (!this.isVideoSyncLocked()) this.ensureLoop();
      };
      this.onPlayerInteract = (e) => {
        updatePointerPos(e);
        if (this.isSleeping) this.wakeFromSleep();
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
        if (target && typeof target.closest === 'function' && target.closest('.caption-window')) {
          this.captionPointerDragging = true;
          this.markDirty(24);
          this.ensureLoop();
          return;
        }
        const inPlayer = Boolean(target && this.playerEl.contains(target));
        // Collapse click-expanded normal volume slider when clicking outside .ytp-volume-area (with elastic close kick!)
        const expVolArea = this.chromeControls && this.chromeControls.querySelector('.ytp-volume-area.yt-lg-vol-expanded');
        if (expVolArea && (!target || !expVolArea.contains(target))) {
          expVolArea.classList.remove('yt-lg-vol-expanded');
          const vsp = this.getOrCreateSpring(expVolArea);
          if (!vsp.pressed) {
            vsp.vel += 1.45;
            vsp.vsx -= 0.42;
            vsp.vsy += 0.26;
            vsp.vtx -= 44;
          }
          this.layoutDirty = true;
          this.markDirty(46);
          this.ensureLoop();
        }
        if (this.volBoostEl && this.volBoostEl.isConnected) {
          if (target && this.volBoostEl.contains(target)) {
            return;
          }
          const isMuteBtn = Boolean(
            inPlayer &&
            typeof target.closest === 'function' &&
            target.closest('.ytp-mute-button')
          );
          if (!isMuteBtn) {
            this.closeVolumeBoostPanel();
          }
        }
        if (
          inPlayer &&
          typeof target.closest === 'function' &&
          target.closest('.ytp-progress-bar-container, .ytp-scrubber-container, .ytp-fine-scrubbing-container, .ytp-fine-scrubbing-thumbnails, .ytp-fine-scrubbing-scrubber, .ytp-fine-scrubbing-overlay, .ytp-fine-scrubbing-edu')
        ) {
          this.isTimelineScrubbing = true;
          this.layoutDirty = true;
          if (this.tooltipTilt.wasVisible && this.tooltipTilt.el) {
            this.cancelPopupTransform(this.tooltipTilt.el);
            this.tooltipTilt.wasVisible = false;
            this.tooltipTilt.el = null;
          }
          updatePointerPos(e);
          this.markDirty(24);
          this.ensureLoop();
          return;
        }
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
          target.closest('.ytp-volume-panel, .ytp-volume-slider, .ytp-menuitem-range, [role="slider"], .yt-lg-sub-size-box')
        );
        if (!isSlider) {
          const inDanmakuCtx = Boolean(pillEl && pillEl.classList && pillEl.classList.contains('ytdm-ctx-menu'));
          const backBtn = target && typeof target.closest === 'function'
            ? target.closest('.ytp-panel-back-button, .ytp-panel-header, .ytdm-ctx-back')
            : null;
          const menuItem = target && typeof target.closest === 'function' ? target.closest('.ytp-menuitem') : null;
          if (backBtn) {
            // KiraDan tự bắn sự kiện yt-danmaku-ctx-slide khi bấm quay lại Dịch → tránh phát trùng 2 lần!
            if (!inDanmakuCtx) playGlassHaptic('slide', -1);
          } else if (menuItem) {
            const ariaChk = menuItem.getAttribute('aria-checked');
            if (ariaChk === 'true' || ariaChk === 'false') {
              playGlassHaptic('toggle', ariaChk === 'true' ? -1 : 1);
            } else if (menuItem.getAttribute('aria-haspopup') === 'true' || menuItem.classList.contains('ytdm-ctx-back')) {
              if (!inDanmakuCtx) playGlassHaptic('slide', menuItem.classList.contains('ytdm-ctx-back') ? -1 : 1);
            } else {
              playGlassHaptic('tap', 1);
            }
          } else if (!pillEl.classList.contains('ytp-popup') && !pillEl.classList.contains('ytp-contextmenu')) {
            playGlassHaptic('tap', 1);
          }
        }
        const sp = this.getOrCreateSpring(pillEl);
        sp.pressed = true;
        sp.popIn = false;
        sp.unlock = false;
        sp.detached = false;
        sp.delay = 0;
        sp.canDrag = !isSlider;
        sp.layoutDraggable = !isSlider && Boolean(currentSettings.layoutEdit) && this.isLayoutDraggablePill(pillEl);
        sp.startX = e.clientX;
        sp.startY = e.clientY;
        const pillRestR = pillEl.getBoundingClientRect();
        sp.restRect = {
          left: pillRestR.left - (sp.tx || 0),
          right: pillRestR.right - (sp.tx || 0),
          top: pillRestR.top - (sp.ty || 0),
          bottom: pillRestR.bottom - (sp.ty || 0)
        };
        sp.glowX = e.clientX;
        sp.glowY = e.clientY;
        sp.targetGlowX = e.clientX;
        sp.targetGlowY = e.clientY;
        sp.dragDist = 0;
        sp.target = 0.945;
        sp.vel = Math.min(sp.vel, -0.8);
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetDiag = 0;
        sp.targetRx = 0;
        sp.targetRy = 0;
        sp.targetRz = 0;
        sp.targetPulse = 0.86;
        this.pressedPillEl = pillEl;
        // Normal 0%..100% volume slider overscroll liquid stretch when pulled past 0% or 100%!
        const volSlider = inPlayer && typeof target.closest === 'function'
          ? target.closest('.ytp-volume-slider, .ytp-volume-panel')
          : null;
        if (volSlider && pillEl && pillEl.classList.contains('ytp-volume-area')) {
          const sr = volSlider.getBoundingClientRect();
          this.volSliderDrag = {
            pillEl,
            left: sr.left,
            right: sr.right,
            maxOver: 0
          };
        }
        // Press & hold Volume icon (0.5s) -> squeeze animation -> expand Normalize Unlock 200% boost panel
        const muteBtn = inPlayer && typeof target.closest === 'function' ? target.closest('.ytp-mute-button') : null;
        if (muteBtn && !isSlider) {
          this.volHold = {
            active: true,
            triggered: false,
            startMs: performance.now(),
            startX: e.clientX,
            startY: e.clientY,
            btn: muteBtn,
            pillEl
          };
          muteBtn.classList.add('yt-lg-vol-holding');
          muteBtn.style.setProperty('--yt-lg-hold-p', '0');
        }
        this.markDirty(36);
        this.ensureLoop();
      };
      this.onPillPointerMove = (e) => {
        if (!currentSettings.enabled) return;
        if (this.isTimelineScrubbing) {
          updatePointerPos(e);
          this.layoutDirty = true;
          this.markDirty(12);
          this.ensureLoop();
          return;
        }
        if (this.volSliderDrag) {
          const vd = this.volSliderDrag;
          const sp = this.pillSprings.get(vd.pillEl);
          if (sp) {
            updatePointerPos(e);
            const over = e.clientX > vd.right
              ? (e.clientX - vd.right)
              : (e.clientX < vd.left ? (e.clientX - vd.left) : 0);
            const absOver = Math.abs(over);
            vd.maxOver = Math.max(vd.maxOver, absOver);

            // Phát âm thanh nảy + lắc elastic 3 lần ngay khi kéo chạm kịch trái (0%) hoặc kịch phải (100%)
            if (e.clientX <= vd.left + 1.5) {
              if (vd.hitSide !== -1) {
                vd.hitSide = -1;
                this.triggerNormalVolumeBounce(-1, false, vd.pillEl);
              }
            } else if (e.clientX >= vd.right - 1.5) {
              if (vd.hitSide !== 1) {
                vd.hitSide = 1;
                this.triggerNormalVolumeBounce(1, true, vd.pillEl);
              }
            } else if (e.clientX > vd.left + 5 && e.clientX < vd.right - 5) {
              vd.hitSide = 0;
            }

            if (absOver > 1) {
              const sign = over > 0 ? 1 : -1;
              const pull = Math.tanh(absOver / 58);
              sp.targetTx = sign * 16 * pull;
              sp.targetTy = 0;
              sp.targetSx = 0.20 * pull;
              sp.targetSy = -0.095 * pull;
              sp.target = 0.98 + 0.04 * pull;
              sp.targetPulse = 0.55 + 0.45 * pull;
              sp.targetGlowX = e.clientX;
              sp.targetGlowY = e.clientY;
            } else {
              sp.targetTx = 0;
              sp.targetTy = 0;
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.target = 0.985;
              sp.targetPulse = 0.35;
            }
            this.markDirty(14);
            this.ensureLoop();
          }
          return;
        }
        if (this.volHold && this.volHold.active && !this.volHold.triggered) {
          const hDist = Math.hypot(e.clientX - this.volHold.startX, e.clientY - this.volHold.startY);
          if (hDist > 16) {
            this.cancelVolumeHold();
          }
        }
        if (this.detachedDrag) {
          updatePointerPos(e);
          const drag = this.detachedDrag;
          const sp = this.pillSprings.get(drag.pillEl);
          if (sp) {
            const moveDx = e.clientX - drag.lastPointerX;
            const moveDy = e.clientY - drag.lastPointerY;
            drag.lastPointerX = e.clientX;
            drag.lastPointerY = e.clientY;
            drag.pointerX = e.clientX;
            drag.pointerY = e.clientY;
            sp.targetGlowX = e.clientX;
            sp.targetGlowY = e.clientY;
            // Responsive 3D inertia tilt as the detached pill glides through the air
            sp.targetRy = 14 * Math.tanh(moveDx / 16);
            sp.targetRx = 14 * Math.tanh(-moveDy / 16);
            sp.targetRz = 7.5 * Math.tanh(moveDx / 18);
          }
          this.updateDetachedReflow();
          this.markDirty(18);
          this.ensureLoop();
          return;
        }
        if (!this.pressedPillEl) {
          // Keep cursor-reactive Fresnel active ONLY in Liquid Glass mode (0% idle CPU/GPU in Blur & Clear modes)
          if (currentSettings.glassStyle === 'liquid' && this.activeContextEl && this.activeContextEl.isConnected && e.target && this.activeContextEl.contains(e.target)) {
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
        sp.targetGlowX = e.clientX;
        sp.targetGlowY = e.clientY;

        // Pull-to-detach threshold when "Sắp xếp bố cục" (Layout Edit) is enabled:
        // Requires a deliberate 400px pull far from the button so light/medium tugs never detach accidentally!
        if (currentSettings.layoutEdit && sp.layoutDraggable) {
          const detachThreshold = 400;
          if (dist > detachThreshold) {
            this.beginDetachedDrag(this.pressedPillEl, sp, e);
            return;
          }
        }

        // Smooth Apple-style boundary-overflow liquid stretch:
        // - Khi con trỏ còn nằm TRONG phạm vi khối: chỉ dịch nhẹ vị trí theo tay (chưa kéo giãn biến dạng)
        // - Chỉ khi kéo dí VƯỢT RA NGOÀI cạnh trái/phải/trên/dưới của khối: khối mới kéo giãn đàn hồi đúng theo hướng vi phạm!
        const isLayoutTug = Boolean(currentSettings.layoutEdit && sp.layoutDraggable);
        if (isLayoutTug) {
          const maxShiftX = 56;
          const maxShiftY = 48;
          sp.targetTx = maxShiftX * Math.tanh(dx / 260);
          sp.targetTy = maxShiftY * Math.tanh(dy / 260);
          const pullX = Math.tanh(Math.abs(dx) / 250);
          const pullY = Math.tanh(Math.abs(dy) / 250);
          const pullTotal = Math.tanh(dist / 270);
          sp.targetSx = (0.19 * pullX - 0.085 * pullY) * 1.32;
          sp.targetSy = (0.19 * pullY - 0.085 * pullX) * 1.32;
          sp.target = 0.945 + 0.085 * pullTotal;
          sp.targetPulse = 0.86 + 0.14 * pullTotal;
        } else {
          const rr = sp.restRect;
          const rw = rr ? (rr.right - rr.left) : 0;
          const rh = rr ? (rr.bottom - rr.top) : 0;
          const isPopupCard = Boolean(
            this.pressedPillEl.classList.contains('ytp-popup') ||
            this.pressedPillEl.classList.contains('ytp-contextmenu') ||
            this.pressedPillEl.classList.contains('ytdm-replies-panel') ||
            this.pressedPillEl.classList.contains('ytdm-ctx-menu') ||
            this.pressedPillEl.classList.contains('yt-lg-ext-glass-popup')
          );
          const isCirclePill = Boolean(
            !isPopupCard &&
            rr && rw > 8 && rh > 8 &&
            Math.max(rw, rh) <= 96 &&
            Math.abs(rw - rh) <= Math.min(rw, rh) * 0.25
          );

          // Trong lòng khối: dịch chuyển vi mô rất nhẹ để có cảm giác bám tay nhưng không kéo giãn
          const innerTx = 3.2 * Math.tanh(dx / 30);
          const innerTy = 2.6 * Math.tanh(dy / 30);

          if (isCirclePill) {
            // Nút tròn: kiểm tra vượt biên hình tròn thật (radius = rw*0.5) và kéo giãn CHÉO đúng theo góc kéo θ!
            const rCx = (rr.left + rr.right) * 0.5;
            const rCy = (rr.top + rr.bottom) * 0.5;
            const radX = e.clientX - rCx;
            const radY = e.clientY - rCy;
            const radDist = Math.hypot(radX, radY);
            const radius = Math.min(rw, rh) * 0.5;
            const radOver = Math.max(0, radDist - radius);

            if (radOver > 0.5) {
              const ang = Math.atan2(radY, radX);
              const cosA = Math.cos(ang);
              const sinA = Math.sin(ang);
              const pull = Math.tanh(radOver / 46);
              sp.diagAngle = ang;
              sp.targetDiag = 0.22 * pull;
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.targetTx = innerTx + 16.5 * Math.tanh((radOver * cosA) / 34);
              sp.targetTy = innerTy + 13.5 * Math.tanh((radOver * sinA) / 34);
              sp.target = 0.945 + 0.045 * pull;
              sp.targetPulse = 0.86 + 0.14 * pull;
            } else {
              sp.targetDiag = 0;
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.targetTx = innerTx;
              sp.targetTy = innerTy;
              sp.target = 0.945;
              sp.targetPulse = 0.86;
            }
          } else {
            const overX = rr
              ? (e.clientX > rr.right ? (e.clientX - rr.right) : (e.clientX < rr.left ? (e.clientX - rr.left) : 0))
              : dx;
            const overY = rr
              ? (e.clientY > rr.bottom ? (e.clientY - rr.bottom) : (e.clientY < rr.top ? (e.clientY - rr.top) : 0))
              : dy;
            const overDist = Math.hypot(overX, overY);

            const overTx = 16.5 * Math.tanh(overX / 34);
            const overTy = 13.5 * Math.tanh(overY / 34);
            sp.targetTx = innerTx + overTx;
            sp.targetTy = innerTy + overTy;
            sp.targetDiag = 0;

            if (overDist > 0.5) {
              const pull = Math.tanh(overDist / 48);
              const overDist2 = overDist * overDist;
              const cos2 = (overX * overX) / overDist2;
              const sin2 = (overY * overY) / overDist2;
              const boxW = rw > 8 ? rw : 64;
              const boxH = rh > 8 ? rh : 64;
              // Giữ độ giãn tỷ lệ tự nhiên trên mọi kích thước nút/hộp lớn nhỏ
              const maxPosSx = Math.min(0.195, 34 / Math.max(90, boxW));
              const maxPosSy = Math.min(0.195, 34 / Math.max(90, boxH));
              sp.targetSx = pull * (maxPosSx * cos2 - 0.082 * sin2);
              sp.targetSy = pull * (maxPosSy * sin2 - 0.082 * cos2);
              sp.target = 0.945 + 0.065 * pull;
              sp.targetPulse = 0.86 + 0.14 * pull;

              // Đảm bảo phần ĐUÔI của hộp/nút luôn bị kéo nhẹ theo hướng kéo (không bao giờ phình lùi ngược lại!)
              const halfGrowX = 0.5 * boxW * Math.max(0, sp.targetSx);
              const halfGrowY = 0.5 * boxH * Math.max(0, sp.targetSy);
              const tailFollowX = Math.abs(overX) > 0.5
                ? Math.sign(overX) * (halfGrowX + 9.5 * Math.tanh(Math.abs(overX) / 42))
                : overTx;
              const tailFollowY = Math.abs(overY) > 0.5
                ? Math.sign(overY) * (halfGrowY + 8.5 * Math.tanh(Math.abs(overY) / 42))
                : overTy;
              sp.targetTx = innerTx + tailFollowX;
              sp.targetTy = innerTy + tailFollowY;
            } else {
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.target = 0.945;
              sp.targetPulse = 0.86;
            }

            // 3D perspective tilt when dragging Settings / Context menu / Fullscreen glass cards
            if (
              this.pressedPillEl.classList.contains('ytp-popup') ||
              this.pressedPillEl.classList.contains('ytp-contextmenu') ||
              this.pressedPillEl.classList.contains('yt-lg-ext-glass-popup')
            ) {
              sp.targetRy = 2.2 * Math.tanh(dx / 45) + 9.2 * Math.tanh(overX / 58);
              sp.targetRx = 2.2 * Math.tanh(-dy / 45) + 9.2 * Math.tanh(-overY / 58);
              sp.targetRz = 2.4 * Math.tanh(overX / 85);
            }
          }
        }

        this.markDirty(12);
        this.ensureLoop();
      };
      this.onPillPointerUp = (e) => {
        if (this.volSliderDrag) {
          const vd = this.volSliderDrag;
          this.volSliderDrag = null;
          const sp = this.pillSprings.get(vd.pillEl);
          if (sp) {
            sp.pressed = false;
            sp.target = 1.0;
            sp.targetTx = 0;
            sp.targetTy = 0;
            sp.targetSx = 0;
            sp.targetSy = 0;
            sp.targetPulse = 0;
            if (vd.maxOver > 6) {
              sp.vel = Math.max(sp.vel, 1.45 * Math.min(1, vd.maxOver / 45));
            }
          }
          if (this.pressedPillEl === vd.pillEl) {
            this.pressedPillEl = null;
          }
          this.markDirty(48);
          this.ensureLoop();
        }
        if (this.volHold) {
          const vh = this.volHold;
          const wasShortTap = Boolean(
            vh.active &&
            !vh.triggered &&
            e &&
            e.type === 'pointerup' &&
            (performance.now() - vh.startMs) < 480 &&
            Math.hypot(e.clientX - vh.startX, e.clientY - vh.startY) <= 12
          );
          this.cancelVolumeHold();
          // Click-to-toggle normal volume slider (replaces hover auto-expand & mute-on-click):
          // Tap to expand, tap again to collapse cleanly with elastic bounce without muting!
          if (wasShortTap && !this.volBoostOpen && vh.btn && vh.btn.isConnected) {
            const volArea = vh.btn.closest('.ytp-volume-area');
            if (volArea) {
              const nowExpanded = volArea.classList.toggle('yt-lg-vol-expanded');
              this.suppressClickUntil = performance.now() + 280;
              const vsp = this.getOrCreateSpring(volArea);
              if (nowExpanded) {
                vsp.vel = Math.max(vsp.vel, 1.55);
                vsp.vsx += 0.36;
                vsp.vsy -= 0.18;
              } else {
                vsp.vel = Math.max(vsp.vel, 1.75);
                vsp.vsx -= 0.48;
                vsp.vsy += 0.28;
                vsp.vtx -= 52;
              }
              this.layoutDirty = true;
              this.markDirty(52);
              this.ensureLoop();
            }
          }
        }
        if (this.isTimelineScrubbing) {
          this.isTimelineScrubbing = false;
          this.scrubEndUntil = performance.now() + 450;
          this.layoutDirty = true;
          for (const tid of this.scrubSyncTimers) window.clearTimeout(tid);
          this.scrubSyncTimers = [];
          const delays = [40, 160, 360];
          for (let i = 0; i < delays.length; i++) {
            this.scrubSyncTimers.push(window.setTimeout(() => {
              if (this.disposed || !currentSettings.enabled) return;
              this.layoutDirty = true;
              this.cachedSnapshot = null;
              if (this.isSleeping && !this.playerEl.classList.contains('ytp-autohide')) {
                this.wakeFromSleep();
              }
              this.markDirty(18);
              this.ensureLoop();
            }, delays[i]));
          }
          this.markDirty(30);
          this.ensureLoop();
        }
        if (this.captionPointerDragging) {
          this.captionPointerDragging = false;
          this.markDirty(24);
          this.ensureLoop();
        }
        if (this.volSliderDrag) {
          const vd = this.volSliderDrag;
          const sp = this.pillSprings.get(vd.pillEl);
          if (sp) {
            updatePointerPos(e);
            const over = e.clientX > vd.right
              ? (e.clientX - vd.right)
              : (e.clientX < vd.left ? (e.clientX - vd.left) : 0);
            const absOver = Math.abs(over);
            vd.maxOver = Math.max(vd.maxOver, absOver);

            // Phát âm thanh nảy + lắc elastic 3 lần ngay khi kéo chạm kịch trái (0%) hoặc kịch phải (100%)
            if (e.clientX <= vd.left + 1.5) {
              if (vd.hitSide !== -1) {
                vd.hitSide = -1;
                this.triggerNormalVolumeBounce(-1, false, vd.pillEl);
              }
            } else if (e.clientX >= vd.right - 1.5) {
              if (vd.hitSide !== 1) {
                vd.hitSide = 1;
                this.triggerNormalVolumeBounce(1, true, vd.pillEl);
              }
            } else if (e.clientX > vd.left + 5 && e.clientX < vd.right - 5) {
              vd.hitSide = 0;
            }

            if (absOver > 1) {
              const sign = over > 0 ? 1 : -1;
              const pull = Math.tanh(absOver / 58);
              sp.targetTx = sign * 16 * pull;
              sp.targetTy = 0;
              sp.targetSx = 0.20 * pull;
              sp.targetSy = -0.095 * pull;
              sp.target = 0.98 + 0.04 * pull;
              sp.targetPulse = 0.55 + 0.45 * pull;
              sp.targetGlowX = e.clientX;
              sp.targetGlowY = e.clientY;
            } else {
              sp.targetTx = 0;
              sp.targetTy = 0;
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.target = 0.985;
              sp.targetPulse = 0.35;
            }
            this.markDirty(14);
            this.ensureLoop();
          }
          return;
        }
        if (this.volHold && this.volHold.active && !this.volHold.triggered) {
          const hDist = Math.hypot(e.clientX - this.volHold.startX, e.clientY - this.volHold.startY);
          if (hDist > 16) {
            this.cancelVolumeHold();
          }
        }
        if (this.detachedDrag) {
          this.finishDetachedDrag(e);
          return;
        }
        if (!this.pressedPillEl) return;
        const sp = this.pillSprings.get(this.pressedPillEl);
        if (sp) {
          const isPopupPill =
            this.pressedPillEl.classList.contains('yt-lg-ext-glass-popup') ||
            this.pressedPillEl.classList.contains('ytp-popup') ||
            this.pressedPillEl.classList.contains('ytp-contextmenu');
          const wasDragged = sp.dragDist > 6;
          if (sp.dragDist > 20 || (isPopupPill && wasDragged)) {
            // Chặn click/mouseup/tap sau khi kéo giãn ra ngoài hộp để YouTube không tự đóng menu 3 chấm / Chia sẻ / Lưu vào / Gemini AI!
            this.suppressClickUntil = performance.now() + (isPopupPill ? 280 : 90);
            if (isPopupPill && e && e.type === 'pointerup') {
              e.stopPropagation();
              e.stopImmediatePropagation();
            }
          }
          sp.pressed = false;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          sp.targetDiag = 0;
          sp.targetRx = 0;
          sp.targetRy = 0;
          sp.targetRz = 0;
          sp.targetPulse = 0;
          if (e && e.type === 'pointerup') {
            sp.targetGlowX = e.clientX;
            sp.targetGlowY = e.clientY;
            if (wasDragged) {
              sp.vel += 1.25 * Math.min(1, sp.dragDist / 45);
              playGlassHaptic('snap', 1);
            } else {
              sp.vel = Math.max(sp.vel, 2.65);
              // Give a quick tap enough glow to bloom smoothly even if released in < 60ms
              sp.pulse = Math.max(sp.pulse, 0.62);
            }
          }
        }
        this.pressedPillEl = null;
        this.markDirty(56);
        this.ensureLoop();
      };
      this.onPillClickSuppress = (e) => {
        if (this.suppressClickUntil && performance.now() < this.suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      };
      this.onPillDragStart = (e) => {
        if (this.pressedPillEl || this.detachedDrag || this.isTimelineScrubbing) {
          e.preventDefault();
          return;
        }
        const target = e.target;
        if (
          target &&
          this.playerEl.contains(target) &&
          typeof target.closest === 'function' &&
          target.closest('.ytp-progress-bar-container, .ytp-scrubber-container, .ytp-tooltip, .ytp-fine-scrubbing-container, .ytp-fine-scrubbing-thumbnails, .ytp-fine-scrubbing-scrubber, .ytp-fine-scrubbing-overlay, .ytp-fine-scrubbing-edu')
        ) {
          e.preventDefault();
        }
      };
      document.addEventListener('pointerdown', this.onPillPointerDown, true);
      window.addEventListener('click', this.onPillClickSuppress, true);
      window.addEventListener('mouseup', this.onPillClickSuppress, true);
      window.addEventListener('tap', this.onPillClickSuppress, true);
      document.addEventListener('dragstart', this.onPillDragStart, true);
      window.addEventListener('pointermove', this.onPillPointerMove, { passive: true });
      window.addEventListener('pointerup', this.onPillPointerUp, { capture: true, passive: true });
      window.addEventListener('pointercancel', this.onPillPointerUp, { passive: true });
      window.addEventListener('blur', this.onPillPointerUp, { passive: true });

      // When center Play/Pause + Seek mode is active, disable clicking anywhere on the bare
      // video surface so only the center Liquid Glass buttons trigger Play/Pause/Seek.
      const INTERACTIVE_UI_SELECTOR = [
        '.yt-lg-center-controls',
        '.yt-lg-volboost-panel',
        '.ytp-chrome-bottom',
        '.ytp-chrome-top',
        '.ytp-progress-bar-container',
        '.ytp-scrubber-container',
        '.ytp-tooltip',
        '.ytp-fine-scrubbing-container',
        '.ytp-fine-scrubbing-thumbnails',
        '.ytp-fine-scrubbing-scrubber',
        '.ytp-fine-scrubbing-overlay',
        '.ytp-fine-scrubbing-edu',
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
        if (this.isTimelineScrubbing || performance.now() < this.scrubEndUntil || this.isFineScrubbingActive()) return;

        const target = e.target;
        if (target && typeof target.closest === 'function' && target.closest(INTERACTIVE_UI_SELECTOR)) {
          return;
        }

        // Allow clicking the video background to dismiss an already-open Settings menu, context menu, or Danmaku input
        const activeEl = document.activeElement;
        if (activeEl && activeEl.classList && activeEl.classList.contains('ytdm-input')) {
          activeEl.blur();
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.markDirty(12);
          this.ensureLoop();
          return;
        }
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

      // Keep the Quality submenu open when picking a resolution instead of jumping back to Main Settings & closing!
      this.onQualityItemClick = (e) => {
        if (this.disposed || !currentSettings.enabled || !currentSettings.targets.settingsPopup) return;
        if (e.button !== 0) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        const item = target.closest('.ytp-settings-menu .ytp-menuitem[role="menuitemradio"]');
        if (!item || !this.playerEl.contains(item)) return;
        if (item.getAttribute('aria-disabled') === 'true') return;
        const panel = item.closest('.ytp-panel');
        if (!panel) return;

        const radios = Array.from(panel.querySelectorAll('.ytp-menuitem[role="menuitemradio"]'));
        if (radios.length < 2) return;
        let resCount = 0;
        for (let i = 0; i < radios.length; i++) {
          const lbl = radios[i].querySelector('.ytp-menuitem-label');
          const txt = ((lbl ? lbl.textContent : radios[i].textContent) || '').trim();
          if (/^\s*(144|240|360|480|720|1080|1440|2160|4320)p/i.test(txt)) {
            resCount += 1;
          }
        }
        if (resCount < 2 && !panel.classList.contains('ytp-quality-menu')) return;

        const idx = radios.indexOf(item);
        const labelEl = item.querySelector('.ytp-menuitem-label');
        const label = ((labelEl ? labelEl.textContent : item.textContent) || '').replace(/\s+/g, ' ').trim();
        if (!label) return;

        this.playerEl.dataset.ytLgQReq = JSON.stringify({
          label,
          index: idx,
          total: radios.length
        });
        delete this.playerEl.dataset.ytLgQRes;
        this.playerEl.dispatchEvent(new Event('yt-lg-set-quality', { bubbles: true }));
        const rawRes = this.playerEl.dataset.ytLgQRes;
        delete this.playerEl.dataset.ytLgQReq;
        delete this.playerEl.dataset.ytLgQRes;

        let res = null;
        if (rawRes) {
          try { res = JSON.parse(rawRes); } catch (_err) { res = null; }
        }
        if (!res || !res.handled) return;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // Immediately reflect active checkmark on the selected resolution while keeping the Quality panel open
        for (let i = 0; i < radios.length; i++) {
          radios[i].setAttribute('aria-checked', radios[i] === item ? 'true' : 'false');
        }

        // Sync the Quality preview text inside the Main Settings panel so returning via '<' shows the new choice
        const settingsMenu = panel.closest('.ytp-settings-menu');
        if (settingsMenu) {
          const otherPanels = settingsMenu.querySelectorAll('.ytp-panel');
          for (const op of otherPanels) {
            if (op === panel) continue;
            const rows = op.querySelectorAll('.ytp-menuitem:not([role="menuitemradio"])');
            for (const row of rows) {
              const contentEl = row.querySelector('.ytp-menuitem-content');
              if (!contentEl) continue;
              const curTxt = (contentEl.textContent || '').trim();
              if (/\b(144|240|360|480|720|1080|1440|2160|4320)p/i.test(curTxt)) {
                const span = contentEl.querySelector('span') || contentEl;
                span.textContent = label;
                break;
              }
            }
          }
        }

        this.markDirty(24);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('click', this.onQualityItemClick, true);

      // Intercept Fullscreen "More Videos" (^) button to open centered vertical Liquid Glass modal with Droplet Morph!
      this.moreVideosPanel = null;
      this.onMoreVideosClick = (e) => {
        if (this.disposed || !currentSettings.enabled) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        const isFs = Boolean(document.fullscreenElement || this.playerEl.classList.contains('ytp-fullscreen'));
        if (!isFs) return;
        const expandBtn = target.closest('.ytp-fullscreen-grid-expand-button, .ytp-fullscreen-grid-button');
        if (expandBtn && this.playerEl.contains(expandBtn)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.toggleMoreVideosModal(expandBtn);
          return;
        }
        // Ghi nhận toạ độ nút vừa bấm trong thanh Tương tác Fullscreen (Share / Ask Gemini / ...) để giọt kính bung từ đúng nút đó!
        const qaBtn = target.closest('.ytp-fullscreen-quick-actions button, .ytp-fullscreen-quick-actions [role="button"], .ytp-quick-actions-bar button, .ytp-quick-actions-bar [role="button"]');
        if (qaBtn && this.playerEl.contains(qaBtn)) {
          const qr = qaBtn.getBoundingClientRect();
          if (qr.width >= 10 && qr.height >= 10) {
            this.lastQuickActionOrigin = {
              left: qr.left,
              top: qr.top,
              width: qr.width,
              height: qr.height,
              ts: performance.now()
            };
          }
          this.wakeFromSleep();
          this.markDirty(48);
          this.ensureLoop();
        }
        if (this.moreVideosPanel && this.moreVideosPanel.isConnected && !this.moreVideosPanel.contains(target)) {
          // Chặn click xuyên xuống video để đóng hộp Video khác không làm phát/tạm dừng video!
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeMoreVideosModal(false);
        }
      };
      this.playerEl.addEventListener('click', this.onMoreVideosClick, true);

      // Chặn cuộn chuột xuống trong Fullscreen để mở lưới video mặc định của YouTube
      // ĐỒNG THỜI truyền xung lực lò xo nẩy dọc (overscroll) lên toàn bộ hộp kính khi lăn chuột!
      this.onFullscreenWheel = (e) => {
        if (this.disposed || !currentSettings.enabled) return;
        const isFs = Boolean(document.fullscreenElement || this.playerEl.classList.contains('ytp-fullscreen'));
        if (!isFs) return;
        const t = e.target;
        const dy = e.deltaY || 0;

        // 1. Nếu đang lăn chuột trong popup đang mở (Settings / More Videos / Replies / Gemini AI / Share / Overflow):
        const settingsEl = this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
        const openPopup =
          (settingsEl && settingsEl.style.display !== 'none' && t && settingsEl.contains(t))
            ? settingsEl
            : (this.activeContextEl && this.activeContextEl.isConnected && t && this.activeContextEl.contains(t) ? this.activeContextEl : null);

        if (openPopup) {
          // Tìm vùng cuộn dọc thật bên trong popup
          let scroller = null;
          let cur = t;
          while (cur && cur !== openPopup.parentElement) {
            if (cur.scrollHeight > cur.clientHeight + 2) {
              const oy = window.getComputedStyle(cur).overflowY;
              if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
                scroller = cur;
                break;
              }
            }
            if (cur === openPopup) break;
            cur = cur.parentElement;
          }
          const dir = dy > 0 ? 1 : -1;
          if (scroller) {
            const atTop = scroller.scrollTop <= 2;
            const atBottom = (scroller.scrollTop + scroller.clientHeight) >= (scroller.scrollHeight - 2);
            if ((dir < 0 && !atTop) || (dir > 0 && !atBottom)) {
              // Cho phép cuộn mượt bên trong popup nhưng chặn lọt ra YouTube fullscreen grid!
              e.stopPropagation();
              e.stopImmediatePropagation();
              return;
            }
          }
          // Đã kịch đầu/đáy hoặc popup không cuộn được -> chạy hiệu ứng nẩy lò xo overscroll cho popup!
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const sp = this.getOrCreateSpring(openPopup);
          const pushDir = -dir;
          const mag = Math.min(1.5, Math.max(0.45, Math.abs(dy) / 85));
          sp.vty = Math.max(-360, Math.min(360, sp.vty + pushDir * 135 * mag));
          sp.ty = Math.max(-24, Math.min(24, sp.ty + pushDir * 4.5 * mag));
          sp.vsy = Math.min(1.6, sp.vsy + 0.42 * mag);
          sp.sy = Math.min(0.11, sp.sy + 0.018 * mag);
          sp.vsx = Math.max(-0.9, sp.vsx - 0.16 * mag);
          sp.sx = Math.max(-0.05, sp.sx - 0.007 * mag);
          sp.vrx = Math.max(-160, Math.min(160, sp.vrx - pushDir * 48 * mag));
          playGlassHaptic('overscroll', pushDir);
          if (this.isSleeping) this.wakeFromSleep();
          this.markDirty(36);
          this.ensureLoop();
          return;
        }

        // 2. Đang lăn chuột trên màn hình Fullscreen: chặn lưới video mặc định + đẩy lò xo nẩy dọc toàn bộ các hộp kính!
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!dy) return;
        const pushDir = dy > 0 ? -1 : 1;
        const mag = Math.min(1.35, Math.max(0.42, Math.abs(dy) / 90));
        const pillNodes = this.playerEl.querySelectorAll('[data-yt-lg-pill="1"], .yt-lg-center-btn');
        for (let i = 0; i < pillNodes.length; i++) {
          const el = pillNodes[i];
          if (!el || !el.isConnected) continue;
          const sp = this.getOrCreateSpring(el);
          if (sp.pressed || sp.detached) continue;
          sp.vty = Math.max(-280, Math.min(280, sp.vty + pushDir * 115 * mag));
          sp.ty = Math.max(-18, Math.min(18, sp.ty + pushDir * 3.6 * mag));
          sp.vsy = Math.min(1.2, sp.vsy + 0.28 * mag);
          sp.vsx = Math.max(-0.7, sp.vsx - 0.12 * mag);
        }
        playGlassHaptic('overscroll', pushDir);
        if (this.isSleeping) this.wakeFromSleep();
        this.markDirty(32);
        this.ensureLoop();
      };
      window.addEventListener('wheel', this.onFullscreenWheel, { capture: true, passive: false });

      this.onMoreVideosKeyDown = (e) => {
        if (this.disposed || !currentSettings.enabled) return;
        const isFs = Boolean(document.fullscreenElement || this.playerEl.classList.contains('ytp-fullscreen'));
        if (e.key === 'Escape' && this.moreVideosPanel && this.moreVideosPanel.isConnected) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeMoreVideosModal(false);
          return;
        }
        if (!isFs) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
        if (e.code === 'KeyV') {
          const expandBtn = this.playerEl.querySelector('.ytp-fullscreen-grid-expand-button, .ytp-fullscreen-grid-button');
          if (expandBtn) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            this.toggleMoreVideosModal(expandBtn);
          }
        }
      };
      document.addEventListener('keydown', this.onMoreVideosKeyDown, true);

      // Fix YouTube's notorious bug where right-clicking the video randomly opens Chrome's native video menu
      // instead of YouTube's custom .ytp-contextmenu (still allows native Chrome menu on 2nd right-click or Shift+Right-Click!)
      this._synthesizingCtx = false;
      this.onContextMenuOpen = (e) => {
        if (!this._synthesizingCtx && e && !e.shiftKey && !e.defaultPrevented) {
          const tgt = e.target;
          const inInput = tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable);
          const inDanmaku = tgt && typeof tgt.closest === 'function' && tgt.closest('.ytdm-item, .ytdm-ctx-menu, .ytdm-replies-panel');
          const inControls = tgt && typeof tgt.closest === 'function' && tgt.closest('.ytp-chrome-bottom, .ytp-popup');
          const nativeCtxOpen = Array.from(document.querySelectorAll('.ytp-popup.ytp-contextmenu, .ytp-contextmenu'))
            .some((el) => !el.classList.contains('ytdm-replies-panel') && !el.classList.contains('ytdm-ctx-menu') && el.style.display !== 'none' && el.offsetWidth > 30);

          if (!inInput && !inDanmaku && !inControls && !nativeCtxOpen) {
            e.preventDefault();
            const vidEl = this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
            const vidBox = this.playerEl.querySelector('.html5-video-container');
            const dispatchTarget = (vidEl && vidEl !== tgt) ? vidEl : (vidBox && vidBox !== tgt ? vidBox : null);
            if (dispatchTarget) {
              this._synthesizingCtx = true;
              try {
                dispatchTarget.dispatchEvent(new MouseEvent('contextmenu', {
                  bubbles: true,
                  cancelable: true,
                  view: window,
                  button: 2,
                  buttons: 2,
                  clientX: e.clientX,
                  clientY: e.clientY,
                  screenX: e.screenX,
                  screenY: e.screenY
                }));
              } catch (_err) { /* ignore */ }
              this._synthesizingCtx = false;
            }
          }
        }

        this.wakeFromSleep();
        this.markDirty(36);
        queueMicrotask(() => {
          if (!this.disposed && currentSettings.enabled) this.renderFrame(true);
        });
        this.ensureLoop();
      };
      this.onContextClickCapture = (e) => {
        if (!e) return;
        this.lastContextClick = {
          x: e.clientX,
          y: e.clientY,
          ts: performance.now()
        };
      };
      this.playerEl.addEventListener('contextmenu', this.onContextClickCapture, true);
      this.playerEl.addEventListener('contextmenu', this.onContextMenuOpen, { passive: false });

      // Combo synergy with YouTube Danmaku: luminous liquid shockwave sweeps across bar & pushes EVERY individual icon outward!
      this.onDanmakuLaunch = (e) => {
        if (this.disposed || !currentSettings.enabled) return;
        this.wakeFromSleep();
        const d = (e && e.detail) || {};
        const pRect = this.playerEl.getBoundingClientRect();
        const originX = Number.isFinite(d.x) ? d.x : (pRect.left + pRect.width * 0.55);
        const originY = Number.isFinite(d.y) ? d.y : (pRect.bottom - 28);
        const maxRadius = Math.max(540, pRect.width * 0.85);
        const hitPills = new Set();
        const hitIcons = new Set();
        const icons = this.collectShockwaveIcons();
        this.danmakuRipple = {
          x: originX,
          y: originY,
          startMs: performance.now(),
          duration: 1550,
          maxRadius,
          hitPills,
          hitIcons,
          icons,
          tint: d.virtual ? [0.68, 0.92, 1.0] : [0.92, 0.97, 1.0]
        };
        // Immediate sympathetic spring kick on the composer's right-controls pill
        const rc = this.chromeControls && this.chromeControls.querySelector('.ytp-right-controls');
        if (rc) {
          hitPills.add(rc);
          const sp = this.getOrCreateSpring(rc);
          if (!sp.pressed) {
            sp.vel = Math.max(sp.vel, 1.45);
            sp.vty -= 34;
            sp.vsx += 0.55;
          }
        }
        this.markDirty(105);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('yt-danmaku-launch', this.onDanmakuLaunch, { passive: true });

      // Smooth elastic push/rebound sync when KiraDan toggles its comment composer bar ON/OFF
      this.onDanmakuToggle = (e) => {
        if (this.disposed || !currentSettings.enabled) return;
        const vis = Boolean(e && e.detail && e.detail.visible);
        this.wakeFromSleep();
        this.danmakuToggleAnimUntil = performance.now() + 400;
        this.layoutDirty = true;
        this.cachedSnapshot = null;
        const toggleBtn = this.chromeControls && this.chromeControls.querySelector('.ytdm-toggle');
        const pillHost = toggleBtn
          ? (toggleBtn.closest('[data-yt-lg-pill="1"]') || toggleBtn.closest('.ytp-right-controls-left') || toggleBtn.closest('.ytp-right-controls'))
          : null;
        if (pillHost) {
          const sp = this.getOrCreateSpring(pillHost);
          if (!sp.pressed) {
            if (vis) {
              sp.vel = Math.max(sp.vel, 1.35);
              sp.vsx += 0.32;
              sp.vsy -= 0.14;
              sp.vtx -= 38;
            } else {
              sp.vel = Math.max(sp.vel, 1.55);
              sp.vsx -= 0.36;
              sp.vsy += 0.18;
              sp.vtx += 46;
            }
          }
        }
        this.markDirty(48);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('yt-danmaku-toggle', this.onDanmakuToggle, { passive: true });
      this.onDanmakuRepliesChange = (ev) => {
        if (this.isSleeping) this.wakeFromSleep();
        const d = ev && ev.detail;
        if (d && d.originRect && Number.isFinite(d.originRect.left)) {
          this.pendingRepliesOriginRect = {
            left: d.originRect.left,
            top: d.originRect.top,
            width: d.originRect.width,
            height: d.originRect.height,
            ts: Number(d.originRect.ts) || performance.now()
          };
        }
        if (d && d.originPoint && Number.isFinite(d.originPoint.x)) {
          this.lastContextClick = {
            x: d.originPoint.x,
            y: d.originPoint.y,
            ts: performance.now()
          };
        }
        this.layoutDirty = true;
        this.markDirty(48);
        if (d && d.open) {
          queueMicrotask(() => {
            if (!this.disposed && currentSettings.enabled) this.renderFrame(true);
          });
        }
        this.ensureLoop();
      };
      this.onDanmakuRepliesBump = (ev) => {
        if (this.isSleeping) this.wakeFromSleep();
        const el = this.activeContextEl;
        if (this.contextLiquidMorph && (!el || this.contextLiquidMorph.el === el)) {
          this.cleanupLiquidOpenMorph(this.contextLiquidMorph);
          this.contextLiquidMorph = null;
          this.lastContextGeometrySig = '';
        }
        if (el && el.classList && el.classList.contains('ytdm-replies-panel')) {
          const sp = this.getOrCreateSpring(el);
          sp.popIn = true;
          sp.vel += 1.45;
          sp.vsx -= 0.16;
          sp.vsy += 0.34;
          sp.vty += 22;
        } else if (el && el.classList && el.classList.contains('ytdm-ctx-menu')) {
          const dir = (ev && ev.detail && Number(ev.detail.dir)) || 0;
          const expandDir = (ev && ev.detail && Number(ev.detail.expandDir)) || 0;
          const sp = this.getOrCreateSpring(el);
          sp.popIn = true;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          sp.targetDiag = 0;
          sp.targetRx = 0;
          sp.targetRy = 0;
          sp.vel = Math.max(sp.vel, 0.85);
          if (dir) {
            playGlassHaptic('slide', dir);
            // Đẩy nẩy đàn hồi theo đúng hướng trượt (dir = +1: trượt sang trái vào Dịch; dir = -1: trượt sang phải quay lại)
            const push = -dir;
            sp.tx = Math.max(-22, Math.min(22, sp.tx + push * 9));
            sp.vtx = Math.max(-280, Math.min(280, sp.vtx + push * 210));
            sp.sx = Math.max(-0.12, Math.min(0.14, sp.sx + 0.045));
            sp.vsx = Math.max(-1.6, Math.min(1.6, sp.vsx + 0.95));
            sp.sy = Math.max(-0.10, Math.min(0.12, sp.sy - 0.025));
            sp.vsy = Math.max(-1.4, Math.min(1.4, sp.vsy - 0.55));
            if (currentSettings.tilt3d) {
              sp.ry = Math.max(-14, Math.min(14, sp.ry + push * 7.5));
              sp.vry = Math.max(-160, Math.min(160, sp.vry + push * 95));
            }
          }
          if (expandDir) {
            // Mở rộng / thu gọn chiều cao hộp khi dịch xong có độ nẩy giãn dọc đàn hồi
            sp.sy = Math.max(-0.12, Math.min(0.14, sp.sy + expandDir * 0.045));
            sp.vsy = Math.max(-2.2, Math.min(2.2, sp.vsy + expandDir * 1.15));
            sp.sx = Math.max(-0.10, Math.min(0.10, sp.sx - expandDir * 0.022));
            sp.vsx = Math.max(-1.4, Math.min(1.4, sp.vsx - expandDir * 0.45));
            sp.vty = Math.max(-160, Math.min(160, sp.vty + expandDir * 68));
            if (currentSettings.tilt3d) {
              sp.vrx = Math.max(-140, Math.min(140, sp.vrx + expandDir * 55));
            }
          }
          if (!dir && !expandDir) {
            sp.vsx += 0.28;
            sp.vsy += 0.34;
          }
          this.markDirty(58);
        }
        this.layoutDirty = true;
        this.markDirty(48);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('yt-danmaku-replies-change', this.onDanmakuRepliesChange, { passive: true });
      this.playerEl.addEventListener('yt-danmaku-replies-bump', this.onDanmakuRepliesBump, { passive: true });
      this.onDanmakuToastChange = () => {
        if (this.isSleeping) this.wakeFromSleep();
        this.layoutDirty = true;
        this.markDirty(26);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('yt-danmaku-toast-change', this.onDanmakuToastChange, { passive: true });
      this.onDanmakuPinnedChange = () => {
        if (this.isSleeping) this.wakeFromSleep();
        this.layoutDirty = true;
        this.markDirty(36);
        this.ensureLoop();
      };
      this.playerEl.addEventListener('yt-danmaku-pinned-change', this.onDanmakuPinnedChange, { passive: true });

      // Lắng nghe phím M (tắt/bật tiếng) → lắc elastic 3 lần + sáng viền nút Volume (không scale đẩy nẩy),
      // phím Space / K → dí giữ nút Play/Pause (ép lún + sáng viền suốt lúc giữ, thả ra bật nẩy),
      // và phím tua ArrowLeft/ArrowRight/J/L → kéo giãn hộp thời gian + hướng sáng viền theo chiều tua tiến/lùi!
      this.heldPlayKey = null;
      this.heldMuteKey = null;
      this.heldSeekKey = null;
      this.heldShortcutKeys = new Map();
      this.seekPulseReleaseTimer = 0;
      this.lastSeekEffectMs = 0;
      this.pressShortcutButton = (keyId, targetBtnEl, hapticKind = 'tap', hapticDir = 1) => {
        if (this.disposed || !currentSettings.enabled || !targetBtnEl || !targetBtnEl.isConnected) return false;
        const pillEl = targetBtnEl.closest('[data-yt-lg-pill="1"]') || targetBtnEl;
        if (!pillEl || !pillEl.isConnected) return false;
        const br = targetBtnEl.getBoundingClientRect();
        if (br.width < 6 || br.height < 6) return false;
        if (this.isSleeping) this.wakeFromSleep();
        if (hapticKind) playGlassHaptic(hapticKind, hapticDir);
        const cx = br.left + br.width * 0.5;
        const cy = br.top + br.height * 0.5;
        const sp = this.getOrCreateSpring(pillEl);
        sp.pressed = true;
        sp.popIn = false;
        sp.unlock = false;
        sp.detached = false;
        sp.delay = 0;
        sp.glowX = cx;
        sp.glowY = cy;
        sp.targetGlowX = cx;
        sp.targetGlowY = cy;
        sp.target = 0.935;
        sp.vel = Math.min(sp.vel, -1.25);
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetDiag = 0;
        sp.targetRx = 0;
        sp.targetRy = 0;
        sp.targetRz = 0;
        sp.pulse = Math.max(sp.pulse, 0.68);
        sp.targetPulse = 0.94;
        this.heldShortcutKeys.set(keyId, { pillEl });
        this.markDirty(64);
        this.ensureLoop();
        return true;
      };
      this.releaseShortcutButton = (keyId) => {
        const held = this.heldShortcutKeys.get(keyId);
        if (!held) return;
        this.heldShortcutKeys.delete(keyId);
        if (this.disposed || !held.pillEl || !held.pillEl.isConnected) return;
        const sp = this.getOrCreateSpring(held.pillEl);
        sp.pressed = false;
        sp.target = 1.0;
        sp.vel = Math.max(sp.vel, 2.75);
        sp.pulse = Math.max(sp.pulse, 0.72);
        sp.targetPulse = 0;
        this.markDirty(64);
        this.ensureLoop();
      };
      this.getTimePillEl = () => (
        this.chromeControls && (
          this.chromeControls.querySelector('.ytp-time-display .ytp-time-wrapper[data-yt-lg-pill="1"]') ||
          this.chromeControls.querySelector('.ytp-time-display[data-yt-lg-pill="1"]') ||
          this.chromeControls.querySelector('.ytp-time-display .ytp-time-wrapper') ||
          this.chromeControls.querySelector('.ytp-time-display')
        )
      );
      this.getActivePlayButtonEl = () => {
        const useCenter = Boolean(
          this.centerPlayBtn &&
          this.centerPlayBtn.isConnected &&
          currentSettings.playButtonPosition === 'center' &&
          !this.isMiniplayerActive()
        );
        return useCenter
          ? this.centerPlayBtn
          : (this.chromeControls && this.chromeControls.querySelector('.ytp-play-button'));
      };
      this.releaseHeldPlayKey = () => {
        if (!this.heldPlayKey) return;
        const held = this.heldPlayKey;
        this.heldPlayKey = null;
        if (this.disposed || !held.btnEl || !held.btnEl.isConnected) return;
        const sp = this.getOrCreateSpring(held.btnEl);
        sp.pressed = false;
        sp.target = 1.0;
        sp.vel = Math.max(sp.vel, 2.75);
        sp.pulse = Math.max(sp.pulse, 0.68);
        sp.targetPulse = 0;
        playGlassHaptic('play-release', 1);
        this.markDirty(64);
        this.ensureLoop();
      };
      this.releaseHeldMuteKey = () => {
        if (!this.heldMuteKey) return;
        const held = this.heldMuteKey;
        this.heldMuteKey = null;
        if (this.disposed || !held.btnEl || !held.btnEl.isConnected) return;
        const sp = this.getOrCreateSpring(held.btnEl);
        sp.pulse = Math.max(sp.pulse, 0.64);
        sp.targetPulse = 0;
        this.markDirty(48);
        this.ensureLoop();
      };
      this.releaseHeldSeekKey = (immediate = false) => {
        if (!this.heldSeekKey) return;
        const held = this.heldSeekKey;
        this.heldSeekKey = null;
        const doRelease = () => {
          this.seekPulseReleaseTimer = 0;
          if (this.disposed || this.heldSeekKey) return;
          if (!held.btnEl || !held.btnEl.isConnected) return;
          const sp = this.getOrCreateSpring(held.btnEl);
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          sp.target = 1.0;
          sp.pulse = Math.max(sp.pulse, 0.85);
          sp.targetPulse = 0;
          this.markDirty(64);
          this.ensureLoop();
        };
        if (this.seekPulseReleaseTimer) {
          clearTimeout(this.seekPulseReleaseTimer);
          this.seekPulseReleaseTimer = 0;
        }
        const elapsed = performance.now() - (this.lastSeekEffectMs || 0);
        const minHoldMs = immediate ? 0 : Math.max(0, 125 - elapsed);
        if (minHoldMs > 8) {
          this.seekPulseReleaseTimer = setTimeout(doRelease, minHoldMs);
        } else {
          doRelease();
        }
      };
      this.triggerTimePillSeekEffect = (dir, strength = 1.0, isHold = false, isRepeat = false, keyCode = '') => {
        if (this.disposed || !currentSettings.enabled) return;
        const timePill = this.getTimePillEl();
        if (!timePill || !timePill.isConnected) return;
        const tr = timePill.getBoundingClientRect();
        if (tr.width < 12 || tr.height < 6) return;

        if (this.isSleeping) this.wakeFromSleep();
        const glowX = dir > 0 ? (tr.right - 2) : (tr.left + 2);
        const glowY = tr.top + tr.height * 0.5;
        const sp = this.getOrCreateSpring(timePill);
        sp.popIn = false;
        sp.unlock = false;
        sp.detached = false;
        sp.delay = 0;
        sp.glowX = glowX;
        sp.glowY = glowY;
        sp.targetGlowX = glowX;
        sp.targetGlowY = glowY;
        sp.targetTx = dir * 11.5 * strength;
        sp.targetTy = 0;
        sp.targetSx = 0.15 * strength;
        sp.targetSy = -0.07 * strength;
        sp.target = 1.032;
        sp.vtx += dir * (isRepeat ? 40 : 72) * strength;
        sp.vsx += (isRepeat ? 0.35 : 0.68) * strength;
        // Giữ ánh sáng viền ở mức tối đa 1.0 ngay lập tức để mỗi cú bấm tua luôn bừng sáng rõ rệt!
        sp.pulse = 1.0;
        sp.targetPulse = 1.0;
        this.lastSeekEffectMs = performance.now();
        this.markDirty(72);
        this.ensureLoop();

        if (this.seekPulseReleaseTimer) {
          clearTimeout(this.seekPulseReleaseTimer);
          this.seekPulseReleaseTimer = 0;
        }
        if (isHold) {
          this.heldSeekKey = { code: keyCode, btnEl: timePill, dir };
        } else {
          this.heldSeekKey = { code: '', btnEl: timePill, dir };
          this.seekPulseReleaseTimer = setTimeout(() => {
            this.releaseHeldSeekKey(true);
          }, 135);
        }
      };
      this.releaseAllHeldKeys = () => {
        this.releaseHeldPlayKey();
        this.releaseHeldMuteKey();
        this.releaseHeldSeekKey();
        for (const keyId of Array.from(this.heldShortcutKeys.keys())) {
          this.releaseShortcutButton(keyId);
        }
      };
      this.onMuteKeyDown = (e) => {
        if (!currentSettings.enabled || !e || e.ctrlKey || e.altKey || e.metaKey) return;
        const tgt = e.target;
        if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable)) return;
        const keyLower = String(e.key || '').toLowerCase();
        const isMuteKey = !e.shiftKey && keyLower === 'm';
        const isSpaceKey = !e.shiftKey && (e.code === 'Space' || e.key === ' ');
        const isKKey = !e.shiftKey && keyLower === 'k';
        const isCaptionKey = !e.shiftKey && keyLower === 'c';
        const isTheaterKey = !e.shiftKey && keyLower === 't';
        const isFullKey = !e.shiftKey && keyLower === 'f';
        const isToggleShortcut = isCaptionKey || isTheaterKey || isFullKey;
        const isSeekBack = !e.shiftKey && (e.code === 'ArrowLeft' || e.key === 'ArrowLeft' || keyLower === 'j');
        const isSeekFwd = !e.shiftKey && (e.code === 'ArrowRight' || e.key === 'ArrowRight' || keyLower === 'l');
        const isSeekKey = isSeekBack || isSeekFwd;

        if (e.repeat) {
          // Chặn YouTube tự lặp play/pause, mute, phụ đề, rạp chiếu, toàn màn hình khi người dùng đang dí giữ phím
          if (isKKey && this.heldPlayKey && this.heldPlayKey.key === 'k') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            return;
          }
          if (isMuteKey && this.heldMuteKey) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            return;
          }
          if (isToggleShortcut && this.heldShortcutKeys.has(keyLower)) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            return;
          }
          if (!isSeekKey) return;
        }
        if (!isMuteKey && !isSpaceKey && !isKKey && !isSeekKey && !isToggleShortcut) return;

        const video = this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
        if (!video) return;

        if (isMuteKey) {
          // Sáng viền nút Volume khi nhấn/giữ M (giữ nguyên scale, không đẩy nẩy vì đã có lắc elastic 3 lần riêng)
          const volArea = this.chromeControls && this.chromeControls.querySelector('.ytp-volume-area');
          const volPill = volArea ? (volArea.closest('[data-yt-lg-pill="1"]') || volArea) : null;
          if (volPill && volPill.isConnected) {
            const vr = volPill.getBoundingClientRect();
            if (vr.width >= 6 && vr.height >= 6) {
              if (this.isSleeping) this.wakeFromSleep();
              const sp = this.getOrCreateSpring(volPill);
              const cx = vr.left + vr.width * 0.5;
              const cy = vr.top + vr.height * 0.5;
              sp.glowX = cx;
              sp.glowY = cy;
              sp.targetGlowX = cx;
              sp.targetGlowY = cy;
              sp.pulse = Math.max(sp.pulse, 0.58);
              sp.targetPulse = 0.88;
              this.heldMuteKey = { btnEl: volPill };
              this.markDirty(48);
              this.ensureLoop();
            }
          }
          const prevMuted = Boolean(video.muted);
          window.requestAnimationFrame(() => {
            if (this.disposed || !currentSettings.enabled) return;
            const nowMuted = Boolean(video.muted);
            // Nếu YouTube đổi trạng thái mute (hoặc đang ở 0%/tắt tiếng) → lắc elastic 3 lần + phát SFX tương ứng
            if (nowMuted !== prevMuted || nowMuted) {
              this.triggerNormalVolumeBounce(nowMuted ? -1 : 1, !nowMuted);
            }
          });
          return;
        }

        const pr = this.playerEl.getBoundingClientRect();
        if (pr.width < 100 || pr.bottom <= 0 || pr.top >= window.innerHeight) return;

        if (isToggleShortcut) {
          // Phím C (Phụ đề), T (Rạp chiếu), F (Toàn màn hình): dí lún + sáng viền đúng vị trí nút đang bấm!
          const sel = isCaptionKey
            ? '.ytp-subtitles-button'
            : (isTheaterKey ? '.ytp-size-button' : '.ytp-fullscreen-button');
          const btnEl = this.chromeControls && this.chromeControls.querySelector(sel);
          if (btnEl && btnEl.isConnected) {
            const hapKind = isCaptionKey ? 'toggle' : 'tap';
            const hapDir = isCaptionKey
              ? (btnEl.getAttribute('aria-pressed') === 'true' ? -1 : 1)
              : 1;
            this.pressShortcutButton(keyLower, btnEl, hapKind, hapDir);
          }
          return;
        }

        if (isSeekKey) {
          // Kéo giãn hộp thời gian + hướng sáng viền VÀ dí sáng luôn nút tua lùi/tiến ở giữa video!
          const dir = isSeekFwd ? 1 : -1;
          const isJL = keyLower === 'j' || keyLower === 'l';
          const strength = isJL ? 1.18 : 1.0;
          if (!e.repeat) playGlassHaptic('seek', dir);
          this.triggerTimePillSeekEffect(dir, strength, true, e.repeat, e.code || keyLower);
          const centerBtn = dir < 0 ? this.centerBackBtn : this.centerFwdBtn;
          if (centerBtn && centerBtn.isConnected && currentSettings.playButtonPosition === 'center' && !this.isMiniplayerActive()) {
            this.pressShortcutButton(dir < 0 ? 'seek-back' : 'seek-fwd', centerBtn, null, dir);
            const animCls = dir < 0 ? 'yt-lg-pulse-back' : 'yt-lg-pulse-fwd';
            centerBtn.classList.remove(animCls);
            void centerBtn.offsetWidth;
            centerBtn.classList.add(animCls);
          }
          return;
        }

        // Bỏ qua Space nếu đang focus nút/link ngoài player
        if (isSpaceKey && tgt && !this.playerEl.contains(tgt) && (tgt.tagName === 'BUTTON' || tgt.tagName === 'A')) return;

        const playBtn = this.getActivePlayButtonEl();
        if (!playBtn || !playBtn.isConnected) return;
        const cr = playBtn.getBoundingClientRect();
        if (cr.width < 6 || cr.height < 6) return;

        if (this.isSleeping) this.wakeFromSleep();
        playGlassHaptic('tap', 1);
        const cx = cr.left + cr.width * 0.5;
        const cy = cr.top + cr.height * 0.5;
        const sp = this.getOrCreateSpring(playBtn);
        sp.pressed = true;
        sp.popIn = false;
        sp.unlock = false;
        sp.detached = false;
        sp.delay = 0;
        sp.glowX = cx;
        sp.glowY = cy;
        sp.targetGlowX = cx;
        sp.targetGlowY = cy;
        sp.target = 0.935;
        sp.vel = Math.min(sp.vel, -1.2);
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetDiag = 0;
        sp.targetRx = 0;
        sp.targetRy = 0;
        sp.targetRz = 0;
        sp.targetPulse = 0.88;
        this.heldPlayKey = { key: isSpaceKey ? 'space' : 'k', btnEl: playBtn };
        this.markDirty(64);
        this.ensureLoop();
      };
      this.onPlaySpaceKeyUp = (e) => {
        if (!e) return;
        const keyLower = String(e.key || '').toLowerCase();
        if (this.heldPlayKey) {
          const isSpace = e.code === 'Space' || e.key === ' ';
          const isK = keyLower === 'k';
          if ((this.heldPlayKey.key === 'space' && isSpace) || (this.heldPlayKey.key === 'k' && isK)) {
            this.releaseHeldPlayKey();
          }
        }
        if (this.heldMuteKey && keyLower === 'm') {
          this.releaseHeldMuteKey();
        }
        if (this.heldShortcutKeys.has(keyLower)) {
          this.releaseShortcutButton(keyLower);
        }
        if (this.heldSeekKey || this.heldShortcutKeys.has('seek-back') || this.heldShortcutKeys.has('seek-fwd')) {
          const isBack = e.code === 'ArrowLeft' || e.key === 'ArrowLeft' || keyLower === 'j';
          const isFwd = e.code === 'ArrowRight' || e.key === 'ArrowRight' || keyLower === 'l';
          if (isBack) this.releaseShortcutButton('seek-back');
          if (isFwd) this.releaseShortcutButton('seek-fwd');
          if ((isBack || isFwd) && this.heldSeekKey && (this.heldSeekKey.code === (e.code || keyLower))) {
            this.releaseHeldSeekKey();
          }
        }
      };
      document.addEventListener('keydown', this.onMuteKeyDown, true);
      document.addEventListener('keyup', this.onPlaySpaceKeyUp, true);
      window.addEventListener('blur', this.releaseAllHeldKeys);

      // Overscroll rubber-band stretch khi lăn chuột kịch đầu/đáy (hoặc spam lăn) trên Settings, Context Menu & hộp phản hồi KiraDan
      this.onPopupWheel = (e) => {
        if (!currentSettings.enabled || !currentSettings.targets.settingsPopup) return;
        if (!e || !e.deltaY || !e.target) return;

        let popupEl = null;
        const settingsEl = this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
        if (settingsEl && settingsEl.style.display !== 'none' && settingsEl.contains(e.target)) {
          popupEl = settingsEl;
        } else if (
          this.activeContextEl &&
          this.activeContextEl.isConnected &&
          this.activeContextEl.style.display !== 'none' &&
          this.activeContextEl.contains(e.target)
        ) {
          popupEl = this.activeContextEl;
        }
        if (!popupEl) return;

        // Tìm vùng có thể cuộn dọc bên trong popup; chỉ kéo giãn khi đã kịch trần/kịch đáy (hoặc popup không cuộn được)
        let scrollEl = null;
        let cur = e.target;
        while (cur && cur !== popupEl.parentElement) {
          if (cur.scrollHeight > cur.clientHeight + 2) {
            const oy = window.getComputedStyle(cur).overflowY;
            if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
              scrollEl = cur;
              break;
            }
          }
          if (cur === popupEl) break;
          cur = cur.parentElement;
        }

        const dir = e.deltaY > 0 ? 1 : -1;
        if (scrollEl) {
          const atTop = scrollEl.scrollTop <= 2;
          const atBottom = (scrollEl.scrollTop + scrollEl.clientHeight) >= (scrollEl.scrollHeight - 2);
          if ((dir < 0 && !atTop) || (dir > 0 && !atBottom)) return;
        }

        // Chặn cuộn trang web bên dưới khi đang lăn kịch đầu/đáy hoặc lăn trong khối hộp không có thanh cuộn
        e.preventDefault();

        const sp = this.getOrCreateSpring(popupEl);
        const pushDir = -dir; // Lăn xuống hết cỡ → đẩy giãn lên trên; lăn lên hết cỡ → đẩy giãn xuống dưới
        const mag = Math.min(1.5, Math.max(0.45, Math.abs(e.deltaY) / 85));
        sp.vty = Math.max(-360, Math.min(360, sp.vty + pushDir * 135 * mag));
        sp.ty = Math.max(-24, Math.min(24, sp.ty + pushDir * 4.5 * mag));
        sp.vsy = Math.min(1.6, sp.vsy + 0.42 * mag);
        sp.sy = Math.min(0.11, sp.sy + 0.018 * mag);
        sp.vsx = Math.max(-0.9, sp.vsx - 0.16 * mag);
        sp.sx = Math.max(-0.05, sp.sx - 0.007 * mag);
        sp.vrx = Math.max(-160, Math.min(160, sp.vrx - pushDir * 48 * mag));
        playGlassHaptic('overscroll', pushDir);

        if (this.isSleeping) this.wakeFromSleep();
        this.markDirty(36);
        this.ensureLoop();
      };
      document.addEventListener('wheel', this.onPopupWheel, { capture: true, passive: false });

      this.popupChildObserver = new MutationObserver(() => {
        this.ensureSettingsObserver();
        this.ensureCaptionObserver();
        if (this.isSleeping) {
          const capContainer = currentSettings.targets.subtitles && this.playerEl.querySelector('.ytp-caption-window-container');
          const hasCapText = Boolean(capContainer && capContainer.querySelector('.ytp-caption-segment'));
          const openPop = this.getOpenPopups();
          if (!hasCapText && !openPop.settingsEl && !openPop.contextEl) {
            return;
          }
          this.wakeFromSleep();
        }
        this.markDirty(12);
        this.ensureLoop();
      });
      // Observe ONLY direct child additions/removals on playerEl (zero subtree/attribute storm!)
      this.popupChildObserver.observe(this.playerEl, {
        childList: true
      });
      this.ensureSettingsObserver();
      this.ensureCaptionObserver();

      // Fullscreen, Theater/Default mode toggle, & window resize
      this.schedulePlayerSizeResync = (forceOnce = false) => {
        for (const tid of this.fsResyncTimers) window.clearTimeout(tid);
        this.fsResyncTimers = [];
        let forcedDone = !forceOnce;
        const checkAndResync = (allowForce) => {
          if (this.disposed || !this.playerEl || !this.playerEl.isConnected) return;
          const pr = this.playerEl.getBoundingClientRect();
          const br = this.chromeBottom ? this.chromeBottom.getBoundingClientRect() : null;
          // Compare #movie_player against its true outer watch-flexy host (#full-bleed-container / #primary-inner / #player)
          const flexy = document.querySelector('ytd-watch-flexy');
          const isTheater = Boolean(flexy && flexy.hasAttribute('theater'));
          const isFs = Boolean(
            document.fullscreenElement ||
            this.playerEl.classList.contains('ytp-fullscreen') ||
            (flexy && flexy.hasAttribute('fullscreen'))
          );
          const outerEl = isFs
            ? null
            : (isTheater
              ? (document.querySelector('ytd-watch-flexy #full-bleed-container') || this.playerEl.closest('#player-full-bleed-container'))
              : (document.querySelector('ytd-watch-flexy #primary-inner') || this.playerEl.closest('#player')));
          const outerW = isFs
            ? window.innerWidth
            : (outerEl ? outerEl.getBoundingClientRect().width : 0);

          const barMismatch = Boolean(pr.width > 300 && br && br.width > 80 && (pr.width - br.width) > 48);
          const hostMismatch = Boolean(outerW > 360 && pr.width > 120 && (outerW - pr.width) > 48);
          const shouldForce = Boolean(allowForce && !forcedDone);
          if (barMismatch || hostMismatch || shouldForce) {
            if (shouldForce) forcedDone = true;
            this.playerEl.dispatchEvent(new Event('yt-lg-resync-size', { bubbles: true }));
            this.lastGeometrySig = '';
            this.lastPopupGeometrySig = '';
            this.lastCanvasBoxSig = '';
            this.wakeFromSleep();
            this.markDirty(30);
            this.ensureLoop();
          }
        };
        const delays = [40, 140, 300, 560, 900];
        for (let i = 0; i < delays.length; i++) {
          const allowForce = i === 1;
          this.fsResyncTimers.push(window.setTimeout(() => checkAndResync(allowForce), delays[i]));
        }
      };

      this.onWindowResize = (ev) => {
        this.layoutDirty = true;
        this.lastGeometrySig = '';
        this.lastPopupGeometrySig = '';
        this.lastCanvasBoxSig = '';
        if (ev && ev.type === 'fullscreenchange') {
          if (!document.fullscreenElement && this.moreVideosPanel) {
            this.closeMoreVideosModal(true);
          }
          this.schedulePlayerSizeResync(true);
        }
        if (document.hidden) {
          this.enterSleep();
          return;
        }
        if (this.isSleeping && (!ev || ev.type !== 'fullscreenchange')) {
          return;
        }
        if (ev && ev.type === 'fullscreenchange') {
          this.wakeFromSleep();
        }
        this.markDirty(36);
        this.ensureLoop();
      };
      this.onWindowScroll = () => {
        this.layoutDirty = true;
        if (!this.isSleeping) {
          this.markDirty(4);
          if (!this.isVideoSyncLocked()) this.ensureLoop();
        }
      };
      window.addEventListener('resize', this.onWindowResize, { passive: true });
      window.addEventListener('scroll', this.onWindowScroll, { passive: true });
      document.addEventListener('fullscreenchange', this.onWindowResize, { passive: true });
      document.addEventListener('visibilitychange', this.onWindowResize, { passive: true });

      this.ensureFlexyObserver = () => {
        const watchFlexy = document.querySelector('ytd-watch-flexy');
        if (!watchFlexy || this.observedFlexyEl === watchFlexy) return;
        if (this.flexyObserver) this.flexyObserver.disconnect();
        this.observedFlexyEl = watchFlexy;
        this.flexyObserver = new MutationObserver(() => {
          this.schedulePlayerSizeResync(true);
          this.onWindowResize();
        });
        this.flexyObserver.observe(watchFlexy, {
          attributes: true,
          attributeFilter: ['theater', 'fullscreen', 'is-two-columns_']
        });
      };
      this.ensureFlexyObserver();

      this.syncEnabledState();
    }

    syncEnabledState() {
      if (this.disposed) return;
      this.layoutDirty = true;
      this.cachedSnapshot = null;
      if (currentSettings.enabled) {
        this.playerEl.classList.add('yt-lg-active');
        const isClearStyle = currentSettings.glassStyle === 'clear';
        const isBlurStyle = currentSettings.glassStyle === 'blur';
        const skipVideoWebgl = isClearStyle || isBlurStyle;
        this.playerEl.classList.toggle('yt-lg-glass-clear', isClearStyle);
        this.playerEl.classList.toggle('yt-lg-native-blur', isBlurStyle);
        document.documentElement.classList.toggle('yt-lg-native-blur', isBlurStyle);
        if (isBlurStyle) {
          const cssBlurPx = Math.max(2, Math.min(44, (Number(currentSettings.blurRadiusPx) || 8) * 2));
          document.documentElement.style.setProperty('--yt-lg-blur-px', `${cssBlurPx.toFixed(1)}px`);
        }
        if (skipVideoWebgl) {
          this.stopVideoFrameLoop();
          if (this.renderer && typeof this.renderer.releaseVideoResources === 'function') {
            this.renderer.releaseVideoResources();
          }
          if (this.popupRenderer && typeof this.popupRenderer.releaseVideoResources === 'function') {
            this.popupRenderer.releaseVideoResources();
          }
          if (this.contextRenderer && typeof this.contextRenderer.releaseVideoResources === 'function') {
            this.contextRenderer.releaseVideoResources();
          }
        } else if (!this.isSleeping && this.boundVideo) {
          this.startVideoFrameLoop();
        }
        this.playerEl.classList.toggle('yt-lg-popup-glass', Boolean(currentSettings.targets.settingsPopup));
        this.playerEl.classList.toggle('yt-lg-caption-glass', Boolean(currentSettings.targets.subtitles));
        this.playerEl.classList.toggle('yt-lg-pinned', Boolean(currentSettings.pinControlBar));
        const prevLayoutEdit = this.playerEl.classList.contains('yt-lg-layout-edit');
        const nextLayoutEdit = Boolean(currentSettings.layoutEdit);
        this.playerEl.classList.toggle('yt-lg-layout-edit', nextLayoutEdit);
        if (nextLayoutEdit !== prevLayoutEdit) {
          this.triggerLayoutEditWave(nextLayoutEdit);
        }
        if (!currentSettings.layoutEdit && this.detachedDrag) {
          this.cancelDetachedDrag();
        }
        const prevSplit = this.playerEl.classList.contains('yt-lg-split-right');
        const nextSplit = Boolean(currentSettings.targets.rightControls && currentSettings.rightControlsMode === 'split');
        const animateSplitTransition = Boolean(this.hasSyncedSplitMode && prevSplit !== nextSplit);
        let splitBeforeRects = null;
        let splitBeforeBarRect = null;
        if (animateSplitTransition && this.chromeControls) {
          splitBeforeRects = new Map();
          const rc = this.chromeControls.querySelector('.ytp-right-controls');
          if (rc) {
            splitBeforeBarRect = rc.getBoundingClientRect();
            const cands = [
              rc,
              rc.querySelector('.ytp-right-controls-left'),
              rc.querySelector('.ytp-right-controls-right'),
              this.chromeControls.querySelector('.ytp-settings-button'),
              ...Array.from(rc.children)
            ];
            for (const el of cands) {
              if (!el || splitBeforeRects.has(el)) continue;
              const r = el.getBoundingClientRect();
              if (r.width >= 8 && r.height >= 8) {
                splitBeforeRects.set(el, r);
              }
            }
          }
        }
        this.hasSyncedSplitMode = true;
        this.playerEl.classList.toggle('yt-lg-split-right', nextSplit);
        this.syncSplitSettingsButton();
        this.syncFullscreenMoreVideosButton();
        this.applyCustomLayout(true);
        if (animateSplitTransition) {
          this.animateRightControlsModeChange(nextSplit, splitBeforeRects, splitBeforeBarRect);
        }
        if (this.ensureFlexyObserver) this.ensureFlexyObserver();
        const prevHidden = this.lastAutohide;
        const effectiveHide = this.playerEl.classList.contains('ytp-autohide') && !this.isBottomPinned();
        this.lastAutohide = effectiveHide;
        if (!effectiveHide) {
          this.wakeFromSleep();
          if (this.controlsExit) this.interruptControlsExit();
          this.wasControlsHidden = false;
        } else if (!prevHidden && !this.controlsExit && !this.isMiniplayerActive()) {
          this.wakeFromSleep();
          this.beginControlsExit();
          this.renderFrame(true);
        }
        this.playerEl.style.setProperty('--yt-lg-ui-opacity', String(currentSettings.iconOpacity));
        this.playerEl.style.setProperty('--yt-lg-ui-blend', currentSettings.blendMode);
        this.playerEl.style.setProperty('--yt-lg-sub-scale', String(currentSettings.subtitleScale || 1));
        if (this.canvas && !this.isSleeping) this.canvas.style.display = 'block';
        this.ensurePinButton();
        this.syncSettingsMenuLabels();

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
        if (!currentSettings.targets.subtitles) {
          this.clearCaptionStates();
          this.removeSubtitleSizeControl();
          this.playerEl.classList.remove('yt-lg-has-captions');
        }

        this.markDirty(12);
        this.ensureLoop();
      } else {
        this.cancelDetachedDrag();
        this.removeDockIndicator();
        this.removeLayoutEditMenuItem();
        this.restoreNativeLayout(false);
        this.playerEl.classList.remove('yt-lg-active', 'yt-lg-glass-clear', 'yt-lg-popup-glass', 'yt-lg-caption-glass', 'yt-lg-pinned', 'yt-lg-layout-edit', 'yt-lg-is-reordering', 'yt-lg-center-dragging', 'yt-lg-split-right', 'yt-lg-miniplayer', 'yt-lg-center-mode', 'yt-lg-center-hidden', 'yt-lg-has-captions', 'yt-lg-controls-exiting', 'yt-lg-controls-entering', 'yt-lg-fine-scrubbing', 'yt-lg-volboost-open', 'yt-lg-sleeping', 'yt-lg-controls-sleeping', 'yt-lg-canvas-idle');
        this.isTimelineScrubbing = false;
        this.wasFineScrubbing = false;
        this.destroyVolumeBoost(true);
        this.syncSplitSettingsButton(true);
        this.syncFullscreenMoreVideosButton(true);
        this.playerEl.style.removeProperty('--yt-lg-ui-opacity');
        this.playerEl.style.removeProperty('--yt-lg-ui-blend');
        this.playerEl.style.removeProperty('--yt-lg-sub-scale');
        this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
        this.playerEl.style.removeProperty('--yt-lg-controls-shift-y');
        this.lastControlsShiftY = 0;
        this.resetPinnedWatermark();
        this.controlsExit = null;
        this.controlsDirPending = null;
        this.controlsVis = 1.0;
        this.clearCaptionStates();
        this.removeSubtitleSizeControl();
        this.destroyCenterOverlay();
        this.destroyPopupOverlay();
        this.destroyPinButton();
      this.syncSplitSettingsButton(true);
      this.syncFullscreenMoreVideosButton(true);
      this.resetPinnedWatermark();
        this.clearTags();
        this.isSleeping = false;
        this.stopVideoFrameLoop();
        if (this.renderer) this.renderer.clear();
        if (this.canvas) this.canvas.style.display = 'none';
        this.stopLoop();
      }
    }

    isMiniplayerActive() {
      if (this.playerEl.classList.contains('ytp-miniplayer-ui')) return true;
      const now = performance.now();
      if (!this.layoutDirty && this.lastMiniplayerPollMs && (now - this.lastMiniplayerPollMs) < 650) {
        return Boolean(this.cachedMiniplayerActive);
      }
      this.lastMiniplayerPollMs = now;
      if (this.playerEl.closest('ytd-miniplayer')) {
        this.cachedMiniplayerActive = true;
        return true;
      }
      let miniUi = this.cachedMiniUiEl;
      if (!miniUi || !miniUi.isConnected) {
        miniUi = this.playerEl.querySelector('.ytp-miniplayer-ui');
        this.cachedMiniUiEl = miniUi || null;
      }
      const active = Boolean(miniUi && miniUi.style.display !== 'none' && window.getComputedStyle(miniUi).display !== 'none');
      this.cachedMiniplayerActive = active;
      return active;
    }

    isFineScrubbingActive() {
      if (!this.playerEl) return false;
      const cl = this.playerEl.classList;
      if (
        cl.contains('ytp-fine-scrubbing-active') ||
        cl.contains('ytp-scrubbing-mode') ||
        cl.contains('ytp-pull-to-full-scrubber') ||
        cl.contains('ytp-fine-scrubbing-dragging')
      ) {
        this.lastFineScrubResult = true;
        return true;
      }
      // Fast path: avoid per-frame querySelector/getComputedStyle/getBoundingClientRect when NOT scrubbing!
      const now = performance.now();
      const urgent = this.isTimelineScrubbing || this.wasFineScrubbing || now < this.scrubEndUntil;
      if (!urgent && (now - this.lastFineScrubPollMs) < 260) {
        return this.lastFineScrubResult;
      }
      this.lastFineScrubPollMs = now;
      if (!this.fineScrubEl || !this.fineScrubEl.isConnected) {
        this.fineScrubEl = this.playerEl.querySelector('.ytp-fine-scrubbing-container');
      }
      const fsEl = this.fineScrubEl;
      if (fsEl && fsEl.style.display !== 'none') {
        const fsCs = window.getComputedStyle(fsEl);
        if (
          fsCs.display !== 'none' &&
          fsCs.visibility !== 'hidden' &&
          Number.parseFloat(fsCs.opacity) > 0.02
        ) {
          const fsRect = fsEl.getBoundingClientRect();
          if (fsRect.width > 40 && fsRect.height > 18) {
            this.lastFineScrubResult = true;
            return true;
          }
        }
      }
      if (
        urgent &&
        !cl.contains('ytp-autohide') &&
        !cl.contains('unstarted-mode') &&
        !this.controlsExit &&
        !cl.contains('yt-lg-controls-entering') &&
        this.chromeControls
      ) {
        const ccCs = window.getComputedStyle(this.chromeControls);
        if (
          ccCs.display === 'none' ||
          ccCs.visibility === 'hidden' ||
          (currentSettings.iconOpacity > 0.05 && Number.parseFloat(ccCs.opacity) <= 0.02)
        ) {
          this.lastFineScrubResult = true;
          return true;
        }
      }
      this.lastFineScrubResult = false;
      return false;
    }

    getEffectiveBlurDownscale() {
      if (currentSettings.glassStyle === 'clear') return 0;
      // In Standard Blur mode (no edge refraction magnification!), 0.25x downscale gives 4x fewer pixels & 2x fewer taps
      // with visually identical creamy Gaussian blur (~75-85% less GPU fill-rate), while keeping Liquid Glass 100% untouched!
      if (
        currentSettings.glassStyle === 'blur' &&
        currentSettings.blurDownscale <= 0.5 &&
        currentSettings.blurRadiusPx >= 4
      ) {
        return 0.25;
      }
      return currentSettings.blurDownscale;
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
        console.warn('[KiraGlass] Popup WebGL init failed:', err);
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
      const isExtPopup = Boolean(ctxEl && ctxEl.classList && ctxEl.classList.contains('yt-lg-ext-glass-popup'));
      const targetParent = isExtPopup
        ? (document.fullscreenElement || document.body)
        : ((ctxEl && ctxEl.parentNode) || document.body);
      const refNode = isExtPopup ? null : (ctxEl || null);
      if (this.contextCanvas && this.contextRenderer) {
        if (this.contextCanvas.parentNode !== targetParent) {
          targetParent.insertBefore(this.contextCanvas, refNode);
        }
        return true;
      }

      this.contextCanvas = document.createElement('canvas');
      this.contextCanvas.className = 'yt-lg-context-canvas';
      this.contextCanvas.setAttribute('aria-hidden', 'true');
      targetParent.insertBefore(this.contextCanvas, refNode);

      try {
        this.contextRenderer = createLiquidGlassRenderer(this.contextCanvas);
      } catch (err) {
        console.warn('[KiraGlass] Context menu WebGL init failed:', err);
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

    ensureSettingsObserver() {
      const sCand = this.playerEl && this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
      if (!sCand || this.settingsObservedNode === sCand) return;
      if (this.settingsObserver) this.settingsObserver.disconnect();
      this.settingsObservedNode = sCand;
      this.settingsObserver = new MutationObserver(() => {
        if (this.disposed || !currentSettings.enabled) return;
        if (this.isSleeping && sCand.style.display === 'none' && !this.wasSettingsOpen) return;
        this.markDirty(16);
        // Catch Frame-0 when YouTube removes display:none BEFORE first paint (zero fade-then-jump glitch!)
        if (!this.wasSettingsOpen && sCand.style.display !== 'none') {
          this.wakeFromSleep();
          this.renderFrame(true);
        } else if (this.wasSettingsOpen && sCand.style.display === 'none' && !this.closingSettings) {
          // Catch Frame-0 when YouTube closes Settings so it dives smoothly back down instead of vanishing!
          this.beginSettingsClose(sCand);
          this.renderFrame(true);
        }
        this.ensureLoop();
      });
      this.settingsObserver.observe(sCand, {
        attributes: true,
        attributeFilter: ['style', 'class']
      });
    }

    removeSubtitleSizeControl() {
      this.subPanelActive = false;
      this.subPanelExpandedH = 0;
      if (!this.playerEl) return;
      const existing = this.playerEl.querySelectorAll('.yt-lg-sub-size-box');
      for (const el of existing) el.remove();
    }

    ensureSubtitleSizeControl(settingsEl) {
      if (!settingsEl || !settingsEl.isConnected) {
        this.subPanelActive = false;
        this.subPanelExpandedH = 0;
        return;
      }
      if (!currentSettings.enabled || !currentSettings.targets.subtitles) {
        this.removeSubtitleSizeControl();
        return;
      }

      // Find the currently ACTIVE visible panel inside .ytp-settings-menu (YouTube nests .ytp-panel inside wrapper containers!)
      const mr = settingsEl.getBoundingClientRect();
      const panels = settingsEl.querySelectorAll('.ytp-panel');
      let activePanel = null;
      let activeOverlap = 0;
      for (const p of panels) {
        if (p.style.display === 'none') continue;
        const cs = window.getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const pr = p.getBoundingClientRect();
        if (pr.width < 30 || pr.height < 30) continue;
        const ovL = Math.max(mr.left, pr.left);
        const ovR = Math.min(mr.right, pr.right);
        const overlap = Math.max(0, ovR - ovL);
        if (overlap > activeOverlap) {
          activeOverlap = overlap;
          activePanel = p;
        }
      }

      const optBtn = activePanel ? activePanel.querySelector('.ytp-panel-header .ytp-panel-options') : null;
      const subPanel = (optBtn && activeOverlap >= Math.max(40, mr.width * 0.45)) ? activePanel : null;
      const subMenu = subPanel ? subPanel.querySelector('.ytp-panel-menu') : null;

      if (!subPanel || !subMenu) {
        if (this.subPanelActive) {
          this.subPanelActive = false;
          this.subPanelExpandedH = 0;
        }
        return;
      }

      const justEntered = !this.subPanelActive;
      this.subPanelActive = true;

      let box = subMenu.querySelector(':scope > .yt-lg-sub-size-box');
      if (!box) {
        box = document.createElement('div');
        box.className = 'yt-lg-sub-size-box';

        const divider = document.createElement('div');
        divider.className = 'yt-lg-sub-divider';

        const head = document.createElement('div');
        head.className = 'yt-lg-sub-size-head';

        const label = document.createElement('span');
        label.className = 'yt-lg-sub-size-label';

        const valEl = document.createElement('span');
        valEl.className = 'yt-lg-sub-size-val';

        head.append(label, valEl);

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = 'yt-lg-sub-size-slider';
        slider.min = '0.6';
        slider.max = '1.8';
        slider.step = '0.05';

        const stopEv = (e) => e.stopPropagation();
        for (const ev of ['click', 'mousedown', 'pointerdown', 'dblclick', 'keydown']) {
          box.addEventListener(ev, stopEv);
        }

        const applyScale = (nextScale, persistNow = false) => {
          const clamped = Math.max(0.6, Math.min(1.8, Math.round(nextScale * 20) / 20));
          currentSettings = mergeSettings({ ...currentSettings, subtitleScale: clamped });
          valEl.textContent = `${Math.round(clamped * 100)}%`;
          const pct = ((clamped - 0.6) / 1.2) * 100;
          slider.style.background = `linear-gradient(to right, rgba(255,255,255,0.92) ${pct.toFixed(1)}%, rgba(255,255,255,0.24) ${pct.toFixed(1)}%)`;

          for (const ctrl of controllers.values()) {
            if (ctrl.playerEl) {
              ctrl.playerEl.style.setProperty('--yt-lg-sub-scale', String(clamped));
            }
            ctrl.markDirty(24);
            ctrl.ensureLoop();
          }

          if (this.subSizeSaveTimer) window.clearTimeout(this.subSizeSaveTimer);
          const doSave = () => {
            this.subSizeSaveTimer = 0;
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
              try {
                chrome.storage.sync.set({ [STORAGE_KEY]: currentSettings });
              } catch (_err) { /* ignore */ }
            }
          };
          if (persistNow) doSave();
          else this.subSizeSaveTimer = window.setTimeout(doSave, 180);
        };

        slider.addEventListener('input', () => applyScale(Number(slider.value), false));
        slider.addEventListener('change', () => applyScale(Number(slider.value), true));
        head.addEventListener('dblclick', () => {
          slider.value = '1';
          applyScale(1.0, true);
        });

        box.append(divider, head, slider);
        subMenu.appendChild(box);
      } else if (subMenu.lastElementChild !== box) {
        subMenu.appendChild(box);
      }

      // Sync localized label & current value
      const curScale = currentSettings.subtitleScale || 1.0;
      const lblEl = box.querySelector('.yt-lg-sub-size-label');
      const valEl = box.querySelector('.yt-lg-sub-size-val');
      const slider = box.querySelector('.yt-lg-sub-size-slider');
      const lblText = i18nT('subSizeLabel');
      if (lblEl && lblEl.textContent !== lblText) lblEl.textContent = lblText;
      if (valEl) valEl.textContent = `${Math.round(curScale * 100)}%`;
      if (slider && document.activeElement !== slider) {
        slider.value = String(curScale);
        const pct = ((curScale - 0.6) / 1.2) * 100;
        slider.style.background = `linear-gradient(to right, rgba(255,255,255,0.92) ${pct.toFixed(1)}%, rgba(255,255,255,0.24) ${pct.toFixed(1)}%)`;
      }

      if (justEntered && this.popupMorph && this.popupMorph.initialized) {
        this.popupMorph.vty -= 42;
        this.popupMorph.vsy += 0.34;
        this.popupMorph.vsx -= 0.14;
        this.popupMorph.vrx -= 28;
        this.markDirty(24);
      }
    }

    measureTruePanelHeight(panel) {
      if (!panel) return 0;
      let total = 0;
      for (const ch of panel.children) {
        const cs = window.getComputedStyle(ch);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const mt = Number.parseFloat(cs.marginTop) || 0;
        const mb = Number.parseFloat(cs.marginBottom) || 0;
        if (ch.classList.contains('ytp-panel-header')) {
          total += ch.offsetHeight + mt + mb;
          continue;
        }
        // Scrollable long list (e.g. Subtitles / Quality with many options): scrollHeight is exact!
        if (ch.scrollHeight > ch.clientHeight + 3) {
          total += ch.scrollHeight + mt + mb;
          continue;
        }
        // Otherwise measure the TRUE vertical bounding span of visible children inside `ch`
        // (immune to height: 100% stretch on .ytp-panel-menu AND handles horizontal preset rows like Playback Speed!)
        const pt = Number.parseFloat(cs.paddingTop) || 0;
        const pb = Number.parseFloat(cs.paddingBottom) || 0;
        let minTop = Infinity;
        let maxBot = -Infinity;
        for (const item of ch.children) {
          const ics = window.getComputedStyle(item);
          if (ics.display === 'none' || ics.visibility === 'hidden') continue;
          const ir = item.getBoundingClientRect();
          if (ir.height < 1) continue;
          const imt = Number.parseFloat(ics.marginTop) || 0;
          const imb = Number.parseFloat(ics.marginBottom) || 0;
          if (ir.top - imt < minTop) minTop = ir.top - imt;
          if (ir.bottom + imb > maxBot) maxBot = ir.bottom + imb;
        }
        if (Number.isFinite(minTop) && maxBot > minTop) {
          total += (maxBot - minTop) + pt + pb + mt + mb;
        } else {
          total += ch.offsetHeight + mt + mb;
        }
      }
      return total;
    }

    fitActiveSettingsPanelHeight(settingsEl, activePanel) {
      if (!settingsEl || !activePanel) return;
      const trueH = this.measureTruePanelHeight(activePanel);
      if (trueH < 60) return;
      const playerH = this.playerEl ? this.playerEl.clientHeight : 600;
      const maxH = Math.max(160, playerH - 96);
      const wantH = Math.ceil(Math.min(maxH, trueH + 2));
      const curMenuH = parseFloat(settingsEl.style.height) || settingsEl.offsetHeight;
      const curPanelH = parseFloat(activePanel.style.height) || activePanel.offsetHeight;
      if (Math.abs(curMenuH - wantH) > 3 || Math.abs(curPanelH - wantH) > 3) {
        settingsEl.style.height = `${wantH}px`;
        activePanel.style.height = `${wantH}px`;
        const pMenu = activePanel.querySelector(':scope > .ytp-panel-menu');
        if (pMenu && pMenu.style.height) {
          pMenu.style.height = '';
        }
        this.markDirty(24);
      }
    }

    removeLayoutEditMenuItem() {
      this.mainPanelLayoutActive = false;
      this.mainPanelExpandedH = 0;
      if (!this.playerEl) return;
      const existing = this.playerEl.querySelectorAll('.yt-lg-layout-menuitem, .yt-lg-group-menuitem, .yt-lg-glass-menuitem');
      for (const el of existing) el.remove();
    }

    /* Immediately re-translate all 3 injected Settings rows (Sắp xếp bố cục / Gom các nút / Glass) on live language change */
    syncSettingsMenuLabels() {
      if (!this.playerEl) return;
      const layoutRow = this.playerEl.querySelector('.yt-lg-layout-menuitem');
      if (layoutRow) {
        const lblEl = layoutRow.querySelector('.ytp-menuitem-label');
        if (lblEl) lblEl.textContent = i18nT('menuLayoutEdit');
        const resetMini = layoutRow.querySelector('.yt-lg-layout-reset-mini');
        if (resetMini) {
          const rTitle = i18nT('menuResetLayout');
          resetMini.title = rTitle;
          resetMini.setAttribute('aria-label', rTitle);
        }
      }
      const groupRow = this.playerEl.querySelector('.yt-lg-group-menuitem');
      if (groupRow) {
        const gLblEl = groupRow.querySelector('.ytp-menuitem-label');
        if (gLblEl) gLblEl.textContent = i18nT('menuGroupButtons');
        const valEl = groupRow.querySelector('.yt-lg-step-value');
        if (valEl) {
          const curMode = currentSettings.rightControlsMode === 'split' ? 'split' : 'grouped';
          valEl.textContent = curMode === 'split' ? i18nT('optRightSplit') : i18nT('optRightGrouped');
          valEl.dataset.mode = curMode;
        }
      }
      const glassRow = this.playerEl.querySelector('.yt-lg-glass-menuitem');
      if (glassRow) {
        const glLblEl = glassRow.querySelector('.ytp-menuitem-label');
        if (glLblEl) glLblEl.textContent = i18nT('menuGlassStyle');
        const glValEl = glassRow.querySelector('.yt-lg-step-value');
        if (glValEl) {
          const curStyle = ['liquid', 'blur', 'clear'].includes(currentSettings.glassStyle)
            ? currentSettings.glassStyle
            : 'liquid';
          glValEl.textContent = curStyle === 'blur'
            ? i18nT('menuGlassBlur')
            : (curStyle === 'clear' ? i18nT('menuGlassClear') : i18nT('menuGlassLiquid'));
          glValEl.dataset.mode = curStyle;
        }
      }
    }

    /* Bouncy FLIP split / merge animation when switching rightControlsMode (Gộp 1 thanh <-> Tách theo nhóm) */
    animateRightControlsModeChange(toSplit, beforeRects, beforeBarRect) {
      if (this.disposed || !this.chromeControls) return;
      const rc = this.chromeControls.querySelector('.ytp-right-controls');
      if (!rc) return;
      this.layoutDirty = true;
      this.cachedSnapshot = null;

      if (toSplit) {
        playGlassHaptic('detach', 1);
        const settingsBtn = this.chromeControls.querySelector('.ytp-settings-button');
        const settingsRect = settingsBtn ? settingsBtn.getBoundingClientRect() : null;
        const barAfter = rc.getBoundingClientRect();
        const midX = (settingsRect && settingsRect.width > 4)
          ? (settingsRect.left + settingsRect.width * 0.5)
          : (barAfter.left + barAfter.width * 0.5);

        const targets = [];
        for (const ch of Array.from(rc.children)) {
          if (!ch || ch.nodeType !== 1) continue;
          const r = ch.getBoundingClientRect();
          if (r.width >= 10 && r.height >= 10) targets.push({ el: ch, rect: r });
        }
        if (settingsBtn && settingsBtn.parentElement !== rc && settingsRect && settingsRect.width >= 10) {
          targets.push({ el: settingsBtn, rect: settingsRect });
        }

        for (let i = 0; i < targets.length; i++) {
          const { el, rect } = targets[i];
          const oldR = beforeRects && beforeRects.get(el);
          const newCx = rect.left + rect.width * 0.5;
          const oldCx = oldR
            ? (oldR.left + oldR.width * 0.5)
            : (beforeBarRect ? (beforeBarRect.left + beforeBarRect.width * 0.5) : newCx);
          const sp = this.getOrCreateSpring(el);
          sp.delay = 0;
          sp.exiting = false;
          sp.unlock = false;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          sp.clickPulse = Math.max(sp.clickPulse || 0, 0.72);

          if (el === settingsBtn) {
            sp.tx = Math.max(-44, Math.min(44, oldCx - newCx));
            sp.vtx = 0;
            sp.scale = 0.84;
            sp.vScale = 5.6;
            sp.sx = -0.06;
            sp.sy = 0.08;
            sp.vsx = 1.8;
            sp.vsy = -1.6;
          } else {
            const dir = newCx < midX ? -1 : 1;
            const dx = Math.max(-68, Math.min(68, (oldCx - newCx) * 1.15 - dir * 10));
            sp.tx = dx;
            sp.vtx = dir * 245;
            sp.sx = 0.09;
            sp.sy = -0.055;
            sp.vsx = -2.1;
            sp.vsy = 1.25;
            sp.scale = 0.96;
            sp.vScale = 2.4;
          }
        }
      } else {
        playGlassHaptic('dock', -1);
        const sp = this.getOrCreateSpring(rc);
        sp.delay = 0;
        sp.exiting = false;
        sp.unlock = false;
        sp.target = 1.0;
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.sx = 0.14;
        sp.sy = -0.075;
        sp.vsx = -3.6;
        sp.vsy = 2.0;
        sp.scale = 1.03;
        sp.vScale = -1.9;
        sp.clickPulse = Math.max(sp.clickPulse || 0, 0.78);

        // Nudge inner button groups together cleanly with elastic convergence!
        const barAfter = rc.getBoundingClientRect();
        const midX = barAfter.left + barAfter.width * 0.5;
        const innerCands = [
          rc.querySelector('.ytp-right-controls-left'),
          rc.querySelector('.ytp-right-controls-right'),
          rc.querySelector('.ytp-settings-button')
        ];
        for (const el of innerCands) {
          if (!el || !el.isConnected) continue;
          const newR = el.getBoundingClientRect();
          if (newR.width < 8) continue;
          const oldR = beforeRects && beforeRects.get(el);
          const newCx = newR.left + newR.width * 0.5;
          const dir = newCx < midX ? -1 : 1;
          const shiftX = oldR
            ? Math.max(-28, Math.min(28, (oldR.left + oldR.width * 0.5) - newCx))
            : (dir * 12);
          this.iconWaves.set(el, {
            tx: shiftX,
            vtx: -dir * 165,
            ty: 0,
            vty: 0,
            sc: 0.96,
            vsc: 1.6,
            rz: 0,
            vrz: 0
          });
        }
      }

      this.markDirty(48);
      this.ensureLoop();
    }

    /* Inject native-styled "Sắp xếp bố cục" toggle right into YouTube's Main Settings panel
       AND keep settingsEl fitted tightly to EVERY active panel (Main, Speed, Quality, Sleep Timer, Subtitles, etc.) */
    ensureLayoutEditMenuItem(settingsEl) {
      if (!settingsEl || !settingsEl.isConnected || !currentSettings.enabled) {
        this.mainPanelLayoutActive = false;
        this.mainPanelExpandedH = 0;
        return;
      }

      const mr = settingsEl.getBoundingClientRect();
      const panels = settingsEl.querySelectorAll('.ytp-panel');
      let activePanel = null;
      let activeOverlap = 0;
      for (const p of panels) {
        if (p.style.display === 'none') continue;
        const cs = window.getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const pr = p.getBoundingClientRect();
        if (pr.width < 30 || pr.height < 30) continue;
        const ovL = Math.max(mr.left, pr.left);
        const ovR = Math.min(mr.right, pr.right);
        const overlap = Math.max(0, ovR - ovL);
        if (overlap > activeOverlap) {
          activeOverlap = overlap;
          activePanel = p;
        }
      }

      const panelSettled = Boolean(activePanel && activeOverlap >= Math.max(40, mr.width * 0.45));
      const hasHeader = Boolean(activePanel && activePanel.querySelector('.ytp-panel-header'));
      const mainMenu = (panelSettled && !hasHeader)
        ? activePanel.querySelector('.ytp-panel-menu')
        : null;
      const isMainPanel = Boolean(mainMenu && mainMenu.querySelector('.ytp-menuitem'));

      if (!isMainPanel) {
        this.mainPanelLayoutActive = false;
        if (panelSettled) {
          this.fitActiveSettingsPanelHeight(settingsEl, activePanel);
        }
        return;
      }

      this.mainPanelLayoutActive = true;

      let row = mainMenu.querySelector(':scope > .yt-lg-layout-menuitem');
      if (!row) {
        row = document.createElement('div');
        row.className = 'ytp-menuitem yt-lg-layout-menuitem';
        row.setAttribute('role', 'menuitemcheckbox');
        row.tabIndex = 0;

        const iconDiv = document.createElement('div');
        iconDiv.className = 'ytp-menuitem-icon';
        iconDiv.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="3.5" y="4" width="7" height="7" rx="1.8"/>' +
          '<rect x="13.5" y="4" width="7" height="7" rx="1.8"/>' +
          '<rect x="3.5" y="13.5" width="7" height="6.5" rx="1.8"/>' +
          '<rect x="13.5" y="13.5" width="7" height="6.5" rx="1.8" stroke-dasharray="2.4 2"/>' +
          '</svg>';

        const labelDiv = document.createElement('div');
        labelDiv.className = 'ytp-menuitem-label';

        const contentDiv = document.createElement('div');
        contentDiv.className = 'ytp-menuitem-content';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'yt-lg-layout-reset-mini';
        resetBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>' +
          '<polyline points="3 3 3 8 8 8"/>' +
          '</svg>';
        resetBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          persistSettingsPatch({ customLayout: { leftOrder: [], rightOrder: [] } });
        });
        resetBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

        const toggleDiv = document.createElement('div');
        toggleDiv.className = 'ytp-menuitem-toggle-checkbox';

        contentDiv.append(resetBtn, toggleDiv);
        row.append(iconDiv, labelDiv, contentDiv);

        const toggleLayoutEdit = (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const tr = toggleDiv.getBoundingClientRect();
          if (tr.width > 4 && tr.height > 4) {
            this.lastLayoutToggleOrigin = {
              x: tr.left + tr.width * 0.5,
              y: tr.top + tr.height * 0.5,
              ts: performance.now()
            };
          }
          persistSettingsPatch({ layoutEdit: !currentSettings.layoutEdit });
        };
        row.addEventListener('click', toggleLayoutEdit);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') toggleLayoutEdit(e);
        });

        mainMenu.appendChild(row);
      } else {
        const curGroup = mainMenu.querySelector(':scope > .yt-lg-group-menuitem');
        const curGlass = mainMenu.querySelector(':scope > .yt-lg-glass-menuitem');
        const expectedLast = curGlass || curGroup || row;
        const orderOk =
          mainMenu.lastElementChild === expectedLast &&
          (!curGroup || row.nextElementSibling === curGroup) &&
          (!curGlass || (curGroup ? curGroup.nextElementSibling === curGlass : row.nextElementSibling === curGlass));
        if (!orderOk) {
          mainMenu.appendChild(row);
        }
      }

      const isOn = Boolean(currentSettings.layoutEdit);
      row.setAttribute('aria-checked', String(isOn));
      const lblEl = row.querySelector('.ytp-menuitem-label');
      const lblText = i18nT('menuLayoutEdit');
      if (lblEl && lblEl.textContent !== lblText) lblEl.textContent = lblText;
      const resetMini = row.querySelector('.yt-lg-layout-reset-mini');
      if (resetMini) {
        const showReset = hasCustomLayout(currentSettings.customLayout);
        resetMini.style.display = showReset ? '' : 'none';
        const rTitle = i18nT('menuResetLayout');
        if (resetMini.title !== rTitle) {
          resetMini.title = rTitle;
          resetMini.setAttribute('aria-label', rTitle);
        }
      }

      // Inject "Gom các nút" (< Gộp 1 thanh > <-> < Tách theo nhóm >) stepper selector right below Layout Edit
      let groupRow = mainMenu.querySelector(':scope > .yt-lg-group-menuitem');
      if (!groupRow) {
        groupRow = document.createElement('div');
        groupRow.className = 'ytp-menuitem yt-lg-group-menuitem';
        groupRow.setAttribute('role', 'menuitem');
        groupRow.tabIndex = 0;

        const gIcon = document.createElement('div');
        gIcon.className = 'ytp-menuitem-icon';
        gIcon.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="2.5" y="7.5" width="8" height="9" rx="4.5"/>' +
          '<rect x="13.5" y="7.5" width="8" height="9" rx="4.5"/>' +
          '</svg>';

        const gLabel = document.createElement('div');
        gLabel.className = 'ytp-menuitem-label';

        const gContent = document.createElement('div');
        gContent.className = 'ytp-menuitem-content';

        const stepper = document.createElement('div');
        stepper.className = 'yt-lg-group-stepper';

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'yt-lg-step-btn yt-lg-step-prev';
        prevBtn.setAttribute('aria-label', 'Previous');
        prevBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="15 18 9 12 15 6"/>' +
          '</svg>';

        const viewport = document.createElement('div');
        viewport.className = 'yt-lg-step-viewport';

        const valSpan = document.createElement('span');
        valSpan.className = 'yt-lg-step-value';
        viewport.appendChild(valSpan);

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'yt-lg-step-btn yt-lg-step-next';
        nextBtn.setAttribute('aria-label', 'Next');
        nextBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="9 18 15 12 9 6"/>' +
          '</svg>';

        const stepMode = (dir, e) => {
          if (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
          }
          const nextMode = currentSettings.rightControlsMode === 'split' ? 'grouped' : 'split';
          this.lastGroupStepDir = dir;
          persistSettingsPatch({ rightControlsMode: nextMode });
        };

        prevBtn.addEventListener('click', (e) => stepMode(-1, e));
        nextBtn.addEventListener('click', (e) => stepMode(1, e));
        prevBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        nextBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

        stepper.append(prevBtn, viewport, nextBtn);
        gContent.appendChild(stepper);
        groupRow.append(gIcon, gLabel, gContent);

        groupRow.addEventListener('click', (e) => stepMode(1, e));
        groupRow.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') stepMode(1, e);
          else if (e.key === 'ArrowLeft') stepMode(-1, e);
        });

        mainMenu.appendChild(groupRow);
      } else if (row.nextElementSibling !== groupRow) {
        row.after(groupRow);
      }

      const curMode = currentSettings.rightControlsMode === 'split' ? 'split' : 'grouped';
      const gLblEl = groupRow.querySelector('.ytp-menuitem-label');
      const gLblText = i18nT('menuGroupButtons');
      if (gLblEl && gLblEl.textContent !== gLblText) gLblEl.textContent = gLblText;
      const valEl = groupRow.querySelector('.yt-lg-step-value');
      if (valEl) {
        const nextText = curMode === 'split' ? i18nT('optRightSplit') : i18nT('optRightGrouped');
        const prevMode = valEl.dataset.mode;
        if (valEl.textContent !== nextText) {
          valEl.textContent = nextText;
          if (prevMode && prevMode !== curMode && typeof valEl.animate === 'function') {
            const dir = this.lastGroupStepDir || (curMode === 'split' ? 1 : -1);
            this.lastGroupStepDir = 0;
            valEl.animate(
              [
                { transform: `translate3d(${dir * 18}px, 0, 0)`, opacity: 0, filter: 'blur(2px)' },
                { transform: 'translate3d(0px, 0, 0)', opacity: 1, filter: 'blur(0px)' }
              ],
              { duration: 220, easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)' }
            );
          }
        }
        valEl.dataset.mode = curMode;
      }

      // Inject "Glass" (< Liquid > -> < Blur (YouTube) > -> < Trong suốt >) stepper selector right below "Gom các nút"
      let glassRow = mainMenu.querySelector(':scope > .yt-lg-glass-menuitem');
      if (!glassRow) {
        glassRow = document.createElement('div');
        glassRow.className = 'ytp-menuitem yt-lg-glass-menuitem';
        glassRow.setAttribute('role', 'menuitem');
        glassRow.tabIndex = 0;

        const glIcon = document.createElement('div');
        glIcon.className = 'ytp-menuitem-icon';
        glIcon.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M12 3.2C8.6 7.4 6 10.6 6 14a6 6 0 0 0 12 0c0-3.4-2.6-6.6-6-10.8z"/>' +
          '<path d="M9.6 14.4a2.6 2.6 0 0 0 2.4 2.2"/>' +
          '</svg>';

        const glLabel = document.createElement('div');
        glLabel.className = 'ytp-menuitem-label';

        const glContent = document.createElement('div');
        glContent.className = 'ytp-menuitem-content';

        const glStepper = document.createElement('div');
        glStepper.className = 'yt-lg-group-stepper';

        const glPrevBtn = document.createElement('button');
        glPrevBtn.type = 'button';
        glPrevBtn.className = 'yt-lg-step-btn yt-lg-step-prev';
        glPrevBtn.setAttribute('aria-label', 'Previous');
        glPrevBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="15 18 9 12 15 6"/>' +
          '</svg>';

        const glViewport = document.createElement('div');
        glViewport.className = 'yt-lg-step-viewport';

        const glValSpan = document.createElement('span');
        glValSpan.className = 'yt-lg-step-value';
        glViewport.appendChild(glValSpan);

        const glNextBtn = document.createElement('button');
        glNextBtn.type = 'button';
        glNextBtn.className = 'yt-lg-step-btn yt-lg-step-next';
        glNextBtn.setAttribute('aria-label', 'Next');
        glNextBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="9 18 15 12 9 6"/>' +
          '</svg>';

        const stepGlass = (dir, e) => {
          if (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
          }
          const modes = liquidSupportState.supported
            ? ['liquid', 'blur', 'clear']
            : ['blur', 'clear'];
          const curIdx = Math.max(0, modes.indexOf(currentSettings.glassStyle));
          const nextIdx = (curIdx + dir + modes.length) % modes.length;
          this.lastGlassStepDir = dir;
          playGlassHaptic('slide', dir);
          persistSettingsPatch({ glassStyle: modes[nextIdx] });
        };

        glPrevBtn.addEventListener('click', (e) => stepGlass(-1, e));
        glNextBtn.addEventListener('click', (e) => stepGlass(1, e));
        glPrevBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        glNextBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

        glStepper.append(glPrevBtn, glViewport, glNextBtn);
        glContent.appendChild(glStepper);
        glassRow.append(glIcon, glLabel, glContent);

        glassRow.addEventListener('click', (e) => stepGlass(1, e));
        glassRow.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') stepGlass(1, e);
          else if (e.key === 'ArrowLeft') stepGlass(-1, e);
        });

        groupRow.after(glassRow);
      } else if (groupRow.nextElementSibling !== glassRow) {
        groupRow.after(glassRow);
      }

      const curGlassStyle = ['liquid', 'blur', 'clear'].includes(currentSettings.glassStyle)
        ? currentSettings.glassStyle
        : 'liquid';
      const glLblEl = glassRow.querySelector('.ytp-menuitem-label');
      const glLblText = i18nT('menuGlassStyle');
      if (glLblEl && glLblEl.textContent !== glLblText) glLblEl.textContent = glLblText;
      const glValEl = glassRow.querySelector('.yt-lg-step-value');
      if (glValEl) {
        const nextGlText = curGlassStyle === 'blur'
          ? i18nT('menuGlassBlur')
          : (curGlassStyle === 'clear' ? i18nT('menuGlassClear') : i18nT('menuGlassLiquid'));
        const prevGl = glValEl.dataset.mode;
        if (glValEl.textContent !== nextGlText) {
          glValEl.textContent = nextGlText;
          if (prevGl && prevGl !== curGlassStyle && typeof glValEl.animate === 'function') {
            const dir = this.lastGlassStepDir || 1;
            this.lastGlassStepDir = 0;
            glValEl.animate(
              [
                { transform: `translate3d(${dir * 18}px, 0, 0)`, opacity: 0, filter: 'blur(2px)' },
                { transform: 'translate3d(0px, 0, 0)', opacity: 1, filter: 'blur(0px)' }
              ],
              { duration: 220, easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)' }
            );
          }
        }
        glValEl.dataset.mode = curGlassStyle;
      }

      this.fitActiveSettingsPanelHeight(settingsEl, activePanel);
    }

    ensureCaptionObserver() {
      const capContainer = (this.captionObservedNode && this.captionObservedNode.isConnected)
        ? this.captionObservedNode
        : (this.playerEl && this.playerEl.querySelector('.ytp-caption-window-container'));
      if (!capContainer || this.captionObservedNode === capContainer) return;
      if (this.captionObserver) this.captionObserver.disconnect();
      this.captionObservedNode = capContainer;
      this.captionObserver = new MutationObserver(() => {
        if (this.disposed || !currentSettings.enabled || !currentSettings.targets.subtitles) return;
        if (this.isSleeping) {
          if (!capContainer.querySelector('.ytp-caption-segment')) return;
          this.wakeFromSleep();
        }
        this.markDirty(26);
        this.ensureLoop();
      });
      this.captionObserver.observe(capContainer, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }

    clearCaptionStates() {
      for (const st of this.captionSlots) {
        if (st.winEl && st.winEl.isConnected) {
          st.winEl.classList.remove('yt-lg-caption-ghost');
          st.winEl.style.translate = '';
          st.winEl.style.scale = '';
          st.winEl.style.transformOrigin = '';
        }
        if (!st.isRollup && st.textEl && st.textEl.isConnected) {
          st.textEl.style.transform = '';
        }
      }
      this.captionSlots = [];
      this.captionStates.clear();
    }

    collectPinnedDanmakuActionPills() {
      if (!this.playerEl || !this.playerEl.classList.contains('ytdm-has-pinned')) {
        if (this.lastPulledDanmakuItem && this.lastPulledDanmakuItem.isConnected) {
          this.lastPulledDanmakuItem.classList.remove('yt-lg-btn-pulling');
          this.lastPulledDanmakuItem.style.removeProperty('--yt-lg-pull-x');
          this.lastPulledDanmakuItem.style.removeProperty('--yt-lg-pull-y');
          this.lastPulledDanmakuItem.style.removeProperty('--yt-lg-pull-sx');
          this.lastPulledDanmakuItem.style.removeProperty('--yt-lg-pull-sy');
        }
        this.lastPulledDanmakuItem = null;
        return { pills: [], active: false };
      }
      const item = this.playerEl.querySelector('.ytdm-item.ytdm-pinned:not(.ytdm-in-panel)');
      if (!item) return { pills: [], active: false };

      const btns = item.querySelectorAll('.ytdm-replies-btn:not([hidden]), .ytdm-reply-btn:not([hidden])');
      if (!btns.length) return { pills: [], active: false };

      const pills = [];
      let active = false;
      let pullTx = 0;
      let pullTy = 0;
      let pullSx = 0;
      let pullSy = 0;

      for (let i = 0; i < btns.length; i++) {
        const btn = btns[i];
        // Tạm xóa transform trước khi đo rect thật để không bị vòng lặp tự khuếch đại
        const hadTr = btn.style.transform;
        if (hadTr) btn.style.transform = '';
        const r = btn.getBoundingClientRect();
        if (r.width < 12 || r.height < 12) {
          if (hadTr) btn.style.transform = hadTr;
          continue;
        }
        const pill = {
          el: btn,
          isCaption: true,
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          borderRadius: Math.min(r.width, r.height) * 0.5,
          customRadius: Math.min(r.width, r.height) * 0.5,
          elLeft: r.left,
          elTop: r.top
        };
        this.applySpringToPill(pill);
        const sp = this.pillSprings.get(btn);
        if (sp) {
          pullTx += sp.tx || 0;
          pullTy += sp.ty || 0;
          pullSx += (sp.sx || 0) + ((sp.scale || 1) - 1);
          pullSy += (sp.sy || 0) + ((sp.scale || 1) - 1);
          if (sp.pressed || Math.abs(sp.tx) > 0.08 || Math.abs(sp.ty) > 0.08 || Math.abs(sp.vel) > 0.02) {
            active = true;
          }
        }
        pills.push(pill);
      }

      // Kéo nhẹ đàn hồi cả chữ comment, avatar, nút like & thời gian theo nút đang kéo giãn!
      const hasPull = Math.abs(pullTx) > 0.12 || Math.abs(pullTy) > 0.12 || Math.abs(pullSx) > 0.004 || Math.abs(pullSy) > 0.004;
      if (hasPull) {
        item.classList.add('yt-lg-btn-pulling');
        item.style.setProperty('--yt-lg-pull-x', `${(pullTx * 0.28).toFixed(2)}px`);
        item.style.setProperty('--yt-lg-pull-y', `${(pullTy * 0.28).toFixed(2)}px`);
        item.style.setProperty('--yt-lg-pull-sx', `${(1 + pullSx * 0.12).toFixed(4)}`);
        item.style.setProperty('--yt-lg-pull-sy', `${(1 + pullSy * 0.12).toFixed(4)}`);
        this.lastPulledDanmakuItem = item;
        active = true;
      } else if (item.classList.contains('yt-lg-btn-pulling')) {
        item.classList.remove('yt-lg-btn-pulling');
        item.style.removeProperty('--yt-lg-pull-x');
        item.style.removeProperty('--yt-lg-pull-y');
        item.style.removeProperty('--yt-lg-pull-sx');
        item.style.removeProperty('--yt-lg-pull-sy');
      }

      return { pills, active };
    }

    collectCaptionPills(isMiniplayer, dt) {
      const now = performance.now();
      if (
        !currentSettings.targets.subtitles ||
        isMiniplayer ||
        this.playerEl.classList.contains('ad-showing') ||
        this.playerEl.classList.contains('unstarted-mode')
      ) {
        if (this.captionSlots.length > 0) this.clearCaptionStates();
        return { pills: [], active: false };
      }

      this.ensureCaptionObserver();
      const capContainer = (this.captionObservedNode && this.captionObservedNode.isConnected)
        ? this.captionObservedNode
        : this.playerEl.querySelector('.ytp-caption-window-container');
      if (!capContainer || (capContainer.childElementCount === 0 && this.captionSlots.length === 0)) {
        if (!capContainer && this.captionSlots.length > 0) this.clearCaptionStates();
        return { pills: [], active: false };
      }

      const windows = capContainer.querySelectorAll('.caption-window');
      const candidates = [];
      for (let idx = 0; idx < windows.length; idx++) {
        const win = windows[idx];
        win.classList.remove('yt-lg-caption-ghost');
        if (!isElementVisible(win)) continue;
        const textEl = win.querySelector('.captions-text');
        if (!textEl) continue;
        const rawText = (textEl.textContent || '').replace(/\s+/g, ' ').trim();
        if (!rawText) continue;
        const cs = window.getComputedStyle(win);
        const opacity = Number.parseFloat(cs.opacity);
        const z = Number.parseInt(cs.zIndex, 10) || 0;
        const isDragging = win.classList.contains('ytp-dragging') || win.getAttribute('aria-grabbed') === 'true';
        const isRollup = win.classList.contains('ytp-caption-window-rollup');
        candidates.push({
          win,
          textEl,
          rawText,
          opacity: Number.isFinite(opacity) ? opacity : 1,
          z,
          isDragging,
          isRollup,
          idx
        });
      }

      // Deduplicate identical-text subtitle windows caused by YouTube's drag preview clone!
      const activeByText = new Map();
      for (const c of candidates) {
        if (c.opacity < 0.72) {
          c.win.classList.add('yt-lg-caption-ghost');
          continue;
        }
        const prev = activeByText.get(c.rawText);
        if (!prev) {
          activeByText.set(c.rawText, c);
        } else {
          const scoreNew = (c.isDragging ? 1000 : 0) + c.opacity * 100 + c.z * 2 + c.idx * 0.1;
          const scorePrev = (prev.isDragging ? 1000 : 0) + prev.opacity * 100 + prev.z * 2 + prev.idx * 0.1;
          if (scoreNew >= scorePrev) {
            prev.win.classList.add('yt-lg-caption-ghost');
            activeByText.set(c.rawText, c);
          } else {
            c.win.classList.add('yt-lg-caption-ghost');
          }
        }
      }

      const activeCandidates = Array.from(activeByText.values());
      if (activeCandidates.length === 0) {
        // Keep recent slot geometry for up to 550ms across brief silent gaps between subtitle lines so the next line morphs smoothly!
        this.captionSlots = this.captionSlots.filter((st) => {
          if (now - st.lastSeenMs < 550) return true;
          if (st.winEl && st.winEl.isConnected) {
            st.winEl.style.translate = '';
            st.winEl.style.scale = '';
            st.winEl.style.transformOrigin = '';
          }
          if (!st.isRollup && st.textEl && st.textEl.isConnected) {
            st.textEl.style.transform = '';
          }
          return false;
        });
        return { pills: [], active: false };
      }

      const isBigMode = this.playerEl.classList.contains('ytp-big-mode');
      const padX = isBigMode ? 18 : 14;
      const padY = isBigMode ? 8 : 6;
      const maxCornerR = isBigMode ? 16 : 14;
      const stepDt = Math.min(0.034, Math.max(0.001, dt || 0.016));
      const containerRect = capContainer.getBoundingClientRect();
      const playerRect = this.playerEl.getBoundingClientRect();
      const usedSlots = new Set();
      const pills = [];
      let anyAnimating = false;

      for (const cand of activeCandidates) {
        const { win, textEl, rawText, isDragging, isRollup } = cand;

        // NEVER overwrite YouTube's own scroll transform on auto-generated rollup captions!
        // Clear our individual translate/scale on `win` BEFORE measuring ground-truth rects so there is zero feedback!
        if (win.style.translate) win.style.translate = '';
        if (win.style.scale) win.style.scale = '';
        if (!isRollup && textEl.style.transform) textEl.style.transform = '';

        const winRect = win.getBoundingClientRect();
        const clipL = isRollup ? Math.max(winRect.left, containerRect.left, playerRect.left) : playerRect.left;
        const clipT = isRollup ? Math.max(winRect.top, containerRect.top, playerRect.top) : playerRect.top;
        const clipR = isRollup ? Math.min(winRect.right, containerRect.right, playerRect.right) : playerRect.right;
        const clipB = isRollup ? Math.min(winRect.bottom, containerRect.bottom, playerRect.bottom) : playerRect.bottom;

        let minL = Infinity;
        let minT = Infinity;
        let maxR = -Infinity;
        let maxB = -Infinity;
        let visibleTextKey = '';
        const segs = textEl.querySelectorAll('.ytp-caption-segment');
        for (const seg of segs) {
          const segTxt = (seg.textContent || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
          if (!segTxt) continue;
          const segCs = window.getComputedStyle(seg);
          if (segCs.display === 'none' || segCs.visibility === 'hidden' || Number.parseFloat(segCs.opacity) < 0.05) {
            continue;
          }
          const lineEl = seg.closest('.caption-visual-line');
          if (lineEl) {
            const lineCs = window.getComputedStyle(lineEl);
            if (lineCs.display === 'none' || lineCs.visibility === 'hidden' || Number.parseFloat(lineCs.opacity) < 0.05) {
              continue;
            }
          }
          const rects = typeof seg.getClientRects === 'function' ? seg.getClientRects() : [seg.getBoundingClientRect()];
          let segVisible = false;
          for (let ri = 0; ri < rects.length; ri++) {
            const sr = rects[ri];
            if (sr.width < 1 || sr.height < 1) continue;
            const iL = Math.max(sr.left, clipL);
            const iT = Math.max(sr.top, clipT);
            const iR = Math.min(sr.right, clipR);
            const iB = Math.min(sr.bottom, clipB);
            if (iR - iL < 1 || iB - iT < Math.min(4, sr.height * 0.35)) continue;
            if (iL < minL) minL = iL;
            if (iT < minT) minT = iT;
            if (iR > maxR) maxR = iR;
            if (iB > maxB) maxB = iB;
            segVisible = true;
          }
          if (segVisible) {
            visibleTextKey += (visibleTextKey ? ' ' : '') + segTxt;
          }
        }
        if (!Number.isFinite(minL) || maxR <= minL || maxB <= minT) {
          const tr = isRollup ? winRect : textEl.getBoundingClientRect();
          const iL = Math.max(tr.left, clipL);
          const iT = Math.max(tr.top, clipT);
          const iR = Math.min(tr.right, clipR);
          const iB = Math.min(tr.bottom, clipB);
          if (iR - iL < 8 || iB - iT < 8) continue;
          minL = iL;
          minT = iT;
          maxR = iR;
          maxB = iB;
        }
        const effectiveText = visibleTextKey || rawText;

        const targetW = Math.max(24, (maxR - minL) + padX * 2);
        const targetH = Math.max(22, (maxB - minT) + padY * 2);
        const targetCx = (minL + maxR) * 0.5;
        const targetCy = (minT + maxB) * 0.5;
        const dragNow = isDragging || this.captionPointerDragging;

        // Match an existing persistent slot (first by same DOM node, then by closest recent position within 550ms!)
        let st = null;
        for (const slot of this.captionSlots) {
          if (!usedSlots.has(slot) && slot.winEl === win) {
            st = slot;
            break;
          }
        }
        if (!st) {
          let bestDist = 260;
          for (const slot of this.captionSlots) {
            if (usedSlots.has(slot)) continue;
            if (now - slot.lastSeenMs > 550) continue;
            const d = Math.hypot(slot.cx - targetCx, slot.cy - targetCy);
            if (d < bestDist) {
              bestDist = d;
              st = slot;
            }
          }
        }

        // Chỉ phụ đề tự động cuộn dòng (.ytp-caption-window-rollup) mới dùng ease-in-out phẳng;
        // Phụ đề làm sẵn (manual) luôn giữ nguyên hiệu ứng nẩy đàn hồi kể cả khi chuyển dòng nhanh hoặc nối tiếp chữ!
        const isAutoSmooth = isRollup;

        if (!st) {
          st = {
            winEl: win,
            textEl,
            isRollup,
            lastText: effectiveText,
            lastTextChangeMs: now,
            cx: targetCx, vcx: 0,
            cy: targetCy, vcy: 0,
            w: isAutoSmooth ? targetW : targetW * 0.66, vw: isAutoSmooth ? 0 : 220,
            h: isAutoSmooth ? targetH : targetH * 0.84, vh: isAutoSmooth ? 0 : 40,
            sx: isAutoSmooth ? 0 : -0.14, vsx: isAutoSmooth ? 0 : 3.4,
            sy: isAutoSmooth ? 0 : 0.08, vsy: isAutoSmooth ? 0 : -1.8,
            ty: isAutoSmooth ? 0 : 8, vty: isAutoSmooth ? 0 : -56,
            lastKickMs: now,
            lastSeenMs: now
          };
          this.captionSlots.push(st);
          if (!isAutoSmooth) anyAnimating = true;
        } else {
          const isNewLine = effectiveText !== st.lastText || st.textEl !== textEl;
          st.winEl = win;
          st.textEl = textEl;
          st.isRollup = isRollup;
          st.lastSeenMs = now;

          if (isNewLine) {
            const dw = targetW - st.w;
            const dh = targetH - st.h;
            st.lastText = effectiveText;
            st.lastTextChangeMs = now;
            if (!isAutoSmooth && now - st.lastKickMs > 40) {
              // Expressive elastic horizontal-vertical stretch-bounce for manual subtitles (kể cả chuyển dòng rất nhanh)
              const dirW = dw >= 0 ? 1 : -1;
              const growMag = Math.min(1, Math.abs(dw) / 140);
              st.vw = Math.max(-950, Math.min(950, st.vw + dw * 3.2));
              st.vh = Math.max(-420, Math.min(420, st.vh + dh * 2.4));
              st.sx = Math.max(-0.15, Math.min(0.15, st.sx - dirW * (0.06 + growMag * 0.05)));
              st.vsx = Math.max(-4.2, Math.min(4.2, st.vsx + dirW * (2.6 + growMag * 1.4)));
              st.sy = Math.max(-0.1, Math.min(0.12, st.sy + dirW * 0.05));
              st.vsy = Math.max(-2.8, Math.min(2.8, st.vsy - dirW * 1.6));
              st.ty = Math.min(8, st.ty + 3.5);
              st.vty = Math.max(-60, st.vty - 36);
              st.lastKickMs = now;
            }
            anyAnimating = true;
          }

          // While dragging subtitle (or on large screen jump), track cursor 1:1 with zero lag!
          if (dragNow || Math.abs(targetCx - st.cx) > 320 || Math.abs(targetCy - st.cy) > 240) {
            st.cx = targetCx; st.vcx = 0;
            st.cy = targetCy; st.vcy = 0;
            if (!dragNow) {
              st.w = targetW; st.vw = 0;
              st.h = targetH; st.vh = 0;
            }
          }
        }
        usedSlots.add(st);

        // Auto-generated captions: critically damped smooth ease-in-out (ζ = 1.0, zero overshoot/bounce)
        // Manual subtitles: underdamped elastic morph spring (visibly stretches & rebounds!)
        const Kb = isAutoSmooth ? 225 : 175;
        const Db = isAutoSmooth ? 30.0 : 14.5;
        st.vcx += (Kb * (targetCx - st.cx) - Db * st.vcx) * stepDt;
        st.cx += st.vcx * stepDt;
        st.vcy += (Kb * (targetCy - st.cy) - Db * st.vcy) * stepDt;
        st.cy += st.vcy * stepDt;
        st.vw += (Kb * (targetW - st.w) - Db * st.vw) * stepDt;
        st.w = Math.max(20, st.w + st.vw * stepDt);
        st.vh += (Kb * (targetH - st.h) - Db * st.vh) * stepDt;
        st.h = Math.max(20, st.h + st.vh * stepDt);

        if (isAutoSmooth) {
          st.sx = 0; st.vsx = 0;
          st.sy = 0; st.vsy = 0;
          st.ty = 0; st.vty = 0;
        } else {
          const Kp = 220;
          const Dp = 14.2;
          st.vsx += (-Kp * st.sx - Dp * st.vsx) * stepDt;
          st.sx = Math.max(-0.18, Math.min(0.18, st.sx + st.vsx * stepDt));
          st.vsy += (-Kp * st.sy - Dp * st.vsy) * stepDt;
          st.sy = Math.max(-0.14, Math.min(0.14, st.sy + st.vsy * stepDt));
          st.vty += (-Kp * st.ty - Dp * st.vty) * stepDt;
          st.ty = Math.max(-12, Math.min(16, st.ty + st.vty * stepDt));
        }

        const moving =
          Math.abs(targetCx - st.cx) > 0.25 || Math.abs(st.vcx) > 1.2 ||
          Math.abs(targetCy - st.cy) > 0.25 || Math.abs(st.vcy) > 1.2 ||
          Math.abs(targetW - st.w) > 0.3 || Math.abs(st.vw) > 1.2 ||
          Math.abs(targetH - st.h) > 0.3 || Math.abs(st.vh) > 1.2 ||
          Math.abs(st.sx) > 0.0015 || Math.abs(st.vsx) > 0.015 ||
          Math.abs(st.sy) > 0.0015 || Math.abs(st.vsy) > 0.015 ||
          Math.abs(st.ty) > 0.15 || Math.abs(st.vty) > 0.8;

        if (moving) {
          anyAnimating = true;
        } else {
          st.cx = targetCx; st.vcx = 0;
          st.cy = targetCy; st.vcy = 0;
          st.w = targetW; st.vw = 0;
          st.h = targetH; st.vh = 0;
          st.sx = 0; st.vsx = 0;
          st.sy = 0; st.vsy = 0;
          st.ty = 0; st.vty = 0;
        }

        const scX = isAutoSmooth ? 1.0 : Math.max(0.82, Math.min(1.18, 1.0 + st.sx));
        const scY = isAutoSmooth ? 1.0 : Math.max(0.86, Math.min(1.14, 1.0 + st.sy));
        if (!isRollup) {
          const txDom = st.cx - targetCx;
          const tyDom = (st.cy - targetCy) + st.ty;
          if (!isAutoSmooth && (Math.abs(txDom) > 0.05 || Math.abs(tyDom) > 0.05 || Math.abs(scX - 1.0) > 0.001 || Math.abs(scY - 1.0) > 0.001)) {
            textEl.style.transform = `translate3d(${txDom.toFixed(2)}px, ${tyDom.toFixed(2)}px, 0) scale(${scX.toFixed(4)}, ${scY.toFixed(4)})`;
          } else if (textEl.style.transform) {
            textEl.style.transform = '';
          }
        }

        const drawnW = st.w * scX;
        const drawnH = st.h * scY;
        const softR = Math.min(Math.min(st.w, st.h) * 0.44, maxCornerR);
        pills.push({
          el: win,
          isCaption: true,
          left: st.cx - drawnW * 0.5,
          top: st.cy + st.ty - drawnH * 0.5,
          width: drawnW,
          height: drawnH,
          scaleX: scX,
          scaleY: scY,
          borderRadius: softR,
          customRadius: softR,
          clickPulse: 0
        });
      }

      // Prune stale unused slots older than 550ms
      this.captionSlots = this.captionSlots.filter((st) => usedSlots.has(st) || (now - st.lastSeenMs < 550));

      return { pills, active: anyAnimating };
    }

    getOpenPopups() {
      if (!currentSettings.targets.settingsPopup) return { settingsEl: null, contextEl: null };

      // 1. Settings menu (cached reference — zero querySelector on hot path!)
      this.ensureSettingsObserver();
      let settingsEl = null;
      let sCand = this.cachedSettingsEl;
      if (!sCand || !sCand.isConnected) {
        sCand = this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
        this.cachedSettingsEl = sCand || null;
      }
      if (sCand && sCand.style.display !== 'none') {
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

      // 2. Right-click context menu & KiraDan popups: use live O(1) HTMLCollection (ZERO full-document querySelectorAll!)
      //    and skip playerEl.getBoundingClientRect() completely unless a menu is actually visible!
      let contextEl = null;
      let danmakuFallback = null;
      if (!this.liveCtxMenus) {
        this.liveCtxMenus = document.getElementsByClassName('ytp-contextmenu');
      }
      const ctxCands = this.liveCtxMenus;
      let pRect = null;
      for (let i = 0; i < ctxCands.length; i++) {
        const cand = ctxCands[i];
        if (!cand || cand.style.display === 'none' || cand.classList.contains('yt-lg-mv-closing')) continue;
        const cs = window.getComputedStyle(cand);
        if (
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          cand.offsetWidth < 30 ||
          cand.offsetHeight < 30
        ) {
          continue;
        }
        if (!pRect) {
          pRect = this.playerEl.getBoundingClientRect();
          if (pRect.width < 100 || pRect.height < 80) break;
        }
        // Guard against Frame-0 unmeasured full-width contextmenu layout flash using untransformed layout size
        // (immune to CSS transform: scale(...) during Liquid Open Morph dot phase!)
        const ow = cand.offsetWidth;
        const oh = cand.offsetHeight;
        if (ow < 80 || oh < 40 || ow > 540 || oh > 720) {
          continue;
        }
        const isMorphingThis = Boolean(this.contextLiquidMorph && this.contextLiquidMorph.el === cand);
        let overlaps = isMorphingThis;
        if (!overlaps) {
          const cr = cand.getBoundingClientRect();
          // Verify this context menu overlaps this player (with generous edge tolerance)
          overlaps =
            cr.right >= pRect.left - 40 &&
            cr.left <= pRect.right + 40 &&
            cr.bottom >= pRect.top - 40 &&
            cr.top <= pRect.bottom + 40;
        }
        if (overlaps) {
          if (cand.classList.contains('ytdm-replies-panel')) {
            if (!danmakuFallback) danmakuFallback = cand;
          } else {
            contextEl = cand;
            break;
          }
        }
      }
      if (!contextEl && danmakuFallback) contextEl = danmakuFallback;

      // 3. Fullscreen Quick Actions Popups: Hỏi AI Gemini / Bình luận (engagement panel), Trò chuyện trực tiếp (Live Chat / Công chiếu), Chia sẻ, & Menu 3 chấm (...)
      const isFsNow = Boolean(document.fullscreenElement || this.playerEl.classList.contains('ytp-fullscreen'));
      let fsAiOpen = false;
      const qaHostEl = this.playerEl.querySelector('.ytp-fullscreen-quick-actions, .ytp-quick-actions-bar');
      if (isFsNow) {
        let sidePanel = document.querySelector(
          'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
        );
        let isLiveChatPanel = false;
        if (!sidePanel) {
          // Không dùng offsetWidth để kiểm tra Live Chat đang mở hay đóng (tránh vòng lặp co giật khi đổi layout!),
          // chỉ kiểm tra thuộc tính DOM :not([collapsed]) và display !== 'none' + tồn tại iframe chat đang hiển thị!
          const liveChat = document.querySelector('ytd-live-chat-frame:not([collapsed])');
          if (liveChat && !liveChat.hidden) {
            const lcs = window.getComputedStyle(liveChat);
            const chatParent = liveChat.parentElement;
            const pcs = chatParent ? window.getComputedStyle(chatParent) : null;
            if (
              lcs.display !== 'none' &&
              lcs.visibility !== 'hidden' &&
              (!pcs || (pcs.display !== 'none' && pcs.visibility !== 'hidden'))
            ) {
              sidePanel = liveChat;
              isLiveChatPanel = true;
            }
          }
        }
        if (sidePanel) {
          fsAiOpen = true;
          sidePanel.classList.add('yt-lg-ext-glass-popup', 'yt-lg-fs-ai-panel');
          if (isLiveChatPanel) {
            this.syncLiveChatIframeGlass(sidePanel, true);
          }
          if (qaHostEl) qaHostEl.classList.add('yt-lg-qa-morphed-hidden');
          // Luôn lưu khung hình sống của hộp bên phải để khi bấm X đóng -> thu giọt lò xo về đúng thanh Tương tác!
          const air = sidePanel.getBoundingClientRect();
          if (air.width >= 140 && air.height >= 140) {
            this.lastFsAiBox = { left: air.left, top: air.top, width: air.width, height: air.height, borderRadius: 22 };
          }
          // Chuyển các thẻ gợi ý nền đen đặc & bong bóng tin nhắn người gửi nền trắng đặc sang kính trong suốt + chữ trắng (chỉ Gemini AI)
          const nowAiPolish = performance.now();
          if (!isLiveChatPanel && (!this.lastAiPolishMs || nowAiPolish - this.lastAiPolishMs > 260)) {
            this.lastAiPolishMs = nowAiPolish;
            const nodes = sidePanel.querySelectorAll('button, [role="button"], div, span');
            for (let ni = 0; ni < nodes.length; ni++) {
              const nd = nodes[ni];
              if (!nd || nd.dataset.ytLgAiStyled) continue;
              if (nd.offsetWidth < 70 || nd.offsetHeight < 24 || nd.offsetHeight > 120) continue;
              const bg = window.getComputedStyle(nd).backgroundColor;
              if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') continue;
              const m = bg.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
              if (!m) continue;
              const r = +m[1];
              const g = +m[2];
              const b = +m[3];
              const a = m[4] == null ? 1 : +m[4];
              if (a < 0.72) continue;
              if (r > 210 && g > 210 && b > 210) {
                nd.dataset.ytLgAiStyled = 'bubble';
                nd.classList.add('yt-lg-ai-user-bubble');
              } else if (r < 58 && g < 58 && b < 58) {
                nd.dataset.ytLgAiStyled = 'card';
                nd.classList.add('yt-lg-ai-glass-card');
              }
            }
          }
          if (!contextEl) {
            if (!sidePanel.dataset.ytdmOriginRect) {
              // Bung giọt kính trực tiếp từ chính thanh Tương tác Fullscreen!
              const qaOrigin = this.lastQuickActionsPillRect
                ? { ...this.lastQuickActionsPillRect, ts: performance.now() }
                : (this.lastQuickActionOrigin && (performance.now() - this.lastQuickActionOrigin.ts) < 2200 ? this.lastQuickActionOrigin : null);
              if (qaOrigin) {
                sidePanel.dataset.ytdmOriginRect = JSON.stringify(qaOrigin);
              }
            }
            contextEl = sidePanel;
          }
        }
        if (!isLiveChatPanel) {
          const liveChatHidden = document.querySelector('ytd-live-chat-frame.yt-lg-fs-ai-panel');
          if (liveChatHidden) this.syncLiveChatIframeGlass(liveChatHidden, false);
        }
        if (!contextEl) {
          const shareDlg = document.querySelector('ytd-popup-container tp-yt-paper-dialog:not([aria-hidden="true"])');
          if (shareDlg && shareDlg.style.display !== 'none' && shareDlg.offsetWidth >= 140 && shareDlg.offsetHeight >= 100) {
            const scs = window.getComputedStyle(shareDlg);
            if (scs.display !== 'none' && scs.visibility !== 'hidden') {
              shareDlg.classList.add('yt-lg-ext-glass-popup', 'yt-lg-fs-share-dialog');
              if (this.lastQuickActionOrigin && !shareDlg.dataset.ytdmOriginRect && (performance.now() - this.lastQuickActionOrigin.ts) < 2200) {
                shareDlg.dataset.ytdmOriginRect = JSON.stringify(this.lastQuickActionOrigin);
              }
              contextEl = shareDlg;
            }
          }
        }
        if (!contextEl) {
          const dd = document.querySelector('ytd-popup-container tp-yt-iron-dropdown:not([aria-hidden="true"])');
          if (dd && dd.style.display !== 'none') {
            const dcs = window.getComputedStyle(dd);
            if (dcs.display !== 'none' && dcs.visibility !== 'hidden') {
              const menuBox = dd.querySelector('ytd-menu-popup-renderer, yt-sheet-view-model, .yt-sheet-view-model-wiz, tp-yt-paper-listbox') || dd;
              if (menuBox && menuBox.offsetWidth >= 80 && menuBox.offsetHeight >= 40) {
                menuBox.classList.add('yt-lg-ext-glass-popup', 'yt-lg-fs-overflow-menu');
                if (this.lastQuickActionOrigin && !menuBox.dataset.ytdmOriginRect && (performance.now() - this.lastQuickActionOrigin.ts) < 2200) {
                  menuBox.dataset.ytdmOriginRect = JSON.stringify(this.lastQuickActionOrigin);
                }
                contextEl = menuBox;
              }
            }
          }
        }
      }
      if (!isFsNow) {
        const liveChatOut = document.querySelector('ytd-live-chat-frame.yt-lg-fs-ai-panel');
        if (liveChatOut) this.syncLiveChatIframeGlass(liveChatOut, false);
      }
      // Khi hộp bên phải (Gemini AI / Bình luận / Trò chuyện trực tiếp) vừa bấm X đóng lại -> chạy animation giọt kính lò xo thu ngược về đúng thanh Tương tác!
      if (this.wasFsAiOpen && !fsAiOpen) {
        this.wasFsAiOpen = false;
        const stalePanels = document.querySelectorAll('.yt-lg-fs-ai-panel');
        for (const spEl of stalePanels) {
          delete spEl.dataset.ytdmOriginRect;
        }
        if (isFsNow && this.lastFsAiBox && this.lastQuickActionsPillRect && !this.closingMoreVideos) {
          this.beginGeminiAiClose(this.lastFsAiBox, this.lastQuickActionsPillRect, qaHostEl);
        } else if (qaHostEl) {
          qaHostEl.classList.remove('yt-lg-qa-morphed-hidden');
        }
      } else if (fsAiOpen) {
        this.wasFsAiOpen = true;
      } else if (!this.closingMoreVideos && qaHostEl && qaHostEl.classList.contains('yt-lg-qa-morphed-hidden')) {
        qaHostEl.classList.remove('yt-lg-qa-morphed-hidden');
      }
      document.documentElement.classList.toggle('yt-lg-fs-ai-overlay', fsAiOpen);

      return { settingsEl, contextEl };
    }

    /* Làm trong suốt nền bên trong same-origin iframe#chatframe của Live Chat / Phát lại cuộc trò chuyện trực tiếp
       khi đang mở dạng kính nổi trong Fullscreen (tự khôi phục nguyên bản khi thoát Fullscreen!) */
    syncLiveChatIframeGlass(liveChatEl, active) {
      if (!liveChatEl) return;
      const iframe = liveChatEl.querySelector('iframe#chatframe, iframe');
      if (!iframe) return;
      const applyToDoc = () => {
        try {
          const doc = iframe.contentDocument;
          if (!doc || !doc.documentElement) return;
          if (active) {
            if (!doc.getElementById('yt-lg-live-chat-glass-css') && doc.head) {
              const st = doc.createElement('style');
              st.id = 'yt-lg-live-chat-glass-css';
              st.textContent = `
                html.yt-lg-chat-glass,
                html.yt-lg-chat-glass body,
                html.yt-lg-chat-glass yt-live-chat-app,
                html.yt-lg-chat-glass yt-live-chat-renderer,
                html.yt-lg-chat-glass yt-live-chat-header-renderer,
                html.yt-lg-chat-glass yt-live-chat-item-list-renderer,
                html.yt-lg-chat-glass yt-live-chat-message-input-renderer,
                html.yt-lg-chat-glass yt-live-chat-restricted-participation-renderer,
                html.yt-lg-chat-glass #chat-messages,
                html.yt-lg-chat-glass #panel-pages,
                html.yt-lg-chat-glass #contents,
                html.yt-lg-chat-glass #item-scroller,
                html.yt-lg-chat-glass #ticker,
                html.yt-lg-chat-glass #input-panel,
                html.yt-lg-chat-glass #top,
                html.yt-lg-chat-glass #separator {
                  background: transparent !important;
                  background-color: transparent !important;
                }
                html.yt-lg-chat-glass yt-live-chat-header-renderer {
                  border-bottom: 1px solid rgba(255, 255, 255, 0.14) !important;
                }
                html.yt-lg-chat-glass #input-panel {
                  border-top: 1px solid rgba(255, 255, 255, 0.14) !important;
                }
                html.yt-lg-chat-glass yt-live-chat-text-message-renderer {
                  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55) !important;
                }
                html.yt-lg-chat-glass #input.yt-live-chat-text-input-field-renderer {
                  color: #ffffff !important;
                }
              `;
              doc.head.appendChild(st);
            }
            doc.documentElement.classList.add('yt-lg-chat-glass');
            // Cầu nối sự kiện kéo giãn (drag-stretch + 3D tilt) & lăn chuột nẩy overscroll từ same-origin iframe#chatframe!
            if (!doc.documentElement.dataset.ytLgInputBridged) {
              doc.documentElement.dataset.ytLgInputBridged = '1';
              const win = iframe.contentWindow;
              const toParentCoords = (ev) => {
                const ir = iframe.getBoundingClientRect();
                return { x: ir.left + (ev.clientX || 0), y: ir.top + (ev.clientY || 0) };
              };
              let iframeDragSuppressUntil = 0;

              doc.addEventListener('pointerdown', (ev) => {
                if (!doc.documentElement.classList.contains('yt-lg-chat-glass') || ev.button !== 0) return;
                const tgt = ev.target;
                if (tgt && typeof tgt.closest === 'function' && tgt.closest('input, textarea, [contenteditable="true"]')) return;
                const pt = toParentCoords(ev);
                this.onPillPointerDown({
                  button: 0,
                  clientX: pt.x,
                  clientY: pt.y,
                  target: liveChatEl,
                  preventDefault: () => ev.preventDefault(),
                  stopPropagation: () => ev.stopPropagation(),
                  stopImmediatePropagation: () => ev.stopImmediatePropagation()
                });
              }, true);

              if (win) {
                win.addEventListener('pointermove', (ev) => {
                  if (!this.pressedPillEl || this.pressedPillEl !== liveChatEl) return;
                  const pt = toParentCoords(ev);
                  this.onPillPointerMove({
                    clientX: pt.x,
                    clientY: pt.y,
                    target: liveChatEl
                  });
                }, { passive: true });

                const onIframeUp = (ev) => {
                  if (!this.pressedPillEl || this.pressedPillEl !== liveChatEl) return;
                  const sp = this.pillSprings.get(liveChatEl);
                  if (sp && sp.dragDist > 6) {
                    iframeDragSuppressUntil = performance.now() + 260;
                  }
                  const pt = toParentCoords(ev);
                  this.onPillPointerUp({
                    type: ev.type,
                    clientX: pt.x,
                    clientY: pt.y,
                    stopPropagation: () => ev.stopPropagation(),
                    stopImmediatePropagation: () => ev.stopImmediatePropagation()
                  });
                };
                win.addEventListener('pointerup', onIframeUp, { capture: true, passive: true });
                win.addEventListener('pointercancel', onIframeUp, { passive: true });
              }

              doc.addEventListener('click', (ev) => {
                if (iframeDragSuppressUntil && performance.now() < iframeDragSuppressUntil) {
                  ev.preventDefault();
                  ev.stopPropagation();
                  ev.stopImmediatePropagation();
                }
              }, true);

              doc.addEventListener('wheel', (ev) => {
                if (!doc.documentElement.classList.contains('yt-lg-chat-glass') || !ev.deltaY) return;
                const dy = ev.deltaY;
                const dir = dy > 0 ? 1 : -1;
                let scroller = null;
                let cur = ev.target;
                while (cur && cur !== doc.documentElement) {
                  if (cur.scrollHeight > cur.clientHeight + 2) {
                    const oy = (iframe.contentWindow || window).getComputedStyle(cur).overflowY;
                    if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
                      scroller = cur;
                      break;
                    }
                  }
                  cur = cur.parentElement;
                }
                if (scroller) {
                  const atTop = scroller.scrollTop <= 2;
                  const atBottom = (scroller.scrollTop + scroller.clientHeight) >= (scroller.scrollHeight - 2);
                  if ((dir < 0 && !atTop) || (dir > 0 && !atBottom)) return;
                }
                ev.preventDefault();
                const sp = this.getOrCreateSpring(liveChatEl);
                const pushDir = -dir;
                const mag = Math.min(1.5, Math.max(0.45, Math.abs(dy) / 85));
                sp.vty = Math.max(-360, Math.min(360, sp.vty + pushDir * 135 * mag));
                sp.ty = Math.max(-24, Math.min(24, sp.ty + pushDir * 4.5 * mag));
                sp.vsy = Math.min(1.6, sp.vsy + 0.42 * mag);
                sp.sy = Math.min(0.11, sp.sy + 0.018 * mag);
                sp.vsx = Math.max(-0.9, sp.vsx - 0.16 * mag);
                sp.sx = Math.max(-0.05, sp.sx - 0.007 * mag);
                sp.vrx = Math.max(-160, Math.min(160, sp.vrx - pushDir * 48 * mag));
                playGlassHaptic('overscroll', pushDir);
                if (this.isSleeping) this.wakeFromSleep();
                this.markDirty(36);
                this.ensureLoop();
              }, { capture: true, passive: false });
            }
          } else {
            doc.documentElement.classList.remove('yt-lg-chat-glass');
          }
        } catch (_err) { /* ignore cross-origin or transient about:blank */ }
      };
      applyToDoc();
      if (active && !iframe.dataset.ytLgChatBound) {
        iframe.dataset.ytLgChatBound = '1';
        iframe.addEventListener('load', () => {
          if (document.documentElement.classList.contains('yt-lg-fs-ai-overlay')) {
            applyToDoc();
          }
        });
      }
    }

    /* Harvest recommended videos from YouTube's live DOM for the Fullscreen centered More Videos modal */
    collectRecommendedVideos() {
      const seen = new Set();
      const out = [];
      const curVid = new URLSearchParams(window.location.search).get('v') || '';
      const addItem = (href, title, channel, meta, dur, thumb, linkEl) => {
        if (!href || !title) return;
        let vid = '';
        try {
          const u = new URL(href, window.location.origin);
          vid = u.searchParams.get('v') || u.pathname;
        } catch (_err) {
          vid = href;
        }
        if (!vid || vid === curVid || seen.has(vid)) return;
        seen.add(vid);
        let imgSrc = thumb || '';
        if ((!imgSrc || imgSrc.startsWith('data:')) && /^[a-zA-Z0-9_-]{11}$/.test(vid)) {
          imgSrc = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        }
        out.push({
          href,
          title: title.replace(/\s+/g, ' ').trim(),
          channel: (channel || '').replace(/\s+/g, ' ').trim(),
          meta: (meta || '').replace(/\s+/g, ' ').trim(),
          dur: (dur || '').replace(/\s+/g, ' ').trim(),
          thumb: imgSrc,
          linkEl: linkEl || null
        });
      };

      const selectors = [
        '#secondary yt-lockup-view-model',
        '#secondary ytd-compact-video-renderer',
        'ytd-watch-next-secondary-results-renderer yt-lockup-view-model',
        'ytd-watch-next-secondary-results-renderer ytd-compact-video-renderer',
        '.ytp-fullscreen-grid-stills-container .ytp-modern-videowall-still',
        '.ytp-videowall-still'
      ];
      const nodes = document.querySelectorAll(selectors.join(', '));
      for (const node of nodes) {
        if (out.length >= 24) break;
        const link = node.matches('a[href]')
          ? node
          : (node.querySelector('a#thumbnail[href], a.yt-lockup-view-model__content-image[href], a[href*="/watch?v="], a[href*="/shorts/"]'));
        if (!link) continue;
        const href = link.getAttribute('href') || link.href;
        const titleEl = node.querySelector('#video-title, .yt-lockup-metadata-view-model__title, h3 a, .ytp-modern-videowall-still-info-title, .ytp-videowall-still-info-title');
        const title = (titleEl && (titleEl.textContent || titleEl.getAttribute('title'))) || link.getAttribute('title') || '';
        const chEl = node.querySelector('#channel-name yt-formatted-string, .yt-content-metadata-view-model__metadata-row:first-child, .ytp-modern-videowall-still-info-author, .ytp-videowall-still-info-author');
        const metaEl = node.querySelector('#metadata-line, .yt-content-metadata-view-model__metadata-row:nth-child(2), .ytp-modern-videowall-still-info-view-count');
        const durEl = node.querySelector('ytd-thumbnail-overlay-time-status-renderer #text, .badge-shape-wiz__text, .yt-badge-shape__text, .ytp-modern-videowall-still-info-duration, .ytp-videowall-still-info-duration');
        const imgEl = node.querySelector('img');
        const thumb = (imgEl && (imgEl.currentSrc || imgEl.src)) || '';
        addItem(href, title, chEl ? chEl.textContent : '', metaEl ? metaEl.textContent : '', durEl ? durEl.textContent : '', thumb, link);
      }
      return out;
    }

    computeMoreVideosTargetCircle(anchorBtn) {
      const saved = this.lastMoreVideosAnchorRect;
      const pad = currentSettings.shapePaddingPx || 0;
      const controlsRect = this.chromeControls ? this.chromeControls.getBoundingClientRect() : null;
      const fallbackH = controlsRect && controlsRect.height >= 28 ? Math.max(36, Math.min(54, controlsRect.height * 0.82)) : 44;
      let d = saved && saved.d >= 16 ? saved.d : Math.max(12, fallbackH + pad * 2);
      let cx = saved && Number.isFinite(saved.cx) ? saved.cx : 0;
      let cy = saved && Number.isFinite(saved.cy) ? saved.cy : 0;
      if (anchorBtn && anchorBtn.isConnected && typeof anchorBtn.getBoundingClientRect === 'function') {
        const ar = anchorBtn.getBoundingClientRect();
        if (ar.width >= 10 && ar.height >= 10) {
          const glyph = anchorBtn.querySelector(':scope > svg, :scope > img');
          const gr = glyph ? glyph.getBoundingClientRect() : null;
          cx = (gr && gr.width >= 8 && gr.width <= ar.width + 2)
            ? (gr.left + gr.width * 0.5)
            : (ar.left + ar.width * 0.5);
          if (!saved || !Number.isFinite(saved.cy)) {
            cy = ar.top + ar.height * 0.5;
          }
          if (!saved || saved.d < 16) {
            const baseD = Math.max(fallbackH * 0.85, Math.min(fallbackH, Math.max(ar.width, ar.height)));
            d = Math.max(12, baseD + pad * 2);
          }
        }
      }
      if (!Number.isFinite(cx) || cx <= 0 || !Number.isFinite(cy) || cy <= 0) {
        const pr = this.playerEl.getBoundingClientRect();
        cx = pr.left + pr.width * 0.5;
        cy = pr.bottom - 28;
      }
      return { cx, cy, d, left: cx - d * 0.5, top: cy - d * 0.5, width: d, height: d };
    }

    openMoreVideosModal(anchorBtn) {
      if (this.disposed || !this.playerEl) return;
      if (this.moreVideosPanel && this.moreVideosPanel.isConnected) {
        this.closeMoreVideosModal(false);
        return;
      }
      // Nếu đang thu gọn giọt nước dở mà bấm mở lại: bắt đúng toạ độ/kích thước giọt đang bay để bung ngược mượt 0ms!
      let liveReopenRect = null;
      if (this.closingMoreVideos) {
        const cm = this.closingMoreVideos;
        liveReopenRect = {
          left: cm.cx - cm.w * 0.5,
          top: cm.cy - cm.h * 0.5,
          width: cm.w,
          height: cm.h
        };
        if (!anchorBtn && cm.anchorBtn && cm.anchorBtn.isConnected) {
          anchorBtn = cm.anchorBtn;
        }
        this.finishMoreVideosClose(true);
      }
      const pRect = this.playerEl.getBoundingClientRect();
      if (pRect.width < 200 || pRect.height < 200) return;

      const panelW = Math.round(Math.max(360, Math.min(540, pRect.width * 0.42)));
      const panelH = Math.round(Math.max(340, Math.min(720, pRect.height * 0.74)));
      const panelL = Math.round((pRect.width - panelW) * 0.5);
      const panelT = Math.round((pRect.height - panelH) * 0.48);

      const panel = document.createElement('div');
      panel.className = 'ytp-popup ytp-contextmenu yt-lg-more-videos-panel';
      panel.style.left = `${panelL}px`;
      panel.style.top = `${panelT}px`;
      panel.style.width = `${panelW}px`;
      panel.style.height = `${panelH}px`;

      if (anchorBtn && typeof anchorBtn.getBoundingClientRect === 'function') {
        const targetCircle = liveReopenRect || this.computeMoreVideosTargetCircle(anchorBtn);
        if (targetCircle.width >= 10 && targetCircle.height >= 10) {
          panel.dataset.ytdmOriginRect = JSON.stringify({
            left: targetCircle.left,
            top: targetCircle.top,
            width: targetCircle.width,
            height: targetCircle.height,
            ts: performance.now()
          });
        }
        this.moreVideosAnchorBtn = anchorBtn;
        anchorBtn.classList.add('yt-lg-mv-anchor-hidden');
      }

      const header = document.createElement('div');
      header.className = 'yt-lg-mv-header';
      const titleEl = document.createElement('div');
      titleEl.className = 'yt-lg-mv-title';
      titleEl.textContent = i18nT('moreVideosTitle');
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'yt-lg-mv-close';
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closeMoreVideosModal(false);
      });
      header.append(titleEl, closeBtn);

      const list = document.createElement('div');
      list.className = 'yt-lg-mv-list';
      list.addEventListener('wheel', (e) => {
        e.stopPropagation();
      }, { passive: true });

      const items = this.collectRecommendedVideos();
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'yt-lg-mv-empty';
        empty.textContent = i18nT('moreVideosEmpty');
        list.appendChild(empty);
      } else {
        for (const it of items) {
          const card = document.createElement('a');
          card.className = 'yt-lg-mv-card';
          card.href = it.href;

          const thumbWrap = document.createElement('div');
          thumbWrap.className = 'yt-lg-mv-thumb-wrap';
          if (it.thumb) {
            const img = document.createElement('img');
            img.className = 'yt-lg-mv-thumb';
            img.src = it.thumb;
            img.loading = 'lazy';
            img.alt = '';
            thumbWrap.appendChild(img);
          }
          if (it.dur) {
            const durSpan = document.createElement('span');
            durSpan.className = 'yt-lg-mv-dur';
            durSpan.textContent = it.dur;
            thumbWrap.appendChild(durSpan);
          }

          const info = document.createElement('div');
          info.className = 'yt-lg-mv-info';
          const vTitle = document.createElement('div');
          vTitle.className = 'yt-lg-mv-vtitle';
          vTitle.textContent = it.title;
          info.appendChild(vTitle);
          if (it.channel) {
            const ch = document.createElement('div');
            ch.className = 'yt-lg-mv-ch';
            ch.textContent = it.channel;
            info.appendChild(ch);
          }
          if (it.meta) {
            const mt = document.createElement('div');
            mt.className = 'yt-lg-mv-meta';
            mt.textContent = it.meta;
            info.appendChild(mt);
          }

          card.append(thumbWrap, info);
          card.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.closeMoreVideosModal(true);
            if (it.linkEl && it.linkEl.isConnected) {
              it.linkEl.click();
            } else {
              window.location.href = it.href;
            }
          });
          list.appendChild(card);
        }
      }

      panel.append(header, list);
      panel.addEventListener('click', (e) => e.stopPropagation());
      panel.addEventListener('mousedown', (e) => e.stopPropagation());

      this.moreVideosPanel = panel;
      this.playerEl.appendChild(panel);
      this.wakeFromSleep();
      this.markDirty(36);
      this.renderFrame(true);
      this.ensureLoop();
    }

    finishMoreVideosClose(keepAnchorHidden = false) {
      const cm = this.closingMoreVideos;
      this.closingMoreVideos = null;
      if (!cm) return;
      if (cm.panel) {
        this.cancelPopupTransform(cm.panel);
        if (cm.panel.parentElement) cm.panel.remove();
      }
      if (!keepAnchorHidden && cm.anchorBtn && cm.anchorBtn.isConnected) {
        cm.anchorBtn.classList.remove(cm.hideClass || 'yt-lg-mv-anchor-hidden');
      }
      if (this.contextCanvas && !this.activeContextEl) {
        this.contextCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
        this.contextCanvas.style.transform = '';
      }
      this.lastContextGeometrySig = '';
      this.wasContextOpen = false;
      this.lastContextEl = null;
      this.layoutDirty = true;
      this.cachedSnapshot = null;
      this.markDirty(12);
    }

    beginGeminiAiClose(fromBox, qaRect, qaHostEl) {
      if (!fromBox || !qaRect) return;
      const nowMs = performance.now();
      playGlassHaptic('close', -1);
      if (qaHostEl && qaHostEl.isConnected) {
        qaHostEl.classList.add('yt-lg-qa-morphed-hidden');
      }
      const startCx = fromBox.left + fromBox.width * 0.5;
      const startCy = fromBox.top + fromBox.height * 0.5;
      const minCanvasW = Math.ceil(Math.max(fromBox.width, qaRect.width) + 140);
      const minCanvasH = Math.ceil(Math.max(fromBox.height, qaRect.height) + 140);
      this.closingMoreVideos = {
        isGlassOnly: true,
        panel: null,
        anchorBtn: qaHostEl || null,
        hideClass: 'yt-lg-qa-morphed-hidden',
        restRect: fromBox,
        startW: fromBox.width,
        startH: fromBox.height,
        startR: fromBox.borderRadius || 22,
        cx: startCx,
        cy: startCy,
        vcx: 0,
        vcy: 85,
        w: fromBox.width,
        h: fromBox.height,
        vw: 0,
        vh: 0,
        targetCx: qaRect.cx,
        targetCy: qaRect.cy,
        targetW: qaRect.width,
        targetH: qaRect.height,
        targetD: qaRect.height,
        startMs: nowMs,
        lastMs: nowMs,
        fixedW: Math.ceil(minCanvasW / 32) * 32,
        fixedH: Math.ceil(minCanvasH / 32) * 32,
        lastCanvasLeft: NaN,
        lastCanvasTop: NaN,
        lastCanvasW: 0,
        lastCanvasH: 0
      };
      this.wasContextOpen = false;
      this.lastContextEl = null;
      this.wakeFromSleep();
      this.markDirty(72);
      this.ensureLoop();
    }

    closeMoreVideosModal(immediate = false) {
      const panel = this.moreVideosPanel;
      const anchorBtn = this.moreVideosAnchorBtn;
      this.moreVideosPanel = null;
      this.moreVideosAnchorBtn = null;

      if (immediate) {
        if (this.closingMoreVideos) {
          this.finishMoreVideosClose(false);
        }
        if (this.contextLiquidMorph && this.contextLiquidMorph.el === panel) {
          this.cleanupLiquidOpenMorph(this.contextLiquidMorph, true);
          this.contextLiquidMorph = null;
        }
        if (panel && panel.parentElement) panel.remove();
        if (anchorBtn && anchorBtn.isConnected) {
          anchorBtn.classList.remove('yt-lg-mv-anchor-hidden');
        }
        this.layoutDirty = true;
        this.cachedSnapshot = null;
        this.markDirty(12);
        return;
      }

      if (!panel || !panel.isConnected) {
        if (!this.closingMoreVideos && anchorBtn && anchorBtn.isConnected) {
          anchorBtn.classList.remove('yt-lg-mv-anchor-hidden');
        }
        return;
      }

      // Lấy đúng khung hình sống (nếu bấm đóng giữa chừng lúc đang mở giọt nước -> lấy pose sống không nhảy khung!)
      let startBox = null;
      const nowMs = performance.now();
      const controlsRect = this.chromeControls ? this.chromeControls.getBoundingClientRect() : { height: 48 };
      const isBigMode = this.playerEl.classList.contains('ytp-big-mode') || controlsRect.height >= 56;
      const baseRadius = isBigMode ? 24 : 22;

      const prevRec = this.popupAnims.get(panel);
      if (prevRec) prevRec.effect.setKeyframes([]);
      else if (panel.style.transform) panel.style.transform = '';
      const restRect = panel.getBoundingClientRect();

      if (this.contextLiquidMorph && this.contextLiquidMorph.el === panel) {
        const pose = this.evaluateLiquidOpenMorph(this.contextLiquidMorph, restRect, baseRadius, nowMs);
        if (pose && !pose.done && pose.box) {
          startBox = { ...pose.box };
        }
        this.cleanupLiquidOpenMorph(this.contextLiquidMorph, true);
        this.contextLiquidMorph = null;
      }
      if (!startBox) {
        startBox = {
          left: restRect.left,
          top: restRect.top,
          width: restRect.width,
          height: restRect.height,
          borderRadius: baseRadius
        };
      }

      const target = this.computeMoreVideosTargetCircle(anchorBtn);
      playGlassHaptic('close', -1);

      panel.classList.add('yt-lg-mv-closing');
      panel.style.pointerEvents = 'none';

      const startCx = startBox.left + startBox.width * 0.5;
      const startCy = startBox.top + startBox.height * 0.5;
      const minCanvasW = Math.ceil(Math.max(startBox.width, target.d) + 140);
      const minCanvasH = Math.ceil(Math.max(startBox.height, target.d) + 140);

      // Thu gọn thật bằng lò xo vật lý (underdamped spring) + biến hình góc bo tròn thành hình tròn 100%
      // trên đúng 1 giọt kính WebGL duy nhất — bay xuống nẩy theo hướng bị đẩy về đúng nút ^, không fake!
      this.closingMoreVideos = {
        panel,
        anchorBtn,
        restRect,
        startW: startBox.width,
        startH: startBox.height,
        startR: startBox.borderRadius || baseRadius,
        cx: startCx,
        cy: startCy,
        vcx: 0,
        vcy: 75,
        w: startBox.width,
        h: startBox.height,
        vw: 0,
        vh: 0,
        targetCx: target.cx,
        targetCy: target.cy,
        targetD: target.d,
        startMs: nowMs,
        lastMs: nowMs,
        fixedW: Math.ceil(minCanvasW / 32) * 32,
        fixedH: Math.ceil(minCanvasH / 32) * 32,
        lastCanvasLeft: NaN,
        lastCanvasTop: NaN,
        lastCanvasW: 0,
        lastCanvasH: 0
      };
      this.wasContextOpen = false;
      this.lastContextEl = null;
      this.wakeFromSleep();
      this.markDirty(72);
      this.ensureLoop();
    }

    stepClosingMoreVideos(video, videoRect, dpr, isClearCtx, isBlurCtx, marginPx) {
      const cm = this.closingMoreVideos;
      if (!cm) return false;
      const now = performance.now();
      const dt = Math.min(0.032, Math.max(0.001, (now - cm.lastMs) / 1000));
      cm.lastMs = now;
      const elapsed = now - cm.startMs;

      // Cập nhật tâm nút đích realtime (trường hợp resize)
      if (!cm.isGlassOnly && cm.anchorBtn && cm.anchorBtn.isConnected) {
        const liveTarget = this.computeMoreVideosTargetCircle(cm.anchorBtn);
        cm.targetCx = liveTarget.cx;
        cm.targetCy = liveTarget.cy;
        cm.targetD = liveTarget.d;
      }
      const targetW = cm.targetW || cm.targetD;
      const targetH = cm.targetH || cm.targetD;

      // Lò xo vị trí underdamped (zeta ≈ 0.55) -> lao xuống theo quán tính, lố nhẹ theo hướng bị đẩy rồi nẩy ngược lên!
      const kPos = 290;
      const dPos = 18.8;
      cm.vcx += (-kPos * (cm.cx - cm.targetCx) - dPos * cm.vcx) * dt;
      cm.vcy += (-kPos * (cm.cy - cm.targetCy) - dPos * cm.vcy) * dt;
      cm.cx += cm.vcx * dt;
      cm.cy += cm.vcy * dt;

      // Lò xo kích thước siết nhanh hơn lò xo vị trí (kSize = 375) -> hộp thu thành giọt tròn/viên thuốc thật TRƯỚC KHI chạm đáy nẩy!
      const kSize = 375;
      const dSize = 24.2;
      cm.vw += (-kSize * (cm.w - targetW) - dSize * cm.vw) * dt;
      cm.vh += (-kSize * (cm.h - targetH) - dSize * cm.vh) * dt;
      cm.w = Math.max(targetW * 0.72, cm.w + cm.vw * dt);
      cm.h = Math.max(targetH * 0.72, cm.h + cm.vh * dt);

      // Squash & stretch vật lý theo hướng vận tốc & cú nẩy đẩy xuống ở đáy
      const overshootY = cm.cy - cm.targetCy;
      const sizeSpan = Math.max(24, Math.max(cm.startW - targetW, cm.startH - targetH));
      const sizeFrac = Math.max(0, Math.min(1, Math.max(cm.w - targetW, cm.h - targetH) / sizeSpan));
      const nearCircle = 1 - Math.min(1, sizeFrac * 1.45);
      // Khi giọt chạm đáy bị đẩy lố xuống (overshootY > 0): ép dẹt ngang nhẹ, bật lên thì vươn dọc nhẹ!
      const impactSquash = nearCircle * Math.max(-0.14, Math.min(0.18, overshootY * 0.011));
      const flightStretch = Math.max(-0.08, Math.min(0.14, (cm.vcy / 1600) * (1 - Math.abs(impactSquash) * 3)));
      const drawW = Math.max(16, cm.w * (1 + impactSquash - flightStretch * 0.45));
      const drawH = Math.max(16, cm.h * (1 - impactSquash * 0.85 + flightStretch));

      // Biến hình góc bo tròn mượt liên tục từ 22px -> tròn/capsule 100% (min(w, h) * 0.5)
      const pillR = Math.min(drawW, drawH) * 0.5;
      const roundMix = 1 - Math.pow(sizeFrac, 0.52);
      const curR = Math.min(pillR, cm.startR * (1 - roundMix) + pillR * roundMix);

      // Biến dạng giọt nước lỏng (teardrop SDF warp) khi đang lao tốc độ cao
      const spd = Math.hypot(cm.vcx, cm.vcy);
      const warpMag = Math.max(0, Math.min(1, (spd - 140) / 1150)) * Math.max(0.18, sizeFrac * 0.95 + 0.15);
      let warp = null;
      let warpPad = 0;
      if (warpMag > 0.025 && spd > 1) {
        const ux = cm.vcx / spd;
        const uy = cm.vcy / spd;
        const shearX = Math.max(-0.36, Math.min(0.36, ux * uy * 0.34 * warpMag));
        const shearY = Math.max(-0.16, Math.min(0.16, ux * uy * 0.12 * warpMag));
        const taperY = Math.max(-0.28, Math.min(0.28, uy * 0.24 * warpMag));
        const taperX = Math.max(-0.18, Math.min(0.18, ux * 0.14 * warpMag));
        warp = [shearX, shearY, taperY, taperX];
        warpPad = Math.ceil(Math.max(drawW, drawH) * (Math.abs(shearX) + Math.abs(shearY)) * 0.5 + 18);
      }

      const box = {
        left: cm.cx - drawW * 0.5,
        top: cm.cy - drawH * 0.5,
        width: drawW,
        height: drawH,
        borderRadius: curR
      };

      // Điều kiện kết thúc: giọt đã nẩy xong và dừng khớp 1:1 với nút/thanh đích
      const settled =
        elapsed > 140 &&
        Math.abs(cm.cx - cm.targetCx) < 0.65 &&
        Math.abs(cm.cy - cm.targetCy) < 0.65 &&
        Math.abs(cm.w - targetW) < 0.85 &&
        Math.abs(cm.h - targetH) < 0.85 &&
        Math.abs(cm.vcx) < 16 &&
        Math.abs(cm.vcy) < 16 &&
        Math.abs(cm.vw) < 18 &&
        Math.abs(cm.vh) < 18;

      if (settled || elapsed > 760 || (!cm.isGlassOnly && (!cm.panel || !cm.panel.isConnected))) {
        this.finishMoreVideosClose(false);
        return true;
      }

      // Nội dung bên trong hộp tan mượt vào kính lỏng trong ~135ms đầu, cắt theo đúng đường biên giọt nước
      const contentOpac = Math.max(0, Math.min(1, Math.pow(sizeFrac, 1.25) * (1 - Math.min(1, elapsed / 145))));
      const contentBlur = (1 - contentOpac) * 5.0;

      if (isBlurCtx && !cm.isGlassOnly && cm.panel) {
        // Chế độ Standard Blur: biến hình trực tiếp chính hộp panel thành hình tròn thật + lò xo nẩy!
        const pRect = this.playerEl.getBoundingClientRect();
        const panel = cm.panel;
        this.cancelPopupTransform(panel);
        panel.style.left = `${(box.left - pRect.left).toFixed(2)}px`;
        panel.style.top = `${(box.top - pRect.top).toFixed(2)}px`;
        panel.style.width = `${box.width.toFixed(2)}px`;
        panel.style.height = `${box.height.toFixed(2)}px`;
        panel.style.setProperty('--yt-lg-morph-r', `${curR.toFixed(2)}px`);
        panel.style.opacity = '1';
        panel.style.filter = '';
        panel.style.removeProperty('clip-path');
        const kids = panel.children;
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (!ch || ch.nodeType !== 1) continue;
          ch.style.opacity = contentOpac < 0.005 ? '0' : contentOpac.toFixed(3);
          ch.style.filter = contentOpac > 0.01 && contentBlur >= 0.4 ? `blur(${contentBlur.toFixed(1)}px)` : '';
        }
        if (this.contextCanvas) {
          this.contextCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
        }
      } else {
        // Chế độ Liquid Glass / Clear (hoặc đóng hộp Gemini AI): dựng trực tiếp giọt kính trên contextCanvas WebGL!
        const panel = cm.panel;
        if (panel) {
          if (contentOpac <= 0.004) {
            panel.style.opacity = '0';
            panel.style.filter = '';
          } else {
            const rest = cm.restRect;
            const restCx = rest.left + rest.width * 0.5;
            const restCy = rest.top + rest.height * 0.5;
            const sx = drawW / Math.max(1, rest.width);
            const sy = drawH / Math.max(1, rest.height);
            const orig = `${(rest.width * 0.5).toFixed(1)}px ${(rest.height * 0.5).toFixed(1)}px`;
            const tr = `translate3d(${(cm.cx - restCx).toFixed(2)}px, ${(cm.cy - restCy).toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
            this.setPopupTransform(panel, tr, orig);
            panel.style.setProperty('--yt-lg-morph-r', `${(curR / Math.max(0.22, Math.min(sx, sy))).toFixed(2)}px`);
            panel.style.setProperty('clip-path', this.buildDropletClipPolygon(box, warp), 'important');
            panel.style.opacity = contentOpac.toFixed(3);
            panel.style.filter = contentBlur >= 0.4 ? `blur(${contentBlur.toFixed(1)}px)` : '';
          }
        }

        const hasCtxCanvas = this.ensureContextCanvas(panel || (cm.isGlassOnly ? { classList: { contains: () => true } } : null));
        if (hasCtxCanvas) {
          this.contextCanvas.style.transform = '';
          this.contextCanvas.style.zIndex = cm.isGlassOnly ? '2204' : '2019';
          const needMargin = Math.max(marginPx, warpPad + 14);
          const reqW = Math.ceil(drawW + needMargin * 2);
          const reqH = Math.ceil(drawH + needMargin * 2);
          if (reqW > cm.fixedW) cm.fixedW = Math.ceil(reqW / 32) * 32;
          if (reqH > cm.fixedH) cm.fixedH = Math.ceil(reqH / 32) * 32;
          const cLeft = Math.floor(cm.cx - cm.fixedW * 0.5);
          const cTop = Math.floor(cm.cy - cm.fixedH * 0.5);
          const cW = cm.fixedW;
          const cH = cm.fixedH;
          if (cm.lastCanvasLeft !== cLeft || cm.lastCanvasTop !== cTop || cm.lastCanvasW !== cW || cm.lastCanvasH !== cH) {
            this.contextCanvas.style.left = `${cLeft}px`;
            this.contextCanvas.style.top = `${cTop}px`;
            this.contextCanvas.style.width = `${cW}px`;
            this.contextCanvas.style.height = `${cH}px`;
            cm.lastCanvasLeft = cLeft;
            cm.lastCanvasTop = cTop;
            cm.lastCanvasW = cW;
            cm.lastCanvasH = cH;
          }
          this.contextCanvas.classList.add('yt-lg-morphing', 'yt-lg-visible');
          this.lastContextGeometrySig = '';
          if (isClearCtx || this.contextRenderer.updateSource(video, this.videoFrameId)) {
            this.contextRenderer.resize(cW, cH, dpr, this.getEffectiveBlurDownscale(), isClearCtx);
            this.contextRenderer.render({
              dpr,
              canvasRect: { left: cLeft, top: cTop, width: cW, height: cH },
              videoRect,
              pills: [
                {
                  x: box.left - cLeft,
                  y: box.top - cTop,
                  width: box.width,
                  height: box.height,
                  scaleX: 1,
                  scaleY: 1,
                  borderRadius: curR,
                  customRadius: curR,
                  warp,
                  warpPad,
                  clickPulse: 0
                }
              ],
              pointer: this.pointer,
              settings: currentSettings
            });
          }
        }
      }

      return true;
    }

    toggleMoreVideosModal(anchorBtn) {
      if (this.moreVideosPanel && this.moreVideosPanel.isConnected) {
        this.closeMoreVideosModal(false);
      } else {
        this.openMoreVideosModal(anchorBtn);
      }
    }

    beginSettingsClose(el) {
      if (!el || !el.isConnected) return;
      const prevMorph = this.settingsLiquidMorph;
      const interruptedOpen = Boolean(prevMorph);
      const fromBox = prevMorph && prevMorph.lastBox ? { ...prevMorph.lastBox } : null;
      this.settingsLiquidMorph = null;
      if (prevMorph) {
        this.cleanupLiquidOpenMorph(prevMorph, true);
      }

      this.pillSprings.delete(el);
      this.wasSettingsOpen = false;
      this.resetPopupMorph();

      el.classList.add('yt-lg-popup-closing');
      playGlassHaptic('close', -1);
      const r = el.getBoundingClientRect();
      const launchDist = Math.min(240, Math.max(135, Math.round((r.height || 220) * 0.72 + 48)));

      let startU = 1.0;
      if (interruptedOpen && fromBox) {
        const gearSize = 44;
        const hProg = (fromBox.height - gearSize) / Math.max(24, (r.height || 240) - gearSize);
        startU = Math.max(0.18, Math.min(1.0, hProg));
      } else if (interruptedOpen) {
        startU = 0.65;
      }
      // Khi ngắt ngang giữa lúc đang bung mở (giống vuốt thanh điều hướng iPhone lúc app đang mở dở):
      // KHÔNG đẩy lên thêm một nhịp nào nữa — lập tức giật ngược với vận tốc âm (-6.2) chạy lẹ về nút Cài đặt!
      // Khi đóng từ trạng thái đã mở hẳn: giữ nguyên đường cong anticipate-and-slam cũ.
      const initVel = interruptedOpen ? -6.2 : 2.55;
      this.closingSettings = {
        el,
        u: startU,
        startU,
        vel: initVel,
        interruptedOpen,
        fromBox,
        lastBox: fromBox ? { ...fromBox } : null,
        lastMs: performance.now(),
        startMs: performance.now(),
        duration: 240,
        absorbed: false,
        launchDist
      };
      this.markDirty(56);
    }

    finishSettingsClose(forReopen = false) {
      const cs = this.closingSettings;
      this.closingSettings = null;
      if (cs && cs.el) {
        cs.el.classList.remove('yt-lg-popup-closing');
        cs.el.style.opacity = '';
        if (!forReopen) {
          this.cancelPopupTransform(cs.el);
        }
      }
      if (this.popupCanvas) {
        this.popupCanvas.style.opacity = '';
        if (!forReopen) {
          this.popupCanvas.style.transform = '';
          this.popupCanvas.classList.remove('yt-lg-visible');
          this.lastPopupGeometrySig = '';
        }
      }
    }

    findSettingsAnchorPill(pillsViewport) {
      if (!pillsViewport || pillsViewport.length === 0 || !this.chromeControls) return null;
      const gearBtn = this.chromeControls.querySelector('.ytp-settings-button');
      let anchorPill = null;
      if (gearBtn) {
        for (let i = 0; i < pillsViewport.length; i++) {
          const p = pillsViewport[i];
          if (p.el && (p.el === gearBtn || p.el.contains(gearBtn))) {
            anchorPill = p;
            break;
          }
        }
      }
      if (!anchorPill) {
        for (let i = 0; i < pillsViewport.length; i++) {
          const p = pillsViewport[i];
          if (p.el && p.el.classList && (p.el.classList.contains('ytp-right-controls') || p.el.classList.contains('ytp-right-controls-left') || p.el.classList.contains('ytp-right-controls-right'))) {
            anchorPill = p;
            break;
          }
        }
      }
      if (!anchorPill) return null;
      let gearCx = anchorPill.left + anchorPill.width * 0.5;
      if (gearBtn && isElementVisible(gearBtn)) {
        const gr = gearBtn.getBoundingClientRect();
        if (gr.width > 4) gearCx = gr.left + gr.width * 0.5;
      }
      return { pill: anchorPill, gearCx };
    }

    computeSettingsLiquidMorphPose(u, restRect, anchorPill, gearCx, baseRadius, vel = 0, isClosing = false) {
      const clamp01 = (v) => (v < 0 ? 0 : (v > 1 ? 1 : v));
      const smoothstep = (e0, e1, x) => {
        const t = clamp01((x - e0) / Math.max(1e-4, e1 - e0));
        return t * t * (3 - 2 * t);
      };

      const tLin = clamp01(u);
      const over = isClosing
        ? Math.max(-0.04, Math.min(0.14, u - 1.0))
        : Math.max(-0.16, Math.min(0.28, u - 1.0));

      // Droplet starts/ends nestled cleanly inside the Settings button (strictly above bottom rim!)
      const startW = Math.min(
        restRect.width * 0.34,
        Math.max(anchorPill.height * (isClosing ? 0.96 : 1.12), 40)
      );
      const startH = anchorPill.height * 0.80;
      const startCx = Math.max(
        anchorPill.left + startW * 0.5 + 2,
        Math.min(anchorPill.left + anchorPill.width - startW * 0.5 - 2, gearCx)
      );
      const startBottom = anchorPill.top + anchorPill.height * 0.5 + startH * 0.5;

      const restCx = restRect.left + restRect.width * 0.5;
      const restCy = restRect.top + restRect.height * 0.5;
      const restBottom = restRect.bottom;

      let curW, curH, curCx, curBottom, morphK, domOpacity;
      if (isClosing) {
        // Anticipate-and-slam suction: brief crisp upward wind-up at apex (over > 0),
        // then funnels narrow & rockets straight down at peak speed into Settings!
        const speedMag = Math.min(1.0, Math.max(0, -vel / 12.0));
        const suckWave = Math.sin(Math.min(1, tLin / 0.88) * Math.PI) * (0.65 + 0.55 * speedMag);
        const wT = Math.pow(tLin, 1.38);
        const hT = Math.pow(tLin, 0.90);
        const dropT = Math.pow(tLin, 0.86);
        const apexLift = over > 0 ? over * 52 : 0;
        curW = Math.max(24, (startW + (restRect.width - startW) * wT) * (1 - suckWave * 0.18 + Math.max(0, over) * 0.25));
        curH = Math.max(24, (startH + (restRect.height - startH) * hT) * (1 + suckWave * 0.22 + Math.max(0, over) * 0.28));
        curCx = startCx + (restCx - startCx) * Math.pow(tLin, 1.50);
        curBottom = startBottom + (restBottom - startBottom) * dropT - apexLift;
        const maxK = Math.min(60, Math.max(44, anchorPill.height * 1.42));
        morphK = maxK * (1 - smoothstep(0.40, 0.92, tLin));
        domOpacity = smoothstep(0.12, 0.48, tLin);
      } else {
        // Liquid pour-out: lush viscous droplet flows out of Settings gear, stretches & snaps free, then blooms with bounce!
        const pourWave = Math.sin(Math.min(1, tLin / 0.72) * Math.PI);
        const bloomW = Math.pow(tLin, 0.84);
        const bloomH = Math.pow(tLin, 0.80);
        const liftT = 1 - Math.pow(1 - tLin, 2.15);
        curW = Math.max(
          26,
          (startW + (restRect.width - startW) * bloomW) * (1 - pourWave * 0.10 + over * 0.42)
        );
        curH = Math.max(
          26,
          (startH + (restRect.height - startH) * bloomH) * (1 + pourWave * 0.135 + over * 0.48)
        );
        curCx = startCx + (restCx - startCx) * (Math.pow(tLin, 0.90) + over * 0.08);
        curBottom = startBottom + (restBottom - startBottom) * liftT - over * 34;
        const maxK = Math.min(54, Math.max(38, anchorPill.height * 1.28));
        morphK = maxK * (1 - smoothstep(0.32, 0.80, tLin));
        domOpacity = smoothstep(0.16, 0.54, tLin);
      }

      const curCy = curBottom - curH * 0.5;
      const fullRound = Math.min(curW, curH) * 0.5;
      const curR = fullRound + (baseRadius - fullRound) * smoothstep(0.24, 0.88, tLin);

      // Pure symmetrical vertical 3D pitch (rotateX only — clean Apple trapezoid bend, zero crooked sideways twist!)
      let rx;
      if (isClosing) {
        const velNorm = Math.tanh(vel / 4.6);
        const diveEnv = Math.pow(Math.sin(Math.min(1, tLin) * Math.PI), 0.65);
        const gain = 0.62 + 0.70 * diveEnv;
        // Brief apex nod on wind-up, then bold vertical pitch plunge into the Settings button
        rx = 34 * velNorm * gain - Math.max(0, over) * 48;
      } else {
        const velNorm = Math.tanh(vel / 3.8);
        const openPhase = 1.0 - tLin;
        // Bold top-forward trapezoid flare as it springs up, rebounding cleanly on overshoot
        rx = -(24 * velNorm + 22 * openPhase) + 34 * over;
      }
      rx = Math.max(-36, Math.min(36, rx));
      const ry = 0;
      const rz = 0;

      return {
        box: {
          left: curCx - curW * 0.5,
          top: curCy - curH * 0.5,
          width: curW,
          height: curH,
          borderRadius: curR,
          k: morphK
        },
        dom: {
          tx: curCx - restCx,
          ty: curCy - restCy,
          scaleX: curW / Math.max(1, restRect.width),
          scaleY: curH / Math.max(1, restRect.height),
          rx,
          ry,
          rz,
          opacity: domOpacity
        }
      };
    }

    kickAnchorBarSpring(anchorEl, vty, vsx, vsy) {
      if (!anchorEl) return;
      const sp = this.getOrCreateSpring(anchorEl);
      if (sp.pressed) return;
      sp.vty += vty;
      sp.vsx += vsx;
      sp.vsy += vsy;
    }

    /* Unified High-FPS iOS 26 Liquid Glass Open Morph Engine (460ms snappy; adaptive ~520-620ms for long Replies flight):
     *  - Zero per-frame WebGL swapchain reallocations (fixed bucketed canvas box + static union rect when close!)
     *  - Zero SVG filter DAG rebuilds (pure GPU compositor blur + scale + clip-path -> rock-solid 60/120fps!)
     *  - Settings & Video Right-Click: icons & text blur-materialize IMMEDIATELY alongside the emerging droplet (0..100ms)
     *  - Fully composable with live mid-morph rubber-band drag-stretch & 3D tilt! */
    createLiquidOpenMorph(el, mode, startRect, restRect, slot, anchorEl = null, baseOffsetSec = 0) {
      const startW = Math.max(24, Number(startRect.width) || 44);
      const startH = Math.max(24, Number(startRect.height) || 44);
      const startCx = Number(startRect.left) + startW * 0.5;
      const startCy = Number(startRect.top) + startH * 0.5;
      const restCx = restRect.left + restRect.width * 0.5;
      const restCy = restRect.top + restRect.height * 0.5;
      const travelDist = Math.hypot(restCx - startCx, restCy - startCy);
      const travelExtra = mode === 'replies'
        ? Math.min(0.16, Math.max(0, (travelDist - 80) / 3000))
        : 0;

      // Pre-compute ONE fixed canvas size for the entire morph so canvas.width/height NEVER reallocate per frame!
      const PAD = 68;
      const uL = Math.floor(Math.min(startRect.left, restRect.left) - PAD);
      const uT = Math.floor(Math.min(startRect.top, restRect.top) - PAD);
      const uR = Math.ceil(Math.max(startRect.left + startW, restRect.right) + PAD);
      const uB = Math.ceil(Math.max(startRect.top + startH, restRect.bottom) + PAD);
      const uW = uR - uL;
      const uH = uB - uT;
      const useStaticUnion = mode !== 'replies' && uW <= 680 && uH <= 760;
      const fixedW = useStaticUnion
        ? Math.ceil(uW / 32) * 32
        : Math.ceil((Math.max(restRect.width, startW) * 1.18 + PAD * 2) / 32) * 32;
      const fixedH = useStaticUnion
        ? Math.ceil(uH / 32) * 32
        : Math.ceil((Math.max(restRect.height, startH) * 1.18 + PAD * 2) / 32) * 32;

      return {
        el,
        mode,
        slot,
        anchorEl,
        startMs: performance.now(),
        baseOffsetSec: Math.max(0, Number(baseOffsetSec) || 0),
        durationSec: 0.42 + travelExtra,
        startW,
        startH,
        startCx,
        startCy,
        travelDist,
        lastRestW: restRect.width,
        lastRestH: restRect.height,
        useStaticUnion,
        staticLeft: uL,
        staticTop: uT,
        fixedW,
        fixedH,
        lastCanvasLeft: NaN,
        lastCanvasTop: NaN,
        lastCanvasW: 0,
        lastCanvasH: 0,
        rebounded: false,
        filterCleared: false,
        lastBlurStr: '',
        touchedChildren: new Set()
      };
    }

    cleanupLiquidOpenMorph(m, keepOuterTransform = false) {
      if (!m) return;
      const el = m.el;
      if (el && el.isConnected) {
        el.classList.remove('yt-lg-morph-open-active');
        el.style.removeProperty('--yt-lg-morph-r');
        el.style.removeProperty('clip-path');
        el.style.opacity = '';
        el.style.filter = '';
        if (!keepOuterTransform && !this.pillSprings.has(el)) {
          this.cancelPopupTransform(el);
        }
      }
      if (m.touchedChildren && m.touchedChildren.size > 0) {
        for (const ch of m.touchedChildren) {
          if (ch && ch.isConnected) {
            ch.style.opacity = '';
            ch.style.filter = '';
          }
        }
        m.touchedChildren.clear();
      }
      const canvas = m.slot === 'settings' ? this.popupCanvas : this.contextCanvas;
      if (canvas) canvas.classList.remove('yt-lg-morphing');
    }

    evaluateLiquidOpenMorph(m, restRect, baseRadius, nowMs) {
      const clamp01 = (v) => (v < 0 ? 0 : (v > 1 ? 1 : v));
      const smoothstep = (e0, e1, x) => {
        const t = clamp01((x - e0) / Math.max(1e-4, e1 - e0));
        return t * t * (3 - 2 * t);
      };
      const springStep = (tau, omega, zeta) => {
        if (tau <= 0) return 0;
        const s = Math.sqrt(Math.max(1e-4, 1 - zeta * zeta));
        const wd = omega * s;
        const env = Math.exp(-zeta * omega * tau);
        return 1 - env * (Math.cos(wd * tau) + (zeta / s) * Math.sin(wd * tau));
      };

      const elapsed = Math.max(0, (nowMs - m.startMs) / 1000) + (m.baseOffsetSec || 0);
      const T = m.durationSec;
      if (elapsed >= T) {
        return { done: true };
      }

      const p = clamp01(elapsed / T);
      const ts = elapsed * (0.46 / T);

      const restCx = restRect.left + restRect.width * 0.5;
      const restCy = restRect.top + restRect.height * 0.5;
      const dx = restCx - m.startCx;
      const dy = restCy - m.startCy;
      const dist = Math.hypot(dx, dy);
      const ux = dist > 6 ? (dx / dist) : -0.36;
      const uy = dist > 6 ? (dy / dist) : 0.93;

      const isRepliesFlight = m.mode === 'replies' && dist > 60;

      // Snappy 460ms underdamped spring response (immediate launch, peaking ~200-235ms at 105.5% H / 104% W, settling cleanly by 460ms!)
      const hSpring = springStep(Math.max(0, ts - 0.012), 22.8, 0.66);
      const wSpring = springStep(Math.max(0, ts - 0.036), 22.2, 0.69);
      const posF = springStep(Math.max(0, ts - 0.008), 22.0, 0.72);

      const earlyPull = ts < 0.14 ? Math.sin(Math.pow(clamp01(ts / 0.14), 0.9) * Math.PI) : 0;
      const dropEnv = (p > 0.01 && p < 0.38) ? Math.sin(Math.pow((p - 0.01) / 0.37, 0.82) * Math.PI) : 0;

      let curW, curH, curCx, curCy;
      if (isRepliesFlight) {
        // Replies button (horizontal pill) liquefies smoothly into a plump aerodynamic droplet,
        // glides along a gentle upward arc toward top-left, then blooms into the Replies panel!
        const condenseT = smoothstep(0.0, 0.15, p);
        const dropStartW = Math.min(m.startW, Math.max(46, m.startH * 1.48));
        const dropStartH = Math.max(m.startH, 48);
        const effStartW = m.startW + (dropStartW - m.startW) * condenseT;
        const effStartH = m.startH + (dropStartH - m.startH) * condenseT;
        const wRaw = effStartW + (restRect.width - effStartW) * wSpring;
        const hRaw = effStartH + (restRect.height - effStartH) * hSpring;
        curW = Math.max(28, wRaw * (1 - 0.14 * dropEnv));
        curH = Math.max(24, hRaw + restRect.height * 0.08 * earlyPull);

        const flightBell = (p > 0.01 && p < 0.44)
          ? Math.sin(Math.pow((p - 0.01) / 0.43, 0.85) * Math.PI)
          : 0;
        let perpX = -uy;
        let perpY = ux;
        if (perpY > 0) {
          perpX = -perpX;
          perpY = -perpY;
        }
        const arcMag = Math.min(54, dist * 0.12) * flightBell;
        curCx = m.startCx + dx * posF + perpX * arcMag;
        curCy = m.startCy + dy * posF + perpY * arcMag;
      } else {
        const wRaw = m.startW + (restRect.width - m.startW) * wSpring;
        const hRaw = m.startH + (restRect.height - m.startH) * hSpring;
        curW = Math.max(24, wRaw * (1 - 0.15 * dropEnv) + restRect.width * 0.02 * earlyPull);
        curH = Math.max(24, hRaw + restRect.height * 0.10 * earlyPull);
        curCx = m.startCx + dx * posF;
        curCy = m.startCy + dy * posF;
      }

      // Giant stadium capsule -> final rounded rect corner crystallization
      const pillR = Math.min(curW, curH) * 0.5;
      const pillMix = 1 - smoothstep(0.24, 0.68, p);
      const curR = pillR * pillMix + baseRadius * (1 - pillMix);

      // Organic liquid bean / teardrop SDF warp peaking at 45-100ms
      const warpEnvRaw = (p > 0.01 && p < 0.37)
        ? Math.sin(Math.pow((p - 0.01) / 0.36, 0.82) * Math.PI)
        : 0;
      const warpBoost = isRepliesFlight ? 1.16 : 1.0;
      const warpEnv = warpEnvRaw * warpBoost;
      let warp = null;
      let warpPad = 0;
      let shearX = 0;
      let shearY = 0;
      if (warpEnv > 0.01) {
        const diag = ux * uy;
        const effDiag = Math.abs(diag) > 0.06 ? diag : (ux >= 0 ? 0.24 : -0.24) * (uy >= 0 ? 1 : -1);
        shearX = Math.max(-0.54, Math.min(0.54, effDiag * 0.50 * warpEnv));
        shearY = Math.max(-0.22, Math.min(0.22, effDiag * 0.16 * warpEnv));
        const taperY = Math.max(-0.32, Math.min(0.32, -uy * 0.24 * warpEnv));
        const taperX = Math.max(-0.24, Math.min(0.24, -ux * 0.16 * warpEnv));
        warp = [shearX, shearY, taperY, taperX];
        warpPad = Math.ceil(Math.max(curW, curH) * (Math.abs(shearX) + Math.abs(shearY)) * 0.52 + 22);
      }

      // Inner content optical reveal:
      //  • Settings & Video Right-Click: IMMEDIATELY visible (0.35 -> 1.0 over 0..95ms) with fast GPU blur (6px -> 0px by 160ms)
      //  • Replies Panel flight: fades & sharpens in smoothly as the droplet arrives at top-left
      const isFastReveal = m.mode === 'settings' || m.mode === 'context';
      const cOpac = isFastReveal
        ? (0.35 + 0.65 * smoothstep(0.0, 0.22, p))
        : smoothstep(0.10, 0.34, p);
      const blurT = isFastReveal
        ? (1 - smoothstep(0.0, 0.38, p))
        : (1 - smoothstep(0.10, 0.44, p));
      const cBlur = Math.round(6.0 * blurT * blurT * 2) / 2;

      const boxSx = curW / Math.max(1, restRect.width);
      const boxSy = curH / Math.max(1, restRect.height);

      return {
        done: false,
        p,
        box: {
          left: curCx - curW * 0.5,
          top: curCy - curH * 0.5,
          width: curW,
          height: curH,
          borderRadius: curR
        },
        warp,
        warpPad,
        clickPulse: 0,
        clickX: undefined,
        clickY: undefined,
        dom: {
          tx: curCx - restCx,
          ty: curCy - restCy,
          scaleX: boxSx,
          scaleY: boxSy,
          shearX,
          shearY,
          tilt3d: '',
          rCss: curR / Math.max(0.22, Math.min(boxSx, boxSy))
        },
        content: {
          opacity: cOpac,
          blur: cBlur
        }
      };
    }

    // Compute zero-reallocation canvas viewport bounds for an active Liquid Open Morph
    computeMorphCanvasBounds(m, box, warpPad, minMargin) {
      const needMargin = Math.max(minMargin, (warpPad || 0) + 14);
      const reqW = Math.ceil(box.width + needMargin * 2);
      const reqH = Math.ceil(box.height + needMargin * 2);
      // Only grow fixedW/fixedH if live drag-stretch actually exceeds the pre-allocated budget
      if (reqW > m.fixedW) m.fixedW = Math.ceil(reqW / 32) * 32;
      if (reqH > m.fixedH) m.fixedH = Math.ceil(reqH / 32) * 32;

      if (m.useStaticUnion) {
        const fitsStatic =
          box.left - needMargin >= m.staticLeft &&
          box.top - needMargin >= m.staticTop &&
          box.left + box.width + needMargin <= m.staticLeft + m.fixedW &&
          box.top + box.height + needMargin <= m.staticTop + m.fixedH;
        if (fitsStatic) {
          return { left: m.staticLeft, top: m.staticTop, width: m.fixedW, height: m.fixedH };
        }
      }
      const left = Math.floor(box.left + box.width * 0.5 - m.fixedW * 0.5);
      const top = Math.floor(box.top + box.height * 0.5 - m.fixedH * 0.5);
      return { left, top, width: m.fixedW, height: m.fixedH };
    }

    composeDragSpringOntoMorphPose(el, pose) {
      const sp = this.pillSprings.get(el);
      if (!sp || !pose || pose.done) return;
      const dDelta = (sp.scale || 1.0) - 1.0;
      const dSx = Math.max(0.72, Math.min(1.24, 1.0 + dDelta * 0.55 + (sp.sx || 0) * 0.78));
      const dSy = Math.max(0.72, Math.min(1.24, 1.0 + dDelta * 0.55 + (sp.sy || 0) * 0.78));
      const dTx = sp.tx || 0;
      const dTy = sp.ty || 0;
      const pb = pose.box;
      const cx = pb.left + pb.width * 0.5 + dTx;
      const cy = pb.top + pb.height * 0.5 + dTy;
      pb.width *= dSx;
      pb.height *= dSy;
      pb.left = cx - pb.width * 0.5;
      pb.top = cy - pb.height * 0.5;
      pb.borderRadius = Math.min(pb.borderRadius, Math.min(pb.width, pb.height) * 0.5);

      const d = pose.dom;
      d.tx += dTx;
      d.ty += dTy;
      d.scaleX *= dSx;
      d.scaleY *= dSy;
      d.rCss = pb.borderRadius / Math.max(0.22, Math.min(d.scaleX, d.scaleY));

      const rx = sp.rx || 0;
      const ry = sp.ry || 0;
      const rz = sp.rz || 0;
      if (currentSettings.tilt3d && (Math.abs(rx) > 0.04 || Math.abs(ry) > 0.04 || Math.abs(rz) > 0.03)) {
        d.tilt3d = `perspective(560px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
      }
      pose.clickPulse = sp.pulse || 0;
      pose.clickX = sp.glowX;
      pose.clickY = sp.glowY;
    }

    buildDropletClipPolygon(box, warp) {
      const halfW = Math.max(8, box.width * 0.5);
      const halfH = Math.max(8, box.height * 0.5);
      const r = Math.max(0, Math.min(box.borderRadius || 0, halfW, halfH));
      const inX = Math.max(0, halfW - r);
      const inY = Math.max(0, halfH - r);
      const shearX = warp ? warp[0] : 0;
      const shearY = warp ? warp[1] : 0;
      const taperY = warp ? warp[2] : 0;
      const taperX = warp ? warp[3] : 0;
      const det = Math.max(0.25, 1 - shearX * shearY);

      // 4 góc bo tròn × 7 điểm = 28 đỉnh mượt khớp chính xác phương trình sdWarpedRoundBox của WebGL2
      const corners = [
        { cx: inX, cy: -inY, a0: -Math.PI * 0.5, a1: 0 },
        { cx: inX, cy: inY, a0: 0, a1: Math.PI * 0.5 },
        { cx: -inX, cy: inY, a0: Math.PI * 0.5, a1: Math.PI },
        { cx: -inX, cy: -inY, a0: Math.PI, a1: Math.PI * 1.5 }
      ];
      const STEPS = 6;
      const pts = [];
      for (let ci = 0; ci < 4; ci++) {
        const c = corners[ci];
        for (let si = 0; si <= STEPS; si++) {
          const ang = c.a0 + (c.a1 - c.a0) * (si / STEPS);
          const bx = c.cx + Math.cos(ang) * r;
          const by = c.cy + Math.sin(ang) * r;
          const u = bx / halfW;
          const v = by / halfH;
          const sxTaper = Math.max(0.58, Math.min(1.52, 1 - taperY * Math.max(-1.25, Math.min(1.25, v))));
          const syTaper = Math.max(0.58, Math.min(1.52, 1 - taperX * Math.max(-1.25, Math.min(1.25, u))));
          const ax = bx * sxTaper;
          const ay = by * syTaper;
          const px = (ax + shearX * ay) / det;
          const py = (ay + shearY * ax) / det;
          // Thu gọn nhẹ 1.5% vào trong viền kính để chữ & nút tuyệt đối không lòi ra khỏi giọt nước
          const pctX = Math.max(0, Math.min(100, (px / halfW) * 49.2 + 50));
          const pctY = Math.max(0, Math.min(100, (py / halfH) * 49.2 + 50));
          pts.push(`${pctX.toFixed(1)}% ${pctY.toFixed(1)}%`);
        }
      }
      return `polygon(${pts.join(',')})`;
    }

    applyLiquidOpenMorphToDom(m, el, restRect, pose, isBlurMode) {
      const d = pose.dom;
      const c = pose.content;
      const orig = `${(restRect.width * 0.5).toFixed(1)}px ${(restRect.height * 0.5).toFixed(1)}px`;
      const tiltStr = d.tilt3d ? ` ${d.tilt3d}` : '';
      const skewStr = (isBlurMode && (Math.abs(d.shearX) > 0.004 || Math.abs(d.shearY) > 0.004))
        ? ` skew(${(d.shearX * 26).toFixed(2)}deg, ${(d.shearY * 14).toFixed(2)}deg)`
        : '';
      const tr = `translate3d(${d.tx.toFixed(2)}px, ${d.ty.toFixed(2)}px, 0)${tiltStr}${skewStr} scale(${d.scaleX.toFixed(4)}, ${d.scaleY.toFixed(4)})`;
      el.classList.add('yt-lg-morph-open-active');
      this.setPopupTransform(el, tr, orig);
      el.style.setProperty('--yt-lg-morph-r', `${d.rCss.toFixed(2)}px`);

      // Phủ mặt nạ cắt (mask polygon) với mức ưu tiên !important (đè lên clip-path: inset(0 round 20px) !important của CSS)
      // suốt cả pha giọt nước warp lẫn pha bo tròn lớn (p < 0.72) để chữ/nút tuyệt đối không lộ ra khỏi mép kính!
      if (!isBlurMode && (pose.warp || pose.p < 0.72)) {
        el.style.setProperty('clip-path', this.buildDropletClipPolygon(pose.box, pose.warp), 'important');
      } else if (el.style.getPropertyValue('clip-path')) {
        el.style.removeProperty('clip-path');
      }

      const filterStr = (c.opacity > 0.01 && c.blur >= 0.4) ? `blur(${c.blur.toFixed(1)}px)` : '';
      const blurChanged = filterStr !== m.lastBlurStr;
      m.lastBlurStr = filterStr;

      if (!isBlurMode) {
        // Liquid / Clear mode: glass is rendered on WebGL canvas behind el, so applying opacity & blur directly on el
        // NEVER touches .ytp-panel's nested compositor layer (zero Blink blanking!) and affects ONLY text & icons!
        el.style.opacity = c.opacity < 0.996 ? c.opacity.toFixed(3) : '1';
        if (blurChanged) el.style.filter = filterStr;
      } else {
        // Standard Blur mode: keep outer backdrop-filter at opacity 1 and fade/blur direct children cleanly
        el.style.opacity = '1';
        el.style.filter = '';
        const kids = el.children;
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (!ch || ch.nodeType !== 1 || ch.hidden) continue;
          const isNewKid = !m.touchedChildren.has(ch);
          if (isNewKid) m.touchedChildren.add(ch);
          ch.style.opacity = c.opacity < 0.996 ? c.opacity.toFixed(3) : '';
          if (blurChanged || isNewKid) ch.style.filter = filterStr;
        }
      }
      if (!filterStr && !m.filterCleared && c.opacity > 0.5) {
        m.filterCleared = true;
      }
    }

    renderPopups(popups, video, videoRect, dpr, isPlaying, videoChanged, hasRvfc, pillsViewport = []) {
      const { settingsEl, contextEl } = popups || {};
      this.activeContextEl = contextEl || null;
      const controlsRect = this.chromeControls ? this.chromeControls.getBoundingClientRect() : { height: 48 };
      const isBigMode = this.playerEl.classList.contains('ytp-big-mode') || controlsRect.height >= 56;
      const baseRadius = isBigMode ? 24 : 20;
      const MARGIN_PX = 28;
      let changed = false;
      let settingsMorphPartner = null;

      // 1. Settings menu Liquid Glass (Non-linear iOS 27 spring: fluid pour-out open, fast vacuum suck-in close, 3D bend/tilt!)
      let reopenState = null;
      if (settingsEl && this.closingSettings) {
        // User spammed Settings open mid-close — preserve exact live (u, vel, lastBox) for true non-linear iOS reversal!
        const cs = this.closingSettings;
        reopenState = {
          u: Math.max(0.02, Math.min(1.05, cs.u)),
          vel: Math.max(cs.vel * 0.4, -2.0) + 5.4,
          lastBox: cs.lastBox ? { ...cs.lastBox } : null
        };
        this.finishSettingsClose(true);
      }

      if (!settingsEl && this.wasSettingsOpen && this.lastSettingsEl && this.lastSettingsEl.isConnected && !this.closingSettings) {
        this.beginSettingsClose(this.lastSettingsEl);
      }

      const anchorInfo = this.findSettingsAnchorPill(pillsViewport);

      if (!settingsEl && this.closingSettings) {
        const cs = this.closingSettings;
        const el = cs.el;
        const now = performance.now();
        const dt = Math.min(0.034, Math.max(0.001, (now - cs.lastMs) / 1000));
        cs.lastMs = now;
        const elapsed = now - cs.startMs;

        // Accelerating anticipate-and-slam suction gravity (matches dense-apex -> explosive-plunge keyframe chart!)
        // Khi ngắt giữa chừng lúc đang mở: lực hút cực nhạy (-128) kéo thẳng hộp chạy lẹ về nút Cài đặt kiểu iOS!
        const acc = cs.interruptedOpen
          ? (-128 - 90 * Math.max(0, 1.0 - cs.u))
          : (-60 - 72 * Math.max(0, 1.08 - cs.u));
        cs.vel = Math.max(-22.0, cs.vel + acc * dt);
        cs.u += cs.vel * dt;

        if (!el || !el.isConnected || cs.u <= 0.015 || elapsed > 520) {
          this.finishSettingsClose(false);
        } else {
          changed = true;
          const rec = this.popupAnims.get(el);
          if (rec) rec.effect.setKeyframes([]);
          else el.style.transform = '';
          const r = el.getBoundingClientRect();

          if (r.width >= 16 && r.height >= 16 && anchorInfo) {
            if (!cs.absorbed && cs.u <= 0.30) {
              cs.absorbed = true;
              // Explosive peak-velocity impact: punches the Settings button / control bar hard downward & rebounds!
              const impactBoost = Math.max(0.85, Math.min(1.35, -cs.vel / 11.5));
              const anchorSp = this.getOrCreateSpring(anchorInfo.pill.el);
              if (!anchorSp.pressed) {
                anchorSp.vty += 295 * impactBoost;
                anchorSp.vsx += 1.28 * impactBoost;
                anchorSp.vsy -= 1.42 * impactBoost;
                anchorSp.vel -= 0.40 * impactBoost;
              }
              // In Split-Group mode, isolate the downward impact strictly to the standalone Settings button!
              const isSplitSettings = Boolean(
                currentSettings.rightControlsMode === 'split' ||
                (anchorInfo.pill.el && anchorInfo.pill.el.classList && anchorInfo.pill.el.classList.contains('ytp-settings-button'))
              );
              if (!isSplitSettings) {
                for (let pi = 0; pi < pillsViewport.length; pi++) {
                  const other = pillsViewport[pi];
                  if (!other || !other.el || other.el === anchorInfo.pill.el) continue;
                  const otherCx = other.left + other.width * 0.5;
                  const dist = Math.abs(otherCx - anchorInfo.gearCx);
                  const att = Math.max(0.22, 1.0 - dist / Math.max(420, this.playerEl.clientWidth * 0.9));
                  const osp = this.getOrCreateSpring(other.el);
                  if (!osp.pressed) {
                    osp.vty += 92 * att * impactBoost;
                    osp.vsy -= 0.38 * att * impactBoost;
                    osp.vsx += 0.28 * att * impactBoost;
                  }
                }
              }
              this.markDirty(56);
            }

            let pose;
            if (cs.interruptedOpen && cs.fromBox) {
              // Ngắt ngang kiểu vuốt về màn hình chính iPhone: bay thẳng trực tiếp từ đúng khung hình đang mở dở (fromBox)
              // thu gọn lẹ về tâm nút Cài đặt với độ khớp 0.00px ở khung đầu tiên — không chạy cố morph mở, không nhảy khung!
              const fb = cs.fromBox;
              const frac = Math.max(0, Math.min(1, cs.u / Math.max(0.08, cs.startU || 1)));
              const gearBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
              const gr = gearBtn && isElementVisible(gearBtn) ? gearBtn.getBoundingClientRect() : null;
              const gearSize = Math.max(36, Math.min(54, gr && gr.height > 16 ? gr.height : anchorInfo.pill.height));
              const gearCx = gr && gr.width > 8 ? (gr.left + gr.width * 0.5) : anchorInfo.gearCx;
              const gearCy = gr && gr.height > 8 ? (gr.top + gr.height * 0.5) : (anchorInfo.pill.top + anchorInfo.pill.height * 0.5);
              const gearR = gearSize * 0.5;
              const fbCx = fb.left + fb.width * 0.5;
              const fbCy = fb.top + fb.height * 0.5;
              const curW = gearSize + (fb.width - gearSize) * frac;
              const curH = gearSize + (fb.height - gearSize) * frac;
              const curCx = gearCx + (fbCx - gearCx) * frac;
              const curCy = gearCy + (fbCy - gearCy) * frac;
              const curR = gearR + (fb.borderRadius - gearR) * Math.pow(frac, 0.72);
              const domOpacity = Math.max(0, Math.min(1, (fb.opacity != null ? fb.opacity : 1) * Math.pow(frac, 0.55)));
              const rx = Math.max(-28, Math.min(28, -22 * Math.sin(frac * Math.PI)));
              pose = {
                box: {
                  left: curCx - curW * 0.5,
                  top: curCy - curH * 0.5,
                  width: curW,
                  height: curH,
                  borderRadius: curR,
                  k: frac < 0.28 ? (1 - frac / 0.28) * 14 : 0
                },
                dom: {
                  tx: curCx - (r.left + r.width * 0.5),
                  ty: curCy - (r.top + r.height * 0.5),
                  scaleX: curW / Math.max(1, r.width),
                  scaleY: curH / Math.max(1, r.height),
                  rx,
                  ry: 0,
                  rz: 0,
                  opacity: domOpacity
                }
              };
            } else {
              pose = this.computeSettingsLiquidMorphPose(cs.u, r, anchorInfo.pill, anchorInfo.gearCx, baseRadius, cs.vel, true);
            }
            cs.lastBox = {
              left: pose.box.left,
              top: pose.box.top,
              width: pose.box.width,
              height: pose.box.height,
              borderRadius: pose.box.borderRadius,
              opacity: pose.dom.opacity
            };
            const has3d = Boolean(currentSettings.tilt3d) && (Math.abs(pose.dom.rx) > 0.04 || Math.abs(pose.dom.ry) > 0.04 || Math.abs(pose.dom.rz) > 0.03);
            const tiltScale = pose.box.k > 0.5 ? Math.min(1, Math.max(0, (cs.u - 0.25) / 0.5)) : 1.0;
            const tilt3d = has3d && tiltScale > 0.02
              ? `perspective(560px) rotateX(${(pose.dom.rx * tiltScale).toFixed(2)}deg) rotateY(${(pose.dom.ry * tiltScale).toFixed(2)}deg) rotateZ(${(pose.dom.rz * tiltScale).toFixed(2)}deg)`
              : '';
            const orig = `${(r.width * 0.5).toFixed(1)}px ${(r.height * 0.5).toFixed(1)}px`;
            const tr = tilt3d
              ? `translate3d(${pose.dom.tx.toFixed(2)}px, ${pose.dom.ty.toFixed(2)}px, 0) ${tilt3d} scale(${pose.dom.scaleX.toFixed(4)}, ${pose.dom.scaleY.toFixed(4)})`
              : `translate3d(${pose.dom.tx.toFixed(2)}px, ${pose.dom.ty.toFixed(2)}px, 0) scale(${pose.dom.scaleX.toFixed(4)}, ${pose.dom.scaleY.toFixed(4)})`;
            this.setPopupTransform(el, tr, orig);
            el.style.opacity = pose.dom.opacity.toFixed(3);

            if (pose.box.k > 0.5) {
              if (this.popupCanvas) {
                this.popupCanvas.classList.remove('yt-lg-visible');
                this.popupCanvas.style.transform = '';
                this.popupCanvas.style.opacity = '';
                this.lastPopupGeometrySig = '';
              }
              settingsMorphPartner = {
                anchorEl: anchorInfo.pill.el,
                ...pose.box
              };
            } else if (this.ensurePopupCanvas()) {
              const offsetRefEl = this.popupCanvas.offsetParent || this.playerEl;
              const offsetRefRect = offsetRefEl.getBoundingClientRect();
              const pLeft = Math.floor(pose.box.left - MARGIN_PX);
              const pTop = Math.floor(pose.box.top - MARGIN_PX);
              const pW = Math.ceil(pose.box.width + MARGIN_PX * 2);
              const pH = Math.ceil(pose.box.height + MARGIN_PX * 2);
              this.popupCanvas.style.left = `${pLeft - offsetRefRect.left}px`;
              this.popupCanvas.style.top = `${pTop - offsetRefRect.top}px`;
              this.popupCanvas.style.width = `${pW}px`;
              this.popupCanvas.style.height = `${pH}px`;
              this.popupCanvas.style.transformOrigin = 'center center';
              this.popupCanvas.style.transform = tilt3d;
              this.popupCanvas.style.opacity = '';
              this.popupCanvas.classList.add('yt-lg-visible');
              this.lastPopupGeometrySig = '';
              if (currentSettings.glassStyle === 'clear' || this.popupRenderer.updateSource(video, this.videoFrameId)) {
                this.popupRenderer.resize(pW, pH, dpr, this.getEffectiveBlurDownscale(), currentSettings.glassStyle === 'clear');
                this.popupRenderer.render({
                  dpr,
                  canvasRect: { left: pLeft, top: pTop, width: pW, height: pH },
                  videoRect,
                  pills: [
                    {
                      x: pose.box.left - pLeft,
                      y: pose.box.top - pTop,
                      width: pose.box.width,
                      height: pose.box.height,
                      scaleX: pose.dom.scaleX,
                      scaleY: pose.dom.scaleY,
                      borderRadius: pose.box.borderRadius,
                      clickPulse: 0
                    }
                  ],
                  pointer: this.pointer,
                  settings: currentSettings
                });
              }
            }
          } else if (r.width >= 16 && r.height >= 16 && this.ensurePopupCanvas()) {
            // Fallback fast dive close if bottom bar is hidden
            const p = Math.min(1, Math.max(0, 1 - cs.u));
            const alpha = Math.max(0, Math.min(1, cs.u * 1.25));
            const ty = cs.launchDist * p * p;
            const sc = Math.max(0.62, 1.0 - 0.34 * p);
            const newW = r.width * sc;
            const newH = r.height * sc;
            const pillLeft = r.left + r.width * 0.5 - newW * 0.5;
            const pillTop = r.top + r.height * 0.5 + ty - newH * 0.5;
            const orig = `${(r.width * 0.5).toFixed(1)}px ${(r.height * 0.5).toFixed(1)}px`;
            this.setPopupTransform(el, `translate3d(0px, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(4)}, ${sc.toFixed(4)})`, orig);
            el.style.opacity = alpha.toFixed(3);

            const offsetRefEl = this.popupCanvas.offsetParent || this.playerEl;
            const offsetRefRect = offsetRefEl.getBoundingClientRect();
            const pLeft = Math.floor(pillLeft - MARGIN_PX);
            const pTop = Math.floor(pillTop - MARGIN_PX);
            const pW = Math.ceil(newW + MARGIN_PX * 2);
            const pH = Math.ceil(newH + MARGIN_PX * 2);
            this.popupCanvas.style.left = `${pLeft - offsetRefRect.left}px`;
            this.popupCanvas.style.top = `${pTop - offsetRefRect.top}px`;
            this.popupCanvas.style.width = `${pW}px`;
            this.popupCanvas.style.height = `${pH}px`;
            this.popupCanvas.style.transform = '';
            this.popupCanvas.style.opacity = alpha.toFixed(3);
            this.popupCanvas.classList.add('yt-lg-visible');
            this.lastPopupGeometrySig = '';
            if (currentSettings.glassStyle === 'clear' || this.popupRenderer.updateSource(video, this.videoFrameId)) {
              this.popupRenderer.resize(pW, pH, dpr, this.getEffectiveBlurDownscale(), currentSettings.glassStyle === 'clear');
              this.popupRenderer.render({
                dpr,
                canvasRect: { left: pLeft, top: pTop, width: pW, height: pH },
                videoRect,
                pills: [
                  {
                    x: pillLeft - pLeft,
                    y: pillTop - pTop,
                    width: newW,
                    height: newH,
                    scaleX: sc,
                    scaleY: sc,
                    borderRadius: Math.min(Math.min(r.width, r.height) * 0.5, baseRadius),
                    clickPulse: 0
                  }
                ],
                pointer: this.pointer,
                settings: currentSettings
              });
            }
          }
        }
      } else if (!settingsEl) {
        if (this.settingsLiquidMorph) {
          this.cleanupLiquidOpenMorph(this.settingsLiquidMorph);
          this.settingsLiquidMorph = null;
        }
        if (this.popupCanvas) {
          this.popupCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
          this.popupCanvas.style.transform = '';
          this.popupCanvas.style.opacity = '';
        }
        if (this.popupRenderer && typeof this.popupRenderer.releaseVideoResources === 'function') {
          this.popupRenderer.releaseVideoResources();
        }
        this.lastPopupGeometrySig = '';
        this.wasSettingsOpen = false;
        this.subPanelActive = false;
        this.subPanelExpandedH = 0;
        this.mainPanelLayoutActive = false;
        this.mainPanelExpandedH = 0;
        this.resetPopupMorph();
      } else {
        this.lastSettingsEl = settingsEl;
        // CRITICAL: Always clear any active transform on settingsEl BEFORE measuring its ground-truth rest rect
        // so Liquid Morph never feeds back its own previous-frame scale/translate and exposes text outside the glass!
        const prevSetRec = this.popupAnims.get(settingsEl);
        if (prevSetRec) prevSetRec.effect.setKeyframes([]);
        else if (settingsEl.style.transform) settingsEl.style.transform = '';

        this.ensureSubtitleSizeControl(settingsEl);
        this.ensureLayoutEditMenuItem(settingsEl);
        if (this.resizeObserver && this.observedSettingsEl !== settingsEl) {
          this.resizeObserver.observe(settingsEl);
          this.observedSettingsEl = settingsEl;
        }
        const r = settingsEl.getBoundingClientRect();
        if (r.width >= 16 && r.height >= 16) {
          // Trigger Video-accurate iOS 26 Liquid Glass Open Morph right out of the Settings gear circle!
          if (!this.wasSettingsOpen) {
            this.wasSettingsOpen = true;
            playPopupOpenSfx();
            this.resetPopupMorph();
            if (this.settingsLiquidMorph) {
              this.cleanupLiquidOpenMorph(this.settingsLiquidMorph);
            }
            this.pillSprings.delete(settingsEl);
            let startRect;
            if (anchorInfo) {
              const gearBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
              const gr = gearBtn && isElementVisible(gearBtn) ? gearBtn.getBoundingClientRect() : null;
              const dotSize = Math.max(36, Math.min(54, gr && gr.height > 16 ? gr.height : anchorInfo.pill.height));
              const dotCx = gr && gr.width > 8 ? (gr.left + gr.width * 0.5) : anchorInfo.gearCx;
              const dotCy = gr && gr.height > 8 ? (gr.top + gr.height * 0.5) : (anchorInfo.pill.top + anchorInfo.pill.height * 0.5);
              startRect = {
                left: dotCx - dotSize * 0.5,
                top: dotCy - dotSize * 0.5,
                width: dotSize,
                height: dotSize
              };
              this.kickAnchorBarSpring(anchorInfo.pill.el, -24, -0.10, 0.16);
            } else {
              const dotSize = 44;
              startRect = {
                left: r.right - dotSize - 8,
                top: r.bottom - dotSize - 6,
                width: dotSize,
                height: dotSize
              };
            }
            const hasLiveReopenBox = Boolean(
              reopenState &&
              reopenState.lastBox &&
              reopenState.lastBox.width >= 20 &&
              reopenState.lastBox.height >= 20
            );
            const launchStartRect = hasLiveReopenBox ? reopenState.lastBox : startRect;
            const reopenOffset = (!hasLiveReopenBox && reopenState)
              ? Math.min(0.18, Math.max(0, reopenState.u * 0.18))
              : 0;
            this.settingsLiquidMorph = this.createLiquidOpenMorph(
              settingsEl,
              'settings',
              launchStartRect,
              r,
              'settings',
              anchorInfo ? anchorInfo.pill.el : null,
              reopenOffset
            );
            if (hasLiveReopenBox && reopenState) {
              // Rút ngắn nhẹ thời gian bung mở tương ứng với quãng đường còn lại khi spam mở lại giữa chừng
              this.settingsLiquidMorph.durationSec = Math.max(0.24, 0.42 * (1 - Math.min(0.65, reopenState.u * 0.52)));
            }
            this.markDirty(92);
            changed = true;
          }

          const isClearPopup = currentSettings.glassStyle === 'clear';
          const isBlurPopup = currentSettings.glassStyle === 'blur';
          let activeOpenPose = null;

          if (this.settingsLiquidMorph) {
            const m = this.settingsLiquidMorph;
            const nowMs = performance.now();
            const elapsedSec = (nowMs - m.startMs) / 1000 + (m.baseOffsetSec || 0);
            const submenuResized = elapsedSec > 0.28 && (Math.abs(r.width - m.lastRestW) > 14 || Math.abs(r.height - m.lastRestH) > 14);
            if (submenuResized) {
              this.cleanupLiquidOpenMorph(m);
              this.settingsLiquidMorph = null;
              this.lastPopupGeometrySig = '';
              this.resetPopupMorph();
            } else {
              const pose = this.evaluateLiquidOpenMorph(m, r, baseRadius, nowMs);
              if (pose.done) {
                this.cleanupLiquidOpenMorph(m);
                this.settingsLiquidMorph = null;
                this.lastPopupGeometrySig = '';
                this.resetPopupMorph();
                this.markDirty(6);
              } else {
                // Compose any live rubber-band drag-stretch, 3D tilt, & click glow directly onto the blooming droplet!
                this.composeDragSpringOntoMorphPose(settingsEl, pose);
                m.lastP = pose.p;
                m.lastBox = {
                  left: pose.box.left,
                  top: pose.box.top,
                  width: pose.box.width,
                  height: pose.box.height,
                  borderRadius: pose.box.borderRadius,
                  opacity: pose.content ? pose.content.opacity : 1
                };
                activeOpenPose = pose;
                changed = true;
                if (!m.rebounded && pose.p >= 0.24 && m.anchorEl && m.anchorEl.isConnected) {
                  m.rebounded = true;
                  this.kickAnchorBarSpring(m.anchorEl, 20, 0.12, -0.14);
                }
                this.applyLiquidOpenMorphToDom(m, settingsEl, r, pose, isBlurPopup);
              }
            }
          }

          const hasPopupCanvas = isBlurPopup ? false : this.ensurePopupCanvas();
          if (isBlurPopup && this.popupCanvas) {
            this.popupCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
          }

          if (activeOpenPose) {
            if (hasPopupCanvas) {
              const m = this.settingsLiquidMorph;
              this.popupCanvas.style.opacity = '';
              if (activeOpenPose.dom.tilt3d) {
                this.popupCanvas.style.transformOrigin = 'center center';
                this.popupCanvas.style.transform = activeOpenPose.dom.tilt3d;
              } else if (this.popupCanvas.style.transform) {
                this.popupCanvas.style.transform = '';
              }
              const pb = activeOpenPose.box;
              const bounds = this.computeMorphCanvasBounds(m, pb, activeOpenPose.warpPad, MARGIN_PX);
              const pLeft = bounds.left;
              const pTop = bounds.top;
              const pW = bounds.width;
              const pH = bounds.height;
              if (m.lastCanvasLeft !== pLeft || m.lastCanvasTop !== pTop || m.lastCanvasW !== pW || m.lastCanvasH !== pH) {
                const offsetRefEl = this.popupCanvas.offsetParent || this.playerEl;
                const offsetRefRect = offsetRefEl.getBoundingClientRect();
                this.popupCanvas.style.left = `${pLeft - offsetRefRect.left}px`;
                this.popupCanvas.style.top = `${pTop - offsetRefRect.top}px`;
                this.popupCanvas.style.width = `${pW}px`;
                this.popupCanvas.style.height = `${pH}px`;
                m.lastCanvasLeft = pLeft;
                m.lastCanvasTop = pTop;
                m.lastCanvasW = pW;
                m.lastCanvasH = pH;
              }
              this.popupCanvas.classList.add('yt-lg-morphing', 'yt-lg-visible');
              this.lastPopupGeometrySig = '';
              if (isClearPopup || this.popupRenderer.updateSource(video, this.videoFrameId)) {
                this.popupRenderer.resize(pW, pH, dpr, this.getEffectiveBlurDownscale(), isClearPopup);
                this.popupRenderer.render({
                  dpr,
                  canvasRect: { left: pLeft, top: pTop, width: pW, height: pH },
                  videoRect,
                  pills: [
                    {
                      x: pb.left - pLeft,
                      y: pb.top - pTop,
                      width: pb.width,
                      height: pb.height,
                      scaleX: 1,
                      scaleY: 1,
                      borderRadius: pb.borderRadius,
                      customRadius: pb.borderRadius,
                      warp: activeOpenPose.warp,
                      warpPad: activeOpenPose.warpPad,
                      clickX: activeOpenPose.clickX,
                      clickY: activeOpenPose.clickY,
                      clickPulse: activeOpenPose.clickPulse || 0
                    }
                  ],
                  pointer: this.pointer,
                  settings: currentSettings
                });
              }
            }
          } else {
            const morph = this.stepPopupMorph(settingsEl, r, this.lastDt);
            if (morph && morph.active) changed = true;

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
            this.applySpringToPill(pill, morph);

            if (hasPopupCanvas) {
              this.popupCanvas.classList.remove('yt-lg-morphing');
              this.popupCanvas.style.opacity = '';
              if (pill.tilt3d) {
                this.popupCanvas.style.transformOrigin = 'center center';
                this.popupCanvas.style.transform = pill.tilt3d;
              } else if (this.popupCanvas.style.transform) {
                this.popupCanvas.style.transform = '';
              }

              const offsetRefEl = this.popupCanvas.offsetParent || this.playerEl;
              const offsetRefRect = offsetRefEl.getBoundingClientRect();
              const pLeft = Math.floor(pill.left - MARGIN_PX);
              const pTop = Math.floor(pill.top - MARGIN_PX);
              const pW = Math.ceil(pill.width + MARGIN_PX * 2);
              const pH = Math.ceil(pill.height + MARGIN_PX * 2);

              const pSig = `${currentSettings.glassStyle}|${Math.round((currentSettings.clearDarkness ?? 0.42) * 100)}|${pLeft},${pTop},${pW},${pH},${Math.round(pill.left * 2)},${Math.round(pill.top * 2)},${Math.round(pill.width * 2)},${Math.round(pill.height * 2)},${Math.round((pill.scaleX || 1) * 1000)},${Math.round((pill.scaleY || 1) * 1000)},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${dpr}`;
              const pGeomChanged = pSig !== this.lastPopupGeometrySig;
              if (pGeomChanged) changed = true;

              if ((!isClearPopup && ((!hasRvfc && isPlaying) || videoChanged)) || pGeomChanged || this.dirtyFrames > 0) {
                if (pGeomChanged) {
                  this.popupCanvas.style.left = `${pLeft - offsetRefRect.left}px`;
                  this.popupCanvas.style.top = `${pTop - offsetRefRect.top}px`;
                  this.popupCanvas.style.width = `${pW}px`;
                  this.popupCanvas.style.height = `${pH}px`;
                  this.lastPopupGeometrySig = pSig;
                }
                if (isClearPopup || this.popupRenderer.updateSource(video, this.videoFrameId)) {
                  this.popupRenderer.resize(pW, pH, dpr, this.getEffectiveBlurDownscale(), isClearPopup);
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
                        scaleX: pill.scaleX || 1,
                        scaleY: pill.scaleY || 1,
                        borderRadius: pill.borderRadius,
                        clickX: pill.clickX,
                        clickY: pill.clickY,
                        clickPulse: pill.clickPulse || 0
                      }
                    ],
                    pointer: this.pointer,
                    settings: currentSettings
                  });
                }
              }
              this.popupCanvas.classList.add('yt-lg-visible');
            }
          }
        }
      }

      // 2. Right-click Context menu & KiraDan Replies Panel Liquid Glass
      if (!contextEl) {
        if (this.contextLiquidMorph) {
          this.cleanupLiquidOpenMorph(this.contextLiquidMorph);
          this.contextLiquidMorph = null;
        }
        if (this.closingMoreVideos) {
          const isClearCtx = currentSettings.glassStyle === 'clear';
          const isBlurCtx = currentSettings.glassStyle === 'blur';
          if (this.stepClosingMoreVideos(video, videoRect, dpr, isClearCtx, isBlurCtx, MARGIN_PX)) {
            changed = true;
          }
        } else {
          if (this.contextCanvas) {
            this.contextCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
            this.contextCanvas.style.transform = '';
          }
          if (this.contextRenderer && typeof this.contextRenderer.releaseVideoResources === 'function') {
            this.contextRenderer.releaseVideoResources();
          }
          this.lastContextGeometrySig = '';
          this.wasContextOpen = false;
          this.lastContextEl = null;
        }
      } else {
        // Clear any previous-frame transform BEFORE measuring true rest rect r!
        const prevCtxRec = this.popupAnims.get(contextEl);
        if (prevCtxRec) prevCtxRec.effect.setKeyframes([]);
        else if (contextEl.style.transform) contextEl.style.transform = '';

        const r = contextEl.getBoundingClientRect();
        if (r.width >= 16 && r.height >= 16) {
          const isRepliesPanel =
            contextEl.classList.contains('ytdm-replies-panel') ||
            contextEl.classList.contains('yt-lg-more-videos-panel') ||
            contextEl.classList.contains('yt-lg-ext-glass-popup');
          const isDanmakuCtx = contextEl.classList.contains('ytdm-ctx-menu');

          // Parse fresh origin metadata (Replies button rect or Right-Click cursor point)
          let repliesOrigin = null;
          if (isRepliesPanel) {
            if (contextEl.dataset && contextEl.dataset.ytdmOriginRect) {
              try { repliesOrigin = JSON.parse(contextEl.dataset.ytdmOriginRect); } catch (_err) { repliesOrigin = null; }
            }
            if ((!repliesOrigin || !Number.isFinite(repliesOrigin.left)) && this.pendingRepliesOriginRect) {
              repliesOrigin = this.pendingRepliesOriginRect;
            }
          }
          let clickOrigin = this.lastContextClick;
          if (isDanmakuCtx && contextEl.dataset && contextEl.dataset.ytdmOriginPoint) {
            try {
              const parsed = JSON.parse(contextEl.dataset.ytdmOriginPoint);
              if (parsed && Number.isFinite(parsed.x) && (!clickOrigin || (parsed.ts || 0) >= (clickOrigin.ts || 0) - 250)) {
                clickOrigin = parsed;
              }
            } catch (_err) { /* ignore */ }
          }

          const latestTriggerTs = isRepliesPanel
            ? (repliesOrigin && Number(repliesOrigin.ts) ? Number(repliesOrigin.ts) : 0)
            : (clickOrigin && Number(clickOrigin.ts) ? Number(clickOrigin.ts) : 0);
          const isFreshOpen =
            !this.wasContextOpen ||
            this.lastContextEl !== contextEl ||
            (latestTriggerTs > 0 && latestTriggerTs > this.lastContextMorphClickTs + 4);

          if (isFreshOpen) {
            if (this.contextLiquidMorph) {
              this.cleanupLiquidOpenMorph(this.contextLiquidMorph);
              this.contextLiquidMorph = null;
            }
            this.wasContextOpen = true;
            this.lastContextEl = contextEl;
            if (latestTriggerTs > 0) this.lastContextMorphClickTs = latestTriggerTs;

            if (isDanmakuCtx) {
              playGlassHaptic('open', 1);
              // Hộp chuột phải vào bình luận KiraDan (.ytdm-ctx-menu): giữ nguyên animation cũ (spring dọc 3D + Hero Flip + cascade nút)
              const sp = this.getOrCreateSpring(contextEl);
              sp.pressed = false;
              sp.popIn = true;
              sp.scale = 0.84;
              sp.vel = 2.75;
              sp.target = 1.0;
              sp.tx = 0;
              sp.vtx = 0;
              sp.targetTx = 0;
              sp.ty = -36;
              sp.vty = 185;
              sp.targetTy = 0;
              sp.sx = -0.04;
              sp.vsx = 0.18;
              sp.targetSx = 0;
              sp.sy = 0.06;
              sp.vsy = -0.18;
              sp.targetSy = 0;
              sp.rx = 32;
              sp.vrx = -210;
              sp.targetRx = 0;
              sp.ry = 0;
              sp.vry = 0;
              sp.targetRy = 0;
              sp.rz = 0;
              sp.vrz = 0;
              sp.targetRz = 0;
              sp.pulse = 0;
              sp.targetPulse = 0;
              this.markDirty(56);
              changed = true;
            } else {
              playPopupOpenSfx();
              this.pillSprings.delete(contextEl);
              let startRect;
              if (isRepliesPanel && repliesOrigin && Number.isFinite(repliesOrigin.left) && repliesOrigin.width >= 10 && repliesOrigin.height >= 10) {
                // Start right at the exact clicked "[∨ N phản hồi]" glass button pill!
                startRect = {
                  left: repliesOrigin.left,
                  top: repliesOrigin.top,
                  width: repliesOrigin.width,
                  height: repliesOrigin.height
                };
                this.pendingRepliesOriginRect = null;
              } else {
                // Start from a compact circular liquid dot (44x44px) at the exact right-click cursor point!
                const dotSize = 44;
                const nowMs = performance.now();
                const hasRecentClick = Boolean(
                  clickOrigin &&
                  Number.isFinite(clickOrigin.x) &&
                  Number.isFinite(clickOrigin.y) &&
                  Math.abs(nowMs - (clickOrigin.ts || 0)) < 1500
                );
                const rawX = hasRecentClick ? clickOrigin.x : (r.left + dotSize * 0.65);
                const rawY = hasRecentClick ? clickOrigin.y : (r.top + dotSize * 0.65);
                const cx = Math.max(r.left - 36, Math.min(r.right + 36, rawX));
                const cy = Math.max(r.top - 36, Math.min(r.bottom + 36, rawY));
                startRect = {
                  left: cx - dotSize * 0.5,
                  top: cy - dotSize * 0.5,
                  width: dotSize,
                  height: dotSize
                };
              }

              this.contextLiquidMorph = this.createLiquidOpenMorph(
                contextEl,
                isRepliesPanel ? 'replies' : 'context',
                startRect,
                r,
                'context',
                null,
                0
              );
              this.markDirty(isRepliesPanel ? 105 : 92);
              changed = true;
            }
          }

          const isClearCtx = currentSettings.glassStyle === 'clear';
          const isBlurCtx = currentSettings.glassStyle === 'blur';
          let activeCtxPose = null;

          if (this.contextLiquidMorph && this.contextLiquidMorph.el === contextEl) {
            const m = this.contextLiquidMorph;
            const pose = this.evaluateLiquidOpenMorph(m, r, baseRadius, performance.now());
            if (pose.done) {
              this.cleanupLiquidOpenMorph(m);
              this.contextLiquidMorph = null;
              this.lastContextGeometrySig = '';
              this.markDirty(6);
            } else {
              // Compose any live rubber-band drag-stretch, 3D tilt, & click glow directly onto the blooming droplet!
              this.composeDragSpringOntoMorphPose(contextEl, pose);
              activeCtxPose = pose;
              changed = true;
              this.applyLiquidOpenMorphToDom(m, contextEl, r, pose, isBlurCtx);
            }
          }

          const hasCtxCanvas = isBlurCtx ? false : this.ensureContextCanvas(contextEl);
          if (isBlurCtx && this.contextCanvas) {
            this.contextCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
          }

          if (activeCtxPose) {
            if (hasCtxCanvas) {
              const m = this.contextLiquidMorph;
              if (activeCtxPose.dom.tilt3d) {
                this.contextCanvas.style.transformOrigin = 'center center';
                this.contextCanvas.style.transform = activeCtxPose.dom.tilt3d;
              } else if (this.contextCanvas.style.transform) {
                this.contextCanvas.style.transform = '';
              }
              const cs = window.getComputedStyle(contextEl);
              const ctxZ = Number.parseInt(cs.zIndex, 10);
              if (contextEl.classList.contains('yt-lg-ext-glass-popup')) {
                this.contextCanvas.style.zIndex = '2204';
              } else if (Number.isFinite(ctxZ) && ctxZ > 1) {
                this.contextCanvas.style.zIndex = String(ctxZ - 1);
              }
              const cb = activeCtxPose.box;
              const bounds = this.computeMorphCanvasBounds(m, cb, activeCtxPose.warpPad, MARGIN_PX);
              const cLeft = bounds.left;
              const cTop = bounds.top;
              const cW = bounds.width;
              const cH = bounds.height;
              if (m.lastCanvasLeft !== cLeft || m.lastCanvasTop !== cTop || m.lastCanvasW !== cW || m.lastCanvasH !== cH) {
                this.contextCanvas.style.left = `${cLeft}px`;
                this.contextCanvas.style.top = `${cTop}px`;
                this.contextCanvas.style.width = `${cW}px`;
                this.contextCanvas.style.height = `${cH}px`;
                m.lastCanvasLeft = cLeft;
                m.lastCanvasTop = cTop;
                m.lastCanvasW = cW;
                m.lastCanvasH = cH;
              }
              this.contextCanvas.classList.add('yt-lg-morphing', 'yt-lg-visible');
              this.lastContextGeometrySig = '';
              if (isClearCtx || this.contextRenderer.updateSource(video, this.videoFrameId)) {
                this.contextRenderer.resize(cW, cH, dpr, this.getEffectiveBlurDownscale(), isClearCtx);
                this.contextRenderer.render({
                  dpr,
                  canvasRect: { left: cLeft, top: cTop, width: cW, height: cH },
                  videoRect,
                  pills: [
                    {
                      x: cb.left - cLeft,
                      y: cb.top - cTop,
                      width: cb.width,
                      height: cb.height,
                      scaleX: 1,
                      scaleY: 1,
                      borderRadius: cb.borderRadius,
                      customRadius: cb.borderRadius,
                      warp: activeCtxPose.warp,
                      warpPad: activeCtxPose.warpPad,
                      clickX: activeCtxPose.clickX,
                      clickY: activeCtxPose.clickY,
                      clickPulse: activeCtxPose.clickPulse || 0
                    }
                  ],
                  pointer: this.pointer,
                  settings: currentSettings
                });
              }
            }
          } else {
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

            if (hasCtxCanvas) {
              this.contextCanvas.classList.remove('yt-lg-morphing');
              if (pill.tilt3d) {
                this.contextCanvas.style.transformOrigin = 'center center';
                this.contextCanvas.style.transform = pill.tilt3d;
              } else if (this.contextCanvas.style.transform) {
                this.contextCanvas.style.transform = '';
              }

              const cs = window.getComputedStyle(contextEl);
              const ctxZ = Number.parseInt(cs.zIndex, 10);
              if (contextEl.classList.contains('yt-lg-ext-glass-popup')) {
                this.contextCanvas.style.zIndex = '2204';
              } else if (Number.isFinite(ctxZ) && ctxZ > 1) {
                this.contextCanvas.style.zIndex = String(ctxZ - 1);
              }

              const cLeft = Math.floor(pill.left - MARGIN_PX);
              const cTop = Math.floor(pill.top - MARGIN_PX);
              const cW = Math.ceil(pill.width + MARGIN_PX * 2);
              const cH = Math.ceil(pill.height + MARGIN_PX * 2);

              const cSig = `${currentSettings.glassStyle}|${Math.round((currentSettings.clearDarkness ?? 0.42) * 100)}|${cLeft},${cTop},${cW},${cH},${Math.round(pill.left * 2)},${Math.round(pill.top * 2)},${Math.round(pill.width * 2)},${Math.round(pill.height * 2)},${Math.round(videoRect.left)},${Math.round(videoRect.top)},${dpr}`;
              const cGeomChanged = cSig !== this.lastContextGeometrySig;
              if (cGeomChanged) changed = true;

              if ((!isClearCtx && ((!hasRvfc && isPlaying) || videoChanged)) || cGeomChanged || this.dirtyFrames > 0) {
                if (cGeomChanged) {
                  this.contextCanvas.style.left = `${cLeft}px`;
                  this.contextCanvas.style.top = `${cTop}px`;
                  this.contextCanvas.style.width = `${cW}px`;
                  this.contextCanvas.style.height = `${cH}px`;
                  this.lastContextGeometrySig = cSig;
                }
                if (isClearCtx || this.contextRenderer.updateSource(video, this.videoFrameId)) {
                  this.contextRenderer.resize(cW, cH, dpr, this.getEffectiveBlurDownscale(), isClearCtx);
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
                        scaleX: pill.scaleX || 1,
                        scaleY: pill.scaleY || 1,
                        borderRadius: pill.borderRadius,
                        clickX: pill.clickX,
                        clickY: pill.clickY,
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
        }
      }

      return { changed, settingsMorphPartner };
    }

    ensureCenterOverlay() {
      if (this.centerContainer) return;

      const hostParent = this.chromeBottom.parentNode || this.playerEl;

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
      if (this.triggerTimePillSeekEffect && deltaSeconds) {
        const dir = deltaSeconds >= 0 ? 1 : -1;
        playGlassHaptic('seek', dir);
        this.triggerTimePillSeekEffect(dir, 1.18, false, false, '');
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
      // and balance bottom margin === left/right outer corner margin for concentric symmetry!
      const playerBox = this.playerEl.getBoundingClientRect();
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

      // Vertically center the glass bar cleanly at the exact midpoint between the timeline line above
      // and the player's bottom edge below (so top gap to timeline === bottom gap to player edge)!
      const progEl = this.chromeBottom && this.chromeBottom.querySelector('.ytp-progress-list');
      const progRect = progEl ? progEl.getBoundingClientRect() : null;
      const topBound = (progRect && progRect.width > 40 && progRect.bottom < playerBox.bottom - 24)
        ? progRect.bottom
        : controlsRect.top;
      const nativeCy = uniformCy - this.lastControlsShiftY;
      const desiredCy = (topBound + playerBox.bottom) * 0.5;
      const wantShiftY = Math.max(-4, Math.min(12, Math.round(desiredCy - nativeCy)));
      if (wantShiftY !== this.lastControlsShiftY) {
        this.lastControlsShiftY = wantShiftY;
        this.playerEl.style.setProperty('--yt-lg-controls-shift-y', `${wantShiftY}px`);
        uniformCy = nativeCy + wantShiftY;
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

        if (!isPopup && !(customRect && customRect.keepY)) {
          height = uniformH;
          top = uniformCy - uniformH * 0.5;

          if (kind === 'circle') {
            let cx = rect.left + rect.width * 0.5;
            // Center circular pills on their visible SVG/IMG glyph if a 3rd-party button has uneven internal padding
            const glyph = el.querySelector(':scope > svg, :scope > img');
            if (glyph) {
              const gr = glyph.getBoundingClientRect();
              if (gr.width >= 8 && gr.width <= rect.width + 2 && gr.left >= rect.left - 2 && gr.right <= rect.right + 2) {
                cx = gr.left + gr.width * 0.5;
              }
            }
            width = uniformH;
            left = cx - uniformH * 0.5;
          } else {
            width = Math.max(uniformH, rect.width);
          }

          // Full capsule / true circle roundness so every control shape matches seamlessly
          borderRadius = Math.min(width, height) * 0.5;
        } else if (customRect && customRect.keepY) {
          borderRadius = Math.min(width, height) * 0.5;
        }

        const pad = isPopup ? 0 : s.shapePaddingPx;
        const finalW = Math.max(12, width + pad * 2);
        const finalH = Math.max(12, height + pad * 2);
        const finalR = isPopup
          ? Math.min(Math.min(finalW, finalH) * 0.5, uniformH * 0.5)
          : Math.min(finalW, finalH) * 0.5;

        const elBr = customRect ? el.getBoundingClientRect() : rect;
        pills.push({
          el,
          left: left - pad,
          top: top - pad,
          width: finalW,
          height: finalH,
          borderRadius: finalR,
          isPopup,
          elLeft: elBr.left,
          elTop: elBr.top
        });
        tagged.add(el);
      };

      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      const hideBottomPlay = this.playerEl.classList.contains('yt-lg-center-mode');
      const rightMode = s.rightControlsMode === 'split' ? 'split' : 'grouped';

      const collectBarChild = (child, allowRightGroups) => {
        if (!child || !isElementVisible(child)) return;
        const cl = child.classList;
        if (cl.contains('ytp-play-button')) {
          if (t.playControls && !hideBottomPlay) addControlPill(child, 'circle');
          return;
        }
        if (cl.contains('ytp-prev-button') || cl.contains('ytp-next-button')) {
          if (t.playControls) addControlPill(child, 'circle');
          return;
        }
        if (cl.contains('ytp-volume-area')) {
          if (!t.volume) return;
          const muteBtn = child.querySelector('.ytp-mute-button');
          const volPanel = child.querySelector('.ytp-volume-panel');
          if (muteBtn) taggedKids.add(muteBtn);

          const volRect = child.getBoundingClientRect();
          const muteRect = muteBtn && isElementVisible(muteBtn) ? muteBtn.getBoundingClientRect() : volRect;
          const panelRect = volPanel ? volPanel.getBoundingClientRect() : null;
          const isExpanded = panelRect && panelRect.width >= 4;

          const muteCx = muteRect.left + muteRect.width * 0.5;
          const pillLeft = muteCx - uniformH * 0.5;
          const pillRight = isExpanded
            ? Math.max(pillLeft + uniformH, volRect.right, panelRect.right + 10)
            : pillLeft + uniformH;

          addControlPill(child, 'capsule', {
            left: pillLeft,
            top: uniformCy - uniformH * 0.5,
            width: pillRight - pillLeft,
            height: uniformH,
            borderRadius: uniformH * 0.5
          });
          return;
        }
        if (cl.contains('ytp-time-display')) {
          const timeWrapper = child.querySelector('.ytp-time-wrapper');
          if (t.time) {
            if (timeWrapper && isElementVisible(timeWrapper)) {
              const tr = timeWrapper.getBoundingClientRect();
              addControlPill(timeWrapper, 'capsule', {
                left: tr.left,
                top: uniformCy - uniformH * 0.5,
                width: tr.width,
                height: uniformH,
                borderRadius: uniformH * 0.5
              });
              if (!child.querySelector('.ytp-chapter-container')) {
                taggedKids.add(child);
              }
            } else {
              const tr = child.getBoundingClientRect();
              addControlPill(child, 'capsule', {
                left: tr.left,
                top: uniformCy - uniformH * 0.5,
                width: tr.width,
                height: uniformH,
                borderRadius: uniformH * 0.5
              });
            }
          }
          if (t.chapter) {
            const nestedChap = child.querySelector('.ytp-chapter-container');
            if (nestedChap && isElementVisible(nestedChap)) {
              const titleEl = nestedChap.querySelector('.ytp-chapter-title-content');
              const hasText = titleEl && titleEl.textContent && titleEl.textContent.trim().length > 0;
              if (hasText) {
                const btn = nestedChap.querySelector('.ytp-chapter-title') || nestedChap;
                const cr = btn.getBoundingClientRect();
                addControlPill(btn, 'capsule', {
                  left: cr.left,
                  top: uniformCy - uniformH * 0.5,
                  width: cr.width,
                  height: uniformH,
                  borderRadius: uniformH * 0.5
                });
                if (btn !== nestedChap) taggedKids.add(nestedChap);
              }
            }
          }
          return;
        }
        if (cl.contains('ytp-chapter-container')) {
          if (!t.chapter) return;
          const titleEl = child.querySelector('.ytp-chapter-title-content');
          const hasText = titleEl && titleEl.textContent && titleEl.textContent.trim().length > 0;
          if (hasText) {
            const btn = child.querySelector('.ytp-chapter-title') || child;
            const cr = btn.getBoundingClientRect();
            addControlPill(btn, 'capsule', {
              left: cr.left,
              top: uniformCy - uniformH * 0.5,
              width: cr.width,
              height: uniformH,
              borderRadius: uniformH * 0.5
            });
            if (btn !== child) taggedKids.add(child);
          }
          return;
        }
        if (allowRightGroups && (cl.contains('ytp-right-controls-left') || cl.contains('ytp-right-controls-right'))) {
          if (t.rightControls) {
            this.addRightGroupPill(child, uniformH, uniformCy, addControlPill, taggedKids);
          }
          return;
        }
        if (cl.contains('ytdm-composer')) {
          if (t.rightControls) {
            const cr = child.getBoundingClientRect();
            addControlPill(child, 'capsule', {
              left: cr.left,
              top: uniformCy - uniformH * 0.5,
              width: Math.max(uniformH, cr.width),
              height: uniformH,
              borderRadius: uniformH * 0.5
            });
          }
          return;
        }
        if (cl.contains('ytp-fullscreen-grid-expand-button') || cl.contains('ytp-fullscreen-grid-button')) {
          const moreVideosOpen = Boolean((this.moreVideosPanel && this.moreVideosPanel.isConnected) || this.closingMoreVideos);
          if (!moreVideosOpen && !child.classList.contains('yt-lg-mv-anchor-hidden') && isElementVisible(child)) {
            const prevLen = pills.length;
            addControlPill(child, 'circle');
            if (pills.length > prevLen) {
              const ap = pills[pills.length - 1];
              this.lastMoreVideosAnchorRect = {
                cx: ap.left + ap.width * 0.5,
                cy: ap.top + ap.height * 0.5,
                d: ap.width
              };
            }
          }
          return;
        }
        if (t.rightControls) {
          addControlPill(child, 'circle');
        }
      };

      if (t.rightControls && rightControls && isElementVisible(rightControls)) {
        if (rightMode === 'split') {
          this.syncSplitSettingsButton();
        } else {
          this.syncSplitSettingsButton(true);
        }
      }
      this.syncFullscreenMoreVideosButton();

      if (leftControls) {
        for (const child of leftControls.children) {
          collectBarChild(child, true);
        }
      }

      // 5. Right controls bar — exact same uniformH and capsule roundness
      if (t.rightControls && rightControls && isElementVisible(rightControls)) {
        if (rightMode === 'split') {
          const rcLeft = this.chromeControls.querySelector('.ytp-right-controls-left');
          const rcRight = this.chromeControls.querySelector('.ytp-right-controls-right');
          if (rcLeft && rcRight && (isElementVisible(rcLeft) || isElementVisible(rcRight))) {
            taggedKids.add(rightControls);
            for (const child of rightControls.children) {
              collectBarChild(child, true);
            }
          } else {
            this.addGroupedRightControls(rightControls, uniformH, uniformCy, addControlPill, taggedKids);
          }
        } else {
          this.addGroupedRightControls(rightControls, uniformH, uniformCy, addControlPill, taggedKids);
        }
      }

      // 6. Fullscreen Quick Actions pill (Like/Dislike/Share/Ask/...) — nút Video khác (^) đã gia nhập thanh điều khiển!
      if (this.playerEl.classList.contains('ytp-fullscreen') || document.fullscreenElement) {
        const qaHost = this.playerEl.querySelector('.ytp-fullscreen-quick-actions, .ytp-quick-actions-bar');
        const qaMorphed = Boolean(qaHost && qaHost.classList.contains('yt-lg-qa-morphed-hidden'));
        const qaAutoHidden = Boolean(this.playerEl.classList.contains('ytp-autohide') && !this.controlsExit);
        if (qaHost && !qaMorphed && !qaAutoHidden && isElementVisible(qaHost)) {
          // Nâng mọi container tổ tiên (giữa playerEl và qaHost) lên trên .yt-lg-canvas (z-index: 59)
          // để icon Like/Dislike/Share/Ask/... luôn vẽ TRÊN mặt kính!
          let anc = qaHost;
          while (anc && anc !== this.playerEl && anc !== document.body) {
            if (!anc.classList.contains('ytp-chrome-bottom') && !anc.classList.contains('yt-lg-qa-above')) {
              anc.classList.add('yt-lg-qa-above');
              const pos = window.getComputedStyle(anc).position;
              if (pos === 'static') anc.classList.add('yt-lg-qa-rel');
            }
            anc = anc.parentElement;
          }
          const qaBtns = Array.from(qaHost.querySelectorAll('button, [role="button"]')).filter((b) => isElementVisible(b));
          let minL = Infinity;
          let maxR = -Infinity;
          let minT = Infinity;
          let maxB = -Infinity;
          for (const b of qaBtns) {
            const br = b.getBoundingClientRect();
            if (br.width < 12 || br.height < 12) continue;
            if (br.left < minL) minL = br.left;
            if (br.right > maxR) maxR = br.right;
            if (br.top < minT) minT = br.top;
            if (br.bottom > maxB) maxB = br.bottom;
            taggedKids.add(b);
          }
          if (Number.isFinite(minL) && maxR > minL + 20) {
            // Đồng bộ chiều cao & khoảng đệm quanh nút 1:1 với thanh điều khiển dưới và nút Cài đặt!
            const h = uniformH;
            const cy = (minT + maxB) * 0.5;
            const prevLen = pills.length;
            addControlPill(qaHost, 'capsule', {
              left: minL - 6,
              top: cy - h * 0.5,
              width: (maxR - minL) + 12,
              height: h,
              borderRadius: h * 0.5,
              keepY: true
            });
            if (pills.length > prevLen) {
              const qp = pills[pills.length - 1];
              this.lastQuickActionsPillRect = {
                left: qp.left,
                top: qp.top,
                width: qp.width,
                height: qp.height,
                cx: qp.left + qp.width * 0.5,
                cy: qp.top + qp.height * 0.5,
                borderRadius: qp.borderRadius
              };
            }
          }
        }
      }

      // Note: Settings & Right-click context popups are rendered on their own dedicated
      // .yt-lg-popup-canvas (z-index: 61) so they sit cleanly above bottom/center controls!

      // Prevent adjacent control-bar pills (e.g. Prev & Next) on the same horizontal row from touching/overlapping
      const barPills = pills.filter((p) => !p.isPopup).sort((a, b) => a.left - b.left);
      const minGap = s.shapePaddingPx <= 0 ? 3 : 1;
      for (let i = 0; i < barPills.length - 1; i++) {
        const cur = barPills[i];
        const next = barPills[i + 1];
        const sameRow = Math.abs((cur.top + cur.height * 0.5) - (next.top + next.height * 0.5)) < 18;
        if (!sameRow) continue;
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

    /* In Split-Group mode, place the Settings gear button directly between .ytp-right-controls-left
       and .ytp-right-controls-right so it becomes its own standalone circular Liquid Glass button
       with independent spring physics & Settings Liquid Morph origin (and restores cleanly on grouped/off). */
    syncSplitSettingsButton(forceRestore = false) {
      if (!this.chromeControls) return;
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      if (!rightControls) return;
      const rcLeft = this.chromeControls.querySelector('.ytp-right-controls-left');
      const rcRight = this.chromeControls.querySelector('.ytp-right-controls-right');
      if (!rcLeft || !rcRight) return;

      const wantSplit =
        !forceRestore &&
        !this.disposed &&
        currentSettings.enabled &&
        currentSettings.targets.rightControls &&
        currentSettings.rightControlsMode === 'split';

      const settingsBtn = this.chromeControls.querySelector('.ytp-settings-button');
      if (!settingsBtn) return;

      if (wantSplit) {
        // Pull .ytp-settings-button out of .ytp-right-controls-left into standalone slot ONLY if still nested inside rcLeft
        if (settingsBtn.parentElement === rcLeft) {
          rcLeft.after(settingsBtn);
        } else if (settingsBtn.parentElement !== rightControls && settingsBtn.parentElement !== leftControls) {
          rcLeft.after(settingsBtn);
        }
      } else {
        if (settingsBtn.parentElement !== rcLeft) {
          rcLeft.appendChild(settingsBtn);
        }
      }
    }

    /* Khi Fullscreen: đưa nút Video khác (^) gia nhập vào thanh điều khiển (.ytp-right-controls) để không đè lên
       sóng nhiệt KiraDan ở giữa, đồng thời cho phép kéo thả đổi vị trí (Chỉnh sửa bố cục) & lưu vào hồ sơ! */
    syncFullscreenMoreVideosButton(forceRestore = false) {
      if (!this.playerEl || !this.chromeControls) return;
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const isFs = Boolean(document.fullscreenElement || this.playerEl.classList.contains('ytp-fullscreen'));
      const wantDock = !forceRestore && !this.disposed && currentSettings.enabled && isFs && Boolean(rightControls);

      const btn = this.dockedMoreVideosBtn && this.dockedMoreVideosBtn.isConnected
        ? this.dockedMoreVideosBtn
        : this.playerEl.querySelector('.ytp-fullscreen-grid-expand-button, .ytp-fullscreen-grid-button');
      if (!btn) return;

      if (wantDock) {
        const inBar = btn.parentElement === rightControls || btn.parentElement === leftControls;
        if (!inBar) {
          if (!this.moreVideosNativeParent) {
            this.moreVideosNativeParent = btn.parentElement;
            this.moreVideosNativeNext = btn.nextSibling;
          }
          this.dockedMoreVideosBtn = btn;
          btn.classList.add('yt-lg-mv-docked');
          rightControls.insertBefore(btn, rightControls.firstElementChild || null);
          this.lastAppliedLayoutSig = '';
          this.layoutDirty = true;
          this.cachedSnapshot = null;
          if (!this.isApplyingLayout && !this.detachedDrag) {
            this.applyCustomLayout(false);
          }
        } else if (!btn.classList.contains('yt-lg-mv-docked')) {
          btn.classList.add('yt-lg-mv-docked');
          this.dockedMoreVideosBtn = btn;
        }
      } else {
        btn.classList.remove('yt-lg-mv-docked');
        const inBar = btn.parentElement === rightControls || btn.parentElement === leftControls;
        if (inBar && this.moreVideosNativeParent && this.moreVideosNativeParent.isConnected) {
          if (this.moreVideosNativeNext && this.moreVideosNativeNext.parentElement === this.moreVideosNativeParent) {
            this.moreVideosNativeParent.insertBefore(btn, this.moreVideosNativeNext);
          } else {
            this.moreVideosNativeParent.appendChild(btn);
          }
        }
        this.dockedMoreVideosBtn = null;
      }
    }

    // -------------------------------------------------------------------------
    // iPhone-Style Pull-to-Detach Layout Editor & Center <-> Bottom Play Docking
    // -------------------------------------------------------------------------

    getLayoutToken(blockEl) {
      if (!blockEl || !blockEl.classList) return null;
      const cl = blockEl.classList;
      if (cl.contains('ytp-play-button')) return 'play';
      if (cl.contains('ytp-prev-button')) return 'prev';
      if (cl.contains('ytp-next-button')) return 'next';
      if (cl.contains('ytp-volume-area')) return 'volume';
      if (cl.contains('ytp-time-display')) return 'time';
      if (cl.contains('ytp-chapter-container')) return 'chapter';
      if (cl.contains('ytp-right-controls-left')) return 'rc-left';
      if (cl.contains('ytp-right-controls-right')) return 'rc-right';
      if (cl.contains('ytp-settings-button')) return 'settings';
      if (cl.contains('ytp-fullscreen-grid-expand-button') || cl.contains('ytp-fullscreen-grid-button')) return 'more-videos';
      if (blockEl.dataset && blockEl.dataset.ytLgToken) return blockEl.dataset.ytLgToken;
      let key = '';
      if (blockEl.id) {
        key = `#${blockEl.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      } else {
        for (const cls of cl) {
          if (cls && cls !== 'ytp-button' && !cls.startsWith('yt-lg-') && !cls.startsWith('ytp-')) {
            key = `.${cls.replace(/[^a-zA-Z0-9_-]/g, '')}`;
            break;
          }
        }
      }
      if (!key) {
        key = `u${this.nextExtTokenIdx++}`;
      }
      const token = `ext:${key.slice(0, 56)}`;
      if (blockEl.dataset) blockEl.dataset.ytLgToken = token;
      return token;
    }

    getBlockForPill(pillEl) {
      if (!pillEl || !this.chromeControls) return null;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      let cur = pillEl;
      while (cur && cur !== this.chromeControls) {
        if (cur.parentElement === leftControls || cur.parentElement === rightControls) {
          return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    }

    getPillForBlock(blockEl) {
      if (!blockEl) return null;
      if (blockEl.getAttribute('data-yt-lg-pill') === '1') return blockEl;
      if (blockEl.classList.contains('ytp-time-display')) {
        const tw = blockEl.querySelector('.ytp-time-wrapper[data-yt-lg-pill="1"]');
        if (tw) return tw;
      }
      if (blockEl.classList.contains('ytp-chapter-container')) {
        const ct = blockEl.querySelector('.ytp-chapter-title[data-yt-lg-pill="1"]');
        if (ct) return ct;
      }
      return blockEl;
    }

    snapshotRightGroupMetrics(rightControls) {
      if (!rightControls) return;
      const dynamicAllowed = (el) =>
        el.classList.contains('ytp-subtitles-button') ||
        el.classList.contains('ytp-autonav-toggle-button') ||
        el.classList.contains('ytp-size-button') ||
        el.classList.contains('ytp-remote-button') ||
        el.classList.contains('ytp-fullscreen-button') ||
        el.classList.contains('ytp-miniplayer-button') ||
        el.classList.contains('ytdm-composer') ||
        el.classList.contains('ytdm-toggle') ||
        el.classList.contains('yt-lg-pin-btn') ||
        Boolean(el.querySelector && el.querySelector('.ytp-autonav-toggle-button'));

      for (const grpSel of [':scope > .ytp-right-controls-left', ':scope > .ytp-right-controls-right']) {
        const grp = rightControls.querySelector(grpSel);
        if (!grp) continue;
        for (const ch of grp.children) {
          const cs = window.getComputedStyle(ch);
          if ((cs.display === 'none' || cs.visibility === 'hidden') && !dynamicAllowed(ch)) {
            ch.setAttribute('data-yt-lg-native-hidden', '1');
            continue;
          }
          const svg = ch.querySelector(':scope > svg');
          if (svg) {
            const sr = svg.getBoundingClientRect();
            const svgCs = window.getComputedStyle(svg);
            const padX = (Number.parseFloat(svgCs.paddingLeft) || 0) + (Number.parseFloat(svgCs.paddingRight) || 0);
            const padY = (Number.parseFloat(svgCs.paddingTop) || 0) + (Number.parseFloat(svgCs.paddingBottom) || 0);
            const cw = Math.round(sr.width - padX);
            const chPx = Math.round(sr.height - padY);
            if (cw >= 14 && chPx >= 14 && cw <= 40 && chPx <= 40) {
              svg.style.setProperty('--yt-lg-svg-w', `${cw}px`);
              svg.style.setProperty('--yt-lg-svg-h', `${chPx}px`);
            }
          }
        }
      }
    }

    captureNativeLayout() {
      if (this.nativeLayout || !this.chromeControls) return;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (!leftControls || !rightControls) return;
      this.snapshotRightGroupMetrics(rightControls);
      const leftOrder = [];
      for (const ch of leftControls.children) {
        const tok = this.getLayoutToken(ch);
        if (tok) leftOrder.push(tok);
      }
      const rightOrder = [];
      for (const ch of rightControls.children) {
        const tok = this.getLayoutToken(ch);
        if (tok) rightOrder.push(tok);
      }
      this.nativeLayout = { leftOrder, rightOrder };
    }

    buildTokenMap() {
      const map = new Map();
      if (!this.chromeControls) return map;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      for (const container of [leftControls, rightControls]) {
        if (!container) continue;
        for (const ch of Array.from(container.children)) {
          const tok = this.getLayoutToken(ch);
          if (tok && !map.has(tok)) map.set(tok, ch);
        }
      }
      return map;
    }

    captureCurrentLayout() {
      if (!this.chromeControls) return { leftOrder: [], rightOrder: [] };
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      const leftOrder = [];
      const rightOrder = [];
      if (leftControls) {
        for (const ch of leftControls.children) {
          const tok = this.getLayoutToken(ch);
          if (tok) leftOrder.push(tok);
        }
      }
      if (rightControls) {
        for (const ch of rightControls.children) {
          const tok = this.getLayoutToken(ch);
          if (tok) rightOrder.push(tok);
        }
      }
      return sanitizeCustomLayout({ leftOrder, rightOrder });
    }

    snapshotAllBarPillRects() {
      const rects = new Map();
      if (!this.chromeControls) return rects;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      for (const container of [leftControls, rightControls]) {
        if (!container) continue;
        for (const ch of container.children) {
          const pillEl = this.getPillForBlock(ch);
          if (pillEl && isElementVisible(pillEl)) {
            const r = pillEl.getBoundingClientRect();
            if (r.width >= 8 && r.height >= 8) {
              rects.set(pillEl, { left: r.left, top: r.top });
            }
          }
        }
      }
      return rects;
    }

    applyFlipSprings(oldRects, carriedPillEl = null, popNeighbors = true) {
      for (const [pillEl, oldR] of oldRects.entries()) {
        if (!pillEl || !pillEl.isConnected || !isElementVisible(pillEl)) continue;
        const newR = pillEl.getBoundingClientRect();
        const dx = oldR.left - newR.left;
        const dy = oldR.top - newR.top;
        if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) continue;
        const sp = this.getOrCreateSpring(pillEl);
        sp.tx += dx;
        sp.ty += dy;
        if (pillEl === carriedPillEl) {
          sp.targetTx += dx;
          sp.targetTy += dy;
        } else {
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.reordering = true;
          if (popNeighbors) {
            sp.vty -= 44;
            sp.vel += 0.56;
            sp.vrz += Math.sign(-dx || 1) * 28;
          }
        }
      }
    }

    restoreNativeLayout(animateFlip = false) {
      if (!this.nativeLayout || !this.chromeControls || this.isApplyingLayout) return;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (!leftControls || !rightControls) return;
      this.isApplyingLayout = true;
      try {
        const tokenMap = this.buildTokenMap();
        let oldRects = null;
        if (animateFlip) {
          this.clearSpringTransforms();
          oldRects = this.snapshotAllBarPillRects();
        }
        const applyListInOrder = (container, tokens) => {
          let cursor = 0;
          for (const tok of tokens) {
            const el = tokenMap.get(tok);
            if (!el) continue;
            const ref = container.children[cursor] || null;
            if (el !== ref) {
              container.insertBefore(el, ref);
            }
            cursor += 1;
          }
        };
        applyListInOrder(leftControls, this.nativeLayout.leftOrder);
        applyListInOrder(rightControls, this.nativeLayout.rightOrder);
        this.syncSplitSettingsButton(currentSettings.rightControlsMode !== 'split' || !currentSettings.enabled);
        this.lastAppliedLayoutSig = '';
        if (animateFlip && oldRects) {
          this.applyFlipSprings(oldRects, null, true);
          this.markDirty(48);
          this.ensureLoop();
        }
      } finally {
        if (this.controlsObserver) this.controlsObserver.takeRecords();
        this.isApplyingLayout = false;
      }
    }

    applyCustomLayout(animateFlip = false) {
      if (!this.chromeControls || this.detachedDrag || this.isApplyingLayout) return;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (!leftControls || !rightControls) return;

      this.captureNativeLayout();
      const layout = sanitizeCustomLayout(currentSettings.customLayout);
      const isCustom = hasCustomLayout(layout);
      const isSplit = currentSettings.rightControlsMode === 'split';
      const sig = `${isSplit ? 'S' : 'G'}|${layout.leftOrder.join(',')}|${layout.rightOrder.join(',')}`;

      if (!isCustom) {
        if (this.lastAppliedLayoutSig) {
          this.restoreNativeLayout(animateFlip);
        }
        return;
      }

      this.isApplyingLayout = true;
      try {
        const tokenMap = this.buildTokenMap();
        const hasRcLeft = tokenMap.has('rc-left');
        const managedChildToken = (tok) =>
          hasRcLeft && (tok === 'ext:.ytdm-toggle' || tok === 'ext:.ytdm-composer' || tok === 'ext:.yt-lg-pin-btn');
        const wantLeft = [];
        const wantRight = [];
        const rightOnlyTokens = new Set(['rc-left', 'rc-right', 'settings']);
        for (const tok of layout.leftOrder) {
          if (managedChildToken(tok) || !tokenMap.has(tok)) continue;
          if (!isSplit && rightOnlyTokens.has(tok)) continue;
          wantLeft.push(tok);
        }
        for (const tok of layout.rightOrder) {
          if (managedChildToken(tok) || !tokenMap.has(tok)) continue;
          if (!isSplit && !rightOnlyTokens.has(tok) && tok !== 'more-videos' && !tok.startsWith('ext:')) {
            wantLeft.push(tok);
            continue;
          }
          wantRight.push(tok);
        }

        // Check if DOM is ALREADY in exact target order BEFORE touching a single node!
        const needsMove = (container, tokens) => {
          for (let i = 0; i < tokens.length; i++) {
            const el = tokenMap.get(tokens[i]);
            if (el && container.children[i] !== el) return true;
          }
          return false;
        };
        if (!needsMove(leftControls, wantLeft) && !needsMove(rightControls, wantRight)) {
          this.lastAppliedLayoutSig = sig;
          return;
        }

        let oldRects = null;
        if (animateFlip && this.lastAppliedLayoutSig !== '') {
          this.clearSpringTransforms();
          oldRects = this.snapshotAllBarPillRects();
        }

        const applyListInOrder = (container, tokens) => {
          let cursor = 0;
          for (const tok of tokens) {
            const el = tokenMap.get(tok);
            if (!el) continue;
            const ref = container.children[cursor] || null;
            if (el !== ref) {
              container.insertBefore(el, ref);
            }
            cursor += 1;
          }
        };
        applyListInOrder(leftControls, wantLeft);
        applyListInOrder(rightControls, wantRight);
        this.lastAppliedLayoutSig = sig;

        if (animateFlip && oldRects) {
          this.applyFlipSprings(oldRects, null, true);
          this.markDirty(48);
          this.ensureLoop();
        }
      } finally {
        if (this.controlsObserver) this.controlsObserver.takeRecords();
        this.isApplyingLayout = false;
      }
    }

    isLayoutDraggablePill(pillEl) {
      if (!pillEl || this.isMiniplayerActive()) return false;
      if (pillEl.classList.contains('ytp-popup') || pillEl.classList.contains('ytp-contextmenu')) return false;
      if (pillEl === this.centerPlayBtn) return currentSettings.playButtonPosition === 'center';
      if (pillEl === this.centerBackBtn || pillEl === this.centerFwdBtn) return false;
      const blockEl = this.getBlockForPill(pillEl);
      if (!blockEl) return false;
      // Danmaku composer/toggle & Pin stay unified inside rc-left capsule (never detach loose from rc-left!)
      if (
        blockEl.classList.contains('ytdm-composer') ||
        blockEl.classList.contains('ytdm-toggle') ||
        blockEl.classList.contains('yt-lg-pin-btn')
      ) {
        return false;
      }
      const rightControls = this.chromeControls && this.chromeControls.querySelector('.ytp-right-controls');
      // In grouped right-controls mode, individual left pills are reorderable (right bar is a single locked group)
      if (currentSettings.rightControlsMode !== 'split' && (pillEl === rightControls || blockEl.parentElement === rightControls)) {
        return false;
      }
      return Boolean(this.getLayoutToken(blockEl));
    }

    ensureDockIndicator() {
      if (this.dockIndicatorEl && this.dockIndicatorEl.isConnected) return this.dockIndicatorEl;
      const el = document.createElement('div');
      el.className = 'yt-lg-dock-indicator';
      const lbl = document.createElement('div');
      lbl.className = 'yt-lg-dock-label';
      el.appendChild(lbl);
      this.playerEl.appendChild(el);
      this.dockIndicatorEl = el;
      return el;
    }

    hideDockIndicator() {
      if (this.dockIndicatorEl) {
        this.dockIndicatorEl.classList.remove('is-visible', 'is-left-edge');
      }
    }

    removeDockIndicator() {
      if (this.dockIndicatorEl) {
        this.dockIndicatorEl.remove();
        this.dockIndicatorEl = null;
      }
    }

    resetPartedLeftPills() {
      if (!this.chromeControls) return;
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      if (!leftControls) return;
      for (const ch of leftControls.children) {
        const pillEl = this.getPillForBlock(ch);
        const sp = pillEl ? this.pillSprings.get(pillEl) : null;
        if (sp && sp.partedForCenterPlay) {
          sp.partedForCenterPlay = false;
          sp.targetTx = 0;
          sp.reordering = true;
        }
      }
    }

    beginDetachedDrag(pillEl, sp, e) {
      this.captureNativeLayout();
      const isCenterPlay = pillEl === this.centerPlayBtn;
      const blockEl = isCenterPlay ? null : this.getBlockForPill(pillEl);
      const token = isCenterPlay ? 'play' : this.getLayoutToken(blockEl);
      if (!token) return;

      this.clearSpringTransforms();
      const restRect = pillEl.getBoundingClientRect();
      const restCx = restRect.left + restRect.width * 0.5;
      const restCy = restRect.top + restRect.height * 0.5;
      const maxOffX = Math.max(8, restRect.width * 0.36);
      const maxOffY = Math.max(8, restRect.height * 0.36);
      const grabOffsetX = Math.max(-maxOffX, Math.min(maxOffX, sp.startX - restCx));
      const grabOffsetY = Math.max(-maxOffY, Math.min(maxOffY, sp.startY - restCy));

      sp.detached = true;
      sp.reordering = true;
      sp.target = 1.09;
      sp.vel += 2.6;
      playGlassHaptic('detach', 1);
      sp.targetSx = 0;
      sp.targetSy = 0;
      sp.targetPulse = 1.0;
      sp.targetTx = (e.clientX - grabOffsetX) - restCx;
      sp.targetTy = (e.clientY - grabOffsetY) - restCy;

      pillEl.classList.add('yt-lg-dragging-pill');
      this.playerEl.classList.add('yt-lg-is-reordering');
      if (isCenterPlay) {
        this.playerEl.classList.add('yt-lg-center-dragging');
      }

      this.detachedDrag = {
        pillEl,
        blockEl,
        token,
        isCenterPlay,
        isBottomPlay: !isCenterPlay && token === 'play',
        grabOffsetX,
        grabOffsetY,
        pointerX: e.clientX,
        pointerY: e.clientY,
        lastPointerX: e.clientX,
        lastPointerY: e.clientY,
        dockTarget: null,
        bottomDropIndex: 0
      };

      this.updateDetachedReflow();
      this.markDirty(48);
      this.ensureLoop();
    }

    updateDetachedReflow() {
      const drag = this.detachedDrag;
      if (!drag || !this.chromeControls || !this.playerEl) return;
      const playerBox = this.playerEl.getBoundingClientRect();
      const leftControls = this.chromeControls.querySelector('.ytp-left-controls');
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (!leftControls || !rightControls) return;

      const carriedCx = drag.pointerX - drag.grabOffsetX;
      const carriedCy = drag.pointerY - drag.grabOffsetY;

      // Case A: Carrying Center Play/Pause -> detect bottom-left dock zone & part bottom-left pills live!
      if (drag.isCenterPlay) {
        const inBottomZone =
          carriedCy >= playerBox.bottom - 145 &&
          carriedCx >= playerBox.left - 24 &&
          carriedCx <= playerBox.right + 24;

        if (!inBottomZone) {
          if (drag.dockTarget) {
            drag.dockTarget = null;
            this.resetPartedLeftPills();
            this.hideDockIndicator();
          }
          return;
        }

        const visibleLeft = [];
        for (const ch of leftControls.children) {
          if (ch.classList.contains('ytp-play-button')) continue;
          const pEl = this.getPillForBlock(ch);
          if (pEl && isElementVisible(pEl)) {
            const r = pEl.getBoundingClientRect();
            const sp = this.pillSprings.get(pEl);
            const tx = sp ? sp.tx : 0;
            visibleLeft.push({ block: ch, pill: pEl, restLeft: r.left - tx, restCx: (r.left - tx) + r.width * 0.5, width: r.width, height: r.height });
          }
        }

        // Default to index 0 (bottom-left corner!) unless dragged further along the left control bar
        let dropIdx = 0;
        for (let i = 0; i < visibleLeft.length; i++) {
          if (carriedCx > visibleLeft[i].restCx + 10) {
            dropIdx = i + 1;
          }
        }
        drag.dockTarget = 'bottom';
        drag.bottomDropIndex = dropIdx;

        const controlsRect = this.chromeControls.getBoundingClientRect();
        const isBigMode = this.playerEl.classList.contains('ytp-big-mode') || controlsRect.height >= 56;
        const slotSize = isBigMode ? 48 : 38;
        const shiftPx = slotSize + 8;

        for (let i = 0; i < visibleLeft.length; i++) {
          const item = visibleLeft[i];
          const wantTx = i >= dropIdx ? shiftPx : 0;
          const nsp = this.getOrCreateSpring(item.pill);
          if (nsp.targetTx !== wantTx || !nsp.partedForCenterPlay) {
            if (nsp.targetTx !== wantTx) {
              nsp.vty -= 32;
              nsp.vel += 0.42;
            }
            nsp.targetTx = wantTx;
            nsp.reordering = true;
            nsp.partedForCenterPlay = true;
          }
        }

        // Position clean circular dock slot indicator right inside the parted gap
        const ind = this.ensureDockIndicator();
        const leftRect = leftControls.getBoundingClientRect();
        let slotViewportX = leftRect.left;
        if (dropIdx > 0 && visibleLeft[dropIdx - 1]) {
          const prev = visibleLeft[dropIdx - 1];
          slotViewportX = prev.restLeft + prev.width + 6;
        } else if (visibleLeft[0]) {
          slotViewportX = visibleLeft[0].restLeft;
        }
        const slotViewportY = controlsRect.top + (controlsRect.height - slotSize) * 0.5;
        ind.style.left = `${(slotViewportX - playerBox.left).toFixed(1)}px`;
        ind.style.top = `${(slotViewportY - playerBox.top).toFixed(1)}px`;
        ind.style.width = `${slotSize}px`;
        ind.style.height = `${slotSize}px`;
        ind.classList.toggle('is-left-edge', (slotViewportX - playerBox.left) < 130);
        const lbl = ind.querySelector('.yt-lg-dock-label');
        if (lbl) lbl.textContent = i18nT('dockBottomLabel');
        ind.classList.add('is-visible');
        return;
      }

      // Case B: Carrying Bottom Play button high up into Center Video -> offer instant dock back to Center!
      if (drag.isBottomPlay && carriedCy < playerBox.top + playerBox.height * 0.64) {
        drag.dockTarget = 'center';
        const isBigMode = this.playerEl.classList.contains('ytp-big-mode');
        const size = isBigMode ? 78 : 64;
        const ind = this.ensureDockIndicator();
        ind.style.left = `${((playerBox.width - size) * 0.5).toFixed(1)}px`;
        ind.style.top = `${((playerBox.height - size) * 0.5).toFixed(1)}px`;
        ind.style.width = `${size}px`;
        ind.style.height = `${size}px`;
        ind.classList.remove('is-left-edge');
        const lbl = ind.querySelector('.yt-lg-dock-label');
        if (lbl) lbl.textContent = i18nT('dockCenterLabel');
        ind.classList.add('is-visible');
        return;
      }

      if (drag.dockTarget) {
        drag.dockTarget = null;
        this.hideDockIndicator();
      }

      // Case C: Live iPhone Home Screen horizontal slot parting across bottom control bar!
      const isSplit = currentSettings.rightControlsMode === 'split';
      const curParent = drag.blockEl ? drag.blockEl.parentElement : null;
      let targetContainer = curParent || leftControls;

      if (isSplit) {
        const lr = leftControls.getBoundingClientRect();
        const rr = rightControls.getBoundingClientRect();
        const splitMid = (lr.right + rr.left) * 0.5;
        if (curParent === leftControls && carriedCx > splitMid + 18) {
          targetContainer = rightControls;
        } else if (curParent === rightControls && carriedCx < splitMid - 18) {
          targetContainer = leftControls;
        }
      } else {
        targetContainer = leftControls;
      }

      const siblings = [];
      for (const ch of targetContainer.children) {
        if (ch === drag.blockEl) continue;
        if (ch.classList.contains('ytp-play-button') && this.playerEl.classList.contains('yt-lg-center-mode')) continue;
        const pEl = this.getPillForBlock(ch);
        if (!pEl || !isElementVisible(pEl)) continue;
        const r = pEl.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;
        const sp = this.pillSprings.get(pEl);
        const tx = sp ? sp.tx : 0;
        const restCx = (r.left - tx) + r.width * 0.5;
        siblings.push({ block: ch, restCx });
      }

      let insertBeforeNode = null;
      for (let i = 0; i < siblings.length; i++) {
        const sib = siblings[i];
        // 10px hysteresis prevents rapid boundary jitter when hovering right on a pill midpoint
        const curBefore = Boolean(
          drag.blockEl &&
          drag.blockEl.parentElement === targetContainer &&
          (drag.blockEl.compareDocumentPosition(sib.block) & Node.DOCUMENT_POSITION_FOLLOWING)
        );
        const threshold = curBefore ? sib.restCx + 10 : sib.restCx - 10;
        if (carriedCx < threshold) {
          insertBeforeNode = sib.block;
          break;
        }
      }

      const alreadyThere =
        drag.blockEl &&
        drag.blockEl.parentElement === targetContainer &&
        drag.blockEl.nextElementSibling === insertBeforeNode;

      if (!alreadyThere && drag.blockEl) {
        this.isApplyingLayout = true;
        try {
          this.clearSpringTransforms();
          const oldRects = this.snapshotAllBarPillRects();
          targetContainer.insertBefore(drag.blockEl, insertBeforeNode);
          this.applyFlipSprings(oldRects, drag.pillEl, true);
        } finally {
          if (this.controlsObserver) this.controlsObserver.takeRecords();
          this.isApplyingLayout = false;
        }
      }
    }

    finishDetachedDrag(e) {
      const drag = this.detachedDrag;
      if (!drag) return;
      playGlassHaptic('dock', 1);
      this.detachedDrag = null;
      this.pressedPillEl = null;
      this.suppressClickUntil = performance.now() + 360;

      if (drag.pillEl && drag.pillEl.isConnected) {
        drag.pillEl.classList.remove('yt-lg-dragging-pill');
      }
      this.playerEl.classList.remove('yt-lg-is-reordering', 'yt-lg-center-dragging');
      this.hideDockIndicator();
      this.resetPartedLeftPills();

      const dropX = (e && typeof e.clientX === 'number') ? e.clientX : drag.pointerX;
      const dropY = (e && typeof e.clientY === 'number') ? e.clientY : drag.pointerY;

      // 1. Center Play/Pause dropped onto Bottom-Left Control Bar -> switch to 'bottom' & sync everywhere!
      if (drag.isCenterPlay && drag.dockTarget === 'bottom') {
        if (drag.pillEl) {
          this.pillSprings.delete(drag.pillEl);
          this.cancelPopupTransform(drag.pillEl);
        }
        const leftControls = this.chromeControls && this.chromeControls.querySelector('.ytp-left-controls');
        const nativePlay = this.chromeControls && this.chromeControls.querySelector('.ytp-play-button');
        if (leftControls && nativePlay) {
          this.isApplyingLayout = true;
          try {
            const visibleNonPlay = [];
            for (const ch of leftControls.children) {
              if (ch === nativePlay) continue;
              const pEl = this.getPillForBlock(ch);
              if (pEl && isElementVisible(pEl)) visibleNonPlay.push(ch);
            }
            const refNode = visibleNonPlay[drag.bottomDropIndex] || null;
            leftControls.insertBefore(nativePlay, refNode);
          } finally {
            if (this.controlsObserver) this.controlsObserver.takeRecords();
            this.isApplyingLayout = false;
          }
        }
        const nextLayout = this.captureCurrentLayout();
        this.lastAppliedLayoutSig = `${currentSettings.rightControlsMode === 'split' ? 'S' : 'G'}|${nextLayout.leftOrder.join(',')}|${nextLayout.rightOrder.join(',')}`;
        persistSettingsPatch({
          playButtonPosition: 'bottom',
          customLayout: nextLayout
        });

        // Seamless flying landing bounce from cursor into the newly docked bottom-left Play button!
        if (nativePlay && nativePlay.isConnected) {
          this.clearSpringTransforms();
          const nr = nativePlay.getBoundingClientRect();
          if (nr.width >= 8) {
            const nsp = this.getOrCreateSpring(nativePlay);
            nsp.tx = (dropX - drag.grabOffsetX) - (nr.left + nr.width * 0.5);
            nsp.ty = (dropY - drag.grabOffsetY) - (nr.top + nr.height * 0.5);
            nsp.targetTx = 0;
            nsp.targetTy = 0;
            nsp.scale = 1.24;
            nsp.vel = -1.2;
            nsp.target = 1.0;
            nsp.reordering = true;
            nsp.pulse = 0.85;
            nsp.targetPulse = 0;
          }
        }
        this.markDirty(64);
        this.ensureLoop();
        return;
      }

      // 2. Bottom Play button dragged high into Center Video -> switch back to 'center' & sync everywhere!
      if (drag.isBottomPlay && drag.dockTarget === 'center') {
        if (drag.pillEl) {
          this.pillSprings.delete(drag.pillEl);
          this.cancelPopupTransform(drag.pillEl);
        }
        const nextLayout = this.captureCurrentLayout();
        this.lastAppliedLayoutSig = `${currentSettings.rightControlsMode === 'split' ? 'S' : 'G'}|${nextLayout.leftOrder.join(',')}|${nextLayout.rightOrder.join(',')}`;
        persistSettingsPatch({
          playButtonPosition: 'center',
          customLayout: nextLayout
        });
        this.playerEl.classList.add('yt-lg-center-mode');
        this.playerEl.classList.remove('yt-lg-center-hidden');
        if (this.centerPlayBtn && this.centerPlayBtn.isConnected) {
          const cr = this.centerPlayBtn.getBoundingClientRect();
          if (cr.width >= 8) {
            const csp = this.getOrCreateSpring(this.centerPlayBtn);
            csp.tx = (dropX - drag.grabOffsetX) - (cr.left + cr.width * 0.5);
            csp.ty = (dropY - drag.grabOffsetY) - (cr.top + cr.height * 0.5);
            csp.targetTx = 0;
            csp.targetTy = 0;
            csp.scale = 0.82;
            csp.vel = 2.4;
            csp.target = 1.0;
            csp.reordering = true;
            csp.pulse = 0.9;
            csp.targetPulse = 0;
          }
          for (const sideBtn of [this.centerBackBtn, this.centerFwdBtn]) {
            if (!sideBtn) continue;
            const side = sideBtn === this.centerBackBtn ? -1 : 1;
            const ssp = this.getOrCreateSpring(sideBtn);
            ssp.tx = -side * 34;
            ssp.targetTx = 0;
            ssp.scale = 0.72;
            ssp.vel = 2.2;
            ssp.target = 1.0;
            ssp.reordering = true;
          }
        }
        this.markDirty(64);
        this.ensureLoop();
        return;
      }

      // 3. Standard release: bounce detached pill elastically into its new slot & save customLayout!
      const sp = this.pillSprings.get(drag.pillEl);
      if (sp) {
        sp.pressed = false;
        sp.detached = false;
        sp.reordering = true;
        sp.target = 1.0;
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetDiag = 0;
        sp.targetRx = 0;
        sp.targetRy = 0;
        sp.targetRz = 0;
        sp.targetPulse = 0;
        sp.vel += 1.4;
      }

      if (!drag.isCenterPlay) {
        const nextLayout = this.captureCurrentLayout();
        this.lastAppliedLayoutSig = `${currentSettings.rightControlsMode === 'split' ? 'S' : 'G'}|${nextLayout.leftOrder.join(',')}|${nextLayout.rightOrder.join(',')}`;
        persistSettingsPatch({ customLayout: nextLayout });
      }

      this.markDirty(64);
      this.ensureLoop();
    }

    cancelDetachedDrag() {
      if (!this.detachedDrag) return;
      const drag = this.detachedDrag;
      this.detachedDrag = null;
      this.pressedPillEl = null;
      if (drag.pillEl && drag.pillEl.isConnected) {
        drag.pillEl.classList.remove('yt-lg-dragging-pill');
        const sp = this.pillSprings.get(drag.pillEl);
        if (sp) {
          sp.pressed = false;
          sp.detached = false;
          sp.reordering = true;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetRx = 0;
          sp.targetRy = 0;
          sp.targetRz = 0;
          sp.targetPulse = 0;
        }
      }
      this.playerEl.classList.remove('yt-lg-is-reordering', 'yt-lg-center-dragging');
      this.hideDockIndicator();
      this.resetPartedLeftPills();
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
          right = Math.min(gr.right, u.left + u.width + 6);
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
          left = Math.min(directRect.left, united.left - 8);
          right = Math.max(directRect.right, united.left + united.width + 4);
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

    syncPinnedTimeline(video) {
      if (!video || !this.chromeBottom) return;
      if (!this.isBottomPinned() || !this.playerEl.classList.contains('ytp-autohide')) {
        this.lastPinnedSec = -1;
        this.lastPinnedPlayX = -1;
        this.lastPinnedBufX = -1;
        return;
      }
      const dur = video.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;

      const now = performance.now();
      let cache = this.pinnedTimelineCache;
      const needRebuild =
        !cache ||
        !cache.bar ||
        !cache.bar.isConnected ||
        cache.dur !== dur ||
        (cache.chapters.length > 0 && cache.chapters[0].pp && !cache.chapters[0].pp.isConnected) ||
        this.layoutDirty ||
        (now - cache.ts) > 2500;
      if (needRebuild) {
        const isLive = Boolean(this.chromeBottom.querySelector('.ytp-time-display.ytp-live'));
        const bar = this.chromeBottom.querySelector('.ytp-progress-bar');
        const barW = bar ? bar.offsetWidth : 0;
        const scrubber = this.chromeBottom.querySelector('.ytp-scrubber-container');
        const timeEl = this.chromeBottom.querySelector('.ytp-time-current');
        const chNodes = bar ? bar.querySelectorAll('.ytp-chapter-hover-container') : [];
        const chapters = [];
        for (let i = 0; i < chNodes.length; i++) {
          const ch = chNodes[i];
          const cw = ch.offsetWidth;
          if (cw <= 0) continue;
          chapters.push({
            left: ch.offsetLeft,
            width: cw,
            pp: ch.querySelector('.ytp-play-progress'),
            lp: ch.querySelector('.ytp-load-progress')
          });
        }
        cache = {
          ts: now,
          dur,
          isLive,
          bar,
          barW,
          scrubber,
          timeEl,
          chapters,
          pp: (!chapters.length && bar) ? bar.querySelector('.ytp-play-progress') : null,
          lp: (!chapters.length && bar) ? bar.querySelector('.ytp-load-progress') : null
        };
        this.pinnedTimelineCache = cache;
      }

      if (cache.isLive || !cache.bar || cache.barW <= 0) return;

      const cur = Math.max(0, Math.min(dur, video.currentTime || 0));
      const ratio = cur / dur;

      // 1. Keep current playback time ticking live while YouTube autohides internally
      const curSec = Math.floor(cur);
      if (curSec !== this.lastPinnedSec) {
        this.lastPinnedSec = curSec;
        const timeEl = cache.timeEl;
        if (timeEl && timeEl.isConnected) {
          const h = Math.floor(curSec / 3600);
          const m = Math.floor((curSec % 3600) / 60);
          const s = curSec % 60;
          const formatted = h > 0
            ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
            : `${m}:${String(s).padStart(2, '0')}`;
          if (timeEl.textContent !== formatted) {
            timeEl.textContent = formatted;
          }
        }
      }

      // 2. Zero-reflow GPU transform update (only mutates DOM when scrubber/buffer visibly moved >= 0.4px!)
      const barW = cache.barW;
      const playX = ratio * barW;
      let bufRatio = 0;
      try {
        const bf = video.buffered;
        for (let i = 0; i < bf.length; i++) {
          if (bf.start(i) <= cur + 0.5 && bf.end(i) >= cur) {
            bufRatio = Math.max(bufRatio, Math.min(1, bf.end(i) / dur));
          }
        }
      } catch (_err) { /* ignore */ }
      const bufX = bufRatio * barW;

      const playMoved = this.lastPinnedPlayX < 0 || Math.abs(playX - this.lastPinnedPlayX) >= 0.4;
      const bufMoved = this.lastPinnedBufX < 0 || Math.abs(bufX - this.lastPinnedBufX) >= 1.0;
      if (!playMoved && !bufMoved) return;
      if (playMoved) this.lastPinnedPlayX = playX;
      if (bufMoved) this.lastPinnedBufX = bufX;

      if (playMoved && cache.scrubber) {
        cache.scrubber.style.transform = `translateX(${playX.toFixed(1)}px)`;
      }

      const chapters = cache.chapters;
      if (chapters.length > 0) {
        for (let i = 0; i < chapters.length; i++) {
          const ch = chapters[i];
          if (playMoved && ch.pp) {
            const localPlay = Math.max(0, Math.min(1, (playX - ch.left) / ch.width));
            ch.pp.style.transform = `scaleX(${localPlay.toFixed(4)})`;
          }
          if (bufMoved && bufRatio > 0 && ch.lp) {
            const localBuf = Math.max(0, Math.min(1, (bufX - ch.left) / ch.width));
            ch.lp.style.transform = `scaleX(${localBuf.toFixed(4)})`;
          }
        }
      } else {
        if (playMoved && cache.pp) cache.pp.style.transform = `scaleX(${ratio.toFixed(4)})`;
        if (bufMoved && bufRatio > 0 && cache.lp) cache.lp.style.transform = `scaleX(${bufRatio.toFixed(4)})`;
      }
    }

    resetPinnedWatermark() {
      if (this.wmEl && this.wmEl.isConnected) {
        this.wmEl.style.removeProperty('transform');
      }
      this.wmEl = null;
      this.wmLiftCur = 0;
      this.wmTargetLift = 0;
      this.lastWmWantLift = false;
      this.lastWmLookupMs = 0;
      this.pinnedTimelineCache = null;
      this.lastControlsShiftY = 0;
      this.fsResyncTimers = [];
    }

    /* Measure actual screen overlap between .iv-branding watermark and the pinned Liquid Glass bar
       and lift .iv-branding directly via GPU translate3d so it ALWAYS sits cleanly 10px above the bar! */
    syncPinnedWatermark(isMiniplayer, dt, canReuseLayout = false) {
      let wm = this.wmEl;
      if (!wm || !wm.isConnected) {
        const now = performance.now();
        if (!this.layoutDirty && this.lastWmLookupMs && (now - this.lastWmLookupMs) < 2500) {
          return false;
        }
        this.lastWmLookupMs = now;
        wm = this.playerEl ? this.playerEl.querySelector('.iv-branding') : null;
        this.wmEl = wm;
        this.wmLiftCur = 0;
        this.wmTargetLift = null;
      }
      if (!wm) return false;

      const wantLift =
        !isMiniplayer &&
        this.isBottomPinned() &&
        this.playerEl.classList.contains('ytp-autohide') &&
        Boolean(this.chromeControls);

      let targetLift = 0;
      if (wantLift) {
        if (canReuseLayout && this.lastWmWantLift && this.wmTargetLift != null) {
          targetLift = this.wmTargetLift;
        } else {
          const cr = this.chromeControls.getBoundingClientRect();
          const wr = wm.getBoundingClientRect();
          if (cr.height > 12 && wr.height > 4) {
            const barTop = cr.top - (currentSettings.shapePaddingPx || 0);
            // Reconstruct untransformed bottom edge without resetting transform mid-frame
            const baseBottom = wr.bottom + this.wmLiftCur;
            const desiredBottom = barTop - 10;
            if (baseBottom > desiredBottom) {
              targetLift = Math.ceil(baseBottom - desiredBottom);
            }
          }
          this.wmTargetLift = targetLift;
        }
      } else {
        this.wmTargetLift = 0;
      }
      this.lastWmWantLift = wantLift;

      if (Math.abs(targetLift - this.wmLiftCur) < 0.35) {
        this.wmLiftCur = targetLift;
        if (targetLift <= 0) {
          if (wm.style.transform) wm.style.removeProperty('transform');
        } else {
          wm.style.setProperty('transform', `translate3d(0px, ${(-targetLift).toFixed(1)}px, 0px)`, 'important');
        }
        return false;
      }

      const k = 1 - Math.exp(-18 * Math.min(0.034, Math.max(0.001, dt || 0.016)));
      this.wmLiftCur += (targetLift - this.wmLiftCur) * k;
      if (this.wmLiftCur < 0.35 && targetLift === 0) {
        this.wmLiftCur = 0;
        wm.style.removeProperty('transform');
        return false;
      }
      wm.style.setProperty('transform', `translate3d(0px, ${(-this.wmLiftCur).toFixed(1)}px, 0px)`, 'important');
      return true;
    }

    isBottomPinned() {
      return Boolean(
        currentSettings.pinControlBar ||
        this.detachedDrag ||
        this.volBoostOpen ||
        (this.playerEl && this.playerEl.classList.contains('ytdm-typing'))
      );
    }

    // =========================================================================
    // Normalize Unlock — Hold Volume Icon 0.5s -> Squeeze -> Elastic 200% Boost
    // =========================================================================

    cancelVolumeHold() {
      const vh = this.volHold;
      if (!vh) return;
      if (vh.btn && vh.btn.isConnected) {
        vh.btn.classList.remove('yt-lg-vol-holding');
        vh.btn.style.removeProperty('--yt-lg-hold-p');
      }
      this.volHold = null;
    }

    stepVolumeHold(now) {
      const vh = this.volHold;
      if (!vh || !vh.active || vh.triggered) return false;
      const elapsed = Math.max(0, now - vh.startMs);
      const p = Math.min(1, elapsed / 500);
      const ease = p * p;

      if (vh.btn && vh.btn.isConnected) {
        vh.btn.style.setProperty('--yt-lg-hold-p', ease.toFixed(3));
      }
      if (vh.pillEl) {
        const sp = this.getOrCreateSpring(vh.pillEl);
        // Progressive hydraulic squeeze-in ("đang bị ép") while charging to 0.5s
        sp.target = 1.0 - 0.17 * ease;
        sp.targetSx = -0.10 * ease;
        sp.targetSy = -0.17 * ease;
        sp.targetTy = 3.5 * ease;
        sp.targetPulse = 0.65 + 0.35 * ease;
      }

      if (elapsed >= 500) {
        vh.triggered = true;
        this.suppressClickUntil = now + 650;
        if (vh.btn && vh.btn.isConnected) {
          vh.btn.classList.remove('yt-lg-vol-holding');
          vh.btn.style.removeProperty('--yt-lg-hold-p');
        }
        if (vh.pillEl) {
          const sp = this.getOrCreateSpring(vh.pillEl);
          sp.pressed = false;
          sp.target = 1.0;
          sp.targetTx = 0;
          sp.targetTy = 0;
          sp.targetSx = 0;
          sp.targetSy = 0;
          sp.targetPulse = 0;
          sp.vel = Math.max(sp.vel, 3.2);
          sp.vty -= 45;
          sp.pulse = 1.0;
        }
        if (this.pressedPillEl === vh.pillEl) {
          this.pressedPillEl = null;
        }
        this.volHold = null;
        this.toggleVolumeBoostPanel();
      }
      return true;
    }

    syncVolBoostFromVideo(video) {
      if (!video || this.isApplyingVolBoost) return;
      if (video.muted) {
        if (this.volBoostPct > 100) {
          setVideoAudioBoostGain(video, 1.0);
        }
        this.volBoostPct = 0;
      } else if (video.volume < 0.99) {
        if (this.volBoostPct > 100) {
          setVideoAudioBoostGain(video, 1.0);
        }
        this.volBoostPct = Math.round(video.volume * 100);
      } else if (this.volBoostPct < 100) {
        this.volBoostPct = Math.round(video.volume * 100);
      }
      this.updateVolumeBoostIconState();
      if (this.volBoostEl && this.volBoostEl.isConnected) {
        this.updateVolumeBoostUI();
      }
    }

    updateVolumeBoostIconState() {
      const muteBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-mute-button');
      if (muteBtn) {
        muteBtn.classList.toggle('yt-lg-vol-boosted', this.volBoostPct > 100);
        muteBtn.classList.toggle('yt-lg-vol-max', this.volBoostPct >= 200);
      }
    }

    triggerVolumeMaxShake() {
      const now = performance.now();
      if (now - this.lastVolShakeMs < 460) return;
      this.lastVolShakeMs = now;
      // 3-collision elastic horizontal shudder directly on the Boost Liquid Glass panel + original haptic SFX!
      this.volBoostShakeStartMs = now;
      playVolumeMaxSfx();
      this.markDirty(44);
      this.ensureLoop();
    }

    applyVolumeBoostPercent(pct, fromDrag = false) {
      const video = this.boundVideo || this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
      const prevPct = this.volBoostPct;
      const clamped = Math.max(0, Math.min(200, Math.round(pct)));
      this.volBoostPct = clamped;
      if (video) {
        this.isApplyingVolBoost = true;
        try {
          if (clamped <= 100) {
            setVideoAudioBoostGain(video, 1.0);
            video.muted = clamped === 0;
            video.volume = clamped / 100;
          } else {
            video.muted = false;
            video.volume = 1.0;
            setVideoAudioBoostGain(video, clamped / 100);
          }
        } catch (_err) { /* ignore */ }
        this.isApplyingVolBoost = false;
      }
      if (clamped === 200 && (prevPct < 200 || fromDrag)) {
        this.triggerVolumeMaxShake();
      }
      this.updateVolumeBoostIconState();
      this.updateVolumeBoostUI();
      this.markDirty(12);
      this.ensureLoop();
    }

    updateVolumeBoostUI() {
      const el = this.volBoostEl;
      if (!el || !el.isConnected) return;
      const pct = Math.max(0, Math.min(200, Math.round(this.volBoostPct)));
      const isBoosted = pct > 100;
      el.classList.toggle('is-boosted', isBoosted);
      const normW = Math.min(100, pct);
      const boostW = Math.max(0, pct - 100);
      el.style.setProperty('--vb-norm', `${normW}%`);
      el.style.setProperty('--vb-boost', `${boostW}%`);
      el.style.setProperty('--vb-pos', `${(pct / 2).toFixed(2)}%`);
    }

    positionVolumeBoostPanel() {
      const el = this.volBoostEl;
      if (!el || !el.isConnected) return null;
      const pRect = this.playerEl.getBoundingClientRect();
      if (pRect.width < 120 || pRect.height < 90) return null;

      const muteBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-mute-button');
      const volRect = muteBtn && muteBtn.isConnected ? muteBtn.getBoundingClientRect() : null;
      const progEl = this.chromeBottom && this.chromeBottom.querySelector('.ytp-progress-bar-container');
      const progRect = progEl && progEl.isConnected ? progEl.getBoundingClientRect() : null;

      const panelW = el.offsetWidth || 246;
      const panelH = el.offsetHeight || 40;

      // Anchor directly above the timeline bar, expanding cleanly leftward from the Volume icon (clamped inside player!)
      const anchorRight = volRect
        ? (volRect.left - pRect.left) + volRect.width * 0.85
        : Math.min(pRect.width - 14, panelW + 14);
      let left = anchorRight - panelW;
      left = Math.max(14, Math.min(pRect.width - panelW - 14, left));

      const bottomEdge = progRect
        ? (progRect.top - pRect.top) - 10
        : (volRect ? (volRect.top - pRect.top) - 14 : pRect.height - 64);
      const top = Math.max(12, Math.min(pRect.height - panelH - 12, bottomEdge - panelH));

      el.style.left = `${left.toFixed(1)}px`;
      el.style.top = `${top.toFixed(1)}px`;

      this.volBoostOrigin = volRect
        ? {
            cx: volRect.left + volRect.width * 0.5,
            cy: volRect.top + volRect.height * 0.5
          }
        : {
            cx: pRect.left + left + panelW * 0.85,
            cy: pRect.top + top + panelH + 24
          };

      return {
        left: pRect.left + left,
        top: pRect.top + top,
        width: panelW,
        height: panelH,
        bottom: pRect.top + top + panelH
      };
    }

    openVolumeBoostPanel() {
      if (this.disposed || !currentSettings.enabled) return;
      const video = this.boundVideo || this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
      if (video && this.volBoostPct <= 100) {
        this.volBoostPct = video.muted ? 0 : Math.round(video.volume * 100);
      }

      if (!this.volBoostEl || !this.volBoostEl.isConnected) {
        const panel = document.createElement('div');
        panel.className = 'yt-lg-volboost-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', i18nT('volBoostTitle'));
        panel.innerHTML = `
          <div class="yt-lg-volboost-slider-wrap">
            <div class="yt-lg-volboost-track">
              <div class="yt-lg-volboost-zone-normal"><div class="yt-lg-volboost-fill-normal"></div></div>
              <div class="yt-lg-volboost-zone-boost"><div class="yt-lg-volboost-fill-boost"></div></div>
            </div>
            <div class="yt-lg-volboost-divider"></div>
            <div class="yt-lg-volboost-thumb"></div>
          </div>
        `;

        const stopEvt = (ev) => {
          ev.stopPropagation();
        };
        panel.addEventListener('click', stopEvt);
        panel.addEventListener('dblclick', stopEvt);
        panel.addEventListener('mousedown', stopEvt);

        const sliderWrap = panel.querySelector('.yt-lg-volboost-slider-wrap');
        const updateFromClientX = (clientX, isMove = false) => {
          const sr = sliderWrap.getBoundingClientRect();
          if (sr.width < 10) return;
          const rawRatio = (clientX - sr.left) / sr.width;
          const ratio = Math.max(0, Math.min(1, rawRatio));
          let pct = Math.round(ratio * 200);
          // Gentle magnetic detent right at 100% so landing on native unity gain is effortless
          if (Math.abs(pct - 100) <= 3) pct = 100;
          const overPx = clientX > sr.right
            ? (clientX - sr.right)
            : (clientX < sr.left ? (clientX - sr.left) : 0);
          const bs = this.volBoostStretch;
          if (Math.abs(overPx) > 1) {
            const sign = overPx > 0 ? 1 : -1;
            const pull = Math.tanh(Math.abs(overPx) / 68);
            bs.targetTx = sign * 18 * pull;
            bs.targetSx = 0.095 * pull;
            bs.targetSy = -0.055 * pull;
          } else {
            bs.targetTx = 0;
            bs.targetSx = 0;
            bs.targetSy = 0;
          }
          const pushingPastMax = isMove && rawRatio >= 1.02;
          this.applyVolumeBoostPercent(pct, pushingPastMax);
        };

        sliderWrap.addEventListener('pointerdown', (ev) => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          this.volBoostEntered = true;
          this.volBoostDragging = true;
          panel.classList.add('is-dragging');
          try { sliderWrap.setPointerCapture(ev.pointerId); } catch (_err) { /* ignore */ }
          updateFromClientX(ev.clientX, false);
        });
        sliderWrap.addEventListener('pointermove', (ev) => {
          if (!this.volBoostDragging) return;
          ev.preventDefault();
          ev.stopPropagation();
          updateFromClientX(ev.clientX, true);
        });
        const endDrag = (ev) => {
          if (!this.volBoostDragging) return;
          this.volBoostDragging = false;
          panel.classList.remove('is-dragging');
          this.volBoostStretch.targetTx = 0;
          this.volBoostStretch.targetSx = 0;
          this.volBoostStretch.targetSy = 0;
          this.markDirty(42);
          this.ensureLoop();
          try { sliderWrap.releasePointerCapture(ev.pointerId); } catch (_err) { /* ignore */ }
        };
        sliderWrap.addEventListener('pointerup', endDrag);
        sliderWrap.addEventListener('pointercancel', endDrag);
        sliderWrap.addEventListener('wheel', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const step = ev.deltaY < 0 ? 5 : -5;
          this.applyVolumeBoostPercent(this.volBoostPct + step, step > 0 && this.volBoostPct >= 200);
        }, { passive: false });

        this.playerEl.appendChild(panel);
        this.volBoostEl = panel;
      }

      if (!this.onVolBoostKeyDown) {
        this.onVolBoostKeyDown = (ev) => {
          if (ev.key === 'Escape' && this.volBoostOpen) {
            this.closeVolumeBoostPanel();
          }
        };
        document.addEventListener('keydown', this.onVolBoostKeyDown, true);
      }

      this.volBoostOpen = true;
      this.volBoostClosing = false;
      this.volBoostEntered = false;
      this.volBoostArmAtMs = performance.now() + 360;
      ensureVolumeMaxSfx();
      if (this.volBoostLeaveTimer) {
        window.clearTimeout(this.volBoostLeaveTimer);
        this.volBoostLeaveTimer = 0;
      }
      this.volBoostSnapped = this.volBoostU >= 0.58;
      // Snappy iPhone app-open launch velocity upward from the Volume icon!
      this.volBoostVel = Math.max(this.volBoostVel, 7.6);
      // Collapse normal click-expanded volume slider so the Volume glass pill lifts cleanly upward as ONE droplet!
      const expVol = this.chromeControls && this.chromeControls.querySelector('.ytp-volume-area.yt-lg-vol-expanded');
      if (expVol) expVol.classList.remove('yt-lg-vol-expanded');
      this.playerEl.classList.add('yt-lg-volboost-open');
      this.updateVolumeBoostUI();
      this.positionVolumeBoostPanel();
      this.wakeFromSleep();
      this.layoutDirty = true;
      this.markDirty(88);
      this.ensureLoop();
    }

    closeVolumeBoostPanel() {
      if (!this.volBoostEl || !this.volBoostEl.isConnected) {
        this.volBoostOpen = false;
        this.volBoostClosing = false;
        this.playerEl.classList.remove('yt-lg-volboost-open');
        return;
      }
      this.volBoostOpen = false;
      this.volBoostClosing = true;
      // Anticipate-and-slam suction just like Settings menu closing!
      this.volBoostVel = this.volBoostU > 0.72 ? 2.4 : Math.min(this.volBoostVel, -5.5);
      this.playerEl.classList.remove('yt-lg-volboost-open');
      this.markDirty(64);
      this.ensureLoop();
    }

    toggleVolumeBoostPanel() {
      if (this.volBoostOpen && !this.volBoostClosing) {
        this.closeVolumeBoostPanel();
      } else {
        this.openVolumeBoostPanel();
      }
    }

    stepVolumeBoostPanel(dt, pillsViewport = []) {
      const el = this.volBoostEl;
      if (!el || !el.isConnected) {
        this.volBoostOpen = false;
        this.volBoostClosing = false;
        this.volBoostU = 0;
        this.volBoostVel = 0;
        this.volBoostSnapped = false;
        return null;
      }

      const muteBtn = this.chromeControls && this.chromeControls.querySelector('.ytp-mute-button');
      const volArea = muteBtn ? (muteBtn.closest('.ytp-volume-area') || muteBtn) : null;
      let anchorPill = null;
      if (volArea && pillsViewport && pillsViewport.length > 0) {
        for (let i = 0; i < pillsViewport.length; i++) {
          const p = pillsViewport[i];
          if (p.el === volArea || (p.el && muteBtn && p.el.contains(muteBtn))) {
            anchorPill = p;
            break;
          }
        }
      }

      if (this.volBoostClosing) {
        // Anticipate-and-slam fluid droplet suction straight back into the Volume slot
        this.volBoostVel += (-350 * Math.max(0.18, this.volBoostU) - 5.5 * this.volBoostVel) * dt;
        this.volBoostU += this.volBoostVel * dt;
      } else {
        // Fast iPhone app-open Liquid Morph lift spring (snappy upward travel + subtle elastic settle)
        const acc = 360 * (1.0 - this.volBoostU) - 20.5 * this.volBoostVel;
        this.volBoostVel += acc * dt;
        this.volBoostU += this.volBoostVel * dt;
        if (!this.volBoostSnapped && this.volBoostU >= 0.58) {
          this.volBoostSnapped = true;
        }
      }

      if (this.volBoostClosing && this.volBoostU <= 0.03) {
        if (anchorPill && anchorPill.el) {
          this.kickAnchorBarSpring(anchorPill.el, 32, 0.16, -0.20);
        }
        this.cancelPopupTransform(el);
        el.remove();
        this.volBoostEl = null;
        this.volBoostOpen = false;
        this.volBoostClosing = false;
        this.volBoostU = 0;
        this.volBoostVel = 0;
        this.volBoostSnapped = false;
        if (this.volShakeAnim) {
        try { this.volShakeAnim.cancel(); } catch (_err) { /* ignore */ }
        this.volShakeAnim = null;
      }
      const expVolClean = this.chromeControls && this.chromeControls.querySelector('.ytp-volume-area.yt-lg-vol-expanded');
      if (expVolClean) expVolClean.classList.remove('yt-lg-vol-expanded');
      if (this.onVolBoostKeyDown) {
          document.removeEventListener('keydown', this.onVolBoostKeyDown, true);
          this.onVolBoostKeyDown = null;
        }
        return null;
      }

      const active =
        this.volBoostClosing ||
        Math.abs(1.0 - this.volBoostU) > 0.003 ||
        Math.abs(this.volBoostVel) > 0.025;
      if (!active) {
        this.volBoostU = 1.0;
        this.volBoostVel = 0;
      }

      const rect = this.positionVolumeBoostPanel();
      if (!rect) return null;

      const baseR = rect.height * 0.5;

      if (active && anchorPill) {
        const volCx = this.volBoostOrigin ? this.volBoostOrigin.cx : (anchorPill.left + anchorPill.width * 0.5);
        const pose = this.computeSettingsLiquidMorphPose(
          this.volBoostU,
          rect,
          anchorPill,
          volCx,
          baseR,
          this.volBoostVel,
          this.volBoostClosing
        );
        const has3d = Boolean(currentSettings.tilt3d) && Math.abs(pose.dom.rx) > 0.04;
        const tiltScale = pose.box.k > 0.5 ? Math.min(1, Math.max(0, (this.volBoostU - 0.25) / 0.5)) : 1.0;
        const tilt3d = has3d && tiltScale > 0.02
          ? `perspective(560px) rotateX(${(pose.dom.rx * tiltScale).toFixed(2)}deg) `
          : '';
        const orig = `${(rect.width * 0.5).toFixed(1)}px ${(rect.height * 0.5).toFixed(1)}px`;
        const tr = `translate3d(${pose.dom.tx.toFixed(2)}px, ${pose.dom.ty.toFixed(2)}px, 0) ${tilt3d}scale(${pose.dom.scaleX.toFixed(4)}, ${pose.dom.scaleY.toFixed(4)})`;
        this.setPopupTransform(el, tr, orig);
        el.style.opacity = pose.dom.opacity.toFixed(3);

        // Droplet lift-off: the bottom Volume glass circle shrinks smoothly into a trailing water droplet
        // that stretches & snaps off as the Boost card rises upward (NO duplicate glass circle left behind!)
        const tLift = Math.max(0, Math.min(1, this.volBoostU));
        const tailFrac = Math.max(0, 1.0 - tLift / 0.62);
        if (pose.box.k > 0.5 && tailFrac > 0.04) {
          const tailScale = 0.28 + 0.72 * Math.sqrt(tailFrac);
          const aCx = anchorPill.left + anchorPill.width * 0.5;
          const aCy = anchorPill.top + anchorPill.height * 0.5;
          const tw = anchorPill.width * tailScale;
          const th = anchorPill.height * tailScale;
          anchorPill.left = aCx - tw * 0.5;
          anchorPill.top = aCy - th * 0.5;
          anchorPill.width = tw;
          anchorPill.height = th;
          anchorPill.borderRadius = Math.min(tw, th) * 0.5;
          return {
            active: true,
            pill: null,
            hideAnchorPill: false,
            morphPartner: {
              anchorEl: anchorPill.el,
              ...pose.box
            }
          };
        }

        return {
          active: true,
          pill: {
            el,
            isVolBoost: true,
            left: pose.box.left,
            top: pose.box.top,
            width: pose.box.width,
            height: pose.box.height,
            scaleX: pose.dom.scaleX,
            scaleY: pose.dom.scaleY,
            borderRadius: pose.box.borderRadius,
            customAlpha: 1.0,
            clickPulse: 0
          },
          hideAnchorPill: true,
          anchorEl: anchorPill.el,
          morphPartner: null
        };
      }

      // Settled resting state — compose rubber-band overscroll stretch + 3-collision elastic bump at 200%!
      const bs = this.volBoostStretch;
      const sK = 280;
      const sD = 16.5;
      bs.vtx += (sK * (bs.targetTx - bs.tx) - sD * bs.vtx) * dt;
      bs.tx += bs.vtx * dt;
      bs.vsx += (sK * (bs.targetSx - bs.sx) - sD * bs.vsx) * dt;
      bs.sx += bs.vsx * dt;
      bs.vsy += (sK * (bs.targetSy - bs.sy) - sD * bs.vsy) * dt;
      bs.sy += bs.vsy * dt;
      const stretchActive =
        Math.abs(bs.tx) > 0.06 || Math.abs(bs.vtx) > 0.25 ||
        Math.abs(bs.sx) > 0.0008 || Math.abs(bs.vsx) > 0.004 ||
        Math.abs(bs.sy) > 0.0008 || Math.abs(bs.vsy) > 0.004;
      if (!stretchActive) {
        bs.tx = bs.vtx = bs.sx = bs.vsx = bs.sy = bs.vsy = 0;
      }

      const shakeAge = this.volBoostShakeStartMs > 0 ? (performance.now() - this.volBoostShakeStartMs) / 460 : 1;
      const shakeActive = shakeAge >= 0 && shakeAge < 1;
      if (!shakeActive && this.volBoostShakeStartMs > 0) {
        this.volBoostShakeStartMs = 0;
      }

      if (shakeActive || stretchActive) {
        let sTx = bs.tx;
        let sSx = 1.0 + bs.sx;
        let sSy = 1.0 + bs.sy;
        if (shakeActive) {
          const decay = Math.pow(1 - shakeAge, 1.35);
          const wave = Math.sin(shakeAge * Math.PI * 6); // Exactly 3 full elastic back-and-forth collisions!
          sTx += 13.5 * wave * decay;
          sSx *= 1.0 + 0.036 * Math.abs(wave) * decay;
          sSy *= 1.0 - 0.018 * Math.abs(wave) * decay;
        }
        const orig = `${(rect.width * 0.5).toFixed(1)}px ${(rect.height * 0.5).toFixed(1)}px`;
        this.setPopupTransform(el, `translate3d(${sTx.toFixed(2)}px, 0px, 0) scale(${sSx.toFixed(4)}, ${sSy.toFixed(4)})`, orig);
        el.style.opacity = '1';
        const w = rect.width * sSx;
        const h = rect.height * sSy;
        const cx = rect.left + rect.width * 0.5 + sTx;
        const cy = rect.top + rect.height * 0.5;
        return {
          active: true,
          pill: {
            el,
            isVolBoost: true,
            left: cx - w * 0.5,
            top: cy - h * 0.5,
            width: w,
            height: h,
            scaleX: sSx,
            scaleY: sSy,
            borderRadius: Math.min(Math.min(w, h) * 0.5, baseR),
            customAlpha: 1.0,
            clickPulse: 0
          },
          hideAnchorPill: Boolean(anchorPill && anchorPill.el),
          anchorEl: anchorPill ? anchorPill.el : null,
          morphPartner: null
        };
      }

      this.cancelPopupTransform(el);
      el.style.opacity = '1';
      return {
        active: false,
        pill: {
          el,
          isVolBoost: true,
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          scaleX: 1,
          scaleY: 1,
          borderRadius: Math.min(Math.min(rect.width, rect.height) * 0.5, baseR),
          customAlpha: 1.0,
          clickPulse: 0
        },
        hideAnchorPill: Boolean(anchorPill && anchorPill.el),
        anchorEl: anchorPill ? anchorPill.el : null,
        morphPartner: null
      };
    }

    destroyVolumeBoost(resetAudio = false) {
      this.cancelVolumeHold();
      if (this.volBoostLeaveTimer) {
        window.clearTimeout(this.volBoostLeaveTimer);
        this.volBoostLeaveTimer = 0;
      }
      this.volBoostShakeStartMs = 0;
      this.volBoostEntered = false;
      this.volSliderDrag = null;
      this.volBoostStretch = {
        tx: 0, vtx: 0, targetTx: 0,
        sx: 0, vsx: 0, targetSx: 0,
        sy: 0, vsy: 0, targetSy: 0
      };
      const expVolClean = this.chromeControls && this.chromeControls.querySelector('.ytp-volume-area.yt-lg-vol-expanded');
      if (expVolClean) expVolClean.classList.remove('yt-lg-vol-expanded');
      if (this.onVolBoostKeyDown) {
        document.removeEventListener('keydown', this.onVolBoostKeyDown, true);
        this.onVolBoostKeyDown = null;
      }
      if (this.volBoostEl) {
        this.cancelPopupTransform(this.volBoostEl);
        this.volBoostEl.remove();
        this.volBoostEl = null;
      }
      this.volBoostOpen = false;
      this.volBoostClosing = false;
      this.volBoostU = 0;
      this.volBoostVel = 0;
      this.volBoostSnapped = false;
      this.volBoostDragging = false;
      this.playerEl.classList.remove('yt-lg-volboost-open');
      if (resetAudio && this.volBoostPct > 100) {
        const video = this.boundVideo || this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video');
        if (video) setVideoAudioBoostGain(video, 1.0);
        this.volBoostPct = 100;
      }
      this.updateVolumeBoostIconState();
    }

    ensurePinButton() {
      if (this.disposed || !currentSettings.enabled || !this.chromeControls) return;
      const rightControls = this.chromeControls.querySelector('.ytp-right-controls');
      if (!rightControls) return;
      // Search across all of chromeControls (using computed display, never transient offsetWidth!)
      // so moving .ytp-right-controls-left to the left side NEVER duplicates Pin or splits Danmaku out of rc-left!
      const rcLeft = this.chromeControls.querySelector('.ytp-right-controls-left');
      const useRcLeft = Boolean(rcLeft && window.getComputedStyle(rcLeft).display !== 'none');
      const host = useRcLeft ? rcLeft : rightControls;

      // Deduplicate any stale .ytdm-toggle / .ytdm-composer / .yt-lg-pin-btn & heal them cleanly inside rc-left!
      const allComposers = Array.from(this.chromeControls.querySelectorAll('.ytdm-composer'));
      for (let i = 1; i < allComposers.length; i++) allComposers[i].remove();
      const composerEl = allComposers[0] || null;

      const allToggles = Array.from(this.chromeControls.querySelectorAll('.ytdm-toggle'));
      for (let i = 1; i < allToggles.length; i++) allToggles[i].remove();
      const toggleEl = allToggles[0] || null;

      if (useRcLeft && (
        (composerEl && composerEl.parentElement !== rcLeft) ||
        (toggleEl && toggleEl.parentElement !== rcLeft)
      )) {
        const prevApplying = this.isApplyingLayout;
        this.isApplyingLayout = true;
        try {
          if (composerEl && composerEl.parentElement !== rcLeft) {
            rcLeft.prepend(composerEl);
          }
          if (toggleEl && toggleEl.parentElement !== rcLeft) {
            if (composerEl && composerEl.parentElement === rcLeft) composerEl.after(toggleEl);
            else rcLeft.prepend(toggleEl);
          }
        } finally {
          if (this.controlsObserver) this.controlsObserver.takeRecords();
          this.isApplyingLayout = prevApplying;
        }
      }

      const allPins = Array.from(this.chromeControls.querySelectorAll('.yt-lg-pin-btn'));
      let btn = allPins[0] || null;
      for (let i = 1; i < allPins.length; i++) allPins[i].remove();
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ytp-button yt-lg-pin-btn';
        btn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path class="yt-lg-pin-head" d="M9 4.5h6l-1.2 4.8 2.7 2.5v1.4H7.5v-1.4l2.7-2.5L9 4.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
          '<path d="M12 13.2V20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
          '</svg>';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const next = !currentSettings.pinControlBar;
          playGlassHaptic('toggle', next ? 1 : -1);
          currentSettings = mergeSettings({ ...currentSettings, pinControlBar: next });
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
            try {
              chrome.storage.sync.set({ [STORAGE_KEY]: currentSettings });
            } catch (_err) { /* ignore */ }
          }
          for (const ctrl of controllers.values()) {
            ctrl.syncEnabledState();
            ctrl.markDirty(16);
            ctrl.ensureLoop();
          }
        });

        // Place neatly right after Danmaku's toggle/composer (or at the start of right controls)
        const ytdmToggle = host.querySelector(':scope > .ytdm-toggle');
        const ytdmComposer = host.querySelector(':scope > .ytdm-composer');
        if (ytdmToggle) ytdmToggle.after(btn);
        else if (ytdmComposer) ytdmComposer.after(btn);
        else host.prepend(btn);
      } else if (btn.parentElement !== host) {
        const ytdmToggle = host.querySelector(':scope > .ytdm-toggle');
        if (ytdmToggle) ytdmToggle.after(btn);
        else host.prepend(btn);
      }

      this.pinBtn = btn;
      const pinned = Boolean(currentSettings.pinControlBar);
      btn.classList.toggle('is-pinned', pinned);
      const label = i18nT(pinned ? 'pinBtnOn' : 'pinBtnOff');
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', String(pinned));
    }

    destroyPinButton() {
      if (this.pinBtn) {
        this.cancelPopupTransform(this.pinBtn);
        this.pinBtn.remove();
        this.pinBtn = null;
      }
    }

    collectShockwaveIcons() {
      const icons = [];
      const seen = new Set();
      const add = (el) => {
        if (!el || seen.has(el) || !isElementVisible(el)) return;
        seen.add(el);
        icons.push(el);
      };
      if (this.chromeControls) {
        // Individual buttons inside right controls (Danmaku, Pin, Autoplay, CC, Settings, Theater, Cast, Fullscreen...)
        const rightBtns = this.chromeControls.querySelectorAll('.ytp-right-controls .ytp-button, .ytp-right-controls button, .ytp-right-controls a.ytp-button');
        for (const btn of rightBtns) {
          if (btn.classList.contains('ytdm-composer') || btn.closest('.ytdm-composer')) continue;
          add(btn);
        }
        // Individual icon/content nodes inside left controls (child glyphs/labels so they never collide with parent pill springs!)
        const leftSel = [
          '.ytp-left-controls > .ytp-play-button svg',
          '.ytp-left-controls > .ytp-prev-button svg',
          '.ytp-left-controls > .ytp-next-button svg',
          '.ytp-left-controls .ytp-mute-button svg',
          '.ytp-left-controls .ytp-time-contents',
          '.ytp-left-controls .ytp-chapter-title-content'
        ].join(',');
        for (const el of this.chromeControls.querySelectorAll(leftSel)) {
          add(el);
        }
      }
      // Center overlay button SVG glyphs
      for (const cBtn of [this.centerBackBtn, this.centerPlayBtn, this.centerFwdBtn]) {
        if (cBtn && isElementVisible(cBtn)) {
          const svg = cBtn.querySelector('svg');
          if (svg) add(svg);
        }
      }
      return icons;
    }

    stepIconShockwaves(activeRipple, dt) {
      if (activeRipple && this.danmakuRipple && this.danmakuRipple.icons) {
        const hitIcons = this.danmakuRipple.hitIcons;
        const maxR = Math.max(1, this.danmakuRipple.maxRadius * 1.15);
        for (const el of this.danmakuRipple.icons) {
          if (!el || !el.isConnected || hitIcons.has(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) continue;
          const cx = r.left + r.width * 0.5;
          const cy = r.top + r.height * 0.5;
          const dx = cx - activeRipple.x;
          const dy = cy - activeRipple.y;
          const dist = Math.hypot(dx, dy);
          if (activeRipple.radius < dist - 14) continue;

          hitIcons.add(el);
          let w = this.iconWaves.get(el);
          if (!w) {
            w = { tx: 0, vtx: 0, ty: 0, vty: 0, sc: 1, vsc: 0, rz: 0, vrz: 0 };
            this.iconWaves.set(el, w);
          }
          const nx = dist > 1 ? dx / dist : 1;
          const ny = dist > 1 ? dy / dist : -0.6;
          const att = Math.max(0.58, 1.0 - dist / maxR);
          // Strong, juicy outward shockwave shove + upward hop + elastic pop & tilt per icon!
          w.vtx += nx * 390 * att;
          w.vty += (ny * 85 - 155) * att;
          w.vsc += 5.4 * att;
          w.vrz += nx * 240 * att;
        }
      }

      if (this.iconWaves.size === 0) return false;
      let anyActive = false;
      const K = 265;
      const D = 10.6;
      for (const [el, w] of Array.from(this.iconWaves.entries())) {
        if (!el || !el.isConnected) {
          this.iconWaves.delete(el);
          continue;
        }
        w.vtx += (-K * w.tx - D * w.vtx) * dt;
        w.tx = Math.max(-28, Math.min(28, w.tx + w.vtx * dt));
        w.vty += (-K * w.ty - D * w.vty) * dt;
        w.ty = Math.max(-24, Math.min(14, w.ty + w.vty * dt));
        w.vsc += (-K * (w.sc - 1.0) - D * w.vsc) * dt;
        w.sc = Math.max(0.78, Math.min(1.52, w.sc + w.vsc * dt));
        w.vrz += (-K * w.rz - D * w.vrz) * dt;
        w.rz = Math.max(-26, Math.min(26, w.rz + w.vrz * dt));

        const settled =
          Math.abs(w.tx) < 0.06 && Math.abs(w.vtx) < 0.25 &&
          Math.abs(w.ty) < 0.06 && Math.abs(w.vty) < 0.25 &&
          Math.abs(w.sc - 1.0) < 0.001 && Math.abs(w.vsc) < 0.005 &&
          Math.abs(w.rz) < 0.05 && Math.abs(w.vrz) < 0.25;

        if (settled) {
          this.cancelPopupTransform(el);
          this.iconWaves.delete(el);
        } else {
          const tr = `translate3d(${w.tx.toFixed(2)}px, ${w.ty.toFixed(2)}px, 0) rotate(${w.rz.toFixed(2)}deg) scale(${w.sc.toFixed(4)})`;
          this.setPopupTransform(el, tr, '50% 50%');
          anyActive = true;
        }
      }
      return anyActive;
    }

    beginControlsExit() {
      if (this.disposed || !currentSettings.enabled || this.isBottomPinned()) return;
      if (this.playerEl.classList.contains('unstarted-mode') || this.playerEl.classList.contains('ad-showing')) return;
      playGlassHaptic('controls-out', -1);
      if (this.controlsVis <= 0.015 && !this.wasControlsHidden) {
        this.controlsVis = 1.0;
      }
      this.controlsExit = {
        startMs: performance.now(),
        targetsAssigned: false,
        fromRest: this.controlsVis > 0.92
      };
      this.controlsDirPending = 'out';
      this.playerEl.classList.remove('yt-lg-controls-entering');
      this.playerEl.classList.add('yt-lg-controls-exiting');
      this.playerEl.style.setProperty('--yt-lg-exit-opacity', this.controlsVis.toFixed(3));
      this.markDirty(48);
    }

    /* Non-linear mid-air reversal: keeps EVERY pill's live position & velocity and curves smoothly back home! */
    interruptControlsExit() {
      playGlassHaptic('controls-in', 1);
      this.controlsExit = null;
      this.wasControlsHidden = false;
      this.controlsDirPending = 'in';
      this.playerEl.classList.remove('yt-lg-controls-exiting', 'yt-lg-controls-sleeping');
      if (this.controlsVis < 0.995) {
        this.playerEl.classList.add('yt-lg-controls-entering');
        this.playerEl.style.setProperty('--yt-lg-exit-opacity', this.controlsVis.toFixed(3));
      } else {
        this.playerEl.classList.remove('yt-lg-controls-entering');
        this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
      }
      // Flip every active exiting spring target straight back home while preserving its live momentum
      // AND re-applying the crisp center-outward stagger delay so hovering back in after 0.2s still waves in per-pill!
      const pRect = this.playerEl.getBoundingClientRect();
      const playerCx = pRect.left + pRect.width * 0.5;
      const hasCenter = Boolean(
        this.centerContainer &&
        !this.playerEl.classList.contains('yt-lg-center-hidden') &&
        (this.pillSprings.has(this.centerPlayBtn) || this.pillSprings.has(this.centerBackBtn) || this.pillSprings.has(this.centerFwdBtn))
      );
      const barRanked = [];
      for (const [el, sp] of this.pillSprings.entries()) {
        if (!el || !sp || sp.pressed || sp.popIn) continue;
        sp.exiting = false;
        sp.unlock = true;
        sp.target = 1.0;
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        if (el === this.centerPlayBtn) {
          sp.delay = 0;
        } else if (el === this.centerBackBtn) {
          sp.delay = 0.028;
        } else if (el === this.centerFwdBtn) {
          sp.delay = 0.044;
        } else {
          const er = el.isConnected ? el.getBoundingClientRect() : null;
          const dist = er ? Math.abs((er.left + er.width * 0.5) - playerCx) : 9999;
          barRanked.push({ sp, dist });
        }
      }
      barRanked.sort((a, b) => a.dist - b.dist);
      const baseDelay = hasCenter ? 0.025 : 0.0;
      for (let i = 0; i < barRanked.length; i++) {
        barRanked[i].sp.delay = baseDelay + i * 0.028;
      }
      this.markDirty(60);
    }

    finishControlsExit(forReopen = false) {
      if (forReopen) {
        this.interruptControlsExit();
        return;
      }
      if (!this.controlsExit && !this.playerEl.classList.contains('yt-lg-controls-exiting') && !this.playerEl.classList.contains('yt-lg-controls-entering')) return;
      this.controlsExit = null;
      this.controlsDirPending = null;
      this.controlsVis = 0;
      this.playerEl.classList.remove('yt-lg-controls-exiting', 'yt-lg-controls-entering');
      this.playerEl.classList.add('yt-lg-controls-sleeping');
      this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
      this.wasControlsHidden = true;
      for (const el of Array.from(this.exitTransformedEls)) {
        this.cancelPopupTransform(el);
      }
      this.exitTransformedEls.clear();
      this.clearSpringTransforms();
      this.pillSprings.clear();
      if (this.renderer && !this.playerEl.classList.contains('yt-lg-has-captions')) {
        this.renderer.clear();
        if (typeof this.renderer.releaseVideoResources === 'function') {
          this.renderer.releaseVideoResources();
        }
        this.lastGeometrySig = '';
      }
      // Immediately enter zero-CPU / zero-GPU Deep Sleep once controls finish hiding (if no popups or liquid subtitles)!
      if (
        !this.wasSettingsOpen &&
        !this.wasContextOpen &&
        !this.closingSettings &&
        !this.playerEl.classList.contains('yt-lg-has-captions')
      ) {
        this.enterSleep();
      }
    }

    stopVideoFrameLoop() {
      if (this.videoFrameCbId !== null && this.boundVideo && typeof this.boundVideo.cancelVideoFrameCallback === 'function') {
        try { this.boundVideo.cancelVideoFrameCallback(this.videoFrameCbId); } catch (_err) { /* ignore */ }
      }
      this.videoFrameCbId = null;
    }

    isVideoSyncLocked() {
      if (currentSettings.glassStyle === 'clear' || currentSettings.glassStyle === 'blur') return false;
      if (currentSettings.renderSyncMode !== 'video') return false;
      const v = this.boundVideo;
      if (!v || v.paused || v.ended || v.readyState < 2 || typeof v.requestVideoFrameCallback !== 'function') {
        return false;
      }
      const hasCriticalGesture = Boolean(
        this.pressedPillEl ||
        this.detachedDrag ||
        this.volHold ||
        this.volBoostEl ||
        this.closingSettings ||
        this.settingsLiquidMorph ||
        this.controlsExit ||
        this.controlsVis < 0.994 ||
        this.danmakuRipple ||
        this.wasSettingsOpen ||
        this.wasContextOpen
      );
      return !hasCriticalGesture;
    }

    startVideoFrameLoop() {
      const video = this.boundVideo;
      // Clear mode NEVER samples video frames — skip rVFC completely for literal 0% idle CPU & GPU!
      if (currentSettings.glassStyle === 'clear' || currentSettings.glassStyle === 'blur') return;
      if (
        this.disposed ||
        this.isSleeping ||
        !currentSettings.enabled ||
        !video ||
        this.videoFrameCbId !== null ||
        typeof video.requestVideoFrameCallback !== 'function'
      ) {
        return;
      }
      const onVideoFrame = () => {
        this.videoFrameCbId = null;
        if (this.disposed || this.boundVideo !== video || this.isSleeping || !currentSettings.enabled || currentSettings.glassStyle === 'clear' || currentSettings.glassStyle === 'blur') return;
        if (document.hidden) {
          this.enterSleep();
          return;
        }
        const now = performance.now();
        // In Standard Blur mode, throttle blurred backdrop video-frame refreshes to ~30Hz (~32ms)
        // to cut 4K NV12->RGBA video copy + blur GPU load in HALF while animations still run at full monitor Hz!
        const isBlurMode = currentSettings.glassStyle === 'blur';
        if (isBlurMode && (now - this.lastBlurUploadMs) < 31) {
          if (!this.disposed && this.boundVideo === video && !this.isSleeping && currentSettings.enabled) {
            this.videoFrameCbId = video.requestVideoFrameCallback(onVideoFrame);
          }
          return;
        }
        if (isBlurMode) this.lastBlurUploadMs = now;
        this.videoFrameId += 1;
        const mightBeVisible =
          !this.playerEl.classList.contains('ytp-autohide') ||
          this.isBottomPinned() ||
          this.playerEl.classList.contains('yt-lg-has-captions') ||
          !this.wasControlsHidden ||
          this.wasSettingsOpen ||
          this.wasContextOpen ||
          Boolean(this.closingSettings) ||
          Boolean(this.controlsExit);
        if (!mightBeVisible) {
          this.enterSleep();
          return;
        }
        // Zero-latency direct render on the exact decoded video V-Sync frame (cancels redundant queued rAF!)
        if (this.rafId !== null) {
          window.cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        this.renderFrame(false);
        if (!this.disposed && this.boundVideo === video && !this.isSleeping && currentSettings.enabled) {
          this.videoFrameCbId = video.requestVideoFrameCallback(onVideoFrame);
        }
      };
      this.videoFrameCbId = video.requestVideoFrameCallback(onVideoFrame);
    }

    enterSleep() {
      if (this.disposed) return;
      this.isSleeping = true;
      this.layoutDirty = true;
      this.cachedSnapshot = null;
      this.dirtyFrames = 0;
      this.stopLoop();
      this.stopVideoFrameLoop();
      this.clearSpringTransforms();
      this.pillSprings.clear();
      this.pointer.targetActive = 0;
      this.pointer.active = 0;
      if (this.tooltipTilt.wasVisible && this.tooltipTilt.el) {
        this.cancelPopupTransform(this.tooltipTilt.el);
        this.tooltipTilt.wasVisible = false;
      }
      if (this.lastGeometrySig && this.renderer) {
        this.renderer.clear();
        this.lastGeometrySig = '';
      }
      // Release all WebGL video textures & blur FBOs immediately so GPU VRAM & shader load drop to zero!
      if (this.renderer && typeof this.renderer.releaseVideoResources === 'function') {
        this.renderer.releaseVideoResources();
      }
      if (this.popupRenderer && typeof this.popupRenderer.releaseVideoResources === 'function') {
        this.popupRenderer.releaseVideoResources();
      }
      if (this.contextRenderer && typeof this.contextRenderer.releaseVideoResources === 'function') {
        this.contextRenderer.releaseVideoResources();
      }
      // Hide WebGL canvas completely via CSS class (.yt-lg-sleeping overrides display: block !important)
      // and disable CSS Standard Blur on hidden controls so Chrome restores hardware video overlay (MPO)!
      this.playerEl.classList.add('yt-lg-sleeping', 'yt-lg-controls-sleeping');
      if (this.popupCanvas) this.popupCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
      if (this.contextCanvas) this.contextCanvas.classList.remove('yt-lg-visible', 'yt-lg-morphing');
    }

    wakeFromSleep() {
      if (!this.isSleeping || this.disposed || !currentSettings.enabled) return;
      this.isSleeping = false;
      this.playerEl.classList.remove('yt-lg-sleeping', 'yt-lg-canvas-idle');
      if (this.canvas && this.canvas.style.display === 'none') {
        this.canvas.style.display = '';
      }
      this.videoFrameId += 1;
      this.startVideoFrameLoop();
    }

    isControlsHidden(isMiniplayer, fineScrubbingFlag = null) {
      if (document.hidden) return true;
      const isFine = fineScrubbingFlag !== null ? fineScrubbingFlag : (!isMiniplayer && this.isFineScrubbingActive());
      if (isFine) return true;
      if (this.controlsExit) return false;
      if (!isMiniplayer && this.isBottomPinned()) return false;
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
      const autohide = this.playerEl.classList.contains('ytp-autohide');
      if (autohide) {
        // Once our exit animation has finished (wasControlsHidden), stay cleanly hidden immediately!
        if (this.wasControlsHidden) return true;
        const op = Number.parseFloat(window.getComputedStyle(this.chromeBottom).opacity);
        if (op <= 0.01) return true;
      }
      const bottomRect = this.chromeBottom.getBoundingClientRect();
      return bottomRect.width < 120 || bottomRect.height < 16;
    }

    ensureVideoBinding(video) {
      if (this.boundVideo === video) return;
      const evts = ['play', 'pause', 'playing', 'ended', 'seeked', 'loadeddata', 'timeupdate', 'volumechange'];
      if (this.boundVideo) {
        if (this.videoFrameCbId !== null && typeof this.boundVideo.cancelVideoFrameCallback === 'function') {
          try { this.boundVideo.cancelVideoFrameCallback(this.videoFrameCbId); } catch (_err) { /* ignore */ }
        }
        this.videoFrameCbId = null;
        if (this.onVideoEvent) {
          for (const ev of evts) {
            this.boundVideo.removeEventListener(ev, this.onVideoEvent);
          }
        }
      }
      this.boundVideo = video;
      this.videoFrameId += 1;
      this.lastRenderedVideoFrameId = -1;
      if (!video) return;

      const hasRvfc = typeof video.requestVideoFrameCallback === 'function';
      this.onVideoEvent = (ev) => {
        if (ev && ev.type === 'volumechange') {
          this.syncVolBoostFromVideo(video);
          if (!this.volBoostEl) return;
        }
        // In Clear mode, keep pinned timeline ticking on timeupdate WITHOUT waking WebGL rendering!
        if (currentSettings.glassStyle === 'clear' && ev && ev.type === 'timeupdate') {
          if (!this.isSleeping && this.isBottomPinned() && this.playerEl.classList.contains('ytp-autohide')) {
            this.syncPinnedTimeline(video);
          }
          return;
        }
        // Stay completely asleep (0 CPU / 0 GPU) while controls, popups, & liquid subtitles are hidden!
        if (this.isSleeping) return;
        // When rVFC is active, ignore noisy 4Hz timeupdate events to avoid unnecessary redraw wakes
        if (hasRvfc && ev && ev.type === 'timeupdate') return;
        this.videoFrameId += 1;
        this.updateCenterPlayIcon(video);
        if (currentSettings.glassStyle === 'clear' && ev && ev.type !== 'play' && ev.type !== 'pause' && ev.type !== 'ended') {
          return;
        }
        this.markDirty(3);
        this.ensureLoop();
      };
      for (const ev of evts) {
        video.addEventListener(ev, this.onVideoEvent, { passive: true });
      }

      if (hasRvfc) {
        this.startVideoFrameLoop();
      }

      this.updateCenterPlayIcon(video);
    }

    stepVolumeMorph(volPill, dt) {
      const vm = this.volMorph;
      if (!volPill || !volPill.el) {
        vm.initialized = false;
        vm.el = null;
        return null;
      }
      const left = volPill.left;
      const right = volPill.left + volPill.width;
      if (!vm.initialized || vm.el !== volPill.el) {
        vm.initialized = true;
        vm.el = volPill.el;
        vm.lastLeft = left;
        vm.lastRight = right;
        vm.tx = vm.vtx = vm.sx = vm.vsx = vm.sy = vm.vsy = 0;
        return null;
      }
      const stepL = left - vm.lastLeft;
      const stepR = right - vm.lastRight;
      vm.lastLeft = left;
      vm.lastRight = right;
      const growW = stepR - stepL;
      if (Math.abs(growW) > 0.15 && Math.abs(growW) < 220) {
        const g = 14 * Math.tanh(growW / 14);
        vm.vtx += g * 4.4;
        vm.vsx += (g / Math.max(42, volPill.width)) * 4.2;
        vm.vsy -= (g / Math.max(42, volPill.width)) * 1.5;
      }
      const K = 290;
      const D = 15.2;
      vm.vtx += (-K * vm.tx - D * vm.vtx) * dt;
      vm.tx = Math.max(-14, Math.min(14, vm.tx + vm.vtx * dt));
      vm.vsx += (-K * vm.sx - D * vm.vsx) * dt;
      vm.sx = Math.max(-0.12, Math.min(0.14, vm.sx + vm.vsx * dt));
      vm.vsy += (-K * vm.sy - D * vm.vsy) * dt;
      vm.sy = Math.max(-0.08, Math.min(0.08, vm.sy + vm.vsy * dt));

      const active =
        Math.abs(vm.tx) > 0.06 || Math.abs(vm.vtx) > 0.3 ||
        Math.abs(vm.sx) > 0.0008 || Math.abs(vm.vsx) > 0.004 ||
        Math.abs(vm.sy) > 0.0008 || Math.abs(vm.vsy) > 0.004;
      if (!active) {
        vm.tx = vm.vtx = vm.sx = vm.vsx = vm.sy = vm.vsy = 0;
        return null;
      }
      return {
        tx: vm.tx,
        ty: 0,
        sX: 1.0 + vm.sx,
        sY: 1.0 + vm.sy
      };
    }

    stepTooltipTilt(dt) {
      const tt = this.tooltipTilt;
      if (this.isTimelineScrubbing || this.isFineScrubbingActive()) {
        if (tt.wasVisible && tt.el) {
          this.cancelPopupTransform(tt.el);
        }
        tt.wasVisible = false;
        tt.el = null;
        tt.rz = tt.vrz = tt.ry = tt.vry = tt.vsc = 0;
        tt.sc = 1;
        return false;
      }
      const tip = this.playerEl.querySelector('.ytp-tooltip.ytp-preview');
      const visible = Boolean(
        tip &&
        tip.style.display !== 'none' &&
        tip.offsetWidth > 20 &&
        tip.offsetHeight > 20 &&
        window.getComputedStyle(tip).display !== 'none'
      );
      if (!visible) {
        if (tt.wasVisible && tt.el) {
          this.cancelPopupTransform(tt.el);
        }
        tt.wasVisible = false;
        tt.el = null;
        tt.rz = tt.vrz = tt.ry = tt.vry = tt.vsc = 0;
        tt.sc = 1;
        return false;
      }

      const rec = this.popupAnims.get(tip);
      if (rec) rec.effect.setKeyframes([]);
      const r = tip.getBoundingClientRect();

      if (!tt.wasVisible || tt.el !== tip) {
        tt.wasVisible = true;
        tt.el = tip;
        tt.lastLeft = r.left;
        tt.rz = 0;
        tt.vrz = 0;
        tt.ry = 0;
        tt.vry = 0;
        tt.sc = 0.88;
        tt.vsc = 2.6;
      } else {
        const dx = r.left - tt.lastLeft;
        tt.lastLeft = r.left;
        if (Math.abs(dx) > 0.25 && Math.abs(dx) < 360) {
          const cap = 16 * Math.tanh(dx / 16);
          tt.vrz += cap * 2.2;
          tt.vry += -cap * 3.4;
        }
      }

      const K = 260;
      const D = 15.8;
      tt.vrz += (-K * tt.rz - D * tt.vrz) * dt;
      tt.rz = Math.max(-7.5, Math.min(7.5, tt.rz + tt.vrz * dt));
      tt.vry += (-K * tt.ry - D * tt.vry) * dt;
      tt.ry = Math.max(-14, Math.min(14, tt.ry + tt.vry * dt));
      tt.vsc += (-K * (tt.sc - 1.0) - D * tt.vsc) * dt;
      tt.sc = Math.max(0.84, Math.min(1.08, tt.sc + tt.vsc * dt));

      const active =
        Math.abs(tt.rz) > 0.04 || Math.abs(tt.vrz) > 0.2 ||
        Math.abs(tt.ry) > 0.05 || Math.abs(tt.vry) > 0.25 ||
        Math.abs(tt.sc - 1.0) > 0.001 || Math.abs(tt.vsc) > 0.005;

      if (active) {
        const tr = currentSettings.tilt3d
          ? `perspective(680px) rotateY(${tt.ry.toFixed(2)}deg) rotateZ(${tt.rz.toFixed(2)}deg) scale(${tt.sc.toFixed(4)})`
          : `scale(${tt.sc.toFixed(4)})`;
        this.setPopupTransform(tip, tr, '50% 100%');
        return true;
      }
      this.cancelPopupTransform(tip);
      return false;
    }

    collectFullscreenTopPills() {
      const isFs =
        this.playerEl.classList.contains('ytp-fullscreen') ||
        document.fullscreenElement === this.playerEl;
      if (!isFs) return [];
      const topBar = this.playerEl.querySelector('.ytp-chrome-top');
      if (!topBar || !isElementVisible(topBar)) return [];

      const topPills = [];
      const pad = currentSettings.shapePaddingPx;

      // 1. Video Title + Channel Avatar capsule (top-left)
      const titleEl = topBar.querySelector('.ytp-title');
      if (titleEl && isElementVisible(titleEl)) {
        const parts = [];
        for (const sel of ['.ytp-title-channel-logo', '.ytp-title-text', '.ytp-title-link']) {
          const node = titleEl.querySelector(sel);
          if (node && isElementVisible(node)) parts.push(node.getBoundingClientRect());
        }
        const u = unionRects(parts.length > 0 ? parts : [titleEl.getBoundingClientRect()]);
        if (u && u.width >= 36 && u.height >= 16) {
          const w = Math.max(44, u.width + 20 + pad * 2);
          const h = Math.min(54, Math.max(38, u.height + 12 + pad * 2));
          const cy = u.top + u.height * 0.5;
          topPills.push({
            el: titleEl,
            isTopBar: true,
            left: u.left - 10 - pad,
            top: cy - h * 0.5,
            width: w,
            height: h,
            borderRadius: Math.min(h * 0.5, 24)
          });
        }
      }

      // 2. Top-right buttons capsule (Watch Later, Share, etc.)
      const topBtnsWrap = topBar.querySelector('.ytp-chrome-top-buttons');
      if (topBtnsWrap && isElementVisible(topBtnsWrap)) {
        const rects = [];
        for (const btn of topBtnsWrap.querySelectorAll('.ytp-button, button, a.ytp-button')) {
          if (isElementVisible(btn)) rects.push(btn.getBoundingClientRect());
        }
        const u = unionRects(rects);
        if (u && u.width >= 24 && u.height >= 16) {
          const h = Math.min(54, Math.max(40, u.height + 6 + pad * 2));
          const w = Math.max(h, u.width + 16 + pad * 2);
          const cy = u.top + u.height * 0.5;
          topPills.push({
            el: topBtnsWrap,
            isTopBar: true,
            left: u.left - 8 - pad,
            top: cy - h * 0.5,
            width: w,
            height: h,
            borderRadius: h * 0.5
          });
        }
      }

      return topPills;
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
        const ctxPopup = target.closest('.ytp-popup.ytp-contextmenu, .ytp-contextmenu, .yt-lg-ext-glass-popup');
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

    triggerNormalVolumeBounce(dir, isMax, explicitPillEl = null) {
      if (isMax) playVolumeMaxBounceSfx();
      else playVolumeMinBounceSfx();

      let targetEl = explicitPillEl;
      if (!targetEl && this.chromeControls) {
        const volArea = this.chromeControls.querySelector('.ytp-volume-area');
        if (volArea) {
          targetEl = volArea.closest('[data-yt-lg-pill="1"]') || volArea;
        }
      }
      if (!targetEl || !targetEl.isConnected) return;
      const sp = this.getOrCreateSpring(targetEl);
      sp.shakeStartMs = performance.now();
      sp.shakeDir = dir >= 0 ? 1 : -1;
      sp.shakeAmp = 1.0;
      if (this.isSleeping) this.wakeFromSleep();
      this.markDirty(40);
      this.ensureLoop();
    }

    triggerLayoutEditWave(isOn) {
      if (this.disposed || !currentSettings.enabled) return;
      this.wakeFromSleep();
      playGlassHaptic(isOn ? 'layout-on' : 'layout-off', isOn ? 1 : -1);
      const pRect = this.playerEl.getBoundingClientRect();
      let originX = pRect.right - 90;
      let originY = pRect.bottom - 34;

      if (this.lastLayoutToggleOrigin && (performance.now() - this.lastLayoutToggleOrigin.ts) < 700) {
        originX = this.lastLayoutToggleOrigin.x;
        originY = this.lastLayoutToggleOrigin.y;
      } else {
        const gear = this.chromeControls && this.chromeControls.querySelector('.ytp-settings-button');
        if (gear && isElementVisible(gear)) {
          const gr = gear.getBoundingClientRect();
          if (gr.width > 4) {
            originX = gr.left + gr.width * 0.5;
            originY = gr.top + gr.height * 0.5;
          }
        }
      }

      const maxRadius = Math.max(720, Math.hypot(pRect.width, pRect.height) * 0.94);
      this.danmakuRipple = {
        kind: isOn ? 'layout-on' : 'layout-off',
        x: originX,
        y: originY,
        startMs: performance.now(),
        duration: isOn ? 980 : 1040,
        maxRadius,
        hitPills: new Set(),
        hitIcons: new Set(),
        icons: isOn ? this.collectShockwaveIcons() : null,
        tint: isOn ? [0.84, 0.96, 1.0] : [1.0, 0.24, 0.30]
      };
      this.markDirty(96);
      this.ensureLoop();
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
          diag: 0, vdiag: 0, targetDiag: 0, diagAngle: 0,
          rx: 0, vrx: 0, targetRx: 0,
          ry: 0, vry: 0, targetRy: 0,
          rz: 0, vrz: 0, targetRz: 0,
          startX: 0, startY: 0, dragDist: 0, canDrag: true, layoutDraggable: false,
          glowX: NaN, glowY: NaN, targetGlowX: NaN, targetGlowY: NaN,
          popIn: false, unlock: false, detached: false, reordering: false, partedForCenterPlay: false, delay: 0,
          pressed: false, pulse: 0, targetPulse: 0
        };
        this.pillSprings.set(el, sp);
      }
      return sp;
    }

    setPopupTransform(el, tr, orig) {
      if (typeof Animation === 'function' && typeof KeyframeEffect === 'function') {
        try {
          // Two identical keyframes (offset 0 & 1) are required so t=0 applies `tr` instead of implicit `none`!
          const frame = { transform: tr, transformOrigin: orig };
          const kf = [frame, frame];
          let rec = this.popupAnims.get(el);
          if (!rec) {
            const effect = new KeyframeEffect(el, kf, { duration: 1, fill: 'both' });
            const anim = new Animation(effect, document.timeline);
            anim.pause();
            anim.currentTime = 0.5;
            rec = { anim, effect };
            this.popupAnims.set(el, rec);
          } else {
            rec.effect.setKeyframes(kf);
            rec.anim.currentTime = 0.5;
          }
          return;
        } catch (_err) {
          // Fallback to inline style below
        }
      }
      el.style.transformOrigin = orig;
      el.style.transform = tr;
    }

    cancelPopupTransform(el) {
      const rec = this.popupAnims.get(el);
      if (rec) {
        try { rec.anim.cancel(); } catch (_err) { /* ignore */ }
        this.popupAnims.delete(el);
      }
      if (el && el.isConnected) {
        el.style.transform = '';
        el.style.transformOrigin = '';
      }
    }

    clearSpringTransforms() {
      for (const el of this.pillSprings.keys()) {
        if (el && el.isConnected) {
          const rec = this.popupAnims.get(el);
          if (rec) {
            rec.effect.setKeyframes([]);
          } else {
            el.style.transform = '';
            el.style.transformOrigin = '';
          }
        }
      }
      if (this.morphedSettingsEl && this.morphedSettingsEl.isConnected) {
        const rec = this.popupAnims.get(this.morphedSettingsEl);
        if (rec) {
          rec.effect.setKeyframes([]);
        } else {
          this.morphedSettingsEl.style.transform = '';
          this.morphedSettingsEl.style.transformOrigin = '';
        }
      }
      if (this.iconWaves.size > 0) {
        for (const el of this.iconWaves.keys()) {
          if (el && el.isConnected) {
            const rec = this.popupAnims.get(el);
            if (rec) rec.effect.setKeyframes([]);
            else el.style.transform = '';
          }
        }
      }
      if (this.exitTransformedEls.size > 0) {
        for (const el of this.exitTransformedEls) {
          if (el && el.isConnected) {
            const rec = this.popupAnims.get(el);
            if (rec) rec.effect.setKeyframes([]);
            else {
              el.style.transform = '';
              el.style.transformOrigin = '';
            }
          }
        }
        this.exitTransformedEls.clear();
      }
    }

    resetPopupMorph() {
      const m = this.popupMorph;
      if (this.morphedSettingsEl) {
        this.cancelPopupTransform(this.morphedSettingsEl);
      }
      this.morphedSettingsEl = null;
      m.initialized = false;
      m.tx = m.vtx = m.ty = m.vty = m.sx = m.vsx = m.sy = m.vsy = 0;
      m.rx = m.vrx = m.ry = m.vry = m.rz = m.vrz = 0;
    }

    /* Whole-box liquid momentum morphing when Settings menu resizes (e.g. Settings <-> Quality):
     *  - Whichever direction an edge pushes (outward to expand OR inward to shrink), the WHOLE glass box
     *    surges in that exact direction by momentum, with matching elastic stretch/squash, then springs back! */
    stepPopupMorph(el, r, dt) {
      const m = this.popupMorph;
      this.morphedSettingsEl = el;
      if (!m.initialized) {
        m.lastLeft = r.left;
        m.lastRight = r.right;
        m.lastTop = r.top;
        m.lastBottom = r.bottom;
        m.initialized = true;
        return null;
      }

      const stepL = r.left - m.lastLeft;
      const stepR = r.right - m.lastRight;
      const stepT = r.top - m.lastTop;
      const stepB = r.bottom - m.lastBottom;
      m.lastLeft = r.left;
      m.lastRight = r.right;
      m.lastTop = r.top;
      m.lastBottom = r.bottom;

      // Ignore sudden layout teleports (e.g. toggling fullscreen)
      if (Math.abs(stepL) < 360 && Math.abs(stepR) < 360 && Math.abs(stepT) < 360 && Math.abs(stepB) < 360) {
        // Net directional edge velocity drives WHOLE-BOX momentum translation in the exact push direction
        const moveX = stepL + stepR; // left expands left -> negative (pulls whole box LEFT); left shrinks right -> positive (pushes whole box RIGHT)
        const moveY = stepT + stepB; // top expands up -> negative (pulls whole box UP); top shrinks down -> positive (pushes whole box DOWN)
        // Size expansion/contraction drives subtle elastic liquid stretch/squash along that axis
        const growW = stepR - stepL; // > 0 when expanding wider, < 0 when shrinking narrower
        const growH = stepB - stepT; // > 0 when expanding taller, < 0 when shrinking shorter

        const capMove = (v) => 16 * Math.tanh(v / 16);
        const mx = capMove(moveX);
        const my = capMove(moveY);
        const gw = capMove(growW);
        const gh = capMove(growH);

        if (Math.abs(mx) > 0.05) {
          m.vtx += mx * 8.2;
          m.vry += mx * 4.6;
          m.vrz += mx * 0.85;
        }
        if (Math.abs(my) > 0.05) {
          m.vty += my * 7.6;
          m.vrx += -my * 4.2;
        }

        // Expanding stretches outward along growth axis; shrinking compresses slightly, with gentle Poisson coupling
        if (Math.abs(gw) > 0.05) {
          m.vsx += (gw / Math.max(120, r.width)) * 5.2;
          m.vsy -= (gw / Math.max(120, r.width)) * 1.4;
        }
        if (Math.abs(gh) > 0.05) {
          m.vsy += (gh / Math.max(120, r.height)) * 4.8;
          m.vsx -= (gh / Math.max(120, r.height)) * 1.3;
        }
      }

      // Underdamped elastic liquid spring (juicy momentum follow-through & smooth settle)
      const K = 270;
      const D = 13.8;
      m.vtx += (-K * m.tx - D * m.vtx) * dt;
      m.tx = Math.max(-24, Math.min(24, m.tx + m.vtx * dt));
      m.vty += (-K * m.ty - D * m.vty) * dt;
      m.ty = Math.max(-24, Math.min(24, m.ty + m.vty * dt));
      m.vsx += (-K * m.sx - D * m.vsx) * dt;
      m.sx = Math.max(-0.09, Math.min(0.11, m.sx + m.vsx * dt));
      m.vsy += (-K * m.sy - D * m.vsy) * dt;
      m.sy = Math.max(-0.09, Math.min(0.11, m.sy + m.vsy * dt));
      m.vrx += (-K * m.rx - D * m.vrx) * dt;
      m.rx = Math.max(-18, Math.min(18, m.rx + m.vrx * dt));
      m.vry += (-K * m.ry - D * m.vry) * dt;
      m.ry = Math.max(-18, Math.min(18, m.ry + m.vry * dt));
      m.vrz += (-K * m.rz - D * m.vrz) * dt;
      m.rz = Math.max(-6, Math.min(6, m.rz + m.vrz * dt));

      const active =
        Math.abs(m.tx) > 0.06 || Math.abs(m.vtx) > 0.3 ||
        Math.abs(m.ty) > 0.06 || Math.abs(m.vty) > 0.3 ||
        Math.abs(m.sx) > 0.0008 || Math.abs(m.vsx) > 0.004 ||
        Math.abs(m.sy) > 0.0008 || Math.abs(m.vsy) > 0.004 ||
        Math.abs(m.rx) > 0.04 || Math.abs(m.vrx) > 0.25 ||
        Math.abs(m.ry) > 0.04 || Math.abs(m.vry) > 0.25 ||
        Math.abs(m.rz) > 0.03 || Math.abs(m.vrz) > 0.2;

      if (!active) {
        m.tx = m.vtx = m.ty = m.vty = m.sx = m.vsx = m.sy = m.vsy = 0;
        m.rx = m.vrx = m.ry = m.vry = m.rz = m.vrz = 0;
        if (!this.pillSprings.has(el)) this.cancelPopupTransform(el);
        return null;
      }

      return {
        active: true,
        tx: m.tx,
        ty: m.ty,
        sX: 1.0 + m.sx,
        sY: 1.0 + m.sy,
        rx: m.rx,
        ry: m.ry,
        rz: m.rz
      };
    }

    stepPhysics(nowMs) {
      const dt = this.lastStepMs > 0
        ? Math.min(0.033, Math.max(0.001, (nowMs - this.lastStepMs) / 1000))
        : 0.016;
      this.lastStepMs = nowMs;
      this.lastDt = dt;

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
        if (sp.delay > 0) {
          sp.delay = Math.max(0, sp.delay - dt);
          activeAnim = true;
          continue;
        }
        // Tight tracking spring while held/detached; playful bouncy spring for iPhone-style layout reflow!
        const k = sp.detached ? 580 : (sp.pressed ? 520 : (sp.reordering ? 285 : (sp.exiting ? 210 : (sp.popIn ? 275 : (sp.unlock ? 390 : 350)))));
        const d = sp.detached ? 36.0 : (sp.pressed ? 38.0 : (sp.reordering ? 13.4 : (sp.exiting ? 19.5 : (sp.popIn ? 16.5 : (sp.unlock ? 20.4 : 15.5)))));
        const minScale = sp.popIn ? 0.68 : 0.76;
        const maxScale = (sp.unlock || sp.exiting || sp.reordering || sp.detached) ? 1.55 : 1.22;
        const isLayoutPull = Boolean(sp.pressed && sp.layoutDraggable);
        const maxTx = (sp.detached || sp.reordering) ? 1800 : ((sp.unlock || sp.exiting) ? 140 : (isLayoutPull ? 64 : 44));
        const minTy = (sp.detached || sp.reordering) ? -1000 : (sp.popIn ? -54 : ((sp.unlock || sp.exiting) ? -90 : (isLayoutPull ? -56 : -38)));
        const maxTy = (sp.detached || sp.reordering) ? 1000 : (sp.popIn ? 320 : ((sp.unlock || sp.exiting) ? 140 : (isLayoutPull ? 56 : 38)));

        sp.vel += (-k * (sp.scale - sp.target) - d * sp.vel) * dt;
        sp.scale = Math.max(minScale, Math.min(maxScale, sp.scale + sp.vel * dt));

        sp.vtx += (-k * (sp.tx - sp.targetTx) - d * sp.vtx) * dt;
        sp.tx = Math.max(-maxTx, Math.min(maxTx, sp.tx + sp.vtx * dt));

        sp.vty += (-k * (sp.ty - sp.targetTy) - d * sp.vty) * dt;
        sp.ty = Math.max(minTy, Math.min(maxTy, sp.ty + sp.vty * dt));

        sp.vsx += (-k * (sp.sx - sp.targetSx) - d * sp.vsx) * dt;
        sp.sx = Math.max(-0.22, Math.min(0.26, sp.sx + sp.vsx * dt));

        sp.vsy += (-k * (sp.sy - sp.targetSy) - d * sp.vsy) * dt;
        sp.sy = Math.max(-0.22, Math.min(0.26, sp.sy + sp.vsy * dt));

        sp.vdiag += (-k * ((sp.diag || 0) - (sp.targetDiag || 0)) - d * (sp.vdiag || 0)) * dt;
        sp.diag = Math.max(-0.18, Math.min(0.28, (sp.diag || 0) + sp.vdiag * dt));

        if (sp.detached) {
          const kTiltDecay = Math.exp(-14 * dt);
          sp.targetRx *= kTiltDecay;
          sp.targetRy *= kTiltDecay;
          sp.targetRz *= kTiltDecay;
        }
        sp.vrx += (-k * (sp.rx - sp.targetRx) - d * sp.vrx) * dt;
        sp.rx = Math.max(-34, Math.min(34, sp.rx + sp.vrx * dt));

        sp.vry += (-k * (sp.ry - sp.targetRy) - d * sp.vry) * dt;
        sp.ry = Math.max(-34, Math.min(34, sp.ry + sp.vry * dt));

        sp.vrz += (-k * (sp.rz - sp.targetRz) - d * sp.vrz) * dt;
        sp.rz = Math.max(-12, Math.min(12, sp.rz + sp.vrz * dt));

        if (Number.isFinite(sp.targetGlowX) && Number.isFinite(sp.targetGlowY)) {
          const kGlow = 1 - Math.exp(-26 * dt);
          if (!Number.isFinite(sp.glowX)) {
            sp.glowX = sp.targetGlowX;
            sp.glowY = sp.targetGlowY;
          } else {
            sp.glowX += (sp.targetGlowX - sp.glowX) * kGlow;
            sp.glowY += (sp.targetGlowY - sp.glowY) * kGlow;
          }
        }

        // Smooth fade-in while holding (no abrupt flash), crisp fade-out on release
        const kPulse = sp.pressed ? (1 - Math.exp(-13 * dt)) : (1 - Math.exp(-8.5 * dt));
        sp.pulse += (sp.targetPulse - sp.pulse) * kPulse;
        if (!sp.pressed && sp.pulse < 0.004) sp.pulse = 0;

        const settled =
          !sp.pressed &&
          !sp.detached &&
          !sp.exiting &&
          Math.abs(sp.scale - 1.0) < 0.0007 &&
          Math.abs(sp.vel) < 0.003 &&
          Math.abs(sp.tx - sp.targetTx) < 0.06 &&
          Math.abs(sp.tx) < 0.06 &&
          Math.abs(sp.vtx) < 0.25 &&
          Math.abs(sp.ty - sp.targetTy) < 0.06 &&
          Math.abs(sp.ty) < 0.06 &&
          Math.abs(sp.vty) < 0.25 &&
          Math.abs(sp.sx) < 0.0007 &&
          Math.abs(sp.vsx) < 0.003 &&
          Math.abs(sp.sy) < 0.0007 &&
          Math.abs(sp.vsy) < 0.003 &&
          Math.abs(sp.diag || 0) < 0.0007 &&
          Math.abs(sp.vdiag || 0) < 0.003 &&
          Math.abs(sp.rx) < 0.04 &&
          Math.abs(sp.vrx) < 0.25 &&
          Math.abs(sp.ry) < 0.04 &&
          Math.abs(sp.vry) < 0.25 &&
          Math.abs(sp.rz) < 0.03 &&
          Math.abs(sp.vrz) < 0.2 &&
          sp.pulse < 0.004 &&
          !(sp.shakeStartMs > 0 && (nowMs - sp.shakeStartMs) < 460);
        if (settled) {
          this.cancelPopupTransform(el);
          this.pillSprings.delete(el);
        } else {
          activeAnim = true;
        }
      }

      // 3. Combo Danmaku launch shockwave ripple & individual icon domino push
      if (this.danmakuRipple) {
        const elapsed = nowMs - this.danmakuRipple.startMs;
        if (elapsed >= this.danmakuRipple.duration) {
          this.danmakuRipple = null;
        } else {
          activeAnim = true;
        }
      }
      if (this.iconWaves.size > 0) {
        activeAnim = true;
      }

      return activeAnim;
    }

    applySpringToPill(pill, morph = null) {
      const el = pill && pill.el;
      if (!el) return;
      const sp = this.pillSprings.get(el);
      if (!sp && !morph) return;

      let spSx = 1.0;
      let spSy = 1.0;
      let spTx = 0.0;
      let spTy = 0.0;
      if (sp) {
        const delta = sp.scale - 1.0;
        const aspect = pill.width / Math.max(1, pill.height);
        if (pill.isPopup) {
          // Full spring scale during iOS 27 open pop-in; weighted popover stretch when pressed/dragged
          const scaleGain = sp.popIn ? 1.0 : 0.42;
          const stretchGain = sp.popIn ? 0.85 : 0.42;
          spSx = Math.max(0.68, Math.min(1.16, 1.0 + delta * scaleGain + sp.sx * stretchGain));
          spSy = Math.max(0.68, Math.min(1.16, 1.0 + delta * scaleGain + sp.sy * stretchGain));
        } else {
          // Wide grouped capsules swell/stretch proportionally softer in width; circles stretch isotropically
          const xGain = aspect > 1.6 ? Math.max(0.35, 1.45 / aspect) : 1.0;
          const maxOut = (sp.unlock || sp.exiting) ? 1.55 : 1.26;
          spSx = Math.max(0.82, Math.min(maxOut, 1.0 + delta * xGain + sp.sx * xGain));
          spSy = Math.max(0.82, Math.min(maxOut, 1.0 + delta + sp.sy));
        }
        spTx = sp.tx;
        spTy = sp.ty;
        if (sp.shakeStartMs > 0) {
          const sAge = (performance.now() - sp.shakeStartMs) / 460;
          if (sAge >= 0 && sAge < 1) {
            const amp = sp.shakeAmp != null ? sp.shakeAmp : 1.0;
            const decay = Math.pow(1 - sAge, 1.35);
            const wave = Math.sin(sAge * Math.PI * 6) * (sp.shakeDir || 1);
            spTx += 11.5 * amp * wave * decay;
            spSx *= 1.0 + 0.055 * amp * Math.abs(wave) * decay;
            spSy *= 1.0 - 0.028 * amp * Math.abs(wave) * decay;
          } else {
            sp.shakeStartMs = 0;
            sp.shakeAmp = 1.0;
          }
        }
        pill.clickX = sp.glowX;
        pill.clickY = sp.glowY;
        pill.clickPulse = Math.min(1.0, sp.pulse);
      }

      const minScaleOut = pill.isPopup ? 0.68 : (morph ? 0.72 : 0.82);
      const maxScaleOut = (sp && (sp.unlock || sp.exiting)) || morph ? 1.55 : 1.26;
      const sX = Math.max(minScaleOut, Math.min(maxScaleOut, spSx * (morph ? morph.sX : 1.0)));
      const sY = Math.max(minScaleOut, Math.min(maxScaleOut, spSy * (morph ? morph.sY : 1.0)));
      const tx = spTx + (morph ? morph.tx : 0.0);
      const ty = spTy + (morph ? morph.ty : 0.0);
      const rx = (sp ? sp.rx : 0.0) + (morph && morph.rx ? morph.rx : 0.0);
      const ry = (sp ? sp.ry : 0.0) + (morph && morph.ry ? morph.ry : 0.0);
      const rz = (sp ? sp.rz : 0.0) + (morph && morph.rz ? morph.rz : 0.0);
      const allow3d = Boolean(currentSettings.tilt3d) && (pill.isPopup || Boolean(sp && (sp.detached || sp.reordering)));
      const has3d = allow3d && (Math.abs(rx) > 0.03 || Math.abs(ry) > 0.03 || Math.abs(rz) > 0.02);
      const perspPx = pill.isPopup ? 560 : 720;
      const tilt3d = has3d
        ? `perspective(${perspPx}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`
        : '';

      const cx = pill.left + pill.width * 0.5;
      const cy = pill.top + pill.height * 0.5;
      // Use cached rest element origin whenever available (ZERO forced DOM layout read during 144Hz/240Hz animations!)
      let origX, origY;
      if (Number.isFinite(pill.elLeft) && Number.isFinite(pill.elTop)) {
        origX = cx - pill.elLeft;
        origY = cy - pill.elTop;
      } else {
        const elRect = el.getBoundingClientRect();
        origX = cx - elRect.left;
        origY = cy - elRect.top;
      }
      const newCx = cx + tx;
      const newCy = cy + ty;
      const newW = pill.width * sX;
      const newH = pill.height * sY;
      pill.left = newCx - newW * 0.5;
      pill.top = newCy - newH * 0.5;
      pill.width = newW;
      pill.height = newH;
      pill.scaleX = sX;
      pill.scaleY = sY;
      pill.tilt3d = tilt3d;

      const orig = `${origX.toFixed(1)}px ${origY.toFixed(1)}px`;
      let tr;
      if (sp && Math.abs(sp.diag || 0) > 0.001) {
        const sLong = Math.max(0.84, Math.min(1.28, 1.0 + sp.diag));
        const sShort = Math.max(0.80, Math.min(1.16, 1.0 - sp.diag * 0.54));
        const ang = sp.diagAngle || 0;
        const deg = ang * (180 / Math.PI);
        pill.diagStretch = { cos: Math.cos(ang), sin: Math.sin(ang), sLong, sShort };
        const diagCss = `rotate(${deg.toFixed(2)}deg) scale(${(sX * sLong).toFixed(4)}, ${(sY * sShort).toFixed(4)}) rotate(${(-deg).toFixed(2)}deg)`;
        tr = has3d
          ? `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ${tilt3d} ${diagCss}`
          : `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ${diagCss}`;
      } else {
        pill.diagStretch = null;
        tr = has3d
          ? `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ${tilt3d} scale(${sX.toFixed(4)}, ${sY.toFixed(4)})`
          : `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sX.toFixed(4)}, ${sY.toFixed(4)})`;
      }
      // Use zero-lag Web Animation on all animated pills & popups so CSS transitions never lag DOM behind WebGL!
      this.setPopupTransform(el, tr, orig);
    }

    applyRippleImpulseToPill(pill, activeRipple) {
      if (!activeRipple || !this.danmakuRipple || !pill || !pill.el) return;
      const hitSet = this.danmakuRipple.hitPills;
      if (!hitSet || hitSet.has(pill.el)) return;
      const cx = pill.left + pill.width * 0.5;
      const cy = pill.top + pill.height * 0.5;
      const dx = cx - activeRipple.x;
      const dy = cy - activeRipple.y;
      const dist = Math.hypot(dx, dy);
      if (activeRipple.radius < dist - 28) return;

      hitSet.add(pill.el);
      const sp = this.getOrCreateSpring(pill.el);
      if (sp.pressed) return;
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      const att = Math.max(0.45, 1.0 - dist / Math.max(1, this.danmakuRipple.maxRadius * 1.15));
      const kind = this.danmakuRipple.kind;

      if (kind === 'layout-on') {
        // Sóng phát sáng trượt loạt lan tỏa từ điểm bật gạt chỉnh sửa bố cục!
        sp.glowX = cx;
        sp.glowY = cy;
        sp.targetGlowX = cx;
        sp.targetGlowY = cy;
        sp.pulse = Math.max(sp.pulse, 0.96);
        sp.targetPulse = 0;
        sp.vel += 1.25 * att;
        sp.vty -= 20 * att;
        pill.el.classList.remove('yt-lg-layout-lock-red', 'yt-lg-layout-glow-wave');
        void pill.el.offsetWidth;
        pill.el.classList.add('yt-lg-layout-glow-wave');
        setTimeout(() => {
          if (pill.el && pill.el.isConnected) pill.el.classList.remove('yt-lg-layout-glow-wave');
        }, 560);
        return;
      }

      if (kind === 'layout-off') {
        // Sóng khóa bố cục: fill đỏ nhẹ lan tỏa hàng loạt + lắc elastic 3 lần (nhẹ hơn icon volume)
        sp.shakeStartMs = performance.now();
        sp.shakeDir = nx >= 0 ? 1 : -1;
        sp.shakeAmp = 0.42;
        pill.el.classList.remove('yt-lg-layout-glow-wave', 'yt-lg-layout-lock-red');
        void pill.el.offsetWidth;
        pill.el.classList.add('yt-lg-layout-lock-red');
        setTimeout(() => {
          if (pill.el && pill.el.isConnected) pill.el.classList.remove('yt-lg-layout-lock-red');
        }, 580);
        return;
      }

      sp.vtx += nx * 135 * att;
      sp.vty += (ny * 55 - 38) * att;
      sp.vel += 1.65 * att;
      sp.vsx += Math.abs(nx) * 0.95 * att;
      sp.vsy -= Math.abs(nx) * 0.35 * att;
    }

    renderFrame(isSyncPrePaint = false) {
      if (this.disposed || !currentSettings.enabled || !this.renderer) return;
      // Nhường toàn bộ CPU/GPU cho hoạt ảnh chuyển cảnh iOS 27 Home <-> Watch (giữ rAF sống & tự làm mới ngay khi đáp xong!)
      if (!isSyncPrePaint && document.documentElement.classList.contains('yt-lg-ios-transitioning')) {
        this.layoutDirty = true;
        this.cachedSnapshot = null;
        this.dirtyFrames = Math.max(this.dirtyFrames || 0, 8);
        this.ensureLoop();
        return;
      }

      if (!this.playerEl.isConnected || !this.chromeBottom.isConnected) {
        this.dispose();
        return;
      }

      if (this.renderer.isContextLost()) return;

      const physicsActive = this.stepPhysics(performance.now());
      const volHoldActive = this.stepVolumeHold(performance.now());

      const isMiniplayer = this.isMiniplayerActive();
      this.playerEl.classList.toggle('yt-lg-miniplayer', isMiniplayer);
      if (isMiniplayer) {
        this.clearTags();
      }
      const isFineScrubbing = !isMiniplayer && this.isFineScrubbingActive();
      this.playerEl.classList.toggle('yt-lg-fine-scrubbing', isFineScrubbing);
      if (isFineScrubbing !== this.wasFineScrubbing) {
        this.wasFineScrubbing = isFineScrubbing;
        this.layoutDirty = true;
        this.cachedSnapshot = null;
        if (isFineScrubbing) {
          this.playerEl.classList.add('yt-lg-center-hidden');
          if (this.tooltipTilt.wasVisible && this.tooltipTilt.el) {
            this.cancelPopupTransform(this.tooltipTilt.el);
            this.tooltipTilt.wasVisible = false;
            this.tooltipTilt.el = null;
          }
        } else {
          this.wasControlsHidden = false;
          this.controlsVis = 1.0;
          this.playerEl.classList.remove('yt-lg-controls-exiting', 'yt-lg-controls-entering');
          this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
          this.markDirty(24);
        }
      }

      // Step continuous non-linear interruptible visibility scalar (controlsVis: 0 = hidden ↔ 1 = visible)
      const isExitingNow = Boolean(this.controlsExit);
      if (isExitingNow) {
        const autohideNow = this.playerEl.classList.contains('ytp-autohide') && !this.isBottomPinned();
        if (!autohideNow) {
          this.interruptControlsExit();
        } else {
          const exitAge = (performance.now() - this.controlsExit.startMs) / 1000;
          if (!this.controlsExit.fromRest || exitAge > 0.045) {
            this.controlsVis *= Math.exp(-8.8 * this.lastDt);
          }
          if (this.controlsVis <= 0.015) {
            this.finishControlsExit(false);
          } else {
            this.playerEl.style.setProperty('--yt-lg-exit-opacity', this.controlsVis.toFixed(3));
          }
        }
      } else if (this.controlsVis < 1.0 && !this.wasControlsHidden) {
        this.controlsVis += (1.0 - this.controlsVis) * (1 - Math.exp(-22 * this.lastDt));
        if (this.controlsVis >= 0.994) {
          this.controlsVis = 1.0;
          this.playerEl.classList.remove('yt-lg-controls-entering');
          this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
        } else {
          this.playerEl.style.setProperty('--yt-lg-exit-opacity', this.controlsVis.toFixed(3));
        }
      }
      const exitActive = Boolean(this.controlsExit);

      const openPopups = this.getOpenPopups();
      if (!currentSettings.targets.settingsPopup) {
        const sCand = this.playerEl.querySelector('.ytp-popup.ytp-settings-menu');
        if (sCand && sCand.style.display !== 'none' && sCand.offsetWidth >= 30 && sCand.offsetHeight >= 30) {
          this.ensureLayoutEditMenuItem(sCand);
        } else if (this.mainPanelLayoutActive) {
          this.mainPanelLayoutActive = false;
          this.mainPanelExpandedH = 0;
        }
      }
      const hasOpenPopup = Boolean(openPopups.settingsEl || openPopups.contextEl || this.closingSettings || this.closingMoreVideos);
      const controlsHidden = this.isControlsHidden(isMiniplayer, isFineScrubbing);

      // Collect Liquid Glass subtitle cards even when controls autohide!
      const captionRes = this.collectCaptionPills(isMiniplayer, this.lastDt);
      const hasCaptions = captionRes.pills.length > 0;
      const hasDanmakuActions = Boolean(!isMiniplayer && this.playerEl.classList.contains('ytdm-has-pinned'));
      this.playerEl.classList.toggle('yt-lg-has-captions', hasCaptions || hasDanmakuActions);
      const hasVolBoost = Boolean(this.volBoostEl && this.volBoostEl.isConnected);

      if (controlsHidden && !isFineScrubbing) {
        this.wasControlsHidden = true;
      }
      // Sync CSS blur sleep state immediately for hidden controls (even when captions or popups keep the loop awake!)
      this.playerEl.classList.toggle('yt-lg-controls-sleeping', Boolean(controlsHidden && !exitActive && !isFineScrubbing));

      if (controlsHidden && !hasOpenPopup && !hasCaptions && !hasDanmakuActions && !hasVolBoost) {
        if (isFineScrubbing) {
          this.playerEl.classList.add('yt-lg-center-hidden');
          if (this.lastGeometrySig && this.renderer) {
            this.renderer.clear();
            this.lastGeometrySig = '';
          }
          if (this.dirtyFrames > 0) this.dirtyFrames -= 1;
          if (!isSyncPrePaint && (this.isTimelineScrubbing || this.dirtyFrames > 0)) {
            this.ensureLoop();
          }
          return;
        }
        // Controls, popups, and liquid subtitles are all inactive — enter Deep Sleep IMMEDIATELY (0 CPU / 0 GPU!)
        if (isMiniplayer) {
          this.playerEl.classList.add('yt-lg-center-hidden');
        }
        this.enterSleep();
        return;
      }

      if (this.isSleeping) {
        this.wakeFromSleep();
      }

      const video = (this.boundVideo && this.boundVideo.isConnected)
        ? this.boundVideo
        : (this.playerEl.querySelector('video.html5-main-video') || this.playerEl.querySelector('video'));
      if (!video) return;
      this.ensureVideoBinding(video);

      const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
      const hasRvfc = typeof video.requestVideoFrameCallback === 'function';
      const videoTime = video.currentTime;
      const videoChanged = hasRvfc
        ? (this.videoFrameId !== this.lastRenderedVideoFrameId)
        : (Math.abs(videoTime - this.lastVideoTime) > 1e-4);
      const dpr = Math.min(currentSettings.maxDpr, window.devicePixelRatio || 1);

      let anyGeomChanged = physicsActive || volHoldActive || captionRes.active;

      // Zero-Layout-Thrash Fast Path: when DOM layout hasn't mutated and no popup/drag/volume-expand is active,
      // reuse cached rest pill geometry directly on GPU with ZERO clearSpringTransforms() / getBoundingClientRect() calls!
      const nowFrameMs = performance.now();
      const prevSnap = this.cachedSnapshot;
      const curCenterHidden = this.playerEl.classList.contains('yt-lg-center-hidden');
      const canReuseLayout = Boolean(
        !isSyncPrePaint &&
        !this.layoutDirty &&
        prevSnap &&
        prevSnap.controlsHidden === controlsHidden &&
        prevSnap.isMiniplayer === isMiniplayer &&
        prevSnap.centerHidden === curCenterHidden &&
        prevSnap.playPos === currentSettings.playButtonPosition &&
        prevSnap.rightMode === currentSettings.rightControlsMode &&
        !hasOpenPopup &&
        !this.detachedDrag &&
        !this.lastVolMorphActive &&
        !this.isTimelineScrubbing &&
        !isFineScrubbing &&
        !this.volHold &&
        !hasVolBoost &&
        nowFrameMs >= this.danmakuToggleAnimUntil &&
        (nowFrameMs - this.lastSnapshotMs) < 2500
      );

      const clonePills = (arr) => {
        const out = new Array(arr.length);
        for (let i = 0; i < arr.length; i++) {
          const src = arr[i];
          out[i] = {
            el: src.el,
            left: src.left,
            top: src.top,
            width: src.width,
            height: src.height,
            borderRadius: src.borderRadius,
            isPopup: src.isPopup,
            isTopBar: src.isTopBar,
            elLeft: src.elLeft,
            elTop: src.elTop
          };
        }
        return out;
      };

      let videoRect;
      let pillsViewport;
      if (canReuseLayout) {
        videoRect = prevSnap.videoRect;
        pillsViewport = clonePills(prevSnap.barPills);
      } else {
        videoRect = getPaintedVideoRect(video);
        // Temporarily clear DOM spring transforms BEFORE measuring popups & pills so there is zero double-scaling
        this.clearSpringTransforms();
        pillsViewport = (controlsHidden || isMiniplayer) ? [] : this.collectPills();
      }
      if (!controlsHidden && !isMiniplayer && this.detachedDrag && !this.detachedDrag.isCenterPlay) {
        const drag = this.detachedDrag;
        const dp = pillsViewport.find((p) => p.el === drag.pillEl);
        const dsp = this.pillSprings.get(drag.pillEl);
        if (dp && dsp) {
          dsp.targetTx = (drag.pointerX - drag.grabOffsetX) - (dp.left + dp.width * 0.5);
          dsp.targetTy = (drag.pointerY - drag.grabOffsetY) - (dp.top + dp.height * 0.5);
          anyGeomChanged = true;
        }
      }

      // Render Settings & Right-Click Context Menu Liquid Glass popups (even if bottom controls autohid!)
      const popupResult = hasOpenPopup
        ? this.renderPopups(openPopups, video, videoRect, dpr, isPlaying, videoChanged || physicsActive, hasRvfc, pillsViewport)
        : (this.wasSettingsOpen || this.wasContextOpen
          ? this.renderPopups(openPopups, video, videoRect, dpr, isPlaying, videoChanged || physicsActive, hasRvfc, pillsViewport)
          : null);
      if (popupResult && popupResult.changed) anyGeomChanged = true;
      const settingsMorphPartner = popupResult ? popupResult.settingsMorphPartner : null;

      if (controlsHidden && !hasCaptions && !hasDanmakuActions && !hasVolBoost) {
        if (isMiniplayer) this.playerEl.classList.add('yt-lg-center-hidden');
        if (videoChanged) {
          this.lastVideoTime = videoTime;
          this.lastRenderedVideoFrameId = this.videoFrameId;
        }
        if (this.dirtyFrames > 0) this.dirtyFrames -= 1;
        const keepHiddenRaf = !isSyncPrePaint && !this.isVideoSyncLocked() && ((!hasRvfc && isPlaying) || anyGeomChanged || this.dirtyFrames > 0);
        if (keepHiddenRaf) this.ensureLoop();
        return;
      }

      let activeRipple = null;
      const topPills = [];
      const centerPills = [];
      let rawBarForSnap = null;
      let rawTopForSnap = null;
      let rawCenterForSnap = null;
      let playerBoxForSnap = null;

      if (!controlsHidden) {
      // Keep timeline progress, chapter segments, scrubber knob, & time readout running live while pinned/typing
      this.syncPinnedTimeline(video);

      // Sync center mode eligibility (works in normal player, fullscreen, AND Miniplayer!)
      const playerBox = canReuseLayout ? prevSnap.playerBox : this.playerEl.getBoundingClientRect();
      playerBoxForSnap = playerBox;
      if (!canReuseLayout) {
        rawBarForSnap = clonePills(pillsViewport);
      }
      // Keep creator channel watermark sitting cleanly 10px above the pinned Liquid Glass bar during autohide
      if (this.syncPinnedWatermark(isMiniplayer, this.lastDt, canReuseLayout)) {
        anyGeomChanged = true;
      }
      const wantsCenter =
        (currentSettings.playButtonPosition === 'center' || isMiniplayer) &&
        playerBox.width >= 200 &&
        playerBox.height >= 110;

      if (wantsCenter) {
        this.playerEl.classList.add('yt-lg-center-mode');
        this.ensureCenterOverlay();
        this.updateCenterSeekLabels();
        this.updateCenterPlayIcon(video);

        // When bottom bar is pinned or typing, keep center buttons cleanly hidden during autohide so they don't block the video
        const hideCenterNow =
          this.playerEl.classList.contains('unstarted-mode') ||
          this.playerEl.classList.contains('ad-showing') ||
          (this.isBottomPinned() && this.playerEl.classList.contains('ytp-autohide'));
        this.playerEl.classList.toggle('yt-lg-center-hidden', hideCenterNow);
      } else {
        this.playerEl.classList.remove('yt-lg-center-mode');
        this.playerEl.classList.add('yt-lg-center-hidden');
      }

      // Compute active Danmaku combo shockwave BEFORE stepping pills so each pill & icon physically bounces as the wave passes!
      if (this.danmakuRipple) {
        const rp = Math.min(1, Math.max(0, (performance.now() - this.danmakuRipple.startMs) / this.danmakuRipple.duration));
        const easeOut = 1 - Math.pow(1 - rp, 1.75);
        const rise = rp < 0.14 ? Math.sin((rp / 0.14) * Math.PI * 0.5) : 1.0;
        const fade = Math.pow(1 - rp, 1.35);
        activeRipple = {
          x: this.danmakuRipple.x,
          y: this.danmakuRipple.y,
          radius: 14 + this.danmakuRipple.maxRadius * easeOut,
          strength: rise * fade * 0.95,
          tint: this.danmakuRipple.tint
        };
      }

      // Trigger fresh iPhone lock-screen unlock wave ONLY when waking from fully hidden (NOT mid-air reversal!)
      const autohideNow = this.playerEl.classList.contains('ytp-autohide');
      const triggerUnlock = !exitActive && !autohideNow && this.wasControlsHidden;
      const assignExitTargets = exitActive && (!this.controlsExit.targetsAssigned || this.controlsDirPending === 'out');
      if (triggerUnlock) {
        this.wasControlsHidden = false;
        this.controlsVis = 0.08;
        this.playerEl.classList.add('yt-lg-controls-entering');
        this.playerEl.style.setProperty('--yt-lg-exit-opacity', this.controlsVis.toFixed(3));
        for (const [el, sp] of Array.from(this.pillSprings.entries())) {
          if (sp && !sp.pressed && !sp.popIn) {
            this.pillSprings.delete(el);
          }
        }
        this.markDirty(78);
        anyGeomChanged = true;
      }
      if (exitActive || this.controlsVis < 0.995) anyGeomChanged = true;
      if (this.controlsExit && assignExitTargets) {
        this.controlsExit.targetsAssigned = true;
      }
      this.controlsDirPending = null;
      const playerCx = playerBox.left + playerBox.width * 0.5;
      const halfPlayerW = Math.max(120, playerBox.width * 0.5);

      // Compute distinct per-pill unlock stagger ranks (center-outward wave, ~55ms per pill like iOS lock screen!)
      const hasVisibleCenter =
        wantsCenter &&
        this.centerContainer &&
        !this.playerEl.classList.contains('yt-lg-center-hidden');
      let unlockDelayMap = null;
      if (triggerUnlock && pillsViewport.length > 0) {
        playGlassHaptic('controls-in', 1);
        unlockDelayMap = new Map();
        const ranked = pillsViewport
          .filter((p) => p.el)
          .map((p) => ({
            el: p.el,
            dist: Math.abs((p.left + p.width * 0.5) - playerCx)
          }))
          .sort((a, b) => a.dist - b.dist);
        const baseDelay = hasVisibleCenter ? 0.025 : 0.0;
        for (let idx = 0; idx < ranked.length; idx++) {
          unlockDelayMap.set(ranked[idx].el, baseDelay + idx * 0.028);
        }
      }

      let foundVolPill = false;
      let volMorphActiveNow = false;
      for (let i = 0; i < pillsViewport.length; i++) {
        const p = pillsViewport[i];
        if (exitActive && p.el) {
          if (assignExitTargets || !this.pillSprings.has(p.el)) {
            const pillCx = p.left + p.width * 0.5;
            const relX = Math.max(-1, Math.min(1, (pillCx - playerCx) / halfPlayerW));
            const sp = this.getOrCreateSpring(p.el);
            const nearRest = Math.abs(sp.ty) < 8 && Math.abs(sp.tx) < 8;
            sp.pressed = false;
            sp.popIn = false;
            sp.unlock = false;
            sp.exiting = true;
            sp.delay = 0;
            sp.target = 1.24 + Math.abs(relX) * 0.14;
            sp.targetTx = relX * 62;
            sp.targetTy = 52 + Math.abs(relX) * 24;
            sp.targetSx = 0;
            sp.targetSy = 0;
            sp.targetPulse = 0;
            // Subtle iOS anticipation tuck ONLY when departing from rest; mid-air spam curves smoothly from live velocity!
            if (nearRest) {
              sp.vty -= 92;
              sp.vel -= 0.72;
            }
          }
          this.exitTransformedEls.add(p.el);
          this.applySpringToPill(p);
          continue;
        }
        if (triggerUnlock && p.el && !this.pillSprings.has(p.el)) {
          const pillCx = p.left + p.width * 0.5;
          const relX = Math.max(-1, Math.min(1, (pillCx - playerCx) / halfPlayerW));
          const sp = this.getOrCreateSpring(p.el);
          sp.pressed = false;
          sp.popIn = false;
          sp.exiting = false;
          sp.unlock = true;
          sp.delay = unlockDelayMap ? (unlockDelayMap.get(p.el) || 0) : (Math.abs(relX) * 0.04);
          sp.scale = 1.24 + Math.abs(relX) * 0.14;
          sp.vel = -1.25;
          sp.target = 1.0;
          sp.tx = relX * 56;
          sp.vtx = -sp.tx * 2.8;
          sp.targetTx = 0;
          sp.ty = 46 + Math.abs(relX) * 24;
          sp.vty = -sp.ty * 3.1;
          sp.targetTy = 0;
          sp.sx = 0; sp.vsx = 0; sp.targetSx = 0;
          sp.sy = 0; sp.vsy = 0; sp.targetSy = 0;
          sp.pulse = 0; sp.targetPulse = 0;
        }
        let volMorph = null;
        if (!triggerUnlock && p.el && p.el.classList.contains('ytp-volume-area')) {
          foundVolPill = true;
          volMorph = this.stepVolumeMorph(p, this.lastDt);
          if (volMorph) {
            volMorphActiveNow = true;
            anyGeomChanged = true;
          }
        }
        if (activeRipple && !exitActive) {
          this.applyRippleImpulseToPill(p, activeRipple);
        }
        this.applySpringToPill(p, volMorph);
      }
      this.lastVolMorphActive = volMorphActiveNow;
      if (!foundVolPill && !controlsHidden) {
        this.volMorph.initialized = false;
      }

      // Timeline preview tooltip 3D tilt inertia when scrubbing (skip DOM query completely when cursor isn't over controls!)
      if (!controlsHidden && (this.isPointerOverControls || this.tooltipTilt.wasVisible) && this.stepTooltipTilt(this.lastDt)) {
        anyGeomChanged = true;
      }

      // Fullscreen Top Chrome Bar glass capsules (hide cleanly on autohide even if bottom bar is pinned!)
      const collectedTop = canReuseLayout
        ? clonePills(prevSnap.topPills)
        : ((isMiniplayer || (this.isBottomPinned() && this.playerEl.classList.contains('ytp-autohide')))
          ? []
          : this.collectFullscreenTopPills());
      if (!canReuseLayout) {
        rawTopForSnap = clonePills(collectedTop);
      }
      for (let i = 0; i < collectedTop.length; i++) {
        const tp = collectedTop[i];
        const pillCx = tp.left + tp.width * 0.5;
        const relX = Math.max(-1, Math.min(1, (pillCx - playerCx) / halfPlayerW));
        if (exitActive && tp.el) {
          if (assignExitTargets || !this.pillSprings.has(tp.el)) {
            const sp = this.getOrCreateSpring(tp.el);
            const nearRest = Math.abs(sp.ty) < 8 && Math.abs(sp.tx) < 8;
            sp.pressed = false;
            sp.popIn = false;
            sp.unlock = false;
            sp.exiting = true;
            sp.delay = 0;
            sp.target = 1.2;
            sp.targetTx = relX * 48;
            sp.targetTy = -52;
            sp.targetSx = 0;
            sp.targetSy = 0;
            sp.targetPulse = 0;
            if (nearRest) {
              sp.vty += 76;
              sp.vel -= 0.65;
            }
          }
          this.exitTransformedEls.add(tp.el);
          this.applySpringToPill(tp);
          topPills.push(tp);
          continue;
        }
        if (triggerUnlock && tp.el && !this.pillSprings.has(tp.el)) {
          const sp = this.getOrCreateSpring(tp.el);
          sp.pressed = false;
          sp.popIn = false;
          sp.exiting = false;
          sp.unlock = true;
          sp.delay = (hasVisibleCenter ? 0.032 : 0.01) + i * 0.03;
          sp.scale = 1.2;
          sp.vel = -1.15;
          sp.target = 1.0;
          sp.tx = relX * 44;
          sp.vtx = -sp.tx * 2.8;
          sp.targetTx = 0;
          sp.ty = -48;
          sp.vty = -sp.ty * 3.0;
          sp.targetTy = 0;
          sp.sx = 0; sp.vsx = 0; sp.targetSx = 0;
          sp.sy = 0; sp.vsy = 0; sp.targetSy = 0;
          sp.pulse = 0; sp.targetPulse = 0;
        }
        this.applySpringToPill(tp);
        topPills.push(tp);
      }

      // Collect center overlay Liquid Glass circles (Rewind · Play/Pause · Forward) into the SAME unified WebGL context!
      if (
        wantsCenter &&
        this.centerContainer &&
        !this.playerEl.classList.contains('yt-lg-center-hidden')
      ) {
        let baseCenterList;
        if (canReuseLayout) {
          baseCenterList = clonePills(prevSnap.centerPills);
        } else {
          baseCenterList = [];
          const centerBtns = [this.centerBackBtn, this.centerPlayBtn, this.centerFwdBtn];
          const pad = currentSettings.shapePaddingPx;
          for (const btn of centerBtns) {
            if (!btn || !btn.isConnected) continue;
            const r = btn.getBoundingClientRect();
            if (r.width < 12 || r.height < 12) continue;
            const w = Math.max(12, r.width + pad * 2);
            const h = Math.max(12, r.height + pad * 2);
            baseCenterList.push({
              el: btn,
              left: r.left - pad,
              top: r.top - pad,
              width: w,
              height: h,
              borderRadius: Math.min(w, h) * 0.5,
              elLeft: r.left,
              elTop: r.top
            });
          }
          rawCenterForSnap = clonePills(baseCenterList);
        }
        for (let ci = 0; ci < baseCenterList.length; ci++) {
          const pill = baseCenterList[ci];
          const btn = pill.el;
          if (exitActive) {
            if (assignExitTargets || !this.pillSprings.has(btn)) {
              const side = btn === this.centerBackBtn ? -1 : (btn === this.centerFwdBtn ? 1 : 0);
              const sp = this.getOrCreateSpring(btn);
              const nearRest = Math.abs(sp.ty) < 8 && Math.abs(sp.tx) < 8;
              sp.pressed = false;
              sp.popIn = false;
              sp.unlock = false;
              sp.exiting = true;
              sp.delay = 0;
              sp.target = side === 0 ? 1.34 : 1.44;
              sp.targetTx = side * 82;
              sp.targetTy = side === 0 ? 14 : 22;
              sp.targetSx = 0;
              sp.targetSy = 0;
              sp.targetPulse = 0;
              if (nearRest) {
                sp.vel -= 0.85;
              }
            }
            this.exitTransformedEls.add(btn);
            this.applySpringToPill(pill);
          } else if (triggerUnlock && !this.pillSprings.has(btn)) {
            const sp = this.getOrCreateSpring(btn);
            const side = btn === this.centerBackBtn ? -1 : (btn === this.centerFwdBtn ? 1 : 0);
            sp.pressed = false;
            sp.popIn = false;
            sp.exiting = false;
            sp.unlock = true;
            sp.delay = side === 0 ? 0 : (side < 0 ? 0.028 : 0.044);
            sp.scale = side === 0 ? 1.34 : 1.44;
            sp.vel = -1.45;
            sp.target = 1.0;
            sp.tx = side * 78;
            sp.vtx = -sp.tx * 2.8;
            sp.targetTx = 0;
            sp.ty = side === 0 ? 14 : 20;
            sp.vty = -sp.ty * 3.0;
            sp.targetTy = 0;
            sp.sx = 0; sp.vsx = 0; sp.targetSx = 0;
            sp.sy = 0; sp.vsy = 0; sp.targetSy = 0;
            sp.pulse = 0; sp.targetPulse = 0;
            this.applySpringToPill(pill);
          } else {
            if (this.detachedDrag && this.detachedDrag.isCenterPlay && btn === this.centerPlayBtn) {
              const drag = this.detachedDrag;
              const dsp = this.pillSprings.get(btn);
              if (dsp) {
                dsp.targetTx = (drag.pointerX - drag.grabOffsetX) - (pill.left + pill.width * 0.5);
                dsp.targetTy = (drag.pointerY - drag.grabOffsetY) - (pill.top + pill.height * 0.5);
                anyGeomChanged = true;
              }
            }
            if (activeRipple) this.applyRippleImpulseToPill(pill, activeRipple);
            this.applySpringToPill(pill);
          }
          centerPills.push(pill);
        }
      }

      // Step individual per-icon shockwave domino push & bounce as the light ring passes each button!
      if (!exitActive && this.stepIconShockwaves(activeRipple, this.lastDt)) {
        anyGeomChanged = true;
      }

      // Attach active Settings Liquid Morph partner onto its anchor bar pill so both render as ONE continuous SDF metaball!
      if (settingsMorphPartner && settingsMorphPartner.anchorEl) {
        for (let i = 0; i < pillsViewport.length; i++) {
          if (pillsViewport[i].el === settingsMorphPartner.anchorEl) {
            pillsViewport[i].morphPartner = settingsMorphPartner;
            break;
          }
        }
      }
      } else if (isMiniplayer) {
        this.playerEl.classList.add('yt-lg-center-hidden');
      }

      // Step Normalize Unlock Volume Boost Liquid Morph (lifts the Volume glass pill upward as ONE water droplet!)
      const volBoostRes = this.volBoostEl ? this.stepVolumeBoostPanel(this.lastDt, pillsViewport) : null;
      if (volBoostRes && volBoostRes.active) anyGeomChanged = true;
      if (volBoostRes && volBoostRes.morphPartner && volBoostRes.morphPartner.anchorEl) {
        for (let i = 0; i < pillsViewport.length; i++) {
          if (pillsViewport[i].el === volBoostRes.morphPartner.anchorEl) {
            pillsViewport[i].morphPartner = volBoostRes.morphPartner;
            break;
          }
        }
      }

      // Unified single-context WebGL render for bottom bar, center Play/Seek, fullscreen top bar, Liquid Glass Subtitles, & Volume Boost!
      const allPills = controlsHidden
        ? []
        : (volBoostRes && volBoostRes.hideAnchorPill && volBoostRes.anchorEl
          ? pillsViewport.filter((p) => p.el !== volBoostRes.anchorEl)
          : pillsViewport.slice());
      for (let i = 0; i < centerPills.length; i++) allPills.push(centerPills[i]);
      for (let i = 0; i < topPills.length; i++) allPills.push(topPills[i]);
      // Collect pinned KiraDan action buttons AFTER clearSpringTransforms() so DOM text/icon transforms stay 1:1 locked to the glass pills!
      const danmakuActRes = isMiniplayer ? { pills: [], active: false } : this.collectPinnedDanmakuActionPills();
      if (danmakuActRes.active) anyGeomChanged = true;

      for (let i = 0; i < captionRes.pills.length; i++) allPills.push(captionRes.pills[i]);
      for (let i = 0; i < danmakuActRes.pills.length; i++) allPills.push(danmakuActRes.pills[i]);
      if (volBoostRes && volBoostRes.pill) allPills.push(volBoostRes.pill);
      // Render any carried detached pill LAST so its glass lens sits crisply ON TOP of neighboring pills!
      if (this.detachedDrag && allPills.length > 1) {
        const dIdx = allPills.findIndex((p) => p.el === this.detachedDrag.pillEl);
        if (dIdx >= 0 && dIdx < allPills.length - 1) {
          const [carried] = allPills.splice(dIdx, 1);
          allPills.push(carried);
        }
      }

      // Collision-Only Liquid Choker (Metaball Smooth Union):
      // Ở trạng thái tĩnh bình thường các nút cạnh nhau KHÔNG dính; chỉ khi người dùng kéo giãn/di chuyển
      // làm 2 khối thực sự va chạm (edgeDist <= 3.5px) mới hòa thành 1 khối SDF duy nhất → giảm draw call & siêu mượt!
      if (allPills.length > 1 && currentSettings.glassStyle !== 'blur') {
        const consumed = new Set();
        for (let i = 0; i < allPills.length; i++) {
          if (consumed.has(i)) continue;
          const a = allPills[i];
          if (!a || !a.el || a.morphPartner || a.isCaption) continue;
          const spA = this.pillSprings.get(a.el);
          const isMovingA = Boolean(
            spA && (
              spA.pressed ||
              spA.detached ||
              Math.abs(spA.tx) > 2.0 ||
              Math.abs(spA.ty) > 2.0 ||
              Math.abs(spA.sx) > 0.025 ||
              Math.abs(spA.sy) > 0.025 ||
              Math.abs(spA.diag || 0) > 0.025
            )
          );
          if (!isMovingA) continue;

          let bestIdx = -1;
          let bestDist = 3.51;
          let bestDepth = 0;
          for (let j = 0; j < allPills.length; j++) {
            if (j === i || consumed.has(j)) continue;
            const b = allPills[j];
            if (!b || b.morphPartner || b.isCaption) continue;
            const gapX = Math.max(0, Math.max(a.left - (b.left + b.width), b.left - (a.left + a.width)));
            const gapY = Math.max(0, Math.max(a.top - (b.top + b.height), b.top - (a.top + a.height)));
            const edgeDist = Math.hypot(gapX, gapY);
            if (edgeDist < bestDist) {
              bestDist = edgeDist;
              bestIdx = j;
              if (edgeDist <= 0.01) {
                const ovX = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
                const ovY = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
                bestDepth = Math.min(ovX, ovY);
              } else {
                bestDepth = 0;
              }
            }
          }
          if (bestIdx >= 0) {
            const b = allPills[bestIdx];
            const chokerK = Math.max(6.5, Math.min(20, 7.2 + (3.5 - bestDist) * 1.45 + bestDepth * 0.42));
            a.morphPartner = {
              left: b.left,
              top: b.top,
              width: b.width,
              height: b.height,
              borderRadius: b.borderRadius,
              k: -chokerK
            };
            consumed.add(bestIdx);
          }
        }
        if (consumed.size > 0) {
          for (let i = allPills.length - 1; i >= 0; i--) {
            if (consumed.has(i)) allPills.splice(i, 1);
          }
        }
      }
      if (allPills.length === 0) {
        if (this.lastGeometrySig && this.renderer) {
          this.renderer.clear();
          this.lastGeometrySig = '';
        }
        if (this.renderer && typeof this.renderer.releaseVideoResources === 'function') {
          this.renderer.releaseVideoResources();
        }
        this.playerEl.classList.add('yt-lg-canvas-idle');
      } else {
        if (this.playerEl.classList.contains('yt-lg-canvas-idle')) {
          this.playerEl.classList.remove('yt-lg-canvas-idle');
        }
        // Read ground-truth CSS-locked canvas rect directly (reused from snapshot on zero-layout-thrash fast path!)
        const canvasRect = canReuseLayout ? prevSnap.canvasRect : this.canvas.getBoundingClientRect();
        if (!canReuseLayout && !hasOpenPopup && !this.detachedDrag && !this.lastVolMorphActive) {
          this.cachedSnapshot = {
            controlsHidden,
            isMiniplayer,
            centerHidden: this.playerEl.classList.contains('yt-lg-center-hidden'),
            playPos: currentSettings.playButtonPosition,
            rightMode: currentSettings.rightControlsMode,
            videoRect,
            canvasRect,
            playerBox: playerBoxForSnap || canvasRect,
            barPills: rawBarForSnap || [],
            topPills: rawTopForSnap || [],
            centerPills: rawCenterForSnap || []
          };
          this.layoutDirty = false;
          this.lastSnapshotMs = nowFrameMs;
        }
        const canvasViewportLeft = canvasRect.left;
        const canvasViewportTop = canvasRect.top;
        const canvasWidthCss = canvasRect.width;
        const canvasHeightCss = canvasRect.height;

        if (canvasWidthCss < 2 || canvasHeightCss < 2) {
          this.renderer.clear();
          this.lastGeometrySig = '';
        } else {
          const isClearMode = currentSettings.glassStyle === 'clear';
          const isBlurCssMode = currentSettings.glassStyle === 'blur';
          if (isBlurCssMode) {
            if (this.lastGeometrySig) {
              this.renderer.clear();
              this.lastGeometrySig = '';
            }
          } else {
          let geomSig = `${currentSettings.glassStyle}|${Math.round((currentSettings.clearDarkness ?? 0.42) * 100)}|${Math.round(canvasViewportLeft * 2)},${Math.round(canvasViewportTop * 2)},${Math.round(canvasWidthCss * 2)},${Math.round(canvasHeightCss * 2)},${Math.round(videoRect.left * 2)},${Math.round(videoRect.top * 2)},${Math.round(videoRect.width * 2)},${Math.round(videoRect.height * 2)},${dpr}`;
          for (let i = 0; i < allPills.length; i++) {
            const p = allPills[i];
            const pAlpha = p.customAlpha != null ? p.customAlpha : (p.isCaption ? 1 : this.controlsVis);
            geomSig += `|${Math.round(p.left * 2)},${Math.round(p.top * 2)},${Math.round(p.width * 2)},${Math.round(p.height * 2)},${Math.round((p.scaleX || 1) * 100)},${Math.round((p.scaleY || 1) * 100)},${Math.round(p.borderRadius * 2)},${Math.round((p.clickPulse || 0) * 100)},${Math.round(pAlpha * 100)}`;
            if (p.diagStretch) {
              const ds = p.diagStretch;
              geomSig += `D${Math.round(ds.cos * 100)},${Math.round(ds.sin * 100)},${Math.round(ds.sLong * 100)},${Math.round(ds.sShort * 100)}`;
            }
            if (p.morphPartner) {
              const mp = p.morphPartner;
              geomSig += `M${Math.round(mp.left * 2)},${Math.round(mp.top * 2)},${Math.round(mp.width * 2)},${Math.round(mp.height * 2)},${Math.round(mp.borderRadius * 2)},${Math.round((mp.k || 0) * 10)}`;
            }
          }

          const geomChanged = geomSig !== this.lastGeometrySig;
          if (geomChanged) anyGeomChanged = true;
          const shouldRender =
            isSyncPrePaint ||
            (!isClearMode && ((!hasRvfc && isPlaying) || videoChanged)) ||
            geomChanged ||
            physicsActive ||
            this.dirtyFrames > 0;

          if (shouldRender) {
            this.lastGeometrySig = geomSig;

            const uploaded = isClearMode ? true : this.renderer.updateSource(video, this.videoFrameId);
            if (!uploaded && !isClearMode && video.readyState >= 2) {
              this.videoUploadFailCount = (this.videoUploadFailCount || 0) + 1;
              if (this.videoUploadFailCount >= 2 && currentSettings.glassStyle === 'liquid') {
                // Trình duyệt / Brave Shields / GPU chặn đọc texture video → tự động hạ sang Blur chuẩn mượt mà!
                this.renderer.clear();
                enforceLiquidFallback('video_upload_blocked');
                return;
              }
              return;
            }
            if (uploaded) {
              this.videoUploadFailCount = 0;
              if (!isClearMode && !this.renderer.isNoop && liquidSupportState.supported) {
                reportLiquidSupport(true, '');
              }
              if (this.lastVideoUploadFailed) {
                this.lastVideoUploadFailed = false;
                this.playerEl.classList.add('yt-lg-active');
              }

              if (!this._pillsLocalPool) this._pillsLocalPool = [];
              const pool = this._pillsLocalPool;
              const nPills = allPills.length;
              pool.length = nPills;
              for (let i = 0; i < nPills; i++) {
                const p = allPills[i];
                let out = pool[i];
                if (!out) {
                  out = {};
                  pool[i] = out;
                }
                out.x = p.left - canvasViewportLeft;
                out.y = p.top - canvasViewportTop;
                out.width = p.width;
                out.height = p.height;
                out.scaleX = p.scaleX || 1;
                out.scaleY = p.scaleY || 1;
                out.borderRadius = p.borderRadius;
                out.customRadius = p.customRadius;
                out.alpha = p.customAlpha != null ? p.customAlpha : (p.isCaption ? 1.0 : this.controlsVis);
                out.clickX = p.clickX;
                out.clickY = p.clickY;
                out.clickPulse = p.clickPulse || 0;
                out.diagStretch = p.diagStretch || null;
                if (p.diagStretch) {
              const ds = p.diagStretch;
              geomSig += `D${Math.round(ds.cos * 100)},${Math.round(ds.sin * 100)},${Math.round(ds.sLong * 100)},${Math.round(ds.sShort * 100)}`;
            }
            if (p.morphPartner) {
                  const mp = p.morphPartner;
                  let mpOut = out.morphPartner;
                  if (!mpOut) {
                    mpOut = {};
                    out.morphPartner = mpOut;
                  }
                  mpOut.x = mp.left - canvasViewportLeft;
                  mpOut.y = mp.top - canvasViewportTop;
                  mpOut.width = mp.width;
                  mpOut.height = mp.height;
                  mpOut.borderRadius = mp.borderRadius;
                  mpOut.k = mp.k || 0;
                } else {
                  out.morphPartner = null;
                }
              }
              const pillsLocal = pool;

              this.renderer.resize(canvasWidthCss, canvasHeightCss, dpr, this.getEffectiveBlurDownscale(), isClearMode);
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
                ripple: activeRipple,
                settings: currentSettings
              });
            }
          }
          }
        }
      }

      if (videoChanged) {
        this.lastVideoTime = videoTime;
        this.lastRenderedVideoFrameId = this.videoFrameId;
      }

      if (!isSyncPrePaint && this.dirtyFrames > 0) this.dirtyFrames -= 1;

      // Frame sync scheduler:
      // - 'screen' (Display V-Sync): full monitor Hz during animations/pointer hover, drops to Video-FPS rVFC when idle
      // - 'video' (Video FPS V-Sync): strictly locked 1:1 to rVFC video frames while playing (zero extra rAF draws!)
      const keepRaf = !isSyncPrePaint && (
        this.isVideoSyncLocked()
          ? false
          : ((currentSettings.glassStyle === 'liquid' && !hasRvfc && isPlaying) || anyGeomChanged || this.dirtyFrames > 0)
      );
      if (keepRaf) {
        this.ensureLoop();
      }
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.stopLoop();
      this.clearTags();
      this.cancelDetachedDrag();
      this.removeDockIndicator();
      this.removeLayoutEditMenuItem();
      this.restoreNativeLayout(false);
      this.destroyCenterOverlay();
      this.destroyPopupOverlay();
      this.destroyPinButton();
      this.syncSplitSettingsButton(true);
      this.syncFullscreenMoreVideosButton(true);
      this.resetPinnedWatermark();
      for (const el of Array.from(this.iconWaves.keys())) {
        this.cancelPopupTransform(el);
      }
      this.iconWaves.clear();
      if (this.popupChildObserver) this.popupChildObserver.disconnect();
      if (this.settingsObserver) this.settingsObserver.disconnect();
      for (const el of Array.from(this.popupAnims.keys())) {
        this.cancelPopupTransform(el);
      }
      if (this.settingsLiquidMorph) {
        this.cleanupLiquidOpenMorph(this.settingsLiquidMorph);
        this.settingsLiquidMorph = null;
      }
      if (this.contextLiquidMorph) {
        this.cleanupLiquidOpenMorph(this.contextLiquidMorph);
        this.contextLiquidMorph = null;
      }
      if (this.onContextClickCapture) {
        this.playerEl.removeEventListener('contextmenu', this.onContextClickCapture, true);
      }
      if (this.onContextMenuOpen) {
        this.playerEl.removeEventListener('contextmenu', this.onContextMenuOpen);
      }
      if (this.onDanmakuLaunch) {
        this.playerEl.removeEventListener('yt-danmaku-launch', this.onDanmakuLaunch);
      }
      if (this.onDanmakuToggle) {
        this.playerEl.removeEventListener('yt-danmaku-toggle', this.onDanmakuToggle);
        if (this.onDanmakuRepliesChange) {
          this.playerEl.removeEventListener('yt-danmaku-replies-change', this.onDanmakuRepliesChange);
        }
        if (this.onDanmakuRepliesBump) {
          this.playerEl.removeEventListener('yt-danmaku-replies-bump', this.onDanmakuRepliesBump);
        }
        if (this.onDanmakuToastChange) {
          this.playerEl.removeEventListener('yt-danmaku-toast-change', this.onDanmakuToastChange);
        }
        if (this.onDanmakuPinnedChange) {
          this.playerEl.removeEventListener('yt-danmaku-pinned-change', this.onDanmakuPinnedChange);
        }
      }
      if (this.onPopupWheel) {
        document.removeEventListener('wheel', this.onPopupWheel, { capture: true });
      }
      this.heldPlayKey = null;
      this.heldMuteKey = null;
      this.heldSeekKey = null;
      if (this.seekPulseReleaseTimer) {
        clearTimeout(this.seekPulseReleaseTimer);
        this.seekPulseReleaseTimer = 0;
      }
      if (this.onMuteKeyDown) {
        document.removeEventListener('keydown', this.onMuteKeyDown, true);
      }
      if (this.onPlaySpaceKeyUp) {
        document.removeEventListener('keyup', this.onPlaySpaceKeyUp, true);
      }
      if (this.releaseAllHeldKeys) {
        window.removeEventListener('blur', this.releaseAllHeldKeys);
      }
      this.playerEl.classList.remove('yt-lg-active', 'yt-lg-popup-glass', 'yt-lg-caption-glass', 'yt-lg-pinned', 'yt-lg-layout-edit', 'yt-lg-is-reordering', 'yt-lg-center-dragging', 'yt-lg-split-right', 'yt-lg-miniplayer', 'yt-lg-center-mode', 'yt-lg-center-hidden', 'yt-lg-has-captions', 'yt-lg-controls-exiting', 'yt-lg-controls-entering', 'yt-lg-sleeping', 'yt-lg-controls-sleeping', 'yt-lg-canvas-idle');
      this.playerEl.style.removeProperty('--yt-lg-ui-opacity');
      this.playerEl.style.removeProperty('--yt-lg-ui-blend');
      this.playerEl.style.removeProperty('--yt-lg-sub-scale');
      this.playerEl.style.removeProperty('--yt-lg-exit-opacity');
      this.playerEl.style.removeProperty('--yt-lg-controls-shift-y');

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
        window.removeEventListener('click', this.onPillClickSuppress, true);
        window.removeEventListener('mouseup', this.onPillClickSuppress, true);
        window.removeEventListener('tap', this.onPillClickSuppress, true);
      }
      if (this.onPillDragStart) {
        document.removeEventListener('dragstart', this.onPillDragStart, true);
      }
      if (this.onPillPointerMove) {
        window.removeEventListener('pointermove', this.onPillPointerMove);
      }
      if (this.onPillPointerUp) {
        window.removeEventListener('pointerup', this.onPillPointerUp, true);
        window.removeEventListener('pointercancel', this.onPillPointerUp);
        window.removeEventListener('blur', this.onPillPointerUp);
      }
      this.clearSpringTransforms();
      this.pillSprings.clear();
      this.resetPopupMorph();
      this.finishSettingsClose(false);
      this.finishControlsExit(false);

      if (this.onVideoSurfaceBlock) {
        this.playerEl.removeEventListener('click', this.onVideoSurfaceBlock, true);
        this.playerEl.removeEventListener('dblclick', this.onVideoSurfaceBlock, true);
      }
      if (this.onQualityItemClick) {
        this.playerEl.removeEventListener('click', this.onQualityItemClick, true);
      }
      if (this.onMoreVideosClick) {
        this.playerEl.removeEventListener('click', this.onMoreVideosClick, true);
      }
      if (this.onFullscreenWheel) {
        window.removeEventListener('wheel', this.onFullscreenWheel, true);
      }
      if (this.onMoreVideosKeyDown) {
        document.removeEventListener('keydown', this.onMoreVideosKeyDown, true);
      }
      this.closeMoreVideosModal(true);

      window.removeEventListener('resize', this.onWindowResize);
      if (this.onWindowScroll) window.removeEventListener('scroll', this.onWindowScroll);
      document.removeEventListener('fullscreenchange', this.onWindowResize);
      document.removeEventListener('visibilitychange', this.onWindowResize);
      for (const tid of this.fsResyncTimers) window.clearTimeout(tid);
      this.fsResyncTimers = [];
      for (const tid of this.scrubSyncTimers) window.clearTimeout(tid);
      this.scrubSyncTimers = [];
      if (this.flexyObserver) {
        this.flexyObserver.disconnect();
        this.flexyObserver = null;
      }
      if (this.captionObserver) {
        this.captionObserver.disconnect();
        this.captionObserver = null;
      }
      this.captionObservedNode = null;
      this.clearCaptionStates();
      this.removeSubtitleSizeControl();
      this.destroyVolumeBoost(true);
      if (this.subSizeSaveTimer) {
        window.clearTimeout(this.subSizeSaveTimer);
        this.subSizeSaveTimer = 0;
      }
      if (this.layoutReapplyTimer) {
        window.clearTimeout(this.layoutReapplyTimer);
        this.layoutReapplyTimer = 0;
      }

      if (this.boundVideo) {
        if (this.videoFrameCbId !== null && typeof this.boundVideo.cancelVideoFrameCallback === 'function') {
          try { this.boundVideo.cancelVideoFrameCallback(this.videoFrameCbId); } catch (_err) { /* ignore */ }
        }
        this.videoFrameCbId = null;
        if (this.onVideoEvent) {
          for (const ev of ['play', 'pause', 'playing', 'ended', 'seeked', 'loadeddata', 'timeupdate', 'volumechange']) {
            this.boundVideo.removeEventListener(ev, this.onVideoEvent);
          }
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

  let suppressLangBroadcast = false;

  function applySettings(newSettings) {
    const prevLang = currentSettings.language;
    currentSettings = mergeSettings(newSettings);
    if (!liquidSupportState.supported && currentSettings.glassStyle === 'liquid') {
      currentSettings.glassStyle = 'blur';
    }
    if (!suppressLangBroadcast && prevLang && currentSettings.language !== prevLang) {
      try {
        window.dispatchEvent(new CustomEvent('yt-kira-lang-sync', {
          detail: { lang: currentSettings.language, source: 'kiraglass' }
        }));
      } catch (_err) { /* ignore */ }
    }
    document.documentElement.classList.toggle(
      'yt-lg-popup-glass',
      Boolean(currentSettings.enabled && currentSettings.targets.settingsPopup)
    );
    for (const ctrl of controllers.values()) {
      ctrl.syncEnabledState();
      if (currentSettings.enabled) {
        if (!ctrl.isSleeping || currentSettings.pinControlBar || currentSettings.targets.subtitles) {
          ctrl.wakeFromSleep();
          ctrl.markDirty(12);
          ctrl.ensureLoop();
        }
      }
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

    // Đồng bộ ngôn ngữ tức thì 2 chiều giữa KiraGlass ↔ KiraDan
    window.addEventListener('yt-kira-lang-sync', (ev) => {
      const d = ev && ev.detail;
      if (!d || d.source === 'kiraglass' || !d.lang) return;
      if (!['vi', 'en', 'ja', 'zh', 'ko'].includes(d.lang)) return;
      if (currentSettings.language === d.lang) return;
      suppressLangBroadcast = true;
      try {
        persistSettingsPatch({ language: d.lang });
      } finally {
        suppressLangBroadcast = false;
      }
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

  const wakeAllForPopups = (e) => {
    const isCtx = !e || e.type === 'contextmenu';
    const target = e && e.target;
    for (const ctrl of controllers.values()) {
      if (ctrl.isSleeping && !isCtx) {
        const insidePlayer = Boolean(target && ctrl.playerEl && ctrl.playerEl.contains(target));
        const hasPopup = Boolean(ctrl.wasSettingsOpen || ctrl.wasContextOpen || ctrl.closingSettings);
        if (!insidePlayer && !hasPopup) continue;
      }
      if (isCtx || (target && ctrl.playerEl && ctrl.playerEl.contains(target))) {
        ctrl.wakeFromSleep();
      }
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
