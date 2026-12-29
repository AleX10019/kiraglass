(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    language: 'vi',            // 'vi' | 'en' | 'ja' | 'zh' | 'ko'

    // Core Liquid Glass WebGL params
    glassStyle: 'liquid',      // 'liquid' (Liquid Glass chuẩn) | 'blur' (Blur chuẩn YouTube) | 'clear' (Trong suốt cho máy yếu)
    clearDarkness: 0.42,       // 0 .. 0.90 (Opacity / darkness of translucent pill in Clear mode)
    blurRadiusPx: 3,           // 0 .. 40 (Gaussian blur radius in CSS px)
    edgeMapStart: 0.9,         // 0 .. 1 (portion of border radius where refraction starts)
    edgeMapMaxPx: 0,           // 0 .. 120 (0 = unlimited opposite-edge raymarch cap)
    refractionStrength: 1.12,  // 0 .. 2.0 (multiplier on q mapping curve)
    edgeCurvePower: 0.25,      // 0.15 .. 1.0 (lens falloff exponent)

    // Optical & Material params
    chromaticAberration: 0,    // 0 .. 10 (px RGB dispersion near curved edge)
    specularIntensity: 0,      // 0 .. 1.0 (Fresnel / directional glass bevel highlight)
    tintColor: '#14161c',      // Hex tint color for glass readability
    tintOpacity: 0.52,         // 0 .. 0.75
    saturation: 2.2,           // 0.5 .. 2.2 (Apple-style vibrancy boost)
    brightness: 1,             // 0.6 .. 1.5
    shadowOpacity: 0,          // 0 .. 0.8 (soft drop shadow under pills)

    // Icon & Timeline Overlay Styling
    iconOpacity: 0.84,         // 0.2 .. 1.0 (opacity for icons, text & timeline)
    blendMode: 'plus-lighter', // 'plus-lighter' (Add) | 'screen' | 'normal'

    // Shape & Geometry params
    playButtonPosition: 'center', // 'center' (giữa video + tua nhanh/chậm) | 'bottom' (dưới thanh điều khiển)
    centerSeekSeconds: 10,        // 5 | 10 | 15 | 30 (giây tua cho 2 nút bên cạnh)
    autoBorderRadius: true,       // Follow YouTube pill border-radius automatically
    borderRadiusPx: 40,        // Manual border-radius when autoBorderRadius is false
    shapePaddingPx: 0.5,       // -4 .. 6 (fine-tune capsule inset/outset)
    rightControlsMode: 'split', // 'grouped' | 'split'
    pinControlBar: false,      // Keep bottom video control bar pinned & visible even when not hovering
    tilt3d: false,             // Enable 3D perspective bend/tilt across popup, morph, tooltip, & drag animations
    iosHomeTransition: true,   // iOS 27 Home Screen App Launch & Home Indicator swipe-to-home spring transition
    hapticSounds: true,        // Subtle Web Audio glass/water micro-haptic sounds for UI interactions
    hapticVolume: 0.65,        // 0 .. 1.0 (Haptic sound pack volume)
    layoutEdit: false,         // Enable pull-to-detach iPhone-style layout arrangement on player bar
    customLayout: { leftOrder: [], rightOrder: [] }, // Per-profile custom slot ordering for control bar
    subtitleScale: 1.2,        // 0.6 .. 1.8 (custom font scale for Liquid Glass subtitles)

    // Target YouTube control shapes
    targets: {
      playControls: true,      // Play/Pause, Prev, Next rounded buttons
      volume: true,            // Volume button & expanding slider pill
      time: true,              // Time display pill (0:05 / 5:31)
      chapter: true,           // Chapter title pill
      rightControls: true,     // Right controls rounded bar
      settingsPopup: true,     // Settings & Right-click context menu popups
      subtitles: true          // Subtitles / Closed Captions (CC) Liquid Glass card
    },

    // Performance & Quality
    blurDownscale: 0.5,        // 0.5 (fast) | 1.0 (ultra sharp blur)
    maxDpr: 1,                 // 1 | 1.5 | 2
    renderSyncMode: 'video'    // 'screen' (Display V-Sync) | 'video' (Video FPS V-Sync)
  };

  const PRESETS = {
    default: {
      name: 'Default',
      values: {
        glassStyle: 'liquid',
        clearDarkness: 0.42,
        blurRadiusPx: 3,
        edgeMapStart: 0.9,
        edgeMapMaxPx: 0,
        refractionStrength: 1.12,
        edgeCurvePower: 0.25,
        chromaticAberration: 0,
        specularIntensity: 0,
        tintColor: '#14161c',
        tintOpacity: 0.52,
        saturation: 2.2,
        brightness: 1,
        shadowOpacity: 0,
        iconOpacity: 0.84,
        blendMode: 'plus-lighter',
        playButtonPosition: 'center',
        centerSeekSeconds: 10,
        autoBorderRadius: true,
        borderRadiusPx: 40,
        shapePaddingPx: 0.5,
        rightControlsMode: 'split',
        pinControlBar: false,
        tilt3d: false,
        iosHomeTransition: true,
        hapticSounds: true,
        hapticVolume: 0.65,
        layoutEdit: false,
        customLayout: { leftOrder: [], rightOrder: [] },
        subtitleScale: 1.2,
        blurDownscale: 0.5,
        maxDpr: 1,
        renderSyncMode: 'video'
      }
    }
  };

  function clamp(n, min, max, fallback) {
    const v = Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  }

  function sanitizeHexColor(hex, fallback) {
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
      return hex.trim().toLowerCase();
    }
    return fallback;
  }

  function hexToRgb01(hex) {
    const clean = sanitizeHexColor(hex, '#14161c').slice(1);
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255
    ];
  }

  const VALID_LAYOUT_TOKEN = /^(play|prev|next|volume|time|chapter|rc-left|rc-right|settings|more-videos|ext:[a-zA-Z0-9_.:#-]{1,64})$/;

  function sanitizeCustomLayout(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const seen = new Set();
    const cleanList = (arr) => {
      if (!Array.isArray(arr)) return [];
      const out = [];
      for (const item of arr) {
        if (typeof item !== 'string') continue;
        const tok = item.trim();
        if (!VALID_LAYOUT_TOKEN.test(tok) || seen.has(tok)) continue;
        seen.add(tok);
        out.push(tok);
        if (out.length >= 20) break;
      }
      return out;
    };
    return {
      leftOrder: cleanList(src.leftOrder),
      rightOrder: cleanList(src.rightOrder)
    };
  }

  function hasCustomLayout(layout) {
    if (!layout || typeof layout !== 'object') return false;
    return (
      (Array.isArray(layout.leftOrder) && layout.leftOrder.length > 0) ||
      (Array.isArray(layout.rightOrder) && layout.rightOrder.length > 0)
    );
  }

  function mergeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const srcTargets = src.targets && typeof src.targets === 'object' ? src.targets : {};

    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
      language: ['vi', 'en', 'ja', 'zh', 'ko'].includes(src.language)
        ? src.language
        : DEFAULT_SETTINGS.language,
      glassStyle: ['liquid', 'blur', 'clear'].includes(src.glassStyle)
        ? src.glassStyle
        : DEFAULT_SETTINGS.glassStyle,
      clearDarkness: clamp(src.clearDarkness, 0, 0.9, DEFAULT_SETTINGS.clearDarkness),
      blurRadiusPx: clamp(src.blurRadiusPx, 0, 40, DEFAULT_SETTINGS.blurRadiusPx),
      edgeMapStart: clamp(src.edgeMapStart, 0, 1, DEFAULT_SETTINGS.edgeMapStart),
      edgeMapMaxPx: clamp(src.edgeMapMaxPx, 0, 120, DEFAULT_SETTINGS.edgeMapMaxPx),
      refractionStrength: clamp(src.refractionStrength, 0, 2, DEFAULT_SETTINGS.refractionStrength),
      edgeCurvePower: clamp(src.edgeCurvePower, 0.15, 1, DEFAULT_SETTINGS.edgeCurvePower),
      chromaticAberration: clamp(src.chromaticAberration, 0, 10, DEFAULT_SETTINGS.chromaticAberration),
      specularIntensity: clamp(src.specularIntensity, 0, 1, DEFAULT_SETTINGS.specularIntensity),
      tintColor: sanitizeHexColor(src.tintColor, DEFAULT_SETTINGS.tintColor),
      tintOpacity: clamp(src.tintOpacity, 0, 0.75, DEFAULT_SETTINGS.tintOpacity),
      saturation: clamp(src.saturation, 0.5, 2.2, DEFAULT_SETTINGS.saturation),
      brightness: clamp(src.brightness, 0.6, 1.5, DEFAULT_SETTINGS.brightness),
      shadowOpacity: clamp(src.shadowOpacity, 0, 0.8, DEFAULT_SETTINGS.shadowOpacity),
      iconOpacity: clamp(src.iconOpacity, 0.2, 1.0, DEFAULT_SETTINGS.iconOpacity),
      blendMode: ['plus-lighter', 'screen', 'normal'].includes(src.blendMode)
        ? src.blendMode
        : DEFAULT_SETTINGS.blendMode,
      playButtonPosition: ['center', 'bottom'].includes(src.playButtonPosition)
        ? src.playButtonPosition
        : DEFAULT_SETTINGS.playButtonPosition,
      centerSeekSeconds: [5, 10, 15, 30].includes(Number(src.centerSeekSeconds))
        ? Number(src.centerSeekSeconds)
        : DEFAULT_SETTINGS.centerSeekSeconds,
      autoBorderRadius: typeof src.autoBorderRadius === 'boolean' ? src.autoBorderRadius : DEFAULT_SETTINGS.autoBorderRadius,
      borderRadiusPx: clamp(src.borderRadiusPx, 0, 40, DEFAULT_SETTINGS.borderRadiusPx),
      shapePaddingPx: clamp(src.shapePaddingPx, -4, 6, DEFAULT_SETTINGS.shapePaddingPx),
      rightControlsMode: ['grouped', 'split'].includes(src.rightControlsMode)
        ? src.rightControlsMode
        : DEFAULT_SETTINGS.rightControlsMode,
      pinControlBar: typeof src.pinControlBar === 'boolean' ? src.pinControlBar : DEFAULT_SETTINGS.pinControlBar,
      tilt3d: typeof src.tilt3d === 'boolean' ? src.tilt3d : DEFAULT_SETTINGS.tilt3d,
      iosHomeTransition: typeof src.iosHomeTransition === 'boolean' ? src.iosHomeTransition : DEFAULT_SETTINGS.iosHomeTransition,
      hapticSounds: typeof src.hapticSounds === 'boolean' ? src.hapticSounds : DEFAULT_SETTINGS.hapticSounds,
      hapticVolume: clamp(src.hapticVolume, 0, 1, DEFAULT_SETTINGS.hapticVolume),
      layoutEdit: typeof src.layoutEdit === 'boolean' ? src.layoutEdit : DEFAULT_SETTINGS.layoutEdit,
      customLayout: sanitizeCustomLayout(src.customLayout),
      subtitleScale: clamp(src.subtitleScale, 0.6, 1.8, DEFAULT_SETTINGS.subtitleScale),
      targets: {
        playControls: typeof srcTargets.playControls === 'boolean' ? srcTargets.playControls : DEFAULT_SETTINGS.targets.playControls,
        volume: typeof srcTargets.volume === 'boolean' ? srcTargets.volume : DEFAULT_SETTINGS.targets.volume,
        time: typeof srcTargets.time === 'boolean' ? srcTargets.time : DEFAULT_SETTINGS.targets.time,
        chapter: typeof srcTargets.chapter === 'boolean' ? srcTargets.chapter : DEFAULT_SETTINGS.targets.chapter,
        rightControls: typeof srcTargets.rightControls === 'boolean' ? srcTargets.rightControls : DEFAULT_SETTINGS.targets.rightControls,
        settingsPopup: typeof srcTargets.settingsPopup === 'boolean' ? srcTargets.settingsPopup : DEFAULT_SETTINGS.targets.settingsPopup,
        subtitles: typeof srcTargets.subtitles === 'boolean' ? srcTargets.subtitles : DEFAULT_SETTINGS.targets.subtitles
      },
      blurDownscale: src.blurDownscale === 1 ? 1 : 0.5,
      maxDpr: clamp(src.maxDpr, 1, 2, DEFAULT_SETTINGS.maxDpr),
      renderSyncMode: src.renderSyncMode === 'video' ? 'video' : 'screen'
    };
  }

  function sanitizeProfileName(name, fallback = 'Hồ sơ mới') {
    if (typeof name !== 'string') return fallback;
    const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, 36);
    return trimmed || fallback;
  }

  function sanitizeProfilesStore(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawItems = Array.isArray(src.items) ? src.items : [];
    const seen = new Set();
    const items = [];

    for (const entry of rawItems) {
      if (!entry || typeof entry !== 'object') continue;
      const id =
        typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : `prof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        id,
        name: sanitizeProfileName(entry.name, `Hồ sơ ${items.length + 1}`),
        updatedAt: Number.isFinite(Number(entry.updatedAt)) ? Number(entry.updatedAt) : Date.now(),
        settings: mergeSettings(entry.settings)
      });
    }

    const activeProfileId =
      typeof src.activeProfileId === 'string' && seen.has(src.activeProfileId)
        ? src.activeProfileId
        : null;

    return { activeProfileId, items };
  }

  function createProfileId() {
    return `prof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  window.YTLiquidGlassConfig = {
    STORAGE_KEY: 'yt_liquid_glass_settings_v1',
    PROFILES_STORAGE_KEY: 'yt_liquid_glass_profiles_v1',
    DEFAULT_SETTINGS,
    PRESETS,
    mergeSettings,
    sanitizeCustomLayout,
    hasCustomLayout,
    hexToRgb01,
    sanitizeProfileName,
    sanitizeProfilesStore,
    createProfileId
  };
})();
