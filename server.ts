import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { verifyLocalSession, type LocalSessionRequest } from './server/authMiddleware.ts';
import {
  AI_MODEL_CONFIG,
  analyzeExperienceWithGemini,
  analyzeFaceWithGemini,
  analyzeVoiceWithGemini,
  converseWithHomunculusGemini,
  detectContradictionsGemini,
  evaluateCreatureAndAssignTasksGemini,
  forgeInfiniteAdaptationGemini,
  generateAutonomousWorldStepGemini,
  generateMetabolicReactionGemini,
  generateProactiveQuestionGemini,
  generateSpontaneousFreeWillSpeechGemini,
  orchestrateEcosystemSupervisorGemini,
  speakWithHomunculusGemini,
  synthesizeBioFormWithFourAIs,
  transcribeAudioWithGemini,
} from './server/geminiService.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';
import {
  fetchGitHubUser,
  fetchGraphicRobotStatus,
  listGitHubRepos,
  syncWorkspaceToGitHubRepo,
  triggerGraphicRobotWorkflow,
} from './server/githubService.ts';
import {
  SketchfabBlockedModelError,
  fetchSketchfabGltfZipBuffer,
  getConfiguredSketchfabToken,
  isValidSketchfabUid,
  searchSketchfabModels,
} from './server/sketchfabService.ts';

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/x-m4a']);
const MAX_MEDIA_BASE64_LEN = 16_000_000;

function isValidMediaMime(mime: unknown, allowlist: Set<string>): mime is string {
  if (typeof mime !== 'string') return false;
  const baseMime = mime.split(';')[0].trim().toLowerCase();
  return allowlist.has(baseMime);
}

app.use(express.json({ limit: '30mb' }));
app.use(cookieParser());

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_SCOPE = 'repo workflow read:user';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

app.get('/api/auth/url', (_req: Request, res: Response) => {
  const clientId = process.env['GITHUB_CLIENT_ID'];
  if (!clientId) {
    res.status(500).json({ error: 'GITHUB_CLIENT_ID no está configurado en Settings > Secrets.' });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });
  res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GITHUB_CLIENT_ID'] || '',
        client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error || 'Token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, tokenData.access_token);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
  }
});

app.get('/api/auth/status', async (req: Request, res: Response) => {
  const configured = Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']);
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.json({ connected: false, configured, user: null });
    return;
  }
  try {
    const user = await fetchGitHubUser(token);
    res.json({ connected: true, configured, user });
  } catch {
    deleteSessionToken(sid);
    res.json({ connected: false, configured, user: null });
  }
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origen no permitido.' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionToken(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.get('/api/github/repos', async (req: Request, res: Response) => {
  const token = getSessionToken(req.cookies?.[SESSION_COOKIE_NAME] as string | undefined);
  if (!token) {
    res.status(401).json({ error: 'Conecta tu cuenta de GitHub primero.' });
    return;
  }
  try {
    const repos = await listGitHubRepos(token);
    res.json({ repos });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error listando repositorios.' });
  }
});

app.get('/api/github/robot-runs', async (req: Request, res: Response) => {
  const token = getSessionToken(req.cookies?.[SESSION_COOKIE_NAME] as string | undefined);
  if (!token) {
    res.status(401).json({ error: 'Conecta tu cuenta de GitHub primero.' });
    return;
  }
  const owner = typeof req.query['owner'] === 'string' ? req.query['owner'] : '';
  const repo = typeof req.query['repo'] === 'string' ? req.query['repo'] : '';
  if (!owner || !repo) {
    res.status(400).json({ error: 'Propietario y repositorio son obligatorios.' });
    return;
  }
  try {
    const status = await fetchGraphicRobotStatus({ token, owner, repo });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error consultando Robot 3D.' });
  }
});

app.post('/api/github/sync-server', async (req: Request, res: Response) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origen no permitido.' });
    return;
  }
  const token = getSessionToken(req.cookies?.[SESSION_COOKIE_NAME] as string | undefined);
  if (!token) {
    res.status(401).json({ error: 'Conecta tu cuenta de GitHub primero.' });
    return;
  }
  try {
    const body = req.body || {};
    const result = await syncWorkspaceToGitHubRepo({
      token,
      owner: String(body.owner || ''),
      repo: String(body.repo || ''),
      branch: typeof body.branch === 'string' ? body.branch : undefined,
      commitMessage: typeof body.commitMessage === 'string' ? body.commitMessage : undefined,
      includeFullSource: body.includeFullSource !== false,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error sincronizando servidor con GitHub.' });
  }
});

