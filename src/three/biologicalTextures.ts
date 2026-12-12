import * as THREE from 'three';
import type {
  BioFormBlueprint,
  CreatureAttributes,
  MorphologyParams,
} from '../types/homunculus';

export interface BiologicalTextureSet {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

export type BiologicalPattern =
  | 'organic_pores'
  | 'scales'
  | 'stripes'
  | 'carapace'
  | 'abyssal';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildNormalFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  if (!srcCtx) {
    throw new Error('No se pudo leer heightCanvas para normales biológicas.');
  }
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const at = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] * (1 / 255);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 3x3 Sobel kernel for crisp anatomical relief
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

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
  tex.anisotropy = anisotropy;
  return tex;
}

export function resolveBiologicalPattern(
  morphology: MorphologyParams,
  bioForm?: BioFormBlueprint | null,
  attributes?: CreatureAttributes
): BiologicalPattern {
  const bodyPlan = bioForm?.bodyPlan;
  if (
    bioForm?.traits?.armored ||
    bodyPlan === 'armored_megafauna' ||
    bodyPlan === 'placoderm_leviathan' ||
    bodyPlan === 'cambrian_arthropod' ||
    (attributes?.resilience ?? 0) >= 36
  ) {
    return 'carapace';
  }
  if (
    bodyPlan === 'theropod_apex' ||
    bodyPlan === 'sauropod_colossus' ||
    (bioForm?.traits?.plateCount ?? 0) > 0 ||
    morphology.coreForm > 0.68
  ) {
    return 'scales';
  }
  if (
    bodyPlan === 'saber_predator' ||
    bodyPlan === 'pterosaur_soarer' ||
    (bioForm?.traits?.dorsalSail ?? 0) > 0 ||
    morphology.symmetry > 0.78
  ) {
    return 'stripes';
  }
  if (
    (morphology.emotionalValence ?? 0) < -0.2 ||
    (morphology.eldritchDepth ?? 0) > 0.78 ||
    bodyPlan === 'cephalopod_mollusk'
  ) {
    return 'abyssal';
  }
  return 'organic_pores';
}

