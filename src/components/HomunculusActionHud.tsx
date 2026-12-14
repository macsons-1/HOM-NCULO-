import { useEffect, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Cpu,
  Dna,
  Eye,
  Feather,
  Globe,
  Maximize2,
  MessageSquare,
  Minimize2,
  Orbit,
  Radio,
  RotateCcw,
  RotateCw,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import { STAGE_LABELS } from '../engine/evolutionEngine';
import type { LoadedSketchfabEvolutionModel } from '../services/sketchfabService';
import type { BioFormBlueprint, EvolutionStage } from '../types/homunculus';
import { MacSonsFooter } from './MacSonsFooter';

export type HudCategoryId = 'visualizacion' | 'anatomia' | 'entorno' | 'interaccion' | 'herramientas';

export type CameraPreset = 'front' | 'orbit' | 'top' | 'close' | 'world';
export type RenderMode = 'anatomical' | 'organic' | 'arena';
export type ActiveSheet = 'none' | 'dna' | 'sensors' | 'graphics' | 'director';

interface HomunculusActionHudProps {
  dockExpanded: boolean;
  onToggleDock: () => void;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  renderMode: RenderMode;
  onSelectRenderMode: (mode: RenderMode) => void;
  sketchfabModel: LoadedSketchfabEvolutionModel | null;
  onRestoreProceduralFromSketchfab: () => void;
  customGlbUrl: string | null;
  onTriggerGlbUpload: () => void;
  onClearCustomGlb: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  stage: EvolutionStage;
  activeBioForm: BioFormBlueprint | null;
  isResting: boolean;
  onMutate: () => void;
  activeSheet: ActiveSheet;
  onOpenSheet: (sheet: ActiveSheet) => void;
  pendingTaskCount: number;
  onEnterLimbo: () => void;
  hasEcosystem: boolean;
  ecosystemPanelOpen: boolean;
  onToggleEcosystem: () => void;
  activeThreatCount: number;
  worldNodesCount: number;
  energyPct: number;
  nextCycleMins: number;
  onAskProactiveQuestion: () => void;
  onGoToExperiences: () => void;
  freeSpeechLoading: boolean;
  creatureSpeaking: boolean;
  onSpeakIdentity: () => void;
  ambientPresenceActive: boolean;
  onToggleAmbientPresence: () => void;
  autonomousFreeWill?: boolean;
  onToggleAutonomousFreeWill?: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenPrivacy?: () => void;
  unreadNotifs?: number;
}

const CATEGORIES: Array<{
  id: HudCategoryId;
  label: string;
  shortLabel: string;
  icon: typeof Compass;
}> = [
  { id: 'visualizacion', label: 'Visualización', shortLabel: 'Vista', icon: Compass },
  { id: 'anatomia', label: 'Anatomía', shortLabel: 'Anatomía', icon: Dna },
  { id: 'entorno', label: 'Entorno', shortLabel: 'Entorno', icon: Orbit },
  { id: 'interaccion', label: 'Interacción', shortLabel: 'Vínculo', icon: Radio },
  { id: 'herramientas', label: 'Herramientas', shortLabel: 'Ajustes', icon: Sliders },
];

const CAMERA_OPTIONS: Array<{ key: CameraPreset; label: string; icon: typeof Eye }> = [
  { key: 'front', label: 'Frontal', icon: Eye },
  { key: 'orbit', label: 'Órbita', icon: RotateCw },
  { key: 'top', label: 'Cenital', icon: Compass },
  { key: 'close', label: 'Detalle', icon: ZoomIn },
  { key: 'world', label: 'Mundo', icon: Globe },
];

const VISUAL_MODE_OPTIONS: Array<{ key: RenderMode; label: string }> = [
  { key: 'anatomical', label: 'Anatómico' },
  { key: 'organic', label: 'Orgánico' },
  { key: 'arena', label: 'Arena 3D' },
];

export function HomunculusActionHud({
  dockExpanded,
  onToggleDock,
  cameraPreset,
  onSelectCameraPreset,
  renderMode,
  onSelectRenderMode,
  sketchfabModel,
  onRestoreProceduralFromSketchfab,
  customGlbUrl,
  onTriggerGlbUpload,
  onClearCustomGlb,
  isFullscreen,
  onToggleFullscreen,
  stage,
  activeBioForm,
  isResting,
  onMutate,
  activeSheet,
  onOpenSheet,
  pendingTaskCount,
  onEnterLimbo,
  hasEcosystem,
  ecosystemPanelOpen,
  onToggleEcosystem,
  activeThreatCount,
  worldNodesCount,
  energyPct,
  nextCycleMins,
  onAskProactiveQuestion,
  onGoToExperiences,
  freeSpeechLoading,
  creatureSpeaking,
  onSpeakIdentity,
  ambientPresenceActive,
  onToggleAmbientPresence,
  autonomousFreeWill,
  onToggleAutonomousFreeWill,
  isMuted,
  onToggleMute,
  onOpenPrivacy,
  unreadNotifs = 0,
}: HomunculusActionHudProps) {
  const [openCategory, setOpenCategory] = useState<HudCategoryId | null>(null);

  useEffect(() => {
    if (!dockExpanded || activeSheet !== 'none' || ecosystemPanelOpen) {
      setOpenCategory(null);
    }
  }, [dockExpanded, activeSheet, ecosystemPanelOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openCategory !== null) {
        setOpenCategory(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openCategory]);

  const handleToggleCategory = (category: HudCategoryId) => {
    if (activeSheet !== 'none') onOpenSheet('none');
    setOpenCategory((prev) => (prev === category ? null : category));
  };

  const activeCategoryMeta = CATEGORIES.find((c) => c.id === openCategory) || null;
  const stageMeta = STAGE_LABELS[stage];

  return (
    <div className="pointer-events-auto flex flex-col items-center xl:items-end w-full">
      {/* Compact Expand / Collapse HUD Pill */}
      <div className="mb-1.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleDock}
          title={dockExpanded ? 'Ocultar panel de acciones (tecla H)' : 'Mostrar panel de acciones (tecla H)'}
          aria-expanded={dockExpanded}
          className="min-h-[30px] px-3 py-1 rounded-xl bg-[#080B14]/92 border border-white/18 text-[11px] font-semibold text-zinc-200 hover:text-white hover:border-[#F5D061]/45 flex items-center gap-1.5 transition-colors shadow-md"
        >
          {dockExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#F5D061]" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-[#F5D061]" />
          )}
          <span>{dockExpanded ? 'Ocultar HUD' : 'Mostrar HUD'}</span>
        </button>
      </div>

      {dockExpanded && (
        <div className="w-full flex flex-col gap-2">
          {/* Expandable Contextual Category Drawer */}
          {openCategory && activeCategoryMeta && (
            <div
              role="region"
              aria-label={`Menú de ${activeCategoryMeta.label}`}
              className="w-full bg-[#080B14]/96 border border-[#F5D061]/30 rounded-2xl p-3 sm:p-4 shadow-2xl max-h-[40dvh] overflow-y-auto hud-scroll-thin transition-all duration-200"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <activeCategoryMeta.icon className="w-4 h-4 text-[#F5D061] shrink-0" />
                  <h3 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-white truncate">
                    {activeCategoryMeta.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenCategory(null)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 transition-colors"
                  aria-label={`Cerrar menú de ${activeCategoryMeta.label}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1. VISUALIZACIÓN */}
              {openCategory === 'visualizacion' && (
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] font-medium text-zinc-400 mb-1.5">
                      Ángulo de cámara
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {CAMERA_OPTIONS.map(({ key, label, icon: Icon }) => {
                        const active = cameraPreset === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onSelectCameraPreset(key)}
                            className={`min-h-[42px] px-1.5 py-1.5 rounded-xl text-[11px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 border transition-colors ${
                              active
                                ? 'bg-[#172136] border-[#7DD3FC]/70 text-white'
                                : 'bg-[#0E1320] border-white/12 text-zinc-300 hover:text-white hover:border-white/30'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-zinc-400 mb-1.5">
                      Modo visual del escenario
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VISUAL_MODE_OPTIONS.map(({ key, label }) => {
                        const active = !sketchfabModel && !customGlbUrl && renderMode === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              if (sketchfabModel) onRestoreProceduralFromSketchfab();
                              onSelectRenderMode(key);
                            }}
                            className={`min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                              active
                                ? key === 'organic'
                                  ? 'bg-[#F5D061]/20 border-[#F5D061]/70 text-[#FEF3C7]'
                                  : 'bg-[#38BDF8]/20 border-[#7DD3FC]/70 text-[#E0F2FE]'
                                : 'bg-[#0E1320] border-white/12 text-zinc-300 hover:text-white hover:border-white/30'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    {sketchfabModel && !customGlbUrl && (
                      <button
                        type="button"
                        onClick={onRestoreProceduralFromSketchfab}
                        className="mt-2 w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-400/50 text-xs font-semibold text-emerald-100 hover:bg-emerald-950/70 transition-colors"
                      >
                        Sketchfab 3D activo · Toca para volver a modo procedural
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onToggleFullscreen}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#38BDF8]/60 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4 text-[#38BDF8]" />
                      ) : (
                        <Maximize2 className="w-4 h-4 text-[#38BDF8]" />
                      )}
                      <span>{isFullscreen ? 'Salir de pantalla' : 'Ampliar pantalla'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleDock}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0E1320] border border-white/15 hover:border-white/35 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 transition-colors"
                    >
                      <ChevronDown className="w-4 h-4 text-[#F5D061]" />
                      <span>Ocultar controles</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. ANATOMÍA Y CUERPO */}
              {openCategory === 'anatomia' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#0D111C] border border-white/10 px-3 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-zinc-400">Morfología y etapa actual</p>
                      <p className="text-xs sm:text-sm font-semibold text-white truncate">
                        {activeBioForm ? activeBioForm.commonName : 'Forma Primordial'} ·{' '}
                        <span className="text-[#7DD3FC]">{stageMeta.name}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isResting}
                      onClick={() => {
                        onMutate();
                        setOpenCategory(null);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#07080C] text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-45 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Mutar</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenCategory(null);
                        onOpenSheet(activeSheet === 'dna' ? 'none' : 'dna');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        activeSheet === 'dna'
                          ? 'bg-[#F5D061]/20 border-[#F5D061]/70 text-[#FEF3C7]'
                          : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#F5D061]/55'
                      }`}
                    >
                      <Dna className="w-4 h-4 text-[#F5D061]" />
                      <span>Inspeccionar ADN y Genoma</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (customGlbUrl) {
                          onClearCustomGlb();
                        } else {
                          onTriggerGlbUpload();
                        }
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        customGlbUrl
                          ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-emerald-400/50'
                      }`}
                    >
                      <Upload className="w-4 h-4 text-[#34D399]" />
                      <span>{customGlbUrl ? 'Retirar modelo .GLB' : 'Cargar modelo .GLB / .GLTF'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 3. ENTORNO Y EVOLUCIÓN */}
              {openCategory === 'entorno' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#0D111C] border border-white/10 px-2 py-2">
                      <p className="text-[10px] text-zinc-400">Estructuras</p>
                      <p className="text-xs font-mono font-bold text-[#7DD3FC] mt-0.5">{worldNodesCount}</p>
                    </div>
                    <div className="rounded-xl bg-[#0D111C] border border-white/10 px-2 py-2">
                      <p className="text-[10px] text-zinc-400">Energía vital</p>
                      <p className="text-xs font-mono font-bold text-[#34D399] mt-0.5">{energyPct}%</p>
                    </div>
                    <div className="rounded-xl bg-[#0D111C] border border-white/10 px-2 py-2">
                      <p className="text-[10px] text-zinc-400">Próx. ciclo</p>
                      <p className="text-xs font-mono font-bold text-[#F5D061] mt-0.5">{nextCycleMins}m</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenCategory(null);
                        onOpenSheet('none');
                        onEnterLimbo();
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D1527] border border-[#38BDF8]/55 hover:bg-[#15203A] text-xs font-semibold text-[#E0F2FE] flex items-center justify-center gap-2 transition-colors"
                    >
                      <Cpu className="w-4 h-4 text-[#38BDF8]" />
                      <span>
                        Cuarto cuántico LIMBO{pendingTaskCount > 0 ? ` (${pendingTaskCount})` : ''}
                      </span>
                    </button>

                    {hasEcosystem && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenCategory(null);
                          onOpenSheet('none');
                          onToggleEcosystem();
                        }}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          ecosystemPanelOpen
                            ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                            : activeThreatCount > 0
                              ? 'bg-rose-950/60 border-rose-400/70 text-rose-100'
                              : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-emerald-400/55'
                        }`}
                      >
                        {activeThreatCount > 0 ? (
                          <ShieldAlert className="w-4 h-4 text-rose-300" />
                        ) : (
                          <Orbit className="w-4 h-4 text-[#34D399]" />
                        )}
                        <span>
                          Ecosistema{activeThreatCount > 0 ? ` (${activeThreatCount} alertas)` : ''}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 4. INTERACCIÓN */}
              {openCategory === 'interaccion' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isResting}
                    onClick={() => {
                      setOpenCategory(null);
                      onAskProactiveQuestion();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#D4AF37]/60 text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span className="truncate">Preguntar</span>
                  </button>

                  <button
                    type="button"
                    disabled={isResting}
                    onClick={() => {
                      setOpenCategory(null);
                      onGoToExperiences();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#07080C] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
                  >
                    <Feather className="w-4 h-4 shrink-0" />
                    <span className="truncate">Alimentar</span>
                  </button>

                  <button
                    type="button"
                    disabled={freeSpeechLoading}
                    onClick={onSpeakIdentity}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors ${
                      creatureSpeaking
                        ? 'bg-[#38BDF8]/25 border-[#7DD3FC]/70 text-[#E0F2FE]'
                        : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#7DD3FC]/55'
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                    <span className="truncate">
                      {freeSpeechLoading ? 'Pensando...' : creatureSpeaking ? 'Detener voz' : 'Opinar / Voz libre'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAmbientPresence}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      ambientPresenceActive
                        ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                        : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-emerald-400/55'
                    }`}
                  >
                    <Radio className="w-4 h-4 text-[#34D399] shrink-0" />
                    <span className="truncate">
                      {ambientPresenceActive ? 'Presencia ON' : 'Presencia'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      isMuted
                        ? 'bg-rose-950/50 border-rose-400/60 text-rose-100'
                        : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#F5D061]/55'
                    }`}
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4 text-rose-300 shrink-0" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#F5D061] shrink-0" />
                    )}
                    <span className="truncate">{isMuted ? 'Mudo' : 'Audio ON'}</span>
                  </button>

                  {onToggleAutonomousFreeWill && (
                    <button
                      type="button"
                      onClick={onToggleAutonomousFreeWill}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        autonomousFreeWill
                          ? 'bg-[#F5D061]/20 border-[#F5D061]/65 text-[#FEF3C7]'
                          : 'bg-[#0E1320] border-white/15 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Wand2 className="w-4 h-4 text-[#F5D061] shrink-0" />
                      <span className="truncate">
                        {autonomousFreeWill ? 'Albedrío ON' : 'Albedrío OFF'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setOpenCategory(null);
                      onOpenSheet(activeSheet === 'sensors' ? 'none' : 'sensors');
                    }}
                    className={`col-span-2 sm:col-span-3 min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      activeSheet === 'sensors'
                        ? 'bg-[#38BDF8]/20 border-[#7DD3FC]/70 text-[#E0F2FE]'
                        : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#7DD3FC]/55'
                    }`}
                  >
                    <Camera className="w-4 h-4 text-[#7DD3FC]" />
                    <span>Sensores manuales (Cámara y Micrófono)</span>
                  </button>
                </div>
              )}

              {/* 5. HERRAMIENTAS */}
              {openCategory === 'herramientas' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenCategory(null);
                        onOpenSheet(activeSheet === 'director' ? 'none' : 'director');
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        activeSheet === 'director'
                          ? 'bg-[#F5D061]/20 border-[#F5D061]/70 text-[#FEF3C7]'
                          : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#F5D061]/55'
                      }`}
                    >
                      <Compass className="w-4 h-4 text-[#F5D061] shrink-0" />
                      <span className="truncate">Autonomous Director</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOpenCategory(null);
                        onOpenSheet(activeSheet === 'graphics' ? 'none' : 'graphics');
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        activeSheet === 'graphics'
                          ? 'bg-[#38BDF8]/20 border-[#7DD3FC]/70 text-[#E0F2FE]'
                          : 'bg-[#0E1320] border-white/15 text-zinc-100 hover:border-[#38BDF8]/55'
                      }`}
                    >
                      <Sliders className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <span className="truncate">Calidad y Efectos GPU</span>
                    </button>

                    {onOpenPrivacy && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenCategory(null);
                          onOpenPrivacy();
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0E1320] border border-white/15 hover:border-[#F5D061]/55 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-2 transition-colors"
                      >
                        <Shield className="w-4 h-4 text-[#F5D061] shrink-0" />
                        <span>
                          Privacidad y Cuenta{unreadNotifs > 0 ? ` (${unreadNotifs})` : ''}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectCameraPreset('front');
                        setOpenCategory(null);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0E1320] border border-white/15 hover:border-white/35 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                      <span>Restablecer cámara</span>
                    </button>
                  </div>

                  {/* Clean non-overlapping mobile/tablet attribution inside Tools */}
                  <div className="xl:hidden">
                    <MacSonsFooter compact />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Compact 5-Category Action Trigger Bar */}
          <div
            role="toolbar"
            aria-label="Menú organizado del Homúnculo"
            className="w-full bg-[#080B14]/94 border border-white/15 rounded-2xl p-1.5 grid grid-cols-5 gap-1 shadow-2xl"
          >
            {CATEGORIES.map(({ id, label, shortLabel, icon: Icon }) => {
              const isOpen = openCategory === id;
              const hasBadge =
                (id === 'entorno' && (pendingTaskCount > 0 || activeThreatCount > 0)) ||
                (id === 'interaccion' && (ambientPresenceActive || creatureSpeaking)) ||
                (id === 'herramientas' && unreadNotifs > 0);
              const badgeDanger = id === 'entorno' && activeThreatCount > 0;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleToggleCategory(id)}
                  aria-expanded={isOpen}
                  title={label}
                  className={`relative min-h-[44px] px-1 sm:px-2.5 py-1.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-semibold transition-all duration-150 ${
                    isOpen
                      ? 'bg-[#171E31] border border-[#F5D061]/65 text-[#F5D061] shadow-sm'
                      : 'border border-transparent text-zinc-300 hover:text-white hover:bg-white/6'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isOpen
                        ? 'text-[#F5D061]'
                        : badgeDanger
                          ? 'text-rose-300'
                          : 'text-[#7DD3FC]'
                    }`}
                  />
                  <span className="truncate max-w-full sm:hidden">{shortLabel}</span>
                  <span className="truncate hidden sm:inline">{label}</span>
                  {hasBadge && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                        badgeDanger ? 'bg-rose-400' : 'bg-[#34D399]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
