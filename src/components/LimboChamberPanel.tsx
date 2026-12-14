import { useState } from 'react';
import {
  Brain,
  Check,
  Clock,
  Cpu,
  Dna,
  Edit3,
  Palette,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  ANCESTRAL_BIOLOGY_SKILLS,
  ATTRIBUTE_METADATA,
  AUTONOMOUS_SKILL_CATALOG,
  EARTH_SPECIES_CATALOG,
  EXPECTATION_CATALOG,
  MAX_DAILY_MATURITY_CHOICES,
  QUANTUM_MODULE_CATALOG,
  RECYCLING_SKILL_CATALOG,
  REPRODUCTION_MATURITY_LEVEL,
  computeRecyclingSkillCost,
  createInitialAttributes,
  createInitialExpectations,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  evaluateGrowthGate,
  evaluateMetabolicCycle,
  findSpeciesById,
  pickNextPreferredSpecies,
  resolveBioFormFromQuery,
  type AncestralBiologySkillDef,
  type QuantumModuleDef,
} from '../engine/evolutionEngine';
import { synthesizeBioFormApi } from '../services/apiClient';
import type {
  BioFormBlueprint,
  ExpectationFocus,
  HomunculusCreature,
  OffspringEntity,
  SpeciesOriginCategory,
  SupervisorTask,
  WorldStructureNode,
} from '../types/homunculus';

interface LimboChamberPanelProps {
  creature: HomunculusCreature;
  activeBioForm: BioFormBlueprint | null;
  formInstability: number;
  worldNodes: WorldStructureNode[];
  offspring: OffspringEntity[];
  tasks: SupervisorTask[];
  isResting: boolean;
  circadianNowMs: number;
  worldActionLoading: boolean;
  supervisorLoading: boolean;
  reproLoading: boolean;
  onClose: () => void;
  onRenameCreature: (newName: string) => Promise<void>;
  onInstallQuantumModule: (mod: QuantumModuleDef) => Promise<void>;
  onUnlockSkill: (skillId: string) => Promise<void>;
  onUpgradeSkill?: (skillId: string) => Promise<void>;
  onUpdateExpectations?: (focuses: ExpectationFocus[], customIntent: string) => Promise<void>;
  onToggleMute?: (updates: { isMuted?: boolean; autoMuteEnabled?: boolean }) => Promise<void>;
  onAdoptBioForm: (form: BioFormBlueprint, unlockSkillId?: string) => Promise<void>;
  onAutonomousWorldStep: () => Promise<void>;
  onRunSupervisorReview: () => Promise<void>;
  onCompleteTask: (task: SupervisorTask) => Promise<void>;
  onBirthOffspring: () => Promise<void>;
}

type LimboTab = 'metamorphosis' | 'skills' | 'quantum' | 'world' | 'control' | 'life';

function formatActiveDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return `${hrs}h ${remMins}m`;
  return `${mins}m ${totalSeconds % 60}s`;
}

function formatWaitCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function LimboChamberPanel({
  creature,
  activeBioForm,
  formInstability,
  worldNodes,
  offspring,
  tasks,
  isResting,
  circadianNowMs,
  worldActionLoading,
  supervisorLoading,
  reproLoading,
  onClose,
  onRenameCreature,
  onInstallQuantumModule,
  onUnlockSkill,
  onUpgradeSkill,
  onUpdateExpectations: _onUpdateExpectations,
  onToggleMute,
  onAdoptBioForm,
  onAutonomousWorldStep,
  onRunSupervisorReview,
  onCompleteTask,
  onBirthOffspring,
}: LimboChamberPanelProps) {
  const [tab, setTab] = useState<LimboTab>('metamorphosis');
  const [speciesFilter, setSpeciesFilter] = useState<'all' | SpeciesOriginCategory>('extinct');
  const [speciesQuery, setSpeciesQuery] = useState('');
  const [morphingSpeciesId, setMorphingSpeciesId] = useState<string | null>(null);
  const [skillTypeFilter, setSkillTypeFilter] = useState<
    'all' | AncestralBiologySkillDef['techniqueType']
  >('all');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(creature.name || '');
  const [savingName, setSavingName] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [unlockingSkillId, setUnlockingSkillId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const installedModules = creature.quantumModules || [];
  const unlockedSkills = new Set(creature.skills || []);
  const activeSeconds = creature.activeSecondsTotal ?? 0;
  const maturity = creature.maturityLevel ?? 1;
  const canReproduce = maturity >= REPRODUCTION_MATURITY_LEVEL;
  const gate = evaluateGrowthGate(creature, circadianNowMs);
  const pendingTasks = tasks.filter((t) => t.status === 'pending');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  // Collect all unique free-will RGB hex colors discovered by the creature
  const discoveredColors = Array.from(
    new Set([
      ...(creature.dna.morphology.worldTintHex ? [creature.dna.morphology.worldTintHex] : []),
      ...worldNodes.flatMap((n) => [n.primaryHex, n.secondaryHex]),
      ...offspring.flatMap((o) => [o.primaryHex, o.secondaryHex]),
    ])
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed || savingName) return;
    setSavingName(true);
    setActionError(null);
    try {
      await onRenameCreature(trimmed);
      setEditingName(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el nombre.');
    } finally {
      setSavingName(false);
    }
  };

  const handleInstall = async (mod: QuantumModuleDef) => {
    if (installingId) return;
    setInstallingId(mod.id);
    setActionError(null);
    try {
      await onInstallQuantumModule(mod);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error aplicando mejora cuántica.');
    } finally {
      setInstallingId(null);
    }
  };

  const handleUnlockSkillClick = async (skillId: string) => {
    if (unlockingSkillId) return;
    setUnlockingSkillId(skillId);
    setActionError(null);
    try {
      await onUnlockSkill(skillId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error asimilando habilidad.');
    } finally {
      setUnlockingSkillId(null);
    }
  };

  const handleTaskComplete = async (task: SupervisorTask) => {
    if (completingId) return;
    setCompletingId(task.id);
    setActionError(null);
    try {
      await onCompleteTask(task);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error completando tarea.');
    } finally {
      setCompletingId(null);
    }
  };

  const handleAdoptSpecies = async (form: BioFormBlueprint, skillId?: string) => {
    if (morphingSpeciesId) return;
    setMorphingSpeciesId(form.id);
    setActionError(null);
    try {
      await onAdoptBioForm(form, skillId || form.skillId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error ejecutando metamorfosis biológica.');
    } finally {
      setMorphingSpeciesId(null);
    }
  };

  const handleCustomSpeciesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = speciesQuery.trim();
    if (!clean || morphingSpeciesId) return;
    setMorphingSpeciesId('custom_query');
    setActionError(null);
    try {
      const normalized = clean.toLowerCase();
      const catalogDirect = EARTH_SPECIES_CATALOG.find(
        (s) =>
          s.commonName.toLowerCase() === normalized ||
          s.scientificName.toLowerCase() === normalized
      );
      let blueprint: BioFormBlueprint;
      if (catalogDirect) {
        blueprint = catalogDirect;
      } else {
        try {
          blueprint = await synthesizeBioFormApi(clean);
        } catch {
          blueprint = resolveBioFormFromQuery(clean);
        }
      }
      await onAdoptBioForm(blueprint, blueprint.skillId);
      setSpeciesQuery('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo manifestar esa especie.');
    } finally {
      setMorphingSpeciesId(null);
    }
  };

  const handleActivateAncestralSkill = async (skill: AncestralBiologySkillDef) => {
    const form = findSpeciesById(skill.associatedFormId) || pickNextPreferredSpecies(undefined, true);
    await handleAdoptSpecies(form, skill.id);
  };

  const autonomousIds = new Set(AUTONOMOUS_SKILL_CATALOG.map((s) => s.id));
  const ancestralIds = new Set(ANCESTRAL_BIOLOGY_SKILLS.map((s) => s.id));
  const synthesizedSkills = Array.from(unlockedSkills).filter(
    (id) => !autonomousIds.has(id) && !ancestralIds.has(id)
  );
  const filteredSpecies = EARTH_SPECIES_CATALOG.filter((sp) => {
    if (speciesFilter !== 'all' && sp.category !== speciesFilter) return false;
    if (!speciesQuery.trim()) return true;
    const q = speciesQuery.trim().toLowerCase();
    return (
      sp.commonName.toLowerCase().includes(q) ||
      sp.scientificName.toLowerCase().includes(q) ||
      sp.era.toLowerCase().includes(q)
    );
  });
  const filteredAncestralSkills = ANCESTRAL_BIOLOGY_SKILLS.filter((sk) =>
    skillTypeFilter === 'all' ? true : sk.techniqueType === skillTypeFilter
  );
  const activeFormRemainingSec = creature.activeFormExpiresAt
    ? Math.max(0, Math.ceil((creature.activeFormExpiresAt - circadianNowMs) / 1000))
    : 0;

  return (
    <aside
      aria-label="Cámara virtual Limbo"
      className="w-full max-w-4xl mx-auto bg-[#0E1019] border border-[#38BDF8]/30 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4 max-h-full overflow-y-auto"
    >
      {/* Limbo Header + Inline Cosmic Name Editor */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-white/10">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-[#38BDF8]">
            <span>Espacio Virtual · LIMBO</span>
            <span aria-hidden="true">·</span>
            <span>{creature.cosmicClass || 'Entidad Cósmica'}</span>
          </div>

          {editingName ? (
            <form onSubmit={handleSaveName} className="flex items-center gap-2 mt-1">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={60}
                autoFocus
                className="min-h-[38px] px-3 rounded-lg bg-[#07080C] border border-[#D4AF37]/60 text-sm text-[#F6F4EF] focus:outline-none"
                placeholder="Nuevo nombre cósmico..."
              />
              <button
                type="submit"
                disabled={savingName || !draftName.trim()}
                className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] disabled:opacity-50"
              >
                {savingName ? '...' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingName(false);
                  setDraftName(creature.name || '');
                }}
                className="min-h-[38px] px-2.5 rounded-lg border border-white/12 text-xs text-zinc-400 hover:text-white"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-serif text-xl sm:text-2xl font-medium text-[#F6F4EF]">
                {creature.name || creature.seedCode}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDraftName(creature.name || '');
                  setEditingName(true);
                }}
                className="min-h-[30px] px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-zinc-300 flex items-center gap-1 transition-colors"
                title="Cambiar nombre de la criatura"
              >
                <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                <span>Renombrar</span>
              </button>
            </div>
          )}

          <p className="text-xs text-zinc-400">
            Crecimiento gradual · Elecciones de maduración hoy:{' '}
            <span className="font-mono text-[#D4AF37]">
              {gate.choicesRemaining} / {MAX_DAILY_MATURITY_CHOICES}
            </span>{' '}
            disponibles
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="self-end sm:self-start min-h-[40px] px-3 py-2 rounded-xl border border-white/12 bg-[#161926] text-xs text-zinc-200 hover:text-white flex items-center gap-1.5 shrink-0"
        >
          <X className="w-4 h-4" />
          <span>Salir del Limbo</span>
        </button>
      </div>

      {/* Limbo Segmented Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {(
          [
            ['metamorphosis', 'Metamorfosis', Dna],
            ['skills', `Habilidades (${unlockedSkills.size})`, Zap],
            ['quantum', 'Mejoras Cuánticas', Cpu],
            ['world', `Mundo y Colores (${worldNodes.length})`, Palette],
            ['control', `Control y Sociedad (${offspring.length})`, Users],
            ['life', 'Vida y Consciencia', Brain],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              tab === id
                ? 'bg-[#1B2135] border-[#38BDF8]/60 text-[#F6F4EF]'
                : 'bg-[#080A10] border-white/8 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${tab === id ? 'text-[#38BDF8]' : 'text-zinc-500'}`} />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {actionError && (
        <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
          {actionError}
        </p>
      )}

      {/* TAB 0: Omnimorphic Earth Species Metamorphosis (Extinct-Preferred & Impermanent) */}
      {tab === 'metamorphosis' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#090B12] border border-[#D4AF37]/30 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37]">
                  Forma biológica temporal actual ({creature.formMutationCount ?? 0} mutaciones)
                </p>
                <h4 className="font-serif text-xl text-[#F6F4EF]">
                  {activeBioForm ? activeBioForm.commonName : 'Forma Primordial'}
                  {activeBioForm && (
                    <span className="text-sm italic text-zinc-400 ml-2">
                      {activeBioForm.scientificName}
                    </span>
                  )}
                </h4>
                <p className="text-xs text-zinc-400">
                  {activeBioForm
                    ? `${activeBioForm.era} · ${activeBioForm.biologicalNotes}`
                    : 'El Homúnculo puede adoptar cualquier especie extinta, animal actual o al propio ser humano, pero es incapaz de mantener la misma forma demasiado tiempo.'}
                </p>
              </div>
              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                {activeBioForm && (
                  <span className="text-xs font-mono tabular-nums text-[#38BDF8]">
                    Cambio forzoso en {activeFormRemainingSec}s
                  </span>
                )}
                <button
                  type="button"
                  disabled={Boolean(morphingSpeciesId) || isResting}
                  onClick={() => handleAdoptSpecies(pickNextPreferredSpecies(activeBioForm?.id, true))}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {morphingSpeciesId ? 'Mutando morfología...' : 'Mutar a Extinto Aleatorio'}
                  </span>
                </button>
              </div>
            </div>

            {activeBioForm && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded bg-white/8 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      formInstability > 0.35
                        ? 'bg-gradient-to-r from-[#D4AF37] to-rose-400'
                        : 'bg-gradient-to-r from-[#38BDF8] to-[#D4AF37]'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(4, Math.round((1 - formInstability) * 100))
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  Impermanencia genética activa: cada organismo se mantiene bloqueado 5 minutos (300s) antes de mutar automáticamente (solo animales y criaturas).
                </p>
              </div>
            )}
          </div>

          <form onSubmit={handleCustomSpeciesSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={speciesQuery}
                onChange={(e) => setSpeciesQuery(e.target.value)}
                maxLength={80}
                placeholder="Cualquier especie extinta o viva (ej. Spinosaurus, Titanoboa, Dodo, Homo sapiens)..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#07080C] border border-white/12 text-xs text-[#F1F0EE] placeholder:text-zinc-500 focus:outline-none focus:border-[#38BDF8]/60"
              />
            </div>
            <button
              type="submit"
              disabled={!speciesQuery.trim() || Boolean(morphingSpeciesId) || isResting}
              className="min-h-[42px] px-4 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7DD3FC] transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              {morphingSpeciesId === 'custom_query' ? 'Sintetizando 4 IAs...' : 'Adoptar organismo'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                ['extinct', `Extintos por Preferencia (${EARTH_SPECIES_CATALOG.filter((s) => s.category === 'extinct').length})`],
                ['extant', `Biosfera Actual (${EARTH_SPECIES_CATALOG.filter((s) => s.category === 'extant').length})`],
                ['human', 'Ser Humano'],
                ['all', `Todos (${EARTH_SPECIES_CATALOG.length})`],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSpeciesFilter(cat)}
                className={`min-h-[34px] px-3 py-1 rounded-lg border transition-colors ${
                  speciesFilter === cat
                    ? 'bg-[#191E30] border-[#D4AF37]/55 text-[#F7E7B4]'
                    : 'bg-[#080A10] border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredSpecies.map((sp) => {
              const isCurrent = activeBioForm?.id === sp.id;
              return (
                <div
                  key={sp.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                    isCurrent
                      ? 'bg-[#121926] border-[#38BDF8]/55'
                      : 'bg-[#090B12] border-white/10'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className={sp.category === 'extinct' ? 'text-[#D4AF37]' : sp.category === 'human' ? 'text-emerald-300' : 'text-[#38BDF8]'}>
                        {sp.era}
                      </span>
                      <span className="text-zinc-500">
                        Máx {Math.round(sp.maxDurationMs / 1000)}s
                      </span>
                    </div>
                    <h5 className="text-sm font-medium text-[#F6F4EF]">
                      {sp.commonName}{' '}
                      <span className="text-xs italic text-zinc-400 font-normal">
                        ({sp.scientificName})
                      </span>
                    </h5>
                    <p className="text-xs text-zinc-300 leading-relaxed">{sp.biologicalNotes}</p>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(morphingSpeciesId) || isResting}
                    onClick={() => handleAdoptSpecies(sp)}
                    className={`min-h-[36px] w-full rounded-lg text-xs font-semibold transition-colors disabled:opacity-45 ${
                      isCurrent
                        ? 'bg-[#1B2538] border border-[#38BDF8]/40 text-[#BAE6FD]'
                        : 'bg-[#171A24] hover:bg-[#222738] border border-white/12 text-zinc-200'
                    }`}
                  >
                    {morphingSpeciesId === sp.id
                      ? 'Reconfigurando ADN...'
                      : isCurrent
                        ? 'Reiniciar forma temporal'
                        : 'Adoptar esta forma'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: Quantum & Algorithmic Enhancements */}
      {tab === 'quantum' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span>
              Elecciones disponibles hoy:{' '}
              <strong className="font-mono text-[#D4AF37]">
                {gate.choicesRemaining} / {MAX_DAILY_MATURITY_CHOICES}
              </strong>
            </span>
            {gate.quantumWaitRemainingMs > 0 ? (
              <span className="font-mono text-[#38BDF8] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Espera para próxima mejora: {formatWaitCountdown(gate.quantumWaitRemainingMs)}</span>
              </span>
            ) : (
              <span>{installedModules.length} de {QUANTUM_MODULE_CATALOG.length} módulos integrados</span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {QUANTUM_MODULE_CATALOG.map((mod) => {
              const isInstalled = installedModules.includes(mod.id);
              const blockedByWait = gate.quantumWaitRemainingMs > 0;
              const blockedByCap = gate.choicesRemaining <= 0;
              return (
                <div
                  key={mod.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                    isInstalled
                      ? 'bg-[#121A26] border-[#38BDF8]/40'
                      : 'bg-[#090B12] border-white/10'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[#D4AF37] uppercase tracking-wider">
                        {mod.category}
                      </span>
                      <span className="font-mono text-zinc-400">
                        Crecimiento pausado
                      </span>
                    </div>
                    <h4 className="text-sm font-medium text-[#F6F4EF]">{mod.name}</h4>
                    <p className="text-xs text-zinc-300 leading-relaxed">{mod.description}</p>
                    <p className="text-[11px] text-zinc-500">{mod.needsHint}</p>
                  </div>

                  {isInstalled ? (
                    <div className="flex items-center gap-1.5 text-xs text-[#38BDF8] font-medium pt-1">
                      <Check className="w-4 h-4" />
                      <span>Integrado en el núcleo cuántico</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        installingId === mod.id ||
                        isResting ||
                        blockedByWait ||
                        blockedByCap
                      }
                      onClick={() => handleInstall(mod)}
                      className="min-h-[40px] w-full rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors disabled:opacity-45"
                    >
                      {installingId === mod.id
                        ? 'Compilando módulo en Limbo...'
                        : isResting
                          ? 'En reposo circadiano'
                          : blockedByCap
                            ? `Máximo ${MAX_DAILY_MATURITY_CHOICES} elecciones hoy`
                            : blockedByWait
                              ? `Esperar ${formatWaitCountdown(gate.quantumWaitRemainingMs)}`
                              : 'Aplicar mejora en el Limbo'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Ancestral Biological Transformation Techniques + Developmental Skills */}
      {tab === 'skills' && (
        <div className="space-y-5">
          {/* Ancestral Biology & Animal Transformation Skills */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-medium text-[#D4AF37]">
                  Técnicas Biológicas Ancestrales y Transformación Animal ({ANCESTRAL_BIOLOGY_SKILLS.length})
                </h4>
                <p className="text-xs text-zinc-400">
                  Asimila técnicas inspiradas en la paleobiología terrestre para manifestar temporalmente especies extintas, animales actuales o anatomía humana.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(
                [
                  'all',
                  'Metamorfosis Extinta',
                  'Metamorfosis Terrestre',
                  'Metamorfosis Humana',
                  'Técnica Ancestral',
                ] as const
              ).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSkillTypeFilter(t)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border transition-colors ${
                    skillTypeFilter === t
                      ? 'bg-[#1A2033] border-[#38BDF8]/50 text-[#BAE6FD]'
                      : 'bg-[#080A10] border-white/8 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t === 'all' ? 'Todas' : t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredAncestralSkills.map((sk) => {
                const assimilated = unlockedSkills.has(sk.id);
                const linkedSpecies = findSpeciesById(sk.associatedFormId);
                return (
                  <div
                    key={sk.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                      assimilated
                        ? 'bg-[#121922] border-[#D4AF37]/45'
                        : 'bg-[#090B12] border-white/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#38BDF8] truncate">{sk.scientificRoot}</span>
                        <span className={assimilated ? 'text-[#D4AF37] shrink-0' : 'text-zinc-500 shrink-0'}>
                          {sk.era}
                        </span>
                      </div>
                      <h5 className="text-sm font-medium text-[#F6F4EF]">{sk.name}</h5>
                      <p className="text-xs text-zinc-300 leading-relaxed">{sk.description}</p>
                      <p className="text-[11px] text-zinc-400">
                        {sk.techniqueType} · {sk.effectLabel}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(morphingSpeciesId) || isResting}
                      onClick={() => handleActivateAncestralSkill(sk)}
                      className={`min-h-[36px] w-full rounded-lg text-xs font-semibold transition-colors disabled:opacity-45 ${
                        assimilated
                          ? 'bg-[#192232] border border-[#D4AF37]/40 text-[#F7E7B4]'
                          : 'bg-[#D4AF37] text-[#07080C] hover:bg-[#E5C158]'
                      }`}
                    >
                      {morphingSpeciesId && linkedSpecies?.id === morphingSpeciesId
                        ? 'Activando técnica...'
                        : linkedSpecies
                          ? assimilated
                            ? `Reinvocar ${linkedSpecies.commonName}`
                            : `Asimilar y mutar a ${linkedSpecies.commonName}`
                          : 'Activar técnica biológica'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                Habilidades de desarrollo · Presencia:{' '}
                <strong className="font-mono text-[#F6F4EF]">
                  {formatActiveDuration(activeSeconds)}
                </strong>
              </span>
              {gate.skillWaitRemainingMs > 0 ? (
                <span className="font-mono text-[#38BDF8] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Espera por habilidad: {formatWaitCountdown(gate.skillWaitRemainingMs)}</span>
                </span>
              ) : (
                <span>Desbloqueo gradual según tiempo activo y madurez</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {AUTONOMOUS_SKILL_CATALOG.map((sk) => {
                const unlocked = unlockedSkills.has(sk.id);
                const isNextEligible = gate.nextUnlockableSkill?.id === sk.id;
                const timePct =
                  sk.requiredActiveSeconds === 0
                    ? 100
                    : Math.min(100, Math.round((activeSeconds / sk.requiredActiveSeconds) * 100));
                return (
                  <div
                    key={sk.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      unlocked
                        ? 'bg-[#121922] border-[#D4AF37]/40'
                        : isNextEligible
                          ? 'bg-[#101624] border-[#38BDF8]/40'
                          : 'bg-[#090B12] border-white/8 opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-[#F6F4EF]">{sk.name}</h4>
                      <span
                        className={`text-[11px] font-mono ${
                          unlocked ? 'text-[#D4AF37]' : isNextEligible ? 'text-[#38BDF8]' : 'text-zinc-500'
                        }`}
                      >
                        {unlocked ? 'Despertada' : isNextEligible ? 'Lista para asimilar' : `${timePct}%`}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{sk.description}</p>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
                      <span>{sk.effectLabel}</span>
                      <span className="font-mono">
                        Req: {Math.round(sk.requiredActiveSeconds / 60)}m de presencia
                      </span>
                    </div>

                    {!unlocked && isNextEligible && (
                      <button
                        type="button"
                        onClick={() => handleUnlockSkillClick(sk.id)}
                        disabled={
                          isResting ||
                          unlockingSkillId === sk.id ||
                          gate.skillWaitRemainingMs > 0 ||
                          gate.choicesRemaining <= 0
                        }
                        className="min-h-[38px] w-full rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7DD3FC] transition-colors disabled:opacity-45"
                      >
                        {unlockingSkillId === sk.id
                          ? 'Asimilando habilidad...'
                          : gate.choicesRemaining <= 0
                            ? `Límite ${MAX_DAILY_MATURITY_CHOICES} elecciones hoy`
                            : gate.skillWaitRemainingMs > 0
                              ? `Esperar ${formatWaitCountdown(gate.skillWaitRemainingMs)}`
                              : 'Asimilar habilidad'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {synthesizedSkills.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Habilidades Infinitas Sintetizadas de tu Información ({synthesizedSkills.length})
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {synthesizedSkills.map((dynId) => (
                  <div
                    key={dynId}
                    className="rounded-xl border border-[#D4AF37]/30 bg-[#121922] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-[#F6F4EF]">Sintaxis Evolutiva #{dynId.slice(-6)}</h4>
                      <span className="text-[11px] font-mono text-[#D4AF37]">Activa & Infinita</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      Habilidad emergente y única creada automáticamente a partir del conocimiento destilado de tus vivencias y aportes en papelera.
                    </p>
                    <div className="text-[11px] font-mono text-zinc-400 pt-1">
                      Origen: Código analítico autónomo de IA
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Free-Will Autonomous Habitat + Infinite Color Spectrum */}
      {tab === 'world' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#090B12] border border-white/10 rounded-xl p-3.5">
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#F6F4EF]">
                Libre albedrío creativo y espectro cromático infinito
              </p>
              <p className="text-xs text-zinc-400">
                La criatura decide qué estructura construir en su mundo 3D y elige libremente tonos
                RGB inéditos para teñir su horizonte.
              </p>
            </div>
            <button
              type="button"
              onClick={onAutonomousWorldStep}
              disabled={worldActionLoading || isResting}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7DD3FC] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              <span>
                {worldActionLoading
                  ? 'Creando en el mundo...'
                  : isResting
                    ? 'Durmiendo...'
                    : 'Dejar crear al Homúnculo'}
              </span>
            </button>
          </div>

          {discoveredColors.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                Paleta autónoma descubierta ({discoveredColors.length} colores hexadecimales libres)
              </p>
              <div className="flex flex-wrap gap-2">
                {discoveredColors.map((hex) => (
                  <div
                    key={hex}
                    className="flex items-center gap-2 bg-[#080A10] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-300"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                      style={{ backgroundColor: hex }}
                    />
                    <span>{hex.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {worldNodes.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center border border-dashed border-white/10 rounded-xl">
              Su hábitat aún está en silencio. Invita al Homúnculo a crear su primera estructura autónoma.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {worldNodes.map((node) => (
                <div
                  key={node.id}
                  className="bg-[#090B12] border border-white/10 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-[#F6F4EF]">{node.title}</h4>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-white/25"
                        style={{ backgroundColor: node.primaryHex }}
                        title={node.primaryHex}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-white/25"
                        style={{ backgroundColor: node.secondaryHex }}
                        title={node.secondaryHex}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{node.reason}</p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Forma: {node.kind} · Pos ({node.posX.toFixed(1)}, {node.posZ.toFixed(1)})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Supervisor Control AI Tasks + Natural Reproduction & Society */}
      {tab === 'control' && (
        <div className="space-y-5">
          {/* Supervisor Control AI Section */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-medium text-[#F6F4EF] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
                  <span>IA de Control y Supervisión Periódica</span>
                </h4>
                <p className="text-xs text-zinc-400">
                  Evalúa periódicamente el estado evolutivo de la criatura y asigna tareas de desarrollo.
                </p>
              </div>
              <button
                type="button"
                onClick={onRunSupervisorReview}
                disabled={supervisorLoading || isResting}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#191E30] border border-[#D4AF37]/45 text-xs font-medium text-[#F7E7B4] hover:bg-[#232A42] transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                {supervisorLoading ? 'Auditando entidad...' : 'Solicitar revisión de control'}
              </button>
            </div>

            {pendingTasks.length === 0 ? (
              <p className="text-xs text-zinc-400 bg-[#090B12] border border-white/8 rounded-xl p-3.5">
                Sin tareas pendientes ahora mismo. Solicita una revisión para recibir nuevas directivas.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingTasks.map((t) => (
                  <div
                    key={t.id}
                    className="bg-[#090B12] border border-[#D4AF37]/30 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-[#D4AF37]">
                        <span className="uppercase">{t.category}</span>
                      </div>
                      <h5 className="text-sm font-medium text-[#F6F4EF]">{t.title}</h5>
                      <p className="text-xs text-zinc-300">{t.directive}</p>
                    </div>
                    <button
                      type="button"
                      disabled={
                        completingId === t.id ||
                        isResting ||
                        gate.quantumWaitRemainingMs > 0 ||
                        gate.choicesRemaining <= 0
                      }
                      onClick={() => handleTaskComplete(t)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors disabled:opacity-45 shrink-0 whitespace-nowrap"
                    >
                      {completingId === t.id
                        ? 'Registrando...'
                        : gate.choicesRemaining <= 0
                          ? `Límite ${MAX_DAILY_MATURITY_CHOICES} hoy`
                          : gate.quantumWaitRemainingMs > 0
                            ? `Esperar ${formatWaitCountdown(gate.quantumWaitRemainingMs)}`
                            : 'Completar tarea'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {completedTasks.length > 0 && (
              <p className="text-[11px] text-zinc-500">
                {completedTasks.length} directiva(s) de control completadas anteriormente.
              </p>
            )}
          </div>

          {/* Natural Reproduction & Complex Society */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#090B12] border border-white/10 rounded-xl p-3.5">
              <div className="space-y-1">
                <h4 className="text-sm font-medium text-[#F6F4EF] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#38BDF8]" />
                  <span>Sociedad Compleja y Reproducción Natural</span>
                </h4>
                <p className="text-xs text-zinc-400">
                  {canReproduce
                    ? 'Tu Homúnculo ha madurado lo suficiente para engendrar descendientes con roles propios.'
                    : 'La criatura aún continúa madurando lentamente antes de poder fundar su primer linaje.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onBirthOffspring}
                disabled={!canReproduce || reproLoading || isResting}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7DD3FC] transition-colors disabled:opacity-45 shrink-0 whitespace-nowrap"
              >
                {reproLoading
                  ? 'Gestando linaje...'
                  : canReproduce
                    ? 'Permitir reproducción natural'
                    : 'Aún en maduración'}
              </button>
            </div>

            {offspring.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {offspring.map((child) => (
                  <div
                    key={child.id}
                    className="bg-[#090B12] border border-white/10 rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h5 className="text-sm font-medium text-[#F6F4EF]">{child.name}</h5>
                        <p className="text-[11px] text-[#38BDF8]">
                          Gen. {child.generation} · {child.role} · {child.cosmicClass}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: child.primaryHex }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: child.secondaryHex }}
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Valores heredados: {child.sharedValues.join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Live Autonomous Life, Levels, Attributes, Recycling Skills & 30m Cycle */}
      {tab === 'life' && (() => {
        const lvlProg = creature.levelProgress ?? createInitialLevelProgress();
        const attrs = creature.attributes ?? createInitialAttributes();
        const ranks = creature.skillRanks ?? createInitialSkillRanks(creature.skills);
        const expectations = creature.expectations ?? createInitialExpectations();
        const met = creature.metabolicCycle ?? createInitialMetabolicCycle(circadianNowMs);
        const evalMet = evaluateMetabolicCycle(met, circadianNowMs, ranks.homeostasis_tricentenaria ?? 0);
        const minsLeft = Math.max(0, Math.ceil(evalMet.remainingMs / 60000));

        return (
          <div className="space-y-4">
            <div className="bg-[#090B12] border border-white/10 rounded-xl p-4 space-y-3 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-[#F6F4EF] flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#38BDF8]" />
                  <span>Consciencia, Nivel {lvlProg.level} y Ciclo de 30m</span>
                </h4>
                <span className="font-mono text-xs text-[#D4AF37]">
                  XP {lvlProg.xp}/{lvlProg.xpToNextLevel} · {lvlProg.biomass.toFixed(1)} biomasa
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ATTRIBUTE_METADATA.map((a) => (
                  <div key={a.key} className="bg-[#121922] border border-white/8 rounded-lg p-2.5 space-y-0.5">
                    <span className="text-[11px] text-zinc-400">{a.label}</span>
                    <p className="text-sm font-mono text-[#38BDF8] font-semibold">
                      {attrs[a.key].toFixed(1)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-[#121922] border border-white/8 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">
                  Próximo ciclo metabólico en <strong className="font-mono text-[#D4AF37]">{minsLeft}m</strong> ({met.cyclesCompleted} completados)
                </span>
                {onToggleMute && (
                  <button
                    type="button"
                    onClick={() => void onToggleMute({ isMuted: !met.isMuted })}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                      met.isMuted
                        ? 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                        : 'bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#BAE6FD]'
                    }`}
                  >
                    {met.isMuted ? 'Silenciado (Reactivar)' : 'Audio Activo'}
                  </button>
                )}
              </div>

              <div className="text-xs text-zinc-400">
                <strong className="text-zinc-200">Expectativas activas:</strong>{' '}
                {expectations.focuses
                  .map((f) => EXPECTATION_CATALOG.find((e) => e.id === f)?.label || f)
                  .join(' · ')}
              </div>
            </div>

            {onUpgradeSkill && (
              <div className="bg-[#0c1018] border border-white/10 rounded-xl p-4 space-y-3">
                <h5 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                  Skills de Digestión y Papelera
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {RECYCLING_SKILL_CATALOG.map((sk) => {
                    const rank = ranks[sk.id] ?? 0;
                    const maxed = rank >= sk.maxRank;
                    const meetsReq =
                      lvlProg.level >= sk.unlockLevel && lvlProg.totalDigestedCount >= sk.unlockDigested;
                    const cost =
                      rank === 0
                        ? Math.round(sk.biomassCostBase * 0.8)
                        : computeRecyclingSkillCost(sk.id, rank + 1);
                    return (
                      <div
                        key={sk.id}
                        className="bg-[#131924] border border-white/8 rounded-lg p-3 flex flex-col justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#F6F4EF] font-sans font-medium">{sk.name}</span>
                            <span className="text-[#D4AF37]">R.{rank}/{sk.maxRank}</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-1">{sk.effectLabel}</p>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || !meetsReq || lvlProg.biomass < cost}
                          onClick={async () => {
                            setActionError(null);
                            try {
                              await onUpgradeSkill(sk.id);
                            } catch (err) {
                              setActionError(err instanceof Error ? err.message : 'No se pudo mejorar skill.');
                            }
                          }}
                          className="min-h-[32px] w-full rounded-lg bg-[#D4AF37] text-[#07080C] font-semibold text-[11px] disabled:opacity-40"
                        >
                          {maxed
                            ? 'Rango Máximo'
                            : !meetsReq
                              ? `Req: Nv.${sk.unlockLevel} · ${sk.unlockDigested} dig.`
                              : `Mejorar (${cost} bio)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-[#0c1018] border border-white/10 rounded-xl p-4 space-y-2 shadow-xl">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                Última reacción del ciclo metabólico
              </h5>
              <p className="text-xs font-mono text-zinc-300 leading-relaxed">
                › “{met.lastReaction}”
              </p>
            </div>
          </div>
        );
      })()}
    </aside>
  );
}
