import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Edit3,
  Link2,
  Network,
  Recycle,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, EXPECTATION_CATALOG } from '../engine/evolutionEngine';
import { detectContradictionsApi } from '../services/apiClient';
import type {
  EvolutionSnapshot,
  Experience,
  ExperienceCategory,
  HomunculusCreature,
  NarrativeTensionAudit,
  RecycledWasteEntry,
  RecycledWasteSource,
} from '../types/homunculus';

interface MemoryViewProps {
  creature: HomunculusCreature;
  snapshots: EvolutionSnapshot[];
  experiences: Experience[];
  recycledItems: RecycledWasteEntry[];
  initialMemory: string;
  birthDate: string;
  onUpdateExperience: (
    expId: string,
    updates: Pick<
      Experience,
      'title' | 'narrative' | 'context' | 'howItChangedMe' | 'approximateDate' | 'importance'
    >
  ) => Promise<void>;
  onDeleteExperience: (exp: Experience) => Promise<void>;
  onFeedTrashDirectly: (payload: {
    sourceType: RecycledWasteSource;
    title: string;
    content: string;
  }) => Promise<void>;
  onGoToExperiences: () => void;
}

export function MemoryView({
  creature,
  snapshots,
  experiences,
  recycledItems,
  initialMemory,
  birthDate,
  onUpdateExperience,
  onDeleteExperience,
  onFeedTrashDirectly,
  onGoToExperiences,
}: MemoryViewProps) {
  const [filterCat, setFilterCat] = useState<'all' | ExperienceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showSemanticMap, setShowSemanticMap] = useState(false);

  // Direct Recycling Bin quick feeder
  const [trashSource, setTrashSource] = useState<RecycledWasteSource>('trash_item');
  const [trashTitle, setTrashTitle] = useState('');
  const [trashContent, setTrashContent] = useState('');
  const [feedingTrash, setFeedingTrash] = useState(false);

  // Non-diagnostic narrative tension audit
  const [tensionAudit, setTensionAudit] = useState<NarrativeTensionAudit | null>(null);
  const [tensionLoading, setTensionLoading] = useState(false);
  const [tensionError, setTensionError] = useState<string | null>(null);

  // Edit/Delete control
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    narrative: '',
    context: '',
    howItChangedMe: '',
    approximateDate: '',
    importance: 3,
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current);
    };
  }, []);

  const expById = useMemo(() => {
    const map = new Map<string, Experience>();
    experiences.forEach((e) => map.set(e.id, e));
    return map;
  }, [experiences]);

  // Bidirectional semantic relations (AI relatedExperienceIds + shared core values)
  const semanticLinks = useMemo(() => {
    const links = new Map<string, Array<{ target: Experience; reason: string }>>();
    experiences.forEach((e) => links.set(e.id, []));

    for (let i = 0; i < experiences.length; i++) {
      const a = experiences[i];
      const explicitIds = new Set(a.aiAnalysis?.relatedExperienceIds || []);
      const aVals = new Set((a.aiAnalysis?.valuesExpressed || []).map((v) => v.toLowerCase()));

      for (let j = i + 1; j < experiences.length; j++) {
        const b = experiences[j];
        const bExplicit = new Set(b.aiAnalysis?.relatedExperienceIds || []);
        const isExplicit = explicitIds.has(b.id) || bExplicit.has(a.id);
        const sharedValue = (b.aiAnalysis?.valuesExpressed || []).find((v) =>
          aVals.has(v.toLowerCase())
        );

        if (isExplicit || sharedValue) {
          const reason = isExplicit
            ? 'Vínculo causal/temático'
            : `Valor compartido: ${sharedValue}`;
          links.get(a.id)?.push({ target: b, reason });
          links.get(b.id)?.push({ target: a, reason });
        }
      }
    }
    return links;
  }, [experiences]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return experiences.filter((e) => {
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (!q) return true;
      const inVals = (e.aiAnalysis?.valuesExpressed || []).some((v) =>
        v.toLowerCase().includes(q)
      );
      return (
        e.title.toLowerCase().includes(q) ||
        e.narrative.toLowerCase().includes(q) ||
        inVals
      );
    });
  }, [experiences, filterCat, searchQuery]);

  const focusMemory = (id: string) => {
    setFilterCat('all');
    setSearchQuery('');
    setHighlightedId(id);
    if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      document.getElementById(`memory-card-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      focusTimerRef.current = null;
    }, 60);
  };

  const handleAuditTensions = async () => {
    if (tensionLoading || experiences.length < 2) return;
    setTensionLoading(true);
    setTensionError(null);
    try {
      const res = await detectContradictionsApi({
        initialMemory: creature.initialMemory,
        seedCode: creature.seedCode,
        stage: creature.stage,
        evolutionLevel: creature.evolutionLevel,
        dna: creature.dna,
        experiences: experiences.slice(0, 24).map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category,
          approximateDate: e.approximateDate,
          narrative: e.narrative,
          howItChangedMe: e.howItChangedMe,
          values: e.aiAnalysis?.valuesExpressed || [],
        })),
        snapshots: snapshots.slice(0, 10).map((s) => ({
          versionNumber: s.versionNumber,
          milestoneTitle: s.milestoneTitle,
          stage: s.stage,
          learnedSummary: s.learnedSummary,
        })),
      });
      setTensionAudit(res);
    } catch (err) {
      setTensionError(
        err instanceof Error ? err.message : 'No se pudo completar el análisis de tensiones.'
      );
    } finally {
      setTensionLoading(false);
    }
  };

  const startEdit = (exp: Experience) => {
    setEditingId(exp.id);
    setConfirmDeleteId(null);
    setEditForm({
      title: exp.title,
      narrative: exp.narrative,
      context: exp.context,
      howItChangedMe: exp.howItChangedMe,
      approximateDate: exp.approximateDate,
      importance: exp.importance,
    });
  };

  const saveEdit = async (expId: string) => {
    if (!editForm.title.trim() || !editForm.narrative.trim() || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await onUpdateExperience(expId, {
        ...editForm,
        title: editForm.title.trim().slice(0, 140),
        narrative: editForm.narrative.trim().slice(0, 8000),
        approximateDate: editForm.approximateDate.slice(0, 40),
        howItChangedMe: editForm.howItChangedMe.slice(0, 2000),
        context: editForm.context.slice(0, 2000),
      });
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (exp: Experience) => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await onDeleteExperience(exp);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo reciclar el registro.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickTrashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trashContent.trim() || feedingTrash) return;
    setFeedingTrash(true);
    setActionError(null);
    try {
      await onFeedTrashDirectly({
        sourceType: trashSource,
        title: trashTitle.trim() || 'Elemento desechado en papelera',
        content: trashContent.trim(),
      });
      setTrashTitle('');
      setTrashContent('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error alimentando la papelera.');
    } finally {
      setFeedingTrash(false);
    }
  };

  // Constellation node coordinates for SVG Semantic Map
  const graphNodes = useMemo(() => {
    const list = experiences.slice(0, 14);
    const n = list.length;
    return list.map((exp, idx) => {
      const angle = (idx / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
      const rx = 210;
      const ry = 105;
      return {
        exp,
        x: 300 + Math.cos(angle) * rx,
        y: 145 + Math.sin(angle) * ry,
      };
    });
  }, [experiences]);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-28 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="font-serif text-3xl font-medium text-[#F6F4EF]">Memoria longitudinal</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Archivo persistente con relaciones semánticas y control total para editar, auditar o eliminar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {experiences.length >= 2 && (
            <>
              <button
                type="button"
                onClick={() => setShowSemanticMap((v) => !v)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  showSemanticMap
                    ? 'bg-[#38BDF8]/15 border-[#38BDF8]/45 text-[#BAE6FD]'
                    : 'bg-[#11131B] border-white/12 text-zinc-200 hover:border-white/25'
                }`}
              >
                <Network className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{showSemanticMap ? 'Ocultar mapa' : 'Mapa semántico'}</span>
              </button>

              <button
                type="button"
                onClick={handleAuditTensions}
                disabled={tensionLoading}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/12 bg-[#11131B] text-zinc-200 hover:border-[#D4AF37]/45 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{tensionLoading ? 'Auditando...' : 'Detectar tensiones'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onGoToExperiences}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors whitespace-nowrap"
          >
            Añadir experiencia
          </button>
        </div>
      </div>

      {/* Genesis Seed Anchor */}
      <div className="bg-[#11131B] border border-[#D4AF37]/25 rounded-2xl p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs text-[#D4AF37]">
          <span>Huella fundacional</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{birthDate}</span>
        </div>
        <p className="font-serif text-xl text-[#F6F4EF]">«{initialMemory}»</p>
      </div>

      {/* Direct Recycling Bin Feeder (Delete = Feed & Mutate) */}
      <form
        onSubmit={handleQuickTrashSubmit}
        className="bg-[#11131B] border border-[#38BDF8]/25 rounded-2xl p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Recycle className="w-4 h-4 text-[#38BDF8]" />
            <h3 className="text-sm font-medium text-[#F6F4EF]">
              Papelera de reciclaje directa (Eliminar = Alimentar y Mutar)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#D4AF37]">
            {creature.levelProgress?.totalDigestedCount ?? recycledItems.length} elementos digeridos
          </span>
        </div>
        <p className="text-xs text-zinc-400">
          Desecha borradores, fragmentos de archivo o notas que ya no quieras conservar: {creature.name || 'tu Homúnculo'} los absorberá como XP y biomasa alineados con tus expectativas.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={trashSource}
            onChange={(e) => setTrashSource(e.target.value as RecycledWasteSource)}
            className="min-h-[40px] rounded-xl bg-[#07080C] border border-white/12 px-3 text-xs text-[#F1F0EE]"
            aria-label="Tipo de residuo"
          >
            <option value="trash_item">Nota o borrador desechado</option>
            <option value="file_text">Texto de archivo reciclado</option>
            <option value="memory">Fragmento de recuerdo</option>
          </select>
          <input
            type="text"
            maxLength={120}
            value={trashTitle}
            onChange={(e) => setTrashTitle(e.target.value)}
            placeholder="Título del elemento a eliminar..."
            className="sm:col-span-2 min-h-[40px] rounded-xl bg-[#07080C] border border-white/12 px-3.5 text-xs text-[#F1F0EE] placeholder:text-zinc-500 focus:outline-none focus:border-[#38BDF8]/60"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <textarea
            rows={2}
            maxLength={3000}
            value={trashContent}
            onChange={(e) => setTrashContent(e.target.value)}
            placeholder="Pega aquí el texto o idea que deseas desechar en la papelera para mutar a la criatura..."
            className="flex-1 rounded-xl bg-[#07080C] border border-white/12 px-3.5 py-2 text-xs text-[#F1F0EE] placeholder:text-zinc-500 focus:outline-none focus:border-[#38BDF8]/60 resize-none"
          />
          <button
            type="submit"
            disabled={!trashContent.trim() || feedingTrash}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#38BDF8] text-[#07080C] text-xs font-semibold hover:bg-[#7DD3FC] transition-colors disabled:opacity-45 shrink-0 flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{feedingTrash ? 'Digiriendo...' : 'Tirar a papelera y mutar'}</span>
          </button>
        </div>
      </form>

      {/* Semantic Constellation Map */}
      {showSemanticMap && graphNodes.length >= 2 && (
        <div className="bg-[#0B0D14] border border-white/12 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#38BDF8] font-medium">
              Constelación semántica de acontecimientos ({graphNodes.length} nodos)
            </span>
            <span className="text-zinc-500">Toca un nodo para ir al recuerdo</span>
          </div>
          <svg
            viewBox="0 0 600 290"
            className="w-full h-64 rounded-xl bg-[#07080C] border border-white/8"
            role="img"
            aria-label="Mapa de relaciones semánticas entre experiencias"
          >
            {/* Central seed hub */}
            <circle cx="300" cy="145" r="10" fill="#D4AF37" fillOpacity="0.85" />
            <text x="300" y="168" textAnchor="middle" fill="#D4AF37" fontSize="9">
              {creature.seedCode}
            </text>

            {/* Edges between semantically linked experiences */}
            {graphNodes.map((nodeA, idx) =>
              graphNodes.slice(idx + 1).map((nodeB) => {
                const linksA = semanticLinks.get(nodeA.exp.id) || [];
                const linked = linksA.some((l) => l.target.id === nodeB.exp.id);
                if (!linked) return null;
                return (
                  <line
                    key={`${nodeA.exp.id}-${nodeB.exp.id}`}
                    x1={nodeA.x}
                    y1={nodeA.y}
                    x2={nodeB.x}
                    y2={nodeB.y}
                    stroke="#38BDF8"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                );
              })
            )}

            {/* Nodes */}
            {graphNodes.map(({ exp, x, y }) => {
              const isActive = highlightedId === exp.id;
              return (
                <g
                  key={exp.id}
                  onClick={() => focusMemory(exp.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1="300"
                    y1="145"
                    x2={x}
                    y2={y}
                    stroke="#FFFFFF"
                    strokeOpacity="0.08"
                    strokeWidth="1"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={isActive ? 9 : 6.5}
                    fill={isActive ? '#D4AF37' : '#38BDF8'}
                  />
                  <text
                    x={x}
                    y={y - 11}
                    textAnchor="middle"
                    fill="#E5E7EB"
                    fontSize="9"
                  >
                    {exp.title.slice(0, 18)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-200 hover:text-white shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Non-Diagnostic Narrative Contradiction / Tension Audit */}
      {tensionError && (
        <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
          {tensionError}
        </p>
      )}
      {tensionAudit && (
        <div className="bg-[#11131B] border border-[#D4AF37]/35 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-[#D4AF37] uppercase tracking-wider">
                Motor de tensiones narrativas (sin diagnóstico)
              </p>
              <p className="text-sm text-zinc-200 mt-1">{tensionAudit.overallSynthesis}</p>
            </div>
            <button
              type="button"
              onClick={() => setTensionAudit(null)}
              className="text-zinc-400 hover:text-white p-1"
              aria-label="Cerrar análisis de tensiones"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {tensionAudit.tensions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {tensionAudit.tensions.map((t, i) => (
                <div key={i} className="bg-[#0B0D14] border border-white/10 rounded-xl p-4 space-y-2 text-xs">
                  <p className="font-medium text-[#F6F4EF]">{t.title}</p>
                  <p className="text-[#38BDF8]">
                    {t.memoryATitle} ↔ {t.memoryBTitle}
                  </p>
                  <p className="text-zinc-300 leading-relaxed">{t.observation}</p>
                  <p className="text-[#D4AF37] italic">«{t.openQuestion}»</p>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-zinc-400 border-t border-white/8 pt-3">
            {tensionAudit.ethicalDisclaimer}
          </p>
        </div>
      )}

      {/* Search & Category Filter Bar */}
      {experiences.length > 0 && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en recuerdos por título, texto o valor..."
              className="w-full min-h-[42px] rounded-xl bg-[#11131B] border border-white/12 pl-10 pr-4 text-xs text-[#F1F0EE] placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]/60"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filterCat === 'all'
                  ? 'bg-[#1D2233] text-[#F6F4EF]'
                  : 'bg-[#11131B] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Todas ({experiences.length})
            </button>
            {(Object.keys(CATEGORY_LABELS) as ExperienceCategory[]).map((cat) => {
              const count = experiences.filter((e) => e.category === cat).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    filterCat === cat
                      ? 'bg-[#1D2233] text-[#F6F4EF]'
                      : 'bg-[#11131B] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {CATEGORY_LABELS[cat]} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Memories List or Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-[#11131B] border border-white/10 rounded-2xl p-10 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-[#D4AF37]/70 mx-auto" />
          <h3 className="font-serif text-2xl text-[#F6F4EF]">
            {experiences.length === 0 ? 'Aún no hay memorias aprobadas' : 'Sin coincidencias para este filtro'}
          </h3>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            {experiences.length === 0
              ? 'Comparte una experiencia en el módulo Experiencias para que el Homúnculo integre tus valores y aprendizajes.'
              : 'Prueba limpiando el buscador o seleccionando otra categoría.'}
          </p>
          {experiences.length === 0 && (
            <button
              type="button"
              onClick={onGoToExperiences}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors"
            >
              Relatar primera experiencia
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((exp) => {
            const isEditing = editingId === exp.id;
            const isDeleting = confirmDeleteId === exp.id;
            const isHighlighted = highlightedId === exp.id;
            const related = semanticLinks.get(exp.id) || [];

            return (
              <article
                id={`memory-card-${exp.id}`}
                key={exp.id}
                className={`bg-[#11131B] rounded-2xl p-5 sm:p-6 space-y-4 border transition-colors ${
                  isHighlighted ? 'border-[#D4AF37]/70' : 'border-white/10'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      maxLength={140}
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl bg-[#07080C] border border-white/15 px-3.5 text-sm text-[#F1F0EE]"
                    />
                    <textarea
                      rows={4}
                      maxLength={8000}
                      value={editForm.narrative}
                      onChange={(e) => setEditForm({ ...editForm, narrative: e.target.value })}
                      className="w-full rounded-xl bg-[#07080C] border border-white/15 px-3.5 py-2.5 text-sm text-[#F1F0EE]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="Fecha aproximada"
                        value={editForm.approximateDate}
                        onChange={(e) =>
                          setEditForm({ ...editForm, approximateDate: e.target.value })
                        }
                        className="w-full min-h-[40px] rounded-xl bg-[#07080C] border border-white/15 px-3 text-xs text-[#F1F0EE]"
                      />
                      <input
                        type="text"
                        maxLength={2000}
                        placeholder="Cómo me cambió"
                        value={editForm.howItChangedMe}
                        onChange={(e) =>
                          setEditForm({ ...editForm, howItChangedMe: e.target.value })
                        }
                        className="w-full min-h-[40px] rounded-xl bg-[#07080C] border border-white/15 px-3 text-xs text-[#F1F0EE]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[38px] px-3.5 rounded-lg border border-white/12 text-xs text-zinc-300 flex items-center gap-1.5"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancelar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(exp.id)}
                        disabled={busy}
                        className="min-h-[38px] px-4 rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Guardar cambios</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <span className="text-[#D4AF37]">{CATEGORY_LABELS[exp.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{exp.approximateDate || 'Fecha abierta'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Importancia {exp.importance}/5</span>
                        </div>
                        <h3 className="font-serif text-2xl font-medium text-[#F6F4EF] mt-1">
                          {exp.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!exp.disposedToTrash && (
                          <button
                            type="button"
                            onClick={() => startEdit(exp)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
                            aria-label="Editar memoria"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(isDeleting ? null : exp.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                          aria-label="Eliminar y alimentar"
                          title="Eliminar para alimentar al Homúnculo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isDeleting && (
                      <div className="bg-[#141724] border border-[#D4AF37]/40 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-zinc-200">
                          Al eliminar este registro, tu Homúnculo lo digerirá en la papelera evolutiva (+XP, +Biomasa y mutación hacia tus expectativas).
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-3 rounded-lg border border-white/15 text-xs text-zinc-200"
                          >
                            Conservar
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDelete(exp)}
                            disabled={busy}
                            className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold"
                          >
                            Eliminar y alimentar
                          </button>
                        </div>
                      </div>
                    )}

                    {exp.aiAnalysis?.aiKnowledgeCode && (
                      <div className="rounded-xl bg-[#07080C] border border-[#D4AF37]/25 px-4 py-3 space-y-1">
                        <p className="text-[10px] font-mono uppercase tracking-wider text-[#D4AF37]">
                          Código analítico IA · Fuente de conocimiento
                        </p>
                        <p className="font-mono text-xs text-zinc-200 leading-relaxed break-words">
                          {exp.aiAnalysis.aiKnowledgeCode}
                        </p>
                      </div>
                    )}

                    {exp.disposedToTrash ? (
                      <p className="text-xs text-zinc-500 italic">
                        Material original (fotos, video, voz y palabras) destruido en papelera evolutiva.
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
                          {exp.narrative}
                        </p>
                        {exp.howItChangedMe && (
                          <p className="text-xs text-zinc-400">
                            <strong className="text-zinc-200">Transformación declarada:</strong>{' '}
                            {exp.howItChangedMe}
                          </p>
                        )}
                      </>
                    )}

                    {/* Semantic Relations Links */}
                    {related.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <span className="text-zinc-400 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                          <span>Relacionado con:</span>
                        </span>
                        {related.slice(0, 4).map(({ target, reason }) => {
                          const exists = expById.has(target.id);
                          if (!exists) return null;
                          return (
                            <button
                              key={target.id}
                              type="button"
                              onClick={() => focusMemory(target.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#0B0D14] border border-white/12 text-[#BAE6FD] hover:border-[#38BDF8]/60 transition-colors"
                              title={reason}
                            >
                              {target.title}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/8 text-xs">
                      <div className="space-y-1">
                        <p className="text-[#38BDF8] font-medium">Qué aprendió el Homúnculo</p>
                        <p className="text-zinc-300 leading-relaxed">
                          {exp.aiAnalysis?.possibleLearnings?.join(' · ') || exp.aiAnalysis?.summary}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[#D4AF37] font-medium">
                          Valores e interpretaciones aún inciertas
                        </p>
                        <p className="text-zinc-300 leading-relaxed">
                          {exp.aiAnalysis?.valuesExpressed?.join(', ') || 'Valores en formación'} —{' '}
                          <span className="text-zinc-400">
                            {exp.aiAnalysis?.uncertaintyNote || 'Abierto a revisión.'}
                          </span>
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Recycled Waste Digestion Ledger */}
      {recycledItems.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-xl text-[#F6F4EF] flex items-center gap-2">
              <Recycle className="w-4 h-4 text-[#D4AF37]" />
              <span>Registro de digestiones en papelera ({recycledItems.length})</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recycledItems.slice(0, 24).map((waste) => (
              <div
                key={waste.id}
                className="bg-[#0B0D14] border border-white/10 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#F6F4EF] truncate">{waste.title}</span>
                  <span className="font-mono text-[#D4AF37] shrink-0">
                    +{waste.xpGained} XP · +{waste.biomassGained} bio
                  </span>
                </div>
                <p className="text-zinc-300 leading-relaxed">{waste.aiDigestSummary}</p>
                {waste.alignedExpectations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {waste.alignedExpectations.map((focusId) => (
                      <span
                        key={focusId}
                        className="px-2 py-0.5 rounded bg-[#151A28] border border-[#38BDF8]/30 text-[10px] text-[#BAE6FD]"
                      >
                        {EXPECTATION_CATALOG.find((e) => e.id === focusId)?.label || focusId}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
