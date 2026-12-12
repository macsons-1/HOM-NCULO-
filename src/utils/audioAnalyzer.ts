export interface AcousticMetrics {
  durationSec: number;
  avgRms: number;
  peakDb: number;
  pauseRatio: number;
}

/**
 * Returns the best supported audio MIME type for MediaRecorder in the current browser.
 */
export function getSupportedAudioMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
    'audio/wav',
  ];
  for (const t of types) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)) {
      return t;
    }
  }
  return '';
}

/**
 * Returns the best supported video MIME type for MediaRecorder in the current browser.
 */
export function getSupportedVideoMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'video/webm';
  }
  const types = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const t of types) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)) {
      return t;
    }
  }
  return '';
}

/**
 * Computes acoustic features (duration, RMS energy, peak dB, silent pause ratio)
 * directly from a recorded audio Blob using the Web Audio API.
 */
export async function computeAcousticMetrics(blob: Blob): Promise<AcousticMetrics> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { durationSec: 0, avgRms: 0.05, peakDb: -24, pauseRatio: 0.2 };
  }

  const ctx = new AudioCtx();
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await new Promise<AudioBuffer>((resolve, reject) => {
      ctx.decodeAudioData(
        arrayBuffer,
        (buf) => resolve(buf),
        (err) => reject(err || new Error('decodeAudioData error'))
      );
    });
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const durationSec = audioBuffer.duration;

    const windowSize = Math.max(1, Math.floor(sampleRate * 0.05)); // 50ms windows
    let sumSqTotal = 0;
    let maxAbs = 0.0001;
    let silentWindows = 0;
    let totalWindows = 0;

    for (let i = 0; i < channelData.length; i += windowSize) {
      let winSq = 0;
      const end = Math.min(i + windowSize, channelData.length);
      for (let j = i; j < end; j++) {
        const s = channelData[j];
        const abs = Math.abs(s);
        if (abs > maxAbs) maxAbs = abs;
        winSq += s * s;
        sumSqTotal += s * s;
      }
      const winRms = Math.sqrt(winSq / Math.max(1, end - i));
      if (winRms < 0.015) silentWindows++;
      totalWindows++;
    }

    const avgRms = Math.sqrt(sumSqTotal / Math.max(1, channelData.length));
    const peakDb = 20 * Math.log10(maxAbs);
    const pauseRatio = totalWindows > 0 ? silentWindows / totalWindows : 0;

    return {
      durationSec,
      avgRms,
      peakDb,
      pauseRatio,
    };
  } catch {
    return { durationSec: 0, avgRms: 0.04, peakDb: -26, pauseRatio: 0.25 };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Plays a gentle, non-intrusive procedural harmonic chime via Web Audio API
 * during the Homúnculo birth or evolutionary milestone transitions.
 */
export function playGenesisResonance(frequencyBase = 220): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs = [frequencyBase, frequencyBase * 1.5, frequencyBase * 2.0];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045 / (idx + 1), now + 0.35 + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + 2.8);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 3200);
  } catch {
    // Ignore audio context restriction errors
  }
}

type CreatureSoundArchetype =
  | 'biolum_chime'
  | 'abyssal_sigh'
  | 'curious_chirp'
  | 'quantum_warble'
  | 'purr_hum'
  | 'whisper_spark';

let lastSoundArchetype: CreatureSoundArchetype | null = null;

/**
 * Generates an unscripted, non-repetitive living creature vocalization via Web Audio API.
 * Every invocation selects a different archetype, randomized pitch contour, harmonic spacing,
 * filter sweep, and vibrato rate modulated by emotional valence and ecosystem tension.
 */
