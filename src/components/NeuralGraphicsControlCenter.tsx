import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Gauge,
  HardDrive,
  Layers,
  Monitor,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ARTISTIC_STYLE_LABELS,
  GRAPHICS_PROFILE_LABELS,
  type ArtisticStyleMode,
  type GraphicsProfileId,
  type ReconstructionMode,
} from '../graphics/GraphicsProfileManager';
import {
  neuralGraphicsCore,
  type NeuralGraphicsSnapshot,
} from '../graphics/NeuralGraphicsCore';

interface NeuralGraphicsControlCenterProps {
  onClose: () => void;
  onOpenDirector?: () => void;
}

const PROFILE_KEYS: GraphicsProfileId[] = [
  'auto',
  'compatibility',
  'enhanced',
  'ultra',
  'cinematic',
  'neural_max',
];

const ARTISTIC_KEYS: ArtisticStyleMode[] = [
  'cinematic_realism',
  'retro_ps1',
  'stylized_next_gen',
];

const RECONSTRUCTION_OPTIONS: Array<{
  id: ReconstructionMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'spatial_sharpen',
    label: 'Reconstrucción Espacial',
    desc: 'Nitidez espacial local en shader WebGL (sin inferencia neuronal falsa)',
  },
  {
    id: 'dynamic_resolution',
    label: 'Resolución Dinámica',
    desc: 'Escala interna adaptativa manteniendo nitidez del Homúnculo',
  },
  {
    id: 'none',
    label: 'Escala Nativa',
    desc: 'Renderizado directo sin filtro de nitidez espacial',
  },
];

