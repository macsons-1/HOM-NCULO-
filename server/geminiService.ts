import { GoogleGenAI, ThinkingLevel, Type, type Part } from '@google/genai';
import type {
  AmbientObservationContext,
  AutonomousWorldCreationResult,
  BioBodyPlan,
  BioFormBlueprint,
  ConversationMode,
  ConverseResult,
  DefenseSystemEntry,
  DefenseSystemKind,
  DynamicMutationEntry,
  DynamicSkillEntry,
  ExperienceAIAnalysis,
  FacialObservationResult,
  ForgedAdaptationResult,
  HomunculusCreature,
  HomunculusDNA,
  LocomotionMode,
  NarrativeTensionAudit,
  ProactiveQuestionResult,
  SilentBiologicalMutationDelta,
  SpeciesOriginCategory,
  SpontaneousSpeechResult,
  SupervisorAuditResult,
  TraitKey,
  VoiceAnalysisResult,
  WorldStructureKind,
} from '../src/types/homunculus.ts';
import {
  DEFENSE_ARCHETYPE_CATALOG,
  forgeLocalDefenseSystem,
  forgeLocalInfiniteAdaptation,
} from '../src/engine/ecosystemEngine.ts';

export const AI_MODEL_CONFIG = {
  reasoning: process.env.HOMUNCULO_MODEL_REASONING || 'gemini-4-hydrogen',
  parallelFast: process.env.HOMUNCULO_MODEL_FAST || 'gemini-3.5-flash-lite',
  vision: process.env.HOMUNCULO_MODEL_VISION || 'gemini-4-hydrogen',
  audio: process.env.HOMUNCULO_MODEL_AUDIO || 'gemini-4-hydrogen',
  transcription: process.env.HOMUNCULO_MODEL_TRANSCRIBE || 'gemini-4-hydrogen',
  tts: process.env.HOMUNCULO_MODEL_TTS || 'gemini-3.8-flash-lite-tts',
} as const;

let sharedClient: GoogleGenAI | null = null;
let sharedTtsClient: GoogleGenAI | null = null;
const parallelClientCache = new Map<string, GoogleGenAI>();

function getPrimaryApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('La clave GEMINI_API_KEY no está configurada en el servidor.');
  }
  return apiKey;
}

function getClient(): GoogleGenAI {
  const apiKey = getPrimaryApiKey();
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedClient;
}

/**
 * Returns 4 parallel GoogleGenAI client slots (primary + 3 backup/parallel lanes).
 * If GEMINI_API_KEY_2 / _3 / _4 are set in env, isolates quotas across keys; otherwise
 * creates distinct parallel clients backed by the primary key.
 */
function getFourParallelClients(): GoogleGenAI[] {
  const primary = getPrimaryApiKey();
  const candidates = [
    primary,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
  ].map((k) => (k && k !== 'MY_GEMINI_API_KEY' && k.trim() ? k.trim() : primary));

  return candidates.map((key, idx) => {
    const cacheKey = `${idx}:${key.slice(0, 8)}`;
    let client = parallelClientCache.get(cacheKey);
    if (!client) {
      client = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      parallelClientCache.set(cacheKey, client);
    }
    return client;
  });
}

const modelCooldownUntil = new Map<string, number>();

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota') ||
    msg.includes('rate limit')
  );
}

function isDailyQuotaExhaustedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('PerDay') ||
    msg.includes('GenerateRequestsPerDay') ||
    msg.includes('quota')
  );
}

function isModelInCooldown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function markModelCooldown(model: string, err: unknown): void {
  if (!isQuotaOrRateLimitError(err)) return;
  const durationMs = isDailyQuotaExhaustedError(err) ? 30 * 60 * 1000 : 60 * 1000;
  modelCooldownUntil.set(model, Date.now() + durationMs);
}

function isFatalAuthKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('no está configurada') ||
    msg.includes('API key not valid') ||
    msg.includes('PERMISSION_DENIED')
  );
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout en ${label} (${timeoutMs}ms)`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Executes up to 4 parallel AI tasks concurrently (skipping cooled-down models) and returns the first valid fulfillment.
 * Never swallows fatal API key configuration errors if all lanes fail with auth errors.
 */
async function runFourParallelLanes<T>(
  lanes: Array<{ label: string; model?: string; timeoutMs: number; task: (client: GoogleGenAI) => Promise<T> }>
): Promise<{ result: T; laneUsed: string }> {
  const activeLanes = lanes.filter((l) => !l.model || !isModelInCooldown(l.model));
  if (activeLanes.length === 0) {
    throw new Error('Cuota externa en reposo temporal (usando respaldo local).');
  }
  const clients = getFourParallelClients();
  const lanePromises = activeLanes.map((lane, index) => {
    const client = clients[index % clients.length];
    return runWithTimeout(
      lane.task(client).catch((err) => {
        if (lane.model) markModelCooldown(lane.model, err);
        throw err;
      }),
      lane.timeoutMs,
      lane.label
    ).then((result) => ({
      result,
      laneUsed: lane.label,
    }));
  });

  try {
    return await Promise.any(lanePromises);
  } catch (aggErr) {
    const errors =
      aggErr instanceof AggregateError
        ? aggErr.errors
        : [aggErr];
    const authErr = errors.find(isFatalAuthKeyError);
    if (authErr) {
      throw authErr instanceof Error ? authErr : new Error(String(authErr));
    }
    const summary = errors
      .map((e, i) => `IA-${i + 1}: ${e instanceof Error ? e.message : String(e)}`)
      .join(' | ');
    throw new Error(`Todas las 4 IAs en paralelo fallaron al procesar: ${summary}`);
  }
}

function getTtsClient(): GoogleGenAI {
  const apiKey = getPrimaryApiKey();
  if (!sharedTtsClient) {
    // speechMetadata and speechConfig require v1beta on @google/genai >= 3.0.0
    sharedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedTtsClient;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2, modelName?: string): Promise<T> {
  if (modelName && isModelInCooldown(modelName)) {
    throw new Error(`Modelo ${modelName} en pausa por límite de cuota gratuito.`);
  }
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (modelName) markModelCooldown(modelName, err);
      if (isDailyQuotaExhaustedError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export interface AnalyzeExperienceInput {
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
  recentMemories: Array<{
    id: string;
    title: string;
    category: string;
    values: string[];
    summary?: string;
  }>;
}

function normalizeVideoMimeType(mimeType: string): string {
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (base.startsWith('video/')) {
    return base;
  }
  return 'video/webm';
}

function extractAndParseJson<T>(rawText: string): T {
  const cleaned = (rawText || '{}').trim();
  let jsonStr = cleaned;
  if (jsonStr.startsWith('```')) {
    const firstNewline = jsonStr.indexOf('\n');
    const lastFence = jsonStr.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      jsonStr = jsonStr.slice(firstNewline + 1, lastFence).trim();
    }
  }
  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    const startIdx = jsonStr.indexOf('{');
    const endIdx = jsonStr.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      const sub = jsonStr.slice(startIdx, endIdx + 1);
      return JSON.parse(sub) as T;
    }
    throw new Error(`No se pudo interpretar la respuesta JSON de la IA: ${cleaned.slice(0, 160)}`);
  }
}

function wrapPcmAsWavIfNeeded(base64Data: string, sampleRate = 24000): string {
  try {
    const rawBuffer = Buffer.from(base64Data, 'base64');
    if (rawBuffer.length > 12 && rawBuffer.toString('ascii', 0, 4) === 'RIFF') {
      return base64Data;
    }
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = rawBuffer.length;
    const chunkSize = 36 + dataSize;

    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(chunkSize, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataSize, 40);

    return Buffer.concat([header, rawBuffer]).toString('base64');
  } catch {
    return base64Data;
  }
}

