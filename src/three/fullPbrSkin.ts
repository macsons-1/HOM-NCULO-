import * as THREE from 'three';
import type { ArtisticStyleMode } from '../graphics/GraphicsProfileManager';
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
  artisticStyle?: ArtisticStyleMode;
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
    artisticStyle?: ArtisticStyleMode;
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
  strength = 3.2,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d', { willReadFrequently: true });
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
    return srcData[(cy * w + cx) * 4] * 0.00392156862;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // High-definition 3x3 Sobel operator for organic tactile relief
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2.0 * r + br - (tl + 2.0 * l + bl)) * strength;
      const dY = (bl + 2.0 * b + br - (tl + 2.0 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);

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
  const hCtx = heightCanvas.getContext('2d', { willReadFrequently: true });
  const eCtx = emissiveCanvas.getContext('2d');

  if (!cCtx || !rCtx || !aCtx || !hCtx || !eCtx) {
    throw new Error('No se pudo inicializar el pipeline PBR procedural 2D.');
  }

  const baseColor = new THREE.Color(opts.primaryColor);
  const secColor = new THREE.Color(opts.secondaryColor);
  const darkBase = baseColor.clone().multiplyScalar(0.48);
  const dermisColor = baseColor.clone().lerp(new THREE.Color(opts.accentColor), 0.28);

  // Background dermal skin layer
  const bgGrad = cCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.72);
  bgGrad.addColorStop(0, `#${dermisColor.getHexString()}`);
  bgGrad.addColorStop(0.45, `#${baseColor.getHexString()}`);
  bgGrad.addColorStop(0.85, `#${baseColor.clone().lerp(secColor, 0.24).getHexString()}`);
  bgGrad.addColorStop(1, `#${darkBase.getHexString()}`);
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, size, size);

  // Base roughness: organic living tissue balances gloss and diffuse scattering
  rCtx.fillStyle = opts.surface === 'abyssal' ? 'rgb(62,62,62)' : opts.surface === 'carapace' ? 'rgb(95,95,95)' : 'rgb(112,112,112)';
  rCtx.fillRect(0, 0, size, size);

  aCtx.fillStyle = 'rgb(245,245,245)';
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = 'rgb(0,0,0)';
  eCtx.fillRect(0, 0, size, size);

  // Micro epidermal cellular stippling (pores and keratinous micro-structures)
  const poreCount = Math.floor(size * 2.8);
  for (let i = 0; i < poreCount; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = (0.5 + rand() * 1.5) * s;
    const isCavity = rand() > 0.45;

    hCtx.fillStyle = isCavity ? 'rgba(70,70,70,0.35)' : 'rgba(195,195,195,0.32)';
    hCtx.beginPath();
    hCtx.arc(px, py, pr, 0, Math.PI * 2);
    hCtx.fill();

    rCtx.fillStyle = isCavity ? 'rgba(170,170,170,0.38)' : 'rgba(40,40,40,0.28)';
    rCtx.beginPath();
    rCtx.arc(px, py, pr * 1.2, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 1. Structural anatomical pattern (scales / osteoderms / chitin plates / striations)
  if (opts.surface === 'scales' || opts.surface === 'carapace') {
    const cols = opts.surface === 'carapace' ? 9 : 15;
    const rows = opts.surface === 'carapace' ? 9 : 17;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let row = -1; row <= rows + 1; row++) {
      for (let col = -1; col <= cols + 1; col++) {
        const x = col * cellW + (row % 2) * (cellW * 0.5) + (rand() - 0.5) * cellW * 0.14;
        const y = row * cellH + (rand() - 0.5) * cellH * 0.12;
        const r = cellW * (opts.surface === 'carapace' ? 0.6 : 0.64);

        // Color border
        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 1.22);
        cCtx.strokeStyle = opts.secondaryColor;
        cCtx.globalAlpha = 0.42;
        cCtx.lineWidth = (opts.surface === 'carapace' ? 2.8 : 1.8) * s;
        cCtx.stroke();

        // 3D elevation dome
        const dome = hCtx.createRadialGradient(x - r * 0.1, y - r * 0.15, r * 0.05, x, y, r);
        dome.addColorStop(0, 'rgb(242,242,242)');
        dome.addColorStop(0.65, 'rgb(172,172,172)');
        dome.addColorStop(0.92, 'rgb(110,110,110)');
        dome.addColorStop(1, 'rgb(80,80,80)');
        hCtx.fillStyle = dome;
        hCtx.globalAlpha = opts.surface === 'carapace' ? 0.75 : 0.58;
        hCtx.beginPath();
        hCtx.arc(x, y, r * 0.92, 0, Math.PI * 2);
        hCtx.fill();

        // Occlusion in scale crevices
        aCtx.beginPath();
        aCtx.arc(x, y + 2.2 * s, r, 0, Math.PI * 1.22);
        aCtx.strokeStyle = 'rgb(85,85,85)';
        aCtx.globalAlpha = 0.54;
        aCtx.lineWidth = 2.4 * s;
        aCtx.stroke();

        // High gloss center on carapace / damp scale apex
        rCtx.beginPath();
        rCtx.arc(x - r * 0.08, y - r * 0.12, r * 0.45, 0, Math.PI * 2);
        rCtx.fillStyle = opts.surface === 'carapace' ? 'rgba(45,45,45,0.48)' : 'rgba(75,75,75,0.36)';
        rCtx.fill();
      }
    }
  } else if (opts.surface === 'stripes') {
    const bandCount = 28;
    for (let i = 0; i < bandCount; i++) {
      const bandY = (i / bandCount) * size;
      const amp = (7 + rand() * 9) * s;
      const phase = opts.seed + i * 0.42;
      for (const layer of [
        { ctx: cCtx, style: opts.secondaryColor, alpha: 0.32, lw: 4.8 * s },
        { ctx: hCtx, style: 'rgb(190,190,190)', alpha: 0.38, lw: 4.0 * s },
        { ctx: rCtx, style: 'rgb(88,88,88)', alpha: 0.32, lw: 3.8 * s },
      ]) {
        layer.ctx.beginPath();
        layer.ctx.strokeStyle = layer.style;
        layer.ctx.globalAlpha = layer.alpha;
        layer.ctx.lineWidth = layer.lw;
        for (let x = 0; x <= size; x += Math.round(10 * s)) {
          const y = bandY + Math.sin((x / size) * Math.PI * 4.5 + phase) * amp;
          if (x === 0) layer.ctx.moveTo(x, y);
          else layer.ctx.lineTo(x, y);
        }
        layer.ctx.stroke();
      }
    }
  }

  // 2. Translucent mucosa patches and cellular organelles
  const count = opts.surface === 'carapace' ? 120 : 230;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (3.5 + rand() * 15) * s;

    const grad = cCtx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, opts.secondaryColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.globalAlpha = opts.surface === 'abyssal' ? 0.35 : 0.24;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    aCtx.fillStyle = 'rgba(105,105,105,0.24)';
    aCtx.beginPath();
    aCtx.arc(x, y, r * 0.88, 0, Math.PI * 2);
    aCtx.fill();

    const hVal = Math.floor(95 + rand() * 105);
    hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    hCtx.globalAlpha = 0.26;
    hCtx.beginPath();
    hCtx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    hCtx.fill();

    // Wet, slippery micro-glands with low roughness
    const rVal = opts.surface === 'abyssal' ? Math.floor(45 + rand() * 55) : Math.floor(80 + rand() * 75);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.globalAlpha = 0.32;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.75, 0, Math.PI * 2);
    rCtx.fill();

    // Bioluminescent photophores
    if (i % 9 === 0) {
      eCtx.fillStyle = opts.accentColor;
      eCtx.globalAlpha = opts.surface === 'abyssal' ? 0.65 : 0.42;
      eCtx.beginPath();
      eCtx.arc(x, y, Math.max(1.6 * s, r * 0.25), 0, Math.PI * 2);
      eCtx.fill();

      // Halo on color map for inner glow realism
      const haloGrad = cCtx.createRadialGradient(x, y, 0.5, x, y, r * 1.8);
      haloGrad.addColorStop(0, opts.accentColor);
      haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.fillStyle = haloGrad;
      cCtx.globalAlpha = 0.35;
      cCtx.beginPath();
      cCtx.arc(x, y, r * 1.8, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  // 3. Branching bioluminescent capillary networks
  const veinCount = opts.surface === 'abyssal' ? 28 : 18;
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
    for (let seg = 0; seg < 8; seg++) {
      angle += (rand() - 0.5) * 0.9;
      const step = (9 + rand() * 17) * s;
      vx += Math.cos(angle) * step;
      vy += Math.sin(angle) * step;
      eCtx.lineTo(vx, vy);
      hCtx.lineTo(vx, vy);
      aCtx.lineTo(vx, vy);
    }
    eCtx.strokeStyle = opts.accentColor;
    eCtx.globalAlpha = opts.surface === 'abyssal' ? 0.52 : 0.34;
    eCtx.lineWidth = (1.2 + rand() * 1.4) * s;
    eCtx.stroke();

    hCtx.strokeStyle = 'rgb(195,195,195)';
    hCtx.globalAlpha = 0.32;
    hCtx.lineWidth = 1.6 * s;
    hCtx.stroke();

    aCtx.strokeStyle = 'rgb(100,100,100)';
    aCtx.globalAlpha = 0.28;
    aCtx.lineWidth = 2.0 * s;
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

  const normalMap = heightCanvasToNormalTex(heightCanvas, 3.0, maxAniso);

  if (opts.artisticStyle === 'retro_ps1') {
    for (const tex of [colorMap, roughnessMap, aoMap, emissiveMap, normalMap]) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.anisotropy = 1;
      tex.needsUpdate = true;
    }
  }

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

function artisticStyleToInt(style?: ArtisticStyleMode): number {
  if (style === 'retro_ps1') return 1;
  if (style === 'stylized_next_gen') return 2;
  return 0;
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
    uStyleMode: { value: artisticStyleToInt(opts.artisticStyle) },
    uVeinColor: { value: new THREE.Color(opts.accentColor) },
    uSssColor: { value: new THREE.Color(opts.accentColor) },
  };

  const isCarapace = opts.surface === 'carapace';
  const isAbyssal = opts.surface === 'abyssal';

  const material = new THREE.MeshPhysicalMaterial({
    map: maps.colorMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: maps.roughnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.95,
    emissiveMap: maps.emissiveMap,
    emissive: new THREE.Color(opts.accentColor),
    emissiveIntensity: 0.32,
    roughness: isCarapace ? 0.38 : isAbyssal ? 0.32 : 0.45,
    metalness: isCarapace ? 0.16 : 0.05,
    clearcoat: isCarapace ? 0.85 : isAbyssal ? 0.72 : 0.52,
    clearcoatRoughness: isCarapace ? 0.12 : 0.16,
    iridescence: isCarapace ? 0.75 : 0.48,
    iridescenceIOR: 1.46,
    iridescenceThicknessRange: [140, 520],
    sheen: 0.42,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(opts.secondaryColor),
    transmission: 0.0,
    thickness: 1.2,
  });

  material.customProgramCacheKey = () => 'homunculus-full-pbr-biological-v5';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFeedPulse = uniforms.uFeedPulse;
    shader.uniforms.uSpeakPulse = uniforms.uSpeakPulse;
    shader.uniforms.uHeartPulse = uniforms.uHeartPulse;
    shader.uniforms.uSkillFlags = uniforms.uSkillFlags;
    shader.uniforms.uBioluminescence = uniforms.uBioluminescence;
    shader.uniforms.uTranslucency = uniforms.uTranslucency;
    shader.uniforms.uMimicryFactor = uniforms.uMimicryFactor;
    shader.uniforms.uStyleMode = uniforms.uStyleMode;
    shader.uniforms.uVeinColor = uniforms.uVeinColor;
    shader.uniforms.uSssColor = uniforms.uSssColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLocalPos;
        varying vec3 vWorldNormalDir;
        varying vec3 vWorldViewDir;
        varying vec3 vWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocalPos = position;
        vec4 worldPos4 = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = worldPos4.xyz;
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
        uniform float uStyleMode;
        uniform vec3 uVeinColor;
        uniform vec3 uSssColor;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormalDir;
        varying vec3 vWorldViewDir;
        varying vec3 vWorldPos;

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
            p = p * 2.05 + vec3(11.3, 5.7, 8.1);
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
        
        // Procedural micro-vasculature pulsation
        float nVal = fbm3D(vLocalPos * 3.8 + vec3(0.0, -uTime * 0.38, uTime * 0.28));
        float microCell = fbm3D(vLocalPos * 9.2 - vec3(uTime * 0.12, 0.0, 0.0));
        float veinMask = smoothstep(0.58, 0.82, abs(nVal - 0.5) * 2.0);

        // Skill triggers
        float bioSkill = step(0.5, mod(floor(uSkillFlags + 0.1), 2.0));
        float mimicSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.5), 2.0));
        float regenSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.125), 2.0));
        float symSkill = step(0.5, mod(floor((uSkillFlags + 0.1) * 0.0625), 2.0));

        // Living rhythmic pulsation wave
        float bioWave = bioSkill * (0.5 + 0.5 * sin(uTime * 3.2 - vLocalPos.y * 4.8));
        float pulseBoost = (0.35 + uHeartPulse * 0.65 + uFeedPulse * 1.35 + uSpeakPulse * 0.75) * (0.68 + uBioluminescence * 0.68) + bioWave * 0.52;
        
        // Physically-modeled Subsurface Scattering (SSS)
        float ndotv = clamp(dot(nDir, vDir), 0.0, 1.0);
        float rimSss = pow(1.0 - ndotv, 2.6 - clamp(uTranslucency, 0.0, 0.85) * 0.85);

        // Primary key light back-scattering transmission (diffusion through thin tissues)
        vec3 keyLightDir = normalize(vec3(0.52, 0.82, 0.58));
        float wrapLight = clamp((dot(nDir, keyLightDir) + 0.55) / 1.55, 0.0, 1.0);
        float backTrans = pow(clamp(dot(-vDir, keyLightDir) + 0.38, 0.0, 1.0), 2.4) * (0.38 + uTranslucency * 0.72);

        // Dynamic organic tints: blood-oxygenation flush and bioluminescent mimicry
        vec3 warmFlush = vec3(0.85, 0.15, 0.1) * (uHeartPulse * 0.32 + uFeedPulse * 0.22);
        vec3 mimicTint = mix(uSssColor, vec3(0.2, 0.82, 0.95), 0.52 + 0.48 * sin(uTime * 2.4 + vLocalPos.z * 3.2));
        vec3 effectiveVein = mix(uVeinColor + warmFlush, vec3(0.18, 0.92, 0.62), symSkill * 0.34);

        // Living dermal illumination compositing
        vec3 sssTotal = (uSssColor + warmFlush * 0.5) * (rimSss * 0.72 + backTrans * 0.52) * 
          (0.26 + wrapLight * 0.22 + uTranslucency * 0.28 + uHeartPulse * 0.22 + uFeedPulse * 0.42 + regenSkill * 0.18);
        
        // Wet specular sheen accent along fresnel grazing angles
        vec3 wetSheen = vec3(0.8, 0.95, 1.0) * pow(rimSss, 2.2) * (0.18 + 0.22 * microCell);

        gl_FragColor.rgb += effectiveVein * veinMask * pulseBoost * 0.42;
        gl_FragColor.rgb += sssTotal;
        gl_FragColor.rgb += wetSheen;
        gl_FragColor.rgb += vec3(0.08, 0.15, 0.22) * microCell * rimSss * 0.24;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mimicTint * (0.48 + 0.52 * rimSss), clamp(mimicSkill * uMimicryFactor * 0.46, 0.0, 0.5));

        if (uStyleMode > 1.5) {
          // Stylized Next-Gen: heightened rim separation and luminous shading bands
          float stylizedRim = smoothstep(0.45, 0.85, rimSss);
          gl_FragColor.rgb += uSssColor * stylizedRim * 0.28;
        } else if (uStyleMode > 0.5 && uStyleMode < 1.5) {
          // Retro PS1: crisp stepped tonal response without changing genetic hue
          gl_FragColor.rgb = floor(gl_FragColor.rgb * 18.0 + 0.5) / 18.0;
        }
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
      artisticStyle,
    }) => {
      uniforms.uTime.value = time;
      uniforms.uFeedPulse.value = feedPulse;
      uniforms.uSpeakPulse.value = speakPulse;
      uniforms.uHeartPulse.value = heartPulse;
      uniforms.uSkillFlags.value = skillFlags;
      uniforms.uBioluminescence.value = bioluminescence;
      uniforms.uTranslucency.value = translucency;
      uniforms.uMimicryFactor.value = mimicryFactor;
      uniforms.uStyleMode.value = artisticStyleToInt(artisticStyle);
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
      const isNextCarapace = nextOpts.surface === 'carapace';
      const isNextAbyssal = nextOpts.surface === 'abyssal';
      material.clearcoat = isNextCarapace ? 0.85 : isNextAbyssal ? 0.72 : 0.52;
      material.roughness = isNextCarapace ? 0.38 : isNextAbyssal ? 0.32 : 0.45;
      material.metalness = isNextCarapace ? 0.16 : 0.05;
      if (nextOpts.artisticStyle === 'retro_ps1') {
        material.flatShading = true;
      } else {
        material.flatShading = false;
      }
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
