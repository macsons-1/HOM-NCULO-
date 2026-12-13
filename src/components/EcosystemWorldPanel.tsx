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

  const tensionColor =
    ecosystem.globalTension > 70
      ? 'text-rose-400 border-rose-500/40 bg-rose-950/30'
      : ecosystem.globalTension > 40
      ? 'text-amber-400 border-amber-500/40 bg-amber-950/30'
      : 'text-emerald-400 border-emerald-500/40 bg-emerald-950/30';

  const defenseSystems = creature.defenseSystems || [];
  const dynamicSkills = creature.dynamicSkills || [];

  return (
    <div className="bg-[#0B0D14] border border-white/12 rounded-2xl p-4 sm:p-6 text-zinc-100 space-y-5 shadow-2xl">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Orbit className="w-5 h-5 text-[#38BDF8]" />
            <h3 className="font-serif text-lg sm:text-xl text-[#F6F4EF]">
              Ecosistema · Mundo en Expansión (Tier {worldTier} · {worldRadius.toFixed(1)}m)
            </h3>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Mundo vivo supervisado por la IA con mutaciones infinitas, sistemas de defensa y combate.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className={`pl-2.5 border-l-2 text-xs font-mono tabular-nums font-medium ${tensionColor} bg-transparent border-t-0 border-r-0 border-b-0`}>
            Tensión {ecosystem.globalTension}%
          </div>

          <button
            type="button"
            onClick={onRunSupervisorCycle}
            disabled={isLoading || isResting}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#151D2E] border border-[#38BDF8]/40 hover:bg-[#1D2A44] text-xs font-medium text-[#38BDF8] flex items-center gap-1.5 transition-colors disabled:opacity-50"
            title="Solicitar calibración a la IA Supervisora"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isLoading ? 'Calibrando...' : 'IA Supervisora'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Supervisor Directive Card */}
      <div className="bg-[#111624] border border-[#38BDF8]/30 rounded-xl p-3.5 sm:p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#38BDF8]">
          <Brain className="w-4 h-4 text-[#D4AF37]" />
          <span>Directiva de la IA de Control Supervisora</span>
        </div>
        <p className="text-xs sm:text-sm text-zinc-200 italic leading-relaxed">
          "{ecosystem.supervisorDirective}"
        </p>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#07080C] p-1.5 rounded-xl border border-white/8 text-xs font-medium">
        {[
          { id: 'dangers', label: `Depredadores (${ecosystem.dangerousCreatures.length})`, icon: ShieldAlert },
          { id: 'defenses', label: `Sistemas de Defensa (${defenseSystems.length})`, icon: Shield },
          { id: 'infinite_skills', label: `Skills & Mutaciones (${dynamicSkills.length})`, icon: Wand2 },
          { id: 'communities', label: `Comunidades (${ecosystem.communities.length})`, icon: Users },
          { id: 'conscious_beings', label: `Flora & Arácnidos (${ecosystem.consciousEntities.length})`, icon: Flower2 },
          { id: 'history', label: `Bitácora (${ecosystem.evasionHistory.length})`, icon: CheckCircle },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id as any)}
            className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === id
                ? 'bg-[#182136] border border-[#38BDF8]/40 text-[#F6F4EF]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: DANGEROUS CREATURES & COMBAT / EVASION */}
      {activeTab === 'dangers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ecosystem.dangerousCreatures.map((danger) => (
              <div
                key={danger.id}
                onClick={() => setSelectedDangerId(danger.id)}
                className={`cursor-pointer rounded-xl p-3.5 border transition-all ${
                  selectedDangerId === danger.id
                    ? 'border-[#EF4444] bg-[#1A1015]'
                    : danger.isEvaded
                    ? 'border-emerald-500/30 bg-[#0E1515]'
                    : 'border-white/10 bg-[#0E1018] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase text-rose-400">
                    Nivel {danger.threatLevel} · {danger.threatKind}
                  </span>
                  {danger.isEvaded ? (
                    <span className="text-[10px] font-mono tracking-wider text-emerald-400">
                      SUPERADO
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono tracking-wider text-rose-400">
                      ACECHANDO
                    </span>
                  )}
                </div>
                <h4 className="font-serif text-sm text-[#F6F4EF] mt-1">{danger.name}</h4>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{danger.description}</p>
                
                <div className="mt-3 flex items-center gap-2">
                  {!danger.isEvaded && (
                    <button
                      type="button"
                      disabled={combatLoadingId === danger.id || isResting}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCombat(danger.id);
                      }}
                      className="flex-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>{combatLoadingId === danger.id ? 'Luchando...' : 'Luchar / Defender'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Memory Evasion Box */}
          {activeDanger && (
            <div className="bg-[#121622] border border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-serif text-base text-[#F6F4EF] flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>Esquivar pacíficamente a {activeDanger.name} con Sabiduría</span>
                  </h4>
                  <p className="text-xs text-zinc-400">
                    Utiliza la verdad de tus memorias para neutralizar la amenaza y expandir el mundo.
                  </p>
                </div>
                <div className="text-xs font-mono text-zinc-400">
                  Afinidad requerida: <span className="text-[#38BDF8] font-semibold">{activeDanger.weaknessTrait}</span>
                </div>
              </div>

              {activeDanger.isEvaded ? (
                <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-4 text-xs text-emerald-300 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>Esta amenaza ya ha sido superada o esquivada.</span>
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <select
                    value={selectedMemoryKey}
                    onChange={(e) => setSelectedMemoryKey(e.target.value)}
                    className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#38BDF8]"
                  >
                    <option value="">-- Selecciona una memoria protectora ({availableMemories.length} disponibles) --</option>
                    {availableMemories.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.type === 'experience' ? 'Experiencia' : 'Papelera'}] {m.title}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleExecuteEvasion}
                    disabled={!selectedMemoryKey || isEvading || isResting}
                    className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#38BDF8] text-[#07080C] text-xs font-bold hover:brightness-110 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isEvading ? 'Irradiando sabiduría...' : 'Irradiar Conocimiento y Esquivar Peligro'}</span>
                  </button>
                </div>
              )}

              {evasionMessage && (
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                    evasionSuccess
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {evasionMessage}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEFENSE SYSTEMS & COMBAT FORGE */}
      {activeTab === 'defenses' && (
        <div className="space-y-4">
          <div className="bg-[#121622] border border-[#38BDF8]/30 rounded-xl p-4 sm:p-5 space-y-4">
            <h4 className="font-serif text-base text-[#F6F4EF] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#38BDF8]" />
              <span>Forjar Nuevo Sistema de Defensa Autónomo</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-xs text-zinc-300">Tipo de defensa:</label>
                <select
                  value={selectedDefenseKind}
                  onChange={(e) => setSelectedDefenseKind(e.target.value as DefenseSystemKind)}
                  className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-zinc-200"
                >
                  {DEFENSE_ARCHETYPE_CATALOG.map((arch) => (
                    <option key={arch.kind} value={arch.kind}>
                      {arch.label} (Poder base {arch.basePower})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">Título personalizado:</label>
                <input
                  type="text"
                  maxLength={50}
                  value={customDefenseTitle}
                  onChange={(e) => setCustomDefenseTitle(e.target.value)}
                  placeholder="Ej. Cúpula Lumínica"
                  className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-zinc-200"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isResting}
              onClick={() => void onForgeDefenseSystem(selectedDefenseKind, customDefenseTitle)}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-bold hover:bg-[#7DD3FC] transition-colors flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4" />
              <span>Forjar Sistema de Defensa y Expandir Hábitat</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {defenseSystems.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center border border-dashed border-white/10 rounded-xl md:col-span-2">
                No hay sistemas de defensa activos. Forja uno para proteger tu mundo en expansión.
              </p>
            ) : (
              defenseSystems.map((def) => (
                <div key={def.id} className="bg-[#0E111A] border border-white/10 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#38BDF8]">Nivel {def.level} · Rango orbital {def.orbitRadius}m</span>
                    <span className="text-emerald-400">Poder {def.power}</span>
                  </div>
                  <h4 className="font-serif text-sm text-[#F6F4EF]">{def.name}</h4>
                  <p className="text-xs text-zinc-300">{def.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INFINITE SKILLS & MUTATIONS FORGING */}
      {activeTab === 'infinite_skills' && (
        <div className="space-y-4">
          <form onSubmit={handleForgeInfinite} className="bg-[#121622] border border-[#D4AF37]/30 rounded-xl p-4 sm:p-5 space-y-3.5">
            <h4 className="font-serif text-base text-[#F6F4EF] flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#D4AF37]" />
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
                className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDefense}
                  onChange={(e) => setIncludeDefense(e.target.checked)}
                  className="rounded bg-[#080A10] border-white/20 text-[#D4AF37]"
                />
                <span>Incluir sistema de defensa táctico en la síntesis</span>
              </label>

              <button
                type="submit"
                disabled={forging || isResting}
                className="min-h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#38BDF8] text-[#07080C] text-xs font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>{forging ? 'Sintetizando...' : 'Injertar Adaptación Infinita'}</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-[#38BDF8]">
              Habilidades y Mutaciones Infinitas ({dynamicSkills.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dynamicSkills.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center border border-dashed border-white/10 rounded-xl md:col-span-2">
                  Aún no se han sintetizado adaptaciones infinitas. Usa el generador superior para crear la primera.
                </p>
              ) : (
                dynamicSkills.map((sk) => (
                  <div key={sk.id} className="bg-[#0E111A] border border-white/10 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#D4AF37]">{sk.category.toUpperCase()} · Nv.{sk.tier}</span>
                      <span className="text-[#38BDF8]">Poder {sk.powerScore}</span>
                    </div>
                    <h5 className="font-serif text-sm text-[#F6F4EF]">{sk.name}</h5>
                    <p className="text-xs text-zinc-300">{sk.description}</p>
                    <p className="text-[11px] text-zinc-400 italic">{sk.effectSummary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNITIES */}
      {activeTab === 'communities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ecosystem.communities.map((comm) => (
            <div key={comm.id} className="bg-[#0E111A] border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0" style={{ backgroundColor: comm.primaryHex }} />
                  <h4 className="font-serif text-sm font-medium text-[#F6F4EF]">{comm.name}</h4>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">{comm.population} seres</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{comm.description}</p>
              <p className="text-[11px] text-zinc-400 italic">"{comm.patternBehavior}"</p>
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-zinc-400">Resonancia social:</span>
                  <span className="text-[#38BDF8]">{comm.resonanceLevel}%</span>
                </div>
                <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${comm.resonanceLevel}%`, backgroundColor: comm.primaryHex }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: CONSCIOUS FLORA & ARACHNIDS */}
      {activeTab === 'conscious_beings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ecosystem.consciousEntities.map((entity) => (
            <div key={entity.id} className="bg-[#0E111A] border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {entity.kind === 'flora_sentient' ? <Flower2 className="w-4 h-4 text-emerald-400" /> : <Eye className="w-4 h-4 text-purple-400" />}
                  <h4 className="font-serif text-sm font-medium text-[#F6F4EF]">{entity.name}</h4>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">{entity.behaviorState}</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{entity.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-2.5">
          {ecosystem.evasionHistory.length === 0 ? (
            <p className="text-xs text-zinc-400 py-6 text-center border border-dashed border-white/10 rounded-xl">
              Aún no se han registrado eventos o evasiones en el hábitat.
            </p>
          ) : (
            ecosystem.evasionHistory.map((item) => (
              <div key={item.id} className="bg-[#0E111A] border border-emerald-500/20 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-serif font-medium text-emerald-400">{item.creatureName}</span>
                  <span className="font-mono text-[10px] text-zinc-500">{new Date(item.evadedAtIso).toLocaleDateString()}</span>
                </div>
                <p className="text-xs text-zinc-300"><span className="text-zinc-500">Acción:</span> "{item.memoryTitle}"</p>
                <p className="text-[11px] text-zinc-400 italic">{item.lessonUsed}</p>
                <div className="text-[11px] font-mono text-[#D4AF37] pt-1">
                  +{item.xpReward} XP · +{item.biomassReward} Biomasa
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