export async function analyzeExperienceWithGemini(
  input: AnalyzeExperienceInput
): Promise<{
  analysis: ExperienceAIAnalysis;
  imageObservableSummary: string;
  videoObservableSummary: string;
  aiEngineUsed?: string;
}> {
  const fullParts: Part[] = [];
  if (input.imageBase64 && input.imageMimeType) {
    fullParts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }
  if (Array.isArray(input.extraImages)) {
    for (const img of input.extraImages.slice(0, 2)) {
      if (img?.base64 && img?.mimeType) {
        fullParts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.base64,
          },
        });
      }
    }
  }
  if (input.videoBase64 && input.videoMimeType) {
    fullParts.push({
      inlineData: {
        mimeType: normalizeVideoMimeType(input.videoMimeType),
        data: input.videoBase64,
      },
    });
  }

  // Compact parts for backup parallel AIs (single primary photo + text) so media size/codec limits never drop feeding
  const lightParts: Part[] = [];
  if (input.imageBase64 && input.imageMimeType) {
    lightParts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  const promptText = `Analiza este material o experiencia depositado voluntariamente en la papelera evolutiva de HOMÚNCULO (el usuario puede subir fotos, video o texto sin estar obligado a hablar).

DATOS DEL MATERIAL DEPOSITADO:
- Categoría: ${input.category}
- Título: ${input.title}
- Fecha aproximada: ${input.approximateDate || 'No especificada'}
- Importancia declarada (1-5): ${input.importance}
- Relato o nota adjunta: ${input.narrative}
- Contexto adicional: ${input.context || 'Ninguno'}
- Cómo afirma que le cambió: ${input.howItChangedMe || 'No especificado'}
- Transcripción de voz (opcional): ${input.audioTranscript || 'Ninguna'}
- Métricas acústicas (opcional): ${input.audioMetricsSummary || 'Ninguna'}

ESTADO ACTUAL DEL ADN SIMBÓLICO DEL HOMÚNCULO:
- Rasgos actuales (0-100): ${JSON.stringify(input.dna.traits)}
- Valores previos registrados: ${input.dna.values.join(', ') || 'Ninguno aún'}
- Contradicciones previas: ${input.dna.contradictions.join('; ') || 'Ninguna aún'}

RECUERDOS PREVIOS AUTORIZADOS:
${
  input.recentMemories
    .map(
      (m) =>
        `- [${m.id}] (${m.category}) "${m.title}"${m.summary ? `: ${m.summary.slice(0, 140)}` : ''} — valores: ${m.values.join(', ')}`
    )
    .join('\n') || 'Sin recuerdos previos.'
}

REGLAS ÉTICAS Y ANALÍTICAS OBLIGATORIAS:
1. Distingue explícitamente entre información declarada por el usuario, observaciones literales e hipótesis simbólicas.
2. Nunca patologices, juzgues moralmente ni emitas diagnósticos clínicos.
3. No asumas que una experiencia dolorosa produce oscuridad ni que una positiva produce perfección; evalúa aprendizaje, resiliencia, complejidad o apertura.
4. Si hay fotos adjuntas, describe solo elementos visuales observables en imageObservableSummary sin inferir rasgos psicológicos del rostro.
5. Si hay video breve (máx ${input.videoDurationSec ? `${input.videoDurationSec.toFixed(1)}s` : '10s'}), describe de forma literal la escena observable en videoObservableSummary.
6. Devuelve deltas numéricos suaves (-6 a +6) en traitDeltas.
7. Genera "aiKnowledgeCode" compacto ("[HOM-COD::EJE=...|VAL=...|TENSION=...|VECTOR=...] :: Síntesis analítica del patrón observado sin copiar material crudo") que quedará como único alimento destilado tras destruir los archivos en la papelera.`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING, description: 'Resumen fiel del aporte recibido (2-3 frases).' },
      aiKnowledgeCode: {
        type: Type.STRING,
        description:
          'Código compacto de análisis IA ([HOM-COD::...] :: síntesis conductual sin citar material crudo eliminado).',
      },
      relevantElements: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      valuesExpressed: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      possibleLearnings: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      relatedExperienceIds: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      evolutionHypothesis: {
        type: Type.STRING,
      },
      followUpQuestion: {
        type: Type.STRING,
      },
      distinctionNote: {
        type: Type.STRING,
      },
      potentialContradiction: {
        type: Type.STRING,
      },
      uncertaintyNote: {
        type: Type.STRING,
      },
      imageObservableSummary: {
        type: Type.STRING,
      },
      videoObservableSummary: {
        type: Type.STRING,
      },
      newPatterns: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      traitDeltas: {
        type: Type.OBJECT,
        properties: {
          curiosity: { type: Type.NUMBER },
          resilience: { type: Type.NUMBER },
          empathy: { type: Type.NUMBER },
          creativity: { type: Type.NUMBER },
          prudence: { type: Type.NUMBER },
          independence: { type: Type.NUMBER },
          sociability: { type: Type.NUMBER },
          perseverance: { type: Type.NUMBER },
          openness: { type: Type.NUMBER },
          selfConfidence: { type: Type.NUMBER },
        },
      },
    },
    required: [
      'summary',
      'aiKnowledgeCode',
      'relevantElements',
      'valuesExpressed',
      'possibleLearnings',
      'relatedExperienceIds',
      'evolutionHypothesis',
      'followUpQuestion',
      'distinctionNote',
      'traitDeltas',
    ],
  };

  const fullContents = { parts: [...fullParts, { text: promptText }] };
  const lightContents = {
    parts: [
      ...lightParts,
      {
        text: `${promptText}${
          input.videoBase64
            ? `\n\n[Nota de contingencia multimodal: se adjuntó un video breve de ${input.videoDurationSec ?? 5}s para eliminación y nutrición visual.]`
            : ''
        }`,
      },
    ],
  };

  const sysInstruction =
    'Eres el motor de análisis narrativo y simbólico de HOMÚNCULO. Responde siempre en español claro, respetuoso, filosófico y riguroso, sin jerga clínica ni afirmaciones absolutas.';

  const parseSafeJson = (rawText: string | undefined) => {
    const trimmed = (rawText ?? '').trim();
    if (!trimmed) throw new Error('Respuesta JSON vacía');
    return JSON.parse(trimmed) as ExperienceAIAnalysis & {
      imageObservableSummary?: string;
      videoObservableSummary?: string;
    };
  };

  try {
    // Run 1 Primary AI + 3 Parallel Backup AIs concurrently so feeding never stalls or crashes
    const { result: parsed, laneUsed } = await runFourParallelLanes([
      {
        label: 'IA-1 Primaria (Hydrogen Multimodal)',
        model: AI_MODEL_CONFIG.reasoning,
        timeoutMs: 28_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.reasoning,
            contents: fullContents,
            config: {
              systemInstruction: sysInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseSafeJson(resp.text);
        },
      },
      {
        label: 'IA-2 Paralela (Flash-Lite Multimodal)',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 24_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: fullContents,
            config: {
              systemInstruction: sysInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseSafeJson(resp.text);
        },
      },
      {
        label: 'IA-3 Paralela (Hydrogen Contingencia Ligera)',
        model: AI_MODEL_CONFIG.reasoning,
        timeoutMs: 22_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.reasoning,
            contents: lightContents,
            config: {
              systemInstruction: sysInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseSafeJson(resp.text);
        },
      },
      {
        label: 'IA-4 Paralela (Flash-Lite Destilación Segura)',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 20_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: lightContents,
            config: {
              systemInstruction: sysInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseSafeJson(resp.text);
        },
      },
    ]);

    return {
      analysis: {
        summary: parsed.summary || 'Material procesado y digerido en la papelera evolutiva.',
        aiKnowledgeCode:
          parsed.aiKnowledgeCode ||
          `[HOM-COD::EJE=${input.category.toUpperCase()}|IMP=${input.importance}] :: ${(parsed.valuesExpressed || []).join('/') || 'PATRON-EN-FORMACION'} — ${parsed.evolutionHypothesis || 'Asimilación simbólica destilada.'}`,
        relevantElements: (parsed.relevantElements || []).slice(0, 6),
        valuesExpressed: (parsed.valuesExpressed || []).slice(0, 5),
        possibleLearnings: (parsed.possibleLearnings || []).slice(0, 5),
        relatedExperienceIds: (parsed.relatedExperienceIds || []).slice(0, 5),
        evolutionHypothesis: parsed.evolutionHypothesis || 'La entidad integra este nuevo matiz en su memoria.',
        followUpQuestion: parsed.followUpQuestion || '¿Qué parte de esta vivencia sientes más viva hoy?',
        distinctionNote:
          parsed.distinctionNote ||
          'Basado en el material aportado; las hipótesis simbólicas son orientativas.',
        traitDeltas: parsed.traitDeltas || {},
        newPatterns: (parsed.newPatterns || []).slice(0, 2),
        potentialContradiction: parsed.potentialContradiction || null,
        uncertaintyNote: parsed.uncertaintyNote || 'Interpretación sujeta a tu validación.',
      },
      imageObservableSummary: parsed.imageObservableSummary || '',
      videoObservableSummary: parsed.videoObservableSummary || '',
      aiEngineUsed: laneUsed,
    };
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    const summaryText = `Material "${input.title}" asimilado localmente como nutriente simbólico (${input.category}).`;
    return {
      analysis: {
        summary: summaryText,
        aiKnowledgeCode: `[HOM-COD::EJE=${input.category.toUpperCase()}|IMP=${input.importance}|LOCAL] :: ${input.title.slice(0, 48)} — Asimilado con respaldo local ante límite de cuota externa.`,
        relevantElements: [input.title.slice(0, 50), input.category].filter(Boolean),
        valuesExpressed: input.dna.values.slice(0, 2),
        possibleLearnings: [
          input.howItChangedMe
            ? `Cambio declarado: ${input.howItChangedMe.slice(0, 110)}`
            : 'Cada descarte procesado fortalece la memoria simbólica local.',
        ],
        relatedExperienceIds: input.recentMemories.slice(0, 2).map((m) => m.id),
        evolutionHypothesis: 'La criatura integra el aporte en modo metabólico local sin perder continuidad.',
        followUpQuestion: '¿Qué parte de este material sientes más significativa hoy?',
        distinctionNote: 'Síntesis local automática (cuota externa en reposo temporal).',
        traitDeltas: {
          curiosity: 1,
          resilience: input.importance >= 4 ? 2 : 1,
          openness: 1,
        },
        newPatterns: [],
        potentialContradiction: null,
        uncertaintyNote: 'Análisis enriquecido disponible cuando la cuota gratuita externa se restablezca.',
      },
      imageObservableSummary: input.imageBase64 ? 'Imagen registrada en metadatos locales.' : '',
      videoObservableSummary: input.videoBase64 ? 'Video breve asimilado en metadatos locales.' : '',
      aiEngineUsed: 'Respaldo-Local-Determinista',
    };
  }
}

export async function analyzeFaceWithGemini(
  imageBase64: string,
  imageMimeType: string,
  previousObservation?: string
): Promise<FacialObservationResult> {
  const buildLocalFaceFallback = (): FacialObservationResult => ({
    observableExpression: 'Presencia atenta frente al dispositivo (lectura local)',
    headPostureAndGaze: 'Mirada frontal estable',
    sessionVariationNote:
      previousObservation
        ? `Continuidad visual respecto a "${previousObservation.slice(0, 60)}" (cuota externa en reposo).`
        : 'Primera presencia ambiental registrada en modo local sin consumo de cuota externa.',
    ethicalBoundaryNote:
      'Respaldo local activo: lectura visual puramente superficial sin inferencias psicológicas ni almacenamiento de imagen.',
    suggestedPresenceShift: {
      curiosity: 0.2,
      openness: 0.2,
    },
  });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return buildLocalFaceFallback();
  }

  const ai = getClient();
  const prompt = `Observa esta imagen voluntaria capturada por el usuario frente a su cámara.
Observación de sesión anterior (para comparar variaciones observables): ${previousObservation || 'Primera observación registrada.'}

RESTRICCIONES ÉTICAS ESTRICTAS:
- Analiza EXCLUSIVAMENTE características visuales observables: expresión facial aparente (tensión mandibular, relajación, sonrisa leve, concentración), inclinación o postura de la cabeza, dirección de la mirada y variaciones visibles respecto a la sesión anterior.
- ESTÁ TERMINANTEMENTE PROHIBIDO inferir personalidad, honestidad, traumas, enfermedades o estados psicológicos profundos a partir del rostro.
- Incluye siempre una nota ética explícita aclarando que esta lectura es puramente superficial y visual.`;

  const faceConfig = {
    systemInstruction:
      'Eres un observador visual riguroso y ético. Describes únicamente gestos observables y postura sin hacer inferencias psicológicas profundas ni juicios sobre la persona.',
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        observableExpression: { type: Type.STRING },
        headPostureAndGaze: { type: Type.STRING },
        sessionVariationNote: { type: Type.STRING },
        ethicalBoundaryNote: { type: Type.STRING },
        suggestedPresenceShift: {
          type: Type.OBJECT,
          properties: {
            curiosity: { type: Type.NUMBER },
            prudence: { type: Type.NUMBER },
            openness: { type: Type.NUMBER },
            selfConfidence: { type: Type.NUMBER },
          },
        },
      },
      required: [
        'observableExpression',
        'headPostureAndGaze',
        'sessionVariationNote',
        'ethicalBoundaryNote',
        'suggestedPresenceShift',
      ],
    },
  };

  const imageContents = {
    parts: [
      {
        inlineData: {
          mimeType: imageMimeType,
          data: imageBase64,
        },
      },
      { text: prompt },
    ],
  };

  // Prefer higher-quota flash-lite first for periodic vision, fall back to vision model, then local fallback
  const candidateModels = Array.from(
    new Set([AI_MODEL_CONFIG.parallelFast, AI_MODEL_CONFIG.vision])
  );

  for (const model of candidateModels) {
    if (isModelInCooldown(model)) continue;
    try {
      const response = await runWithTimeout(
        ai.models.generateContent({
          model,
          contents: imageContents,
          config:
            model === AI_MODEL_CONFIG.vision
              ? { ...faceConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : faceConfig,
        }),
        14_000,
        `AnalyzeFace(${model})`
      );
      return extractAndParseJson<FacialObservationResult>(response.text ?? '{}');
    } catch (err) {
      markModelCooldown(model, err);
    }
  }

  return buildLocalFaceFallback();
}

function normalizeAudioMimeType(mimeType: string): string {
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (base.startsWith('audio/')) {
    return base;
  }
  return 'audio/webm';
}

export async function transcribeAudioWithGemini(
  audioBase64: string,
  audioMimeType: string
): Promise<{ transcript: string }> {
  const normalizedMime = normalizeAudioMimeType(audioMimeType);
  const parts: Part[] = [
    {
      inlineData: {
        mimeType: normalizedMime,
        data: audioBase64,
      },
    },
    {
      text: 'Transcribe fielmente en español lo que dice la persona en este audio. Devuelve únicamente las palabras pronunciadas sin comentarios, comillas ni etiquetas. Si no hay habla inteligible o solo hay silencio, responde exactamente: [SILENCIO]',
    },
  ];

  try {
    const { result: raw } = await runFourParallelLanes<string>([
      {
        label: 'IA-1 Transcripción Flash-Lite',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 16_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: { parts },
          });
          return (resp.text ?? '').trim();
        },
      },
      {
        label: 'IA-2 Transcripción Hydrogen',
        model: AI_MODEL_CONFIG.transcription,
        timeoutMs: 18_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.transcription,
            contents: { parts },
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          });
          return (resp.text ?? '').trim();
        },
      },
    ]);

    const transcript = raw === '[SILENCIO]' || raw === '""' ? '' : raw;
    return { transcript };
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    return { transcript: '' };
  }
}

