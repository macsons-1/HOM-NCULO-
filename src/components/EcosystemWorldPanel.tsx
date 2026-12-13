import React, { useState } from 'react';
import {
  Brain,
  CheckCircle,
  Eye,
  Flower2,
  Orbit,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  DangerousCreature,
  DefenseSystemKind,
  EcosystemSupervisorState,
  Experience,
  HomunculusCreature,
  RecycledWasteEntry,
  TraitKey,
} from '../types/homunculus';
import { DEFENSE_ARCHETYPE_CATALOG, evaluateMemoryEvasion } from '../engine/ecosystemEngine';
import { forgeInfiniteAdaptationApi } from '../services/apiClient';

interface EcosystemWorldPanelProps {
  creature: HomunculusCreature;
  ecosystem: EcosystemSupervisorState;
  experiences: Experience[];
  recycledItems: RecycledWasteEntry[];
  isResting?: boolean;
  isLoading?: boolean;
  onRunSupervisorCycle: () => Promise<void>;
  onEvadeDanger: (payload: {
    dangerId: string;
    memoryTitle: string;
    lessonUsed: string;
    biomassReward: number;
    xpReward: number;
    traitBoost: TraitKey;
  }) => Promise<void>;
  onForgeInfiniteAdaptation: (forged: any) => Promise<void>;
  onForgeDefenseSystem: (kind?: DefenseSystemKind, title?: string) => Promise<void>;
  onEngageCombat: (dangerId: string) => Promise<void>;
  onClose?: () => void;
}

