import * as THREE from 'three';
import type { BiologicalPattern } from './biologicalTextures';

export interface FullPbrSkinMaps {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface FullPbrSkinOptions {
  seed: number;
  surface: BiologicalPattern;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  maxAnisotropy?: number;
  textureSize?: 256 | 512 | 1024;
}

export interface FullPbrRig {
  material: THREE.MeshPhysicalMaterial;
  updateUniforms: (params: {
    time: number;
    feedPulse: number;
    speakPulse: number;
    heartPulse?: number;
    veinColor: string;
    sssColor: string;
    skillFlags?: number;
    bioluminescence?: number;
    translucency?: number;
    mimicryFactor?: number;
  }) => void;
  updateMaps: (opts: FullPbrSkinOptions) => void;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = (seed >>> 0) || 101;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength = 2.6,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  if (!srcCtx) {
    throw new Error('No se pudo leer el mapa de altura 2D para generar normales.');
  }
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('No se pudo crear el contexto 2D para el normalMap.');
  }
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] * (1 / 255);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 3x3 Sobel normal operator for clean anatomical relief without aliasing
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFullPbrSkinMaps(opts: FullPbrSkinOptions): FullPbrSkinMaps {
  const isSmallDevice =
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768);
  const size = Math.min(1024, Math.max(256, opts.textureSize ?? (isSmallDevice ? 512 : 1024)));
  const s = size / 256;
  const maxAniso = Math.max(1, Math.min(8, Math.floor(opts.maxAnisotropy ?? 4)));
  const rand = seededRandom(opts.seed);

  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const aoCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const emissiveCanvas = document.createElement('canvas');

  for (const c of [colorCanvas, roughCanvas, aoCanvas, heightCanvas, emissiveCanvas]) {
    c.width = c.height = size;
  }

  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aCtx = aoCanvas.getContext('2d');
  const hCtx = heightCanvas.getContext('2d');
  const eCtx = emissiveCanvas.getContext('2d');

  if (!cCtx || !rCtx || !aCtx || !hCtx || !eCtx) {
    throw new Error('No se pudo inicializar el pipeline PBR procedural 2D.');
  }

  const baseColor = new THREE.Color(opts.primaryColor);
  const secColor = new THREE.Color(opts.secondaryColor);
  const darkBase = baseColor.clone().multiplyScalar(0.58);

  const bgGrad = cCtx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, `#${baseColor.getHexString()}`);
  bgGrad.addColorStop(0.55, `#${baseColor.clone().lerp(secColor, 0.16).getHexString()}`);
  bgGrad.addColorStop(1, `#${darkBase.getHexString()}`);
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = opts.surface === 'abyssal' ? 'rgb(88,88,88)' : 'rgb(132,132,132)';
  rCtx.fillRect(0, 0, size, size);

  aCtx.fillStyle = 'rgb(240,240,240)';
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = 'rgb(0,0,0)';
  eCtx.fillRect(0, 0, size, size);

  // 1. Structural anatomical pattern (scales / osteoderms / muscle striations / dermal cellular pores)
  if (opts.surface === 'scales' || opts.surface === 'carapace') {
    const cols = opts.surface === 'carapace' ? 10 : 16;
    const rows = opts.surface === 'carapace' ? 10 : 18;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let row = -1; row <= rows + 1; row++) {
      for (let col = -1; col <= cols + 1; col++) {
        const x = col * cellW + (row % 2) * (cellW * 0.5) + (rand() - 0.5) * cellW * 0.12;
        const y = row * cellH + (rand() - 0.5) * cellH * 0.1;
        const r = cellW * (opts.surface === 'carapace' ? 0.58 : 0.62);

        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 1.15);
        cCtx.strokeStyle = opts.secondaryColor;
        cCtx.globalAlpha = 0.38;
        cCtx.lineWidth = (opts.surface === 'carapace' ? 2.6 : 1.6) * s;
        cCtx.stroke();

        const dome = hCtx.createRadialGradient(x, y - r * 0.12, r * 0.08, x, y, r);
        dome.addColorStop(0, 'rgb(236,236,236)');
        dome.addColorStop(0.75, 'rgb(165,165,165)');
        dome.addColorStop(1, 'rgb(92,92,92)');
        hCtx.fillStyle = dome;
        hCtx.globalAlpha = 0.56;
        hCtx.beginPath();
        hCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
        hCtx.fill();

        aCtx.beginPath();
        aCtx.arc(x, y + 2 * s, r, 0, Math.PI * 1.15);
        aCtx.strokeStyle = 'rgb(98,98,98)';
        aCtx.globalAlpha = 0.48;
        aCtx.lineWidth = 2.2 * s;
        aCtx.stroke();

        rCtx.beginPath();
        rCtx.arc(x, y, r, 0, Math.PI * 1.15);
        rCtx.strokeStyle = opts.surface === 'carapace' ? 'rgb(84,84,84)' : 'rgb(184,184,184)';
        rCtx.globalAlpha = 0.36;
        rCtx.lineWidth = 2 * s;
        rCtx.stroke();
      }
    }
  } else if (opts.surface === 'stripes') {
    const bandCount = 30;
    for (let i = 0; i < bandCount; i++) {
      const bandY = (i / bandCount) * size;
      const amp = (6 + rand() * 8) * s;
      const phase = opts.seed + i * 0.4;
      for (const layer of [
        { ctx: cCtx, style: opts.secondaryColor, alpha: 0.28, lw: 4.5 * s },
        { ctx: hCtx, style: 'rgb(184,184,184)', alpha: 0.35, lw: 3.8 * s },
        { ctx: rCtx, style: 'rgb(106,106,106)', alpha: 0.28, lw: 3.5 * s },
      ]) {
        layer.ctx.beginPath();
        layer.ctx.strokeStyle = layer.style;
        layer.ctx.globalAlpha = layer.alpha;
        layer.ctx.lineWidth = layer.lw;
        for (let x = 0; x <= size; x += Math.round(12 * s)) {
          const y = bandY + Math.sin((x / size) * Math.PI * 4 + phase) * amp;
          if (x === 0) layer.ctx.moveTo(x, y);
          else layer.ctx.lineTo(x, y);
        }
        layer.ctx.stroke();
      }
    }
  }

  // 2. Multi-octave organic cellular pores & translucent mucosa patches
  const count = opts.surface === 'carapace' ? 110 : 210;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (4 + rand() * 14) * s;

    const grad = cCtx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, opts.secondaryColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.globalAlpha = opts.surface === 'abyssal' ? 0.32 : 0.22;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    aCtx.fillStyle = 'rgba(118,118,118,0.22)';
    aCtx.beginPath();
    aCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    aCtx.fill();

    const hVal = Math.floor(92 + rand() * 108);
    hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    hCtx.globalAlpha = 0.24;
    hCtx.beginPath();
    hCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    hCtx.fill();

    const rVal =
      opts.surface === 'abyssal' ? Math.floor(66 + rand() * 68) : Math.floor(110 + rand() * 86);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.globalAlpha = 0.26;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    rCtx.fill();

    if (i % 12 === 0) {
      eCtx.fillStyle = opts.accentColor;
      eCtx.globalAlpha = opts.surface === 'abyssal' ? 0.5 : 0.36;
      eCtx.beginPath();
      eCtx.arc(x, y, Math.max(1.5 * s, r * 0.22), 0, Math.PI * 2);
      eCtx.fill();
    }
  }

  // 3. Branching bioluminescent vascular capillaries + micro-relief veins
  const veinCount = opts.surface === 'abyssal' ? 24 : 16;
  for (let v = 0; v < veinCount; v++) {
    let vx = rand() * size;
    let vy = rand() * size;
    let angle = rand() * Math.PI * 2;
    eCtx.beginPath();
    hCtx.beginPath();
    aCtx.beginPath();
    eCtx.moveTo(vx, vy);
    hCtx.moveTo(vx, vy);
    aCtx.moveTo(vx, vy);
    for (let seg = 0; seg < 7; seg++) {
      angle += (rand() - 0.5) * 0.85;
      const step = (10 + rand() * 16) * s;
      vx += Math.cos(angle) * step;
      vy += Math.sin(angle) * step;
      eCtx.lineTo(vx, vy);
      hCtx.lineTo(vx, vy);
      aCtx.lineTo(vx, vy);
    }
    eCtx.strokeStyle = opts.accentColor;
    eCtx.globalAlpha = opts.surface === 'abyssal' ? 0.48 : 0.32;
    eCtx.lineWidth = (1.1 + rand() * 1.2) * s;
    eCtx.stroke();

    hCtx.strokeStyle = 'rgb(186,186,186)';
    hCtx.globalAlpha = 0.28;
    hCtx.lineWidth = 1.4 * s;
    hCtx.stroke();

    aCtx.strokeStyle = 'rgb(112,112,112)';
    aCtx.globalAlpha = 0.25;
    aCtx.lineWidth = 1.8 * s;
    aCtx.stroke();
  }

  for (const ctx of [cCtx, rCtx, aCtx, hCtx, eCtx]) {
    ctx.globalAlpha = 1;
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(2, 2);
  colorMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAniso;

  const aoMap = new THREE.CanvasTexture(aoCanvas);
  aoMap.wrapS = aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.repeat.set(2, 2);
  aoMap.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(2, 2);
  emissiveMap.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalTex(heightCanvas, 2.4, maxAniso);

  return {
    colorMap,
    normalMap,
    roughnessMap,
    aoMap,
    emissiveMap,
    dispose: () => {
      colorMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
      emissiveMap.dispose();
    },
  };
}