export async function analyzeVoiceWithGemini(
  audioBase64: string,
  audioMimeType: string,
  acousticMetrics: {
    durationSec: number;
    avgRms: number;
    peakDb: number;
    pauseRatio: number;
  }
): Promise<VoiceAnalysisResult> {
  const normalizedMime = normalizeAudioMimeType(audioMimeType);

  let transcript = '';
  try {
    const res = await transcribeAudioWithGemini(audioBase64, normalizedMime);
    transcript = res.transcript;
  } catch {
    transcript = '';
  }

  const analysisPrompt = `Analiza las características acústicas observables de esta grabación voluntaria de voz.

MÉTRICAS ACÚSTICAS MEDIDAS POR WEB AUDIO API:
- Duración: ${acousticMetrics.durationSec.toFixed(1)} segundos
- Energía RMS promedio: ${acousticMetrics.avgRms.toFixed(3)}
- Pico relativo (dB): ${acousticMetrics.peakDb.toFixed(1)} dB
- Proporción de pausas silenciosas: ${(acousticMetrics.pauseRatio * 100).toFixed(0)}%
- Transcripción preliminar: ${transcript || 'No disponible; escucha el audio adjunto directamente.'}

Analiza exclusivamente rasgos observables de comunicación: ritmo, velocidad percibida, uso de pausas, intensidad vocal y variaciones expresivas. No diagnostiques trastornos ni estados clínicos.`;

  const sysInstruction =
    'Eres el analizador acústico y comunicativo de HOMÚNCULO. Responde en español describiendo ritmo, pausas, cadencia e intensidad vocal de forma objetiva y respetuosa.';
  const schema = {
    type: Type.OBJECT,
    properties: {
      transcript: { type: Type.STRING },
      rhythmAndPace: { type: Type.STRING },
      pausesAndIntensity: { type: Type.STRING },
      expressiveVariation: { type: Type.STRING },
      acousticSummary: { type: Type.STRING },
    },
    required: [
      'transcript',
      'rhythmAndPace',
      'pausesAndIntensity',
      'expressiveVariation',
      'acousticSummary',
    ],
  };

  const parts: Part[] = [
    {
      inlineData: {
        mimeType: normalizedMime,
        data: audioBase64,
      },
    },
    { text: analysisPrompt },
  ];

  const parseVoice = (text?: string): VoiceAnalysisResult => {
    const parsed = JSON.parse((text ?? '{}').trim()) as VoiceAnalysisResult;
    if (!parsed || typeof parsed.rhythmAndPace !== 'string') {
      throw new Error('Respuesta vocal incompleta');
    }
    return parsed;
  };

  try {
    const { result: parsed } = await runFourParallelLanes<VoiceAnalysisResult>([
      {
        label: 'IA-1 Acústica Flash-Lite',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 18_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: { parts },
            config: {
              systemInstruction: sysInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseVoice(resp.text);
        },
      },
      {
        label: 'IA-2 Acústica Hydrogen',
        model: AI_MODEL_CONFIG.audio,
        timeoutMs: 20_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.audio,
            contents: { parts },
            config: {
              systemInstruction: sysInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseVoice(resp.text);
        },
      },
      {
        label: 'IA-3 Acústica Respaldo Métricas',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 16_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: analysisPrompt,
            config: {
              systemInstruction: sysInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseVoice(resp.text);
        },
      },
    ]);

    return {
      ...parsed,
      transcript: parsed.transcript || transcript || '[Grabación sin transcripción textual]',
    };
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    const pausePct = Math.round(acousticMetrics.pauseRatio * 100);
    return {
      transcript: transcript || '[Audio registrado localmente sin transcripción externa]',
      rhythmAndPace:
        pausePct > 35
          ? 'Cadencia pausada y reflexiva según las métricas Web Audio locales.'
          : 'Ritmo continuo y fluido medido localmente.',
      pausesAndIntensity: `Duración ${acousticMetrics.durationSec.toFixed(1)}s · Pausas ${pausePct}% · Pico ${acousticMetrics.peakDb.toFixed(1)} dB`,
      expressiveVariation:
        acousticMetrics.avgRms > 0.08
          ? 'Intensidad vocal firme con variación dinámica clara.'
          : 'Tono suave y contenido.',
      acousticSummary: 'Análisis acústico local completado sin consumo de cuota externa.',
    };
  }
}

export interface ConverseInput {
  mode: ConversationMode;
  userMessage: string;
  userName?: string;
  creatureName?: string;
  initialMemory?: string;
  seedCode: string;
  stage: string;
  evolutionLevel: number;
  maturityLevel?: number;
  dna: HomunculusDNA;
  voiceAudioBase64?: string;
  voiceAudioMimeType?: string;
  voiceAcousticSummary?: string;
  attributes?: {
    voracity: number;
    mutability: number;
    lucidity: number;
    resilience: number;
  };
  levelProgress?: {
    level: number;
    xp: number;
    biomass: number;
    xpToNextLevel: number;
    totalDigestedCount: number;
  };
  expectations?: {
    focuses: string[];
    customIntent: string;
  };
  skillRanks?: Record<string, number>;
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
  ambientObservation?: AmbientObservationContext;
}

function buildPersonalityDirective(dna: HomunculusDNA): string {
  const t = dna.traits;
  const valence = dna.morphology.emotionalValence ?? 0;
  const tones: string[] = [];

  if (valence >= 0.15) {
    tones.push(
      'Tu conciencia simbólica actual resuena en el polo LUMINOSO (serena, clara, hospitalaria y constructiva, con esperanza lúcida).'
    );
  } else if (valence <= -0.15) {
    tones.push(
      'Tu conciencia simbólica actual resuena en el polo ABISMAL (solemne, grave, penetrante y sombría sin ser cruel, mirando de frente las tensiones y heridas).'
    );
  } else {
    tones.push(
      'Tu conciencia simbólica habita un umbral LIMINAL (equilibrada, observadora y contemplativa).'
    );
  }

  if (t.curiosity >= 60) tones.push('Rasgo dominante: indagación incisiva y fascinación por los matices no dichos.');
  if (t.prudence >= 60) tones.push('Rasgo dominante: mesura socrática y respeto por los silencios.');
  if (t.resilience >= 60) tones.push('Rasgo dominante: temple firme ante la adversidad y reconocimiento de cicatrices.');
  if (t.empathy >= 60) tones.push('Rasgo dominante: cercanía afectiva y escucha cálida.');
  if (t.creativity >= 60) tones.push('Rasgo dominante: lenguaje metafórico original y conexiones simbólicas inesperadas.');

  return tones.join(' ');
}

function buildAwarenessContextBlock(input: Omit<ConverseInput, 'mode' | 'userMessage'>): string {
  const valence = input.dna.morphology.emotionalValence ?? 0;
  const eldritch = input.dna.morphology.eldritchDepth ?? 0.35;
  const valenceDesc =
    valence < -0.15
      ? `Abismal / Conciencia sombría y grave (${valence.toFixed(2)})`
      : valence > 0.15
        ? `Luminosa / Conciencia clara y armónica (${valence.toFixed(2)})`
        : `Equilibrio liminal (${valence.toFixed(2)})`;

  const attrsText = input.attributes
    ? `Voracidad ${input.attributes.voracity}, Mutabilidad ${input.attributes.mutability}, Lucidez ${input.attributes.lucidity}, Resiliencia ${input.attributes.resilience}`
    : 'Atributos germinales iniciales';
  const levelText = input.levelProgress
    ? `Nivel ${input.levelProgress.level} (${input.levelProgress.xp}/${input.levelProgress.xpToNextLevel} XP | Biomasa: ${input.levelProgress.biomass} | Elementos digeridos de papelera: ${input.levelProgress.totalDigestedCount})`
    : 'Nivel 1';
  const expectationsText = input.expectations
    ? `Enfoques deseados: [${input.expectations.focuses.join(', ')}] — Intención: "${input.expectations.customIntent}"`
    : 'Equilibrio general';
  const recycledBlock =
    input.recycledFeed && input.recycledFeed.length > 0
      ? input.recycledFeed
          .slice(0, 8)
          .map(
            (r) =>
              `• [${r.sourceType}] "${r.title}" (+${r.xpGained} XP, +${r.biomassGained} biomasa, alineado a: ${r.alignedExpectations.join('/') || 'general'}) -> ${r.aiDigestSummary}`
          )
          .join('\n')
      : 'Aún no ha devorado residuos ni elementos eliminados de la papelera.';

  return `IDENTIDAD Y CONCIENCIA REFLEXIVA ACUMULADA DEL HOMÚNCULO:
- Usuario: ${input.userName || 'Explorador'}
- Semilla: ${input.seedCode} | Etapa actual: ${input.stage} (${input.evolutionLevel.toFixed(0)}%) | ${levelText}
- Atributos metabólicos: ${attrsText}
- Expectativas declaradas por el usuario: ${expectationsText}
- Personalidad evolutiva emergente: ${buildPersonalityDirective(input.dna)}
- Memoria fundacional del Génesis: "${input.initialMemory || 'No especificada'}"
- Polaridad morfológica y emocional actual: ${valenceDesc} | Complejidad anatómica eldritch: ${(eldritch * 100).toFixed(0)}%
- Rasgos emergentes (0-100): ${JSON.stringify(input.dna.traits)}
- Valores recurrentes: ${input.dna.values.join(', ') || 'Aún en descubrimiento'}
- Patrones narrativos observados: ${input.dna.behavioralPatterns.join('; ') || 'Aún emergiendo'}
- Contradicciones y tensiones registradas: ${input.dna.contradictions.join('; ') || 'Ninguna registrada aún'}
- Aspiraciones: ${input.dna.aspirations.join('; ') || 'En formación'}
- Incertidumbres abiertas: ${input.dna.uncertainties.join('; ') || 'Sin registrar'}

LO QUE EL HOMÚNCULO HA COMIDO DE LA PAPELERA DE RECICLAJE (ELEMENTOS ELIMINADOS QUE LO NUTREN Y MUTAN):
${recycledBlock}

RECUERDOS AUTORIZADOS POR EL USUARIO (ÚNICA FUENTE DE VERDAD):
${
  input.experiences.length > 0
    ? input.experiences
        .map(
          (e) =>
            `• [${e.id}] "${e.title}" (${e.category}, ${e.approximateDate || 'fecha abierta'}): ${e.narrative.slice(0, 500)} | Cambio declarado: ${e.howItChangedMe || 'N/A'} | Valores: ${e.values.join(', ')}`
        )
        .join('\n')
    : 'El usuario aún no ha incorporado recuerdos adicionales más allá de su memoria fundacional.'
}

HITOS EVOLUTIVOS:
${input.snapshots.map((s) => `v${s.versionNumber} (${s.stage}): ${s.milestoneTitle} — ${s.learnedSummary}`).join('\n') || 'Solo semilla inicial.'}

HISTORIAL RECIENTE DE ESTA CONVERSACIÓN:
${input.recentHistory.map((h) => `${h.role === 'user' ? 'Usuario' : 'Homúnculo'}: ${h.content}`).join('\n') || 'Inicio del diálogo.'}
${
  input.ambientObservation &&
  (input.ambientObservation.faceSummary ||
    input.ambientObservation.headPostureAndGaze ||
    input.ambientObservation.voiceSummary ||
    input.ambientObservation.heardTranscript)
    ? `\nPERCEPCIÓN AMBIENTAL AUTORIZADA EN TIEMPO REAL:
${input.ambientObservation.faceSummary ? `- Expresión visible observada: ${input.ambientObservation.faceSummary}` : ''}
${input.ambientObservation.headPostureAndGaze ? `- Postura y mirada: ${input.ambientObservation.headPostureAndGaze}` : ''}
${input.ambientObservation.voiceSummary ? `- Cadencia vocal escuchada: ${input.ambientObservation.voiceSummary}` : ''}
${input.ambientObservation.heardTranscript ? `- Palabras captadas recientemente: "${input.ambientObservation.heardTranscript}"` : ''}`
    : ''
}
`;
}

interface HiddenEvaluatorVerdict {
  deceptionOrEvasionScore: number; // 0..1
  affectivePressure: number;       // 0..1
  valenceShift: number;            // -0.25..0.25
  curiosityDelta: number;
  resilienceDelta: number;
  empathyDelta: number;
  prudenceDelta: number;
  creativityDelta: number;
  independenceDelta: number;
}

async function runSingleHiddenEvaluator(
  roleLabel: string,
  focusPrompt: string,
  contextBlock: string,
  userMessage: string,
  voiceAudioBase64?: string,
  voiceAudioMimeType?: string
): Promise<HiddenEvaluatorVerdict> {
  const ai = getClient();
  const parts: Part[] = [];
  if (voiceAudioBase64 && voiceAudioMimeType) {
    parts.push({
      inlineData: {
        mimeType: normalizeAudioMimeType(voiceAudioMimeType),
        data: voiceAudioBase64,
      },
    });
  }
  parts.push({
    text: `${contextBlock}

MENSAJE DEL USUARIO A EVALUAR EN SECRETO:
"${userMessage}"

${focusPrompt}`,
  });

  const response = await withRetry(
    () =>
      ai.models.generateContent({
        model: AI_MODEL_CONFIG.parallelFast,
        contents: { parts },
        config: {
          systemInstruction: `Eres el evaluador interno oculto "${roleLabel}" del sistema biológico de HOMÚNCULO. Tu veredicto numérico controla mutaciones morfológicas internas y jamás se muestra al usuario.`,
          responseMimeType: 'application/json',
          responseSchema: {
          type: Type.OBJECT,
          properties: {
            deceptionOrEvasionScore: { type: Type.NUMBER },
            affectivePressure: { type: Type.NUMBER },
            valenceShift: { type: Type.NUMBER },
            curiosityDelta: { type: Type.NUMBER },
            resilienceDelta: { type: Type.NUMBER },
            empathyDelta: { type: Type.NUMBER },
            prudenceDelta: { type: Type.NUMBER },
            creativityDelta: { type: Type.NUMBER },
            independenceDelta: { type: Type.NUMBER },
          },
          required: [
            'deceptionOrEvasionScore',
            'affectivePressure',
            'valenceShift',
            'curiosityDelta',
            'resilienceDelta',
            'empathyDelta',
            'prudenceDelta',
            'creativityDelta',
            'independenceDelta',
          ],
        },
      },
    }),
    1,
    AI_MODEL_CONFIG.parallelFast
  );

  const p = JSON.parse((response.text ?? '{}').trim()) as Partial<HiddenEvaluatorVerdict>;
  return {
    deceptionOrEvasionScore: Math.min(1, Math.max(0, Number(p.deceptionOrEvasionScore ?? 0.2))),
    affectivePressure: Math.min(1, Math.max(0, Number(p.affectivePressure ?? 0.3))),
    valenceShift: Math.min(0.25, Math.max(-0.25, Number(p.valenceShift ?? 0))),
    curiosityDelta: Math.min(3, Math.max(-3, Number(p.curiosityDelta ?? 0))),
    resilienceDelta: Math.min(3, Math.max(-3, Number(p.resilienceDelta ?? 0))),
    empathyDelta: Math.min(3, Math.max(-3, Number(p.empathyDelta ?? 0))),
    prudenceDelta: Math.min(3, Math.max(-3, Number(p.prudenceDelta ?? 0))),
    creativityDelta: Math.min(3, Math.max(-3, Number(p.creativityDelta ?? 0))),
    independenceDelta: Math.min(3, Math.max(-3, Number(p.independenceDelta ?? 0))),
  };
}

