import { getCurrentLocalSession } from './localAuthService';
import type {
  AmbientObservationContext,
  AutonomousWorldCreationResult,
  BioFormBlueprint,
  ConversationMode,
  ConverseResult,
  CreatureAttributes,
  ExperienceAIAnalysis,
  FacialObservationResult,
  ForgedAdaptationResult,
  GitHubRepoSummary,
  GitHubRobotRun,
  GitHubSyncStatus,
  HomunculusCreature,
  HomunculusDNA,
  LevelProgress,
  MetabolicReactionResult,
  NarrativeTensionAudit,
  ProactiveQuestionResult,
  SkillRankMap,
  SpontaneousSpeechResult,
  SupervisorAuditResult,
  UserExpectations,
  VoiceAnalysisResult,
} from '../types/homunculus';

async function authHeaders(): Promise<HeadersInit> {
  const session = await getCurrentLocalSession();
  if (!session) {
    throw new Error('Debes iniciar sesión en este dispositivo para utilizar los servicios de análisis.');
  }
  return {
    'Content-Type': 'application/json',
    'x-homunculus-uid': session.uid,
    'x-homunculus-username': session.username,
  };
}

async function postJson<T>(url: string, body: unknown, timeoutMs = 45000): Promise<T> {
  const headers = await authHeaders();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Error de servidor (${res.status})`);
    }
    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('La solicitud con la IA tardó demasiado y se agotó el tiempo de espera. Inténtalo de nuevo.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function analyzeExperienceApi(payload: {
  category: string;
  title: string;
  narrative: string;
  context: string;
  howItChangedMe: string;
  approximateDate: string;
  importance: number;
  audioTranscript?: string;
  audioMetricsSummary?: string;
  imageBase64?: string;
  imageMimeType?: string;
  extraImages?: Array<{ base64: string; mimeType: string }>;
  videoBase64?: string;
  videoMimeType?: string;
  videoDurationSec?: number;
  dna: HomunculusDNA;
  recentMemories: Array<{ id: string; title: string; category: string; values: string[]; summary?: string }>;
}): Promise<{
  analysis: ExperienceAIAnalysis;
  imageObservableSummary: string;
  videoObservableSummary: string;
  aiEngineUsed?: string;
}> {
  return postJson('/api/ai/analyze-experience', payload);
}

export function synthesizeBioFormApi(speciesQuery: string): Promise<BioFormBlueprint> {
  return postJson('/api/ai/synthesize-form', { speciesQuery });
}

export function analyzeFaceApi(payload: {
  imageBase64: string;
  imageMimeType: string;
  previousObservation?: string;
  consentGranted: boolean;
}): Promise<FacialObservationResult> {
  return postJson('/api/ai/analyze-face', payload);
}

export function analyzeVoiceApi(payload: {
  audioBase64: string;
  audioMimeType: string;
  acousticMetrics: {
    durationSec: number;
    avgRms: number;
    peakDb: number;
    pauseRatio: number;
  };
  consentGranted: boolean;
}): Promise<VoiceAnalysisResult> {
  return postJson('/api/ai/analyze-voice', payload);
}

export function transcribeVoiceApi(payload: {
  audioBase64: string;
  audioMimeType: string;
}): Promise<{ transcript: string }> {
  return postJson('/api/ai/transcribe-voice', payload);
}

export function speakTextApi(
  text: string,
  emotionalValence = 0
): Promise<{
  audioBase64: string;
  mimeType: string;
  voiceProfile: 'luminous_soft' | 'liminal' | 'abyssal_grave';
}> {
  return postJson('/api/ai/speak', { text, emotionalValence });
}

export interface AwarenessPayload {
  userName?: string;
  creatureName?: string;
  initialMemory?: string;
  seedCode: string;
  stage: string;
  evolutionLevel: number;
  maturityLevel?: number;
  dna: HomunculusDNA;
  attributes?: CreatureAttributes;
  levelProgress?: LevelProgress;
  expectations?: Pick<UserExpectations, 'focuses' | 'customIntent'>;
  skillRanks?: SkillRankMap;
  recycledFeed?: Array<{
    title: string;
    sourceType: string;
    biomassGained: number;
    xpGained: number;
    alignedExpectations: string[];
    aiDigestSummary: string;
  }>;
  experiences: Array<{
    id: string;
    title: string;
    category: string;
    approximateDate: string;
    narrative: string;
    howItChangedMe: string;
    values: string[];
  }>;
  snapshots: Array<{
    versionNumber: number;
    milestoneTitle: string;
    stage: string;
    learnedSummary: string;
  }>;
  recentHistory: Array<{ role: 'user' | 'homunculus'; content: string }>;
}

export function converseApi(
  payload: AwarenessPayload & {
    mode: ConversationMode;
    userMessage: string;
    voiceAudioBase64?: string;
    voiceAudioMimeType?: string;
    voiceAcousticSummary?: string;
    ambientObservation?: AmbientObservationContext;
  }
): Promise<ConverseResult> {
  return postJson('/api/ai/converse', payload);
}

export function spontaneousSpeechApi(
  payload: AwarenessPayload & {
    ambientObservation?: AmbientObservationContext;
    triggerReason?: 'manual' | 'autonomous_idle' | 'ambient_vision' | 'ambient_voice' | 'world_shaped';
    worldNodesCount?: number;
    ecosystemTension?: number;
    activeBioFormName?: string;
  }
): Promise<SpontaneousSpeechResult> {
  return postJson('/api/ai/spontaneous-speech', payload, 20000);
}

export function metabolicReactionApi(payload: {
  trigger: 'recycling' | 'cycle_30m';
  creatureName: string;
  level: number;
  stage: string;
  expectations: string[];
  attributes: CreatureAttributes;
  itemTitle?: string;
  itemContent?: string;
  cyclesCompleted?: number;
  emotionalValence?: number;
}): Promise<MetabolicReactionResult> {
  return postJson('/api/ai/metabolic-reaction', payload, 18000);
}

export function proactiveQuestionApi(payload: AwarenessPayload): Promise<ProactiveQuestionResult> {
  return postJson('/api/ai/proactive-question', payload);
}

export function detectContradictionsApi(
  payload: Omit<AwarenessPayload, 'recentHistory'>
): Promise<NarrativeTensionAudit> {
  return postJson('/api/ai/detect-contradictions', payload);
}

export function autonomousWorldStepApi(payload: {
  creatureName: string;
  seedCode: string;
  stage: string;
  maturityLevel: number;
  dna: HomunculusDNA;
  skills: string[];
  existingWorldNodes: Array<{ title: string; kind: string; primaryHex: string; posX: number; posZ: number }>;
  offspringCount: number;
  wishHint?: string;
  recentMemories?: string[];
}): Promise<AutonomousWorldCreationResult> {
  return postJson('/api/ai/world-step', payload);
}

export function supervisorReviewApi(payload: {
  creatureName: string;
  seedCode: string;
  stage: string;
  maturityLevel: number;
  activeMinutes: number;
  quantumModules: string[];
  skills: string[];
  worldNodesCount: number;
  offspringCount: number;
  pendingTasks: Array<{ title: string; category: string }>;
}): Promise<SupervisorAuditResult> {
  return postJson('/api/ai/supervisor-review', payload);
}

export function ecosystemSupervisorStepApi(payload: {
  creatureName: string;
  stage: string;
  maturityLevel: number;
  biomass: number;
  globalTension: number;
  communities: Array<{ name: string; kind: string; resonanceLevel: number }>;
  consciousEntities: Array<{ name: string; kind: string; behaviorState: string }>;
  dangerousCreatures: Array<{ name: string; threatKind: string; threatLevel: number; weaknessConcept: string; isEvaded: boolean }>;
  recentMemoryTitles: string[];
}): Promise<{
  supervisorDirective: string;
  ecosystemDiagnosis: string;
  adjustedTension: number;
  communityAdjustments: Array<{ kind: string; deltaResonance: number }>;
}> {
  return postJson('/api/ai/ecosystem-step', payload);
}

export function forgeInfiniteAdaptationApi(payload: {
  creature: HomunculusCreature;
  activeDangerNames: string[];
  worldExpansionTier: number;
  intentHint?: string;
  includeDefenseSystem?: boolean;
}): Promise<ForgedAdaptationResult> {
  return postJson('/api/ai/forge-adaptation', payload, 25000);
}

async function fetchGitHubJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Error GitHub (${res.status})`);
  }
  return data as T;
}

