import { useEffect, useMemo, useState } from 'react';
import { Clock, Columns2, History, Sparkles, TrendingUp, Volume2, VolumeX, Zap } from 'lucide-react';
import { HomunculusCanvas } from './HomunculusCanvas';
import {
  loadCachedSketchfabOnStartup,
  type LoadedSketchfabEvolutionModel,
} from '../services/sketchfabService';
import {
  ATTRIBUTE_METADATA,
  EXPECTATION_CATALOG,
  RECYCLING_SKILL_CATALOG,
  STAGE_LABELS,
  TRAIT_METADATA,
  computeRecyclingSkillCost,
  createInitialAttributes,
  createInitialExpectations,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  evaluateMetabolicCycle,
  isAnimalOrCreatureSpecies,
} from '../engine/evolutionEngine';
import type {
  BioFormBlueprint,
  EvolutionSnapshot,
  ExpectationFocus,
  HomunculusCreature,
  OffspringEntity,
  RecycledWasteEntry,
  WorldStructureNode,
} from '../types/homunculus';

interface EvolutionViewProps {
  creature: HomunculusCreature;
  activeBioForm?: BioFormBlueprint | null;
  formInstability?: number;
  worldNodes?: WorldStructureNode[];
  offspring?: OffspringEntity[];
  snapshots: EvolutionSnapshot[];
  recycledItems?: RecycledWasteEntry[];
  circadianNowMs?: number;
  onUpgradeSkill?: (skillId: string) => Promise<void>;
  onUpdateExpectations?: (focuses: ExpectationFocus[], customIntent: string) => Promise<void>;
  onToggleMute?: (updates: { isMuted?: boolean; autoMuteEnabled?: boolean }) => Promise<void>;
}

function formatCycleCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function EvolutionView({
  creature,
  activeBioForm = null,
  formInstability = 0,
  worldNodes = [],
  offspring = [],
  snapshots,
  recycledItems = [],
  circadianNowMs = Date.now(),
  onUpgradeSkill,
  onUpdateExpectations,
  onToggleMute,
}: EvolutionViewProps) {
  const [viewMode, setViewMode] = useState<'progression' | 'timeline' | 'compare'>('progression');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('current');
  const [cachedSketchfabModel, setCachedSketchfabModel] =
    useState<LoadedSketchfabEvolutionModel | null>(null);

  useEffect(() => {
    if (activeBioForm && !isAnimalOrCreatureSpecies(activeBioForm)) {
      setCachedSketchfabModel((prev) => {
        prev?.archive.cleanup();
        return null;
      });
      return;
    }
    let cancelled = false;
    const hint = activeBioForm?.commonName || activeBioForm?.scientificName || creature.stage;
    void loadCachedSketchfabOnStartup(hint).then((cached) => {
      if (!cached) return;
      if (cancelled) {
        cached.archive.cleanup();
        return;
      }
      setCachedSketchfabModel((prev) => {
        prev?.archive.cleanup();
        return cached;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeBioForm, creature.stage]);

  useEffect(() => {
    return () => {
      setCachedSketchfabModel((prev) => {
        prev?.archive.cleanup();
        return null;
      });
    };
  }, []);

  // Temporal comparison state
  const [compareAId, setCompareAId] = useState<string>(
    snapshots[snapshots.length - 1]?.id || snapshots[0]?.id || 'current'
  );
  const [compareBId, setCompareBId] = useState<string>('current');

  // Expectations editor state
  const initialExp = creature.expectations ?? createInitialExpectations();
  const [draftFocuses, setDraftFocuses] = useState<ExpectationFocus[]>(initialExp.focuses);
  const [draftIntent, setDraftIntent] = useState(initialExp.customIntent);
  const [savingExp, setSavingExp] = useState(false);
  const [upgradingSkillId, setUpgradingSkillId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const progress = creature.levelProgress ?? createInitialLevelProgress();
  const attrs = creature.attributes ?? createInitialAttributes();
  const ranks = creature.skillRanks ?? createInitialSkillRanks(creature.skills);
  const cycleState = creature.metabolicCycle ?? createInitialMetabolicCycle(circadianNowMs);
  const evalCycle = evaluateMetabolicCycle(cycleState, circadianNowMs, ranks.homeostasis_tricentenaria ?? 0);
  const xpPct = Math.min(100, Math.round((progress.xp / Math.max(1, progress.xpToNextLevel)) * 100));

  const toggleFocus = (id: ExpectationFocus) => {
    setDraftFocuses((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((f) => f !== id) : prev;
      }
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSaveExpectations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateExpectations || savingExp) return;
    setSavingExp(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      await onUpdateExpectations(draftFocuses, draftIntent.trim());
      setActionMsg('Expectativas guardadas. Las próximas digestiones mutarán en esta dirección.');
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'No se pudieron guardar las expectativas.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleUpgrade = async (skillId: string) => {
    if (!onUpgradeSkill || upgradingSkillId) return;
    setUpgradingSkillId(skillId);
    setActionErr(null);
    setActionMsg(null);
    try {
      await onUpgradeSkill(skillId);
      setActionMsg('Habilidad mejorada con biomasa reciclada.');
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'No se pudo mejorar la habilidad.');
    } finally {
      setUpgradingSkillId(null);
    }
  };

  const activeSnapshot = useMemo(() => {
    if (selectedSnapshotId === 'current') return null;
    return snapshots.find((s) => s.id === selectedSnapshotId) || null;
  }, [snapshots, selectedSnapshotId]);

  const snapA = useMemo(() => {
    if (compareAId === 'current') return null;
    return snapshots.find((s) => s.id === compareAId) || snapshots[snapshots.length - 1] || null;
  }, [compareAId, snapshots]);

  const snapB = useMemo(() => {
    if (compareBId === 'current') return null;
    return snapshots.find((s) => s.id === compareBId) || null;
  }, [compareBId, snapshots]);

  const stateA = snapA
    ? {
        label: `v${snapA.versionNumber} · ${snapA.milestoneTitle}`,
        stage: snapA.stage,
        level: snapA.evolutionLevel,
        traits: snapA.traits,
        morphology: snapA.morphology,
      }
    : {
        label: 'Estado actual',
        stage: creature.stage,
        level: creature.evolutionLevel,
        traits: creature.dna.traits,
        morphology: creature.dna.morphology,
      };

  const stateB = snapB
    ? {
        label: `v${snapB.versionNumber} · ${snapB.milestoneTitle}`,
        stage: snapB.stage,
        level: snapB.evolutionLevel,
        traits: snapB.traits,
        morphology: snapB.morphology,
      }
    : {
        label: 'Estado actual',
        stage: creature.stage,
        level: creature.evolutionLevel,
        traits: creature.dna.traits,
        morphology: creature.dna.morphology,
      };

  const previewMorphology = activeSnapshot ? activeSnapshot.morphology : creature.dna.morphology;
  const previewStage = activeSnapshot ? activeSnapshot.stage : creature.stage;
  const previewTraits = activeSnapshot ? activeSnapshot.traits : creature.dna.traits;
  const previewLevel = activeSnapshot
    ? Math.max(1, Math.round(activeSnapshot.evolutionLevel / 10))
    : progress.level;
  const mutationTier =
    (creature.dynamicMutations?.length ?? 0) + (creature.defenseSystems?.length ?? 0);

  const morphCompareRows = [
    {
      label: 'Valencia emocional (Abismal ↔ Luminosa)',
      a: (stateA.morphology.emotionalValence ?? 0).toFixed(2),
      b: (stateB.morphology.emotionalValence ?? 0).toFixed(2),
      diff:
        (stateB.morphology.emotionalValence ?? 0) - (stateA.morphology.emotionalValence ?? 0),
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}`,
    },
    {
      label: 'Complejidad anatómica eldritch',
      a: `${Math.round((stateA.morphology.eldritchDepth ?? 0.35) * 100)}%`,
      b: `${Math.round((stateB.morphology.eldritchDepth ?? 0.35) * 100)}%`,
      diff:
        Math.round((stateB.morphology.eldritchDepth ?? 0.35) * 100) -
        Math.round((stateA.morphology.eldritchDepth ?? 0.35) * 100),
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d}%`,
    },
    {
      label: 'Apéndices articulados',
      a: `${stateA.morphology.tendrilCount}`,
      b: `${stateB.morphology.tendrilCount}`,
      diff: stateB.morphology.tendrilCount - stateA.morphology.tendrilCount,
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d}`,
    },
    {
      label: 'Simetría estructural',
      a: `${Math.round(stateA.morphology.symmetry * 100)}%`,
      b: `${Math.round(stateB.morphology.symmetry * 100)}%`,
      diff: Math.round((stateB.morphology.symmetry - stateA.morphology.symmetry) * 100),
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d}%`,
    },
    {
      label: 'Bioluminiscencia interna',
      a: `${Math.round(stateA.morphology.luminescence * 100)}%`,
      b: `${Math.round(stateB.morphology.luminescence * 100)}%`,
      diff: Math.round((stateB.morphology.luminescence - stateA.morphology.luminescence) * 100),
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d}%`,
    },
    {
      label: 'Desarrollo de corona y astrolabio',
      a: `${Math.round(stateA.morphology.crownStructure * 100)}%`,
      b: `${Math.round(stateB.morphology.crownStructure * 100)}%`,
      diff: Math.round(
        (stateB.morphology.crownStructure - stateA.morphology.crownStructure) * 100
      ),
      fmtDiff: (d: number) => `${d >= 0 ? '+' : ''}${d}%`,
    },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-28 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="font-serif text-3xl font-medium text-[#F6F4EF]">Evolución, Niveles y Skills</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Niveles de papelera, atributos, expectativas de mutación y ciclo metabólico de 30 minutos.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#11131B] border border-white/10 p-1 rounded-xl shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setViewMode('progression')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'progression'
                ? 'bg-[#1D2233] text-[#F6F4EF]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Nivel, Skills y Ciclo</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'timeline'
                ? 'bg-[#1D2233] text-[#F6F4EF]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Línea temporal</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'compare'
                ? 'bg-[#1D2233] text-[#F6F4EF]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Comparación</span>
          </button>
        </div>
      </div>

      {viewMode === 'progression' && (
        <div className="space-y-6">
          {/* Level, XP Bar, Biomass & 30m Cycle Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-[#11131B] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37]">
                    Rango evolutivo de papelera
                  </span>
                  <h3 className="font-serif text-2xl text-[#F6F4EF]">
                    Nivel {progress.level} · {STAGE_LABELS[creature.stage].name}
                  </h3>
                </div>
                <div className="text-right">
                  <p className="text-xs text-zinc-400">Biomasa reciclada disponible</p>
                  <p className="font-mono text-xl font-semibold text-[#38BDF8]">
                    {progress.biomass.toFixed(1)} u
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-300">
                    XP: {progress.xp} / {progress.xpToNextLevel}
                  </span>
                  <span className="text-[#D4AF37]">{xpPct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#07080C] border border-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#D4AF37] transition-all duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <p className="text-xs text-zinc-400">
                  Total de elementos reciclados digeridos:{' '}
                  <strong className="font-mono text-[#F6F4EF]">
                    {progress.totalDigestedCount}
                  </strong>{' '}
                  ({recycledItems.length} registros recientes en papelera)
                </p>
              </div>

              {/* 4 Core Attributes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/8">
                {ATTRIBUTE_METADATA.map((meta) => (
                  <div
                    key={meta.key}
                    className="bg-[#080A10] border border-white/8 rounded-xl p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F6F4EF]">{meta.label}</span>
                      <span className="font-mono text-[#38BDF8] font-semibold">
                        {attrs[meta.key].toFixed(1)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">{meta.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 30-Minute Metabolic Cycle & Auto-Mute Card */}
            <div className="lg:col-span-5 bg-[#11131B] border border-[#38BDF8]/30 rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Ciclo metabólico 30 min</span>
                  </span>
                  <span className="font-mono text-xs text-zinc-300">
                    {cycleState.cyclesCompleted} ciclos
                  </span>
                </div>

                <div className="bg-[#080A10] border border-white/10 rounded-xl p-3.5 flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Próxima asimilación automática:</span>
                  <span className="font-mono text-lg font-semibold text-[#D4AF37]">
                    {formatCycleCountdown(evalCycle.remainingMs)}
                  </span>
                </div>

                <div className="bg-[#080A10] border border-white/8 rounded-xl p-3 space-y-1">
                  <p className="text-[11px] text-zinc-400">Última reacción del ciclo:</p>
                  <p className="text-xs text-zinc-200 leading-relaxed italic">
                    “{cycleState.lastReaction}”
                  </p>
                </div>
              </div>

              {onToggleMute && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleMute({ isMuted: !cycleState.isMuted })}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      cycleState.isMuted
                        ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                        : 'bg-[#38BDF8]/15 border-[#38BDF8]/45 text-[#BAE6FD]'
                    }`}
                  >
                    {cycleState.isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{cycleState.isMuted ? 'Silenciado (Reactivar voz)' : 'Voz hablada activa'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMute({ autoMuteEnabled: !cycleState.autoMuteEnabled })}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                      cycleState.autoMuteEnabled
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#F7E7B4]'
                        : 'bg-[#080A10] border-white/12 text-zinc-400'
                    }`}
                  >
                    Auto-mute 30m/turno: {cycleState.autoMuteEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {actionErr && (
            <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
              {actionErr}
            </p>
          )}
          {actionMsg && (
            <p className="text-xs text-emerald-200 bg-emerald-950/40 border border-emerald-500/25 rounded-xl px-4 py-2.5">
              {actionMsg}
            </p>
          )}

          {/* User Expectations Editor */}
          {onUpdateExpectations && (
            <form
              onSubmit={handleSaveExpectations}
              className="bg-[#11131B] border border-white/10 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl text-[#F6F4EF] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>Expectativas de mutación</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Define qué buscas que desarrolle tu Homúnculo al reciclar elementos (elige hasta 3 ejes).
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingExp}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors disabled:opacity-50 shrink-0"
                >
                  {savingExp ? 'Guardando...' : 'Guardar expectativas'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {EXPECTATION_CATALOG.map((opt) => {
                  const active = draftFocuses.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleFocus(opt.id)}
                      className={`text-left rounded-xl p-3 border transition-colors ${
                        active
                          ? 'bg-[#191E30] border-[#D4AF37]/55'
                          : 'bg-[#080A10] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <p className="text-xs font-medium text-[#F6F4EF]">{opt.label}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{opt.subtitle}</p>
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                maxLength={320}
                value={draftIntent}
                onChange={(e) => setDraftIntent(e.target.value)}
                placeholder="Intención personalizada (ej. Que transforme mis dudas en lucidez y simetría)..."
                className="w-full min-h-[42px] rounded-xl bg-[#07080C] border border-white/12 px-4 text-xs text-[#F1F0EE] placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]/60"
              />
            </form>
          )}

          {/* Upgradeable Recycling Skill Tree */}
          <div className="bg-[#11131B] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-xl text-[#F6F4EF] flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#38BDF8]" />
                  <span>Árbol de Habilidades de la Papelera ({RECYCLING_SKILL_CATALOG.length})</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Mejora el rango de cada habilidad usando biomasa obtenida al eliminar elementos.
                </p>
              </div>
              <span className="font-mono text-xs text-[#38BDF8]">
                Biomasa: {progress.biomass.toFixed(1)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {RECYCLING_SKILL_CATALOG.map((sk) => {
                const rank = ranks[sk.id] ?? 0;
                const unlocked = rank >= 1;
                const maxed = rank >= sk.maxRank;
                const meetsReq =
                  progress.level >= sk.unlockLevel && progress.totalDigestedCount >= sk.unlockDigested;
                const cost =
                  rank === 0 ? Math.round(sk.biomassCostBase * 0.8) : computeRecyclingSkillCost(sk.id, rank + 1);
                const canAfford = progress.biomass >= cost;

                return (
                  <div
                    key={sk.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      unlocked
                        ? 'bg-[#121922] border-[#38BDF8]/40'
                        : 'bg-[#080A10] border-white/10 opacity-85'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#D4AF37]">
                          Rango {rank} / {sk.maxRank}
                        </span>
                        <span className="text-zinc-400">
                          Nv.{sk.unlockLevel} · {sk.unlockDigested} dig.
                        </span>
                      </div>
                      <h4 className="text-sm font-medium text-[#F6F4EF]">{sk.name}</h4>
                      <p className="text-xs text-zinc-300 leading-relaxed">{sk.description}</p>
                      <p className="text-[11px] text-[#38BDF8]">{sk.effectLabel}</p>
                    </div>

                    {onUpgradeSkill && (
                      <button
                        type="button"
                        disabled={maxed || !meetsReq || !canAfford || upgradingSkillId === sk.id}
                        onClick={() => handleUpgrade(sk.id)}
                        className="min-h-[36px] w-full rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors disabled:opacity-40"
                      >
                        {maxed
                          ? 'Rango Máximo'
                          : !meetsReq
                            ? `Requiere Nv.${sk.unlockLevel} y ${sk.unlockDigested} rec.`
                            : upgradingSkillId === sk.id
                              ? 'Mejorando...'
                              : `${rank === 0 ? 'Desbloquear' : 'Subir a Rango ' + (rank + 1)} (${cost} bio)`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {viewMode === 'timeline' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-[#090B11] border border-white/10 rounded-2xl overflow-hidden flex flex-col min-h-[380px]">
            <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-mono text-[#D4AF37] truncate">
                  {creature.name || 'Homúnculo'} ·{' '}
                  {activeSnapshot
                    ? `Versión ${activeSnapshot.versionNumber}`
                    : `Presente · Nv.${progress.level}`}{' '}
                  · {STAGE_LABELS[previewStage].name}
                  {activeBioForm ? ` · ${activeBioForm.commonName}` : ''}
                </p>
                <p className="text-sm font-medium text-[#F6F4EF] truncate">
                  {activeSnapshot?.milestoneTitle || 'Tu criatura actual viva'}
                </p>
              </div>
              <span className="font-mono text-xs text-[#38BDF8] shrink-0">
                {(activeSnapshot?.evolutionLevel ?? creature.evolutionLevel).toFixed(0)}%
              </span>
            </div>
            <div className="flex-1 min-h-[320px]">
              <HomunculusCanvas
                morphology={previewMorphology}
                stage={previewStage}
                bioForm={activeBioForm}
                formInstability={formInstability}
                worldNodes={worldNodes}
                offspring={offspring}
                quantumModules={creature.quantumModules || []}
                attributes={creature.attributes}
                traits={previewTraits}
                level={previewLevel}
                biomass={progress.biomass}
                digestedCount={progress.totalDigestedCount}
                mutationTier={mutationTier}
                sketchfabModel={cachedSketchfabModel}
                compact
              />
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#11131B] border border-white/10 rounded-2xl p-5 flex flex-col max-h-[480px] overflow-y-auto space-y-3">
            <h3 className="text-sm font-medium text-[#F6F4EF]">Línea temporal de {creature.name || 'tu Homúnculo'}</h3>
            <button
              type="button"
              onClick={() => setSelectedSnapshotId('current')}
              className={`w-full text-left rounded-xl p-3.5 border transition-colors space-y-1.5 ${
                selectedSnapshotId === 'current'
                  ? 'bg-[#191D2B] border-[#D4AF37]/60'
                  : 'bg-[#0B0D14] border-white/8 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[#38BDF8] font-semibold">PRESENTE · ACTUAL</span>
                <span className="text-zinc-300">
                  {STAGE_LABELS[creature.stage].name} · {creature.evolutionLevel.toFixed(0)}%
                </span>
              </div>
              <p className="text-sm font-medium text-[#F6F4EF]">
                {creature.name || 'Homúnculo'}
                {activeBioForm ? ` (${activeBioForm.commonName})` : ''}
              </p>
              <p className="text-xs text-zinc-400">
                Estado vivo actual con tus mutaciones, habilidades y forma anatómica activa.
              </p>
            </button>

            {snapshots.map((snap) => {
              const isSelected = activeSnapshot?.id === snap.id;
              return (
                <button
                  key={snap.id}
                  type="button"
                  onClick={() => setSelectedSnapshotId(snap.id)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-colors space-y-1.5 ${
                    isSelected
                      ? 'bg-[#191D2B] border-[#D4AF37]/50'
                      : 'bg-[#0B0D14] border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#D4AF37]">v{snap.versionNumber}</span>
                    <span className="text-zinc-400">
                      {STAGE_LABELS[snap.stage].name} · {snap.evolutionLevel.toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#F6F4EF]">{snap.milestoneTitle}</p>
                  <p className="text-xs text-zinc-400 line-clamp-2">{snap.learnedSummary}</p>
                  <p className="text-[11px] text-[#38BDF8]">{snap.triggerReason}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'compare' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#090B11] border border-white/10 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="snap-a" className="text-[11px] text-zinc-400 block">
                    Instante de referencia A
                  </label>
                  <select
                    id="snap-a"
                    value={compareAId}
                    onChange={(e) => setCompareAId(e.target.value)}
                    className="mt-1 w-full bg-[#11131B] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-[#F6F4EF]"
                  >
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>
                        v{s.versionNumber} · {s.milestoneTitle}
                      </option>
                    ))}
                    <option value="current">Estado actual ({creature.evolutionLevel.toFixed(0)}%)</option>
                  </select>
                </div>
                <span className="font-mono text-xs text-zinc-400 shrink-0">
                  {STAGE_LABELS[stateA.stage].name} · {stateA.level.toFixed(0)}%
                </span>
              </div>
              <div className="h-[300px]">
                <HomunculusCanvas
                  morphology={stateA.morphology}
                  stage={stateA.stage}
                  bioForm={activeBioForm}
                  quantumModules={creature.quantumModules || []}
                  attributes={creature.attributes}
                  traits={stateA.traits}
                  level={Math.max(1, Math.round(stateA.level / 10))}
                  biomass={progress.biomass}
                  digestedCount={progress.totalDigestedCount}
                  mutationTier={mutationTier}
                  sketchfabModel={cachedSketchfabModel}
                  compact
                />
              </div>
            </div>

            <div className="bg-[#090B11] border border-[#D4AF37]/30 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="snap-b" className="text-[11px] text-[#D4AF37] block">
                    Instante comparado B
                  </label>
                  <select
                    id="snap-b"
                    value={compareBId}
                    onChange={(e) => setCompareBId(e.target.value)}
                    className="mt-1 w-full bg-[#11131B] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-[#F6F4EF]"
                  >
                    <option value="current">Estado actual ({creature.evolutionLevel.toFixed(0)}%)</option>
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>
                        v{s.versionNumber} · {s.milestoneTitle}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="font-mono text-xs text-[#38BDF8] shrink-0">
                  {STAGE_LABELS[stateB.stage].name} · {stateB.level.toFixed(0)}%
                </span>
              </div>
              <div className="h-[300px]">
                <HomunculusCanvas
                  morphology={stateB.morphology}
                  stage={stateB.stage}
                  bioForm={activeBioForm}
                  formInstability={formInstability}
                  worldNodes={worldNodes}
                  offspring={offspring}
                  quantumModules={creature.quantumModules || []}
                  attributes={creature.attributes}
                  traits={stateB.traits}
                  level={progress.level}
                  biomass={progress.biomass}
                  digestedCount={progress.totalDigestedCount}
                  mutationTier={mutationTier}
                  sketchfabModel={cachedSketchfabModel}
                  compact
                />
              </div>
            </div>
          </div>

          <div className="bg-[#11131B] border border-white/10 rounded-2xl p-5 sm:p-6">
            <h3 className="font-serif text-xl text-[#F6F4EF] mb-4">
              Transformación morfológica y de conciencia
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {morphCompareRows.map((m) => (
                <div
                  key={m.label}
                  className="bg-[#0B0D14] border border-white/8 rounded-xl px-4 py-3 text-xs space-y-1.5"
                >
                  <p className="text-zinc-300 font-medium">{m.label}</p>
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-zinc-500">
                      {m.a} → <strong className="text-[#F6F4EF]">{m.b}</strong>
                    </span>
                    <span
                      className={
                        m.diff > 0
                          ? 'text-[#38BDF8]'
                          : m.diff < 0
                            ? 'text-[#D4AF37]'
                            : 'text-zinc-500'
                      }
                    >
                      {m.fmtDiff(m.diff)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#11131B] border border-white/10 rounded-2xl p-5 sm:p-6">
            <h3 className="font-serif text-xl text-[#F6F4EF] mb-4">
              Transformación de dimensiones simbólicas ({stateA.label} → {stateB.label})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {TRAIT_METADATA.map((t) => {
                const startVal = stateA.traits[t.key];
                const currVal = stateB.traits[t.key];
                const diff = currVal - startVal;
                return (
                  <div
                    key={t.key}
                    className="flex items-center justify-between bg-[#0B0D14] border border-white/8 rounded-xl px-4 py-3 text-xs"
                  >
                    <span className="text-zinc-200 font-medium">{t.label}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-zinc-500">{startVal.toFixed(1)}</span>
                      <span className="text-zinc-600">→</span>
                      <span className="text-[#F6F4EF]">{currVal.toFixed(1)}</span>
                      <span
                        className={
                          diff > 0.2
                            ? 'text-[#38BDF8]'
                            : diff < -0.2
                            ? 'text-[#D4AF37]'
                            : 'text-zinc-500'
                        }
                      >
                        {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