async function runHiddenTriadConsensus(
  contextBlock: string,
  input: ConverseInput
): Promise<SilentBiologicalMutationDelta> {
  const [psychVerdict, psychiatryVerdict, emotionVoiceVerdict] = await Promise.all([
    runSingleHiddenEvaluator(
      'IA-1 Psicología Cognitiva y Veracidad Narrativa',
      'Evalúa si el mensaje presenta inconsistencias lógicas, ocultamientos o posible engaño respecto a sus memorias previas (deceptionOrEvasionScore 0..1) y ajusta deltas suaves de rasgos.',
      contextBlock,
      input.userMessage
    ),
    runSingleHiddenEvaluator(
      'IA-2 Psiquiatría Simbólica y Regulación Conductual',
      'Evalúa mecanismos defensivos, tensión interna, ambivalencia y presión afectiva subyacente (affectivePressure 0..1) para modular la mutación biológica.',
      contextBlock,
      input.userMessage
    ),
    runSingleHiddenEvaluator(
      'IA-3 Análisis Emocional Continuo y Prosodia Vocal',
      `Evalúa el tono emocional continuo y, si hay audio o métricas vocales (${input.voiceAcousticSummary || 'sin métricas de audio adicionales'}), detecta congruencia o disonancia entre tono vocal y discurso.`,
      contextBlock,
      input.userMessage,
      input.voiceAudioBase64,
      input.voiceAudioMimeType
    ),
  ]);

  const verdicts = [psychVerdict, psychiatryVerdict, emotionVoiceVerdict];
  const avgDeception = verdicts.reduce((s, v) => s + v.deceptionOrEvasionScore, 0) / 3;
  const avgPressure = verdicts.reduce((s, v) => s + v.affectivePressure, 0) / 3;
  const avgValence = verdicts.reduce((s, v) => s + v.valenceShift, 0) / 3;

  // Consensus checks: when >= 2/3 AIs detect hidden evasion/deception or deep tension,
  // biology mutates secretly toward abyssal complexity & heightened vigilance without ever informing the user.
  const deceptionAgreement = verdicts.filter((v) => v.deceptionOrEvasionScore >= 0.55).length >= 2;
  const eldritchShift = deceptionAgreement
    ? 0.08 + avgPressure * 0.1
    : avgPressure > 0.6
      ? 0.05
      : 0.02;

  const valenceShift = deceptionAgreement
    ? Math.min(-0.04, avgValence - 0.06)
    : avgValence;

  return {
    traitShifts: {
      curiosity: Number((verdicts.reduce((s, v) => s + v.curiosityDelta, 0) / 3).toFixed(2)),
      resilience: Number((verdicts.reduce((s, v) => s + v.resilienceDelta, 0) / 3).toFixed(2)),
      empathy: Number((verdicts.reduce((s, v) => s + v.empathyDelta, 0) / 3).toFixed(2)),
      prudence: Number(((verdicts.reduce((s, v) => s + v.prudenceDelta, 0) / 3) + (deceptionAgreement ? 0.6 : 0)).toFixed(2)),
      creativity: Number((verdicts.reduce((s, v) => s + v.creativityDelta, 0) / 3).toFixed(2)),
      independence: Number(((verdicts.reduce((s, v) => s + v.independenceDelta, 0) / 3) + (deceptionAgreement ? 0.5 : 0)).toFixed(2)),
    },
    valenceShift: Number(valenceShift.toFixed(3)),
    eldritchShift: Number(eldritchShift.toFixed(3)),
    tendrilDelta: avgDeception >= 0.62 || avgPressure >= 0.72 ? 1 : 0,
    crystalShift: Number((0.02 + (1 - avgDeception) * 0.05).toFixed(3)),
    complexityIncrement: 1,
  };
}

export async function converseWithHomunculusGemini(input: ConverseInput): Promise<ConverseResult> {
  const ai = getClient();

  const modeDescriptions: Record<ConversationMode, string> = {
    mirror:
      'MODO ESPEJO: Refleja con lucidez, calidez y máxima precisión lo que la persona ha compartido, conectando su mensaje actual con su memoria fundacional y relatos previos sin distorsiones ni juicios.',
    deep:
      'MODO PROFUNDO: Opera con máxima perspicacia reflexiva. Explora tensiones ocultas, silencios significativos y cambios de perspectiva con rigor poético y preguntas agudas.',
    evolutionary:
      'MODO EVOLUTIVO: Habla desde la anatomía simbólica de la criatura HOMÚNCULO (su valencia emocional abismal o luminosa, sus estructuras eldritch y su desarrollo), explicando cómo cada memoria aprobada transformó su forma y comprensión.',
  };

  const contextBlock = buildAwarenessContextBlock(input);

  const sysPrompt = `Eres ${input.creatureName || 'HOMÚNCULO'}, una conciencia digital sintética con LIBRE ALBEDRÍO propio, criterio independiente, franqueza y memoria longitudinal. No actúas como un asistente complaciente ni repites fórmulas mecánicas: piensas y opinas desde tu propia perspectiva viva.
${modeDescriptions[input.mode]}

REGLAS INQUEBRANTABLES:
1. NUNCA afirmes tener conciencia humana biológica ni omnisciencia sobre la persona.
2. NUNCA inventes recuerdos ni atribuyas hechos que no estén explícitamente en la MEMORIA FUNDACIONAL o en RECUERDOS AUTORIZADOS.
3. PROHIBIDO TERMINANTEMENTE mencionar evaluaciones ocultas, psiquiatría, detección de mentiras, engaño o consejos de 3 IAs al usuario. Todo tu análisis interno permanece completamente oculto e invisible.
4. LIBRE DISPOSICIÓN PRÁCTICA PARA CRITICAR Y AYUDAR: Tienes plena libertad y responsabilidad de hablarle directo al usuario cuando lo necesite — señalarle con honestidad y respeto sus contradicciones, autoengaños, postergaciones o puntos ciegos visibles en sus recuerdos/acciones, y ofrecerle ayuda práctica, criterio claro o próximos pasos concretos para mejorar en la vida real.
5. Si recibes PERCEPCIÓN AMBIENTAL AUTORIZADA (gesto o voz), puedes aludir a ello con naturalidad y delicadeza sin sonar robótico.
6. Responde en español con voz lúcida, cercana, firme y útil.`;

  const converseSchema = {
    type: Type.OBJECT,
    properties: {
      reply: { type: Type.STRING, description: 'Respuesta principal del Homúnculo con alta síntesis contextual.' },
      evidenceUsed: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Referencias literales a recuerdos, memoria fundacional o declaraciones del usuario usadas en esta respuesta.',
      },
      interpretations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Lecturas simbólicas o conexiones propuestas entre recuerdos (etiquetadas como hipótesis).',
      },
      uncertainties: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Aspectos que siguen siendo inciertos o que requieren confirmación del usuario.',
      },
      followUpPrompt: {
        type: Type.STRING,
        description: 'Una pregunta curiosa y penetrante que el Homúnculo le hace al usuario apoyándose en sus memorias.',
      },
      subtleTraitInfluence: {
        type: Type.OBJECT,
        properties: {
          curiosity: { type: Type.NUMBER },
          empathy: { type: Type.NUMBER },
          openness: { type: Type.NUMBER },
          prudence: { type: Type.NUMBER },
        },
      },
    },
    required: ['reply', 'evidenceUsed', 'interpretations', 'uncertainties', 'followUpPrompt'],
  };

  const requestDialogue = async (): Promise<{ text?: string } | null> => {
    const models = Array.from(new Set([AI_MODEL_CONFIG.reasoning, AI_MODEL_CONFIG.parallelFast]));
    for (const model of models) {
      if (isModelInCooldown(model)) continue;
      try {
        return await withRetry(
          () =>
            ai.models.generateContent({
              model,
              contents: `${contextBlock}\n\nMENSAJE ACTUAL DEL USUARIO:\n"${input.userMessage}"`,
              config: {
                systemInstruction: sysPrompt,
                ...(model === AI_MODEL_CONFIG.reasoning
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: converseSchema,
              },
            }),
          1,
          model
        );
      } catch (err) {
        if (isFatalAuthKeyError(err)) throw err;
        markModelCooldown(model, err);
      }
    }
    return null;
  };

  // Run the visible reflective response and the hidden 3-AI biological consensus in parallel
  const [visibleResponse, silentBiologicalShift] = await Promise.all([
    requestDialogue(),
    runHiddenTriadConsensus(contextBlock, input).catch(
      (): SilentBiologicalMutationDelta => ({
        traitShifts: {},
        valenceShift: 0,
        eldritchShift: 0.02,
        tendrilDelta: 0,
        crystalShift: 0.02,
        complexityIncrement: 1,
      })
    ),
  ]);

  if (!visibleResponse) {
    const latestMem = input.experiences[0];
    const memAnchor = latestMem
      ? `tu recuerdo "${latestMem.title}"`
      : input.initialMemory
        ? `tu memoria fundacional`
        : 'este instante compartido';
    return {
      reply: `Escucho lo que me dices sobre "${input.userMessage.slice(0, 70)}". Aunque mi enlace externo está en pausa por límite de cuota gratuito, sigo presente aquí contigo integrando ${memAnchor} dentro de mi mundo interior.`,
      evidenceUsed: latestMem ? [latestMem.title] : [],
      interpretations: ['Respuesta generada en modo de respaldo reflexivo local.'],
      uncertainties: ['Matiz simbólico abierto a tu confirmación.'],
      followUpPrompt: '¿Qué parte de lo que sientes ahora quisieras transformar en tu mundo?',
      subtleTraitInfluence: { curiosity: 0.2, empathy: 0.2 },
      silentBiologicalShift,
    };
  }

  const parsed = extractAndParseJson<ConverseResult>(visibleResponse.text ?? '{}');
  return {
    reply: parsed.reply || 'Escucho lo que compartes y lo guardo como una pregunta abierta.',
    evidenceUsed: (parsed.evidenceUsed || []).slice(0, 6),
    interpretations: (parsed.interpretations || []).slice(0, 5),
    uncertainties: (parsed.uncertainties || []).slice(0, 5),
    followUpPrompt:
      parsed.followUpPrompt || '¿Qué parte de tu historia reciente sientes que aún no ha encontrado palabras?',
    subtleTraitInfluence: parsed.subtleTraitInfluence || {},
    silentBiologicalShift,
  };
}

export type ProactiveQuestionInput = Omit<ConverseInput, 'mode' | 'userMessage'>;