export function playCreatureDistinctSound(options?: {
  valence?: number;
  tension?: number;
  volume?: number;
}): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const valence = Math.max(-1, Math.min(1, options?.valence ?? 0));
    const tension = Math.max(0, Math.min(100, options?.tension ?? 40));
    const maxVol = Math.max(0.015, Math.min(0.08, options?.volume ?? 0.048));

    const archetypes: CreatureSoundArchetype[] = [
      'biolum_chime',
      'abyssal_sigh',
      'curious_chirp',
      'quantum_warble',
      'purr_hum',
      'whisper_spark',
    ];
    const candidates = archetypes.filter((a) => a !== lastSoundArchetype);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || 'biolum_chime';
    lastSoundArchetype = chosen;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.setValueAtTime(1600 + valence * 500, now);
    masterFilter.Q.setValueAtTime(2.5 + (tension / 100) * 3.5, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, now);
    masterFilter.connect(masterGain);
    masterGain.connect(ctx.destination);

    let totalDurationMs = 1500;
    const pitchShift = 1 + valence * 0.16 + (Math.random() - 0.5) * 0.22;

    if (chosen === 'biolum_chime') {
      const ratios = [1, 1.189, 1.335, 1.498, 1.782, 2.0];
      const noteCount = 2 + Math.floor(Math.random() * 3);
      const base = (290 + Math.random() * 210) * pitchShift;
      for (let i = 0; i < noteCount; i++) {
        const start = now + i * (0.09 + Math.random() * 0.11);
        const dur = 0.45 + Math.random() * 0.45;
        const ratio = ratios[Math.floor(Math.random() * ratios.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(base * ratio, start);
        osc.frequency.exponentialRampToValueAtTime(base * ratio * (0.98 + Math.random() * 0.06), start + dur);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(maxVol * (0.9 - i * 0.12), start + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(g);
        g.connect(masterFilter);
        osc.start(start);
        osc.stop(start + dur + 0.05);
      }
      totalDurationMs = 1600;
    } else if (chosen === 'abyssal_sigh') {
      const fStart = (85 + Math.random() * 48) * pitchShift;
      const fPeak = fStart * (1.15 + Math.random() * 0.25);
      const fEnd = fStart * (0.68 + Math.random() * 0.14);
      const dur = 0.9 + Math.random() * 0.55;
      masterFilter.type = 'bandpass';
      masterFilter.frequency.setValueAtTime(220, now);
      masterFilter.frequency.exponentialRampToValueAtTime(520 + Math.random() * 220, now + dur * 0.45);
      masterFilter.frequency.exponentialRampToValueAtTime(160, now + dur);

      [1, 1.5].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(fStart * mult, now);
        osc.frequency.exponentialRampToValueAtTime(fPeak * mult, now + dur * 0.35);
        osc.frequency.exponentialRampToValueAtTime(fEnd * mult, now + dur);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(maxVol * (idx === 0 ? 0.65 : 0.45), now + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(masterFilter);
        osc.start(now);
        osc.stop(now + dur + 0.06);
      });
      totalDurationMs = Math.ceil((dur + 0.25) * 1000);
    } else if (chosen === 'curious_chirp') {
      const syllables = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < syllables; i++) {
        const start = now + i * (0.14 + Math.random() * 0.09);
        const dur = 0.11 + Math.random() * 0.08;
        const f0 = (340 + Math.random() * 260) * pitchShift;
        const up = Math.random() > 0.35 ? 1.38 + Math.random() * 0.35 : 0.72 + Math.random() * 0.15;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, start);
        osc.frequency.exponentialRampToValueAtTime(f0 * up, start + dur);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(maxVol * 0.85, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(g);
        g.connect(masterFilter);
        osc.start(start);
        osc.stop(start + dur + 0.04);
      }
      totalDurationMs = 1100;
    } else if (chosen === 'quantum_warble') {
      const dur = 0.65 + Math.random() * 0.45;
      const carrierFreq = (195 + Math.random() * 140) * pitchShift;
      const carrier = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const g = ctx.createGain();

      carrier.type = Math.random() > 0.5 ? 'triangle' : 'sine';
      carrier.frequency.setValueAtTime(carrierFreq, now);
      carrier.frequency.exponentialRampToValueAtTime(
        carrierFreq * (0.85 + Math.random() * 0.35),
        now + dur
      );

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(5 + Math.random() * 9, now);
      lfoGain.gain.setValueAtTime(14 + Math.random() * 26, now);

      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(maxVol * 0.8, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      carrier.connect(g);
      g.connect(masterFilter);
      lfo.start(now);
      carrier.start(now);
      lfo.stop(now + dur + 0.05);
      carrier.stop(now + dur + 0.05);
      totalDurationMs = Math.ceil((dur + 0.25) * 1000);
    } else if (chosen === 'purr_hum') {
      const dur = 0.75 + Math.random() * 0.5;
      const base = (92 + Math.random() * 44) * pitchShift;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(base, now);
      osc2.frequency.setValueAtTime(base * (1.015 + Math.random() * 0.03), now);
      masterFilter.frequency.setValueAtTime(420, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(maxVol * 0.9, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(g);
      osc2.connect(g);
      g.connect(masterFilter);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.05);
      osc2.stop(now + dur + 0.05);
      totalDurationMs = Math.ceil((dur + 0.25) * 1000);
    } else {
      // whisper_spark: filtered micro-texture + soft overtone ping
      const dur = 0.45 + Math.random() * 0.35;
      const osc = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const g = ctx.createGain();

      const f = (460 + Math.random() * 280) * pitchShift;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * (0.76 + Math.random() * 0.45), now + dur);

      mod.type = 'triangle';
      mod.frequency.setValueAtTime(22 + Math.random() * 35, now);
      modGain.gain.setValueAtTime(35 + Math.random() * 55, now);
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(maxVol * 0.6, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(masterFilter);
      mod.start(now);
      osc.start(now);
      mod.stop(now + dur + 0.05);
      osc.stop(now + dur + 0.05);
      totalDurationMs = Math.ceil((dur + 0.2) * 1000);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, totalDurationMs);
  } catch {
    // Ignore autoplay/WebAudio restrictions
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('No se pudo codificar el archivo.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Error leyendo datos multimedia.'));
    reader.readAsDataURL(blob);
  });
}

export async function compressImageToLimit(
  file: File,
  maxDim = 1024,
  quality = 0.82
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg' });
      };
      img.onerror = reject;
      img.src = String(e.target?.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
