import { useState } from 'react';
import { Bell, Shield, Sparkles, Trash2, X } from 'lucide-react';
import type { AccessLog, NotificationItem, PlanTier, UserProfile } from '../types/homunculus';
import { MacSonsFooter } from './MacSonsFooter';

interface PrivacySettingsModalProps {
  profile: UserProfile;
  accessLogs: AccessLog[];
  notifications: NotificationItem[];
  onClose: () => void;
  onUpdateSettings: (updates: Partial<UserProfile>) => Promise<void>;
  onUpdatePlan: (plan: PlanTier) => Promise<void>;
  onMarkNotifRead: (id: string) => Promise<void>;
  onEraseAccount: () => Promise<void>;
}

export function PrivacySettingsModal({
  profile,
  accessLogs,
  notifications,
  onClose,
  onUpdateSettings,
  onUpdatePlan,
  onMarkNotifRead,
  onEraseAccount,
}: PrivacySettingsModalProps) {
  const [confirmErase, setConfirmErase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const runSafe = async (fn: () => Promise<void>, fallbackMsg: string) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  const handleErase = async () => {
    setBusy(true);
    try {
      await runSafe(onEraseAccount, 'No se pudo eliminar la cuenta local.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#11131B] border border-white/12 rounded-2xl max-h-[86vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="font-serif text-2xl text-[#F6F4EF]">Privacidad, Avisos y Cuenta</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
            aria-label="Cerrar ajustes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {actionError && (
          <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
            {actionError}
          </p>
        )}

        {/* Account Identity */}
        <section className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-zinc-500">Nombre visible</p>
            <p className="text-[#F6F4EF] font-medium mt-0.5 truncate">{profile.displayName}</p>
          </div>
          <div>
            <p className="text-zinc-500">Usuario local</p>
            <p className="text-[#F6F4EF] font-mono mt-0.5 truncate">@{profile.username}</p>
          </div>
          <div>
            <p className="text-zinc-500">Persistencia</p>
            <p className="text-[#38BDF8] font-mono mt-0.5 truncate">100% en este dispositivo</p>
          </div>
        </section>

        {/* Strict Local Privacy Statement for Elimination Zone */}
        <section className="bg-[#151C2C]/70 border border-[#38BDF8]/30 rounded-xl p-4 text-xs text-zinc-300 space-y-2">
          <div className="flex items-center gap-2 font-medium text-[#BAE6FD]">
            <Shield className="w-4 h-4 text-[#38BDF8]" />
            <span>Privacidad de la Zona de Eliminación y Archivos</span>
          </div>
          <p className="leading-relaxed">
            Los archivos y descartes seleccionados en la <strong className="text-[#F6F4EF]">Zona de Eliminación</strong> se procesan de forma estricta, simbólica y local en tu dispositivo. Ningún archivo personal se sube jamás a servidores externos: únicamente se calcula su aporte de biomasa para alimentar y mutar al Homúnculo en tu entorno privado. Asimismo, el modo de <strong className="text-[#F6F4EF]">Presencia Ambiental Discreta</strong> permanece desactivado hasta que pulses activarlo y concedas permiso al navegador, sin conservar grabaciones ni video en bruto.
          </p>
        </section>

        {/* Notifications */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#F6F4EF] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#38BDF8]" />
              <span>Avisos de evolución</span>
            </h3>
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.notificationsEnabled}
                onChange={(e) =>
                  void runSafe(
                    () => onUpdateSettings({ notificationsEnabled: e.target.checked }),
                    'No se pudo guardar el ajuste de avisos.'
                  )
                }
                className="accent-[#D4AF37]"
              />
              <span>Activar avisos opcionales</span>
            </label>
          </div>
          {notifications.length > 0 ? (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() =>
                    !n.read &&
                    void runSafe(() => onMarkNotifRead(n.id), 'No se pudo marcar el aviso como leído.')
                  }
                  className={`rounded-xl p-3 border text-xs cursor-pointer transition-colors ${
                    n.read
                      ? 'bg-[#0B0D14] border-white/6 text-zinc-400'
                      : 'bg-[#161A26] border-[#38BDF8]/35 text-zinc-200'
                  }`}
                >
                  <p className="font-medium text-[#F6F4EF]">{n.title}</p>
                  <p className="mt-0.5">{n.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Sin avisos recientes.</p>
          )}
        </section>

        {/* Consent & Retention */}
        <section className="space-y-3 pt-4 border-t border-white/10">
          <h3 className="text-sm font-medium text-[#F6F4EF]">Consentimientos y retención</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center justify-between bg-[#0B0D14] border border-white/8 rounded-xl p-3 cursor-pointer">
              <span>Cámara voluntaria</span>
              <input
                type="checkbox"
                checked={profile.consentCamera}
                onChange={(e) =>
                  void runSafe(
                    () => onUpdateSettings({ consentCamera: e.target.checked }),
                    'No se pudo actualizar el permiso de cámara.'
                  )
                }
                className="accent-[#D4AF37]"
              />
            </label>
            <label className="flex items-center justify-between bg-[#0B0D14] border border-white/8 rounded-xl p-3 cursor-pointer">
              <span>Micrófono voluntario</span>
              <input
                type="checkbox"
                checked={profile.consentMic}
                onChange={(e) =>
                  void runSafe(
                    () => onUpdateSettings({ consentMic: e.target.checked }),
                    'No se pudo actualizar el permiso de micrófono.'
                  )
                }
                className="accent-[#D4AF37]"
              />
            </label>
            <label className="flex items-center justify-between bg-[#0B0D14] border border-white/8 rounded-xl p-3 cursor-pointer">
              <span>Modo privado por defecto</span>
              <input
                type="checkbox"
                checked={profile.privateModeDefault}
                onChange={(e) =>
                  void runSafe(
                    () => onUpdateSettings({ privateModeDefault: e.target.checked }),
                    'No se pudo actualizar el modo privado.'
                  )
                }
                className="accent-[#D4AF37]"
              />
            </label>
            <div className="flex items-center justify-between bg-[#0B0D14] border border-white/8 rounded-xl p-3">
              <span>Retención (días)</span>
              <select
                value={profile.retentionDays}
                onChange={(e) =>
                  void runSafe(
                    () => onUpdateSettings({ retentionDays: Number(e.target.value) }),
                    'No se pudo actualizar la retención.'
                  )
                }
                className="bg-[#171A24] text-zinc-200 rounded-lg px-2 py-1 text-xs border border-white/10"
              >
                <option value={0}>Indefinida (bajo tu control)</option>
                <option value={90}>90 días</option>
                <option value={365}>365 días</option>
              </select>
            </div>
          </div>
        </section>

        {/* Plan Architecture Readiness (Free vs Premium) */}
        <section className="space-y-3 pt-4 border-t border-white/10">
          <h3 className="text-sm font-medium text-[#F6F4EF] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <span>Arquitectura de capacidades ({profile.planTier === 'premium' ? 'Expandido' : 'Base'})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() =>
                void runSafe(() => onUpdatePlan('free'), 'No se pudo cambiar de arquitectura.')
              }
              className={`text-left rounded-xl p-3.5 border transition-colors ${
                profile.planTier === 'free'
                  ? 'bg-[#191D2B] border-[#D4AF37]/50'
                  : 'bg-[#0B0D14] border-white/8'
              }`}
            >
              <p className="font-medium text-[#F6F4EF]">Esencia Base (Free)</p>
              <p className="text-zinc-400 mt-1">
                1 criatura · Memoria completa local siempre disponible · Evolución inicial
              </p>
            </button>
            <button
              type="button"
              onClick={() =>
                void runSafe(() => onUpdatePlan('premium'), 'No se pudo cambiar de arquitectura.')
              }
              className={`text-left rounded-xl p-3.5 border transition-colors ${
                profile.planTier === 'premium'
                  ? 'bg-[#191D2B] border-[#D4AF37]/50'
                  : 'bg-[#0B0D14] border-white/8'
              }`}
            >
              <p className="font-medium text-[#F6F4EF]">Archivo Ampliado (Premium)</p>
              <p className="text-zinc-400 mt-1">
                Evolución visual ampliada · Historial completo · Mayor capacidad conversacional
              </p>
            </button>
          </div>
        </section>

        {/* Access Log */}
        <section className="space-y-2 pt-4 border-t border-white/10">
          <h3 className="text-sm font-medium text-[#F6F4EF]">Historial reciente de accesos y cambios</h3>
          <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs">
            {accessLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between bg-[#0B0D14] border border-white/6 rounded-lg px-3 py-2"
              >
                <span className="text-zinc-200 font-medium">{log.action}</span>
                <span className="text-zinc-400 truncate max-w-[60%]">{log.detail}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Account Erase Control */}
        <section className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
          {!confirmErase ? (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar cuenta y recuerdos</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="min-h-[38px] px-3 rounded-lg border border-white/15 text-xs text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleErase}
                disabled={busy}
                className="min-h-[38px] px-3.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Confirmar borrado definitivo
              </button>
            </div>
          )}
        </section>

        {/* MacSons Trademark Dedication Footer Badge inside Modal */}
        <MacSonsFooter compact />
      </div>
    </div>
  );
}