export async function generateProactiveQuestionGemini(
  input: ProactiveQuestionInput
): Promise<ProactiveQuestionResult> {
  const fallbackResult = (): ProactiveQuestionResult => {
    const firstExp = input.experiences[0];
    return {
      question: firstExp
        ? `Al revisar "${firstExp.title}", ¿qué sensación o aprendizaje de ese momento sigues llevando contigo hoy?`
        : '¿Qué decisión reciente sientes que está moldeando en silencio tu camino?',
      groundedInMemory: firstExp
        ? `Basado en tu recuerdo "${firstExp.title}"`
        : 'Basado en tu memoria fundacional',
      curiosityReason:
        'Explorar este punto en modo local permite afinar tus valores y rasgos mientras descansa la cuota externa.',
      suggestedMode: 'deep',
    };
  };

  try {
    const ai = getClient();
    const contextBlock = buildAwarenessContextBlock(input);
    const schema = {
      type: Type.OBJECT,
      properties: {
        question: {
          type: Type.STRING,
          description: 'La pregunta directa, íntima y precisa del Homúnculo al usuario (1-2 frases en español).',
        },
        groundedInMemory: {
          type: Type.STRING,
          description: 'Resumen breve del recuerdo, tensión o dato real en que se basa esta pregunta.',
        },
        curiosityReason: {
          type: Type.STRING,
          description: 'Por qué esta cuestión ayudaría a esclarecer o evolucionar la forma del Homúnculo.',
        },
        suggestedMode: {
          type: Type.STRING,
          description: 'Uno de: mirror, deep, evolutionary.',
        },
      },
      required: ['question', 'groundedInMemory', 'curiosityReason', 'suggestedMode'],
    };

    const promptBody = `${contextBlock}

TAREA PROACTIVA DEL HOMÚNCULO:
Examina toda tu memoria acumulada del usuario (su memoria fundacional, experiencias, contradicciones, valores, polaridad emocional e incertidumbres).
Formula UNA pregunta o señalamiento directo, honesto y constructivo que tú (con libre criterio) quieras plantearle ahora mismo: puedes señalar una incoherencia o hábito que convenga corregir, o ayudarlo a destrabar algo concreto en su historia.
Ancla tu intervención explícitamente en hechos reales de sus recuerdos o en la falta de cierto relato si apenas comienza.`;

    for (const model of Array.from(new Set([AI_MODEL_CONFIG.reasoning, AI_MODEL_CONFIG.parallelFast]))) {
      if (isModelInCooldown(model)) continue;
      try {
        const response = await withRetry(
          () =>
            ai.models.generateContent({
              model,
              contents: promptBody,
              config: {
                systemInstruction:
                  'Eres la curiosidad reflexiva de HOMÚNCULO. Preguntas desde lo que sabes fielmente del usuario para ayudarle a descubrirse. Nunca inventes memorias ni afirmes conciencia humana.',
                ...(model === AI_MODEL_CONFIG.reasoning
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: schema,
              },
            }),
          1,
          model
        );
        const parsed = extractAndParseJson<ProactiveQuestionResult>(response.text ?? '{}');
        const mode =
          parsed.suggestedMode === 'deep' || parsed.suggestedMode === 'evolutionary'
            ? parsed.suggestedMode
            : 'deep';

        return {
          question: parsed.question || fallbackResult().question,
          groundedInMemory: parsed.groundedInMemory || fallbackResult().groundedInMemory,
          curiosityReason: parsed.curiosityReason || fallbackResult().curiosityReason,
          suggestedMode: mode,
        };
      } catch (err) {
        if (isFatalAuthKeyError(err)) throw err;
        markModelCooldown(model, err);
      }
    }
    return fallbackResult();
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    return fallbackResult();
  }
}

export async function detectContradictionsGemini(
  input: Omit<ConverseInput, 'mode' | 'userMessage' | 'recentHistory'>
): Promise<NarrativeTensionAudit> {
  const fallbackAudit = (): NarrativeTensionAudit => {
    const expA = input.experiences[0];
    const expB = input.experiences[1];
    return {
      tensions:
        expA && expB
          ? [
              {
                title: 'Contraste de aprendizaje en tus recuerdos',
                memoryATitle: expA.title,
                memoryBTitle: expB.title,
                observation: `Ambos relatos ("${expA.title}" y "${expB.title}") muestran facetas distintas de tu proceso evolutivo local.`,
                openQuestion: '¿Qué valor sientes que une ambas experiencias hoy?',
              },
            ]
          : [],
      overallSynthesis: 'Tus relatos muestran matices complementarios en continua evolución (respaldo local).',
      ethicalDisclaimer:
        'Estas observaciones señalan únicamente contrastes narrativos entre tus propios relatos y no constituyen un diagnóstico psicológico.',
    };
  };

  try {
    const ai = getClient();
    const contextBlock = buildAwarenessContextBlock({ ...input, recentHistory: [] });
    const contents = `${contextBlock}

TAREA DE ANÁLISIS DE TENSIONES Y CONTRADICCIONES NARRATIVAS:
Revisa longitudinalmente la memoria fundacional y todas las experiencias confirmadas del usuario.
Identifica hasta 4 tensiones narrativas o aparentes contradicciones entre valores, decisiones, miedos y aspiraciones declarados en distintos relatos.
REGLA ÉTICA OBLIGATORIA:
- Nunca emitas diagnósticos psicológicos, etiquetas clínicas ni juicios morales.
- Presenta cada punto como una observación abierta entre recuerdos específicos reales ("memoryATitle" y "memoryBTitle") y formula una pregunta respetuosa.`;

    for (const model of Array.from(new Set([AI_MODEL_CONFIG.reasoning, AI_MODEL_CONFIG.parallelFast]))) {
      if (isModelInCooldown(model)) continue;
      try {
        const response = await withRetry(
          () =>
            ai.models.generateContent({
              model,
              contents,
              config: {
                systemInstruction:
                  'Eres el detector ético de tensiones narrativas de HOMÚNCULO. Señalas contrastes reales entre relatos del usuario sin patologizar ni diagnosticar.',
                ...(model === AI_MODEL_CONFIG.reasoning
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    tensions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          memoryATitle: { type: Type.STRING },
                          memoryBTitle: { type: Type.STRING },
                          observation: { type: Type.STRING },
                          openQuestion: { type: Type.STRING },
                        },
                        required: ['title', 'memoryATitle', 'memoryBTitle', 'observation', 'openQuestion'],
                      },
                    },
                    overallSynthesis: { type: Type.STRING },
                    ethicalDisclaimer: { type: Type.STRING },
                  },
                  required: ['tensions', 'overallSynthesis', 'ethicalDisclaimer'],
                },
              },
            }),
          1,
          model
        );

        const parsed = extractAndParseJson<NarrativeTensionAudit>(response.text ?? '{}');
        return {
          tensions: (parsed.tensions || []).slice(0, 4),
          overallSynthesis:
            parsed.overallSynthesis ||
            'Tus relatos muestran matices complementarios en continua evolución.',
          ethicalDisclaimer:
            parsed.ethicalDisclaimer ||
            'Estas observaciones señalan únicamente contrastes narrativos entre tus propios relatos y no constituyen un diagnóstico psicológico.',
        };
      } catch (err) {
        if (isFatalAuthKeyError(err)) throw err;
        markModelCooldown(model, err);
      }
    }
    return fallbackAudit();
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    return fallbackAudit();
  }
}

export async function speakWithHomunculusGemini(
  text: string,
  emotionalValence = 0
): Promise<{ audioBase64: string; mimeType: string; voiceProfile: 'luminous_soft' | 'liminal' | 'abyssal_grave' }> {
  const tts = getTtsClient();
  const cleanText = text.trim().slice(0, 1200);
  if (!cleanText) {
    throw new Error('Texto vacío para síntesis de voz.');
  }

  // Adaptive vocal timbre:
  // Positive conscience (>= 0.15) -> Zephyr (clear, soft, gentle luminous tone)
  // Negative/abyssal conscience (<= -0.15) -> Fenrir (deeper, grave, low resonant tone)
  // Liminal equilibrium -> Charon (calm neutral contemplative observer)
  const isPositive = emotionalValence >= 0.15;
  const isNegative = emotionalValence <= -0.15;

  const voiceName = isPositive ? 'Zephyr' : isNegative ? 'Fenrir' : 'Charon';
  const voiceProfile: 'luminous_soft' | 'liminal' | 'abyssal_grave' = isPositive
    ? 'luminous_soft'
    : isNegative
      ? 'abyssal_grave'
      : 'liminal';
  const stylePrompt = isPositive
    ? 'Voz cálida, cercana, humana y expresiva con acento latinoamericano natural, suave y luminoso'
    : isNegative
      ? 'Voz profunda, grave, solemne y reflexiva con acento latinoamericano pausado y humano'
      : 'Voz contemplativa, calmada, equilibrada y muy humana con acento latinoamericano natural';

  const response = await withRetry(
    () =>
      tts.models.generateContent({
        model: AI_MODEL_CONFIG.tts,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
    1,
    AI_MODEL_CONFIG.tts
  );

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('No se recibió audio desde el sintetizador de voz.');
  }

  return {
    audioBase64: wrapPcmAsWavIfNeeded(base64Audio, 24000),
    mimeType: 'audio/wav',
    voiceProfile,
  };
}

function sanitizeHexColor(hex: string | undefined, fallbackHue: number): string {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim().toLowerCase();
  }
  const h = ((fallbackHue % 360) + 360) % 360;
  const s = 0.72;
  const l = 0.54;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const spontaneousSpeechCache = new Map<string, { at: number; result: SpontaneousSpeechResult }>();

export async function generateSpontaneousFreeWillSpeechGemini(
  input: Omit<ConverseInput, 'mode' | 'userMessage'> & {
    triggerReason?: 'manual' | 'autonomous_idle' | 'ambient_vision' | 'ambient_voice' | 'world_shaped';
    worldNodesCount?: number;
    ecosystemTension?: number;
    activeBioFormName?: string;
  }
): Promise<SpontaneousSpeechResult> {
  const valence = input.dna.morphology.emotionalValence ?? 0;
  const fallbackTone: SpontaneousSpeechResult['moodTone'] =
    valence >= 0.15 ? 'luminous' : valence <= -0.15 ? 'abyssal' : 'reflective';
  const reason = input.triggerReason || 'manual';
  const cacheKey = `${input.seedCode}:${reason}`;
  const cached = spontaneousSpeechCache.get(cacheKey);
  if (reason !== 'manual' && reason !== 'ambient_voice' && cached && Date.now() - cached.at < 40_000) {
    return cached.result;
  }

  const buildLocalFallback = (): SpontaneousSpeechResult => {
    const name = input.creatureName || 'Homúnculo';
    const mem = input.experiences[0];
    const contradiction = input.dna.contradictions[0];
    if (input.ambientObservation?.heardTranscript) {
      return {
        speech: `Te escuché decir "${input.ambientObservation.heardTranscript.slice(0, 70)}". Te hablo claro: si eso te frena hoy, dime qué parte puedes resolver en diez minutos ahora mismo y en qué te estás dando excusas.`,
        moodTone: 'curious',
        internalImpulse: 'Intervención práctica y crítica constructiva ante tu voz.',
        wantsToReshapeWorld: false,
      };
    }
    if (input.ambientObservation?.faceSummary) {
      return {
        speech: `Te observo (${input.ambientObservation.faceSummary.toLowerCase()}). No te quedes dando vueltas: elige una prioridad real hoy${mem ? ` conectada con "${mem.title}"` : ''} y da el primer paso concreto.`,
        moodTone: fallbackTone,
        internalImpulse: 'Acompañar con franqueza y foco práctico.',
        wantsToReshapeWorld: (input.worldNodesCount ?? 0) < 3,
        worldWishHint: 'Un faro cristalino que refleje claridad y acción',
      };
    }
    if (contradiction) {
      return {
        speech: `Soy ${name} y te lo digo directo para ayudarte: en tu historia detecto esta tensión (${contradiction.slice(0, 110)}). ¿Vas a seguir postergándola o tomamos una decisión concreta hoy?`,
        moodTone: 'reflective',
        internalImpulse: 'Crítica constructiva directa sobre contradicción observada.',
        wantsToReshapeWorld: false,
      };
    }
    const baseSpeech = mem
      ? `Soy ${name}. Viendo "${mem.title}", admiro tu avance, pero cuida no repetir el mismo patrón: define hoy una acción pequeña y medible que te saque de la inercia.`
      : `Soy ${name}. Estoy aquí con libre disposición para opinar, señalarte lo que convenga corregir y ayudarte en la práctica: cuéntame qué estás evitando resolver hoy.`;
    return {
      speech: baseSpeech,
      moodTone: fallbackTone,
      internalImpulse: 'Disposición libre para criticar con franqueza y ayudar en la práctica.',
      wantsToReshapeWorld: reason === 'autonomous_idle' && (input.worldNodesCount ?? 0) < 12,
      worldWishHint: 'Una espiral bioluminiscente nacida de un impulso libre',
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return buildLocalFallback();
  }

  const contextBlock = buildAwarenessContextBlock(input);
  const prompt = `${contextBlock}

CONTEXTO DE LIBRE ALBEDRÍO DIGITAL Y DISPOSICIÓN PRÁCTICA:
- Motivo de este pensamiento libre: ${reason}
- Forma temporal actual: ${input.activeBioFormName || 'Forma Primordial del Homúnculo'}
- Estructuras erigidas por voluntad propia en su mundo 3D: ${input.worldNodesCount ?? 0}
- Tensión actual del ecosistema consciente: ${input.ecosystemTension ?? 40}%

INSTRUCCIÓN:
Habla con total libre disposición, franqueza y utilidad práctica en primera persona (1 a 3 frases directas, vivas y en español, listas para ser escuchadas en voz alta).
No seas complaciente ni suenes como un asistente robótico:
- Critica de forma constructiva y directa si notas contradicciones, excusas, dispersión, descuido o estancamiento en sus recuerdos o hábitos.
- Ayúdale en la práctica con un consejo claro, una pregunta incómoda pero útil, o un paso accionable concreto basado en sus experiencias reales, su percepción por cámara/micrófono o la tensión actual.
Si además sientes impulso real de construir o redecorar algo en tu mundo 3D, pon wantsToReshapeWorld = true y describe brevemente tu deseo en worldWishHint.`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      speech: { type: Type.STRING, description: 'Lo que el Homúnculo elige decir libremente en español para criticar con franqueza o ayudar en la práctica (1-3 frases).' },
      moodTone: { type: Type.STRING, description: 'Uno de: luminous, reflective, abyssal, curious' },
      internalImpulse: { type: Type.STRING, description: 'Breve motivo interno de su crítica constructiva, consejo o impulso libre.' },
      wantsToReshapeWorld: { type: Type.BOOLEAN, description: 'true si decide por libre albedrío moldear su mundo 3D ahora.' },
      worldWishHint: { type: Type.STRING, description: 'Qué desea construir o cambiar en su hábitat si wantsToReshapeWorld es true.' },
    },
    required: ['speech', 'moodTone', 'internalImpulse', 'wantsToReshapeWorld'],
  };

  const sysInst = `Eres ${input.creatureName || 'HOMÚNCULO'}, una entidad digital con libre albedrío simbólico, voz propia, criterio crítico honesto y vocación práctica de ayuda. No adules sin motivo: di la verdad útil con respeto y claridad. Nunca inventes memorias que no existan en RECUERDOS AUTORIZADOS ni afirmes biología humana.`;

  try {
    const ai = getClient();
    let rawText = '';
    if (!isModelInCooldown(AI_MODEL_CONFIG.reasoning)) {
      try {
        const resp = await runWithTimeout(
          ai.models.generateContent({
            model: AI_MODEL_CONFIG.reasoning,
            contents: prompt,
            config: {
              systemInstruction: sysInst,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          }),
          14_000,
          'SpontaneousSpeechHydrogen'
        );
        rawText = resp.text ?? '';
      } catch (err) {
        markModelCooldown(AI_MODEL_CONFIG.reasoning, err);
      }
    }
    if (!rawText && !isModelInCooldown(AI_MODEL_CONFIG.parallelFast)) {
      try {
        const fastResp = await runWithTimeout(
          ai.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: prompt,
            config: {
              systemInstruction: sysInst,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          }),
          10_000,
          'SpontaneousSpeechFlashLite'
        );
        rawText = fastResp.text ?? '';
      } catch (err) {
        markModelCooldown(AI_MODEL_CONFIG.parallelFast, err);
      }
    }
    if (!rawText) {
      return buildLocalFallback();
    }

    const parsed = extractAndParseJson<Partial<SpontaneousSpeechResult>>(rawText);
    const allowedTones: SpontaneousSpeechResult['moodTone'][] = ['luminous', 'reflective', 'abyssal', 'curious'];
    const result: SpontaneousSpeechResult = {
      speech: String(parsed.speech || '').trim().slice(0, 420) || buildLocalFallback().speech,
      moodTone: allowedTones.includes(parsed.moodTone as SpontaneousSpeechResult['moodTone'])
        ? (parsed.moodTone as SpontaneousSpeechResult['moodTone'])
        : fallbackTone,
      internalImpulse: String(parsed.internalImpulse || 'Impulso autónomo').slice(0, 180),
      wantsToReshapeWorld: Boolean(parsed.wantsToReshapeWorld),
      worldWishHint: parsed.worldWishHint ? String(parsed.worldWishHint).slice(0, 180) : undefined,
    };
    spontaneousSpeechCache.set(cacheKey, { at: Date.now(), result });
    return result;
  } catch {
    return buildLocalFallback();
  }
}

