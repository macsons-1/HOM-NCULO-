import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { Bell, FileUp, Plus, Trash2, X, Sparkles, Shield, AlertTriangle } from 'lucide-react';
import { extractFileMetadata, describeMetadata, type FileMetadataResult } from '../utils/fileMetadata';
import { deleteOriginals, isNativeDeletionAvailable, type DeletionMode } from '../services/deletionBridge';
import type { RecycledWasteEntry } from '../types/homunculus';

export interface EliminationRecord {
  id: string;
  label: string;
  kind: 'archivo_local' | 'nota_descarte';
  sizeBytes?: number;
  createdAt: string;
  metadata?: FileMetadataResult;
}

export interface StagedEliminationItem {
  id: string;
  label: string;
  kind: 'archivo_local' | 'nota_descarte';
  metadata?: FileMetadataResult;
  sizeBytes?: number;
  biomassYield: number;
  createdAt: string;
}

interface EliminationZoneProps {
  ownerId?: string;
  biomass: number;
  lastFedAtIso: string;
  isResting?: boolean;
  recycledItems?: RecycledWasteEntry[];
  onFeedFromElimination: (records: EliminationRecord[]) => Promise<boolean | void> | boolean | void;
  onDailyHungerAlert?: (message: string) => void;
}

function getTodayKey(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function makeRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // fallback
    }
  }
  return `elim-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function computeEstimatedYield(kind: 'archivo_local' | 'nota_descarte', label: string, sizeBytes?: number): number {
  if (kind === 'archivo_local') {
    const kb = typeof sizeBytes === 'number' ? Math.max(1, sizeBytes / 1024) : 10;
    return Math.round((8 + Math.min(45, Math.sqrt(kb) * 2.5)) * 10) / 10;
  }
  const chars = label.trim().length;
  return Math.round((6 + Math.min(30, chars * 0.35)) * 10) / 10;
}

export const EliminationZone: React.FC<EliminationZoneProps> = ({
  ownerId = 'local',
  biomass,
  lastFedAtIso,
  isResting = false,
  recycledItems = [],
  onFeedFromElimination,
  onDailyHungerAlert,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const alertCbRef = useRef(onDailyHungerAlert);
  alertCbRef.current = onDailyHungerAlert;

  const trashToggleStorageKey = `homunculus_use_system_trash_v1_${ownerId}`;
  const [useSystemTrash, setUseSystemTrash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = localStorage.getItem(trashToggleStorageKey);
      if (stored !== null) return stored === 'true';
    } catch {
      // ignore
    }
    return true;
  });

  const [noteInput, setNoteInput] = useState('');
  const [stagedItems, setStagedItems] = useState<StagedEliminationItem[]>([]);
  const [dailyNotice, setDailyNotice] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const nativeAvailable = isNativeDeletionAvailable();

  // Guardar toggle de papelera en localStorage
  useEffect(() => {
    try {
      localStorage.setItem(trashToggleStorageKey, String(useSystemTrash));
    } catch {
      // ignore
    }
  }, [useSystemTrash, trashToggleStorageKey]);

  // Aviso diario de hambre con serviceWorker o Notification API con timeout y respaldo
  useEffect(() => {
    const alertKey = `homunculus_daily_hunger_alert_v3_${ownerId}`;
    const today = getTodayKey();
    let alreadyNotifiedToday = false;
    try {
      alreadyNotifiedToday = localStorage.getItem(alertKey) === today;
    } catch {
      alreadyNotifiedToday = false;
    }
    if (alreadyNotifiedToday) return;

    const lastFedMs = Date.parse(lastFedAtIso);
    const hoursSinceFed = Number.isFinite(lastFedMs)
      ? (Date.now() - lastFedMs) / (1000 * 60 * 60)
      : 24;

    if (hoursSinceFed >= 20 || biomass < 20) {
      try {
        localStorage.setItem(alertKey, today);
      } catch {
        // ignore
      }
      const msg =
        'Aviso diario: tu Homúnculo necesita alimento. Revisa la zona de eliminación para alimentar a la criatura con nuevos descartes.';
      setDailyNotice(msg);
      alertCbRef.current?.(msg);

      if (typeof window !== 'undefined') {
        const triggerNotification = async () => {
          let shown = false;
          if ('serviceWorker' in navigator) {
            try {
              const reg = await Promise.race([
                navigator.serviceWorker.ready,
                new Promise<ServiceWorkerRegistration | undefined>((_, rej) =>
                  setTimeout(() => rej(new Error('SW timeout')), 3000)
                ),
              ]);
              if (reg && typeof reg.showNotification === 'function') {
                await reg.showNotification('Homúnculo necesita alimento', {
                  body: msg,
                  icon: '/icon.svg',
                });
                shown = true;
              }
            } catch {
              // ServiceWorker ready timeout or not active
            }
          }

          if (!shown && 'Notification' in window) {
            if (Notification.permission === 'granted') {
              try {
                new Notification('Homúnculo necesita alimento', { body: msg });
              } catch {
                // ignore
              }
            } else if (Notification.permission === 'default') {
              void Notification.requestPermission()
                .then((perm) => {
                  if (perm === 'granted') {
                    new Notification('Homúnculo necesita alimento', { body: msg });
                  }
                })
                .catch(() => {});
            }
          }
        };
        void triggerNotification();
      }
    }
  }, [ownerId, biomass, lastFedAtIso]);

  const handleFilesSelected = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;

    const newStaged: StagedEliminationItem[] = [];
    for (const file of arr) {
      const meta = await extractFileMetadata(file);
      const desc = describeMetadata(meta);
      newStaged.push({
        id: makeRecordId(),
        label: desc,
        kind: 'archivo_local',
        metadata: meta,
        sizeBytes: file.size,
        biomassYield: computeEstimatedYield('archivo_local', desc, file.size),
        createdAt: new Date().toISOString(),
      });
    }

    setStagedItems((prev) => [...newStaged, ...prev]);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleFilesSelected(e.target.files);
    }
    e.target.value = '';
  };

  const handleAddNoteToZone = () => {
    const clean = noteInput.trim();
    if (!clean) return;

    const yieldVal = computeEstimatedYield('nota_descarte', clean);
    const entry: StagedEliminationItem = {
      id: makeRecordId(),
      label: clean,
      kind: 'nota_descarte',
      biomassYield: yieldVal,
      createdAt: new Date().toISOString(),
    };

    setStagedItems((prev) => [entry, ...prev]);
    setNoteInput('');
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  }, []);

  const totalProjectedYield = stagedItems.reduce((acc, item) => acc + item.biomassYield, 0);

  const handleConfirmEliminationAndFeed = async () => {
    if (stagedItems.length === 0 || isProcessing || isResting) return;
    setIsProcessing(true);
    setStatusFeedback(null);

    try {
      // 1. Alimentar al Homúnculo primero
      const feedPayload: EliminationRecord[] = stagedItems.map((item) => ({
        id: item.id || makeRecordId(),
        label: item.kind === 'archivo_local' && item.metadata ? `Archivo descartado del dispositivo (solo metadatos): ${describeMetadata(item.metadata)}` : item.label,
        kind: item.kind,
        sizeBytes: item.sizeBytes,
        createdAt: item.createdAt || new Date().toISOString(),
        metadata: item.metadata,
      }));

      const feedResult = await onFeedFromElimination(feedPayload);
      const feedSuccess = feedResult !== false;

      if (!feedSuccess) {
        setStatusFeedback('Error: La alimentación falló. No se eliminó ningún archivo original.');
        setIsProcessing(false);
        return;
      }

      // 2. Si la alimentación fue exitosa, verificar si estamos en entorno nativo Android
      if (nativeAvailable) {
        // Recolectar URIs de archivos locales si existen
        const uris = stagedItems
          .filter((i) => i.kind === 'archivo_local')
          .map((i) => (i as unknown as { uri?: string }).uri)
          .filter((u): u is string => typeof u === 'string' && u.length > 0);

        if (uris.length > 0) {
          const mode: DeletionMode = useSystemTrash ? 'system_trash' : 'permanent';
          const delRes = await deleteOriginals(uris, mode);
          if (delRes.userDenied) {
            setStatusFeedback('Alimentación exitosa. Los archivos originales se conservaron porque cancelaste la confirmación de Android.');
          } else if (delRes.deletedUris.length > 0) {
            const modeText = mode === 'system_trash' ? 'movidos a la papelera de Android' : 'eliminados de forma definitiva (real e irreversible)';
            setStatusFeedback(`Alimentación exitosa. ${delRes.deletedUris.length} de ${uris.length} originales ${modeText}.`);
          } else {
            setStatusFeedback('Alimentación exitosa. El sistema Android no permitió o no completó el borrado de los originales.');
          }
        } else {
          setStatusFeedback('Alimentación exitosa con notas de descarte (sin archivos locales adjuntos).');
        }
      } else {
        // Mensaje honesto para la Web (PWA)
        setStatusFeedback('Alimentación exitosa. Nota: El archivo original NO se elimina en la versión web (limitación del navegador): bórralo tú desde tu galería o app de archivos.');
      }

      setStagedItems([]);
      setDailyNotice(null);
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Error procesando la zona de eliminación.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Panel de Bondades calculado con datos reales de RecycledWasteEntry
  const bondStats = useMemo(() => {
    const totalCount = recycledItems.length;
    const totalBiomass = recycledItems.reduce((acc, r) => acc + (r.biomassGained || 0), 0);
    const totalXp = recycledItems.reduce((acc, r) => acc + (r.xpGained || 0), 0);
    const recentSummaries = recycledItems.slice(0, 5).map((r) => r.aiDigestSummary || r.title);
    return {
      totalCount,
      totalBiomass: Math.round(totalBiomass * 10) / 10,
      totalXp,
      recentSummaries,
    };
  }, [recycledItems]);

  return (
    <div className="space-y-6">
      <section
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl border transition-all bg-[#11131B] p-4 sm:p-5 text-zinc-100 space-y-4 ${
          isDragging ? 'border-[#38BDF8] bg-[#151c2c]' : 'border-white/12'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-medium text-[#F6F4EF] flex items-center gap-2">
              <span>Zona de Eliminación Directa</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30">
                Privacidad por diseño (solo metadatos)
              </span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Arrastra archivos o escribe notas: el Homúnculo asimila su verdad sin leer tus contenidos privados.
            </p>
          </div>
          <span className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-xs font-mono text-emerald-300">
            Biomasa actual: {Math.floor(biomass)}
          </span>
        </div>

        {dailyNotice && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <Bell className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{dailyNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setDailyNotice(null)}
              className="text-amber-300 hover:text-white shrink-0"
              aria-label="Cerrar aviso diario"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {statusFeedback && (
          <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-xs text-sky-200 flex items-start justify-between gap-3">
            <span>{statusFeedback}</span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="text-sky-300 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Interruptor de papelera Android (solo nativo o visible en ajustes) */}
        <div className="rounded-xl bg-[#07080C] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="font-medium text-[#F6F4EF] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Modo de eliminación en Android nativo</span>
            </span>
            <p className="text-[11px] text-zinc-400">
              {useSystemTrash
                ? 'Los archivos se envían a la papelera del sistema (recuperables).'
                : 'Eliminación REAL e irreversible: los originales se borrarán de inmediato.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setUseSystemTrash(true)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                useSystemTrash
                  ? 'bg-[#38BDF8] text-[#07080C] font-semibold'
                  : 'bg-[#171A24] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Papelera del sistema
            </button>
            <button
              type="button"
              onClick={() => setUseSystemTrash(false)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                !useSystemTrash
                  ? 'bg-rose-600 text-white font-semibold'
                  : 'bg-[#171A24] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Permanente
            </button>
          </div>
        </div>

        {!useSystemTrash && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>Advertencia: Eliminación REAL e irreversible. Los originales seleccionados se borrarán sin pasar por papelera.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFileInputChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] rounded-xl bg-[#1A1F2D] border border-white/12 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:border-white/25 flex items-center gap-2 transition-colors"
          >
            <FileUp className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Elegir archivos locales (solo metadatos)</span>
          </button>
          <span className="text-[11px] text-zinc-500 hidden sm:inline">o arrástralos aquí</span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddNoteToZone();
              }
            }}
            placeholder="Escribir recuerdo, tarea o dato a descartar..."
            className="flex-1 min-h-[38px] rounded-xl border border-white/10 bg-[#07080C] px-3 py-2 text-xs text-[#F6F4EF] placeholder:text-zinc-500 focus:outline-none focus:border-[#38BDF8]/50"
          />
          <button
            type="button"
            onClick={handleAddNoteToZone}
            className="min-h-[38px] rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 px-3.5 py-2 text-xs font-medium text-[#BAE6FD] hover:bg-[#38BDF8]/25 flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir</span>
          </button>
        </div>

        {stagedItems.length > 0 && (
          <div className="space-y-3 pt-1 border-t border-white/8">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Elementos en cola de eliminación:</span>
              <span className="font-mono text-[#D4AF37] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                Biomasa proyectada: +{Math.round(totalProjectedYield * 10) / 10}
              </span>
            </div>

            <ul className="max-h-44 space-y-1.5 overflow-y-auto text-xs pr-0.5">
              {stagedItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#07080C] border border-white/8 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" />
                    <span className="truncate text-zinc-200">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[11px] text-[#D4AF37]">
                      +{item.biomassYield} bio
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setStagedItems((prev) => prev.filter((x) => x.id !== item.id))
                      }
                      className="text-[11px] text-rose-300 hover:text-rose-200"
                      aria-label={`Quitar ${item.label}`}
                    >
                      Quitar
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <button
              type="button"
              disabled={isProcessing || isResting}
              onClick={() => void handleConfirmEliminationAndFeed()}
              className="w-full min-h-[42px] rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#07080C] hover:bg-[#E2C258] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors shadow-lg"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {isProcessing
                  ? 'Fagocitando y mutando...'
                  : isResting
                    ? 'En reposo circadiano'
                    : nativeAvailable
                      ? `Eliminar y alimentar (${stagedItems.length}) · +${Math.round(totalProjectedYield * 10) / 10} biomasa`
                      : `Alimentar con metadatos (${stagedItems.length}) · +${Math.round(totalProjectedYield * 10) / 10} biomasa`}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Panel de Bondades */}
      <section className="rounded-2xl border border-white/10 bg-[#0B0D14] p-4 sm:p-5 text-zinc-100 space-y-3">
        <h4 className="font-serif text-lg font-medium text-[#F6F4EF] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D4AF37]" />
          <span>Panel de Bondades y Aprendizaje del Homúnculo</span>
        </h4>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Soltar lo que ya no necesitas permite que la entidad aprenda de tus patrones con privacidad por diseño (solo metadatos) y eliminación consciente.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#11131B] border border-white/8 rounded-xl p-3 text-center">
            <p className="text-[11px] text-zinc-500">Descartes digeridos</p>
            <p className="font-mono text-lg font-semibold text-[#F6F4EF] mt-0.5">{bondStats.totalCount}</p>
          </div>
          <div className="bg-[#11131B] border border-white/8 rounded-xl p-3 text-center">
            <p className="text-[11px] text-zinc-500">Biomasa ganada</p>
            <p className="font-mono text-lg font-semibold text-[#38BDF8] mt-0.5">+{bondStats.totalBiomass}</p>
          </div>
          <div className="bg-[#11131B] border border-white/8 rounded-xl p-3 text-center">
            <p className="text-[11px] text-zinc-500">XP acumulada</p>
            <p className="font-mono text-lg font-semibold text-[#D4AF37] mt-0.5">+{bondStats.totalXp}</p>
          </div>
          <div className="bg-[#11131B] border border-white/8 rounded-xl p-3 text-center">
            <p className="text-[11px] text-zinc-500">Privacidad</p>
            <p className="font-mono text-xs font-semibold text-emerald-400 mt-1">100% Local</p>
          </div>
        </div>

        {bondStats.recentSummaries.length > 0 && (
          <div className="space-y-1.5 pt-2">
            <p className="text-xs font-medium text-zinc-300">Lo que aprendí recientemente:</p>
            <ul className="space-y-1 text-xs text-zinc-400 max-h-32 overflow-y-auto">
              {bondStats.recentSummaries.map((summary: string, idx: number) => (
                <li key={idx} className="flex items-start gap-2 bg-[#11131B] border border-white/6 rounded-lg px-3 py-2">
                  <span className="text-[#D4AF37] mt-0.5">▪</span>
                  <span className="truncate sm:whitespace-normal">{summary}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};
