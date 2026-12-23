(() => {
  'use strict';

  const KERNEL_MAX_RADIUS = 64;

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

  // Pass 1: Sample live video aligned to viewport and run Horizontal Gaussian Blur
  const BLUR_H_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_image;
uniform vec2 u_canvasSize;
uniform vec2 u_canvasTopLeft;   // canvas viewport top-left in physical px
uniform vec2 u_videoTopLeft;    // painted video viewport top-left in physical px
uniform vec2 u_videoDrawSize;   // painted video size in physical px
uniform vec2 u_directionPx;     // step vector in physical px
uniform int u_radius;

#define MAX_RADIUS 64
uniform float u_kernel[MAX_RADIUS];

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
  vec2 uv = (viewportPx - u_videoTopLeft) / max(u_videoDrawSize, vec2(1.0));
  vec2 dirUv = u_directionPx / max(u_videoDrawSize, vec2(1.0));

  vec3 res = sampleVideo(uv) * u_kernel[0];
  vec2 l = uv - dirUv;
  vec2 r = uv + dirUv;

  for (int i = 1; i < MAX_RADIUS; i++) {
    if (i < u_radius) {
      float w = u_kernel[i];
      res += sampleVideo(l) * w;
      res += sampleVideo(r) * w;
    }
    l -= dirUv;
    r += dirUv;
  }

  gl_FragColor = vec4(res, 1.0);
}
`;

  // Pass 2: Vertical Gaussian Blur on intermediate FBO texture
  const BLUR_V_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_texSize;
uniform vec2 u_directionPx;
uniform int u_radius;

#define MAX_RADIUS 64
uniform float u_kernel[MAX_RADIUS];

vec3 sampleTex(vec2 uv) {
  return texture2D(u_tex, clamp(uv, 0.0, 1.0)).rgb;
}

void main() {
  vec2 uv = v_uv;
  vec2 dirUv = u_directionPx / max(u_texSize, vec2(1.0));

  vec3 res = sampleTex(uv) * u_kernel[0];
  vec2 l = uv - dirUv;
  vec2 r = uv + dirUv;

  for (int i = 1; i < MAX_RADIUS; i++) {
    if (i < u_radius) {
      float w = u_kernel[i];
      res += sampleTex(l) * w;
      res += sampleTex(r) * w;
    }
    l -= dirUv;
    r += dirUv;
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
uniform vec2 u_pointerCanvasPx;
uniform float u_pointerActive;
uniform vec2 u_clickCanvasPx;
uniform float u_clickPulse;

// Signed distance to a rounded rectangle centered at origin.
float sdRoundBox(vec2 p, vec2 halfSize, float r) {
  r = clamp(r, 0.0, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 roundBoxOutwardNormal(vec2 p, vec2 halfSize, float r) {
  float e = 1.0;
  float dx = sdRoundBox(p + vec2(e, 0.0), halfSize, r) - sdRoundBox(p - vec2(e, 0.0), halfSize, r);
  float dy = sdRoundBox(p + vec2(0.0, e), halfSize, r) - sdRoundBox(p - vec2(0.0, e), halfSize, r);
  vec2 g = vec2(dx, dy);
  float lg = length(g);
  if (lg < 1e-4) return vec2(0.0, 1.0);
  return g / lg;
}

// Distance along inward normal (-n) from p to the opposite boundary of the same rounded box.
// Constant-step sphere tracing + bisection (WebGL1-safe).
float roundBoxOppositeDistance(vec2 p, vec2 halfSize, float r, vec2 n) {
  const int STEPS = 16;
  const int REFINE = 6;

  float d0 = sdRoundBox(p, halfSize, r);
  vec2 startP = (d0 >= 0.0) ? (p - n * (d0 + 0.5)) : p;

  float t = 1.0;
  float lo = 0.0;
  float hi = 0.0;
  bool foundHi = false;

  for (int i = 0; i < STEPS; i++) {
    float d = sdRoundBox(startP - n * t, halfSize, r);
    if (!foundHi) {
      if (d > 0.0) {
        hi = t;
        foundHi = true;
      } else {
        lo = t;
        t += max(1.0, abs(d));
      }
    }
  }

  if (!foundHi) {
    hi = max(lo + 1.0, length(halfSize) * 4.0);
  }

  for (int j = 0; j < REFINE; j++) {
    float mid = 0.5 * (lo + hi);
    float d = sdRoundBox(startP - n * mid, halfSize, r);
    if (d < 0.0) lo = mid;
    else hi = mid;
  }

  return hi;
}

void main() {
  vec2 halfSize = 0.5 * u_pillSize;
  vec2 p = v_localPx - halfSize;
  vec2 sc = max(u_pillScale, vec2(0.05));
  vec2 baseHalf = halfSize / sc;
  vec2 pBase = p / sc;
  float r = clamp(u_borderRadiusPx, 0.0, min(baseHalf.x, baseHalf.y));

  float sdfBase = sdRoundBox(pBase, baseHalf, r);
  vec2 nBase = roundBoxOutwardNormal(pBase, baseHalf, r);
  vec2 scaledGrad = nBase / sc;
  float gradLen = max(1e-4, length(scaledGrad));
  float sdf = sdfBase / gradLen;

  // Soft drop shadow slightly offset downward
  float shadowBase = sdRoundBox((p - vec2(0.0, 1.5 * u_dpr)) / sc, baseHalf, r);
  float shadowDist = shadowBase / gradLen;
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

  if (glassAlpha > 0.001) {
    // Distance inside the capsule boundary
    float distIn = max(0.0, -sdf);
    float startPx = max(0.001, u_edgeMapStartPx);

    // u = 0 at refraction start, u = 1 at the very edge
    float u = clamp((startPx - distIn) / startPx, 0.0, 1.0);
    float oneMinusU = max(1.0 - u, 0.0);
    float t = (oneMinusU > 0.0) ? (1.0 - pow(oneMinusU, u_edgeCurvePower)) : 1.0;
    float q = t * t * u_refractionStrength;

    vec2 n = scaledGrad / gradLen;
    float maxDeltaBase = roundBoxOppositeDistance(pBase, baseHalf, r, nBase);
    float maxDelta = maxDeltaBase * length(nBase * sc);
    float cappedMaxDelta = (u_edgeMapMaxPx > 0.0) ? min(maxDelta, u_edgeMapMaxPx) : maxDelta;
    vec2 mappedP = p - n * (cappedMaxDelta * q);

    vec2 mappedLocalPx = mappedP + halfSize;
    vec2 mappedCanvasDomPx = u_pillTopLeft + mappedLocalPx;
    vec2 mappedGlUv = vec2(
      mappedCanvasDomPx.x / u_canvasSize.x,
      1.0 - (mappedCanvasDomPx.y / u_canvasSize.y)
    );

    if (u_chromaticAberrationPx > 0.01) {
      float uCurve = (u > 0.0) ? pow(u, 1.35) : 0.0;
      float caMag = u_chromaticAberrationPx * (0.18 + 0.82 * uCurve);
      vec2 caUv = vec2(n.x * caMag / u_canvasSize.x, -n.y * caMag / u_canvasSize.y);
      float cr = texture2D(u_blurTex, clamp(mappedGlUv + caUv, 0.0, 1.0)).r;
      float cg = texture2D(u_blurTex, clamp(mappedGlUv, 0.0, 1.0)).g;
      float cb = texture2D(u_blurTex, clamp(mappedGlUv - caUv, 0.0, 1.0)).b;
      color = vec3(cr, cg, cb);
    } else {
      color = texture2D(u_blurTex, clamp(mappedGlUv, 0.0, 1.0)).rgb;
    }

    // Vibrancy (saturation + brightness)
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luma), color, u_saturation);
    color *= u_brightness;

    // Subtle glass tint for contrast over bright video scenes
    color = mix(color, u_tintColor, u_tintOpacity);

    // iOS 26/27 directional Fresnel + Cursor-reactive Specular + Click Pulse catchlight
    float rimWidth = max(1.1, 1.7 * u_dpr);
    float rimBand = exp(-distIn / rimWidth);
    float innerSheen = exp(-distIn / max(4.0, 9.5 * u_dpr));
    float hairline = smoothstep(max(1.5, 2.2 * u_dpr), 0.0, distIn);

    if (u_specularIntensity > 0.001) {
      vec2 lightDir = normalize(vec2(-0.48, -0.88));
      float dTop = max(0.0, dot(n, lightDir));
      float dBot = max(0.0, dot(n, -lightDir));
      float topSpec = (dTop > 0.0) ? pow(dTop, 1.5) : 0.0;
      float botSpec = ((dBot > 0.0) ? pow(dBot, 2.2) : 0.0) * 0.52;
      float rim = (0.16 + 0.84 * (topSpec + botSpec)) * rimBand + innerSheen * 0.12 * (0.35 + 0.65 * topSpec);
      color += vec3(1.0) * (rim + hairline * 0.22) * u_specularIntensity;
    }

    // Cursor-reactive Fresnel catchlight gliding smoothly along the glass bevel
    if (u_pointerActive > 0.001) {
      vec2 fragCanvasPx = u_pillTopLeft + v_localPx;
      vec2 toCursor = u_pointerCanvasPx - fragCanvasPx;
      float distCursor = length(toCursor);
      vec2 cursorDir = (distCursor > 1e-3) ? (toCursor / distCursor) : vec2(0.0, -1.0);

      float pillMinor = min(u_pillSize.x, u_pillSize.y);
      float cursorRadius = clamp(pillMinor * 0.95, 38.0 * u_dpr, 84.0 * u_dpr);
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
      color += vec3(0.95, 0.98, 1.0) * cursorSpec * strength * u_pointerActive;
    }

    // iOS 27 wide, diffused circular liquid glow centered at click / drag cursor position
    if (u_clickPulse > 0.001) {
      vec2 fragCanvasPx = u_pillTopLeft + v_localPx;
      float distClick = length(u_clickCanvasPx - fragCanvasPx);
      float pillMinor = min(u_pillSize.x, u_pillSize.y);
      float orbRadius = clamp(pillMinor * 1.48, 58.0 * u_dpr, 142.0 * u_dpr);
      float dWide = distClick / orbRadius;
      float dMid = distClick / (orbRadius * 0.66);
      float orbWide = (dWide > 1e-4) ? exp(-pow(dWide, 1.42)) : 1.0;
      float orbMid = (dMid > 1e-4) ? exp(-pow(dMid, 1.65)) : 1.0;
      // Broad, soft glass spotlight + gentle local bevel catchlight (no harsh pinpoint dot)
      float localRim = (rimBand * 0.52 + hairline * 0.38) * orbWide;
      float localBody = orbWide * 0.23 + orbMid * 0.14;
      color += vec3(0.96, 0.985, 1.0) * (localBody + localRim) * u_clickPulse;
    }

    color = clamp(color, 0.0, 1.0);
  }

  // Premultiplied alpha composite: glass OVER shadow
  float outAlpha = glassAlpha + shadowMask * (1.0 - glassAlpha);
  vec3 premulRgb = color * glassAlpha;
  gl_FragColor = vec4(premulRgb, outAlpha);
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
    if (r < 0.25) {
      const kernel = new Float32Array(KERNEL_MAX_RADIUS);
      kernel[0] = 1.0;
      return { radius: 1, kernel };
    }

    const radius = Math.min(KERNEL_MAX_RADIUS, Math.max(1, Math.floor(r) + 1));
    const sigma = Math.max(r * 0.5, 0.001);
    const kernel = new Float32Array(KERNEL_MAX_RADIUS);
    let sum = 0;

    for (let i = 0; i < radius; i++) {
      const w = Math.exp(-(i * i) / (2 * sigma * sigma));
      kernel[i] = w;
      sum += i === 0 ? w : 2 * w;
    }

    if (sum > 0) {
      for (let i = 0; i < radius; i++) {
        kernel[i] /= sum;
      }
    }

    return { radius, kernel };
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

  function createLiquidGlassRenderer(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });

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
      radius: gl.getUniformLocation(blurProgramH, 'u_radius'),
      kernel: gl.getUniformLocation(blurProgramH, 'u_kernel[0]')
    };

    const locV = {
      tex: gl.getUniformLocation(blurProgramV, 'u_tex'),
      texSize: gl.getUniformLocation(blurProgramV, 'u_texSize'),
      dirPx: gl.getUniformLocation(blurProgramV, 'u_directionPx'),
      radius: gl.getUniformLocation(blurProgramV, 'u_radius'),
      kernel: gl.getUniformLocation(blurProgramV, 'u_kernel[0]')
    };

    const locC = {
      blurTex: gl.getUniformLocation(composeProgram, 'u_blurTex'),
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
      pointerCanvasPx: gl.getUniformLocation(composeProgram, 'u_pointerCanvasPx'),
      pointerActive: gl.getUniformLocation(composeProgram, 'u_pointerActive'),
      clickCanvasPx: gl.getUniformLocation(composeProgram, 'u_clickCanvasPx'),
      clickPulse: gl.getUniformLocation(composeProgram, 'u_clickPulse')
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
    let hasSourceTexture = false;

    let cachedKernelKey = -1;
    let cachedKernel = buildGaussianKernel(0);

    function updateSource(source) {
      if (!source) return false;
      if (source instanceof HTMLVideoElement) {
        if (source.readyState < 2 || source.videoWidth <= 0 || source.videoHeight <= 0) {
          return false;
        }
      }
      try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, imageTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        hasSourceTexture = true;
        return true;
      } catch (_err) {
        // Gracefully handle DRM / tainted video errors without crashing player
        return false;
      }
    }

    function resize(widthCssPx, heightCssPx, dpr, blurDownscale = 0.5) {
      const w = Math.max(1, Math.round(widthCssPx * dpr));
      const h = Math.max(1, Math.round(heightCssPx * dpr));
      const ds = blurDownscale === 1 ? 1.0 : 0.5;

      if (w === lastCanvasW && h === lastCanvasH && ds === lastBlurDownscale) {
        return;
      }

      lastCanvasW = w;
      lastCanvasH = h;
      lastBlurDownscale = ds;

      canvas.width = w;
      canvas.height = h;

      blurW = Math.max(1, Math.round(w * ds));
      blurH = Math.max(1, Math.round(h * ds));

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tempTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, blurW, blurH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, blurTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, blurW, blurH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }

    function clear() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    function render(params) {
      if (!hasSourceTexture || canvas.width <= 0 || canvas.height <= 0) {
        clear();
        return;
      }

      const pills = params.pills;
      if (!pills || pills.length === 0) {
        clear();
        return;
      }

      const dpr = params.dpr || 1;
      const ds = lastBlurDownscale || 0.5;
      const s = params.settings;
      const hexToRgb01 = window.YTLiquidGlassConfig.hexToRgb01;
      const tintRgb = hexToRgb01(s.tintColor);

      // Compute effective blur radius in blur-FBO texels
      const effBlurPx = s.blurRadiusPx * dpr * ds;
      const kernelKey = Math.round(effBlurPx * 20);
      if (kernelKey !== cachedKernelKey) {
        cachedKernelKey = kernelKey;
        cachedKernel = buildGaussianKernel(effBlurPx);
      }

      const { radius: kernelRadius, kernel } = cachedKernel;
      const stepPhysicalPx = 1.0 / ds;

      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      // Pass 1 (H-blur) — if blur radius is 0, write straight to blurFbo and skip Pass 2
      const skipVPass = kernelRadius <= 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, skipVPass ? blurFbo : tempFbo);
      gl.viewport(0, 0, blurW, blurH);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(blurProgramH);
      gl.uniform2f(locH.canvasSize, canvas.width, canvas.height);
      gl.uniform2f(locH.canvasTopLeft, params.canvasRect.left * dpr, params.canvasRect.top * dpr);
      gl.uniform2f(locH.videoTopLeft, params.videoRect.left * dpr, params.videoRect.top * dpr);
      gl.uniform2f(locH.videoDrawSize, params.videoRect.width * dpr, params.videoRect.height * dpr);
      gl.uniform2f(locH.dirPx, stepPhysicalPx, 0);
      gl.uniform1i(locH.radius, kernelRadius);
      gl.uniform1fv(locH.kernel, kernel);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Pass 2 (V-blur)
      if (!skipVPass) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, blurFbo);
        gl.viewport(0, 0, blurW, blurH);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(blurProgramV);
        gl.uniform2f(locV.texSize, blurW, blurH);
        gl.uniform2f(locV.dirPx, 0, 1);
        gl.uniform1i(locV.radius, kernelRadius);
        gl.uniform1fv(locV.kernel, kernel);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // Pass 3 (Compose each rounded pill with premultiplied alpha blending)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(composeProgram);
      gl.uniform2f(locC.canvasSize, canvas.width, canvas.height);
      gl.uniform1f(locC.dpr, dpr);
      gl.uniform1f(locC.edgeMapMaxPx, s.edgeMapMaxPx * dpr);
      gl.uniform1f(locC.refractionStrength, s.refractionStrength);
      gl.uniform1f(locC.edgeCurvePower, s.edgeCurvePower);
      gl.uniform1f(locC.chromaticAberrationPx, s.chromaticAberration * dpr);
      gl.uniform1f(locC.specularIntensity, s.specularIntensity);
      gl.uniform3f(locC.tintColor, tintRgb[0], tintRgb[1], tintRgb[2]);
      gl.uniform1f(locC.tintOpacity, s.tintOpacity);
      gl.uniform1f(locC.saturation, s.saturation);
      gl.uniform1f(locC.brightness, s.brightness);
      gl.uniform1f(locC.shadowOpacity, s.shadowOpacity);

      const ptr = params.pointer;
      if (ptr && ptr.active > 0.001) {
        gl.uniform2f(
          locC.pointerCanvasPx,
          (ptr.x - params.canvasRect.left) * dpr,
          (ptr.y - params.canvasRect.top) * dpr
        );
        gl.uniform1f(locC.pointerActive, ptr.active);
      } else {
        gl.uniform2f(locC.pointerCanvasPx, -9999, -9999);
        gl.uniform1f(locC.pointerActive, 0.0);
      }

      const padPx = Math.ceil(12 * dpr);
      gl.uniform1f(locC.padPx, padPx);

      for (let i = 0; i < pills.length; i++) {
        const pill = pills[i];
        const wPx = pill.width * dpr;
        const hPx = pill.height * dpr;
        if (wPx < 2 || hPx < 2) continue;

        const scX = pill.scaleX || 1.0;
        const scY = pill.scaleY || 1.0;
        const baseWPx = wPx / scX;
        const baseHPx = hPx / scY;
        const maxRadiusPx = Math.min(baseWPx, baseHPx) * 0.5;
        const radiusCss = s.autoBorderRadius ? pill.borderRadius : s.borderRadiusPx;
        const borderRadiusPx = Math.max(0, Math.min(maxRadiusPx, radiusCss * dpr));
        // If borderRadius is tiny (e.g., sharp corner), still allow refraction based on min half-size
        const refRadiusPx = (borderRadiusPx > 1 ? borderRadiusPx : maxRadiusPx) * Math.min(scX, scY);
        const edgeMapStartPx = Math.min(refRadiusPx, s.edgeMapStart * refRadiusPx);

        gl.uniform2f(locC.pillTopLeft, pill.x * dpr, pill.y * dpr);
        gl.uniform2f(locC.pillSize, wPx, hPx);
        gl.uniform2f(locC.pillScale, scX, scY);
        gl.uniform1f(locC.borderRadiusPx, borderRadiusPx);
        gl.uniform1f(locC.edgeMapStartPx, edgeMapStartPx);
        const clickPulse = pill.clickPulse || 0.0;
        if (clickPulse > 0.001 && Number.isFinite(pill.clickX) && Number.isFinite(pill.clickY)) {
          gl.uniform2f(
            locC.clickCanvasPx,
            (pill.clickX - params.canvasRect.left) * dpr,
            (pill.clickY - params.canvasRect.top) * dpr
          );
        } else {
          gl.uniform2f(locC.clickCanvasPx, (pill.x + pill.width * 0.5) * dpr, (pill.y + pill.height * 0.5) * dpr);
        }
        gl.uniform1f(locC.clickPulse, clickPulse);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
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

    return {
      updateSource,
      resize,
      render,
      clear,
      dispose,
      isContextLost: () => gl.isContextLost()
    };
  }

  window.YTLiquidGlassRenderer = {
    createLiquidGlassRenderer
  };
})();