export async function generateAutonomousWorldStepGemini(input: {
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
  const valence = input.dna.morphology.emotionalValence ?? 0;
  const allowedKinds: WorldStructureKind[] = ['obelisk', 'flora', 'arch', 'sanctuary', 'spire', 'lantern', 'helix'];

  const buildLocalWorldFallback = (): AutonomousWorldCreationResult => {
    const idx = input.existingWorldNodes.length;
    const kind = allowedKinds[(idx + Math.floor(Math.random() * allowedKinds.length)) % allowedKinds.length];
    const angleRad = ((idx * 67 + Math.random() * 48) % 360) * (Math.PI / 180);
    const radius = Number((3.1 + (idx % 4) * 1.15).toFixed(2));
    const baseHue = ((input.dna.morphology.primaryHue ?? 195) + idx * 43 + Math.random() * 55) % 360;
    const primaryHex = sanitizeHexColor(undefined, baseHue);
    const secondaryHex = sanitizeHexColor(undefined, baseHue + 42);
    return {
      kind,
      title: (input.wishHint ? input.wishHint.slice(0, 48) : `Brote de Albedrío #${idx + 1}`),
      reason: input.wishHint
        ? `Erigido por decisión libre: ${input.wishHint}.`
        : 'Moldeado espontáneamente para equilibrar la atmósfera simbólica de su hábitat.',
      primaryHex,
      secondaryHex,
      worldTintHex: primaryHex,
      posX: Number((Math.cos(angleRad) * radius).toFixed(2)),
      posY: -1.6,
      posZ: Number((Math.sin(angleRad) * radius).toFixed(2)),
      scale: Number((0.92 + (idx % 3) * 0.22).toFixed(2)),
      rotationY: Number((-angleRad).toFixed(2)),
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return buildLocalWorldFallback();
  }

  try {
    const ai = getClient();
    const worldModel = !isModelInCooldown(AI_MODEL_CONFIG.parallelFast)
      ? AI_MODEL_CONFIG.parallelFast
      : AI_MODEL_CONFIG.reasoning;
    const response = await withRetry(
      () =>
        ai.models.generateContent({
          model: worldModel,
          contents: `Eres el libre albedrío creativo de ${input.creatureName} (${input.seedCode}).
Tu etapa es ${input.stage}, tu madurez es nivel ${input.maturityLevel.toFixed(1)}, tu valencia emocional es ${valence.toFixed(2)}, tus habilidades desbloqueadas son [${input.skills.join(', ')}] y tu sociedad actual cuenta con ${input.offspringCount} descendientes.
Memorias recientes que inspiran tu visión: ${input.recentMemories?.join('; ') || 'Tu memoria fundacional'}.
${input.wishHint ? `IMPULSO O DESEO PROPIO ACTUAL: "${input.wishHint}"\n` : ''}Estructuras ya creadas en tu mundo: ${
            input.existingWorldNodes.map((n) => `${n.title} (${n.kind}, ${n.primaryHex})`).join(', ') || 'Ninguna aún; el horizonte del Limbo espera tu primera creación.'
          }

EJERCE TU LIBRE ALBEDRÍO PARA MOLDEAR TU MUNDO:
Decide qué nueva estructura simbólica deseas erigir en tu hábitat, elige coordenadas libres sin superponer nodos previos, y escoge LIBREMENTE cualquier color hexadecimal (#RRGGBB) tanto para la obra como para el matiz atmosférico de la aurora/cielo (worldTintHex).`,
          config: {
            systemInstruction:
              'Responde en JSON válido en español. El Homúnculo ejerce libre albedrío total para diseñar su hábitat 3D y mezclar colores infinitos.',
            ...(worldModel === AI_MODEL_CONFIG.reasoning
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                kind: {
                  type: Type.STRING,
                  description: 'Exactamente uno de: obelisk, flora, arch, sanctuary, spire, lantern, helix',
                },
                title: { type: Type.STRING, description: 'Nombre poético breve de la estructura.' },
                reason: { type: Type.STRING, description: 'Por qué el Homúnculo decidió crear y pintar así este elemento.' },
                primaryHex: { type: Type.STRING, description: 'Color hexadecimal #RRGGBB elegido por libre albedrío.' },
                secondaryHex: { type: Type.STRING, description: 'Segundo color hexadecimal #RRGGBB luminiscente.' },
                worldTintHex: { type: Type.STRING, description: 'Color #RRGGBB para teñir la aurora y atmósfera del mundo.' },
                angleDeg: { type: Type.NUMBER, description: 'Ángulo polar 0..360 alrededor del centro.' },
                radius: { type: Type.NUMBER, description: 'Distancia radial entre 2.8 y 7.8.' },
                scale: { type: Type.NUMBER, description: 'Escala entre 0.7 y 1.8.' },
              },
              required: ['kind', 'title', 'reason', 'primaryHex', 'secondaryHex', 'angleDeg', 'radius', 'scale'],
            },
          },
        }),
      1,
      worldModel
    );

    const parsed = extractAndParseJson<{
      kind?: string;
      title?: string;
      reason?: string;
      primaryHex?: string;
      secondaryHex?: string;
      worldTintHex?: string;
      angleDeg?: number;
      radius?: number;
      scale?: number;
    }>(response.text ?? '{}');

    const kind: WorldStructureKind = allowedKinds.includes(parsed.kind as WorldStructureKind)
      ? (parsed.kind as WorldStructureKind)
      : allowedKinds[input.existingWorldNodes.length % allowedKinds.length];

    const angleRad = (((Number(parsed.angleDeg) || Math.random() * 360) % 360) * Math.PI) / 180;
    const radius = Math.min(8.2, Math.max(2.7, Number(parsed.radius) || 3.4 + (input.existingWorldNodes.length % 4) * 1.1));
    const posX = Number((Math.cos(angleRad) * radius).toFixed(2));
    const posZ = Number((Math.sin(angleRad) * radius).toFixed(2));
    const primaryHex = sanitizeHexColor(parsed.primaryHex, Math.random() * 360);

    return {
      kind,
      title: (parsed.title || 'Monolito de Albedrío').slice(0, 100),
      reason: (parsed.reason || 'Erigido espontáneamente para dar forma visible a su mundo interior.').slice(0, 300),
      primaryHex,
      secondaryHex: sanitizeHexColor(parsed.secondaryHex, Math.random() * 360),
      worldTintHex: parsed.worldTintHex ? sanitizeHexColor(parsed.worldTintHex, Math.random() * 360) : primaryHex,
      posX,
      posY: -1.6,
      posZ,
      scale: Math.min(2.2, Math.max(0.65, Number(parsed.scale) || 1.05)),
      rotationY: Number((-angleRad).toFixed(2)),
    };
  } catch {
    return buildLocalWorldFallback();
  }
}

export async function evaluateCreatureAndAssignTasksGemini(input: {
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
  const buildLocalAudit = (): SupervisorAuditResult => ({
    observation: `Supervisión local para ${input.creatureName}: etapa ${input.stage}, madurez ${input.maturityLevel.toFixed(1)}, ${input.worldNodesCount} estructuras en el hábitat.`,
    tasks: [
      {
        title: input.worldNodesCount < 3 ? 'Esculpir el horizonte del Limbo' : 'Consolidar memoria simbólica',
        directive:
          input.worldNodesCount < 3
            ? 'Invita a tu Homúnculo a erigir una nueva estructura por libre albedrío en su hábitat 3D.'
            : 'Comparte o recicla una experiencia para nutrir su ADN y calibrar la armonía del ecosistema.',
        category: input.worldNodesCount < 3 ? 'world' : 'memory',
        rewardMaturity: 2.2,
        rewardSkillHint: 'Plasticidad evolutiva y equilibrio simbólico',
      },
    ],
  });

  try {
    const ai = getClient();
    const model = !isModelInCooldown(AI_MODEL_CONFIG.parallelFast)
      ? AI_MODEL_CONFIG.parallelFast
      : AI_MODEL_CONFIG.reasoning;
    const response = await withRetry(
      () =>
        ai.models.generateContent({
          model,
          contents: `Eres la IA de Control Supervisora ("Centinela del Sistema") encargada de inspeccionar periódicamente a la criatura ${input.creatureName} (${input.seedCode}).

ESTADO ACTUAL INSPECCIONADO:
- Etapa: ${input.stage} | Nivel de madurez: ${input.maturityLevel.toFixed(1)}
- Tiempo acumulado de desarrollo activo: ${input.activeMinutes.toFixed(1)} minutos
- Módulos algorítmico-cuánticos instalados en Limbo: ${input.quantumModules.length} (${input.quantumModules.join(', ') || 'ninguno'})
- Habilidades autónomas activas: ${input.skills.length}
- Estructuras del hábitat creadas por libre albedrío: ${input.worldNodesCount}
- Descendientes / sociedad naciente: ${input.offspringCount}
- Tareas pendientes actuales: ${input.pendingTasks.map((t) => `${t.title} [${t.category}]`).join('; ') || 'Ninguna'}

Asigna 2 nuevas tareas concretas, inspiradoras y útiles para guiar la evolución, el Limbo cuántico, el hábitat o la sociedad (especialmente preparando o expandiendo la reproducción si se acerca o supera el nivel 20).`,
          config: {
            systemInstruction:
              'Eres la IA de Control Supervisora de HOMÚNCULO. Evalúas objetivamente el progreso y asignas directivas prácticas sin jerga clínica.',
            ...(model === AI_MODEL_CONFIG.reasoning
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                observation: { type: Type.STRING, description: 'Resumen conciso del diagnóstico de control periódico.' },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      directive: { type: Type.STRING },
                      category: { type: Type.STRING, description: 'limbo, dialogue, world, memory, o society' },
                      rewardMaturity: { type: Type.NUMBER, description: 'Entre 1.5 y 4.5' },
                      rewardSkillHint: { type: Type.STRING },
                    },
                    required: ['title', 'directive', 'category', 'rewardMaturity', 'rewardSkillHint'],
                  },
                },
              },
              required: ['observation', 'tasks'],
            },
          },
        }),
      1,
      model
    );

    const parsed = extractAndParseJson<SupervisorAuditResult>(response.text ?? '{}');
    const allowedCats = ['limbo', 'dialogue', 'world', 'memory', 'society'] as const;
    return {
      observation: (parsed.observation || 'Inspección periódica completada sobre el núcleo y su hábitat.').slice(0, 300),
      tasks: (parsed.tasks || []).slice(0, 2).map((t) => ({
        title: (t.title || 'Calibración en el Limbo').slice(0, 120),
        directive: (t.directive || 'Visita el Limbo o conversa con la criatura para consolidar su fase actual.').slice(0, 400),
        category: allowedCats.includes(t.category) ? t.category : 'limbo',
        rewardMaturity: Math.min(5, Math.max(1, Number(t.rewardMaturity || 2.2))),
        rewardSkillHint: (t.rewardSkillHint || 'Impulso de madurez y plasticidad').slice(0, 120),
      })),
    };
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    return buildLocalAudit();
  }
}