export function createFullPbrShaderMaterial(opts: FullPbrSkinOptions): FullPbrRig {
  let maps = createFullPbrSkinMaps(opts);

  const uniforms = {
    uTime: { value: 0 },
    uFeedPulse: { value: 0 },
    uSpeakPulse: { value: 0 },
    uHeartPulse: { value: 0 },
    uSkillFlags: { value: 0 },
    uBioluminescence: { value: 0.45 },
    uTranslucency: { value: 0.45 },
    uMimicryFactor: { value: 0 },
    uVeinColor: { value: new THREE.Color(opts.accentColor) },
    uSssColor: { value: new THREE.Color(opts.accentColor) },
  };

  const material = new THREE.MeshPhysicalMaterial({
    map: maps.colorMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: maps.roughnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.9,
    emissiveMap: maps.emissiveMap,
    emissive: new THREE.Color(opts.accentColor),
    emissiveIntensity: 0.28,
    roughness: 0.48,
    metalness: 0.08,
    clearcoat: opts.surface === 'carapace' ? 0.78 : 0.48,
    clearcoatRoughness: 0.18,
    iridescence: 0.55,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: [120, 480],
    sheen: 0.35,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(opts.secondaryColor),
  });

  material.customProgramCacheKey = () => 'homunculus-full-pbr-sss-v4';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFeedPulse = uniforms.uFeedPulse;
    shader.uniforms.uSpeakPulse = uniforms.uSpeakPulse;
    shader.uniforms.uHeartPulse = uniforms.uHeartPulse;
    shader.uniforms.uSkillFlags = uniforms.uSkillFlags;
    shader.uniforms.uBioluminescence = uniforms.uBioluminescence;
    shader.uniforms.uTranslucency = uniforms.uTranslucency;
    shader.uniforms.uMimicryFactor = uniforms.uMimicryFactor;
    shader.uniforms.uVeinColor = uniforms.uVeinColor;
    shader.uniforms.uSssColor = uniforms.uSssColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLocalPos;
        varying vec3 vWorldNormalDir;
        varying vec3 vWorldViewDir;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocalPos = position;
        vec4 worldPos4 = modelMatrix * vec4(transformed, 1.0);
        vWorldNormalDir = normalize(mat3(modelMatrix) * objectNormal);
        vWorldViewDir = normalize(cameraPosition - worldPos4.xyz);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uFeedPulse;
        uniform float uSpeakPulse;
        uniform float uHeartPulse;
        uniform float uSkillFlags;
        uniform float uBioluminescence;
        uniform float uTranslucency;
        uniform float uMimicryFactor;
        uniform vec3 uVeinColor;
        uniform vec3 uSssColor;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormalDir;
        varying vec3 vWorldViewDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float noise3D(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
          float nx00 = mix(n000, n100, f.x);
          float nx10 = mix(n010, n110, f.x);
          float nx01 = mix(n001, n101, f.x);
          float nx11 = mix(n011, n111, f.x);
          float nxy0 = mix(nx00, nx10, f.y);
          float nxy1 = mix(nx01, nx11, f.y);
          return mix(nxy0, nxy1, f.z);
        }

        float fbm3D(vec3 p) {
          float sum = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 3; i++) {
            sum += amp * noise3D(p);
            p = p * 2.04 + vec3(11.3, 5.7, 8.1);
            amp *= 0.5;
          }
          return sum;
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec3 nDir = normalize(vWorldNormalDir);
        vec3 vDir = normalize(vWorldViewDir);
        float nVal = fbm3D(vLocalPos * 3.6 + vec3(0.0, -uTime * 0.42, uTime * 0.32));
        float microCell = fbm3D(vLocalPos * 8.5 - vec3(uTime * 0.15, 0.0, 0.0));
        float veinMask = smoothstep(0.60, 0.84, abs(nVal - 0.5) * 2.0);
        float bioSkill = step(0.5, mod(floor(uSkillFlags + 0.1), 2.0));
        float mimicSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.5), 2.0));
        float regenSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.125), 2.0));
        float symSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.0625), 2.0));

        float bioWave = bioSkill * (0.5 + 0.5 * sin(uTime * 3.1 - vLocalPos.y * 4.5));
        float pulseBoost = (0.32 + uHeartPulse * 0.58 + uFeedPulse * 1.25 + uSpeakPulse * 0.72) * (0.65 + uBioluminescence * 0.65) + bioWave * 0.48;
        float ndotv = clamp(dot(nDir, vDir), 0.0, 1.0);
        float rimSss = pow(1.0 - ndotv, 2.5 - clamp(uTranslucency, 0.0, 0.8) * 0.75);

        // Dual-layer wrap subsurface scattering simulating translucent living dermal tissue
        vec3 keyLightDir = normalize(vec3(0.55, 0.78, 0.62));
        float wrapLight = clamp((dot(nDir, keyLightDir) + 0.52) / 1.52, 0.0, 1.0);
        float backTrans = pow(clamp(dot(-vDir, keyLightDir) + 0.35, 0.0, 1.0), 2.2) * (0.35 + uTranslucency * 0.65);

        vec3 mimicTint = mix(uSssColor, vec3(0.18, 0.76, 0.92), 0.55 + 0.45 * sin(uTime * 2.2 + vLocalPos.z * 3.0));
        vec3 effectiveVein = mix(uVeinColor, vec3(0.16, 0.88, 0.58), symSkill * 0.32);

        gl_FragColor.rgb += effectiveVein * veinMask * pulseBoost * 0.36;
        gl_FragColor.rgb += uSssColor * (rimSss * 0.65 + backTrans * 0.45) * (0.24 + wrapLight * 0.18 + uTranslucency * 0.22 + uHeartPulse * 0.18 + uFeedPulse * 0.36 + regenSkill * 0.14);
        gl_FragColor.rgb += vec3(0.08, 0.14, 0.2) * microCell * rimSss * 0.22;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mimicTint * (0.45 + 0.55 * rimSss), clamp(mimicSkill * uMimicryFactor * 0.42, 0.0, 0.45));
        #include <dithering_fragment>`
      );
  };

  return {
    material,
    updateUniforms: ({
      time,
      feedPulse,
      speakPulse,
      heartPulse = 0,
      veinColor,
      sssColor,
      skillFlags = 0,
      bioluminescence = 0.45,
      translucency = 0.45,
      mimicryFactor = 0,
    }) => {
      uniforms.uTime.value = time;
      uniforms.uFeedPulse.value = feedPulse;
      uniforms.uSpeakPulse.value = speakPulse;
      uniforms.uHeartPulse.value = heartPulse;
      uniforms.uSkillFlags.value = skillFlags;
      uniforms.uBioluminescence.value = bioluminescence;
      uniforms.uTranslucency.value = translucency;
      uniforms.uMimicryFactor.value = mimicryFactor;
      uniforms.uVeinColor.value.set(veinColor);
      uniforms.uSssColor.value.set(sssColor);
    },
    updateMaps: (nextOpts: FullPbrSkinOptions) => {
      const nextMaps = createFullPbrSkinMaps(nextOpts);
      material.map = nextMaps.colorMap;
      material.normalMap = nextMaps.normalMap;
      material.roughnessMap = nextMaps.roughnessMap;
      material.aoMap = nextMaps.aoMap;
      material.emissiveMap = nextMaps.emissiveMap;
      material.sheenColor.set(nextOpts.secondaryColor);
      material.clearcoat = nextOpts.surface === 'carapace' ? 0.78 : 0.48;
      material.needsUpdate = true;
      maps.dispose();
      maps = nextMaps;
    },
    dispose: () => {
      material.dispose();
      maps.dispose();
    },
  };
}