app.post('/api/github/trigger-graphic-robot', async (req: Request, res: Response) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origen no permitido.' });
    return;
  }
  const token = getSessionToken(req.cookies?.[SESSION_COOKIE_NAME] as string | undefined);
  if (!token) {
    res.status(401).json({ error: 'Conecta tu cuenta de GitHub primero.' });
    return;
  }
  try {
    const body = req.body || {};
    const result = await triggerGraphicRobotWorkflow({
      token,
      owner: String(body.owner || ''),
      repo: String(body.repo || ''),
      ref: typeof body.ref === 'string' ? body.ref : undefined,
      instruccionGeneral: String(body.instruccionGeneral || ''),
      modelo: body.modelo === 'gemini-2.5-pro' ? 'gemini-2.5-pro' : 'gemini-2.5-flash',
      mundo: body.mundo !== false,
      piel: body.piel !== false,
      homunculo: body.homunculo !== false,
      panel: body.panel !== false,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error lanzando Robot Maestro Gráfico 3D.' });
  }
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    models: AI_MODEL_CONFIG,
    parallelAiLanes: 4,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    sketchfabConfigured: Boolean(getConfiguredSketchfabToken()),
  });
});

app.get('/api/sketchfab/status', verifyLocalSession, (_req: LocalSessionRequest, res: Response) => {
  res.json({
    configured: Boolean(getConfiguredSketchfabToken()),
  });
});

app.get('/api/sketchfab/search', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const keyword = typeof req.query.q === 'string' ? req.query.q : undefined;
    const maxFaces = req.query.maxFaces != null ? Number(req.query.maxFaces) : undefined;
    const result = await searchSketchfabModels({ keyword, maxFaces });
    res.json(result);
  } catch (err) {
    console.error('Sketchfab search error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Error consultando modelos 3D en Sketchfab.',
    });
  }
});

app.get('/api/sketchfab/model/:uid/download', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const uid = req.params.uid;
    if (!isValidSketchfabUid(uid)) {
      res.status(400).json({ error: 'UID de Sketchfab inválido.' });
      return;
    }
    if (!getConfiguredSketchfabToken()) {
      res.status(503).json({
        error: 'SKETCHFAB_API_TOKEN no está configurado en Settings > Secrets.',
      });
      return;
    }
    const { buffer } = await fetchSketchfabGltfZipBuffer(uid);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  } catch (err) {
    if (err instanceof SketchfabBlockedModelError) {
      res.status(403).json({ error: err.message });
      return;
    }
    console.error('Sketchfab download proxy error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Error descargando paquete glTF desde Sketchfab.',
    });
  }
});