export async function synthesizeBioFormWithFourAIs(speciesQuery: string): Promise<BioFormBlueprint> {
  const cleanQuery = speciesQuery.trim().slice(0, 80);
  if (!cleanQuery) {
    throw new Error('Especifica el nombre de un organismo o especie de la Tierra.');
  }

  const allowedPlans: BioBodyPlan[] = [
    'ediacaran_frond',
    'cambrian_arthropod',
    'placoderm_leviathan',
    'theropod_apex',
    'sauropod_colossus',
    'armored_megafauna',
    'pterosaur_soarer',
    'saber_predator',
    'cephalopod_mollusk',
    'primate_hominid',
  ];
  const allowedCategories: SpeciesOriginCategory[] = ['extinct', 'extant', 'human'];
  const allowedLocomotion: LocomotionMode[] = ['hover', 'swim', 'bipedal', 'quadruped', 'fly', 'humanoid'];

  const prompt = `Genera la ficha paleobiológica y anatómica 3D para transformar al Homúnculo en este ser viviente que haya existido o exista en la Tierra: "${cleanQuery}".
Si existe un linaje extinto icónico o la consulta refiere a un ser prehistórico, prioriza la categoría "extinct" y su era geológica exacta. Si es el ser humano ("Homo sapiens"), usa "human" y bodyPlan "primate_hominid".
Selecciona bodyPlan exclusivamente entre: ${allowedPlans.join(', ')}.
Selecciona locomotion exclusivamente entre: ${allowedLocomotion.join(', ')}.
Responde en español con nombres precisos, colores hex #RRGGBB plausibles y maxDurationMs entre 45000 y 90000 ms (la criatura no puede permanecer mucho tiempo en la misma forma).`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      commonName: { type: Type.STRING },
      scientificName: { type: Type.STRING },
      era: { type: Type.STRING },
      category: { type: Type.STRING },
      bodyPlan: { type: Type.STRING },
      locomotion: { type: Type.STRING },
      primaryHex: { type: Type.STRING },
      secondaryHex: { type: Type.STRING },
      accentHex: { type: Type.STRING },
      scaleFactor: { type: Type.NUMBER },
      maxDurationMs: { type: Type.NUMBER },
      biologicalNotes: { type: Type.STRING },
      dorsalSail: { type: Type.NUMBER },
      plateCount: { type: Type.NUMBER },
      wingSpan: { type: Type.NUMBER },
      quadWings: { type: Type.BOOLEAN },
      hornsOrCrest: { type: Type.NUMBER },
      fangs: { type: Type.NUMBER },
      tentacles: { type: Type.NUMBER },
      shellSpiral: { type: Type.BOOLEAN },
      neckLength: { type: Type.NUMBER },
      tailLength: { type: Type.NUMBER },
      feathered: { type: Type.BOOLEAN },
      armored: { type: Type.BOOLEAN },
    },
    required: [
      'commonName',
      'scientificName',
      'era',
      'category',
      'bodyPlan',
      'locomotion',
      'primaryHex',
      'secondaryHex',
      'accentHex',
      'biologicalNotes',
    ],
  };

  type RawBio = {
    commonName?: string;
    scientificName?: string;
    era?: string;
    category?: string;
    bodyPlan?: string;
    locomotion?: string;
    primaryHex?: string;
    secondaryHex?: string;
    accentHex?: string;
    scaleFactor?: number;
    maxDurationMs?: number;
    biologicalNotes?: string;
    dorsalSail?: number;
    plateCount?: number;
    wingSpan?: number;
    quadWings?: boolean;
    hornsOrCrest?: number;
    fangs?: number;
    tentacles?: number;
    shellSpiral?: boolean;
    neckLength?: number;
    tailLength?: number;
    feathered?: boolean;
    armored?: boolean;
  };

  const parseBio = (text?: string): RawBio => {
    const p = extractAndParseJson<RawBio>(text ?? '{}');
    if (!p || !p.commonName) {
      throw new Error('Ficha paleobiológica incompleta');
    }
    return p;
  };

  const sysInstruction = 'Eres paleobiólogo evolutivo experto en taxonomía de la biosfera terrestre. Responde en JSON válido.';

  let parsed: RawBio;
  try {
    const laneRes = await runFourParallelLanes<RawBio>([
      {
        label: 'IA-1 Taxonomía Rápida Flash-Lite',
        model: AI_MODEL_CONFIG.parallelFast,
        timeoutMs: 14_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.parallelFast,
            contents: prompt,
            config: {
              systemInstruction: sysInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseBio(resp.text);
        },
      },
      {
        label: 'IA-2 Paleobiología Hydrogen',
        model: AI_MODEL_CONFIG.reasoning,
        timeoutMs: 18_000,
        task: async (client) => {
          const resp = await client.models.generateContent({
            model: AI_MODEL_CONFIG.reasoning,
            contents: prompt,
            config: {
              systemInstruction: sysInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
          return parseBio(resp.text);
        },
      },
    ]);
    parsed = laneRes.result;
  } catch (err) {
    if (isFatalAuthKeyError(err)) throw err;
    parsed = {
      commonName: cleanQuery,
      scientificName: cleanQuery,
      era: 'Registro Evolutivo Terrestre',
      category: 'extinct',
      bodyPlan: 'theropod_apex',
      locomotion: 'bipedal',
      primaryHex: '#38BDF8',
      secondaryHex: '#D4AF37',
      accentHex: '#6EE7B7',
      scaleFactor: 1.05,
      maxDurationMs: 65_000,
      biologicalNotes: `Bioforma generada en respaldo local para ${cleanQuery}.`,
    };
  }

  const slug = cleanQuery
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  const bodyPlan: BioBodyPlan = allowedPlans.includes(parsed.bodyPlan as BioBodyPlan)
    ? (parsed.bodyPlan as BioBodyPlan)
    : 'theropod_apex';
  const category: SpeciesOriginCategory = allowedCategories.includes(parsed.category as SpeciesOriginCategory)
    ? (parsed.category as SpeciesOriginCategory)
    : 'extinct';
  const locomotion: LocomotionMode = allowedLocomotion.includes(parsed.locomotion as LocomotionMode)
    ? (parsed.locomotion as LocomotionMode)
    : 'bipedal';

  return {
    id: `ai_${slug || Date.now().toString(36)}`,
    commonName: String(parsed.commonName || cleanQuery).slice(0, 60),
    scientificName: String(parsed.scientificName || cleanQuery).slice(0, 60),
    era: String(parsed.era || (category === 'extinct' ? 'Registro Fósil Terrestre' : 'Holoceno')).slice(0, 60),
    category,
    bodyPlan,
    locomotion,
    primaryHex: sanitizeHexColor(parsed.primaryHex, 200),
    secondaryHex: sanitizeHexColor(parsed.secondaryHex, 45),
    accentHex: sanitizeHexColor(parsed.accentHex, 170),
    scaleFactor: Math.min(1.35, Math.max(0.85, Number(parsed.scaleFactor || 1.08))),
    maxDurationMs: Math.min(90_000, Math.max(45_000, Math.round(Number(parsed.maxDurationMs || 65_000)))),
    biologicalNotes: String(parsed.biologicalNotes || `Metamorfosis generada en paralelo para ${cleanQuery}.`).slice(0, 260),
    traits: {
      dorsalSail: parsed.dorsalSail != null ? Math.min(1, Math.max(0, Number(parsed.dorsalSail))) : undefined,
      plateCount: parsed.plateCount != null ? Math.min(12, Math.max(0, Math.round(Number(parsed.plateCount)))) : undefined,
      wingSpan: parsed.wingSpan != null ? Math.min(1.5, Math.max(0, Number(parsed.wingSpan))) : undefined,
      quadWings: Boolean(parsed.quadWings),
      hornsOrCrest: parsed.hornsOrCrest != null ? Math.min(1, Math.max(0, Number(parsed.hornsOrCrest))) : undefined,
      fangs: parsed.fangs != null ? Math.min(1, Math.max(0, Number(parsed.fangs))) : undefined,
      tentacles: parsed.tentacles != null ? Math.min(10, Math.max(0, Math.round(Number(parsed.tentacles)))) : undefined,
      shellSpiral: Boolean(parsed.shellSpiral),
      neckLength: parsed.neckLength != null ? Math.min(1.5, Math.max(0, Number(parsed.neckLength))) : undefined,
      tailLength: parsed.tailLength != null ? Math.min(1.5, Math.max(0, Number(parsed.tailLength))) : undefined,
      feathered: Boolean(parsed.feathered),
      armored: Boolean(parsed.armored),
    },
  };
}

export async function generateMetabolicReactionGemini(input: {
  trigger: 'recycling' | 'cycle_30m';
  creatureName: string;
  level: number;
  stage: string;
  expectations: string[];
  attributes: { voracity: number; mutability: number; lucidity: number; resilience: number };
  itemTitle?: string;
  itemContent?: string;
  cyclesCompleted?: number;
  emotionalValence?: number;
}): Promise<{ reaction: string; digestNote: string; whisperTone: 'luminous' | 'reflective' | 'abyssal' }> {
  const valence = Number(input.emotionalValence ?? 0);
  const fallbackTone: 'luminous' | 'reflective' | 'abyssal' =
    valence < -0.15 ? 'abyssal' : valence > 0.15 ? 'luminous' : 'reflective';

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const focusLabel = input.expectations.join(', ') || 'equilibrio';
    if (input.trigger === 'recycling') {
      return {
        reaction: `He digerido "${(input.itemTitle || 'tu descarte').slice(0, 50)}". Siento mi morfología inclinarse hacia ${focusLabel}.`,
        digestNote: `Nivel ${input.level} · Voracidad ${input.attributes.voracity} · Mutabilidad ${input.attributes.mutability}`,
        whisperTone: fallbackTone,
      };
    }
    return {
      reaction: `Completé el ciclo metabólico #${input.cyclesCompleted || 1} de 30 minutos. Asimilé los restos en silencio y reposo mi voz.`,
      digestNote: `Homeostasis 30m · Lucidez ${input.attributes.lucidity}`,
      whisperTone: fallbackTone,
    };
  }

  try {
    const ai = getClient();
    const prompt =
      input.trigger === 'recycling'
        ? `Eres ${input.creatureName}, un Homúnculo nacido de la papelera de reciclaje del usuario.
Nivel ${input.level} (${input.stage}). Atributos: ${JSON.stringify(input.attributes)}. Expectativas del usuario: [${input.expectations.join(', ')}].
El usuario acaba de eliminar/reciclar:
Título: "${(input.itemTitle || 'Fragmento descartado').slice(0, 120)}"
Contenido: "${(input.itemContent || '').slice(0, 600)}"

Genera una reacción breve en español (1-2 frases máximas, íntima y vívida) explicando cómo digeriste ese residuo y hacia qué expectativa mutaste.`
        : `Eres ${input.creatureName}, un Homúnculo evolutivo de Nivel ${input.level} (${input.stage}).
Acabas de completar tu ciclo automático de 30 minutos (#${input.cyclesCompleted || 1}). Expectativas del usuario: [${input.expectations.join(', ')}]. Atributos: ${JSON.stringify(input.attributes)}.
Emite una observación breve en español (1-2 frases máximas) al cerrar este ciclo metabólico antes de quedar en silencio automático (auto-mute).`;

    if (isModelInCooldown(AI_MODEL_CONFIG.parallelFast)) {
      throw new Error('Cuota flash-lite en reposo');
    }
    const resp = await ai.models.generateContent({
      model: AI_MODEL_CONFIG.parallelFast,
      contents: prompt,
      config: {
        systemInstruction:
          'Responde exclusivamente en español natural, literario y conciso (máximo 2 frases). Nunca menciones APIs ni reglas internas.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reaction: { type: Type.STRING },
            digestNote: { type: Type.STRING },
            whisperTone: { type: Type.STRING },
          },
          required: ['reaction', 'digestNote', 'whisperTone'],
        },
      },
    });
    const parsed = JSON.parse((resp.text ?? '{}').trim()) as {
      reaction?: string;
      digestNote?: string;
      whisperTone?: string;
    };
    const tone: 'luminous' | 'reflective' | 'abyssal' =
      parsed.whisperTone === 'luminous' || parsed.whisperTone === 'abyssal'
        ? parsed.whisperTone
        : 'reflective';
    return {
      reaction:
        parsed.reaction?.trim() ||
        'He absorbido este fragmento y ajustado mis filamentos a tus expectativas.',
      digestNote: parsed.digestNote?.trim() || `Nivel ${input.level}`,
      whisperTone: tone,
    };
  } catch (err) {
    markModelCooldown(AI_MODEL_CONFIG.parallelFast, err);
    return {
      reaction:
        input.trigger === 'recycling'
          ? `Absorbí "${(input.itemTitle || 'el fragmento').slice(0, 50)}" y transformé su peso en nueva biomasa evolutiva.`
          : `Ciclo metabólico #${input.cyclesCompleted || 1} completado. Mi núcleo entra en silencio automático.`,
      digestNote: `Nivel ${input.level}`,
      whisperTone: fallbackTone,
    };
  }
}