export function NeuralGraphicsControlCenter({
  onClose,
  onOpenDirector,
}: NeuralGraphicsControlCenterProps) {
  const [snap, setSnap] = useState<NeuralGraphicsSnapshot>(() =>
    neuralGraphicsCore.getSnapshot()
  );

  useEffect(() => {
    return neuralGraphicsCore.subscribe((next) => {
      setSnap(next);
    });
  }, []);

  const {
    capabilities,
    backend,
    preferences,
    assessment,
    effectiveConfig,
    adaptiveStepLevel,
    adaptiveReason,
    performance,
    memory,
    internalResolution,
  } = snap;

  const thermalLabel =
    performance.thermalPressure === 'throttled'
      ? 'Estrés térmico inferido (protección activa)'
      : performance.thermalPressure === 'elevated'
        ? 'Carga térmica elevada inferida'
        : 'Estable';

  const thermalBadgeClass =
    performance.thermalPressure === 'throttled'
      ? 'border-rose-400/50 bg-rose-950/40 text-rose-200'
      : performance.thermalPressure === 'elevated'
        ? 'border-amber-400/50 bg-amber-950/40 text-amber-200'
        : 'border-emerald-400/40 bg-emerald-950/35 text-emerald-200';

  return (
    <div className="bg-[#0C0F18] border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5 text-zinc-100">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#38BDF8]" />
            <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#F6F4EF] tracking-wide">
              HOMÚNCULO NEURAL GRAPHICS CONTROL CENTER
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            Supervisión local adaptativa · Cero servicios gráficos de pago · Métricas reales medidas en dispositivo
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenDirector && (
            <button
              type="button"
              onClick={onOpenDirector}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#F5D061]/45 bg-[#121622] text-xs font-semibold text-[#FEF3C7] hover:border-[#F5D061] transition-colors whitespace-nowrap"
            >
              Autonomous Director
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5"
            aria-label="Cerrar centro gráfico"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Warning if manual preset exceeds hardware capability */}
      {assessment.exceedsCapability && assessment.warningMessage && (
        <div className="bg-amber-950/45 border border-amber-400/50 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{assessment.warningMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => neuralGraphicsCore.applyRecommendedProfile()}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#07080C] font-bold whitespace-nowrap shrink-0 hover:bg-[#E5C158] transition-colors"
          >
            Aplicar {GRAPHICS_PROFILE_LABELS[assessment.recommended]}
          </button>
        </div>
      )}

      {/* Real-time Telemetry Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Gauge className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>FPS / Frame Time</span>
          </div>
          <p className="font-mono tabular-nums text-base font-bold text-[#F6F4EF]">
            {performance.isPaused
              ? 'Pausado'
              : `${performance.averageFps.toFixed(1)} FPS`}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-zinc-400">
            {performance.averageFrameTimeMs.toFixed(1)} ms media · p95 {performance.p95FrameTimeMs.toFixed(1)} ms
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Monitor className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Resolución Interna</span>
          </div>
          <p className="font-mono tabular-nums text-base font-bold text-[#F6F4EF]">
            {internalResolution.width} × {internalResolution.height}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-zinc-400">
            DPR {internalResolution.pixelRatio}x · Escala {Math.round(effectiveConfig.resolutionScale * 100)}%
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Layers className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Motor Activo</span>
          </div>
          <p className="font-mono text-sm font-bold text-[#7DD3FC]">
            {backend.activeBackend === 'webgl2' ? 'WebGL 2 PBR' : 'WebGL 2 Compat.'}
          </p>
          <p className="text-[11px] text-zinc-400">
            WebGPU HW: {backend.webgpuHardwareAvailable ? 'Disponible' : 'No expuesto'} · WebGL2: {capabilities.webgl2Supported ? 'Sí' : 'No'}
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <HardDrive className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>Memoria GPU / JS</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-bold text-[#F6F4EF]">
            {memory.jsHeapUsedMb !== null
              ? `${memory.jsHeapUsedMb} MB JS`
              : `${memory.trackedTextures} tex · ${memory.trackedGeometries} geo`}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-zinc-400">
            Sombras {effectiveConfig.shadowsEnabled ? `${effectiveConfig.shadowMapSize}px` : 'Off'} · Bloom {effectiveConfig.bloomEnabled ? 'On' : 'Off'}
          </p>
        </div>
      </div>

      {/* Backend & Adaptive Intelligence Status */}
      <div className="bg-[#080A11] border border-white/10 rounded-xl p-3.5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-zinc-200">
            <Activity className="w-4 h-4 text-[#38BDF8]" />
            <span>
              Adaptive Graphics Intelligence · Nivel {adaptiveStepLevel === 0 ? 'Nominal' : `Protección N${adaptiveStepLevel}`}
            </span>
          </div>
          <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${thermalBadgeClass}`}>
            {thermalLabel}
          </span>
        </div>
        <p className="text-zinc-300 leading-relaxed">{adaptiveReason}</p>
        <p className="text-[11px] text-zinc-400 leading-relaxed">{backend.backendExplanation}</p>
      </div>

      {/* Profile Selector */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5" />
            <span>Perfil de Rendimiento Gráfico</span>
          </h4>
          <span className="text-[11px] font-mono text-zinc-400">
            Recomendado: {GRAPHICS_PROFILE_LABELS[assessment.recommended]} · Activo: {GRAPHICS_PROFILE_LABELS[effectiveConfig.profileId]}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PROFILE_KEYS.map((key) => {
            const active = preferences.selectedProfile === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => neuralGraphicsCore.setSelectedProfile(key)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors ${
                  active
                    ? 'bg-[#172136] border-[#38BDF8] text-white'
                    : 'bg-[#080A11] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate">{GRAPHICS_PROFILE_LABELS[key]}</span>
                  {key === assessment.recommended && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#F5D061]">
                      REC
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Artistic Style Selector */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Estilo Artístico (Preserva Genética y Evolución)</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ARTISTIC_KEYS.map((style) => {
            const active = preferences.artisticStyle === style;
            return (
              <button
                key={style}
                type="button"
                onClick={() => neuralGraphicsCore.setArtisticStyle(style)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#211B12] border-[#D4AF37] text-[#FEF3C7]'
                    : 'bg-[#080A11] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                {ARTISTIC_STYLE_LABELS[style]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Spatial Reconstruction Selector */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Reconstrucción Espacial y Escalado Local
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {RECONSTRUCTION_OPTIONS.map((opt) => {
            const active = preferences.reconstructionMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => neuralGraphicsCore.setReconstructionMode(opt.id)}
                className={`p-2.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-[#121C2A] border-[#7DD3FC] text-white'
                    : 'bg-[#080A11] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                <p className="text-xs font-semibold">{opt.label}</p>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hardware Diagnostics Readout (Transparent Browser Signals Only) */}
      <section className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-400">
        <p>
          <strong className="text-zinc-200">GPU expuesta:</strong>{' '}
          {capabilities.rendererLabel || 'Oculta por navegador / dispositivo'}
        </p>
        <p>
          <strong className="text-zinc-200">Hardware:</strong>{' '}
          {capabilities.hardwareConcurrency ? `${capabilities.hardwareConcurrency} hilos` : 'Hilos no expuestos'} ·{' '}
          {capabilities.deviceMemoryGb ? `${capabilities.deviceMemoryGb} GB RAM aprox.` : 'RAM no expuesta'}
        </p>
        <p>
          <strong className="text-zinc-200">Capacidades WebGL:</strong>{' '}
          MaxTex {capabilities.maxTextureSize}px · Aniso {capabilities.maxAnisotropy}x · Sonda{' '}
          {capabilities.probeDurationMs !== null ? `${capabilities.probeDurationMs} ms` : 'N/A'}
        </p>
        <p>
          <strong className="text-zinc-200">Estabilidad:</strong>{' '}
          Frames medidos {performance.totalMeasuredFrames} · Pérdidas ctx {performance.contextLossCount} · Texturas skin {effectiveConfig.textureSize}px
        </p>
      </section>
    </div>
  );
}