app.post('/api/ai/analyze-experience', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body;
    const rawNarrative = typeof body?.narrative === 'string' ? body.narrative.trim() : '';
    const hasMediaAttachment = Boolean(
      body?.imageBase64 ||
      (Array.isArray(body?.extraImages) && body.extraImages.length > 0) ||
      body?.videoBase64 ||
      (typeof body?.audioTranscript === 'string' && body.audioTranscript.trim())
    );

    if (!body || (rawNarrative.length < 3 && !hasMediaAttachment)) {
      res.status(400).json({ error: 'Adjunta al menos una foto, video breve, nota de voz o palabras para alimentar a la criatura.' });
      return;
    }
    if (rawNarrative.length > 8000) {
      res.status(400).json({ error: 'El relato supera el límite permitido de 8000 caracteres.' });
      return;
    }

    const effectiveNarrative =
      rawNarrative.length >= 3
        ? rawNarrative
        : 'Material multimedia depositado en la papelera evolutiva para digestión y análisis directo en código IA.';

    const videoDurationSec = Number(body.videoDurationSec || 0);
    if (body.videoBase64 && videoDurationSec > 10.5) {
      res.status(400).json({ error: 'El video para alimentar a la criatura debe durar máximo 10 segundos.' });
      return;
    }

    const extraImages = Array.isArray(body.extraImages)
      ? body.extraImages
          .slice(0, 2)
          .filter(
            (img: unknown): img is { base64: string; mimeType: string } =>
              Boolean(
                img &&
                  typeof (img as { base64?: unknown }).base64 === 'string' &&
                  (img as { base64: string }).base64.length <= MAX_MEDIA_BASE64_LEN &&
                  isValidMediaMime((img as { mimeType?: unknown }).mimeType, ALLOWED_IMAGE_MIMES)
              )
          )
      : undefined;

    const validPrimaryImage =
      typeof body.imageBase64 === 'string' &&
      body.imageBase64.length <= MAX_MEDIA_BASE64_LEN &&
      isValidMediaMime(body.imageMimeType, ALLOWED_IMAGE_MIMES);
    const validVideo =
      typeof body.videoBase64 === 'string' &&
      body.videoBase64.length <= MAX_MEDIA_BASE64_LEN &&
      isValidMediaMime(body.videoMimeType, ALLOWED_VIDEO_MIMES);

    const result = await analyzeExperienceWithGemini({
      category: String(body.category || 'reflection').slice(0, 40),
      title: String(body.title || 'Material digerido en papelera').slice(0, 140),
      narrative: effectiveNarrative,
      context: String(body.context || '').slice(0, 2000),
      howItChangedMe: String(body.howItChangedMe || '').slice(0, 2000),
      approximateDate: String(body.approximateDate || '').slice(0, 40),
      importance: Math.min(5, Math.max(1, Number(body.importance || 3))),
      audioTranscript: typeof body.audioTranscript === 'string' ? body.audioTranscript.slice(0, 4000) : undefined,
      audioMetricsSummary:
        typeof body.audioMetricsSummary === 'string' ? body.audioMetricsSummary.slice(0, 500) : undefined,
      imageBase64: validPrimaryImage ? body.imageBase64 : undefined,
      imageMimeType: validPrimaryImage ? body.imageMimeType.split(';')[0].trim() : undefined,
      extraImages,
      videoBase64: validVideo ? body.videoBase64 : undefined,
      videoMimeType: validVideo ? body.videoMimeType.split(';')[0].trim() : undefined,
      videoDurationSec: validVideo ? Math.min(10.5, Math.max(0.5, videoDurationSec || 5)) : undefined,
      dna: body.dna,
      recentMemories: Array.isArray(body.recentMemories) ? body.recentMemories.slice(0, 12) : [],
    });

    res.json(result);
  } catch (err) {
    console.error('Error analyzing experience:', err);
    const message = err instanceof Error ? err.message : 'Error al analizar la experiencia con Gemini.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/synthesize-form', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const speciesQuery = typeof req.body?.speciesQuery === 'string' ? req.body.speciesQuery.trim() : '';
    if (!speciesQuery) {
      res.status(400).json({ error: 'Indica el nombre del organismo o especie terrestre.' });
      return;
    }
    const blueprint = await synthesizeBioFormWithFourAIs(speciesQuery);
    res.json(blueprint);
  } catch (err) {
    console.error('Error synthesizing bio form:', err);
    const message = err instanceof Error ? err.message : 'No se pudo sintetizar la morfología de la especie.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/analyze-face', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const { imageBase64, imageMimeType, previousObservation, consentGranted } = req.body || {};
    if (consentGranted !== true) {
      res.status(403).json({ error: 'Se requiere consentimiento explícito para analizar una captura de cámara.' });
      return;
    }
    if (
      typeof imageBase64 !== 'string' ||
      !imageBase64 ||
      imageBase64.length > MAX_MEDIA_BASE64_LEN ||
      !isValidMediaMime(imageMimeType, ALLOWED_IMAGE_MIMES)
    ) {
      res.status(400).json({ error: 'Imagen válida requerida.' });
      return;
    }

    const result = await analyzeFaceWithGemini(
      imageBase64,
      imageMimeType.split(';')[0].trim(),
      typeof previousObservation === 'string' ? previousObservation.slice(0, 500) : undefined
    );
    res.json(result);
  } catch (err) {
    console.error('Error analyzing face:', err);
    const message = err instanceof Error ? err.message : 'Error al analizar la observación facial.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/analyze-voice', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const { audioBase64, audioMimeType, acousticMetrics, consentGranted } = req.body || {};
    if (consentGranted !== true) {
      res.status(403).json({ error: 'Se requiere consentimiento explícito para analizar grabaciones de voz.' });
      return;
    }
    if (
      typeof audioBase64 !== 'string' ||
      !audioBase64 ||
      audioBase64.length > MAX_MEDIA_BASE64_LEN ||
      !isValidMediaMime(audioMimeType, ALLOWED_AUDIO_MIMES)
    ) {
      res.status(400).json({ error: 'Audio válido requerido.' });
      return;
    }

    const metrics = {
      durationSec: Number(acousticMetrics?.durationSec || 0),
      avgRms: Number(acousticMetrics?.avgRms || 0),
      peakDb: Number(acousticMetrics?.peakDb || -30),
      pauseRatio: Number(acousticMetrics?.pauseRatio || 0),
    };

    const result = await analyzeVoiceWithGemini(audioBase64, audioMimeType.split(';')[0].trim(), metrics);
    res.json(result);
  } catch (err) {
    console.error('Error analyzing voice:', err);
    const message = err instanceof Error ? err.message : 'Error al analizar la grabación de voz.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/transcribe-voice', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const { audioBase64, audioMimeType } = req.body || {};
    if (
      typeof audioBase64 !== 'string' ||
      !audioBase64 ||
      audioBase64.length > MAX_MEDIA_BASE64_LEN ||
      !isValidMediaMime(audioMimeType, ALLOWED_AUDIO_MIMES)
    ) {
      res.status(400).json({ error: 'Grabación de audio válida requerida.' });
      return;
    }
    const result = await transcribeAudioWithGemini(audioBase64, audioMimeType.split(';')[0].trim());
    res.json(result);
  } catch (err) {
    console.error('Error transcribing voice:', err);
    const message = err instanceof Error ? err.message : 'Error al transcribir el audio.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/speak', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const { text, emotionalValence } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'El texto para sintetizar voz es obligatorio.' });
      return;
    }
    const clampedValence = Math.max(-1, Math.min(1, Number(emotionalValence || 0)));
    const result = await speakWithHomunculusGemini(text.slice(0, 1200), clampedValence);
    res.json(result);
  } catch (err) {
    console.error('Error synthesizing Homúnculo speech:', err);
    const message = err instanceof Error ? err.message : 'Error al generar la voz del Homúnculo.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/converse', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (typeof body.userMessage !== 'string' || !body.userMessage.trim()) {
      res.status(400).json({ error: 'Escribe un mensaje para conversar con tu Homúnculo.' });
      return;
    }
    const allowedModes = ['mirror', 'deep', 'evolutionary'];
    const mode = allowedModes.includes(body.mode) ? body.mode : 'mirror';

    const result = await converseWithHomunculusGemini({
      mode,
      userMessage: body.userMessage.trim().slice(0, 4000),
      userName: typeof body.userName === 'string' ? body.userName.slice(0, 80) : undefined,
      creatureName: typeof body.creatureName === 'string' ? body.creatureName.slice(0, 60) : undefined,
      initialMemory: typeof body.initialMemory === 'string' ? body.initialMemory.slice(0, 1500) : undefined,
      seedCode: String(body.seedCode || 'HM-SEED'),
      stage: String(body.stage || 'germinal'),
      evolutionLevel: Number(body.evolutionLevel || 0),
      maturityLevel: Number(body.maturityLevel || 1),
      dna: body.dna,
      voiceAudioBase64: typeof body.voiceAudioBase64 === 'string' ? body.voiceAudioBase64 : undefined,
      voiceAudioMimeType: typeof body.voiceAudioMimeType === 'string' ? body.voiceAudioMimeType : undefined,
      voiceAcousticSummary:
        typeof body.voiceAcousticSummary === 'string' ? body.voiceAcousticSummary.slice(0, 300) : undefined,
      attributes: body.attributes,
      levelProgress: body.levelProgress,
      expectations: body.expectations,
      skillRanks: body.skillRanks,
      recycledFeed: Array.isArray(body.recycledFeed) ? body.recycledFeed.slice(0, 10) : [],
      experiences: Array.isArray(body.experiences) ? body.experiences.slice(0, 24) : [],
      snapshots: Array.isArray(body.snapshots) ? body.snapshots.slice(0, 12) : [],
      recentHistory: Array.isArray(body.recentHistory) ? body.recentHistory.slice(-12) : [],
      ambientObservation:
        body.ambientObservation && typeof body.ambientObservation === 'object'
          ? {
              faceSummary:
                typeof body.ambientObservation.faceSummary === 'string'
                  ? body.ambientObservation.faceSummary.slice(0, 220)
                  : undefined,
              headPostureAndGaze:
                typeof body.ambientObservation.headPostureAndGaze === 'string'
                  ? body.ambientObservation.headPostureAndGaze.slice(0, 160)
                  : undefined,
              voiceSummary:
                typeof body.ambientObservation.voiceSummary === 'string'
                  ? body.ambientObservation.voiceSummary.slice(0, 220)
                  : undefined,
              heardTranscript:
                typeof body.ambientObservation.heardTranscript === 'string'
                  ? body.ambientObservation.heardTranscript.slice(0, 280)
                  : undefined,
            }
          : undefined,
    });

    res.json(result);
  } catch (err) {
    console.error('Error in homunculus conversation:', err);
    const message = err instanceof Error ? err.message : 'Error en la conversación con el Homúnculo.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/spontaneous-speech', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.dna) {
      res.status(400).json({ error: 'El estado del ADN es obligatorio.' });
      return;
    }
    const allowedReasons = ['manual', 'autonomous_idle', 'ambient_vision', 'ambient_voice', 'world_shaped'] as const;
    const triggerReason = allowedReasons.includes(body.triggerReason) ? body.triggerReason : 'manual';

    const result = await generateSpontaneousFreeWillSpeechGemini({
      userName: typeof body.userName === 'string' ? body.userName.slice(0, 80) : undefined,
      creatureName: typeof body.creatureName === 'string' ? body.creatureName.slice(0, 60) : undefined,
      initialMemory: typeof body.initialMemory === 'string' ? body.initialMemory.slice(0, 1500) : undefined,
      seedCode: String(body.seedCode || 'HM-SEED'),
      stage: String(body.stage || 'germinal'),
      evolutionLevel: Number(body.evolutionLevel || 0),
      maturityLevel: Number(body.maturityLevel || 1),
      dna: body.dna,
      attributes: body.attributes,
      levelProgress: body.levelProgress,
      expectations: body.expectations,
      skillRanks: body.skillRanks,
      recycledFeed: Array.isArray(body.recycledFeed) ? body.recycledFeed.slice(0, 8) : [],
      experiences: Array.isArray(body.experiences) ? body.experiences.slice(0, 16) : [],
      snapshots: Array.isArray(body.snapshots) ? body.snapshots.slice(0, 8) : [],
      recentHistory: Array.isArray(body.recentHistory) ? body.recentHistory.slice(-8) : [],
      ambientObservation:
        body.ambientObservation && typeof body.ambientObservation === 'object'
          ? {
              faceSummary:
                typeof body.ambientObservation.faceSummary === 'string'
                  ? body.ambientObservation.faceSummary.slice(0, 220)
                  : undefined,
              headPostureAndGaze:
                typeof body.ambientObservation.headPostureAndGaze === 'string'
                  ? body.ambientObservation.headPostureAndGaze.slice(0, 160)
                  : undefined,
              voiceSummary:
                typeof body.ambientObservation.voiceSummary === 'string'
                  ? body.ambientObservation.voiceSummary.slice(0, 220)
                  : undefined,
              heardTranscript:
                typeof body.ambientObservation.heardTranscript === 'string'
                  ? body.ambientObservation.heardTranscript.slice(0, 280)
                  : undefined,
            }
          : undefined,
      triggerReason,
      worldNodesCount: Number(body.worldNodesCount || 0),
      ecosystemTension: Number(body.ecosystemTension || 40),
      activeBioFormName:
        typeof body.activeBioFormName === 'string' ? body.activeBioFormName.slice(0, 80) : undefined,
    });
    res.json(result);
  } catch (err) {
    console.error('Error generating spontaneous speech:', err);
    const message = err instanceof Error ? err.message : 'Error generando voz libre del Homúnculo.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/metabolic-reaction', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    const trigger = body.trigger === 'cycle_30m' ? 'cycle_30m' : 'recycling';
    const result = await generateMetabolicReactionGemini({
      trigger,
      creatureName: String(body.creatureName || 'Homúnculo').slice(0, 60),
      level: Math.max(1, Number(body.level || 1)),
      stage: String(body.stage || 'germinal').slice(0, 32),
      expectations: Array.isArray(body.expectations) ? body.expectations.slice(0, 4).map(String) : ['equilibrio'],
      attributes: {
        voracity: Number(body.attributes?.voracity || 14),
        mutability: Number(body.attributes?.mutability || 12),
        lucidity: Number(body.attributes?.lucidity || 12),
        resilience: Number(body.attributes?.resilience || 14),
      },
      itemTitle: typeof body.itemTitle === 'string' ? body.itemTitle.slice(0, 140) : undefined,
      itemContent: typeof body.itemContent === 'string' ? body.itemContent.slice(0, 600) : undefined,
      cyclesCompleted: body.cyclesCompleted != null ? Number(body.cyclesCompleted) : undefined,
      emotionalValence: body.emotionalValence != null ? Number(body.emotionalValence) : 0,
    });
    res.json(result);
  } catch (err) {
    console.error('Error generating metabolic reaction:', err);
    const message = err instanceof Error ? err.message : 'Error generando reacción metabólica.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/world-step', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.dna) {
      res.status(400).json({ error: 'El estado del ADN es obligatorio.' });
      return;
    }
    const result = await generateAutonomousWorldStepGemini({
      creatureName: String(body.creatureName || 'Homúnculo').slice(0, 60),
      seedCode: String(body.seedCode || 'HM-SEED').slice(0, 32),
      stage: String(body.stage || 'germinal').slice(0, 32),
      maturityLevel: Number(body.maturityLevel || 1),
      dna: body.dna,
      skills: Array.isArray(body.skills) ? body.skills.slice(0, 40) : [],
      existingWorldNodes: Array.isArray(body.existingWorldNodes) ? body.existingWorldNodes.slice(0, 30) : [],
      offspringCount: Number(body.offspringCount || 0),
      wishHint: typeof body.wishHint === 'string' ? body.wishHint.slice(0, 220) : undefined,
      recentMemories: Array.isArray(body.recentMemories)
        ? body.recentMemories.map((m: unknown) => String(m).slice(0, 80)).slice(0, 6)
        : undefined,
    });
    res.json(result);
  } catch (err) {
    console.error('Error generating world structure:', err);
    const message = err instanceof Error ? err.message : 'Error creando estructura del hábitat.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/supervisor-review', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    const result = await evaluateCreatureAndAssignTasksGemini({
      creatureName: String(body.creatureName || 'Homúnculo').slice(0, 60),
      seedCode: String(body.seedCode || 'HM-SEED').slice(0, 32),
      stage: String(body.stage || 'germinal').slice(0, 32),
      maturityLevel: Number(body.maturityLevel || 1),
      activeMinutes: Number(body.activeMinutes || 0),
      quantumModules: Array.isArray(body.quantumModules) ? body.quantumModules.slice(0, 20) : [],
      skills: Array.isArray(body.skills) ? body.skills.slice(0, 40) : [],
      worldNodesCount: Number(body.worldNodesCount || 0),
      offspringCount: Number(body.offspringCount || 0),
      pendingTasks: Array.isArray(body.pendingTasks) ? body.pendingTasks.slice(0, 10) : [],
    });
    res.json(result);
  } catch (err) {
    console.error('Error in supervisor AI audit:', err);
    const message = err instanceof Error ? err.message : 'Error ejecutando revisión de control.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/ecosystem-step', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    const result = await orchestrateEcosystemSupervisorGemini({
      creatureName: String(body.creatureName || 'Homúnculo').slice(0, 60),
      stage: String(body.stage || 'germinal').slice(0, 32),
      maturityLevel: Number(body.maturityLevel || 1),
      biomass: Number(body.biomass || 20),
      globalTension: Number(body.globalTension || 50),
      communities: Array.isArray(body.communities) ? body.communities.slice(0, 8) : [],
      consciousEntities: Array.isArray(body.consciousEntities) ? body.consciousEntities.slice(0, 10) : [],
      dangerousCreatures: Array.isArray(body.dangerousCreatures) ? body.dangerousCreatures.slice(0, 6) : [],
      recentMemoryTitles: Array.isArray(body.recentMemoryTitles)
        ? body.recentMemoryTitles.map((t: unknown) => String(t).slice(0, 60)).slice(0, 6)
        : [],
    });
    res.json(result);
  } catch (err) {
    console.error('Error in ecosystem supervisor step:', err);
    const message = err instanceof Error ? err.message : 'Error coordinando ecosistema con IA supervisora.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/forge-adaptation', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.creature || !body.creature.dna) {
      res.status(400).json({ error: 'Se requiere la criatura activa para sintetizar mutación y habilidades.' });
      return;
    }
    const result = await forgeInfiniteAdaptationGemini({
      creature: body.creature,
      activeDangerNames: Array.isArray(body.activeDangerNames)
        ? body.activeDangerNames.map((n: unknown) => String(n).slice(0, 60)).slice(0, 8)
        : [],
      worldExpansionTier: Math.max(1, Number(body.worldExpansionTier || 1)),
      intentHint: typeof body.intentHint === 'string' ? body.intentHint.slice(0, 140) : undefined,
      includeDefenseSystem: Boolean(body.includeDefenseSystem),
    });
    res.json(result);
  } catch (err) {
    console.error('Error forging infinite adaptation:', err);
    const message = err instanceof Error ? err.message : 'Error sintetizando adaptación infinita.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/proactive-question', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.dna) {
      res.status(400).json({ error: 'El estado del ADN del Homúnculo es obligatorio.' });
      return;
    }

    const result = await generateProactiveQuestionGemini({
      userName: typeof body.userName === 'string' ? body.userName.slice(0, 80) : undefined,
      initialMemory: typeof body.initialMemory === 'string' ? body.initialMemory.slice(0, 1500) : undefined,
      seedCode: String(body.seedCode || 'HM-SEED'),
      stage: String(body.stage || 'germinal'),
      evolutionLevel: Number(body.evolutionLevel || 0),
      dna: body.dna,
      attributes: body.attributes,
      levelProgress: body.levelProgress,
      expectations: body.expectations,
      recycledFeed: Array.isArray(body.recycledFeed) ? body.recycledFeed.slice(0, 8) : [],
      experiences: Array.isArray(body.experiences) ? body.experiences.slice(0, 24) : [],
      snapshots: Array.isArray(body.snapshots) ? body.snapshots.slice(0, 12) : [],
      recentHistory: Array.isArray(body.recentHistory) ? body.recentHistory.slice(-12) : [],
    });

    res.json(result);
  } catch (err) {
    console.error('Error generating proactive question:', err);
    const message = err instanceof Error ? err.message : 'Error generando pregunta del Homúnculo.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/detect-contradictions', verifyLocalSession, async (req: LocalSessionRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.dna) {
      res.status(400).json({ error: 'El estado del ADN es obligatorio.' });
      return;
    }

    const result = await detectContradictionsGemini({
      userName: typeof body.userName === 'string' ? body.userName.slice(0, 80) : undefined,
      initialMemory: typeof body.initialMemory === 'string' ? body.initialMemory.slice(0, 1500) : undefined,
      seedCode: String(body.seedCode || 'HM-SEED'),
      stage: String(body.stage || 'germinal'),
      evolutionLevel: Number(body.evolutionLevel || 0),
      dna: body.dna,
      experiences: Array.isArray(body.experiences) ? body.experiences.slice(0, 28) : [],
      snapshots: Array.isArray(body.snapshots) ? body.snapshots.slice(0, 12) : [],
    });

    res.json(result);
  } catch (err) {
    console.error('Error detecting narrative tensions:', err);
    const message = err instanceof Error ? err.message : 'Error analizando tensiones narrativas.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicación no compilada. Ejecuta npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HOMÚNCULO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