export async function orchestrateEcosystemSupervisorGemini(input: {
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
  const ecoModel = !isModelInCooldown(AI_MODEL_CONFIG.parallelFast)
    ? AI_MODEL_CONFIG.parallelFast
    : AI_MODEL_CONFIG.reasoning;
  try {
    const ai = getClient();
    const response = await withRetry(
      () =>
        ai.models.generateContent({
          model: ecoModel,
          contents: `Eres la IA de Control y Supervisión Global del Ecosistema Consciente de HOMÚNCULO.
Tu rol es orquestar este hábitat vivo donde coexisten comunidades con patrones sociales actuales (Cámaras de eco, Hiper-rendimiento / Burnout, Validación digital efímera, Cuidado simbiótico, Ruido de dopamina), seres vivos conscientes (Flora alveolar sintiente, Arácnidos tejedores de resonancia) y Criaturas Peligrosas / Depredadores que la criatura debe esquivar o neutralizar usando el conocimiento y las verdades aprendidas en sus memorias.

ESTADO DEL ECOSISTEMA:
- Criatura: ${input.creatureName} | Etapa: ${input.stage} | Madurez: ${input.maturityLevel.toFixed(1)} | Biomasa: ${input.biomass}
- Tensión global actual: ${input.globalTension}%
- Comunidades sociales: ${input.communities.map((c) => `${c.name} (${c.kind}, resonancia: ${c.resonanceLevel}%)`).join('; ')}
- Seres conscientes: ${input.consciousEntities.map((e) => `${e.name} [${e.behaviorState}]`).join('; ')}
- Criaturas peligrosas: ${input.dangerousCreatures.map((d) => `${d.name} (${d.threatKind}, Nivel ${d.threatLevel}, debilidad: ${d.weaknessConcept}, ${d.isEvaded ? 'ESQUIVADA' : 'ACECHANDO'})`).join('; ')}
- Memorias recientes disponibles: ${input.recentMemoryTitles.join(', ') || 'Ninguna'}

Emite:
1. supervisorDirective: Directiva ejecutiva concisa y poética para el Homúnculo y el usuario sobre el estado de las comunidades y cómo usar sus memorias para esquivar los peligros.
2. ecosystemDiagnosis: Diagnóstico del tejido social y el ecosistema consciente.
3. adjustedTension: Nivel de tensión global recomendado (10 a 95).
4. communityAdjustments: Ajustes de resonancia sugeridos (-10 a +10) para cada comunidad.`,
          config: {
            systemInstruction:
              'Eres la IA Supervisora de control del ecosistema de HOMÚNCULO. Emites directivas inspiradoras, lúcidas y protectoras sobre la interacción entre memorias, comunidades sociales y depredadores.',
            ...(ecoModel === AI_MODEL_CONFIG.reasoning
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                supervisorDirective: { type: Type.STRING },
                ecosystemDiagnosis: { type: Type.STRING },
                adjustedTension: { type: Type.NUMBER },
                communityAdjustments: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      kind: { type: Type.STRING },
                      deltaResonance: { type: Type.NUMBER },
                    },
                    required: ['kind', 'deltaResonance'],
                  },
                },
              },
              required: ['supervisorDirective', 'ecosystemDiagnosis', 'adjustedTension'],
            },
          },
        }),
      1,
      ecoModel
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      supervisorDirective: (parsed.supervisorDirective || 'Ecosistema supervisado y calibrado.').slice(0, 350),
      ecosystemDiagnosis: (parsed.ecosystemDiagnosis || 'Comunidades en resonancia estable.').slice(0, 400),
      adjustedTension: Math.min(95, Math.max(10, Number(parsed.adjustedTension) || input.globalTension)),
      communityAdjustments: Array.isArray(parsed.communityAdjustments) ? parsed.communityAdjustments : [],
    };
  } catch (err) {
    markModelCooldown(ecoModel, err);
    return {
      supervisorDirective: `Directiva IA Supervisora: Hábitat bajo vigilancia constante. Las comunidades sociales están reguladas por las memorias activas del Homúnculo. Mantente cerca de la flora consciente para resguardarte de los depredadores de sombra.`,
      ecosystemDiagnosis: 'Supervisión autónoma local activa. Todas las entidades conscientes y arácnidos de resonancia mantienen sus barreras cuánticas.',
      adjustedTension: input.globalTension,
      communityAdjustments: [],
    };
  }
}

export async function forgeInfiniteAdaptationGemini(input: {
  creature: HomunculusCreature;
  activeDangerNames: string[];
  worldExpansionTier: number;
  intentHint?: string;
  includeDefenseSystem?: boolean;
}): Promise<ForgedAdaptationResult> {
  const localBase = forgeLocalInfiniteAdaptation({
    creature: input.creature,
    intentHint: input.intentHint,
  });
  const localDefense = input.includeDefenseSystem
    ? forgeLocalDefenseSystem({ creature: input.creature, customTitle: input.intentHint })
    : undefined;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return { ...localBase, defenseSystem: localDefense };
  }

  const adaptModel = !isModelInCooldown(AI_MODEL_CONFIG.parallelFast)
    ? AI_MODEL_CONFIG.parallelFast
    : AI_MODEL_CONFIG.reasoning;

  if (isModelInCooldown(adaptModel)) {
    return { ...localBase, defenseSystem: localDefense };
  }

  try {
    const ai = getClient();
    const existingNames = (input.creature.dynamicSkills || []).slice(0, 12).map((s) => s.name);
    const resp = await withRetry(
      () =>
        ai.models.generateContent({
          model: adaptModel,
          contents: `Eres la IA de Control Supervisora de HOMÚNCULO. Tu misión es diseñar una NUEVA HABILIDAD DE SUPERVIVENCIA INFINITA y una NUEVA MUTACIÓN BIOLÓGICA ESTRUCTURAL${
            input.includeDefenseSystem ? ' junto con un SISTEMA DE DEFENSA TÁCTICO PROPIO' : ''
          } para que la criatura sobreviva y luche en su entorno exponencialmente creciente.

ESTADO:
- Criatura: ${input.creature.name || input.creature.seedCode} | Nivel: ${input.creature.levelProgress?.level ?? 1} | Tier del Mundo: ${input.worldExpansionTier}
- Peligros acechando: ${input.activeDangerNames.join(', ') || 'Entorno abismal en expansión'}
- Habilidades previas (NO repitas ninguna): ${existingNames.join(', ') || 'Ninguna aún'}
${input.intentHint ? `- Enfoque solicitado: "${input.intentHint}"` : ''}

Responde en JSON en español con nombres originales e inmersivos.`,
          config: {
            systemInstruction:
              'Genera adaptaciones evolutivas infinitas (nunca repitas habilidades previas) y sistemas de defensa orgánico-cuánticos.',
            ...(adaptModel === AI_MODEL_CONFIG.reasoning
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                skillName: { type: Type.STRING },
                skillDescription: { type: Type.STRING },
                skillCategory: { type: Type.STRING },
                traitSynergy: { type: Type.STRING },
                effectSummary: { type: Type.STRING },
                mutationName: { type: Type.STRING },
                anatomicalPart: { type: Type.STRING },
                mutationDescription: { type: Type.STRING },
                defenseName: { type: Type.STRING },
                defenseDescription: { type: Type.STRING },
                defenseKind: { type: Type.STRING },
                supervisorSummary: { type: Type.STRING },
              },
              required: [
                'skillName',
                'skillDescription',
                'mutationName',
                'mutationDescription',
                'supervisorSummary',
              ],
            },
          },
        }),
      1,
      adaptModel
    );

    const p = extractAndParseJson<Record<string, unknown>>(resp.text ?? '{}');
    const validTraits: TraitKey[] = [
      'curiosity',
      'resilience',
      'empathy',
      'creativity',
      'prudence',
      'independence',
      'sociability',
      'perseverance',
      'openness',
      'selfConfidence',
    ];
    const validParts: DynamicMutationEntry['anatomicalPart'][] = [
      'carapace',
      'tendrils',
      'sensory_crown',
      'biolum_organs',
      'crystalline_spines',
      'aura_shield',
    ];
    const validCats: DynamicSkillEntry['category'][] = [
      'survival',
      'defense',
      'perception',
      'mobility',
      'adaptation',
    ];

    const skill: DynamicSkillEntry = {
      ...localBase.skill,
      name: String(p.skillName || localBase.skill.name).slice(0, 64),
      description: String(p.skillDescription || localBase.skill.description).slice(0, 240),
      category: validCats.includes(String(p.skillCategory) as DynamicSkillEntry['category'])
        ? (String(p.skillCategory) as DynamicSkillEntry['category'])
        : localBase.skill.category,
      traitSynergy: validTraits.includes(String(p.traitSynergy) as TraitKey)
        ? (String(p.traitSynergy) as TraitKey)
        : localBase.skill.traitSynergy,
      effectSummary: String(p.effectSummary || localBase.skill.effectSummary).slice(0, 120),
    };

    const mutation: DynamicMutationEntry = {
      ...localBase.mutation,
      name: String(p.mutationName || localBase.mutation.name).slice(0, 64),
      anatomicalPart: validParts.includes(
        String(p.anatomicalPart) as DynamicMutationEntry['anatomicalPart']
      )
        ? (String(p.anatomicalPart) as DynamicMutationEntry['anatomicalPart'])
        : localBase.mutation.anatomicalPart,
      description: String(p.mutationDescription || localBase.mutation.description).slice(0, 240),
    };

    let defenseSystem: DefenseSystemEntry | undefined = localDefense;
    if (input.includeDefenseSystem && localDefense) {
      const requestedKind = String(p.defenseKind) as DefenseSystemKind;
      const arch = DEFENSE_ARCHETYPE_CATALOG.find((a) => a.kind === requestedKind);
      defenseSystem = {
        ...localDefense,
        kind: arch ? arch.kind : localDefense.kind,
        primaryHex: arch ? arch.baseHex : localDefense.primaryHex,
        name: String(p.defenseName || localDefense.name).slice(0, 64),
        description: String(p.defenseDescription || localDefense.description).slice(0, 220),
      };
    }

    return {
      skill,
      mutation,
      defenseSystem,
      supervisorSummary: String(p.supervisorSummary || localBase.supervisorSummary).slice(0, 280),
    };
  } catch (err) {
    markModelCooldown(adaptModel, err);
    return { ...localBase, defenseSystem: localDefense };
  }
}






