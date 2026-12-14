import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Cpu,
  Gauge,
  Globe,
  HardDrive,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { autonomousGameDirector } from '../graphics/director/AutonomousGameDirector';
import {
  DIRECTOR_VISUAL_PROFILE_META,
  type AutonomousDirectorSnapshot,
  type DirectorEngineStatus,
  type DirectorVisualProfile,
} from '../graphics/director/DirectorState';

interface AutonomousDirectorPanelProps {
  onClose: () => void;
  onOpenGraphicsCenter?: () => void;
}

const PROFILE_LIST: DirectorVisualProfile[] = [
  'retro_ps1',
  'realistic_evolution',
  'cinematic_max',
];

const STATUS_DISPLAY: Record<DirectorEngineStatus, { label: string; toneClass: string }> = {
  running: { label: 'Activo · Óptimo', toneClass: 'text-[#34D399]' },
  optimizing: { label: 'Optimizando GPU', toneClass: 'text-[#F5D061]' },
  degraded: { label: 'Protección térmica/FPS', toneClass: 'text-amber-300' },
  suspended: { label: 'Suspendido (2.º plano)', toneClass: 'text-indigo-300' },
  context_lost: { label: 'Contexto WebGL perdido', toneClass: 'text-rose-300' },
  manual: { label: 'Control manual', toneClass: 'text-[#7DD3FC]' },
};

const BIOME_LABELS: Record<string, string> = {
  abyssal_sanctuary: 'Santuario Abisal',
  obsidian_archipelago: 'Archipiélago Obsidiana',
  bioluminescent_grove: 'Arboleda Bioluminiscente',
  basalt_caldera: 'Caldera Basáltica',
};

const WEATHER_LABELS: Record<string, string> = {
  clear_aurora: 'Aurora despejada',
  spore_mist: 'Bruma de esporas',
  ionized_rain: 'Lluvia ionizada',
  solar_calm: 'Calma astral',
};