export function createBiologicalTextures(
  seed: number,
  pattern: BiologicalPattern,
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy = 4
): BiologicalTextureSet {
  const isSmallDevice =
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768);
  // Respect Android <= 1024px limit; use 512px on mobile and 1024px on desktop
  const size = isSmallDevice ? 512 : 1024;
  const s = size / 512;
  const safeAniso = Math.max(1, Math.min(8, Math.floor(maxAnisotropy || 1)));
  const rand = mulberry32(seed);

  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = roughCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = roughCanvas.height = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  if (!cCtx || !rCtx || !bCtx) {
    throw new Error('No se pudo inicializar el contexto 2D para texturas biológicas.');
  }

  const baseColor = new THREE.Color(primaryHex);
  const secColor = new THREE.Color(secondaryHex);
  const darkCrease = baseColor.clone().multiplyScalar(0.55);
  const highlightRim = baseColor.clone().lerp(secColor, 0.35);

  // Rich base gradient across UV space so limbs/soma never look flat
  const bgGrad = cCtx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, `#${baseColor.getHexString()}`);
  bgGrad.addColorStop(0.5, `#${baseColor.clone().lerp(secColor, 0.14).getHexString()}`);
  bgGrad.addColorStop(1, `#${darkCrease.getHexString()}`);
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = pattern === 'abyssal' ? 'rgb(96, 96, 96)' : 'rgb(142, 142, 142)';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(128, 128, 128)';
  bCtx.fillRect(0, 0, size, size);

  if (pattern === 'scales' || pattern === 'carapace') {
    // Tiled keeled reptilian scales or interlocking osteoderm plates
    const cols = pattern === 'carapace' ? 12 : 20;
    const rows = pattern === 'carapace' ? 12 : 22;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let row = -1; row <= rows + 1; row++) {
      for (let col = -1; col <= cols + 1; col++) {
        const offsetX = (row % 2) * (cellW * 0.5);
        const cx = col * cellW + offsetX + (rand() - 0.5) * cellW * 0.12;
        const cy = row * cellH + (rand() - 0.5) * cellH * 0.1;
        const rad = cellW * (pattern === 'carapace' ? 0.58 : 0.62);

        // Soft ambient shadow under scale edge
        cCtx.beginPath();
        cCtx.arc(cx, cy, rad, 0, Math.PI * 1.15);
        cCtx.strokeStyle = `#${darkCrease.getHexString()}`;
        cCtx.globalAlpha = 0.55;
        cCtx.lineWidth = (pattern === 'carapace' ? 4.2 : 2.6) * s;
        cCtx.stroke();

        // Scale/plate sheen & secondary tint
        const scaleGrad = cCtx.createRadialGradient(
          cx - rad * 0.15,
          cy - rad * 0.15,
          rad * 0.1,
          cx,
          cy,
          rad
        );
        scaleGrad.addColorStop(0, `#${highlightRim.getHexString()}`);
        scaleGrad.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = scaleGrad;
        cCtx.globalAlpha = pattern === 'carapace' ? 0.36 : 0.28;
        cCtx.beginPath();
        cCtx.arc(cx, cy, rad * 0.86, 0, Math.PI * 2);
        cCtx.fill();

        // Height/bump relief (dome center + recessed seam + central keel ridge)
        const hGrad = bCtx.createRadialGradient(cx, cy - rad * 0.1, rad * 0.08, cx, cy, rad);
        hGrad.addColorStop(0, 'rgb(232, 232, 232)');
        hGrad.addColorStop(0.75, 'rgb(156, 156, 156)');
        hGrad.addColorStop(1, 'rgb(88, 88, 88)');
        bCtx.fillStyle = hGrad;
        bCtx.globalAlpha = 0.58;
        bCtx.beginPath();
        bCtx.arc(cx, cy, rad * 0.9, 0, Math.PI * 2);
        bCtx.fill();

        if (pattern === 'scales') {
          bCtx.strokeStyle = 'rgb(245, 245, 245)';
          bCtx.globalAlpha = 0.4;
          bCtx.lineWidth = 1.6 * s;
          bCtx.beginPath();
          bCtx.moveTo(cx, cy - rad * 0.55);
          bCtx.lineTo(cx, cy + rad * 0.45);
          bCtx.stroke();
        }

        // Roughness: glossy dome, matte crevices
        rCtx.strokeStyle = 'rgb(198, 198, 198)';
        rCtx.globalAlpha = 0.45;
        rCtx.lineWidth = 2.4 * s;
        rCtx.beginPath();
        rCtx.arc(cx, cy, rad * 0.92, 0, Math.PI * 1.15);
        rCtx.stroke();

        rCtx.fillStyle = pattern === 'carapace' ? 'rgb(84, 84, 84)' : 'rgb(112, 112, 112)';
        rCtx.globalAlpha = 0.32;
        rCtx.beginPath();
        rCtx.arc(cx, cy, rad * 0.6, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  } else if (pattern === 'stripes') {
    const bandCount = 34;
    for (let i = 0; i < bandCount; i++) {
      const baseY = (i / bandCount) * size;
      const amp = (8 + rand() * 14) * s;
      const thickness = (6 + rand() * 10) * s;
      const phase = rand() * Math.PI * 2;

      for (const ctxPair of [
        { ctx: cCtx, color: `#${secColor.getHexString()}`, alpha: 0.32 },
        { ctx: bCtx, color: 'rgb(176, 176, 176)', alpha: 0.38 },
        { ctx: rCtx, color: 'rgb(104, 104, 104)', alpha: 0.34 },
      ]) {
        ctxPair.ctx.beginPath();
        ctxPair.ctx.strokeStyle = ctxPair.color;
        ctxPair.ctx.globalAlpha = ctxPair.alpha;
        ctxPair.ctx.lineWidth = thickness;
        ctxPair.ctx.lineCap = 'round';
        for (let x = 0; x <= size; x += Math.round(16 * s)) {
          const y = baseY + Math.sin((x / size) * Math.PI * 4 + phase) * amp;
          if (x === 0) ctxPair.ctx.moveTo(x, y);
          else ctxPair.ctx.lineTo(x, y);
        }
        ctxPair.ctx.stroke();
      }
    }
  }

  // Multi-octave cellular dermal folds + capillary veins across all organic skins
  const cellCount = pattern === 'organic_pores' || pattern === 'abyssal' ? 320 : 140;
  for (let i = 0; i < cellCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = (5 + rand() * 22) * s;

    const grad = cCtx.createRadialGradient(x, y, 1, x, y, radius);
    grad.addColorStop(0, i % 3 === 0 ? `#${highlightRim.getHexString()}` : secondaryHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.globalAlpha = pattern === 'abyssal' ? 0.24 : 0.16;
    cCtx.beginPath();
    cCtx.arc(x, y, radius, 0, Math.PI * 2);
    cCtx.fill();

    const bVal = Math.floor(86 + rand() * 124);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.globalAlpha = 0.22;
    bCtx.beginPath();
    bCtx.arc(x, y, radius * 0.65, 0, Math.PI * 2);
    bCtx.fill();

    const rVal = pattern === 'abyssal' ? Math.floor(66 + rand() * 68) : Math.floor(108 + rand() * 90);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.globalAlpha = 0.24;
    rCtx.beginPath();
    rCtx.arc(x, y, radius * 0.7, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine branching capillary network for living sub-dermal depth
  const veinBranches = pattern === 'abyssal' ? 28 : 18;
  for (let v = 0; v < veinBranches; v++) {
    let vx = rand() * size;
    let vy = rand() * size;
    let angle = rand() * Math.PI * 2;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(vx, vy);
    bCtx.moveTo(vx, vy);
    for (let seg = 0; seg < 6; seg++) {
      angle += (rand() - 0.5) * 0.9;
      const step = (16 + rand() * 22) * s;
      vx += Math.cos(angle) * step;
      vy += Math.sin(angle) * step;
      cCtx.lineTo(vx, vy);
      bCtx.lineTo(vx, vy);
    }
    cCtx.strokeStyle = secondaryHex;
    cCtx.globalAlpha = pattern === 'abyssal' ? 0.3 : 0.18;
    cCtx.lineWidth = (1.1 + rand() * 1.3) * s;
    cCtx.stroke();

    bCtx.strokeStyle = 'rgb(168, 168, 168)';
    bCtx.globalAlpha = 0.24;
    bCtx.lineWidth = 1.4 * s;
    bCtx.stroke();
  }

  cCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(2, 2);
  colorMap.anisotropy = safeAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = safeAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = safeAniso;

  const normalMap = buildNormalFromHeightCanvas(bumpCanvas, 1.8, safeAniso);

  return {
    colorMap,
    roughnessMap,
    bumpMap,
    normalMap,
    dispose: () => {
      colorMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      normalMap.dispose();
    },
  };
}