export const EcosystemWorldPanel: React.FC<EcosystemWorldPanelProps> = ({
  creature,
  ecosystem,
  experiences,
  recycledItems,
  isResting = false,
  isLoading = false,
  onRunSupervisorCycle,
  onEvadeDanger,
  onForgeInfiniteAdaptation,
  onForgeDefenseSystem,
  onEngageCombat,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'dangers' | 'defenses' | 'infinite_skills' | 'communities' | 'conscious_beings' | 'history'>('dangers');
  const [selectedDangerId, setSelectedDangerId] = useState<string>(
    ecosystem.dangerousCreatures.find((d) => !d.isEvaded)?.id || ecosystem.dangerousCreatures[0]?.id || ''
  );
  const [selectedMemoryKey, setSelectedMemoryKey] = useState<string>('');
  const [evasionMessage, setEvasionMessage] = useState<string | null>(null);
  const [evasionSuccess, setEvasionSuccess] = useState<boolean | null>(null);
  const [isEvading, setIsEvading] = useState(false);

  // Infinite Adaptation & Defense Forging state
  const [intentHint, setIntentHint] = useState('');
  const [includeDefense, setIncludeDefense] = useState(true);
  const [forging, setForging] = useState(false);
  const [selectedDefenseKind, setSelectedDefenseKind] = useState<DefenseSystemKind>('aegis_barrier');
  const [customDefenseTitle, setCustomDefenseTitle] = useState('');
  const [combatLoadingId, setCombatLoadingId] = useState<string | null>(null);

  const activeDanger = ecosystem.dangerousCreatures.find((d) => d.id === selectedDangerId);
  const worldTier = ecosystem.worldExpansionTier ?? creature.worldExpansionTier ?? 1;
  const worldRadius = ecosystem.worldArenaRadius ?? (creature as any).worldArenaRadius ?? 8.6;

  const availableMemories: Array<{
    id: string;
    type: 'experience' | 'recycled_waste';
    title: string;
    contentOrSummary: string;
    valuesOrKeywords?: string[];
  }> = [
    ...experiences.map((exp) => ({
      id: `exp-${exp.id}`,
      type: 'experience' as const,
      title: exp.title,
      contentOrSummary: `${exp.howItChangedMe} ${exp.aiAnalysis?.summary || ''}`,
      valuesOrKeywords: exp.aiAnalysis?.valuesExpressed || [],
    })),
    ...recycledItems.map((item) => ({
      id: `waste-${item.id}`,
      type: 'recycled_waste' as const,
      title: item.title,
      contentOrSummary: item.aiDigestSummary || item.preview || 'Descarte consciente',
      valuesOrKeywords: ['descarte', 'soltar', 'verdad', 'prudencia'],
    })),
  ];

  const handleExecuteEvasion = async () => {
    if (!activeDanger || !selectedMemoryKey || isEvading || isResting) return;
    const memory = availableMemories.find((m) => m.id === selectedMemoryKey);
    if (!memory) return;

    setIsEvading(true);
    setEvasionMessage(null);

    try {
      const result = evaluateMemoryEvasion(creature, activeDanger, memory);
      setEvasionSuccess(result.success);
      setEvasionMessage(result.explanation);

      if (result.success) {
        await onEvadeDanger({
          dangerId: activeDanger.id,
          memoryTitle: memory.title,
          lessonUsed: result.explanation,
          biomassReward: result.biomassReward,
          xpReward: result.xpReward,
          traitBoost: result.traitBoost,
        });
      }
    } catch (err) {
      setEvasionSuccess(false);
      setEvasionMessage(err instanceof Error ? err.message : 'Error al procesar la evasión.');
    } finally {
      setIsEvading(false);
    }
  };

  const handleForgeInfinite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forging || isResting) return;
    setForging(true);
    try {
      const forged = await forgeInfiniteAdaptationApi({
        creature,
        activeDangerNames: ecosystem.dangerousCreatures.filter((d) => !d.isEvaded).map((d) => d.name),
        worldExpansionTier: worldTier,
        intentHint: intentHint.trim() || undefined,
        includeDefenseSystem: includeDefense,
      });
      await onForgeInfiniteAdaptation(forged);
      setIntentHint('');
    } catch (err) {
      setEvasionMessage(err instanceof Error ? err.message : 'Error sintetizando adaptación infinita.');
    } finally {
      setForging(false);
    }
  };

  const handleCombat = async (dangerId: string) => {
    if (combatLoadingId || isResting) return;
    setCombatLoadingId(dangerId);
    try {
      await onEngageCombat(dangerId);
    } catch (err) {
      setEvasionMessage(err instanceof Error ? err.message : 'Error en combate defensivo.');
    } finally {
      setCombatLoadingId(null);
    }
  };

  const tensionPercent = Math.min(Math.max(ecosystem.globalTension ?? 0, 0), 100);
  const tensionColor =
    tensionPercent > 70
      ? 'text-rose-300 border-rose-500/50 bg-rose-950/40 shadow-[0_0_12px_rgba(244,63,94,0.25)]'
      : tensionPercent > 40
      ? 'text-amber-300 border-amber-500/50 bg-amber-950/40 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
      : 'text-emerald-300 border-emerald-500/50 bg-emerald-950/40 shadow-[0_0_12px_rgba(16,185,129,0.2)]';

  const defenseSystems = creature.defenseSystems || [];
  const dynamicSkills = creature.dynamicSkills || [];

  return (
    <div className="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-[#090d18]/95 via-[#070913]/90 to-[#03050a]/98 p-4 sm:p-6 text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.12),0_0_35px_rgba(56,189,248,0.12)] backdrop-blur-2xl transition-all duration-300">
      {/* Holographic light wash and scanlines */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(56,189,248,0.18),transparent_70%)]" />
      <div className="pointer-events-none absolute -inset-px rounded-3xl border border-white/10 opacity-70" />
      <div className="pointer-events-none absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#38BDF8]/60 to-transparent" />

      {/* Top Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/15 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-950/60 border border-cyan-400/40 shadow-[0_0_14px_rgba(56,189,248,0.35)]">
              <Orbit className="h-4.5 w-4.5 text-[#38BDF8] animate-[spin_18s_linear_infinite]" />
              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" />
              </span>
            </div>
            <div>
              <h3 className="font-serif text-lg sm:text-xl font-medium tracking-wide text-zinc-100 flex items-center gap-2">
                Ecosistema
                <span className="inline-flex items-center gap-1 text-xs font-mono font-normal px-2 py-0.5 rounded-full border border-cyan-400/30 bg-cyan-950/40 text-cyan-300">
                  Tier {worldTier} · {worldRadius.toFixed(1)}m
                </span>
              </h3>
            </div>
          </div>
          <p className="text-xs text-zinc-400/90 leading-relaxed max-w-xl">
            Mundo cuántico biológico supervisado en tiempo real con dinámicas de combate y mutación infinita.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Tension meter HUD */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono tabular-nums backdrop-blur-md ${tensionColor}`}>
            <span className="inline-block w-2 h-2 rounded-full bg-current animate-pulse" />
            <span>Tensión {tensionPercent}%</span>
          </div>

          <button
            type="button"
            onClick={onRunSupervisorCycle}
            disabled={isLoading || isResting}
            className="group relative min-h-[42px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-950/80 to-blue-950/80 border border-cyan-400/40 hover:border-cyan-300/80 text-xs font-medium text-cyan-200 active:scale-[0.98] transition-all duration-200 shadow-[0_0_15px_rgba(56,189,248,0.15)] disabled:opacity-40 flex items-center gap-2"
            title="Solicitar calibración a la IA Supervisora"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 transition-transform group-hover:rotate-180 duration-500 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="font-mono tracking-wider">{isLoading ? 'Calibrando...' : 'IA Supervisora'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] p-2 rounded-xl border border-white/10 hover:border-white/20 bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-zinc-100 active:scale-95 transition-all flex items-center justify-center"
              aria-label="Cerrar panel"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Supervisor Directive Hologram Card */}
      <div className="relative z-10 my-4 overflow-hidden rounded-2xl border border-cyan-500/25 bg-gradient-to-r from-cyan-950/30 via-slate-900/40 to-blue-950/30 p-3.5 sm:p-4.5 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-400 mb-1.5">
          <Brain className="w-4 h-4 text-[#D4AF37] animate-pulse" />
          <span>Directiva de la IA de Control Supervisora</span>
        </div>
        <p className="text-xs sm:text-sm text-zinc-200/90 italic leading-relaxed pl-1 border-l-2 border-cyan-400/40">
          "{ecosystem.supervisorDirective}"
        </p>
      </div>

      {/* Navigation Sub-Tabs (Optimized for Mobile Touch Scrolling) */}
      <div className="relative z-10 flex gap-1.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-none snap-x snap-mandatory">
        {[
          { id: 'dangers', label: `Depredadores (${ecosystem.dangerousCreatures.length})`, icon: ShieldAlert },
          { id: 'defenses', label: `Sistemas (${defenseSystems.length})`, icon: Shield },
          { id: 'infinite_skills', label: `Skills & Mutación (${dynamicSkills.length})`, icon: Wand2 },
          { id: 'communities', label: `Comunidades (${ecosystem.communities.length})`, icon: Users },
          { id: 'conscious_beings', label: `Entidades (${ecosystem.consciousEntities.length})`, icon: Flower2 },
          { id: 'history', label: `Bitácora (${ecosystem.evasionHistory.length})`, icon: CheckCircle },
        ].map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as any)}
              className={`snap-start min-h-[42px] px-3.5 py-2 rounded-xl flex items-center justify-center gap-2 text-xs font-medium whitespace-nowrap transition-all duration-200 border active:scale-[0.98] ${
                isActive
                  ? 'bg-gradient-to-r from-cyan-950/80 to-blue-950/70 border-cyan-400/60 text-cyan-100 shadow-[0_0_16px_rgba(56,189,248,0.22)]'
                  : 'bg-black/30 border-white/8 text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-cyan-300 animate-pulse' : 'text-zinc-400'}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DANGEROUS CREATURES & COMBAT / EVASION */}
      {activeTab === 'dangers' && (
        <div className="relative z-10 space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ecosystem.dangerousCreatures.map((danger) => {
              const isSelected = selectedDangerId === danger.id;
              return (
                <div
                  key={danger.id}
                  onClick={() => setSelectedDangerId(danger.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDangerId(danger.id);
                    }
                  }}
                  className={`relative cursor-pointer rounded-2xl p-4 border transition-all duration-200 backdrop-blur-md active:scale-[0.99] flex flex-col justify-between ${
                    isSelected
                      ? 'border-rose-500/70 bg-gradient-to-br from-rose-950/40 to-black/60 shadow-[0_0_20px_rgba(244,63,94,0.25)] ring-1 ring-rose-500/40'
                      : danger.isEvaded
                      ? 'border-emerald-500/30 bg-emerald-950/15 hover:border-emerald-500/50'
                      : 'border-white/10 bg-black/40 hover:border-cyan-500/30 hover:bg-white/5'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-rose-300/90 font-medium">
                        Nivel {danger.threatLevel} · {danger.threatKind}
                      </span>
                      {danger.isEvaded ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40">
                          SUPERADO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-semibold text-rose-300 bg-rose-950/60 border border-rose-500/40 animate-pulse">
                          ACECHANDO
                        </span>
                      )}
                    </div>
                    <h4 className="font-serif text-base text-zinc-100 font-medium">{danger.name}</h4>
                    <p className="text-xs text-zinc-300/80 mt-1 line-clamp-2 leading-relaxed">{danger.description}</p>
                  </div>
                  
                  <div className="mt-4 pt-2 border-t border-white/5">
                    {!danger.isEvaded ? (
                      <button
                        type="button"
                        disabled={combatLoadingId === danger.id || isResting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCombat(danger.id);
                        }}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(244,63,94,0.3)] transition-all active:scale-[0.98] disabled:opacity-50"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>{combatLoadingId === danger.id ? 'Luchando...' : 'Luchar / Defender'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 py-1 text-xs font-mono text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Amenaza neutralizada</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Memory Evasion Box */}
          {activeDanger && (
            <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 bg-gradient-to-b from-[#0c1220]/80 to-[#080d18]/90 p-4 sm:p-5 space-y-4 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-white/5">
                <div>
                  <h4 className="font-serif text-base text-zinc-100 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>Esquivar pacíficamente a <span className="text-rose-300">{activeDanger.name}</span> con Sabiduría</span>
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Utiliza la resonancia de tus vivencias para neutralizar la amenaza y expandir el hábitat.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-400/30 bg-cyan-950/40 text-xs font-mono text-cyan-300 self-start sm:self-auto">
                  Afinidad: <span className="font-bold text-white uppercase">{activeDanger.weaknessTrait}</span>
                </div>
              </div>

              {activeDanger.isEvaded ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-xs text-emerald-300 space-y-1">
                  <p className="font-semibold flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>Esta amenaza ya ha sido superada o esquivada pacíficamente.</span>
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <select
                      value={selectedMemoryKey}
                      onChange={(e) => setSelectedMemoryKey(e.target.value)}
                      className="w-full appearance-none min-h-[46px] rounded-xl border border-cyan-500/30 bg-black/60 px-4 py-2.5 pr-8 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 shadow-inner"
                    >
                      <option value="">-- Selecciona una memoria protectora ({availableMemories.length} disponibles) --</option>
                      {availableMemories.map((m) => (
                        <option key={m.id} value={m.id}>
                          [{m.type === 'experience' ? 'Experiencia' : 'Papelera'}] {m.title}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-cyan-400 text-xs font-mono">
                      ▼
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleExecuteEvasion}
                    disabled={!selectedMemoryKey || isEvading || isResting}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] via-amber-400 to-[#38BDF8] text-[#07080C] text-xs font-bold uppercase tracking-wider hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-40 flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(212,175,55,0.3)]"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isEvading ? 'Irradiando sabiduría...' : 'Irradiar Conocimiento y Esquivar Peligro'}</span>
                  </button>
                </div>
              )}

              {evasionMessage && (
                <div
                  className={`p-4 rounded-xl border text-xs leading-relaxed backdrop-blur-md ${
                    evasionSuccess
                      ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                      : 'bg-rose-950/40 border-rose-500/50 text-rose-200 shadow-[0_0_15px_rgba(244,63,94,0.2)]'
                  }`}
                >
                  <p className="font-semibold mb-1">{evasionSuccess ? '¡Trascendencia Existencial Lograda!' : 'Alineación Incompleta'}</p>
                  <p>{evasionMessage}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEFENSE SYSTEMS & COMBAT FORGE */}
      {activeTab === 'defenses' && (
        <div className="relative z-10 space-y-4 pt-1">
          <div className="rounded-2xl border border-cyan-500/25 bg-gradient-to-b from-[#0c1220]/80 to-[#080d18]/90 p-4 sm:p-5 space-y-4 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
            <h4 className="font-serif text-base text-zinc-100 flex items-center gap-2">
              <Shield className="w-4.5 h-4.5 text-[#38BDF8]" />
              <span>Forjar Nuevo Sistema de Defensa Autónomo</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-xs font-mono text-zinc-300">Tipo de defensa:</label>
                <div className="relative">
                  <select
                    value={selectedDefenseKind}
                    onChange={(e) => setSelectedDefenseKind(e.target.value as DefenseSystemKind)}
                    className="w-full min-h-[44px] bg-black/60 border border-cyan-500/30 rounded-xl px-3.5 py-2 text-xs text-zinc-200 focus:border-cyan-400 focus:outline-none"
                  >
                    {DEFENSE_ARCHETYPE_CATALOG.map((arch) => (
                      <option key={arch.kind} value={arch.kind}>
                        {arch.label} (Poder base {arch.basePower})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-300">Título personalizado:</label>
                <input
                  type="text"
                  maxLength={50}
                  value={customDefenseTitle}
                  onChange={(e) => setCustomDefenseTitle(e.target.value)}
                  placeholder="Ej. Cúpula Lumínica"
                  className="w-full min-h-[44px] bg-black/60 border border-cyan-500/30 rounded-xl px-3.5 py-2 text-xs text-zinc-200 focus:border-cyan-400 focus:outline-none placeholder:text-zinc-600"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isResting}
              onClick={() => void onForgeDefenseSystem(selectedDefenseKind, customDefenseTitle)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-[#07080C] text-xs font-bold uppercase tracking-wider hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-[0_0_18px_rgba(56,189,248,0.3)] disabled:opacity-40"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>Forjar Sistema de Defensa y Expandir Hábitat</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {defenseSystems.length === 0 ? (
              <p className="text-xs text-zinc-400 py-8 text-center border border-dashed border-white/10 rounded-2xl md:col-span-2 bg-black/20">
                No hay sistemas de defensa activos. Forja uno para proteger tu mundo en expansión.
              </p>
            ) : (
              defenseSystems.map((def) => (
                <div key={def.id} className="rounded-2xl border border-white/10 bg-black/40 hover:border-cyan-500/30 p-4 space-y-2 backdrop-blur-md transition-all">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#38BDF8]">Nv.{def.level} · Rango orbital {def.orbitRadius}m</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-bold">
                      Poder {def.power}
                    </span>
                  </div>
                  <h4 className="font-serif text-sm text-zinc-100 font-medium">{def.name}</h4>
                  <p className="text-xs text-zinc-300/80 leading-relaxed">{def.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INFINITE SKILLS & MUTATIONS FORGING */}
      {activeTab === 'infinite_skills' && (
        <div className="relative z-10 space-y-4 pt-1">
          <form onSubmit={handleForgeInfinite} className="rounded-2xl border border-[#D4AF37]/35 bg-gradient-to-b from-[#14120a]/80 to-[#080d18]/90 p-4 sm:p-5 space-y-4 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
            <h4 className="font-serif text-base text-zinc-100 flex items-center gap-2">
              <Wand2 className="w-4.5 h-4.5 text-[#D4AF37]" />
              <span>Sintetizar Habilidad Infinita y Mutación con IA</span>
            </h4>
            <p className="text-xs text-zinc-400">
              La IA de Control sintetizará un nuevo skill ilimitado y una alteración morfológica para superar los desafíos del mundo.
            </p>

            <div className="space-y-1.5">
              <input
                type="text"
                maxLength={120}
                value={intentHint}
                onChange={(e) => setIntentHint(e.target.value)}
                placeholder="Intención (ej. Resonancia cristalina contra depredadores oscuros)..."
                className="w-full min-h-[44px] bg-black/60 border border-[#D4AF37]/30 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] placeholder:text-zinc-600"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDefense}
                  onChange={(e) => setIncludeDefense(e.target.checked)}
                  className="w-4 h-4 rounded bg-black/60 border-white/20 text-[#D4AF37] focus:ring-0"
                />
                <span>Incluir sistema de defensa táctico en la síntesis</span>
              </label>

              <button
                type="submit"
                disabled={forging || isResting}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#38BDF8] text-[#07080C] text-xs font-bold uppercase tracking-wider hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(212,175,55,0.3)]"
              >
                <Sparkles className="w-4 h-4" />
                <span>{forging ? 'Sintetizando...' : 'Injertar Adaptación Infinita'}</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Habilidades y Mutaciones Infinitas ({dynamicSkills.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dynamicSkills.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center border border-dashed border-white/10 rounded-2xl md:col-span-2 bg-black/20">
                  Aún no se han sintetizado adaptaciones infinitas. Usa el generador superior para crear la primera.
                </p>
              ) : (
                dynamicSkills.map((sk) => (
                  <div key={sk.id} className="rounded-2xl border border-white/10 bg-black/40 hover:border-amber-400/30 p-4 space-y-2 backdrop-blur-md transition-all">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#D4AF37] uppercase tracking-wider">{sk.category} · Nv.{sk.tier}</span>
                      <span className="text-[#38BDF8] font-bold">Poder {sk.powerScore}</span>
                    </div>
                    <h5 className="font-serif text-sm text-zinc-100 font-medium">{sk.name}</h5>
                    <p className="text-xs text-zinc-300/80 leading-relaxed">{sk.description}</p>
                    <p className="text-[11px] text-zinc-400 italic pt-1 border-t border-white/5">{sk.effectSummary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNITIES */}
      {activeTab === 'communities' && (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
          {ecosystem.communities.map((comm) => (
            <div key={comm.id} className="rounded-2xl border border-white/10 bg-black/40 hover:border-cyan-500/30 p-4 space-y-3 backdrop-blur-md transition-all">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0 shadow-[0_0_8px_currentColor]"
                    style={{ backgroundColor: comm.primaryHex, color: comm.primaryHex }}
                  />
                  <h4 className="font-serif text-sm font-medium text-zinc-100">{comm.name}</h4>
                </div>
                <span className="text-[11px] font-mono text-cyan-300/90 px-2 py-0.5 rounded-md bg-cyan-950/40 border border-cyan-400/20">
                  {comm.population} seres
                </span>
              </div>
              <p className="text-xs text-zinc-300/80 leading-relaxed">{comm.description}</p>
              <p className="text-[11px] text-zinc-400 italic">"{comm.patternBehavior}"</p>
              
              <div className="space-y-1.5 pt-1 border-t border-white/5">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-zinc-400">Resonancia social:</span>
                  <span className="text-cyan-300 font-bold">{comm.resonanceLevel}%</span>
                </div>
                <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden p-0.5 border border-white/5">
                  <div
                    className="h-full rounded-full transition-all duration-500 shadow-[0_0_8px_currentColor]"
                    style={{
                      width: `${comm.resonanceLevel}%`,
                      backgroundColor: comm.primaryHex,
                      color: comm.primaryHex,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: CONSCIOUS FLORA & ARACHNIDS */}
      {activeTab === 'conscious_beings' && (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
          {ecosystem.consciousEntities.map((entity) => (
            <div key={entity.id} className="rounded-2xl border border-white/10 bg-black/40 hover:border-purple-500/30 p-4 space-y-2.5 backdrop-blur-md transition-all">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {entity.kind === 'flora_sentient' ? (
                    <Flower2 className="w-4 h-4 text-emerald-400 animate-pulse" />
                  ) : (
                    <Eye className="w-4 h-4 text-purple-400 animate-pulse" />
                  )}
                  <h4 className="font-serif text-sm font-medium text-zinc-100">{entity.name}</h4>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 px-2 py-0.5 rounded border border-white/10 bg-white/5">
                  {entity.behaviorState}
                </span>
              </div>
              <p className="text-xs text-zinc-300/80 leading-relaxed">{entity.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: HISTORY */}
      {activeTab === 'history' && (
        <div className="relative z-10 space-y-2.5 pt-1">
          {ecosystem.evasionHistory.length === 0 ? (
            <p className="text-xs text-zinc-400 py-8 text-center border border-dashed border-white/10 rounded-2xl bg-black/20">
              Aún no se han registrado eventos o evasiones en el hábitat.
            </p>
          ) : (
            ecosystem.evasionHistory.map((item) => (
              <div key={item.id} className="rounded-2xl border border-emerald-500/25 bg-emerald-950/15 p-4 space-y-2 backdrop-blur-md">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-serif font-medium text-emerald-300 text-sm">{item.creatureName}</span>
                  <span className="font-mono text-[10px] text-zinc-400">{new Date(item.evadedAtIso).toLocaleDateString()}</span>
                </div>
                <p className="text-xs text-zinc-200">
                  <span className="text-zinc-400 font-mono">Memoria canalizada:</span> "{item.memoryTitle}"
                </p>
                <p className="text-[11px] text-zinc-300/80 italic">{item.lessonUsed}</p>
                <div className="text-[11px] font-mono text-[#D4AF37] pt-1 flex items-center gap-2">
                  <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                  <span>+{item.xpReward} XP</span>
                  <span>·</span>
                  <span>+{item.biomassReward} Biomasa</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