export function AutonomousDirectorPanel({
  onClose,
  onOpenGraphicsCenter,
}: AutonomousDirectorPanelProps) {
  const [snap, setSnap] = useState<AutonomousDirectorSnapshot>(() =>
    autonomousGameDirector.getSnapshot()
  );

  useEffect(() => {
    return autonomousGameDirector.subscribe((next) => {
      setSnap(next);
    });
  }, []);

  const statusMeta = STATUS_DISPLAY[snap.status];
  const worldPropTotal =
    snap.world.floraCount +
    snap.world.rockCount +
    snap.world.crystalCount +
    snap.world.ruinCount;

  return (
    <div className="bg-[#0C0F18] border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5 text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#F5D061] shrink-0" />
            <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#F6F4EF] tracking-wide truncate">
              AUTONOMOUS DIRECTOR
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            Supervisión local unificada del mundo 3D, criatura, calidad gráfica y memoria GPU/CPU
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => autonomousGameDirector.setAutoManageEnabled(!snap.autoManageEnabled)}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              snap.autoManageEnabled
                ? 'bg-emerald-950/55 border-emerald-400/60 text-emerald-100 hover:border-emerald-300'
                : 'bg-[#121622] border-white/15 text-zinc-300 hover:border-[#F5D061]/55'
            }`}
          >
            <Power className="w-3.5 h-3.5 shrink-0" />
            <span>{snap.autoManageEnabled ? 'Auto-Gestión ON' : 'Auto-Gestión OFF'}</span>
          </button>

          {onOpenGraphicsCenter && (
            <button
              type="button"
              onClick={onOpenGraphicsCenter}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/15 bg-[#080A11] text-xs font-medium text-zinc-200 hover:border-[#38BDF8]/60 flex items-center gap-1.5 whitespace-nowrap"
              title="Abrir detalles GPU avanzados"
            >
              <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden sm:inline">GPU</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5"
            aria-label="Cerrar panel Autonomous Director"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-Card Core Telemetry Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Cpu className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Estado del Motor</span>
          </div>
          <p className={`font-mono text-sm font-bold ${statusMeta.toneClass}`}>
            {statusMeta.label}
          </p>
          <p className="text-[11px] text-zinc-400">
            {snap.backend.activeBackend === 'webgl2' ? 'WebGL 2 PBR' : 'WebGL 2 Compat.'}
            {' · '}
            {snap.backend.webgpuHardwareAvailable ? 'WebGPU detectado' : 'WebGPU no expuesto'}
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Gauge className="w-3.5 h-3.5 text-[#F5D061]" />
            <span>FPS y Rendimiento</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-bold text-[#F6F4EF]">
            {snap.rawMetrics.isPaused
              ? 'Pausado'
              : `${snap.performance.averageFps.toFixed(1)} FPS · ${snap.performance.frameTimeMs.toFixed(1)} ms`}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-zinc-400">
            {snap.performance.drawCalls} draws · {snap.performance.triangles.toLocaleString()} tris ·{' '}
            {snap.performance.internalWidth}×{snap.performance.internalHeight}
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Globe className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Estado del Mundo 3D</span>
          </div>
          <p className="font-mono text-sm font-bold text-[#F6F4EF] truncate">
            {BIOME_LABELS[snap.world.biome] || snap.world.biome}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-zinc-400">
            Semilla #{snap.world.seed} · {WEATHER_LABELS[snap.world.weather] || snap.world.weather} · {worldPropTotal} props
          </p>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>Estado de la Criatura</span>
          </div>
          <p className="font-semibold text-sm text-[#F6F4EF] truncate">
            {snap.creature.name} · {snap.creature.bioFormName || snap.creature.stage}
          </p>
          <p className="text-[11px] text-zinc-400 truncate">
            Nv.{snap.creature.level} · {snap.creature.actionLabel} · Identidad intacta
          </p>
        </div>
      </div>

      {/* Visual Profile Selector (RETRO PS1 / REALISTIC EVOLUTION / CINEMATIC MAX) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#F5D061] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Perfil Visual Administrado</span>
          </h4>
          <span className="font-mono tabular-nums text-[11px] text-zinc-400">
            Calidad: {snap.effectiveQuality.label} (N{snap.adaptiveStepLevel}) · Texturas {snap.effectiveQuality.textureSize}px
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PROFILE_LIST.map((profileKey) => {
            const meta = DIRECTOR_VISUAL_PROFILE_META[profileKey];
            const active = snap.visualProfile === profileKey;
            return (
              <button
                key={profileKey}
                type="button"
                onClick={() => autonomousGameDirector.setVisualProfile(profileKey)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-[#171E31] border-[#F5D061] text-white'
                    : 'bg-[#080A11] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                <p className="text-xs font-bold tracking-wide">{meta.label}</p>
                <p className="text-[11px] text-zinc-400 mt-1 leading-snug">{meta.summary}</p>
              </button>
            );
          })}
        </div>

        {/* World Seed & Recovery Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => autonomousGameDirector.triggerEnvironmentalVariation()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#38BDF8]/60 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Variar clima y ciclo</span>
          </button>

          <button
            type="button"
            onClick={() => autonomousGameDirector.generateNewWorldSeed()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#34D399]/60 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Nueva semilla 3D</span>
          </button>

          <button
            type="button"
            onClick={() => autonomousGameDirector.rebuildWorldFromPersisted()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#F5D061]/60 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#F5D061]" />
            <span>Reconstruir escenario guardado</span>
          </button>

          {snap.canRollbackConfig && (
            <button
              type="button"
              onClick={() => autonomousGameDirector.rollbackLastChange()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-950/45 border border-amber-400/50 hover:border-amber-300 text-xs font-semibold text-amber-100 flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Revertir último cambio</span>
            </button>
          )}
        </div>
      </section>

      {/* Coordinated Subsystems + Memory */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-zinc-300 font-medium">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#38BDF8]" />
              Subsistemas Coordinados
            </span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              Carga {snap.performance.renderLoadScore}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-zinc-400">
            <span>Gráficos: <strong className="text-zinc-200">{snap.subsystems.graphics}</strong></span>
            <span>Mundo 3D: <strong className="text-zinc-200">{snap.subsystems.world}</strong></span>
            <span>Criatura: <strong className="text-zinc-200">{snap.subsystems.creature}</strong></span>
            <span>Iluminación: <strong className="text-zinc-200">{snap.subsystems.lighting}</strong></span>
            <span>Materiales: <strong className="text-zinc-200">{snap.subsystems.materials}</strong></span>
            <span>Animación: <strong className="text-zinc-200">{snap.subsystems.animation}</strong></span>
            <span>Audio espacial: <strong className="text-zinc-200">{snap.subsystems.audio}</strong></span>
            <span>Memoria: <strong className="text-zinc-200">{snap.subsystems.memory}</strong></span>
          </div>
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-zinc-300 font-medium">
            <span className="flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[#A78BFA]" />
              Memoria y Diagnóstico Real
            </span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              {snap.memory.jsHeapUsedMb !== null
                ? `${snap.memory.jsHeapUsedMb} MB JS`
                : 'Heap no expuesto'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Geometrías: {snap.memory.trackedGeometries} · Materiales: {snap.memory.trackedMaterials} · Texturas:{' '}
            {snap.memory.trackedTextures} · Liberados: {snap.memory.disposedTotalCount}
          </p>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Térmica: {snap.performance.thermalPressure} (
            {snap.performance.temperatureSource === 'unavailable'
              ? 'sin sensor térmico del navegador'
              : 'inferida por caídas sostenidas de FPS'}
            ) · Pérdidas WebGL: {snap.performance.contextLossCount}
          </p>
        </div>
      </section>

      {/* Alerts & Applied Optimizations Log */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3.5 space-y-2">
          <h4 className="font-medium text-zinc-200 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Optimizaciones y Decisiones Recientes</span>
          </h4>
          {snap.decisions.length === 0 ? (
            <p className="text-[11px] text-zinc-400">
              Escena estable bajo parámetros iniciales ({snap.adaptiveReason}).
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {snap.decisions.slice(0, 6).map((d) => (
                <li key={d.id} className="text-[11px] border-b border-white/5 pb-1.5 last:border-b-0 last:pb-0">
                  <span className="font-semibold text-[#F5D061]">{d.action}</span>
                  <span className="text-zinc-500"> · {d.subsystem}</span>
                  <p className="text-zinc-400 leading-snug mt-0.5">{d.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#080A11] border border-white/10 rounded-xl p-3.5 space-y-2">
          <h4 className="font-medium text-zinc-200 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
            <span>Alertas Técnicas</span>
          </h4>
          {snap.alerts.length === 0 ? (
            <p className="text-[11px] text-zinc-400">
              Sin alertas técnicas activas. GPU, memoria y mundo 3D dentro de márgenes seguros.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {snap.alerts.slice(0, 6).map((a) => (
                <li
                  key={a.id}
                  className={`text-[11px] rounded-lg px-2.5 py-1.5 border ${
                    a.severity === 'critical'
                      ? 'bg-rose-950/35 border-rose-400/40 text-rose-200'
                      : a.severity === 'warning'
                        ? 'bg-amber-950/35 border-amber-400/40 text-amber-200'
                        : 'bg-[#0D1524] border-[#38BDF8]/30 text-[#E0F2FE]'
                  }`}
                >
                  <strong className="font-mono">{a.code}</strong>: {a.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