export function getGitHubAuthUrlApi(): Promise<{ url: string }> {
  return fetchGitHubJson('/api/auth/url');
}

export function getGitHubStatusApi(): Promise<GitHubSyncStatus> {
  return fetchGitHubJson('/api/auth/status');
}

export function logoutGitHubApi(): Promise<{ ok: boolean }> {
  return fetchGitHubJson('/api/auth/logout', { method: 'POST' });
}

export function listGitHubReposApi(): Promise<{ repos: GitHubRepoSummary[] }> {
  return fetchGitHubJson('/api/github/repos');
}

export function syncServerToGitHubApi(payload: {
  owner: string;
  repo: string;
  branch?: string;
  commitMessage?: string;
  includeFullSource?: boolean;
}): Promise<{
  commitSha: string;
  commitUrl: string;
  filesSynced: number;
  branch: string;
}> {
  return fetchGitHubJson('/api/github/sync-server', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function triggerGraphicRobotApi(payload: {
  owner: string;
  repo: string;
  ref?: string;
  instruccionGeneral: string;
  modelo?: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  mundo?: boolean;
  piel?: boolean;
  homunculo?: boolean;
  panel?: boolean;
}): Promise<{ dispatched: boolean; workflowUrl: string }> {
  return fetchGitHubJson('/api/github/trigger-graphic-robot', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getGraphicRobotRunsApi(
  owner: string,
  repo: string
): Promise<{
  runs: GitHubRobotRun[];
  openRobotPrs: Array<{ number: number; title: string; htmlUrl: string; branch: string }>;
}> {
  const params = new URLSearchParams({ owner, repo });
  return fetchGitHubJson(`/api/github/robot-runs?${params.toString()}`);
}

