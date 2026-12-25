(() => {
  'use strict';

  const KERNEL_MAX_RADIUS = 64;
  const LINEAR_MAX_TAPS = 33; // 1 center + up to 32 hardware bilinear-paired taps (50% fewer GPU fetches!)

  // Fullscreen quad vertex shader for Pass 1 (H-blur) and Pass 2 (V-blur)
  const FULLSCREEN_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

  // Per-pill positioned quad vertex shader for Pass 3 (Compose)
  const PILL_VERT = `
attribute vec2 a_pos;
uniform vec2 u_canvasSize;
uniform vec2 u_pillTopLeft;
uniform vec2 u_pillSize;
uniform float u_padPx;
varying vec2 v_localPx;

void main() {
  vec2 uv01 = a_pos * 0.5 + 0.5;
  vec2 quadSize = u_pillSize + vec2(u_padPx * 2.0);
  vec2 localDomPx = uv01 * quadSize - vec2(u_padPx);
  vec2 canvasDomPx = u_pillTopLeft + localDomPx;

  vec2 ndc = vec2(
    (canvasDomPx.x / u_canvasSize.x) * 2.0 - 1.0,
    1.0 - (canvasDomPx.y / u_canvasSize.y) * 2.0
  );

  v_localPx = localDomPx;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

  // Pass 1: Sample live video aligned to viewport and run Horizontal Hardware-Bilinear Gaussian Blur
  const BLUR_H_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_image;
uniform vec2 u_canvasSize;
uniform vec2 u_canvasTopLeft;   // canvas viewport top-left in physical px
uniform vec2 u_videoTopLeft;    // painted video viewport top-left in physical px
uniform vec2 u_videoDrawSize;   // painted video size in physical px
uniform vec2 u_directionPx;     // step vector in physical px
uniform int u_tapCount;

#define MAX_TAPS 33
uniform float u_weights[MAX_TAPS];
uniform float u_offsets[MAX_TAPS];

vec3 sampleVideo(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec3(0.0);
  }
  return texture2D(u_image, uv).rgb;
}

void main() {
  // Convert GL v_uv (bottom-left) -> DOM (top-left)
  vec2 domUv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 localPx = domUv * u_canvasSize;

  // Map canvas pixel -> viewport pixel -> painted video UV
  vec2 viewportPx = u_canvasTopLeft + localPx;
  vec2 invVid = 1.0 / max(u_videoDrawSize, vec2(1.0));
  vec2 uv = (viewportPx - u_videoTopLeft) * invVid;
  vec2 dirUv = u_directionPx * invVid;

  vec3 res = sampleVideo(uv) * u_weights[0];

  for (int i = 1; i < MAX_TAPS; i++) {
    if (i >= u_tapCount) break;
    vec2 stepUv = dirUv * u_offsets[i];
    float w = u_weights[i];
    res += (sampleVideo(uv - stepUv) + sampleVideo(uv + stepUv)) * w;
  }

  gl_FragColor = vec4(res, 1.0);
}
`;

  // Pass 2: Vertical Hardware-Bilinear Gaussian Blur on intermediate FBO texture (supports bucketed FBO capacity)
  const BLUR_V_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_texSize;
uniform vec2 u_uvScale;
uniform vec2 u_uvMax;
uniform vec2 u_directionPx;
uniform int u_tapCount;

#define MAX_TAPS 33
uniform float u_weights[MAX_TAPS];
uniform float u_offsets[MAX_TAPS];

vec3 sampleTex(vec2 uv) {
  return texture2D(u_tex, clamp(uv, vec2(0.0), u_uvMax)).rgb;
}

void main() {
  vec2 uv = v_uv * u_uvScale;
  vec2 dirUv = u_directionPx / max(u_texSize, vec2(1.0));

  vec3 res = sampleTex(uv) * u_weights[0];

  for (int i = 1; i < MAX_TAPS; i++) {
    if (i >= u_tapCount) break;
    vec2 stepUv = dirUv * u_offsets[i];
    float w = u_weights[i];
    res += (sampleTex(uv - stepUv) + sampleTex(uv + stepUv)) * w;
  }

  gl_FragColor = vec4(res, 1.0);
}
`;

  // Pass 3: Liquid Glass SDF Refraction + Chromatic Aberration + Specular Bevel + Vibrancy + Soft Shadow
  // Directly adapted from liquid-glass-webgl-main/src/gl/shaders/liquidGlassCompose.frag.glsl
  const COMPOSE_FRAG = `
precision highp float;

varying vec2 v_localPx;

uniform sampler2D u_blurTex;
uniform vec2 u_blurUvScale;
uniform vec2 u_blurUvMax;
uniform vec2 u_canvasSize;
uniform vec2 u_pillTopLeft;
uniform vec2 u_pillSize;
uniform vec2 u_pillScale;
uniform float u_dpr;

uniform float u_edgeMapStartPx;
uniform float u_edgeMapMaxPx;
uniform float u_borderRadiusPx;
uniform float u_refractionStrength;
uniform float u_edgeCurvePower;

uniform float u_chromaticAberrationPx;
uniform float u_specularIntensity;
uniform vec3 u_tintColor;
uniform float u_tintOpacity;
uniform float u_saturation;
uniform float u_brightness;
uniform float u_shadowOpacity;
uniform float u_pillAlpha;
uniform vec2 u_pointerCanvasPx;
uniform float u_pointerActive;
uniform vec2 u_clickCanvasPx;
uniform float u_clickPulse;
uniform vec2 u_rippleCenterPx;
uniform float u_rippleRadiusPx;
uniform float u_rippleStrength;
uniform vec3 u_rippleTint;

uniform float u_morphActive;
uniform float u_morphK;
uniform vec2 u_morphCenterA;
uniform vec2 u_morphHalfA;
uniform float u_morphRadiusA;
uniform vec2 u_morphCenterB;
uniform vec2 u_morphHalfB;
uniform float u_morphRadiusB;
uniform float u_warpActive;
uniform vec4 u_warpParams; // x = shearX, y = shearY, z = taperY, w = taperX
uniform int u_glassMode; // 0 = Liquid Glass, 1 = Standard Blur, 2 = Clear (Low-end GPU fast path)
uniform float u_clearDarkness;

// Signed distance to a rounded rectangle centered at origin.
float sdRoundBox(vec2 p, vec2 halfSize, float r) {
  r = clamp(r, 0.0, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Polynomial smooth-minimum for true optical metaball liquid glass merging & splitting
float sminPoly(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 1e-4);
  return min(a, b) - h * h * k * 0.25;
}

float sdMorphUnion(vec2 fragCanvasPx) {
  float dA = sdRoundBox(fragCanvasPx - u_morphCenterA, u_morphHalfA, u_morphRadiusA);
  float dB = sdRoundBox(fragCanvasPx - u_morphCenterB, u_morphHalfB, u_morphRadiusB);
  if (u_morphK < -0.5) {
    // Omnidirectional Liquid Choker / Metaball union (chỉ dính khi kéo va chạm hoặc 2 popup đè nhau -> gộp 2 tầng thành 1!)
    return sminPoly(dA, dB, -u_morphK);
  }
  if (u_morphK > 0.5) {
    // Confine liquid meniscus strictly to the colliding contact zone (upper rim & gap),
    // keeping the bottom edge of the control bar 100% flat and undistorted during both open & close!
    float topZone = smoothstep(u_morphCenterA.y, u_morphCenterA.y - u_morphHalfA.y * 0.85, fragCanvasPx.y);
    float bTop = u_morphCenterB.y - u_morphHalfB.y;
    float aTop = u_morphCenterA.y - u_morphHalfA.y;
    float protrude = smoothstep(-2.0 * u_dpr, 10.0 * u_dpr, aTop - bTop);
    float localK = u_morphK * topZone * protrude;
    if (localK > 0.25) {
      return sminPoly(dA, dB, localK);
    }
  }
  return min(dA, dB);
}

// Organic liquid droplet warp (u_warpActive == 1: droplet shear/taper; u_warpActive == 2: exact diagonal oval stretch)
float sdWarpedRoundBox(vec2 p, vec2 halfSize, float r, vec4 wp) {
  if (u_warpActive > 1.5) {
    float c = wp.x;
    float s = wp.y;
    vec2 pr = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    pr.x /= max(0.55, wp.z);
    pr.y /= max(0.55, wp.w);
    vec2 pUn = vec2(c * pr.x - s * pr.y, s * pr.x + c * pr.y);
    return sdRoundBox(pUn, halfSize, r);
  }
  vec2 qNorm = p / max(halfSize, vec2(1.0));
  vec2 pW = p;
  pW.x -= wp.x * p.y;
  pW.y -= wp.y * p.x;
  float sxTaper = clamp(1.0 - wp.z * clamp(qNorm.y, -1.25, 1.25), 0.58, 1.52);
  float syTaper = clamp(1.0 - wp.w * clamp(qNorm.x, -1.25, 1.25), 0.58, 1.52);
  pW.x /= sxTaper;
  pW.y /= syTaper;
  return sdRoundBox(pW, halfSize, r);
}

// Exact closed-form analytic outward normal for sdRoundBox (zero finite differences!)
vec2 roundBoxOutwardNormal(vec2 p, vec2 halfSize, float r) {
  r = clamp(r, 0.0, min(halfSize.x, halfSize.y));
  vec2 inner = max(halfSize - vec2(r), vec2(0.0));
  vec2 q = abs(p) - inner;
  vec2 s = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
  if (q.x > 0.0 && q.y > 0.0) {
    float lq = length(q);
    return (lq > 1e-5) ? (s * (q / lq)) : (s * 0.70710678);
  }
  return (q.x > q.y) ? vec2(s.x, 0.0) : vec2(0.0, s.y);
}

// Exact closed-form analytic opposite-boundary exit distance along inward normal (-n)
// Replaces 22-iteration sphere-trace + bisection loop with exact ray-box + corner-circle intersection!
float roundBoxOppositeDistance(vec2 p, vec2 halfSize, float r, vec2 n) {
  r = clamp(r, 0.0, min(halfSize.x, halfSize.y));
  float d0 = sdRoundBox(p, halfSize, r);
  vec2 startP = (d0 >= 0.0) ? (p - n * (d0 + 0.5)) : p;
  vec2 d = -n;

  float tx = (abs(d.x) > 1e-5) ? (((d.x > 0.0 ? halfSize.x : -halfSize.x) - startP.x) / d.x) : 1e6;
  float ty = (abs(d.y) > 1e-5) ? (((d.y > 0.0 ? halfSize.y : -halfSize.y) - startP.y) / d.y) : 1e6;
  float tBox = max(0.0, min(tx, ty));

  if (r > 0.5) {
    vec2 inner = max(halfSize - vec2(r), vec2(0.0));
    vec2 hit = startP + d * tBox;
    if (abs(hit.x) > inner.x && abs(hit.y) > inner.y) {
      vec2 cc = vec2(hit.x < 0.0 ? -inner.x : inner.x, hit.y < 0.0 ? -inner.y : inner.y);
      vec2 oc = startP - cc;
      float proj = dot(oc, d);
      float disc = proj * proj - (dot(oc, oc) - r * r);
      if (disc >= 0.0) {
        float tCorner = -proj + sqrt(disc);
        return max(0.0, min(tBox, tCorner));
      }
    }
  }
  return tBox;
}

void main() {
  vec2 halfSize = 0.5 * u_pillSize;
  vec2 p = v_localPx - halfSize;
  vec2 fragCanvasPx = u_pillTopLeft + v_localPx;
  vec2 sc = max(u_pillScale, vec2(0.05));
  vec2 baseHalf = halfSize / sc;
  vec2 pBase = p / sc;
  float r = clamp(u_borderRadiusPx, 0.0, min(baseHalf.x, baseHalf.y));

  float sdf = 0.0;
  float shadowDist = 0.0;
  vec2 n = vec2(0.0, 1.0);
  vec2 nBase = vec2(0.0, 1.0);
  bool isMorph = u_morphActive > 0.5;
  bool isWarp = !isMorph && u_warpActive > 0.5;

  if (isMorph) {
    sdf = sdMorphUnion(fragCanvasPx);
    if (u_shadowOpacity > 0.001) {
      shadowDist = sdMorphUnion(fragCanvasPx - vec2(0.0, 1.5 * u_dpr));
    }
    float e = max(1.0, 1.25 * u_dpr);
    vec2 g = vec2(
      sdMorphUnion(fragCanvasPx + vec2(e, 0.0)) - sdMorphUnion(fragCanvasPx - vec2(e, 0.0)),
      sdMorphUnion(fragCanvasPx + vec2(0.0, e)) - sdMorphUnion(fragCanvasPx - vec2(0.0, e))
    );
    float lg = length(g);
    n = (lg > 1e-4) ? (g / lg) : vec2(0.0, 1.0);
  } else if (isWarp) {
    float rawSdf = sdWarpedRoundBox(p, halfSize, r, u_warpParams);
    float e = max(1.0, 1.25 * u_dpr);
    // 2-tap forward difference cuts per-pixel SDF evaluations in half vs 4-tap central diff!
    vec2 g = vec2(
      sdWarpedRoundBox(p + vec2(e, 0.0), halfSize, r, u_warpParams) - rawSdf,
      sdWarpedRoundBox(p + vec2(0.0, e), halfSize, r, u_warpParams) - rawSdf
    );
    float lg = length(g);
    float gradLen = max(1e-4, lg / e);
    sdf = rawSdf / gradLen;
    n = (lg > 1e-4) ? (g / lg) : vec2(0.0, 1.0);
    if (u_shadowOpacity > 0.001) {
      shadowDist = (rawSdf - g.y * (1.5 * u_dpr / e)) / gradLen;
    }
  } else {
    float sdfBase = sdRoundBox(pBase, baseHalf, r);
    nBase = roundBoxOutwardNormal(pBase, baseHalf, r);
    vec2 scaledGrad = nBase / sc;
    float gradLen = max(1e-4, length(scaledGrad));
    sdf = sdfBase / gradLen;
    n = scaledGrad / gradLen;

    // Soft drop shadow slightly offset downward (skip extra SDF evaluation completely when shadow is disabled!)
    if (u_shadowOpacity > 0.001) {
      float shadowBase = sdRoundBox((p - vec2(0.0, 1.5 * u_dpr)) / sc, baseHalf, r);
      shadowDist = shadowBase / gradLen;
    }
  }

  float shadowMask = 0.0;
  if (u_shadowOpacity > 0.001 && shadowDist > -1.0) {
    float sdPos = max(0.0, shadowDist);
    shadowMask = exp(-sdPos / max(1.0, 3.0 * u_dpr)) * (1.0 - smoothstep(4.0 * u_dpr, 9.0 * u_dpr, sdPos)) * u_shadowOpacity;
  }

  // Smooth anti-aliased pill mask
  float aa = max(0.65, 0.75 * u_dpr);
  float glassAlpha = 1.0 - smoothstep(-aa, aa, sdf);

  if (glassAlpha <= 0.001 && shadowMask <= 0.001) {
    discard;
  }

  vec3 color = vec3(0.0);
  float bodyAlpha = 1.0;

  if (glassAlpha > 0.001) {
    // Distance inside the capsule boundary
    float distIn = max(0.0, -sdf);

    // Danmaku launch combo: subtle liquid refractive wave displacement as shockwave sweeps across the glass bar
    float rippleRing = 0.0;
    vec2 rippleDisp = vec2(0.0);
    if (u_rippleStrength > 0.001) {
      vec2 fromRip = fragCanvasPx - u_rippleCenterPx;
      float rDist = length(fromRip);
      vec2 rDir = (rDist > 1e-3) ? (fromRip / rDist) : vec2(1.0, 0.0);
      float ringW = max(32.0 * u_dpr, u_rippleRadiusPx * 0.16);
      float ringDelta = (rDist - u_rippleRadiusPx) / ringW;
      rippleRing = exp(-0.5 * ringDelta * ringDelta);
      rippleDisp = rDir * (ringDelta * rippleRing * u_rippleStrength * 10.5 * u_dpr);
    }

    if (u_glassMode == 2) {
      // Mode 2: Ultra-lightweight Clear Glass (ZERO video texture fetch, ZERO blur pass, NO white border!)
      color = u_tintColor;
      bodyAlpha = clamp(u_clearDarkness, 0.0, 0.92);
    } else if (u_glassMode == 1) {
      // Mode 1: Standard Frosted Blur (YouTube-style blur, skips edge refraction & RGB dispersion)
      vec2 sampleCanvasPx = fragCanvasPx + rippleDisp * 0.45;
      vec2 sampleGlUv = vec2(
        sampleCanvasPx.x / u_canvasSize.x,
        1.0 - (sampleCanvasPx.y / u_canvasSize.y)
      );
      color = texture2D(u_blurTex, clamp(sampleGlUv * u_blurUvScale, vec2(0.0), u_blurUvMax)).rgb;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, u_saturation);
      color *= u_brightness;
      color = mix(color, u_tintColor, u_tintOpacity);
    } else {
      // Mode 0: Full Real-Time Liquid Glass (analytic lens refraction + RGB chromatic aberration)
      float startPx = max(0.001, u_edgeMapStartPx);
      float u = clamp((startPx - distIn) / startPx, 0.0, 1.0);
      float q = 0.0;
      if (u > 0.0) {
        float oneMinusU = max(1.0 - u, 0.0);
        float t = (oneMinusU > 0.0) ? (1.0 - pow(oneMinusU, u_edgeCurvePower)) : 1.0;
        q = t * t * u_refractionStrength;
      }

      // Fast path: interior pixels (q == 0) skip ray-box + corner-circle sqrt completely (bit-for-bit identical!)
      vec2 mappedCanvasDomPx = fragCanvasPx;
      if (q > 1e-5) {
        if (isMorph) {
          float dA = sdRoundBox(fragCanvasPx - u_morphCenterA, u_morphHalfA, u_morphRadiusA);
          float dB = sdRoundBox(fragCanvasPx - u_morphCenterB, u_morphHalfB, u_morphRadiusB);
          float minorA = min(u_morphHalfA.x, u_morphHalfA.y);
          float minorB = min(u_morphHalfB.x, u_morphHalfB.y);
          float blendSpan = max(12.0 * u_dpr, u_morphK);
          float localMinor = mix(minorA, minorB, smoothstep(-blendSpan, blendSpan, dA - dB));
          float maxDelta = localMinor * 1.9;
          float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
          mappedCanvasDomPx = fragCanvasPx - n * (cappedMaxDelta * q);
        } else if (isWarp) {
          float maxDelta = min(halfSize.x, halfSize.y) * 1.9;
          float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
          mappedCanvasDomPx = fragCanvasPx - n * (cappedMaxDelta * q);
        } else {
          float rawMaxDeltaBase = roundBoxOppositeDistance(pBase, baseHalf, r, nBase);
          float minorDiamBase = 2.0 * min(baseHalf.x, baseHalf.y);
          float maxDeltaBase = sminPoly(rawMaxDeltaBase, minorDiamBase, max(1.0, minorDiamBase * 0.35));
          float maxDelta = maxDeltaBase * length(nBase * sc);
          float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
          vec2 mappedP = p - n * (cappedMaxDelta * q);
          mappedCanvasDomPx = u_pillTopLeft + mappedP + halfSize;
        }
      }

      mappedCanvasDomPx += rippleDisp;

      vec2 mappedGlUv = vec2(
        mappedCanvasDomPx.x / u_canvasSize.x,
        1.0 - (mappedCanvasDomPx.y / u_canvasSize.y)
      );

      if (u_chromaticAberrationPx > 0.01) {
        float uCurve = (u > 0.0) ? pow(u, 1.35) : 0.0;
        float caMag = u_chromaticAberrationPx * (0.18 + 0.82 * uCurve);
        vec2 caUv = vec2(n.x * caMag / u_canvasSize.x, -n.y * caMag / u_canvasSize.y);
        float cr = texture2D(u_blurTex, clamp((mappedGlUv + caUv) * u_blurUvScale, vec2(0.0), u_blurUvMax)).r;
        float cg = texture2D(u_blurTex, clamp(mappedGlUv * u_blurUvScale, vec2(0.0), u_blurUvMax)).g;
        float cb = texture2D(u_blurTex, clamp((mappedGlUv - caUv) * u_blurUvScale, vec2(0.0), u_blurUvMax)).b;
        color = vec3(cr, cg, cb);
      } else {
        color = texture2D(u_blurTex, clamp(mappedGlUv * u_blurUvScale, vec2(0.0), u_blurUvMax)).rgb;
      }

      // Vibrancy (saturation + brightness)
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, u_saturation);
      color *= u_brightness;

      // Subtle glass tint for contrast over bright video scenes
      color = mix(color, u_tintColor, u_tintOpacity);
    }

    // iOS 26/27 directional Fresnel + Cursor-reactive Specular + Click Pulse catchlight
    bool needHighlight =
      (u_glassMode != 2 && u_specularIntensity > 0.001) ||
      u_pointerActive > 0.001 ||
      u_clickPulse > 0.001 ||
      (u_rippleStrength > 0.001 && rippleRing > 0.002);

    vec3 highlightAdd = vec3(0.0);

    if (needHighlight) {
      float rimWidth = max(1.1, 1.7 * u_dpr);
      float rimBand = exp(-distIn / rimWidth);
      float innerSheen = exp(-distIn / max(4.0, 9.5 * u_dpr));
      float hairline = smoothstep(max(1.5, 2.2 * u_dpr), 0.0, distIn);

      if (u_glassMode != 2 && u_specularIntensity > 0.001) {
        // Precomputed normalize(vec2(-0.48, -0.88)) saves a per-pixel sqrt
        const vec2 LIGHT_DIR = vec2(-0.4788521, -0.8778956);
        float dTop = max(0.0, dot(n, LIGHT_DIR));
        float dBot = max(0.0, dot(n, -LIGHT_DIR));
        float topSpec = (dTop > 0.0) ? pow(dTop, 1.5) : 0.0;
        float botSpec = ((dBot > 0.0) ? pow(dBot, 2.2) : 0.0) * 0.52;
        float rim = (0.16 + 0.84 * (topSpec + botSpec)) * rimBand + innerSheen * 0.12 * (0.35 + 0.65 * topSpec);
        highlightAdd += vec3(1.0) * (rim + hairline * 0.22) * u_specularIntensity;
      }

      // Cursor-reactive Fresnel catchlight gliding smoothly along the glass bevel
      float effPillMinor = isMorph
        ? (min(min(u_morphHalfA.x, u_morphHalfA.y), min(u_morphHalfB.x, u_morphHalfB.y)) * 2.0)
        : min(u_pillSize.x, u_pillSize.y);
      if (u_pointerActive > 0.001) {
        vec2 toCursor = u_pointerCanvasPx - fragCanvasPx;
        float distCursor = length(toCursor);
        vec2 cursorDir = (distCursor > 1e-3) ? (toCursor / distCursor) : vec2(0.0, -1.0);

        float cursorRadius = clamp(effPillMinor * 0.95, 38.0 * u_dpr, 84.0 * u_dpr);
        float dNorm = distCursor / cursorRadius;
        float dHot = distCursor / (cursorRadius * 0.48);
        float prox = (dNorm > 1e-4) ? exp(-pow(dNorm, 1.85)) : 1.0;
        float hot = (dHot > 1e-4) ? exp(-pow(dHot, 2.0)) : 1.0;

        float faceCur = max(0.0, dot(n, cursorDir));
        float oppCur = max(0.0, dot(n, -cursorDir));
        float facePow = (faceCur > 1e-4) ? pow(faceCur, 1.55) : 0.0;
        float oppPow = (oppCur > 1e-4) ? pow(oppCur, 2.2) : 0.0;
        float fresnelRim = (0.22 + 0.78 * facePow) * prox
                         + 0.12 * oppPow * prox;

        // Localized, delicate specular rim glint following the pointer without wide bleed
        float cursorSpec = rimBand * fresnelRim * 0.56
                         + hairline * hot * 0.42
                         + innerSheen * hot * 0.08
                         + hot * 0.025;
        float strength = 0.48 + 0.42 * u_specularIntensity;
        highlightAdd += vec3(0.95, 0.98, 1.0) * cursorSpec * strength * u_pointerActive;
      }

      // iOS 27 wide, diffused circular liquid glow centered at click / drag cursor position
      if (u_clickPulse > 0.001) {
        float distClick = length(u_clickCanvasPx - fragCanvasPx);
        float orbRadius = clamp(effPillMinor * 1.48, 58.0 * u_dpr, 142.0 * u_dpr);
        float dWide = distClick / orbRadius;
        float dMid = distClick / (orbRadius * 0.66);
        float orbWide = (dWide > 1e-4) ? exp(-pow(dWide, 1.42)) : 1.0;
        float orbMid = (dMid > 1e-4) ? exp(-pow(dMid, 1.65)) : 1.0;
        // Broad, soft glass spotlight + gentle local bevel catchlight (no harsh pinpoint dot)
        float localRim = (rimBand * 0.52 + hairline * 0.38) * orbWide;
        float localBody = orbWide * 0.23 + orbMid * 0.14;
        highlightAdd += vec3(0.96, 0.985, 1.0) * (localBody + localRim) * u_clickPulse;
      }

      // Danmaku launch shockwave light ring sweeping smoothly across the Liquid Glass control bar
      if (u_rippleStrength > 0.001 && rippleRing > 0.002) {
        float rimWave = (rimBand * 1.05 + hairline * 0.85 + innerSheen * 0.28) * rippleRing;
        float bodyWave = rippleRing * 0.28;
        highlightAdd += u_rippleTint * (bodyWave + rimWave) * u_rippleStrength;
      }
    }

    if (u_glassMode == 2) {
      float hlLuma = max(highlightAdd.r, max(highlightAdd.g, highlightAdd.b));
      bodyAlpha = clamp(bodyAlpha + hlLuma * 0.55, 0.0, 0.96);
      color = clamp(color * bodyAlpha + highlightAdd, 0.0, 1.0);
    } else {
      color = clamp(color + highlightAdd, 0.0, 1.0);
    }
  }

  // Premultiplied alpha composite: glass OVER shadow, scaled by per-pill visibility alpha
  float effGlassAlpha = glassAlpha * bodyAlpha;
  float outAlpha = effGlassAlpha + shadowMask * (1.0 - effGlassAlpha);
  vec3 premulRgb = (u_glassMode == 2) ? (color * glassAlpha) : (color * effGlassAlpha);
  gl_FragColor = vec4(premulRgb, outAlpha) * u_pillAlpha;
}
`;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to create WebGL shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(log);
    }
    return shader;
  }

  function createProgram(gl, vertSrc, fragSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);

    const program = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error(log);
    }
    return program;
  }

  function buildGaussianKernel(radiusPx) {
    const r = Math.max(0, radiusPx);
    const weights = new Float32Array(LINEAR_MAX_TAPS);
    const offsets = new Float32Array(LINEAR_MAX_TAPS);
    if (r < 0.25) {
      weights[0] = 1.0;
      offsets[0] = 0.0;
      return { radius: 1, tapCount: 1, weights, offsets };
    }

    const radius = Math.min(KERNEL_MAX_RADIUS, Math.max(1, Math.floor(r) + 1));
    const sigma = Math.max(r * 0.5, 0.001);
    const raw = new Float32Array(radius);
    let sum = 0;

    for (let i = 0; i < radius; i++) {
      const w = Math.exp(-(i * i) / (2 * sigma * sigma));
      raw[i] = w;
      sum += i === 0 ? w : 2 * w;
    }

    if (sum > 0) {
      for (let i = 0; i < radius; i++) {
        raw[i] /= sum;
      }
    }

    // Fold adjacent discrete taps (2k-1, 2k) into exact hardware-bilinear pairs (50% fewer GPU texture reads!)
    // Prune negligible outer tail pairs (< 0.0012 weight) and renormalize cleanly to 1.0 (saves ~15-20% GPU blur fetches!)
    weights[0] = raw[0];
    offsets[0] = 0.0;
    let tapCount = 1;
    let keptSum = raw[0];
    for (let i = 1; i < radius && tapCount < LINEAR_MAX_TAPS; i += 2) {
      const w1 = raw[i];
      if (i + 1 < radius) {
        const w2 = raw[i + 1];
        const wSum = w1 + w2;
        if (wSum > 0.0012) {
          weights[tapCount] = wSum;
          offsets[tapCount] = (i * w1 + (i + 1) * w2) / wSum;
          keptSum += 2 * wSum;
          tapCount += 1;
        }
      } else if (w1 > 0.0012) {
        weights[tapCount] = w1;
        offsets[tapCount] = i;
        keptSum += 2 * w1;
        tapCount += 1;
      }
    }
    if (keptSum > 0 && Math.abs(keptSum - 1) > 1e-5) {
      const invSum = 1 / keptSum;
      for (let i = 0; i < tapCount; i++) weights[i] *= invSum;
    }

    return { radius, tapCount, weights, offsets };
  }

  function createTexture(gl, unit) {
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGL texture');
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255])
    );
    return tex;
  }

  const SOFTWARE_GPU_RE = /swiftshader|llvmpipe|softpipe|lavapipe|microsoft basic render|vmware|virtualbox|angle.*swiftshader/i;

  function detectLiquidGlassSupport(gl) {
    if (!gl) return { supported: false, reason: 'no_webgl', renderer: '' };
    try {
      if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
        return { supported: false, reason: 'context_lost', renderer: '' };
      }
      let rendererName = '';
      try {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        }
      } catch (_err) { /* ignore */ }
      if (!rendererName) {
        try {
          rendererName = String(gl.getParameter(gl.RENDERER) || '');
        } catch (_err) { /* ignore */ }
      }
      if (rendererName && SOFTWARE_GPU_RE.test(rendererName)) {
        return { supported: false, reason: 'software_gpu', renderer: rendererName };
      }
      return { supported: true, reason: '', renderer: rendererName };
    } catch (_err) {
      return { supported: false, reason: 'no_webgl', renderer: '' };
    }
  }

  function createLiquidGlassRenderer(canvas) {
    const ctxOpts = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    };
    const gl = canvas.getContext('webgl2', ctxOpts) || canvas.getContext('webgl', ctxOpts);

    if (!gl) {
      throw new Error('WebGL not supported');
    }

    const blurProgramH = createProgram(gl, FULLSCREEN_VERT, BLUR_H_FRAG);
    const blurProgramV = createProgram(gl, FULLSCREEN_VERT, BLUR_V_FRAG);
    const composeProgram = createProgram(gl, PILL_VERT, COMPOSE_FRAG);

    const locH = {
      image: gl.getUniformLocation(blurProgramH, 'u_image'),
      canvasSize: gl.getUniformLocation(blurProgramH, 'u_canvasSize'),
      canvasTopLeft: gl.getUniformLocation(blurProgramH, 'u_canvasTopLeft'),
      videoTopLeft: gl.getUniformLocation(blurProgramH, 'u_videoTopLeft'),
      videoDrawSize: gl.getUniformLocation(blurProgramH, 'u_videoDrawSize'),
      dirPx: gl.getUniformLocation(blurProgramH, 'u_directionPx'),
      tapCount: gl.getUniformLocation(blurProgramH, 'u_tapCount'),
      weights: gl.getUniformLocation(blurProgramH, 'u_weights[0]'),
      offsets: gl.getUniformLocation(blurProgramH, 'u_offsets[0]')
    };

    const locV = {
      tex: gl.getUniformLocation(blurProgramV, 'u_tex'),
      texSize: gl.getUniformLocation(blurProgramV, 'u_texSize'),
      uvScale: gl.getUniformLocation(blurProgramV, 'u_uvScale'),
      uvMax: gl.getUniformLocation(blurProgramV, 'u_uvMax'),
      dirPx: gl.getUniformLocation(blurProgramV, 'u_directionPx'),
      tapCount: gl.getUniformLocation(blurProgramV, 'u_tapCount'),
      weights: gl.getUniformLocation(blurProgramV, 'u_weights[0]'),
      offsets: gl.getUniformLocation(blurProgramV, 'u_offsets[0]')
    };

    const locC = {
      blurTex: gl.getUniformLocation(composeProgram, 'u_blurTex'),
      blurUvScale: gl.getUniformLocation(composeProgram, 'u_blurUvScale'),
      blurUvMax: gl.getUniformLocation(composeProgram, 'u_blurUvMax'),
      canvasSize: gl.getUniformLocation(composeProgram, 'u_canvasSize'),
      pillTopLeft: gl.getUniformLocation(composeProgram, 'u_pillTopLeft'),
      pillSize: gl.getUniformLocation(composeProgram, 'u_pillSize'),
      pillScale: gl.getUniformLocation(composeProgram, 'u_pillScale'),
      padPx: gl.getUniformLocation(composeProgram, 'u_padPx'),
      dpr: gl.getUniformLocation(composeProgram, 'u_dpr'),
      edgeMapStartPx: gl.getUniformLocation(composeProgram, 'u_edgeMapStartPx'),
      edgeMapMaxPx: gl.getUniformLocation(composeProgram, 'u_edgeMapMaxPx'),
      borderRadiusPx: gl.getUniformLocation(composeProgram, 'u_borderRadiusPx'),
      refractionStrength: gl.getUniformLocation(composeProgram, 'u_refractionStrength'),
      edgeCurvePower: gl.getUniformLocation(composeProgram, 'u_edgeCurvePower'),
      chromaticAberrationPx: gl.getUniformLocation(composeProgram, 'u_chromaticAberrationPx'),
      specularIntensity: gl.getUniformLocation(composeProgram, 'u_specularIntensity'),
      tintColor: gl.getUniformLocation(composeProgram, 'u_tintColor'),
      tintOpacity: gl.getUniformLocation(composeProgram, 'u_tintOpacity'),
      saturation: gl.getUniformLocation(composeProgram, 'u_saturation'),
      brightness: gl.getUniformLocation(composeProgram, 'u_brightness'),
      shadowOpacity: gl.getUniformLocation(composeProgram, 'u_shadowOpacity'),
      pillAlpha: gl.getUniformLocation(composeProgram, 'u_pillAlpha'),
      pointerCanvasPx: gl.getUniformLocation(composeProgram, 'u_pointerCanvasPx'),
      pointerActive: gl.getUniformLocation(composeProgram, 'u_pointerActive'),
      clickCanvasPx: gl.getUniformLocation(composeProgram, 'u_clickCanvasPx'),
      clickPulse: gl.getUniformLocation(composeProgram, 'u_clickPulse'),
      rippleCenterPx: gl.getUniformLocation(composeProgram, 'u_rippleCenterPx'),
      rippleRadiusPx: gl.getUniformLocation(composeProgram, 'u_rippleRadiusPx'),
      rippleStrength: gl.getUniformLocation(composeProgram, 'u_rippleStrength'),
      rippleTint: gl.getUniformLocation(composeProgram, 'u_rippleTint'),
      morphActive: gl.getUniformLocation(composeProgram, 'u_morphActive'),
      morphK: gl.getUniformLocation(composeProgram, 'u_morphK'),
      morphCenterA: gl.getUniformLocation(composeProgram, 'u_morphCenterA'),
      morphHalfA: gl.getUniformLocation(composeProgram, 'u_morphHalfA'),
      morphRadiusA: gl.getUniformLocation(composeProgram, 'u_morphRadiusA'),
      morphCenterB: gl.getUniformLocation(composeProgram, 'u_morphCenterB'),
      morphHalfB: gl.getUniformLocation(composeProgram, 'u_morphHalfB'),
      morphRadiusB: gl.getUniformLocation(composeProgram, 'u_morphRadiusB'),
      warpActive: gl.getUniformLocation(composeProgram, 'u_warpActive'),
      warpParams: gl.getUniformLocation(composeProgram, 'u_warpParams'),
      glassMode: gl.getUniformLocation(composeProgram, 'u_glassMode'),
      clearDarkness: gl.getUniformLocation(composeProgram, 'u_clearDarkness')
    };

    const vbo = gl.createBuffer();
    if (!vbo) throw new Error('Failed to create vertex buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1
      ]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const imageTex = createTexture(gl, 0);
    const blurTex = createTexture(gl, 1);
    const tempTex = createTexture(gl, 2);

    const tempFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, tempFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tempTex, 0);

    const blurFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, blurFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blurTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.useProgram(blurProgramH);
    gl.uniform1i(locH.image, 0);
    gl.useProgram(blurProgramV);
    gl.uniform1i(locV.tex, 2);
    gl.useProgram(composeProgram);
    gl.uniform1i(locC.blurTex, 1);

    let lastCanvasW = 0;
    let lastCanvasH = 0;
    let lastBlurDownscale = 0;
    let blurW = 1;
    let blurH = 1;
    let fboAllocW = 0;
    let fboAllocH = 0;
    let hasSourceTexture = false;
    let lastSourceRef = null;
    let lastSourceVersion = -1;
    let lastSourceW = 0;
    let lastSourceH = 0;
    let sourceUploadToken = 0;
    let lastBlurKey = '';
    let blurValid = false;
    let lastTintHex = '';
    let cachedTintRgb = [0.08, 0.09, 0.11];

    let cachedKernelKey = -1;
    let cachedKernel = buildGaussianKernel(0);
    let lastUploadedKernelH = -1;
    let lastUploadedKernelV = -1;
    let lastComposeStyleSig = '';
    let prevClearValid = false;
    let prevClearX0 = 0;
    let prevClearY0 = 0;
    let prevClearX1 = 0;
    let prevClearY1 = 0;

    function computeScissorRegions(pills, sx, sy, ds, padCss) {
      const mX = Math.ceil(padCss * sx * ds) + 2;
      const mY = Math.ceil(padCss * sy * ds) + 2;
      const raw = [];
      for (let i = 0; i < pills.length; i++) {
        const p = pills[i];
        if (p.width * sx < 2 || p.height * sy < 2) continue;
        let minX = p.x;
        let minY = p.y;
        let maxX = p.x + p.width;
        let maxY = p.y + p.height;
        if (p.morphPartner) {
          const mp = p.morphPartner;
          const kPad = (mp.k || 0) * 0.5;
          minX = Math.min(minX, mp.x) - kPad;
          minY = Math.min(minY, mp.y) - kPad;
          maxX = Math.max(maxX, mp.x + mp.width) + kPad;
          maxY = Math.max(maxY, mp.y + mp.height) + kPad;
        }
        if (p.warp) {
          const wpPad = p.warpPad || 44;
          minX -= wpPad;
          minY -= wpPad;
          maxX += wpPad;
          maxY += wpPad;
        }
        const x0 = Math.max(0, Math.floor(minX * sx * ds - mX));
        const x1 = Math.min(blurW, Math.ceil(maxX * sx * ds + mX));
        const y0 = Math.max(0, Math.floor(blurH - maxY * sy * ds - mY));
        const y1 = Math.min(blurH, Math.ceil(blurH - minY * sy * ds + mY));
        if (x1 > x0 && y1 > y0) {
          raw.push({ x0, y0, x1, y1 });
        }
      }
      if (raw.length <= 1) return raw;
      const merged = [];
      const GAP = 12;
      for (let i = 0; i < raw.length; i++) {
        let cur = raw[i];
        let didMerge = true;
        while (didMerge) {
          didMerge = false;
          for (let j = merged.length - 1; j >= 0; j--) {
            const b = merged[j];
            if (cur.x0 <= b.x1 + GAP && cur.x1 + GAP >= b.x0 && cur.y0 <= b.y1 + GAP && cur.y1 + GAP >= b.y0) {
              cur = {
                x0: Math.min(cur.x0, b.x0),
                y0: Math.min(cur.y0, b.y0),
                x1: Math.max(cur.x1, b.x1),
                y1: Math.max(cur.y1, b.y1)
              };
              merged.splice(j, 1);
              didMerge = true;
            }
          }
        }
        merged.push(cur);
      }
      return merged;
    }

    function updateSource(source, sourceVersion = -1) {
      if (!source) return false;
      if (source instanceof HTMLVideoElement) {
        if (source.readyState < 2 || source.videoWidth <= 0 || source.videoHeight <= 0) {
          return false;
        }
      }
      // Skip redundant GPU texture upload when the exact video frame is already resident on VRAM
      if (
        sourceVersion >= 0 &&
        hasSourceTexture &&
        source === lastSourceRef &&
        sourceVersion === lastSourceVersion
      ) {
        return true;
      }
      try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, imageTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        const srcW = source.videoWidth || source.width || 0;
        const srcH = source.videoHeight || source.height || 0;
        // Zero-allocation in-place GPU texture copy when video dimensions match!
        if (hasSourceTexture && srcW > 0 && srcH > 0 && srcW === lastSourceW && srcH === lastSourceH) {
          try {
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
          } catch (_subErr) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
          }
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
          lastSourceW = srcW;
          lastSourceH = srcH;
        }
        hasSourceTexture = true;
        lastSourceRef = source;
        lastSourceVersion = sourceVersion;
        sourceUploadToken += 1;
        blurValid = false;
        return true;
      } catch (_err) {
        // Gracefully handle DRM / tainted video errors without crashing player
        return false;
      }
    }

    function releaseVideoResources() {
      if (!hasSourceTexture && fboAllocW === 0 && fboAllocH === 0) return;
      try {
        const px = new Uint8Array([0, 0, 0, 0]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, imageTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, blurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tempTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      } catch (_err) { /* ignore */ }
      hasSourceTexture = false;
      lastSourceRef = null;
      lastSourceVersion = -1;
      lastSourceW = 0;
      lastSourceH = 0;
      fboAllocW = 0;
      fboAllocH = 0;
      lastBlurDownscale = 0;
      blurValid = false;
      lastBlurKey = '';
    }

    function resize(widthCssPx, heightCssPx, dpr, blurDownscale = 0.5, skipFbo = false) {
      const w = Math.max(1, Math.round(widthCssPx * dpr));
      const h = Math.max(1, Math.round(heightCssPx * dpr));
      const ds = skipFbo ? 0 : (blurDownscale >= 0.99 ? 1.0 : (blurDownscale <= 0.3 ? 0.25 : 0.5));

      if (w === lastCanvasW && h === lastCanvasH && ds === lastBlurDownscale) {
        return;
      }

      lastCanvasW = w;
      lastCanvasH = h;
      lastBlurDownscale = ds;
      blurValid = false;
      prevClearValid = false;
      lastComposeStyleSig = '';

      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;

      if (skipFbo) {
        releaseVideoResources();
        return;
      }

      blurW = Math.max(1, Math.round(w * ds));
      blurH = Math.max(1, Math.round(h * ds));

      // Bucketed FBO texture allocation (64px steps) prevents per-pixel VRAM reallocation during morph animations
      const needW = Math.max(64, Math.ceil(blurW / 64) * 64);
      const needH = Math.max(64, Math.ceil(blurH / 64) * 64);
      const mustAlloc =
        blurW > fboAllocW ||
        blurH > fboAllocH ||
        fboAllocW > needW * 2 ||
        fboAllocH > needH * 2;

      if (mustAlloc) {
        fboAllocW = needW;
        fboAllocH = needH;

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tempTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboAllocW, fboAllocH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, blurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboAllocW, fboAllocH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
    }

    function clear() {
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      prevClearValid = false;
    }

    function render(params) {
      const s = params.settings;
      const glassMode = s && s.glassStyle === 'clear' ? 2 : (s && s.glassStyle === 'blur' ? 1 : 0);
      if (canvas.width <= 0 || canvas.height <= 0 || (glassMode !== 2 && (!hasSourceTexture || fboAllocW <= 0 || fboAllocH <= 0))) {
        clear();
        return;
      }

      const pills = params.pills;
      if (!pills || pills.length === 0) {
        clear();
        return;
      }

      const dpr = params.dpr || 1;
      const bufW = gl.drawingBufferWidth || canvas.width;
      const bufH = gl.drawingBufferHeight || canvas.height;
      const sx = bufW / Math.max(1, params.canvasRect.width || (bufW / dpr));
      const sy = bufH / Math.max(1, params.canvasRect.height || (bufH / dpr));
      const effDpr = (sx + sy) * 0.5;
      const ds = lastBlurDownscale || 0.5;
      if (s.tintColor !== lastTintHex) {
        lastTintHex = s.tintColor;
        cachedTintRgb = window.YTLiquidGlassConfig.hexToRgb01(s.tintColor);
      }
      const tintRgb = cachedTintRgb;

      const uvScaleX = fboAllocW > 0 ? (blurW / fboAllocW) : 1;
      const uvScaleY = fboAllocH > 0 ? (blurH / fboAllocH) : 1;
      const uvMaxX = fboAllocW > 0 ? Math.max(0, (blurW - 0.5) / fboAllocW) : 1;
      const uvMaxY = fboAllocH > 0 ? Math.max(0, (blurH - 0.5) / fboAllocH) : 1;

      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      // Mode 2 (Clear): SKIP Pass 1 & Pass 2 Gaussian Blur completely for maximum FPS on low-end GPUs!
      if (glassMode !== 2) {
        // Compute effective blur radius in blur-FBO texels
        const effBlurPx = s.blurRadiusPx * effDpr * ds;
        const kernelKey = Math.round(effBlurPx * 20);
        if (kernelKey !== cachedKernelKey) {
          cachedKernelKey = kernelKey;
          cachedKernel = buildGaussianKernel(effBlurPx);
        }

        const { radius: kernelRadius, tapCount, weights, offsets } = cachedKernel;
        const stepPhysicalPx = 1.0 / ds;

        // Compute tight scissored regions covering ONLY active glass pills (saves ~85-90% blur fill-rate on full-player canvas)
        const padCss = glassMode === 0 ? ((s.chromaticAberration || 0) + 14) : 3;
        const regions = computeScissorRegions(pills, sx, sy, ds, padCss);
        if (regions.length === 0) {
          clear();
          return;
        }

        let regionSig = '';
        for (let i = 0; i < regions.length; i++) {
          const rg = regions[i];
          regionSig += `${rg.x0},${rg.y0},${rg.x1},${rg.y1};`;
        }
        const blurKey =
          `${sourceUploadToken}|${bufW},${bufH},${blurW},${blurH},${fboAllocW},${fboAllocH},${ds},${kernelKey}|` +
          `${Math.round(params.canvasRect.left * 4)},${Math.round(params.canvasRect.top * 4)},` +
          `${Math.round(params.canvasRect.width * 4)},${Math.round(params.canvasRect.height * 4)},` +
          `${Math.round(params.videoRect.left * 4)},${Math.round(params.videoRect.top * 4)},` +
          `${Math.round(params.videoRect.width * 4)},${Math.round(params.videoRect.height * 4)}|${regionSig}`;

        // Skip Pass 1 & Pass 2 completely when the blurred backdrop is already cached for this exact video frame & regions!
        if (!blurValid || blurKey !== lastBlurKey) {
          const skipVPass = kernelRadius <= 1;
          gl.disable(gl.BLEND);
          gl.enable(gl.SCISSOR_TEST);

          // Pass 1 (H-blur) — scissored to active pill regions (+ vertical kernel margin for Pass 2)
          gl.bindFramebuffer(gl.FRAMEBUFFER, skipVPass ? blurFbo : tempFbo);
          gl.viewport(0, 0, blurW, blurH);
          gl.useProgram(blurProgramH);
          gl.uniform2f(locH.canvasSize, bufW, bufH);
          gl.uniform2f(locH.canvasTopLeft, params.canvasRect.left * sx, params.canvasRect.top * sy);
          gl.uniform2f(locH.videoTopLeft, params.videoRect.left * sx, params.videoRect.top * sy);
          gl.uniform2f(locH.videoDrawSize, params.videoRect.width * sx, params.videoRect.height * sy);
          gl.uniform2f(locH.dirPx, stepPhysicalPx, 0);
          if (lastUploadedKernelH !== kernelKey) {
            gl.uniform1i(locH.tapCount, tapCount);
            gl.uniform1fv(locH.weights, weights);
            gl.uniform1fv(locH.offsets, offsets);
            lastUploadedKernelH = kernelKey;
          }

          const vPad = skipVPass ? 0 : (kernelRadius + 2);
          for (let i = 0; i < regions.length; i++) {
            const rg = regions[i];
            const p1y0 = Math.max(0, rg.y0 - vPad);
            const p1y1 = Math.min(blurH, rg.y1 + vPad);
            gl.scissor(rg.x0, p1y0, rg.x1 - rg.x0, p1y1 - p1y0);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
          }

          // Pass 2 (V-blur) — scissored tightly to active pill regions
          if (!skipVPass) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, blurFbo);
            gl.viewport(0, 0, blurW, blurH);
            gl.useProgram(blurProgramV);
            gl.uniform2f(locV.texSize, fboAllocW, fboAllocH);
            gl.uniform2f(locV.uvScale, uvScaleX, uvScaleY);
            gl.uniform2f(locV.uvMax, uvMaxX, uvMaxY);
            gl.uniform2f(locV.dirPx, 0, 1);
            if (lastUploadedKernelV !== kernelKey) {
              gl.uniform1i(locV.tapCount, tapCount);
              gl.uniform1fv(locV.weights, weights);
              gl.uniform1fv(locV.offsets, offsets);
              lastUploadedKernelV = kernelKey;
            }

            for (let i = 0; i < regions.length; i++) {
              const rg = regions[i];
              gl.scissor(rg.x0, rg.y0, rg.x1 - rg.x0, rg.y1 - rg.y0);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
          }

          gl.disable(gl.SCISSOR_TEST);
          lastBlurKey = blurKey;
          blurValid = true;
        }
      }

      // Pass 3 (Compose each rounded pill with premultiplied alpha blending)
      const padPx = Math.ceil(12 * effDpr);
      let curX0 = bufW;
      let curY0 = bufH;
      let curX1 = 0;
      let curY1 = 0;
      for (let i = 0; i < pills.length; i++) {
        const p = pills[i];
        const wPx = p.width * sx;
        const hPx = p.height * sy;
        if (wPx < 2 || hPx < 2) continue;
        let x0 = p.x * sx;
        let y0 = p.y * sy;
        let x1 = x0 + wPx;
        let y1 = y0 + hPx;
        if (p.morphPartner) {
          const mp = p.morphPartner;
          const kPad = (mp.k || 0) * effDpr * 0.5;
          x0 = Math.min(x0, mp.x * sx) - kPad;
          y0 = Math.min(y0, mp.y * sy) - kPad;
          x1 = Math.max(x1, (mp.x + mp.width) * sx) + kPad;
          y1 = Math.max(y1, (mp.y + mp.height) * sy) + kPad;
        }
        const extraPad = p.warp ? Math.ceil(Math.max(12, p.warpPad || 44) * effDpr) : padPx;
        const gx0 = Math.max(0, Math.floor(x0 - extraPad - 4));
        const gx1 = Math.min(bufW, Math.ceil(x1 + extraPad + 4));
        const gy0 = Math.max(0, Math.floor(bufH - y1 - extraPad - 4));
        const gy1 = Math.min(bufH, Math.ceil(bufH - y0 + extraPad + 4));
        if (gx0 < curX0) curX0 = gx0;
        if (gy0 < curY0) curY0 = gy0;
        if (gx1 > curX1) curX1 = gx1;
        if (gy1 > curY1) curY1 = gy1;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, bufW, bufH);
      gl.clearColor(0, 0, 0, 0);
      if (prevClearValid && curX1 > curX0 && curY1 > curY0) {
        // Chỉ xóa đúng vùng bao (previous ∪ current pills) thay vì xóa toàn bộ màn hình 1440p/4K!
        const ux0 = Math.min(prevClearX0, curX0);
        const uy0 = Math.min(prevClearY0, curY0);
        const ux1 = Math.max(prevClearX1, curX1);
        const uy1 = Math.max(prevClearY1, curY1);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(ux0, uy0, ux1 - ux0, uy1 - uy0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.SCISSOR_TEST);
      } else {
        gl.disable(gl.SCISSOR_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      if (curX1 > curX0 && curY1 > curY0) {
        prevClearValid = true;
        prevClearX0 = curX0;
        prevClearY0 = curY0;
        prevClearX1 = curX1;
        prevClearY1 = curY1;
      } else {
        prevClearValid = false;
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(composeProgram);
      const clearDark = typeof s.clearDarkness === 'number' ? s.clearDarkness : 0.42;
      const composeStyleSig =
        `${glassMode}|${clearDark}|${uvScaleX}|${uvScaleY}|${uvMaxX}|${uvMaxY}|${bufW}|${bufH}|${effDpr}|${padPx}|` +
        `${s.edgeMapMaxPx}|${s.refractionStrength}|${s.edgeCurvePower}|${s.chromaticAberration}|${s.specularIntensity}|` +
        `${s.tintColor}|${s.tintOpacity}|${s.saturation}|${s.brightness}|${s.shadowOpacity}`;
      if (composeStyleSig !== lastComposeStyleSig) {
        lastComposeStyleSig = composeStyleSig;
        gl.uniform1i(locC.glassMode, glassMode);
        gl.uniform1f(locC.clearDarkness, clearDark);
        gl.uniform2f(locC.blurUvScale, uvScaleX, uvScaleY);
        gl.uniform2f(locC.blurUvMax, uvMaxX, uvMaxY);
        gl.uniform2f(locC.canvasSize, bufW, bufH);
        gl.uniform1f(locC.dpr, effDpr);
        gl.uniform1f(locC.edgeMapMaxPx, s.edgeMapMaxPx * effDpr);
        gl.uniform1f(locC.refractionStrength, s.refractionStrength);
        gl.uniform1f(locC.edgeCurvePower, s.edgeCurvePower);
        gl.uniform1f(locC.chromaticAberrationPx, s.chromaticAberration * effDpr);
        gl.uniform1f(locC.specularIntensity, s.specularIntensity);
        gl.uniform3f(locC.tintColor, tintRgb[0], tintRgb[1], tintRgb[2]);
        gl.uniform1f(locC.tintOpacity, s.tintOpacity);
        gl.uniform1f(locC.saturation, s.saturation);
        gl.uniform1f(locC.brightness, s.brightness);
        gl.uniform1f(locC.shadowOpacity, s.shadowOpacity);
        gl.uniform1f(locC.padPx, padPx);
      }

      const ptr = params.pointer;
      if (ptr && ptr.active > 0.001) {
        gl.uniform2f(
          locC.pointerCanvasPx,
          (ptr.x - params.canvasRect.left) * sx,
          (ptr.y - params.canvasRect.top) * sy
        );
        gl.uniform1f(locC.pointerActive, ptr.active);
      } else {
        gl.uniform2f(locC.pointerCanvasPx, -9999, -9999);
        gl.uniform1f(locC.pointerActive, 0.0);
      }

      const rip = params.ripple;
      if (rip && rip.strength > 0.001) {
        gl.uniform2f(
          locC.rippleCenterPx,
          (rip.x - params.canvasRect.left) * sx,
          (rip.y - params.canvasRect.top) * sy
        );
        gl.uniform1f(locC.rippleRadiusPx, rip.radius * effDpr);
        gl.uniform1f(locC.rippleStrength, rip.strength);
        const rt = rip.tint || [0.9, 0.96, 1.0];
        gl.uniform3f(locC.rippleTint, rt[0], rt[1], rt[2]);
      } else {
        gl.uniform2f(locC.rippleCenterPx, -9999, -9999);
        gl.uniform1f(locC.rippleRadiusPx, 1.0);
        gl.uniform1f(locC.rippleStrength, 0.0);
        gl.uniform3f(locC.rippleTint, 0.9, 0.96, 1.0);
      }

      let uploadedPadPx = padPx;
      for (let i = 0; i < pills.length; i++) {
        const pill = pills[i];
        const pillAlpha = Number.isFinite(pill.alpha) ? Math.max(0, Math.min(1, pill.alpha)) : 1.0;
        if (pillAlpha <= 0.002) continue;
        const wPx = pill.width * sx;
        const hPx = pill.height * sy;
        if (wPx < 2 || hPx < 2) continue;
        gl.uniform1f(locC.pillAlpha, pillAlpha);
        const needPadPx = pill.warp
          ? Math.ceil(Math.max(12, pill.warpPad || 44) * effDpr)
          : (pill.diagStretch ? Math.ceil(28 * effDpr) : padPx);
        if (needPadPx !== uploadedPadPx) {
          gl.uniform1f(locC.padPx, needPadPx);
          uploadedPadPx = needPadPx;
        }

        const mp = pill.morphPartner;
        if (mp && mp.width * sx >= 2 && mp.height * sy >= 2) {
          gl.uniform1f(locC.warpActive, 0.0);
          const rawK = Number(mp.k) || 0;
          const kPx = rawK * effDpr;
          const padK = Math.abs(kPx) * 0.45;
          const aL = pill.x * sx;
          const aT = pill.y * sy;
          const aW = wPx;
          const aH = hPx;
          const aMaxR = Math.min(aW, aH) * 0.5;
          const aR = Math.max(0, Math.min(aMaxR, (s.autoBorderRadius ? pill.borderRadius : s.borderRadiusPx) * effDpr));

          const bL = mp.x * sx;
          const bT = mp.y * sy;
          const bW = mp.width * sx;
          const bH = mp.height * sy;
          const bMaxR = Math.min(bW, bH) * 0.5;
          const bR = Math.max(0, Math.min(bMaxR, (s.autoBorderRadius ? mp.borderRadius : s.borderRadiusPx) * effDpr));

          const uL = Math.min(aL, bL) - padK;
          const uT = Math.min(aT, bT) - padK;
          const uR = Math.max(aL + aW, bL + bW) + padK;
          const uB = Math.max(aT + aH, bT + bH) + padK;
          const uW = Math.max(2, uR - uL);
          const uH = Math.max(2, uB - uT);

          const refRadiusPx = aR > 1 ? aR : aMaxR;
          const edgeMapStartPx = Math.min(refRadiusPx, s.edgeMapStart * refRadiusPx);

          gl.uniform1f(locC.morphActive, 1.0);
          gl.uniform1f(locC.morphK, kPx);
          gl.uniform2f(locC.morphCenterA, aL + aW * 0.5, aT + aH * 0.5);
          gl.uniform2f(locC.morphHalfA, aW * 0.5, aH * 0.5);
          gl.uniform1f(locC.morphRadiusA, aR);
          gl.uniform2f(locC.morphCenterB, bL + bW * 0.5, bT + bH * 0.5);
          gl.uniform2f(locC.morphHalfB, bW * 0.5, bH * 0.5);
          gl.uniform1f(locC.morphRadiusB, bR);

          gl.uniform2f(locC.pillTopLeft, uL, uT);
          gl.uniform2f(locC.pillSize, uW, uH);
          gl.uniform2f(locC.pillScale, 1.0, 1.0);
          gl.uniform1f(locC.borderRadiusPx, aR);
          gl.uniform1f(locC.edgeMapStartPx, edgeMapStartPx);
        } else {
          gl.uniform1f(locC.morphActive, 0.0);
          gl.uniform1f(locC.morphK, 0.0);
          const dp = pill.diagStretch;
          const wp = pill.warp;
          if (dp && (Math.abs(dp.sLong - 1.0) > 0.001 || Math.abs(dp.sShort - 1.0) > 0.001)) {
            gl.uniform1f(locC.warpActive, 2.0);
            gl.uniform4f(locC.warpParams, dp.cos, dp.sin, dp.sLong, dp.sShort);
          } else if (wp && (Math.abs(wp[0]) > 1e-4 || Math.abs(wp[1]) > 1e-4 || Math.abs(wp[2]) > 1e-4 || Math.abs(wp[3]) > 1e-4)) {
            gl.uniform1f(locC.warpActive, 1.0);
            gl.uniform4f(locC.warpParams, wp[0], wp[1], wp[2], wp[3]);
          } else {
            gl.uniform1f(locC.warpActive, 0.0);
          }

          const scX = pill.scaleX || 1.0;
          const scY = pill.scaleY || 1.0;
          const baseWPx = wPx / scX;
          const baseHPx = hPx / scY;
          const maxRadiusPx = Math.min(baseWPx, baseHPx) * 0.5;
          const radiusCss = Number.isFinite(pill.customRadius)
            ? pill.customRadius
            : (s.autoBorderRadius ? pill.borderRadius : s.borderRadiusPx);
          const borderRadiusPx = Math.max(0, Math.min(maxRadiusPx, radiusCss * effDpr));
          // If borderRadius is tiny (e.g., sharp corner), still allow refraction based on min half-size
          const refRadiusPx = (borderRadiusPx > 1 ? borderRadiusPx : maxRadiusPx) * Math.min(scX, scY);
          const edgeMapStartPx = Math.min(refRadiusPx, s.edgeMapStart * refRadiusPx);

          gl.uniform2f(locC.pillTopLeft, pill.x * sx, pill.y * sy);
          gl.uniform2f(locC.pillSize, wPx, hPx);
          gl.uniform2f(locC.pillScale, scX, scY);
          gl.uniform1f(locC.borderRadiusPx, borderRadiusPx);
          gl.uniform1f(locC.edgeMapStartPx, edgeMapStartPx);
        }
        const clickPulse = pill.clickPulse || 0.0;
        if (clickPulse > 0.001 && Number.isFinite(pill.clickX) && Number.isFinite(pill.clickY)) {
          gl.uniform2f(
            locC.clickCanvasPx,
            (pill.clickX - params.canvasRect.left) * sx,
            (pill.clickY - params.canvasRect.top) * sy
          );
        } else {
          gl.uniform2f(locC.clickCanvasPx, (pill.x + pill.width * 0.5) * sx, (pill.y + pill.height * 0.5) * sy);
        }
        gl.uniform1f(locC.clickPulse, clickPulse);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      if (uploadedPadPx !== padPx) {
        gl.uniform1f(locC.padPx, padPx);
      }
    }

    function dispose() {
      try {
        gl.deleteTexture(imageTex);
        gl.deleteTexture(tempTex);
        gl.deleteTexture(blurTex);
        gl.deleteFramebuffer(tempFbo);
        gl.deleteFramebuffer(blurFbo);
        gl.deleteBuffer(vbo);
        gl.deleteProgram(blurProgramH);
        gl.deleteProgram(blurProgramV);
        gl.deleteProgram(composeProgram);
      } catch (_err) {
        // Ignore errors if context already lost
      }
    }

    const supportInfo = detectLiquidGlassSupport(gl);

    return {
      updateSource,
      releaseVideoResources,
      resize,
      render,
      clear,
      dispose,
      getSupportInfo: () => supportInfo,
      isContextLost: () => gl.isContextLost()
    };
  }

  window.YTLiquidGlassRenderer = {
    createLiquidGlassRenderer,
    detectLiquidGlassSupport
  };
})();
