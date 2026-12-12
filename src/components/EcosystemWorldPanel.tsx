import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle,
  Eye,
  Flower2,
  Heart,
  Orbit,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
  X,
} from 'lucide-react';
import type {
  DangerousCreature,
  EcosystemSupervisorState,
  Experience,
  HomunculusCreature,
  RecycledWasteEntry,
  SocialCommunityNode,
  TraitKey,
} from '../types/homunculus';
import { evaluateMemoryEvasion } from '../engine/ecosystemEngine';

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
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'communities' | 'conscious_beings' | 'dangers' | 'history'>('dangers');
  const [selectedDangerId, setSelectedDangerId] = useState<string>(
    ecosystem.dangerousCreatures.find((d) => !d.isEvaded)?.id || ecosystem.dangerousCreatures[0]?.id || ''
  );
  const [selectedMemoryKey, setSelectedMemoryKey] = useState<string>('');
  const [evasionMessage, setEvasionMessage] = useState<string | null>(null);
  const [evasionSuccess, setEvasionSuccess] = useState<boolean | null>(null);
  const [isEvading, setIsEvading] = useState(false);

  const activeDanger = ecosystem.dangerousCreatures.find((d) => d.id === selectedDangerId);

  // Available memory sources for evasion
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

  const tensionColor =
    ecosystem.globalTension > 70
      ? 'text-rose-400 border-rose-500/40 bg-rose-950/30'
      : ecosystem.globalTension > 40
      ? 'text-amber-400 border-amber-500/40 bg-amber-950/30'
      : 'text-emerald-400 border-emerald-500/40 bg-emerald-950/30';

  return (
    <div className="bg-[#0B0D14] border border-white/12 rounded-2xl p-4 sm:p-6 text-zinc-100 space-y-5 shadow-2xl">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Orbit className="w-5 h-5 text-[#38BDF8]" />
            <h3 className="font-serif text-lg sm:text-xl text-[#F6F4EF]">
              Ecosistema Consciente & Comunidades
            </h3>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Mundo vivo con patrones sociales actuales, flora y arácnidos sintientes supervisado por la IA.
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
              title="Cerrar panel"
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
          { id: 'communities', label: `Comunidades (${ecosystem.communities.length})`, icon: Users },
          { id: 'conscious_beings', label: `Flora & Arácnidos (${ecosystem.consciousEntities.length})`, icon: Flower2 },
          { id: 'history', label: `Bitácora de Evasión (${ecosystem.evasionHistory.length})`, icon: CheckCircle },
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

      {/* TAB 1: DANGEROUS CREATURES & MEMORY EVASION */}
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
                      ESQUIVADA
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono tracking-wider text-rose-400">
                      ACECHANDO
                    </span>
                  )}
                </div>
                <h4 className="font-serif text-sm text-[#F6F4EF] mt-1">{danger.name}</h4>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{danger.description}</p>
                <div className="mt-2.5 pt-2 border-t border-white/8 text-[11px] text-amber-300/90 flex items-center gap-1">
                  <Shield className="w-3 h-3 shrink-0" />
                  <span className="truncate">Debilidad: {danger.weaknessConcept}</span>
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
                    <span>Esquivar a {activeDanger.name} mediante Sabiduría</span>
                  </h4>
                  <p className="text-xs text-zinc-400">
                    La criatura no ataca: utiliza la verdad de sus memorias aprendidas para neutralizar la amenaza y ganar XP/biomasa.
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
                    <span>Esta criatura ya ha sido esquivada pacíficamente.</span>
                  </p>
                  <p className="text-zinc-400">
                    Último recuerdo utilizado: "{activeDanger.lastEvadedWithMemoryTitle || 'Memoria de Resiliencia'}"
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Selecciona un recuerdo o descarte reciclado de tu banco de memorias:
                    </label>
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
                  </div>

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

      {/* TAB 2: COMMUNITIES (CURRENT SOCIAL PATTERNS) */}
      {activeTab === 'communities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ecosystem.communities.map((comm) => (
            <div
              key={comm.id}
              className="bg-[#0E111A] border border-white/10 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: comm.primaryHex }}
                  />
                  <h4 className="font-serif text-sm font-medium text-[#F6F4EF]">{comm.name}</h4>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  {comm.population} seres
                </span>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">{comm.description}</p>
              <p className="text-[11px] text-zinc-400 italic">"{comm.patternBehavior}"</p>

              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-zinc-400">Resonancia social:</span>
                  <span className="text-[#38BDF8]">{comm.resonanceLevel}%</span>
                </div>
                <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${comm.resonanceLevel}%`,
                      backgroundColor: comm.primaryHex,
                    }}
                  />
                </div>
              </div>

              <div className="pt-1.5 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>Virtud armónica: {comm.idealVirtue}</span>
                <span>Pos: ({comm.posX.toFixed(1)}, {comm.posZ.toFixed(1)})</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: CONSCIOUS FLORA & SENTIENT ARACHNIDS */}
      {activeTab === 'conscious_beings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ecosystem.consciousEntities.map((entity) => (
            <div
              key={entity.id}
              className="bg-[#0E111A] border border-white/10 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {entity.kind === 'flora_sentient' ? (
                    <Flower2 className="w-4 h-4 text-emerald-400" />
                  ) : entity.kind === 'arachnid_weaver' ? (
                    <Eye className="w-4 h-4 text-purple-400" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-yellow-400" />
                  )}
                  <h4 className="font-serif text-sm font-medium text-[#F6F4EF]">{entity.name}</h4>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  {entity.behaviorState}
                </span>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">{entity.message}</p>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono text-zinc-400">
                <div>Consciencia: <span className="text-emerald-400 font-semibold">{entity.awarenessLevel}%</span></div>
                <div>Resonancia con Homúnculo: <span className="text-[#38BDF8] font-semibold">{entity.resonanceWithHomunculus}%</span></div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: EVASION HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-2.5">
          {ecosystem.evasionHistory.length === 0 ? (
            <p className="text-xs text-zinc-400 py-6 text-center border border-dashed border-white/10 rounded-xl">
              Aún no se han registrado evasiones mnemónicas. Cuando un depredador aceche, utiliza un recuerdo para esquivarlo.
            </p>
          ) : (
            ecosystem.evasionHistory.map((item) => (
              <div
                key={item.id}
                className="bg-[#0E111A] border border-emerald-500/20 rounded-xl p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-serif font-medium text-emerald-400">{item.creatureName} esquivado</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {new Date(item.evadedAtIso).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-zinc-300">
                  <span className="text-zinc-500">Memoria:</span> "{item.memoryTitle}"
                </p>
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
