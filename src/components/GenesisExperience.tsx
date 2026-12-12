import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { MacSonsFooter } from './MacSonsFooter';
import { EXPECTATION_CATALOG } from '../engine/evolutionEngine';
import { playGenesisResonance } from '../utils/audioAnalyzer';
import type { ExpectationFocus } from '../types/homunculus';

interface GenesisExperienceProps {
  isAuthenticated: boolean;
  userName: string;
  username?: string;
  existingUsernames?: string[];
  authLoading: boolean;
  onRegisterLocal: (data: {
    username: string;
    displayName: string;
    password: string;
  }) => Promise<void>;
  onLoginLocal: (data: { username: string; password: string }) => Promise<void>;
  onCreateSeed: (
    initialMemory: string,
    expectations: { focuses: ExpectationFocus[]; customIntent: string }
  ) => Promise<void>;
  onSignOut?: () => Promise<void> | void;
  errorMessage: string | null;
}

const SUGGESTED_SPARKS = [
  'Aprendí más de una pérdida inesperada que de mis victorias.',
  'Siento curiosidad por quién sería si dejara de exigirme perfección.',
  'Quiero recordar lo que me conmueve antes de que la rutina lo cubra.',
];

export function GenesisExperience({
  isAuthenticated,
  userName,
  username,
  existingUsernames = [],
  authLoading,
  onRegisterLocal,
  onLoginLocal,
  onCreateSeed,
  onSignOut,
  errorMessage,
}: GenesisExperienceProps) {
  const [authMode, setAuthMode] = useState<'register' | 'login'>(
    existingUsernames.length > 0 ? 'login' : 'register'
  );
  const [usernameInput, setUsernameInput] = useState(existingUsernames[0] || '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [initialMemory, setInitialMemory] = useState('');
  const [selectedFocuses, setSelectedFocuses] = useState<ExpectationFocus[]>([
    'agudeza',
    'percepcion',
  ]);
  const [customIntent, setCustomIntent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    playGenesisResonance(authMode === 'register' ? 220 : 196);
    if (authMode === 'register') {
      await onRegisterLocal({
        username: usernameInput.trim(),
        displayName: displayName.trim(),
        password,
      });
    } else {
      await onLoginLocal({
        username: usernameInput.trim(),
        password,
      });
    }
  };

  const toggleFocus = (focus: ExpectationFocus) => {
    setSelectedFocuses((prev) => {
      if (prev.includes(focus)) {
        return prev.length > 1 ? prev.filter((f) => f !== focus) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), focus];
      }
      return [...prev, focus];
    });
  };

  const handleAwaken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initialMemory.trim() || submitting) return;
    setSubmitting(true);
    playGenesisResonance(261.63);
    try {
      await onCreateSeed(initialMemory.trim(), {
        focuses: selectedFocuses,
        customIntent:
          customIntent.trim() ||
          'Mutar a partir de lo que decido reciclar y soltar cada día.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#05060A] text-[#F1F0EE] flex flex-col items-center justify-center px-4 sm:px-6 py-10 relative overflow-x-hidden overflow-y-auto">
      {/* Subtle top action bar with PWA Download */}
      <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-6 relative z-10">
        <span className="text-xs tracking-[0.26em] uppercase text-[#D4AF37]/85 font-medium">
          HOMÚNCULO
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => playGenesisResonance(220)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 text-zinc-300 hover:text-white hover:border-white/25 transition-colors flex items-center gap-1.5 text-xs whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="hidden sm:inline">Pulso</span>
          </button>
          <PWAInstallButton />
          {isAuthenticated && onSignOut && (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 text-zinc-300 hover:text-white hover:border-white/25 transition-colors flex items-center gap-1.5 text-xs whitespace-nowrap"
              title="Cerrar sesión o cambiar de cuenta"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle atmospheric radial glow around central particle */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.11) 0%, rgba(76, 29, 149, 0.08) 28%, rgba(5, 6, 10, 0) 64%)',
        }}
      />

      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center my-auto">
        {/* Luminous Primordial Particle */}
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: submitting ? 1.35 : 1, opacity: 1 }}
          transition={{ duration: submitting ? 0.9 : 1.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative mb-6 flex items-center justify-center"
        >
          <motion.div
            animate={{
              scale: submitting ? [1, 2.4, 3.2] : [1, 1.35, 1],
              opacity: submitting ? [0.7, 0.25, 0] : [0.22, 0.06, 0.22],
            }}
            transition={{
              duration: submitting ? 1.4 : 5.2,
              repeat: Infinity,
              ease: 'easeOut',
            }}
            className="absolute w-24 h-24 rounded-full border border-[#38BDF8]/40"
          />
          <motion.div
            animate={{
              scale: submitting ? [0.8, 1.9, 2.6] : [1, 1.18, 1],
              opacity: submitting ? [0.85, 0.4, 0] : [0.45, 0.85, 0.45],
            }}
            transition={{
              duration: submitting ? 1.2 : 4.5,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="w-20 h-20 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(212,175,55,0.18) 45%, rgba(7,8,12,0) 72%)',
            }}
          />
          <div
            className="absolute w-3.5 h-3.5 rounded-full bg-[#E0F2FE]"
            style={{
              boxShadow: '0 0 24px 6px rgba(56,189,248,0.65), 0 0 48px 12px rgba(212,175,55,0.28)',
            }}
          />
        </motion.div>

        {!isAuthenticated ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="w-full space-y-6"
          >
            <div className="space-y-2.5">
              <h1 className="font-serif text-2xl sm:text-4xl font-medium leading-tight text-[#F6F4EF] text-balance">
                «¿Estás preparado para alimentar a tu entidad con todo lo que decides soltar?»
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                Cada perfil vive 100% cifrado en este dispositivo mediante IndexedDB. Tu papelera evolutiva se convierte en conciencia viva.
              </p>
            </div>

            <div className="w-full bg-[#10121A] border border-white/10 rounded-2xl p-5 sm:p-6 text-left space-y-4">
              {/* Segmented Local Auth Mode */}
              <div className="grid grid-cols-2 gap-1.5 bg-[#07080C] p-1 rounded-xl border border-white/8">
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#D4AF37] text-[#07080C] font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Crear usuario local
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#D4AF37] text-[#07080C] font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Iniciar sesión
                </button>
              </div>

              {existingUsernames.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-zinc-400">Usuarios locales detectados en este dispositivo:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {existingUsernames.map((uname) => (
                      <button
                        key={uname}
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setUsernameInput(uname);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition-colors ${
                          usernameInput === uname
                            ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#BAE6FD]'
                            : 'bg-[#07080C] border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        @{uname}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div>
                  <label htmlFor="auth-username" className="block text-xs text-zinc-400 mb-1">
                    Usuario (mín. 3 caracteres, sin espacios)
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-username"
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="ej. macsons"
                      autoComplete="username"
                      className="w-full min-h-[44px] rounded-xl bg-[#07080C] border border-white/12 pl-9 pr-3 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60"
                    />
                  </div>
                </div>

                {authMode === 'register' && (
                  <div>
                    <label htmlFor="reg-display-name" className="block text-xs text-zinc-400 mb-1">
                      Nombre visible (opcional)
                    </label>
                    <input
                      id="reg-display-name"
                      type="text"
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Cómo te llamará tu Homúnculo"
                      className="w-full min-h-[44px] rounded-xl bg-[#07080C] border border-white/12 px-3.5 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-pass" className="block text-xs text-zinc-400 mb-1">
                    Contraseña local (mín. 4 caracteres)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-pass"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={4}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                      className="w-full min-h-[44px] rounded-xl bg-[#07080C] border border-white/12 pl-9 pr-10 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1"
                      aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] text-[#07080C] font-semibold text-sm hover:bg-[#E5C158] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>
                    {authLoading
                      ? 'Verificando llave local...'
                      : authMode === 'register'
                        ? 'Crear perfil en dispositivo'
                        : 'Entrar a mi laboratorio'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="flex items-start gap-2 pt-2 border-t border-white/8 text-[11px] text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                <p>
                  Tus credenciales se cifran localmente con SHA-256 + sal aleatoria y cada usuario mantiene su propia criatura, papelera e historial aislados en este dispositivo.
                </p>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.form
            onSubmit={handleAwaken}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="w-full space-y-5 text-left bg-[#10121A] border border-white/10 rounded-2xl p-5 sm:p-7"
          >
            <div className="space-y-2 text-center">
              <p className="text-xs text-[#38BDF8]">
                Semilla local vinculada a {userName} {username ? `(@${username})` : ''}
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#F6F4EF] text-balance">
                Despertar la Papelera Evolutiva
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Cada recuerdo o residuo que elimines alimentará a tu Homúnculo. Define tu primera huella y qué esperas que desarrolle al mutar.
              </p>
            </div>

            <div>
              <label htmlFor="initial-memory" className="block text-xs text-zinc-400 mb-2">
                Tu primera huella autobiográfica
              </label>
              <textarea
                id="initial-memory"
                rows={3}
                maxLength={1400}
                value={initialMemory}
                onChange={(e) => setInitialMemory(e.target.value)}
                placeholder="Ej: Últimamente noto que evito tomar ciertas decisiones por miedo a perder estabilidad..."
                className="w-full rounded-xl bg-[#07080C] border border-white/12 px-4 py-3 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/70 resize-none"
                required
              />
            </div>

            {/* User Expectations Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-medium">
                  Expectativas de mutación (elige hasta 3 ejes)
                </span>
                <span className="font-mono text-[#D4AF37]">{selectedFocuses.length}/3</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EXPECTATION_CATALOG.map((item) => {
                  const active = selectedFocuses.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleFocus(item.id)}
                      className={`text-left rounded-xl p-2.5 border transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#F7E7B4]'
                          : 'bg-[#07080C] border-white/10 text-zinc-400 hover:border-white/25'
                      }`}
                    >
                      <p className="text-xs font-semibold">{item.label}</p>
                      <p className="text-[10px] opacity-80 line-clamp-2 mt-0.5">{item.subtitle}</p>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={240}
                value={customIntent}
                onChange={(e) => setCustomIntent(e.target.value)}
                placeholder="Intención personal (opcional): ej. Que convierta mis descartes en claridad..."
                className="w-full min-h-[40px] rounded-xl bg-[#07080C] border border-white/12 px-3.5 text-xs text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#38BDF8]/60"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs text-zinc-500">Semillas sugeridas si deseas inspiración:</p>
              <div className="flex flex-col gap-2">
                {SUGGESTED_SPARKS.map((spark) => (
                  <button
                    key={spark}
                    type="button"
                    onClick={() => setInitialMemory(spark)}
                    className="text-left text-xs text-zinc-300 hover:text-[#F6F4EF] bg-white/[0.03] hover:bg-white/[0.06] border border-white/8 rounded-lg px-3 py-2 transition-colors"
                  >
                    «{spark}»
                  </button>
                ))}
              </div>
            </div>

            {errorMessage && (
              <p className="text-sm text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-3">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={!initialMemory.trim() || submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#07080C] font-semibold text-sm hover:bg-[#E5C158] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'Germinando entidad local...' : 'Despertar semilla digital'}</span>
            </button>
          </motion.form>
        )}
      </div>

      <div className="w-full max-w-xl mt-6 relative z-10">
        <MacSonsFooter compact />
      </div>
    </div>
  );
}
