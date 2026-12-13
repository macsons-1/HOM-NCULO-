import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  GitBranch,
  Github,
  Loader2,
  Play,
  RefreshCw,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import type { GitHubRepoSummary, GitHubRobotRun } from '../types/homunculus';
import {
  getGitHubAuthUrlApi,
  getGitHubStatusApi,
  getGraphicRobotRunsApi,
  listGitHubReposApi,
  logoutGitHubApi,
  syncServerToGitHubApi,
  triggerGraphicRobotApi,
} from '../services/apiClient';

interface GitHubRobotModalProps {
  onClose: () => void;
  onSuccessNotice: (msg: string) => void;
}

export const GitHubRobotModal: React.FC<GitHubRobotModalProps> = ({ onClose, onSuccessNotice }) => {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [connected, setConnected] = useState(false);
  const [githubUser, setGitHubUser] = useState<{ login: string; avatarUrl: string; htmlUrl: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepoFullName, setSelectedRepoFullName] = useState<string>('');
  const [branch, setBranch] = useState<string>('main');
  const [commitMsg, setCommitMsg] = useState<string>('Sync servidor HOMÚNCULO y Robot Maestro Gráfico 3D');
  const [syncing, setSyncing] = useState(false);

  // 3D Graphic Robot dispatcher state
  const [promptInput, setPromptInput] = useState<string>(
    'Maximiza el realismo PBR: iluminación volumétrica cenital dorada, cristales cuánticos brillantes y movimiento orgánico fluido.'
  );
  const [robotModel, setRobotModel] = useState<'gemini-2.5-flash' | 'gemini-2.5-pro'>('gemini-2.5-flash');
  const [flagMundo, setFlagMundo] = useState(true);
  const [flagPiel, setFlagPiel] = useState(true);
  const [flagHomunculo, setFlagHomunculo] = useState(true);
  const [flagPanel, setFlagPanel] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [runs, setRuns] = useState<GitHubRobotRun[]>([]);
  const [openPrs, setOpenPrs] = useState<Array<{ number: number; title: string; htmlUrl: string; branch: string }>>([]);
  const [checkingRuns, setCheckingRuns] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const checkStatus = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const status = await getGitHubStatusApi();
      setConfigured(Boolean(status.configured));
      setConnected(Boolean(status.connected));
      setGitHubUser(status.user || null);

      if (status.connected) {
        const repoRes = await listGitHubReposApi();
        const repoList = repoRes.repos || [];
        setRepos(repoList);
        if (repoList.length > 0 && !selectedRepoFullName) {
          const first = repoList[0];
          setSelectedRepoFullName(first.fullName || first.full_name || '');
          setBranch(first.defaultBranch || first.default_branch || 'main');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error consultando estado de GitHub.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void checkStatus();
    return () => {
      if (pollTimerRef.current !== null) clearInterval(pollTimerRef.current);
    };
  }, []);

  const handleConnectGitHub = async () => {
    setErrorMsg(null);
    try {
      const { url } = await getGitHubAuthUrlApi();
      const width = 600;
      const height = 700;
      const left = window.innerWidth / 2 - width / 2;
      const top = window.innerHeight / 2 - height / 2;
      const popup = window.open(
        url,
        'github_oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no`
      );
      popupRef.current = popup;

      const handleMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
          window.removeEventListener('message', handleMessage);
          if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
          popupRef.current = null;
          if (pollTimerRef.current !== null) clearInterval(pollTimerRef.current);
          void checkStatus();
          onSuccessNotice('¡Cuenta de GitHub conectada con éxito!');
        } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
          window.removeEventListener('message', handleMessage);
          if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
          popupRef.current = null;
          if (pollTimerRef.current !== null) clearInterval(pollTimerRef.current);
          setErrorMsg(event.data.error || 'Autenticación de GitHub rechazada.');
        }
      };
      window.addEventListener('message', handleMessage);

      if (pollTimerRef.current !== null) clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(() => {
        if (popupRef.current && popupRef.current.closed) {
          clearInterval(pollTimerRef.current!);
          pollTimerRef.current = null;
          window.removeEventListener('message', handleMessage);
          void checkStatus();
        }
      }, 1000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar OAuth de GitHub.');
    }
  };

  const handleLogoutGitHub = async () => {
    try {
      await logoutGitHubApi();
      setConnected(false);
      setGitHubUser(null);
      setRepos([]);
      onSuccessNotice('Sesión de GitHub desconectada.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cerrar sesión.');
    }
  };

  const handleSyncServer = async () => {
    if (!selectedRepoFullName) return;
    const [owner, repo] = selectedRepoFullName.split('/');
    if (!owner || !repo) return;

    setSyncing(true);
    setErrorMsg(null);
    try {
      const res = await syncServerToGitHubApi({
        owner,
        repo,
        branch,
        commitMessage: commitMsg,
        includeFullSource: true,
      });
      onSuccessNotice(`¡Servidor y motor sincronizados en ${res.branch} (${res.filesSynced} archivos)!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error sincronizando servidor.');
    } finally {
      setSyncing(false);
    }
  };

  const handleTriggerRobot = async () => {
    if (!selectedRepoFullName) return;
    const [owner, repo] = selectedRepoFullName.split('/');
    if (!owner || !repo) return;

    setDispatching(true);
    setErrorMsg(null);
    try {
      await triggerGraphicRobotApi({
        owner,
        repo,
        ref: branch,
        instruccionGeneral: promptInput,
        modelo: robotModel,
        mundo: flagMundo,
        piel: flagPiel,
        homunculo: flagHomunculo,
        panel: flagPanel,
      });
      onSuccessNotice('¡Robot Maestro Gráfico 3D disparado! GitHub Actions aplicará las mejoras.');
      await handleFetchRuns(owner, repo);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error disparando el Robot Maestro Gráfico.');
    } finally {
      setDispatching(false);
    }
  };

  const handleFetchRuns = async (ownerArg?: string, repoArg?: string) => {
    if (!selectedRepoFullName) return;
    const [o, r] = selectedRepoFullName.split('/');
    const owner = ownerArg || o;
    const repo = repoArg || r;
    if (!owner || !repo) return;

    setCheckingRuns(true);
    try {
      const data = await getGraphicRobotRunsApi(owner, repo);
      setRuns(data.runs || []);
      setOpenPrs(data.openRobotPrs || []);
    } catch {
      // Non-blocking status poll
    } finally {
      setCheckingRuns(false);
    }
  };

  const callbackUrl = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0B0E17] border border-white/15 rounded-2xl p-5 sm:p-6 text-zinc-100 space-y-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#171C2B] text-[#38BDF8] border border-white/10">
              <Github className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg sm:text-xl text-[#F6F4EF]">
                Conexión GitHub & Robot Maestro Gráfico 3D
              </h3>
              <p className="text-xs text-zinc-400">
                Sincroniza el servidor y dispara flujos de IA gráficos automatizados.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/50 border border-rose-500/40 rounded-xl text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#38BDF8]" />
            <p className="text-xs text-zinc-400">Verificando sesión OAuth de GitHub...</p>
          </div>
        ) : !configured ? (
          <div className="bg-[#121622] border border-amber-500/30 rounded-xl p-5 space-y-3 text-xs">
            <h4 className="font-semibold text-amber-200 text-sm">Configuración de Secrets requerida</h4>
            <p className="text-zinc-300 leading-relaxed">
              Para habilitar la integración con GitHub, configura las variables <strong className="text-white">GITHUB_CLIENT_ID</strong> y <strong className="text-white">GITHUB_CLIENT_SECRET</strong> en los Secrets de tu proyecto AI Studio.
            </p>
            <div className="bg-black/40 rounded-lg p-3 font-mono text-[11px] text-[#38BDF8] select-all">
              Callback URL autorizado para tu OAuth App en GitHub:<br />
              {callbackUrl}
            </div>
            <button
              type="button"
              onClick={() => void checkStatus()}
              className="mt-2 min-h-[38px] px-4 rounded-xl bg-[#171C2B] border border-white/15 text-xs font-semibold text-zinc-200 hover:border-white/30 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Verificar de nuevo</span>
            </button>
          </div>
        ) : !connected ? (
          <div className="bg-[#121622] border border-white/10 rounded-xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#171C2B] border border-white/15 mx-auto flex items-center justify-center text-[#38BDF8]">
              <GitBranch className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif text-base text-[#F6F4EF]">Conecta tu cuenta de GitHub</h4>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Autoriza con OAuth para actualizar repositorios, sincronizar el motor del servidor y lanzar el Robot Maestro Gráfico 3D.
              </p>
            </div>
            <button
              type="button"
              onClick={handleConnectGitHub}
              className="min-h-[42px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#38BDF8] text-[#07080C] text-xs font-bold hover:brightness-110 transition-all inline-flex items-center gap-2"
            >
              <Github className="w-4 h-4" />
              <span>Conectar con GitHub</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Connected User Card */}
            <div className="flex items-center justify-between bg-[#121622] border border-emerald-500/30 rounded-xl p-3.5">
              <div className="flex items-center gap-3">
                {githubUser?.avatarUrl && (
                  <img
                    src={githubUser.avatarUrl}
                    alt={githubUser.login}
                    className="w-9 h-9 rounded-full border border-white/20"
                  />
                )}
                <div>
                  <p className="text-xs font-semibold text-emerald-300">Conectado como @{githubUser?.login}</p>
                  <a
                    href={githubUser?.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-zinc-400 hover:text-zinc-200 underline inline-flex items-center gap-1"
                  >
                    <span>Ver perfil en GitHub</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogoutGitHub}
                className="min-h-[36px] px-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 transition-colors"
              >
                Desconectar
              </button>
            </div>

            {/* Repository & Branch Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Repositorio destino:</label>
                <select
                  value={selectedRepoFullName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedRepoFullName(val);
                    const found = repos.find((r) => r.fullName === val);
                    if (found) setBranch(found.defaultBranch || 'main');
                  }}
                  className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#38BDF8]"
                >
                  {repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.fullName} {r.private ? '(Privado)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Rama (Branch):</label>
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="main"
                  className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {/* Sync Server Action */}
            <div className="bg-[#121622] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F6F4EF]">
                  <Server className="w-4 h-4 text-[#38BDF8]" />
                  <span>Sincronizar código fuente y servidor Express</span>
                </div>
              </div>
              <input
                type="text"
                value={commitMsg}
                onChange={(e) => setCommitMsg(e.target.value)}
                placeholder="Mensaje de commit..."
                className="w-full bg-[#080A10] border border-white/12 rounded-xl px-3.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#38BDF8]"
              />
              <button
                type="button"
                disabled={syncing || !selectedRepoFullName}
                onClick={handleSyncServer}
                className="w-full min-h-[40px] rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-[#38BDF8]/40 text-xs font-semibold text-[#38BDF8] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitBranch className="w-4 h-4" />}
                <span>{syncing ? 'Sincronizando archivos...' : 'Actualizar Servidor y Motor en GitHub'}</span>
              </button>
            </div>

            {/* 3D Graphic Robot Dispatcher (.github/workflows/mejora-grafica.yml) */}
            <div className="bg-[#121622] border border-[#D4AF37]/30 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
                  <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  <span>Robot Maestro Gráfico 3D (GitHub Actions)</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleFetchRuns()}
                  disabled={checkingRuns}
                  className="text-[11px] text-[#38BDF8] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${checkingRuns ? 'animate-spin' : ''}`} />
                  <span>Ver estado y PRs</span>
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-zinc-300">Instrucción general para el robot gráfico:</label>
                <textarea
                  rows={2}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="block text-zinc-400">Modelo IA:</label>
                  <select
                    value={robotModel}
                    onChange={(e) => setRobotModel(e.target.value as any)}
                    className="w-full bg-[#080A10] border border-white/15 rounded-xl px-3 py-2 text-xs text-zinc-200"
                  >
                    <option value="gemini-2.5-flash">Gemini 2.5 Flash (Rápido)</option>
                    <option value="gemini-2.5-pro">Gemini 2.5 Pro (Razonamiento profundo)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 content-end">
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={flagMundo}
                      onChange={(e) => setFlagMundo(e.target.checked)}
                      className="rounded bg-[#080A10] border-white/20 text-[#D4AF37]"
                    />
                    <span>Mundo 3D</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={flagPiel}
                      onChange={(e) => setFlagPiel(e.target.checked)}
                      className="rounded bg-[#080A10] border-white/20 text-[#D4AF37]"
                    />
                    <span>Piel PBR</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={flagHomunculo}
                      onChange={(e) => setFlagHomunculo(e.target.checked)}
                      className="rounded bg-[#080A10] border-white/20 text-[#D4AF37]"
                    />
                    <span>Homúnculo</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={flagPanel}
                      onChange={(e) => setFlagPanel(e.target.checked)}
                      className="rounded bg-[#080A10] border-white/20 text-[#D4AF37]"
                    />
                    <span>Panel</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                disabled={dispatching || !selectedRepoFullName}
                onClick={handleTriggerRobot}
                className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#38BDF8] text-[#07080C] text-xs font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {dispatching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{dispatching ? 'Disparando flujo 3D...' : 'Lanzar Robot Maestro Gráfico'}</span>
              </button>

              {/* Workflow Runs & PRs */}
              {(runs.length > 0 || openPrs.length > 0) && (
                <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
                  {openPrs.length > 0 && (
                    <div>
                      <p className="text-[#38BDF8] font-semibold mb-1">Pull Requests abiertos por el Robot 3D:</p>
                      {openPrs.map((pr) => (
                        <a
                          key={pr.number}
                          href={pr.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-zinc-300 hover:text-white underline truncate text-[11px]"
                        >
                          #{pr.number} - {pr.title} ({pr.branch})
                        </a>
                      ))}
                    </div>
                  )}

                  {runs.length > 0 && (
                    <div>
                      <p className="text-zinc-400 mb-1">Últimas ejecuciones del flujo:</p>
                      <div className="space-y-1">
                        {runs.slice(0, 3).map((r) => (
                          <div key={r.id} className="flex items-center justify-between text-[11px] bg-[#080A10] p-2 rounded-lg">
                            <span className="font-mono text-zinc-400">{r.headBranch}</span>
                            <span
                              className={
                                r.conclusion === 'success'
                                  ? 'text-emerald-400'
                                  : r.conclusion === 'failure'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                              }
                            >
                              {r.status} {r.conclusion ? `(${r.conclusion})` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
