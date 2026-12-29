(() => {
  'use strict';

  const {
    STORAGE_KEY,
    PROFILES_STORAGE_KEY,
    DEFAULT_SETTINGS,
    PRESETS,
    mergeSettings,
    sanitizeProfileName,
    sanitizeProfilesStore,
    createProfileId
  } = window.YTLiquidGlassConfig;
  const { createLiquidGlassRenderer, detectLiquidGlassSupport } = window.YTLiquidGlassRenderer;
  const { t: i18nT, normalizeLanguage } = window.YTLiquidGlassI18n;
  const LIQUID_SUPPORT_KEY = 'ytLgLiquidSupport';
  let liquidSupported = true;

  function probePopupLiquidSupport() {
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const gl = c.getContext('webgl2', { powerPreference: 'high-performance' })
        || c.getContext('webgl', { powerPreference: 'high-performance' });
      if (!gl) return false;
      if (typeof detectLiquidGlassSupport === 'function') {
        const info = detectLiquidGlassSupport(gl);
        return Boolean(info && info.supported);
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  let settings = mergeSettings(DEFAULT_SETTINGS);
  const tr = (key, vars) => i18nT(settings.language, key, vars);
  let profilesStore = sanitizeProfilesStore(null);
  let editingProfileId = null;
  let pendingDeleteId = null;
  let pendingDeleteTimer = null;
  let feedbackTimer = null;
  let saveTimer = null;

  // DOM references
  const enabledToggle = document.getElementById('enabledToggle');
  const languageSelect = document.getElementById('languageSelect');
  const controlsContainer = document.getElementById('controlsContainer');
  const previewCard = document.getElementById('previewCard');
  const previewBgCanvas = document.getElementById('previewBgCanvas');
  const previewGlCanvas = document.getElementById('previewGlCanvas');
  const presetsBar = document.getElementById('presetsBar');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const resetBtn = document.getElementById('resetBtn');
  const updateBar = document.getElementById('updateBar');
  const verPill = document.getElementById('verPill');
  const updateStatus = document.getElementById('updateStatus');
  const updateCheckBtn = document.getElementById('updateCheckBtn');
  const updateDownloadBtn = document.getElementById('updateDownloadBtn');
  const updateHint = document.getElementById('updateHint');
  const currentVersion = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest)
    ? chrome.runtime.getManifest().version
    : '1.0.0';
  let updateState = null;

  // Profile manager DOM references
  const profileNameInput = document.getElementById('profileNameInput');
  const createProfileBtn = document.getElementById('createProfileBtn');
  const activeProfileBar = document.getElementById('activeProfileBar');
  const activeProfileName = document.getElementById('activeProfileName');
  const updateActiveProfileBtn = document.getElementById('updateActiveProfileBtn');
  const profilesList = document.getElementById('profilesList');
  const exportProfilesBtn = document.getElementById('exportProfilesBtn');
  const importProfilesInput = document.getElementById('importProfilesInput');
  const profileFeedback = document.getElementById('profileFeedback');

  const SLIDERS = [
    { key: 'clearDarkness', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'hapticVolume', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'blurRadiusPx', fmt: (v) => `${Math.round(v)} px` },
    { key: 'edgeMapStart', fmt: (v) => v.toFixed(2) },
    { key: 'refractionStrength', fmt: (v) => v.toFixed(2) },
    { key: 'edgeCurvePower', fmt: (v) => v.toFixed(2) },
    { key: 'edgeMapMaxPx', fmt: (v) => (v <= 0 ? tr('valAuto') : `${Math.round(v)} px`) },
    { key: 'chromaticAberration', fmt: (v) => `${v.toFixed(1)} px` },
    { key: 'specularIntensity', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'tintOpacity', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'saturation', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'brightness', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'shadowOpacity', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'iconOpacity', fmt: (v) => `${Math.round(v * 100)}%` },
    { key: 'borderRadiusPx', fmt: (v) => (settings.autoBorderRadius ? tr('valAuto') : `${Math.round(v)} px`) },
    { key: 'shapePaddingPx', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} px` }
  ];

  const TARGET_KEYS = [
    'playControls',
    'volume',
    'time',
    'chapter',
    'rightControls',
    'settingsPopup',
    'subtitles'
  ];

  // ---------------------------------------------------------------------------
  // Live Mini WebGL Preview inside Popup (uses exact same WebGL engine!)
  // ---------------------------------------------------------------------------

  let previewRenderer = null;
  let previewPhase = 0;
  let pointerOffsetX = 0;
  let previewRaf = null;
  const pvPointer = { targetX: -999, targetY: -999, x: -999, y: -999, targetActive: 0, active: 0, init: false };
  const pvSprings = new Map();
  let pvActivePill = null;
  let pvLastMs = 0;

  function getOrCreatePvSpring(el) {
    let sp = pvSprings.get(el);
    if (!sp) {
      sp = {
        scale: 1, vel: 0, target: 1,
        tx: 0, vtx: 0, targetTx: 0,
        ty: 0, vty: 0, targetTy: 0,
        sx: 0, vsx: 0, targetSx: 0,
        sy: 0, vsy: 0, targetSy: 0,
        startX: 0, startY: 0, dragDist: 0,
        glowX: NaN, glowY: NaN, targetGlowX: NaN, targetGlowY: NaN,
        pressed: false, pulse: 0, targetPulse: 0
      };
      pvSprings.set(el, sp);
    }
    return sp;
  }

  function drawPreviewBackdrop(ctx, w, h, phase) {
    // Clean, high-contrast studio backdrop (neutral dark charcoal + warm/cool light sweeps + crisp reference grid)
    // designed so refraction bending, Gaussian blur, and RGB dispersion read clearly without neon clutter.
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#131417');
    grad.addColorStop(0.55, '#1a1c20');
    grad.addColorStop(1, '#0e0f12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft cinematic light pools (warm amber, crisp daylight, subtle steel blue)
    const orbs = [
      { x: w * (0.22 + 0.14 * Math.sin(phase * 0.75 + pointerOffsetX)), y: h * 0.64, r: 78, c1: 'rgba(255, 168, 92, 0.58)', c2: 'rgba(255, 168, 92, 0)' },
      { x: w * (0.56 + 0.15 * Math.cos(phase * 0.62 + pointerOffsetX)), y: h * 0.52, r: 86, c1: 'rgba(220, 232, 248, 0.52)', c2: 'rgba(220, 232, 248, 0)' },
      { x: w * (0.84 + 0.11 * Math.sin(phase * 0.85 - pointerOffsetX)), y: h * 0.72, r: 72, c1: 'rgba(92, 168, 255, 0.54)', c2: 'rgba(92, 168, 255, 0)' }
    ];
    for (const o of orbs) {
      const rg = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, o.r);
      rg.addColorStop(0, o.c1);
      rg.addColorStop(1, o.c2);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp calibration grid so glass edge refraction is immediately legible
    const shiftX = ((phase * 16 + pointerOffsetX * 56) % 22 + 22) % 22;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -22 + shiftX; x < w + 22; x += 22) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 11; y < h; y += 22) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Clean high-contrast light ribbon across the pill line to showcase lens distortion
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.8);
    ctx.bezierCurveTo(
      w * 0.3,
      h * (0.44 + 0.14 * Math.sin(phase + pointerOffsetX)),
      w * 0.7,
      h * (0.9 - 0.14 * Math.cos(phase)),
      w,
      h * 0.52
    );
    ctx.stroke();
  }

  function initPreview() {
    try {
      previewRenderer = createLiquidGlassRenderer(previewGlCanvas);
    } catch (_err) {
      previewRenderer = null;
      return;
    }

    const updatePvPointer = (e) => {
      const rect = previewCard.getBoundingClientRect();
      const norm = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      pointerOffsetX = norm * 2.2;
      pvPointer.targetX = e.clientX - rect.left;
      pvPointer.targetY = e.clientY - rect.top;
      pvPointer.targetActive = 1;
      if (!pvPointer.init) {
        pvPointer.x = pvPointer.targetX;
        pvPointer.y = pvPointer.targetY;
        pvPointer.init = true;
      }
    };

    previewCard.addEventListener('pointermove', updatePvPointer);
    previewCard.addEventListener('pointerleave', () => {
      if (!pvActivePill) pvPointer.targetActive = 0;
    });
    previewCard.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      updatePvPointer(e);
      // Hit-test individual .pv-pill (preview-ui has pointer-events: none)
      const pillEls = previewCard.querySelectorAll('.pv-pill');
      let hit = null;
      for (const el of pillEls) {
        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;
        if (
          e.clientX >= r.left - 6 && e.clientX <= r.right + 6 &&
          e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6
        ) {
          hit = el;
          break;
        }
      }
      const targets = hit ? [hit] : Array.from(pillEls);
      pvActivePill = hit || '__all__';
      for (const el of targets) {
        const sp = getOrCreatePvSpring(el);
        sp.pressed = true;
        sp.startX = e.clientX;
        sp.startY = e.clientY;
        sp.glowX = pvPointer.targetX;
        sp.glowY = pvPointer.targetY;
        sp.targetGlowX = pvPointer.targetX;
        sp.targetGlowY = pvPointer.targetY;
        sp.dragDist = 0;
        sp.target = 0.945;
        sp.vel = Math.min(sp.vel, -0.8);
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetPulse = 0.86;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!pvActivePill) return;
      updatePvPointer(e);
      const targets = pvActivePill === '__all__'
        ? Array.from(pvSprings.values())
        : [pvSprings.get(pvActivePill)].filter(Boolean);
      for (const sp of targets) {
        if (!sp.pressed) continue;
        const dx = e.clientX - sp.startX;
        const dy = e.clientY - sp.startY;
        const dist = Math.hypot(dx, dy);
        sp.dragDist = Math.max(sp.dragDist, dist);
        sp.targetGlowX = pvPointer.targetX;
        sp.targetGlowY = pvPointer.targetY;
        sp.targetTx = 14 * Math.tanh(dx / 24);
        sp.targetTy = 12 * Math.tanh(dy / 20);
        const pullX = Math.tanh(Math.abs(dx) / 42);
        const pullY = Math.tanh(Math.abs(dy) / 42);
        const pullTotal = Math.tanh(dist / 48);
        sp.targetSx = 0.19 * pullX - 0.085 * pullY;
        sp.targetSy = 0.19 * pullY - 0.085 * pullX;
        sp.target = 0.945 + 0.085 * pullTotal;
        sp.targetPulse = 0.86 + 0.14 * pullTotal;
      }
    });
    window.addEventListener('pointerup', () => {
      if (!pvActivePill) return;
      for (const sp of pvSprings.values()) {
        if (!sp.pressed) continue;
        const wasDragged = sp.dragDist > 5;
        sp.pressed = false;
        sp.target = 1;
        sp.targetTx = 0;
        sp.targetTy = 0;
        sp.targetSx = 0;
        sp.targetSy = 0;
        sp.targetPulse = 0;
        if (wasDragged) sp.vel += 1.25 * Math.min(1, sp.dragDist / 40);
        else {
          sp.vel = Math.max(sp.vel, 2.6);
          sp.pulse = Math.max(sp.pulse, 0.62);
        }
      }
      pvActivePill = null;
    });

    const tickPreview = (nowMs) => {
      previewRaf = window.requestAnimationFrame(tickPreview);
      const dt = pvLastMs ? Math.min(0.033, Math.max(0.001, (nowMs - pvLastMs) / 1000)) : 0.016;
      pvLastMs = nowMs;
      previewPhase += 0.015;

      if (pvPointer.init) {
        const kp = 1 - Math.exp(-22 * dt);
        const kv = 1 - Math.exp(-10 * dt);
        pvPointer.x += (pvPointer.targetX - pvPointer.x) * kp;
        pvPointer.y += (pvPointer.targetY - pvPointer.y) * kp;
        pvPointer.active += (pvPointer.targetActive - pvPointer.active) * kv;
      }

      for (const [el, sp] of pvSprings.entries()) {
        const k = sp.pressed ? 520 : 350;
        const d = sp.pressed ? 38.0 : 15.5;
        sp.vel += (-k * (sp.scale - sp.target) - d * sp.vel) * dt;
        sp.scale = Math.max(0.84, Math.min(1.22, sp.scale + sp.vel * dt));
        sp.vtx += (-k * (sp.tx - sp.targetTx) - d * sp.vtx) * dt;
        sp.tx = Math.max(-22, Math.min(22, sp.tx + sp.vtx * dt));
        sp.vty += (-k * (sp.ty - sp.targetTy) - d * sp.vty) * dt;
        sp.ty = Math.max(-18, Math.min(18, sp.ty + sp.vty * dt));
        sp.vsx += (-k * (sp.sx - sp.targetSx) - d * sp.vsx) * dt;
        sp.sx = Math.max(-0.22, Math.min(0.26, sp.sx + sp.vsx * dt));
        sp.vsy += (-k * (sp.sy - sp.targetSy) - d * sp.vsy) * dt;
        sp.sy = Math.max(-0.22, Math.min(0.26, sp.sy + sp.vsy * dt));
        if (Number.isFinite(sp.targetGlowX) && Number.isFinite(sp.targetGlowY)) {
          const kGlow = 1 - Math.exp(-26 * dt);
          sp.glowX = Number.isFinite(sp.glowX) ? sp.glowX + (sp.targetGlowX - sp.glowX) * kGlow : sp.targetGlowX;
          sp.glowY = Number.isFinite(sp.glowY) ? sp.glowY + (sp.targetGlowY - sp.glowY) * kGlow : sp.targetGlowY;
        }
        const kPulse = sp.pressed ? (1 - Math.exp(-13 * dt)) : (1 - Math.exp(-8.5 * dt));
        sp.pulse += (sp.targetPulse - sp.pulse) * kPulse;
        if (!sp.pressed && sp.pulse < 0.004) sp.pulse = 0;
        const settled =
          !sp.pressed &&
          Math.abs(sp.scale - 1) < 0.0007 && Math.abs(sp.vel) < 0.003 &&
          Math.abs(sp.tx) < 0.06 && Math.abs(sp.vtx) < 0.25 &&
          Math.abs(sp.ty) < 0.06 && Math.abs(sp.vty) < 0.25 &&
          Math.abs(sp.sx) < 0.0007 && Math.abs(sp.vsx) < 0.003 &&
          Math.abs(sp.sy) < 0.0007 && Math.abs(sp.vsy) < 0.003 &&
          sp.pulse < 0.004;
        if (settled) {
          el.style.transform = '';
          pvSprings.delete(el);
        }
      }

      const rect = previewCard.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));

      if (previewBgCanvas.width !== Math.round(w * dpr) || previewBgCanvas.height !== Math.round(h * dpr)) {
        previewBgCanvas.width = Math.round(w * dpr);
        previewBgCanvas.height = Math.round(h * dpr);
      }

      const ctx = previewBgCanvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      drawPreviewBackdrop(ctx, w, h, previewPhase);
      ctx.restore();

      if (!previewRenderer) return;
      if (!settings.enabled) {
        previewRenderer.clear();
        return;
      }

      const pillEls = previewCard.querySelectorAll('.pv-pill');
      const pills = [];
      for (const el of pillEls) {
        if (el.style.transform) el.style.transform = '';
      }
      for (const el of pillEls) {
        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;
        const pad = settings.shapePaddingPx * 0.5;
        const baseW = Math.max(12, r.width + pad * 2);
        const baseH = Math.max(12, r.height + pad * 2);
        const cx = r.left - rect.left + r.width * 0.5;
        const cy = r.top - rect.top + r.height * 0.5;
        const sp = pvSprings.get(el);
        let sX = 1;
        let sY = 1;
        let tx = 0;
        let ty = 0;
        let clickX = NaN;
        let clickY = NaN;
        let clickPulse = 0;
        if (sp) {
          const delta = sp.scale - 1;
          const aspect = baseW / Math.max(1, baseH);
          const xGain = aspect > 1.6 ? Math.max(0.4, 1.4 / aspect) : 1;
          sX = Math.max(0.82, Math.min(1.26, 1 + delta * xGain + sp.sx * xGain));
          sY = Math.max(0.82, Math.min(1.26, 1 + delta + sp.sy));
          tx = sp.tx;
          ty = sp.ty;
          clickX = sp.glowX;
          clickY = sp.glowY;
          clickPulse = Math.min(1, sp.pulse);
          el.style.transformOrigin = 'center center';
          el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sX.toFixed(4)}, ${sY.toFixed(4)})`;
        }
        const pw = baseW * sX;
        const ph = baseH * sY;
        pills.push({
          x: cx + tx - pw * 0.5,
          y: cy + ty - ph * 0.5,
          width: pw,
          height: ph,
          scaleX: sX,
          scaleY: sY,
          borderRadius: Math.min(baseW, baseH) * 0.5,
          clickX,
          clickY,
          clickPulse
        });
      }

      previewRenderer.updateSource(previewBgCanvas);
      previewRenderer.resize(w, h, dpr, settings.blurDownscale);
      previewRenderer.render({
        dpr,
        canvasRect: { left: 0, top: 0, width: w, height: h },
        videoRect: { left: 0, top: 0, width: w, height: h },
        pills,
        pointer: pvPointer,
        settings
      });
    };

    previewRaf = window.requestAnimationFrame(tickPreview);
  }

  // ---------------------------------------------------------------------------
  // Sync Settings with YouTube Tabs & Storage
  // ---------------------------------------------------------------------------

  function broadcastToYouTubeTabs(nextSettings) {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    chrome.tabs.query({ url: '*://*.youtube.com/*' }, (tabs) => {
      if (chrome.runtime.lastError || !tabs) return;
      for (const tab of tabs) {
        if (typeof tab.id !== 'number') continue;
        chrome.tabs.sendMessage(
          tab.id,
          { type: 'YT_LG_UPDATE_SETTINGS', settings: nextSettings },
          () => {
            // Ignore tabs where content script hasn't loaded yet
            void chrome.runtime.lastError;
          }
        );
      }
    });
  }

  function persistSettingsDebounced(nextSettings) {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.set({ [STORAGE_KEY]: nextSettings });
      }
    }, 160);
  }

  function commitSettings(mutator) {
    mutator(settings);
    settings = mergeSettings(settings);
    renderUI();
    broadcastToYouTubeTabs(settings);
    persistSettingsDebounced(settings);
  }

  function checkActiveTabStatus() {
    if (typeof chrome === 'undefined' || !chrome.tabs) {
      statusDot.className = 'status-dot';
      statusText.textContent = tr('statusLocal');
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.url || !tab.url.includes('youtube.com')) {
        statusDot.className = 'status-dot';
        statusText.textContent = tr('statusOpenYt');
        return;
      }

      if (!settings.enabled) {
        statusDot.className = 'status-dot off';
        statusText.textContent = tr('statusPaused');
        return;
      }

      chrome.tabs.sendMessage(tab.id, { type: 'YT_LG_PING' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          statusDot.className = 'status-dot off';
          statusText.textContent = tr('statusReloadYt');
          return;
        }
        if (res.players > 0) {
          statusDot.className = 'status-dot live';
          statusText.textContent = tr('statusRunning', { count: res.players });
        } else {
          statusDot.className = 'status-dot live';
          statusText.textContent = tr('statusReady');
        }
      });
    });
  }

  function applyTranslations() {
    const lang = normalizeLanguage(settings.language);
    document.documentElement.lang = lang;
    if (languageSelect) languageSelect.value = lang;

    for (const el of document.querySelectorAll('[data-i18n]')) {
      const key = el.dataset.i18n;
      if (key) el.textContent = tr(key);
    }
    for (const el of document.querySelectorAll('[data-i18n-title]')) {
      const key = el.dataset.i18nTitle;
      if (key) el.title = tr(key);
    }
    for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
      const key = el.dataset.i18nPlaceholder;
      if (key) el.placeholder = tr(key);
    }
  }

  // ---------------------------------------------------------------------------
  // UI Rendering & Event Bindings
  // ---------------------------------------------------------------------------

  function detectActivePreset() {
    for (const [id, preset] of Object.entries(PRESETS)) {
      let match = true;
      for (const [k, v] of Object.entries(preset.values)) {
        if (typeof v === 'number') {
          if (Math.abs((settings[k] ?? 0) - v) > 0.015) {
            match = false;
            break;
          }
        } else if (settings[k] !== v) {
          match = false;
          break;
        }
      }
      if (match) return id;
    }
    return null;
  }

  function renderUpdateBar() {
    if (!updateBar) return;
    if (verPill) verPill.textContent = `v${currentVersion}`;
    if (updateCheckBtn) {
      updateCheckBtn.textContent = updateState && updateState.checking ? tr('updateChecking') : tr('updateCheck');
      updateCheckBtn.disabled = Boolean(updateState && updateState.checking);
    }

    updateBar.classList.remove('has-update');
    if (updateStatus) updateStatus.className = 'update-status';
    if (updateDownloadBtn) updateDownloadBtn.hidden = true;
    if (updateHint) updateHint.hidden = true;

    if (!updateState || updateState.checking) {
      if (updateStatus) updateStatus.textContent = updateState && updateState.checking ? tr('updateChecking') : '';
      return;
    }

    if (updateState.hasUpdate && updateState.latestVersion) {
      updateBar.classList.add('has-update');
      if (updateStatus) updateStatus.textContent = tr('updateAvailable', { ver: updateState.latestVersion });
      if (updateDownloadBtn) {
        updateDownloadBtn.textContent = tr('updateDownload', { ver: updateState.latestVersion });
        updateDownloadBtn.hidden = false;
      }
      if (updateHint) {
        updateHint.textContent = tr('updateHint');
        updateHint.hidden = false;
      }
    } else if (updateState.ok) {
      if (updateStatus) {
        updateStatus.textContent = tr('updateUpToDate', { ver: currentVersion });
        updateStatus.classList.add('is-ok');
      }
    } else if (updateStatus) {
      updateStatus.textContent = tr('updateError');
      updateStatus.classList.add('is-err');
    }
  }

  function requestUpdateCheck(force) {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    if (force) {
      updateState = { checking: true };
      renderUpdateBar();
    }
    chrome.runtime.sendMessage({ type: 'YT_LG_CHECK_UPDATE', force: Boolean(force) }, (res) => {
      if (chrome.runtime.lastError || !res) {
        if (force) {
          updateState = { ok: false, hasUpdate: false };
          renderUpdateBar();
        }
        return;
      }
      updateState = res;
      renderUpdateBar();
    });
  }

  function renderUI() {
    applyTranslations();
    renderUpdateBar();
    enabledToggle.checked = settings.enabled;
    controlsContainer.classList.toggle('is-disabled', !settings.enabled);
    previewCard.classList.toggle('disabled-state', !settings.enabled);
    previewCard.classList.toggle('center-play-mode', settings.playButtonPosition === 'center');
    previewCard.classList.toggle('bottom-play-mode', settings.playButtonPosition !== 'center');
    previewCard.style.setProperty('--pv-ui-opacity', String(settings.iconOpacity));
    previewCard.style.setProperty('--pv-ui-blend', settings.blendMode);

    const pvSeekBackLabel = document.getElementById('pvSeekBackLabel');
    const pvSeekFwdLabel = document.getElementById('pvSeekFwdLabel');
    if (pvSeekBackLabel) pvSeekBackLabel.textContent = String(settings.centerSeekSeconds);
    if (pvSeekFwdLabel) pvSeekFwdLabel.textContent = String(settings.centerSeekSeconds);

    const centerSeekRow = document.getElementById('centerSeekRow');
    if (centerSeekRow) {
      centerSeekRow.classList.toggle('is-dimmed', settings.playButtonPosition !== 'center');
    }

    for (const { key, fmt } of SLIDERS) {
      const input = document.getElementById(key);
      const valEl = document.getElementById(`val_${key}`);
      if (input) {
        input.value = String(settings[key]);
        const min = Number(input.min);
        const max = Number(input.max);
        const pct = max > min ? Math.max(0, Math.min(100, ((settings[key] - min) / (max - min)) * 100)) : 0;
        input.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      }
      if (valEl) valEl.textContent = fmt(settings[key]);
    }

    const tintColor = document.getElementById('tintColor');
    if (tintColor) tintColor.value = settings.tintColor;

    const autoRadius = document.getElementById('autoBorderRadius');
    const radiusSlider = document.getElementById('borderRadiusPx');
    if (autoRadius) autoRadius.checked = settings.autoBorderRadius;
    if (radiusSlider) radiusSlider.disabled = settings.autoBorderRadius;

    const pinBar = document.getElementById('pinControlBar');
    if (pinBar) pinBar.checked = Boolean(settings.pinControlBar);

    const tilt3dToggle = document.getElementById('tilt3d');
    if (tilt3dToggle) tilt3dToggle.checked = Boolean(settings.tilt3d);

    const iosHomeToggle = document.getElementById('iosHomeTransition');
    if (iosHomeToggle) iosHomeToggle.checked = Boolean(settings.iosHomeTransition);

    const hapticToggle = document.getElementById('hapticSounds');
    if (hapticToggle) hapticToggle.checked = Boolean(settings.hapticSounds);
    const hapticVolRow = document.getElementById('hapticVolumeRow');
    if (hapticVolRow) hapticVolRow.hidden = !settings.hapticSounds;

    const layoutEditToggle = document.getElementById('layoutEdit');
    if (layoutEditToggle) layoutEditToggle.checked = Boolean(settings.layoutEdit);
    const resetLayoutBtn = document.getElementById('resetLayoutBtn');
    if (resetLayoutBtn) {
      const hasCustom = Boolean(
        settings.customLayout &&
        ((settings.customLayout.leftOrder && settings.customLayout.leftOrder.length > 0) ||
          (settings.customLayout.rightOrder && settings.customLayout.rightOrder.length > 0))
      );
      resetLayoutBtn.hidden = !hasCustom;
    }

    for (const key of TARGET_KEYS) {
      const cb = document.getElementById(`target_${key}`);
      if (cb) cb.checked = Boolean(settings.targets[key]);
    }

    // Segmented buttons
    const syncSegmented = (containerId, activeVal) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      for (const btn of el.querySelectorAll('.seg-btn')) {
        btn.classList.toggle('active', btn.dataset.value === String(activeVal));
      }
    };
    syncSegmented('playButtonPosition', settings.playButtonPosition);
    syncSegmented('centerSeekSeconds', settings.centerSeekSeconds);
    syncSegmented('rightControlsMode', settings.rightControlsMode);
    syncSegmented('blendMode', settings.blendMode);
    syncSegmented('blurDownscale', settings.blurDownscale);
    syncSegmented('maxDpr', settings.maxDpr);
    syncSegmented('glassStyle', settings.glassStyle);
    syncSegmented('renderSyncMode', settings.renderSyncMode);

    // Show/hide optical & blur controls dynamically based on active Glass Style (Liquid / Blur / Clear)
    const glassStyleEl = document.getElementById('glassStyle');
    const liquidBtn = glassStyleEl && glassStyleEl.querySelector('.seg-btn[data-value="liquid"]');
    const fallbackNotice = document.getElementById('liquidFallbackNotice');
    if (liquidBtn) liquidBtn.hidden = !liquidSupported;
    if (fallbackNotice) fallbackNotice.hidden = liquidSupported;

    const effectiveGlassStyle = (!liquidSupported && settings.glassStyle === 'liquid')
      ? 'blur'
      : (settings.glassStyle || 'liquid');
    if (effectiveGlassStyle !== settings.glassStyle) {
      syncSegmented('glassStyle', effectiveGlassStyle);
    }

    const activeGlassMode = effectiveGlassStyle;
    for (const el of document.querySelectorAll('[data-glass-req]')) {
      const req = el.dataset.glassReq;
      if (req === 'liquid') {
        el.hidden = !liquidSupported || activeGlassMode !== 'liquid';
      } else if (req === 'blur') {
        el.hidden = activeGlassMode === 'clear';
      } else if (req === 'clear') {
        el.hidden = activeGlassMode !== 'clear';
      }
    }

    // Preset & custom profile chips highlight
    renderQuickProfileChips();
    const activePreset = profilesStore.activeProfileId ? null : detectActivePreset();
    for (const btn of presetsBar.querySelectorAll('.preset-chip[data-preset]')) {
      btn.classList.toggle('active', btn.dataset.preset === activePreset);
    }
    for (const btn of presetsBar.querySelectorAll('.preset-chip[data-profile-id]')) {
      btn.classList.toggle('active', btn.dataset.profileId === profilesStore.activeProfileId);
    }

    renderProfilesManager();
  }

  // ---------------------------------------------------------------------------
  // Config Profiles Storage, Quick Chips & Manager UI
  // ---------------------------------------------------------------------------

  function showProfileFeedback(msg, isError = false) {
    if (!profileFeedback) return;
    profileFeedback.textContent = msg;
    profileFeedback.classList.toggle('error', isError);
    if (feedbackTimer) window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => {
      profileFeedback.textContent = '';
      profileFeedback.classList.remove('error');
    }, 2600);
  }

  function loadProfilesStore(cb) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([PROFILES_STORAGE_KEY], (res) => {
        profilesStore = sanitizeProfilesStore(res ? res[PROFILES_STORAGE_KEY] : null);
        cb();
      });
    } else {
      try {
        const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
        profilesStore = sanitizeProfilesStore(raw ? JSON.parse(raw) : null);
      } catch (_err) {
        profilesStore = sanitizeProfilesStore(null);
      }
      cb();
    }
  }

  function saveProfilesStore() {
    profilesStore = sanitizeProfilesStore(profilesStore);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [PROFILES_STORAGE_KEY]: profilesStore });
    } else {
      try {
        window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profilesStore));
      } catch (_err) {
        // Ignore
      }
    }
  }

  function cloneSettingsSnapshot(src) {
    const snap = mergeSettings(JSON.parse(JSON.stringify(src)));
    snap.layoutEdit = false;
    return snap;
  }

  function formatProfileSummary(cfg) {
    const blendLabel =
      cfg.blendMode === 'plus-lighter'
        ? tr('optBlendAdd')
        : cfg.blendMode === 'screen'
          ? tr('optBlendScreen')
          : tr('optBlendNormal');
    const posLabel = cfg.playButtonPosition === 'center' ? tr('summaryPosCenter') : tr('summaryPosBottom');
    if (cfg.glassStyle === 'clear') {
      return `${tr('optGlassClear')} ${Math.round((cfg.clearDarkness ?? 0.42) * 100)}% · ${blendLabel} ${Math.round(cfg.iconOpacity * 100)}% · ${posLabel}`;
    }
    if (cfg.glassStyle === 'blur') {
      return `${tr('optGlassBlur')} ${Math.round(cfg.blurRadiusPx)}px · ${blendLabel} ${Math.round(cfg.iconOpacity * 100)}% · ${posLabel}`;
    }
    return `${tr('optGlassLiquid')} · Blur ${Math.round(cfg.blurRadiusPx)}px · ${blendLabel} ${Math.round(cfg.iconOpacity * 100)}% · ${posLabel}`;
  }

  function applyProfileById(id) {
    const found = profilesStore.items.find((p) => p.id === id);
    if (!found) return;
    const currentLang = settings.language;
    profilesStore.activeProfileId = found.id;
    saveProfilesStore();

    settings = cloneSettingsSnapshot(found.settings);
    settings.language = currentLang;
    settings.enabled = true;
    renderUI();
    broadcastToYouTubeTabs(settings);
    persistSettingsDebounced(settings);
    showProfileFeedback(tr('msgProfileApplied', { name: found.name }));
  }

  function createNewProfile(rawName) {
    const fallback = tr('defaultProfileName', { n: profilesStore.items.length + 1 });
    const name = sanitizeProfileName(rawName, fallback);
    const id = createProfileId();
    const item = {
      id,
      name,
      updatedAt: Date.now(),
      settings: cloneSettingsSnapshot(settings)
    };
    profilesStore.items.unshift(item);
    profilesStore.activeProfileId = id;
    saveProfilesStore();
    if (profileNameInput) profileNameInput.value = '';
    renderUI();
    showProfileFeedback(tr('msgProfileCreated', { name }));
  }

  function updateProfileById(id) {
    const found = profilesStore.items.find((p) => p.id === id);
    if (!found) return;
    found.settings = cloneSettingsSnapshot(settings);
    found.updatedAt = Date.now();
    profilesStore.activeProfileId = found.id;
    saveProfilesStore();
    renderUI();
    showProfileFeedback(tr('msgProfileUpdated', { name: found.name }));
  }

  function renameProfileById(id, newName) {
    const found = profilesStore.items.find((p) => p.id === id);
    if (!found) return;
    found.name = sanitizeProfileName(newName, found.name);
    found.updatedAt = Date.now();
    editingProfileId = null;
    saveProfilesStore();
    renderUI();
    showProfileFeedback(tr('msgProfileRenamed', { name: found.name }));
  }

  function deleteProfileById(id) {
    const idx = profilesStore.items.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const removed = profilesStore.items[idx];
    profilesStore.items.splice(idx, 1);
    if (profilesStore.activeProfileId === id) {
      profilesStore.activeProfileId = null;
    }
    pendingDeleteId = null;
    editingProfileId = null;
    saveProfilesStore();
    renderUI();
    showProfileFeedback(tr('msgProfileDeleted', { name: removed.name }));
  }

  function renderQuickProfileChips() {
    if (!presetsBar) return;
    for (const old of presetsBar.querySelectorAll('.preset-chip[data-profile-id]')) {
      old.remove();
    }
    const firstBuiltIn = presetsBar.firstChild;
    for (const prof of profilesStore.items) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip is-profile';
      chip.dataset.profileId = prof.id;
      chip.textContent = `★ ${prof.name}`;
      chip.title = tr('titleChipProfile', { name: prof.name });
      chip.addEventListener('click', () => applyProfileById(prof.id));
      presetsBar.insertBefore(chip, firstBuiltIn);
    }
  }

  function renderProfilesManager() {
    if (!profilesList) return;

    const activeProf = profilesStore.items.find((p) => p.id === profilesStore.activeProfileId) || null;
    if (activeProfileBar && activeProfileName) {
      activeProfileBar.hidden = !activeProf;
      if (activeProf) activeProfileName.textContent = activeProf.name;
    }

    profilesList.innerHTML = '';

    if (profilesStore.items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'profiles-empty';
      empty.textContent = tr('profilesEmpty');
      profilesList.appendChild(empty);
      return;
    }

    for (const prof of profilesStore.items) {
      const card = document.createElement('div');
      card.className = 'profile-card';
      if (prof.id === profilesStore.activeProfileId) card.classList.add('active');

      const main = document.createElement('div');
      main.className = 'profile-main';

      if (editingProfileId === prof.id) {
        const renameInput = document.createElement('input');
        renameInput.type = 'text';
        renameInput.className = 'profile-rename-input';
        renameInput.maxLength = 36;
        renameInput.value = prof.name;

        let committed = false;
        const finishRename = (save) => {
          if (committed) return;
          committed = true;
          if (save) renameProfileById(prof.id, renameInput.value);
          else {
            editingProfileId = null;
            renderProfilesManager();
          }
        };

        renameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            finishRename(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finishRename(false);
          }
        });
        renameInput.addEventListener('blur', () => finishRename(true));
        main.appendChild(renameInput);
        window.setTimeout(() => {
          renameInput.focus();
          renameInput.select();
        }, 0);
      } else {
        const title = document.createElement('div');
        title.className = 'profile-name';
        title.textContent = prof.name;

        const meta = document.createElement('div');
        meta.className = 'profile-meta';
        meta.textContent = formatProfileSummary(prof.settings);

        main.appendChild(title);
        main.appendChild(meta);
        main.title = tr('titleApplyProfile');
        main.addEventListener('click', () => applyProfileById(prof.id));
      }

      const actions = document.createElement('div');
      actions.className = 'profile-actions';

      const updBtn = document.createElement('button');
      updBtn.type = 'button';
      updBtn.className = 'profile-mini-btn';
      updBtn.textContent = tr('btnCardSave');
      updBtn.title = tr('titleSaveOverwrite');
      updBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        updateProfileById(prof.id);
      });

      const renBtn = document.createElement('button');
      renBtn.type = 'button';
      renBtn.className = 'profile-mini-btn';
      renBtn.textContent = tr('btnCardRename');
      renBtn.title = tr('titleRenameProfile');
      renBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        editingProfileId = editingProfileId === prof.id ? null : prof.id;
        pendingDeleteId = null;
        renderProfilesManager();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      const isConfirming = pendingDeleteId === prof.id;
      delBtn.className = `profile-mini-btn danger${isConfirming ? ' confirming' : ''}`;
      delBtn.textContent = isConfirming ? tr('btnCardConfirmDel') : '✕';
      delBtn.title = isConfirming ? tr('titleConfirmDelete') : tr('titleDeleteProfile');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (pendingDeleteId === prof.id) {
          if (pendingDeleteTimer) window.clearTimeout(pendingDeleteTimer);
          deleteProfileById(prof.id);
        } else {
          pendingDeleteId = prof.id;
          if (pendingDeleteTimer) window.clearTimeout(pendingDeleteTimer);
          pendingDeleteTimer = window.setTimeout(() => {
            pendingDeleteId = null;
            renderProfilesManager();
          }, 3000);
          renderProfilesManager();
        }
      });

      actions.appendChild(updBtn);
      actions.appendChild(renBtn);
      actions.appendChild(delBtn);

      card.appendChild(main);
      card.appendChild(actions);
      profilesList.appendChild(card);
    }
  }

  function exportProfilesJson() {
    const payload = {
      app: 'KiraGlass',
      version: 1,
      exportedAt: new Date().toISOString(),
      currentSettings: cloneSettingsSnapshot(settings),
      activeProfileId: profilesStore.activeProfileId,
      items: profilesStore.items
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kiraglass-profiles.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showProfileFeedback(tr('msgExported', { count: profilesStore.items.length }));
  }

  function importProfilesJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        let importedCount = 0;

        if (parsed && Array.isArray(parsed.items)) {
          const clean = sanitizeProfilesStore(parsed);
          const existingById = new Map(profilesStore.items.map((p) => [p.id, p]));
          for (const item of clean.items) {
            if (existingById.has(item.id)) {
              const target = existingById.get(item.id);
              target.name = item.name;
              target.settings = item.settings;
              target.updatedAt = Date.now();
            } else {
              profilesStore.items.unshift(item);
            }
            importedCount++;
          }
          if (importedCount === 0 && parsed.currentSettings) {
            createNewProfile(tr('importedProfileName'));
            return;
          }
          saveProfilesStore();
          renderUI();
          showProfileFeedback(tr('msgImportedCount', { count: importedCount }));
        } else if (parsed && typeof parsed === 'object' && ('blurRadiusPx' in parsed || 'edgeMapStart' in parsed)) {
          const currentLang = settings.language;
          const singleSettings = mergeSettings(parsed);
          const item = {
            id: createProfileId(),
            name: sanitizeProfileName(file.name.replace(/\.json$/i, ''), tr('importedProfileName')),
            updatedAt: Date.now(),
            settings: singleSettings
          };
          profilesStore.items.unshift(item);
          profilesStore.activeProfileId = item.id;
          saveProfilesStore();
          settings = cloneSettingsSnapshot(singleSettings);
          settings.language = currentLang;
          settings.enabled = true;
          renderUI();
          broadcastToYouTubeTabs(settings);
          persistSettingsDebounced(settings);
          showProfileFeedback(tr('msgImportedApplied', { name: item.name }));
        } else {
          showProfileFeedback(tr('msgInvalidJson'), true);
        }
      } catch (_err) {
        showProfileFeedback(tr('msgReadError'), true);
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    // Master toggle
    enabledToggle.addEventListener('change', () => {
      commitSettings((s) => {
        s.enabled = enabledToggle.checked;
      });
      checkActiveTabStatus();
    });

    // Language selector
    if (languageSelect) {
      languageSelect.addEventListener('change', () => {
        commitSettings((s) => {
          s.language = normalizeLanguage(languageSelect.value);
        });
        checkActiveTabStatus();
      });
    }

    // Tabs
    for (const btn of document.querySelectorAll('.tab-btn')) {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        for (const b of document.querySelectorAll('.tab-btn')) {
          b.classList.toggle('active', b.dataset.tab === targetTab);
        }
        for (const p of document.querySelectorAll('.tab-panel')) {
          p.classList.toggle('active', p.dataset.panel === targetTab);
        }
      });
    }

    // Built-in Presets
    for (const btn of document.querySelectorAll('.preset-chip[data-preset]')) {
      btn.addEventListener('click', () => {
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        profilesStore.activeProfileId = null;
        saveProfilesStore();
        commitSettings((s) => {
          Object.assign(s, preset.values);
          s.enabled = true;
        });
      });
    }

    // Config Profiles actions
    if (createProfileBtn) {
      createProfileBtn.addEventListener('click', () => {
        createNewProfile(profileNameInput ? profileNameInput.value : '');
      });
    }
    if (profileNameInput) {
      profileNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          createNewProfile(profileNameInput.value);
        }
      });
    }
    if (updateActiveProfileBtn) {
      updateActiveProfileBtn.addEventListener('click', () => {
        if (profilesStore.activeProfileId) {
          updateProfileById(profilesStore.activeProfileId);
        }
      });
    }
    if (exportProfilesBtn) {
      exportProfilesBtn.addEventListener('click', exportProfilesJson);
    }
    if (importProfilesInput) {
      importProfilesInput.addEventListener('change', () => {
        const file = importProfilesInput.files && importProfilesInput.files[0];
        if (file) importProfilesJson(file);
        importProfilesInput.value = '';
      });
    }

    // Sliders
    for (const { key } of SLIDERS) {
      const input = document.getElementById(key);
      if (!input) continue;
      input.addEventListener('input', () => {
        commitSettings((s) => {
          s[key] = Number(input.value);
        });
      });
    }

    // Tint Color
    const tintColor = document.getElementById('tintColor');
    if (tintColor) {
      tintColor.addEventListener('input', () => {
        commitSettings((s) => {
          s.tintColor = tintColor.value;
        });
      });
    }

    // Auto border radius
    const autoRadius = document.getElementById('autoBorderRadius');
    if (autoRadius) {
      autoRadius.addEventListener('change', () => {
        commitSettings((s) => {
          s.autoBorderRadius = autoRadius.checked;
        });
      });
    }

    // Pin control bar always visible
    const pinBar = document.getElementById('pinControlBar');
    if (pinBar) {
      pinBar.addEventListener('change', () => {
        commitSettings((s) => {
          s.pinControlBar = pinBar.checked;
        });
      });
    }

    const tilt3dToggle = document.getElementById('tilt3d');
    if (tilt3dToggle) {
      tilt3dToggle.addEventListener('change', () => {
        commitSettings((s) => {
          s.tilt3d = tilt3dToggle.checked;
        });
      });
    }

    const iosHomeToggle = document.getElementById('iosHomeTransition');
    if (iosHomeToggle) {
      iosHomeToggle.addEventListener('change', () => {
        commitSettings((s) => {
          s.iosHomeTransition = iosHomeToggle.checked;
        });
      });
    }

    const hapticToggle = document.getElementById('hapticSounds');
    if (hapticToggle) {
      hapticToggle.addEventListener('change', () => {
        commitSettings((s) => {
          s.hapticSounds = hapticToggle.checked;
        });
      });
    }

    // Layout arrangement mode toggle & reset
    const layoutEditToggle = document.getElementById('layoutEdit');
    if (layoutEditToggle) {
      layoutEditToggle.addEventListener('change', () => {
        commitSettings((s) => {
          s.layoutEdit = layoutEditToggle.checked;
        });
      });
    }
    const resetLayoutBtn = document.getElementById('resetLayoutBtn');
    if (resetLayoutBtn) {
      resetLayoutBtn.addEventListener('click', () => {
        commitSettings((s) => {
          s.customLayout = { leftOrder: [], rightOrder: [] };
        });
      });
    }

    // Target checkboxes
    for (const key of TARGET_KEYS) {
      const cb = document.getElementById(`target_${key}`);
      if (!cb) continue;
      cb.addEventListener('change', () => {
        commitSettings((s) => {
          s.targets[key] = cb.checked;
        });
      });
    }

    // Segmented controls
    const bindSegmented = (containerId, assignFn) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      for (const btn of el.querySelectorAll('.seg-btn')) {
        btn.addEventListener('click', () => {
          commitSettings((s) => assignFn(s, btn.dataset.value));
        });
      }
    };
    bindSegmented('playButtonPosition', (s, v) => {
      s.playButtonPosition = v;
    });
    bindSegmented('centerSeekSeconds', (s, v) => {
      s.centerSeekSeconds = Number(v);
    });
    bindSegmented('rightControlsMode', (s, v) => {
      s.rightControlsMode = v;
    });
    bindSegmented('blendMode', (s, v) => {
      s.blendMode = v;
    });
    bindSegmented('blurDownscale', (s, v) => {
      s.blurDownscale = Number(v);
    });
    bindSegmented('maxDpr', (s, v) => {
      s.maxDpr = Number(v);
    });
    bindSegmented('glassStyle', (s, v) => {
      if (!liquidSupported && v === 'liquid') {
        s.glassStyle = 'blur';
      } else {
        s.glassStyle = ['liquid', 'blur', 'clear'].includes(v) ? v : (liquidSupported ? 'liquid' : 'blur');
      }
    });
  bindSegmented('renderSyncMode', (s, v) => {
      s.renderSyncMode = v === 'video' ? 'video' : 'screen';
    });

    // GitHub update check & download
    if (updateCheckBtn) {
      updateCheckBtn.addEventListener('click', () => requestUpdateCheck(true));
    }
    if (updateDownloadBtn) {
      updateDownloadBtn.addEventListener('click', () => {
        const url = (updateState && (updateState.downloadUrl || updateState.releaseUrl))
          || 'https://github.com/AleX10019/kiraglass/releases';
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, '_blank', 'noopener');
        }
      });
    }

    // Reset button (preserve current UI language)
    resetBtn.addEventListener('click', () => {
      const currentLang = settings.language;
      profilesStore.activeProfileId = null;
      saveProfilesStore();
      settings = mergeSettings({ ...DEFAULT_SETTINGS, language: currentLang });
      renderUI();
      broadcastToYouTubeTabs(settings);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.set({ [STORAGE_KEY]: settings });
      }
    });
  }

  // Bootstrap
  bindEvents();
  const finishBootstrap = () => {
    const localGpuOk = probePopupLiquidSupport();
    const finalize = (storedSup) => {
      // Nếu GPU phần cứng hiện tại đã hỗ trợ tốt (localGpuOk === true), bỏ qua cờ 'software_gpu'/'no_webgl' cũ từ lần tắt tăng tốc trước!
      const blockedByVideoUpload = Boolean(
        storedSup && storedSup.supported === false && storedSup.reason === 'video_upload_blocked'
      );
      liquidSupported = localGpuOk && !blockedByVideoUpload;
      if (localGpuOk && storedSup && storedSup.supported === false && !blockedByVideoUpload) {
        try {
          chrome.storage.local.set({
            [LIQUID_SUPPORT_KEY]: { supported: true, reason: '', updatedAt: Date.now() }
          });
        } catch (_err) { /* ignore */ }
      }
      if (!liquidSupported && settings.glassStyle === 'liquid') {
        settings.glassStyle = 'blur';
      }
      renderUI();
      checkActiveTabStatus();
      initPreview();
      requestUpdateCheck(false);
    };
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([LIQUID_SUPPORT_KEY], (lres) => {
        finalize(lres ? lres[LIQUID_SUPPORT_KEY] : null);
      });
    } else {
      finalize(null);
    }
  };

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get([STORAGE_KEY], (res) => {
      settings = mergeSettings(res ? res[STORAGE_KEY] : DEFAULT_SETTINGS);
      loadProfilesStore(finishBootstrap);
    });
    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes[LIQUID_SUPPORT_KEY]) {
          const val = changes[LIQUID_SUPPORT_KEY].newValue;
          liquidSupported = probePopupLiquidSupport() && (!val || Boolean(val.supported));
          if (!liquidSupported && settings.glassStyle === 'liquid') {
            settings.glassStyle = 'blur';
          }
          renderUI();
          return;
        }
        if (areaName !== 'sync' || !changes[STORAGE_KEY]) return;
        const incoming = mergeSettings(changes[STORAGE_KEY].newValue);
        settings = incoming;
        renderUI();
      });
    }
  } else {
    loadProfilesStore(finishBootstrap);
  }

  window.addEventListener('unload', () => {
    if (previewRaf) window.cancelAnimationFrame(previewRaf);
    if (previewRenderer) previewRenderer.dispose();
  });
})();
