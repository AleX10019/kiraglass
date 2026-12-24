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
})();
