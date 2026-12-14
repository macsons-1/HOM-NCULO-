import {
  applyExperienceEvolution,
  applyQuantumModuleToDna,
  applySubtleConversationShift,
  assignCosmicIdentity,
  computeFeedingNourishmentGain,
  computeMaturityLevel,
  computeMorphologyFromTraits,
  computeXpToNextLevel,
  createInitialAttributes,
  createInitialDNA,
  createInitialExpectations,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  determineStage,
  digestDeletedItemToMutate,
  evaluateGrowthGate,
  evaluateMetabolicCycle,
  EXPECTATION_CATALOG,
  generateOffspringBlueprint,
  generateSeedCode,
  getDayKey,
  grantXpAndBiomass,
  MAX_ACTIVE_SESSION_SECONDS,
  MAX_DAILY_MATURITY_CHOICES,
  METABOLIC_CYCLE_MS,
  QUANTUM_UPGRADE_WAIT_MS,
  REST_DURATION_MS,
  SKILL_WAIT_MS,
  unlockEligibleRecyclingSkills,
  upgradeCreatureSkill,
  type QuantumModuleDef,
} from '../engine/evolutionEngine';
import {
  applyInfiniteAdaptationToCreature,
  computeExponentialArenaRadius,
  createInitialEcosystemState,
  engagePredatorWithDefenseSystems,
  forgeLocalDefenseSystem,
} from '../engine/ecosystemEngine';
import type {
  AccessLog,
  AutonomousWorldCreationResult,
  BioFormBlueprint,
  ConversationMessage,
  ConversationMode,
  CreatureAttributes,
  DefenseSystemKind,
  EcosystemSupervisorState,
  EvasionHistoryEntry,
  EvolutionSnapshot,
  ExpectationFocus,
  Experience,
  ExperienceAIAnalysis,
  ExperienceCategory,
  ForgedAdaptationResult,
  HomunculusCreature,
  LevelProgress,
  LocalUserWorkspace,
  MetabolicCycleState,
  NotificationItem,
  OffspringEntity,
  PlanTier,
  RecycledWasteEntry,
  RecycledWasteSource,
  SilentBiologicalMutationDelta,
  SkillRankMap,
  SupervisorAuditResult,
  SupervisorTask,
  TraitKey,
  UserExpectations,
  UserProfile,
  WorldStructureNode,
} from '../types/homunculus';
import {
  IDB_STORE_WORKSPACES,
  idbDeleteRecord,
  idbGetRecord,
  idbPutRecord,
  loadLocalWorkspaceMirror,
  removeLocalWorkspaceMirror,
  saveLocalWorkspaceMirror,
} from '../utils/localPersistence';

export const PRIMARY_CREATURE_ID = 'primary';
export const TRASH_DISPOSED_MARKER = '[Digerido en papelera evolutiva · esencia y biomasa asimiladas]';

const VALID_STAGES = new Set<HomunculusCreature['stage']>([
  'germinal',
  'larval',
  'emergent',
  'differentiated',
  'transcendent',
]);

const ALLOWED_BODY_PLANS = new Set<BioFormBlueprint['bodyPlan']>([
  'homunculus_base',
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
]);

const ALLOWED_FORM_CATEGORIES = new Set<BioFormBlueprint['category']>(['extinct', 'extant', 'human']);
const VALID_EXPECTATIONS = new Set<ExpectationFocus>(EXPECTATION_CATALOG.map((e) => e.id));

interface StoredWorkspaceEnvelope {
  uid: string;
  workspace: LocalUserWorkspace;
}

function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sanitizeSafeInt(value: unknown, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeSafeNum(value: unknown, fallback = 0, min = 0, max = 10_000_000): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function toIsoString(val: unknown, fallback = new Date().toISOString()): string {
  if (typeof val === 'string' && val.trim().length > 0) return val;
  if (typeof val === 'number' && Number.isFinite(val)) return new Date(val).toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function sanitizeSkillList(skills: unknown, maxItems = 400): string[] {
  if (!Array.isArray(skills)) return ['resonancia_germinal', 'fagocitosis_basica'];
  const cleaned = Array.from(
    new Set(
      skills
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 120))
    )
  ).slice(-maxItems);
  return cleaned.length > 0 ? cleaned : ['resonancia_germinal', 'fagocitosis_basica'];
}

function sanitizeTextList(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, maxLen))
    .slice(-maxItems);
}

function normalizeAttributes(raw?: Partial<CreatureAttributes>): CreatureAttributes {
  const base = createInitialAttributes();
  return {
    voracity: Math.round(sanitizeSafeNum(raw?.voracity, base.voracity, 1, 9999) * 10) / 10,
    mutability: Math.round(sanitizeSafeNum(raw?.mutability, base.mutability, 1, 9999) * 10) / 10,
    lucidity: Math.round(sanitizeSafeNum(raw?.lucidity, base.lucidity, 1, 9999) * 10) / 10,
    resilience: Math.round(sanitizeSafeNum(raw?.resilience, base.resilience, 1, 9999) * 10) / 10,
  };
}

function normalizeLevelProgress(raw?: Partial<LevelProgress>): LevelProgress {
  const base = createInitialLevelProgress();
  const level = sanitizeSafeInt(raw?.level, base.level, 1, 999);
  const xpToNextLevel = computeXpToNextLevel(level);
  const xp = sanitizeSafeInt(raw?.xp, base.xp, 0, Math.max(0, xpToNextLevel - 1));
  const biomass = Math.round(sanitizeSafeNum(raw?.biomass, base.biomass, 0, 10_000_000) * 10) / 10;
  const totalDigestedCount = sanitizeSafeInt(raw?.totalDigestedCount, base.totalDigestedCount, 0, 1_000_000);
  return {
    level,
    xp,
    biomass,
    xpToNextLevel,
    totalDigestedCount,
  };
}

function normalizeExpectations(raw?: Partial<UserExpectations>): UserExpectations {
  const base = createInitialExpectations();
  const focuses = Array.isArray(raw?.focuses)
    ? raw.focuses.filter((f): f is ExpectationFocus => VALID_EXPECTATIONS.has(f as ExpectationFocus)).slice(0, 3)
    : base.focuses;
  return {
    focuses: focuses.length > 0 ? focuses : base.focuses,
    customIntent:
      typeof raw?.customIntent === 'string' && raw.customIntent.trim().length > 0
        ? raw.customIntent.trim().slice(0, 320)
        : base.customIntent,
    updatedAt: toIsoString(raw?.updatedAt, base.updatedAt),
  };
}

function normalizeMetabolicCycle(raw?: Partial<MetabolicCycleState>): MetabolicCycleState {
  const nowMs = Date.now();
  const base = createInitialMetabolicCycle(nowMs);
  const cycleDurationMs = sanitizeSafeInt(raw?.cycleDurationMs, METABOLIC_CYCLE_MS, 60_000, 24 * 3600_000);
  const lastCycleAt = sanitizeSafeInt(raw?.lastCycleAt, nowMs, 0);
  const nextCycleAt = sanitizeSafeInt(raw?.nextCycleAt, lastCycleAt + cycleDurationMs, lastCycleAt);
  return {
    cycleDurationMs,
    lastCycleAt,
    nextCycleAt,
    cyclesCompleted: sanitizeSafeInt(raw?.cyclesCompleted, 0, 0, 1_000_000),
    autoMuteEnabled: typeof raw?.autoMuteEnabled === 'boolean' ? raw.autoMuteEnabled : base.autoMuteEnabled,
    isMuted: typeof raw?.isMuted === 'boolean' ? raw.isMuted : base.isMuted,
    lastReaction:
      typeof raw?.lastReaction === 'string' && raw.lastReaction.trim().length > 0
        ? raw.lastReaction.trim().slice(0, 500)
        : base.lastReaction,
    lastReactionAt: sanitizeSafeInt(raw?.lastReactionAt, nowMs, 0),
  };
}

function normalizeSkillRanks(raw: unknown, skills: string[]): SkillRankMap {
  const base = createInitialSkillRanks(skills);
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const rank = sanitizeSafeInt(v, 0, 0, 5);
      if (rank > 0) base[k] = rank;
    }
  }
  return base;
}

export function normalizeLegacyCreature(raw: HomunculusCreature, uid?: string): HomunculusCreature {
  const rawSeed = typeof raw.seedCode === 'string' ? raw.seedCode.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const seedFallback =
    rawSeed.length > 0
      ? rawSeed.slice(0, 64)
      : generateSeedCode(uid || raw.ownerId || raw.id || 'seed');
  const cosmic = assignCosmicIdentity(seedFallback);
  const safeEvolutionLevel = Number.isFinite(Number(raw.evolutionLevel))
    ? Math.min(10000, Math.max(0, Number(raw.evolutionLevel)))
    : 6;
  const safeStage = VALID_STAGES.has(raw.stage) ? raw.stage : determineStage(safeEvolutionLevel);
  const safeExperienceCount = sanitizeSafeInt(raw.experienceCount, 0, 0, 1_000_000);
  const safeConversationCount = sanitizeSafeInt(raw.conversationCount, 0, 0, 1_000_000);
  const activeSec = sanitizeSafeInt(raw.activeSecondsTotal, 0, 0, 100_000_000);
  const quantum = Array.isArray(raw.quantumModules)
    ? raw.quantumModules
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim().slice(0, 120))
        .slice(0, 200)
    : [];
  const nourishment = sanitizeSafeNum(raw.nourishmentPoints, 0, 0, 10_000_000);
  const computedMaturity = computeMaturityLevel(
    safeEvolutionLevel,
    safeExperienceCount,
    activeSec,
    quantum.length,
    nourishment
  );
  const rawMaturity = Number.isFinite(Number(raw.maturityLevel)) ? Number(raw.maturityLevel) : computedMaturity;
  const maturity = Math.min(1_000_000, Math.max(1, rawMaturity));
  const skills = sanitizeSkillList(raw.skills, 400);
  const todayKey = getDayKey();

  const safeInitialMemory =
    typeof raw.initialMemory === 'string' && raw.initialMemory.trim().length > 0
      ? raw.initialMemory.trim().slice(0, 5000)
      : 'Primer latido digital en silencio.';
  const fallbackDna = createInitialDNA(seedFallback, safeInitialMemory);
  const rawTraits =
    raw.dna && typeof raw.dna === 'object' && raw.dna.traits && typeof raw.dna.traits === 'object'
      ? raw.dna.traits
      : fallbackDna.traits;
  const clampTrait = (val: unknown, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(999, Math.max(5, n)) : fallback;
  };
  const safeTraits = {
    curiosity: clampTrait(rawTraits.curiosity, fallbackDna.traits.curiosity),
    resilience: clampTrait(rawTraits.resilience, fallbackDna.traits.resilience),
    empathy: clampTrait(rawTraits.empathy, fallbackDna.traits.empathy),
    creativity: clampTrait(rawTraits.creativity, fallbackDna.traits.creativity),
    prudence: clampTrait(rawTraits.prudence, fallbackDna.traits.prudence),
    independence: clampTrait(rawTraits.independence, fallbackDna.traits.independence),
    sociability: clampTrait(rawTraits.sociability, fallbackDna.traits.sociability),
    perseverance: clampTrait(rawTraits.perseverance, fallbackDna.traits.perseverance),
    openness: clampTrait(rawTraits.openness, fallbackDna.traits.openness),
    selfConfidence: clampTrait(rawTraits.selfConfidence, fallbackDna.traits.selfConfidence),
  };

  const rawMorph =
    raw.dna && typeof raw.dna === 'object' && raw.dna.morphology && typeof raw.dna.morphology === 'object'
      ? raw.dna.morphology
      : null;
  const baselineMorph = computeMorphologyFromTraits(
    safeTraits,
    safeEvolutionLevel,
    safeExperienceCount,
    seedFallback,
    Number.isFinite(Number(rawMorph?.emotionalValence)) ? Number(rawMorph?.emotionalValence) : 0,
    {
      biologicalGeneration: Number.isFinite(Number(rawMorph?.biologicalGeneration))
        ? Number(rawMorph?.biologicalGeneration)
        : 0,
      quantumCoherence: Number.isFinite(Number(rawMorph?.quantumCoherence))
        ? Number(rawMorph?.quantumCoherence)
        : 0.25,
      worldTintHex:
        typeof rawMorph?.worldTintHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawMorph.worldTintHex)
          ? rawMorph.worldTintHex
          : undefined,
    }
  );
  const safeMorph = rawMorph
    ? {
        ...baselineMorph,
        ...Object.fromEntries(
          Object.entries(rawMorph).filter(([, v]) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string'))
        ),
        worldTintHex: baselineMorph.worldTintHex,
      }
    : baselineMorph;

  const safeDna =
    raw.dna && typeof raw.dna === 'object'
      ? {
          traits: safeTraits,
          morphology: safeMorph,
          values: sanitizeTextList(raw.dna.values, 100, 300),
          behavioralPatterns: sanitizeTextList(raw.dna.behavioralPatterns, 100, 500),
          contradictions: sanitizeTextList(raw.dna.contradictions, 60, 500),
          aspirations: sanitizeTextList(raw.dna.aspirations, 60, 500),
          uncertainties: sanitizeTextList(raw.dna.uncertainties, 60, 1000),
        }
      : fallbackDna;

  const safeBodyPlan =
    raw.activeFormBodyPlan && ALLOWED_BODY_PLANS.has(raw.activeFormBodyPlan) ? raw.activeFormBodyPlan : undefined;
  const safeCategory =
    raw.activeFormCategory && ALLOWED_FORM_CATEGORIES.has(raw.activeFormCategory) ? raw.activeFormCategory : undefined;
  const safeFormId =
    typeof raw.activeFormId === 'string' && raw.activeFormId.trim().length > 0
      ? raw.activeFormId.trim().slice(0, 128)
      : undefined;
  const safeFormName =
    typeof raw.activeFormName === 'string' && raw.activeFormName.trim().length > 0
      ? raw.activeFormName.trim().slice(0, 100)
      : undefined;
  const safeFormEra =
    typeof raw.activeFormEra === 'string' && raw.activeFormEra.trim().length > 0
      ? raw.activeFormEra.trim().slice(0, 80)
      : undefined;

  const attributes = normalizeAttributes(raw.attributes);
  const levelProgress = normalizeLevelProgress(raw.levelProgress);
  const expectations = normalizeExpectations(raw.expectations);
  const metabolicCycle = normalizeMetabolicCycle(raw.metabolicCycle);
  const skillRanks = normalizeSkillRanks(raw.skillRanks, skills);

  return {
    id: PRIMARY_CREATURE_ID,
    ownerId: uid || (typeof raw.ownerId === 'string' && raw.ownerId.trim()) || '',
    name: (typeof raw.name === 'string' && raw.name.trim().slice(0, 120)) || cosmic.name,
    cosmicClass: (typeof raw.cosmicClass === 'string' && raw.cosmicClass.trim().slice(0, 120)) || cosmic.cosmicClass,
    seedCode: seedFallback,
    birthDate: toIsoString(raw.birthDate, new Date().toISOString().slice(0, 10)).slice(0, 10),
    initialMemory: safeInitialMemory,
    stage: safeStage,
    evolutionLevel: safeEvolutionLevel,
    experienceCount: safeExperienceCount,
    conversationCount: safeConversationCount,
    dominantEssence:
      (typeof raw.dominantEssence === 'string' ? raw.dominantEssence : '').trim().slice(0, 300) ||
      'Curiosidad · Apertura',
    dna: safeDna,
    maturityLevel: maturity,
    activeSecondsTotal: activeSec,
    sessionActiveSeconds: sanitizeSafeInt(raw.sessionActiveSeconds, 0, 0, MAX_ACTIVE_SESSION_SECONDS),
    sessionWindowStart: sanitizeSafeInt(raw.sessionWindowStart, Date.now(), 0),
    restingUntil: sanitizeSafeInt(raw.restingUntil, 0, 0),
    reproductionPromptDismissed: Boolean(raw.reproductionPromptDismissed),
    skills,
    skillRanks,
    quantumModules: quantum,
    skillCooldownUntil: sanitizeSafeInt(raw.skillCooldownUntil, 0, 0),
    quantumCooldownUntil: sanitizeSafeInt(raw.quantumCooldownUntil, 0, 0),
    dailyChoicesUsed:
      raw.dailyChoicesDate === todayKey ? sanitizeSafeInt(raw.dailyChoicesUsed, 0, 0, MAX_DAILY_MATURITY_CHOICES) : 0,
    dailyChoicesDate:
      typeof raw.dailyChoicesDate === 'string' && raw.dailyChoicesDate.trim().length > 0
        ? raw.dailyChoicesDate.trim().slice(0, 60)
        : todayKey,
    nourishmentPoints: nourishment,
    attributes,
    levelProgress,
    expectations,
    metabolicCycle,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    ...(safeFormId ? { activeFormId: safeFormId } : {}),
    ...(safeFormName ? { activeFormName: safeFormName } : {}),
    ...(safeFormEra ? { activeFormEra: safeFormEra } : {}),
    ...(safeCategory ? { activeFormCategory: safeCategory } : {}),
    ...(safeBodyPlan ? { activeFormBodyPlan: safeBodyPlan } : {}),
    ...(raw.activeFormExpiresAt != null ? { activeFormExpiresAt: sanitizeSafeInt(raw.activeFormExpiresAt, 0, 0) } : {}),
    ...(raw.formMutationCount != null
      ? { formMutationCount: sanitizeSafeInt(raw.formMutationCount, 0, 0, 1_000_000) }
      : {}),
  };
}

function createEmptyWorkspace(uid: string, username: string, displayName: string): LocalUserWorkspace {
  const nowIso = new Date().toISOString();
  return {
    version: 'homunculo_archive_v2',
    exportedAt: nowIso,
    profile: {
      uid,
      username: username || 'explorador',
      displayName: displayName || username || 'Explorador',
      planTier: 'free',
      privateModeDefault: false,
      notificationsEnabled: true,
      consentCamera: false,
      consentMic: false,
      retentionDays: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    creature: null,
    experiences: [],
    recycledItems: [],
    snapshots: [],
    messages: [],
    worldNodes: [],
    offspring: [],
    supervisorTasks: [],
    accessLogs: [],
    notifications: [],
    ecosystemState: createInitialEcosystemState(),
  };
}

export async function loadUserWorkspace(
  uid: string,
  fallbackIdentity?: { username?: string; displayName?: string }
): Promise<LocalUserWorkspace> {
  const envelope = await idbGetRecord<StoredWorkspaceEnvelope>(IDB_STORE_WORKSPACES, uid);
  const mirror = loadLocalWorkspaceMirror(uid);
  const raw = envelope?.workspace || mirror;
  if (!raw) {
    const empty = createEmptyWorkspace(
      uid,
      fallbackIdentity?.username || 'explorador',
      fallbackIdentity?.displayName || fallbackIdentity?.username || 'Explorador'
    );
    await saveUserWorkspace(uid, empty);
    return empty;
  }

  const nowIso = new Date().toISOString();
  const profile: UserProfile = {
    uid,
    username: raw.profile?.username || fallbackIdentity?.username || 'explorador',
    displayName: raw.profile?.displayName || fallbackIdentity?.displayName || 'Explorador',
    planTier: raw.profile?.planTier === 'premium' ? 'premium' : 'free',
    privateModeDefault: Boolean(raw.profile?.privateModeDefault),
    notificationsEnabled: typeof raw.profile?.notificationsEnabled === 'boolean' ? raw.profile.notificationsEnabled : true,
    consentCamera: Boolean(raw.profile?.consentCamera),
    consentMic: Boolean(raw.profile?.consentMic),
    retentionDays: sanitizeSafeInt(raw.profile?.retentionDays, 0, 0, 3650),
    createdAt: toIsoString(raw.profile?.createdAt, nowIso),
    updatedAt: toIsoString(raw.profile?.updatedAt, nowIso),
  };

  const normalized: LocalUserWorkspace = {
    version: 'homunculo_archive_v2',
    exportedAt: toIsoString(raw.exportedAt, nowIso),
    profile,
    creature: raw.creature ? normalizeLegacyCreature(raw.creature, uid) : null,
    experiences: Array.isArray(raw.experiences) ? raw.experiences.map((e) => ({ ...e, ownerId: uid, createdAt: toIsoString(e.createdAt), updatedAt: toIsoString(e.updatedAt) })) : [],
    recycledItems: Array.isArray(raw.recycledItems) ? raw.recycledItems.map((r) => ({ ...r, ownerId: uid, createdAt: toIsoString(r.createdAt) })) : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots.map((s) => ({ ...s, ownerId: uid, createdAt: toIsoString(s.createdAt) })) : [],
    messages: Array.isArray(raw.messages) ? raw.messages.map((m) => ({ ...m, ownerId: uid, createdAt: toIsoString(m.createdAt) })) : [],
    worldNodes: Array.isArray(raw.worldNodes) ? raw.worldNodes.map((n) => ({ ...n, ownerId: uid, createdAt: toIsoString(n.createdAt) })) : [],
    offspring: Array.isArray(raw.offspring) ? raw.offspring.map((o) => ({ ...o, ownerId: uid, createdAt: toIsoString(o.createdAt) })) : [],
    supervisorTasks: Array.isArray(raw.supervisorTasks)
      ? raw.supervisorTasks.map((t) => ({
          ...t,
          ownerId: uid,
          createdAt: toIsoString(t.createdAt),
          completedAt: t.completedAt ? toIsoString(t.completedAt) : null,
        }))
      : [],
    accessLogs: Array.isArray(raw.accessLogs) ? raw.accessLogs.map((l) => ({ ...l, ownerId: uid, createdAt: toIsoString(l.createdAt) })) : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications.map((n) => ({ ...n, ownerId: uid, createdAt: toIsoString(n.createdAt) })) : [],
    ecosystemState: raw.ecosystemState || createInitialEcosystemState(),
  };

  return normalized;
}

async function saveUserWorkspace(uid: string, workspace: LocalUserWorkspace): Promise<void> {
  const stamped: LocalUserWorkspace = {
    ...workspace,
    exportedAt: new Date().toISOString(),
  };
  saveLocalWorkspaceMirror(uid, stamped);
  await idbPutRecord<StoredWorkspaceEnvelope>(IDB_STORE_WORKSPACES, {
    uid,
    workspace: stamped,
  });
}

function appendAccessLog(ws: LocalUserWorkspace, uid: string, action: string, detail: string): LocalUserWorkspace {
  const log: AccessLog = {
    id: createId('log'),
    ownerId: uid,
    action: action.slice(0, 100),
    detail: detail.slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  return {
    ...ws,
    accessLogs: [log, ...ws.accessLogs].slice(0, 60),
  };
}

function appendNotification(ws: LocalUserWorkspace, uid: string, title: string, body: string): LocalUserWorkspace {
  const notif: NotificationItem = {
    id: createId('notif'),
    ownerId: uid,
    title: title.slice(0, 120),
    body: body.slice(0, 300),
    read: false,
    createdAt: new Date().toISOString(),
  };
  return {
    ...ws,
    notifications: [notif, ...ws.notifications].slice(0, 30),
  };
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  username = 'explorador'
): Promise<UserProfile> {
  const ws = await loadUserWorkspace(uid, { username, displayName });
  const cleanDisplay = displayName.trim().slice(0, 80) || ws.profile.displayName || username;
  if (ws.profile.displayName !== cleanDisplay || ws.profile.username !== username) {
    ws.profile = {
      ...ws.profile,
      username: username || ws.profile.username,
      displayName: cleanDisplay,
      updatedAt: new Date().toISOString(),
    };
    await saveUserWorkspace(uid, ws);
  }
  return ws.profile;
}

export async function updateUserSettings(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'privateModeDefault'
      | 'notificationsEnabled'
      | 'consentCamera'
      | 'consentMic'
      | 'retentionDays'
    >
  >
): Promise<UserProfile> {
  const ws = await loadUserWorkspace(uid);
  const cleanUpdates = { ...updates };
  if (typeof cleanUpdates.displayName === 'string') {
    const trimmed = cleanUpdates.displayName.trim().slice(0, 80);
    if (trimmed) cleanUpdates.displayName = trimmed;
    else delete cleanUpdates.displayName;
  }
  ws.profile = {
    ...ws.profile,
    ...cleanUpdates,
    updatedAt: new Date().toISOString(),
  };
  await saveUserWorkspace(uid, ws);
  return ws.profile;
}

export async function updateUserPlanTier(uid: string, planTier: PlanTier): Promise<UserProfile> {
  const ws = await loadUserWorkspace(uid);
  ws.profile = {
    ...ws.profile,
    planTier,
    updatedAt: new Date().toISOString(),
  };
  await saveUserWorkspace(uid, ws);
  return ws.profile;
}

export async function loadPrimaryCreature(uid: string): Promise<HomunculusCreature | null> {
  const ws = await loadUserWorkspace(uid);
  return ws.creature;
}

export async function createHomunculusSeed(
  uid: string,
  displayName: string,
  initialMemory: string,
  username = 'explorador',
  initialExpectations?: { focuses: ExpectationFocus[]; customIntent: string }
): Promise<{ creature: HomunculusCreature; initialSnapshot: EvolutionSnapshot }> {
  let ws = await loadUserWorkspace(uid, { username, displayName });
  const seedCode = generateSeedCode(uid);
  const cosmic = assignCosmicIdentity(seedCode);
  const birthDate = new Date().toISOString().slice(0, 10);
  const cleanInitial = initialMemory.trim().slice(0, 1500) || 'Primer latido digital en silencio.';
  const dna = createInitialDNA(seedCode, cleanInitial);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const expectations = createInitialExpectations(
    initialExpectations?.focuses,
    initialExpectations?.customIntent,
    nowMs
  );
  const skills = ['resonancia_germinal', 'fagocitosis_basica', 'bio_dactilia_falciforme'];

  const creature: HomunculusCreature = {
    id: PRIMARY_CREATURE_ID,
    ownerId: uid,
    name: cosmic.name,
    cosmicClass: cosmic.cosmicClass,
    seedCode,
    birthDate,
    initialMemory: cleanInitial,
    stage: 'germinal',
    evolutionLevel: 6,
    maturityLevel: 1,
    experienceCount: 0,
    conversationCount: 0,
    activeSecondsTotal: 0,
    sessionActiveSeconds: 0,
    sessionWindowStart: nowMs,
    restingUntil: 0,
    reproductionPromptDismissed: false,
    skills,
    skillRanks: createInitialSkillRanks(skills),
    quantumModules: [],
    skillCooldownUntil: nowMs + SKILL_WAIT_MS,
    quantumCooldownUntil: 0,
    dailyChoicesUsed: 0,
    dailyChoicesDate: getDayKey(nowMs),
    nourishmentPoints: 0,
    attributes: createInitialAttributes(),
    levelProgress: createInitialLevelProgress(),
    expectations,
    metabolicCycle: createInitialMetabolicCycle(nowMs),
    dominantEssence: 'Curiosidad · Apertura',
    dna,
    activeFormId: 'velociraptor_mongoliensis',
    activeFormName: 'Velociraptor',
    activeFormEra: 'Cretácico (75 Ma)',
    activeFormCategory: 'extinct',
    activeFormBodyPlan: 'theropod_apex',
    activeFormExpiresAt: nowMs + 300_000,
    formMutationCount: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const initialSnapshot: EvolutionSnapshot = {
    id: createId('snap'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    versionNumber: 1,
    milestoneTitle: `Día 1 · Despertar de ${cosmic.name}`,
    triggerReason: `Semilla ${seedCode} (${cosmic.cosmicClass}) · Papelera Evolutiva activa`,
    stage: 'germinal',
    evolutionLevel: 6,
    traits: dna.traits,
    morphology: dna.morphology,
    learnedSummary: cleanInitial.slice(0, 300),
    relatedExperienceId: 'seed',
    createdAt: nowIso,
  };

  ws.creature = creature;
  ws.snapshots = [initialSnapshot, ...ws.snapshots];
  ws = appendAccessLog(ws, uid, 'Nacimiento de semilla local', `Entidad ${cosmic.name} (${seedCode}) creada en el dispositivo.`);
  ws = appendNotification(
    ws,
    uid,
    `${cosmic.name} ha despertado`,
    `Tu Homúnculo nació como evolución de tu papelera reciclada. Cada elemento eliminado alimentará sus mutaciones.`
  );
  await saveUserWorkspace(uid, ws);

  return { creature, initialSnapshot };
}

export async function renameCreatureRecord(
  uid: string,
  creature: HomunculusCreature,
  newName: string
): Promise<HomunculusCreature> {
  const clean = newName.trim().slice(0, 60);
  if (!clean) return creature;
  let ws = await loadUserWorkspace(uid);
  const updated: HomunculusCreature = { ...creature, name: clean, updatedAt: new Date().toISOString() };
  ws.creature = updated;
  ws = appendAccessLog(ws, uid, 'Identidad renombrada', `La entidad adoptó el nombre "${clean}".`);
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function updateCreatureExpectationsRecord(
  uid: string,
  creature: HomunculusCreature,
  focuses: ExpectationFocus[],
  customIntent: string
): Promise<HomunculusCreature> {
  let ws = await loadUserWorkspace(uid);
  const nextExpectations = createInitialExpectations(focuses, customIntent);
  const updated: HomunculusCreature = {
    ...creature,
    expectations: nextExpectations,
    updatedAt: new Date().toISOString(),
  };
  ws.creature = updated;
  ws = appendAccessLog(
    ws,
    uid,
    'Expectativas actualizadas',
    `Enfoque evolutivo: ${nextExpectations.focuses.join(', ')}.`
  );
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function toggleCreatureMuteRecord(
  uid: string,
  creature: HomunculusCreature,
  updates: { isMuted?: boolean; autoMuteEnabled?: boolean }
): Promise<HomunculusCreature> {
  const ws = await loadUserWorkspace(uid);
  const currentCycle = creature.metabolicCycle ?? createInitialMetabolicCycle();
  const nextCycle: MetabolicCycleState = {
    ...currentCycle,
    ...(typeof updates.isMuted === 'boolean' ? { isMuted: updates.isMuted } : {}),
    ...(typeof updates.autoMuteEnabled === 'boolean' ? { autoMuteEnabled: updates.autoMuteEnabled } : {}),
  };
  const updated: HomunculusCreature = {
    ...creature,
    metabolicCycle: nextCycle,
    updatedAt: new Date().toISOString(),
  };
  ws.creature = updated;
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function syncMetabolicCycleRecord(
  uid: string,
  creature: HomunculusCreature,
  options?: { nowMs?: number; reactionText?: string; forceTrigger?: boolean }
): Promise<{
  updatedCreature: HomunculusCreature;
  triggeredCount: number;
  autoMutedNow: boolean;
}> {
  const nowMs = options?.nowMs ?? Date.now();
  let ws = await loadUserWorkspace(uid);
  const ranks = creature.skillRanks ?? createInitialSkillRanks(creature.skills);
  const homeostasisRank = ranks.homeostasis_tricentenaria ?? 0;

  let cycleInput = creature.metabolicCycle ?? createInitialMetabolicCycle(nowMs);
  if (options?.forceTrigger) {
    cycleInput = {
      ...cycleInput,
      lastCycleAt: nowMs - (cycleInput.cycleDurationMs || METABOLIC_CYCLE_MS) - 500,
    };
  }

  const evalResult = evaluateMetabolicCycle(cycleInput, nowMs, homeostasisRank);
  if (evalResult.triggeredCount === 0) {
    return {
      updatedCreature: { ...creature, metabolicCycle: evalResult.nextCycle },
      triggeredCount: 0,
      autoMutedNow: false,
    };
  }

  const progress = creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress, levelsGained } = grantXpAndBiomass(
    progress,
    evalResult.passiveXpGain,
    evalResult.passiveBiomassGain
  );
  const unlocked = unlockEligibleRecyclingSkills(
    nextProgress.level,
    nextProgress.totalDigestedCount,
    creature.skills || [],
    ranks
  );
  const attrs = creature.attributes ?? createInitialAttributes();
  const nextAttrs: CreatureAttributes = {
    ...attrs,
    resilience: Math.round((attrs.resilience + 0.5 * Math.min(4, evalResult.triggeredCount) + levelsGained) * 10) / 10,
    lucidity: Math.round((attrs.lucidity + 0.3 * Math.min(4, evalResult.triggeredCount)) * 10) / 10,
  };

  const reaction =
    options?.reactionText?.trim() ||
    `Ciclo de 30 minutos completado (+${evalResult.passiveXpGain} XP, +${evalResult.passiveBiomassGain} biomasa).${
      evalResult.autoMutedNow ? ' Auto-mute activado tras asimilar.' : ''
    }`;

  const nextCycle: MetabolicCycleState = {
    ...evalResult.nextCycle,
    lastReaction: reaction.slice(0, 500),
    lastReactionAt: nowMs,
  };

  const updated: HomunculusCreature = {
    ...creature,
    attributes: nextAttrs,
    levelProgress: nextProgress,
    skills: unlocked.nextSkills,
    skillRanks: unlocked.nextRanks,
    metabolicCycle: nextCycle,
    updatedAt: new Date(nowMs).toISOString(),
  };

  ws.creature = updated;
  ws = appendNotification(
    ws,
    uid,
    `Ciclo metabólico #${nextCycle.cyclesCompleted}`,
    reaction
  );
  ws = appendAccessLog(
    ws,
    uid,
    'Ciclo automático 30m',
    `Asimilación pasiva (+${evalResult.passiveXpGain} XP). ${evalResult.autoMutedNow ? 'Voz auto-muteada.' : ''}`
  );
  await saveUserWorkspace(uid, ws);

  return {
    updatedCreature: updated,
    triggeredCount: evalResult.triggeredCount,
    autoMutedNow: evalResult.autoMutedNow,
  };
}

export async function upgradeCreatureSkillRecord(
  uid: string,
  creature: HomunculusCreature,
  skillId: string
): Promise<{
  updatedCreature: HomunculusCreature;
  summary: string;
}> {
  let ws = await loadUserWorkspace(uid);
  const res = upgradeCreatureSkill(creature, skillId);
  const updated: HomunculusCreature = {
    ...creature,
    skills: res.nextSkills,
    skillRanks: res.nextSkillRanks,
    levelProgress: res.nextLevelProgress,
    attributes: res.nextAttributes,
    updatedAt: new Date().toISOString(),
  };
  const summary = `"${res.skillDef.name}" mejorada a Rango ${res.newRank}/${res.skillDef.maxRank} (-${res.biomassSpent} biomasa).`;
  ws.creature = updated;
  ws = appendAccessLog(ws, uid, 'Skill mejorada', summary);
  await saveUserWorkspace(uid, ws);
  return { updatedCreature: updated, summary };
}

export async function feedTrashItemDirectlyRecord(
  uid: string,
  creature: HomunculusCreature,
  input: {
    sourceType: RecycledWasteSource;
    title: string;
    content: string;
    category?: ExperienceCategory | 'trash_fragment';
    importance?: number;
    hasMedia?: boolean;
    aiSummaryOverride?: string;
  },
  existingSnapshotCount: number
): Promise<{
  updatedCreature: HomunculusCreature;
  wasteEntry: RecycledWasteEntry;
  newSnapshot: EvolutionSnapshot;
  mutationSummary: string;
}> {
  let ws = await loadUserWorkspace(uid);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const digest = digestDeletedItemToMutate({
    creature,
    item: {
      sourceType: input.sourceType,
      title: input.title,
      content: input.content,
      category: input.category ?? 'trash_fragment',
      importance: input.importance ?? 3,
      hasMedia: input.hasMedia,
    },
    nowMs,
  });

  const wasteId = createId('trash');
  const wasteEntry: RecycledWasteEntry = {
    ...digest.wasteEntryDraft,
    id: wasteId,
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    aiDigestSummary: (input.aiSummaryOverride || digest.mutationSummary).slice(0, 500),
    createdAt: nowIso,
  };

  const snapId = createId('snap');
  const newSnapshot: EvolutionSnapshot = {
    id: snapId,
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    versionNumber: Math.max(ws.snapshots.length, existingSnapshotCount) + 1,
    milestoneTitle: `Papelera digerida · ${wasteEntry.title.slice(0, 44)}`,
    triggerReason: digest.mutationSummary.slice(0, 240),
    stage: digest.nextStage,
    evolutionLevel: digest.nextEvolutionLevel,
    traits: digest.nextDna.traits,
    morphology: digest.nextDna.morphology,
    learnedSummary: wasteEntry.aiDigestSummary.slice(0, 300),
    relatedExperienceId: wasteId,
    createdAt: nowIso,
  };

  const updatedCreature: HomunculusCreature = {
    ...creature,
    dna: digest.nextDna,
    attributes: digest.nextAttributes,
    levelProgress: digest.nextLevelProgress,
    evolutionLevel: digest.nextEvolutionLevel,
    maturityLevel: digest.nextMaturityLevel,
    stage: digest.nextStage,
    dominantEssence: digest.nextEssence,
    skills: digest.nextSkills,
    skillRanks: digest.nextSkillRanks,
    nourishmentPoints:
      Math.round(((creature.nourishmentPoints || 0) + digest.biomassGained * 0.25) * 10) / 10,
    updatedAt: nowIso,
  };

  ws.creature = updatedCreature;
  ws.recycledItems = [wasteEntry, ...ws.recycledItems].slice(0, 160);
  ws.snapshots = [newSnapshot, ...ws.snapshots].slice(0, 200);
  ws = appendAccessLog(ws, uid, 'Alimentación por papelera', digest.mutationSummary);
  if (digest.levelsGained > 0 || digest.newlyUnlockedSkills.length > 0) {
    ws = appendNotification(
      ws,
      uid,
      digest.levelsGained > 0
        ? `¡${creature.name || 'Homúnculo'} alcanzó Nivel ${digest.nextLevelProgress.level}!`
        : `Nueva habilidad: ${digest.newlyUnlockedSkills[0]?.name || 'Evolución'}`,
      digest.mutationSummary
    );
  }
  await saveUserWorkspace(uid, ws);

  return {
    updatedCreature,
    wasteEntry,
    newSnapshot,
    mutationSummary: digest.mutationSummary,
  };
}

export async function syncCircadianAndSkillsRecord(
  uid: string,
  creature: HomunculusCreature,
  deltaSeconds: number,
  nowMs = Date.now()
): Promise<HomunculusCreature> {
  let ws = await loadUserWorkspace(uid);
  const existingRestUntil = sanitizeSafeInt(creature.restingUntil, 0, 0);
  let nextSessionSec = sanitizeSafeInt(creature.sessionActiveSeconds, 0, 0, MAX_ACTIVE_SESSION_SECONDS);
  let nextWindowStart = sanitizeSafeInt(creature.sessionWindowStart, nowMs, 0);
  let nextRestUntil = existingRestUntil;

  if (existingRestUntil > 0 && nowMs >= existingRestUntil) {
    nextRestUntil = 0;
    nextSessionSec = 0;
    nextWindowStart = nowMs;
  }

  if (nextRestUntil > nowMs) {
    return {
      ...creature,
      restingUntil: nextRestUntil,
      sessionActiveSeconds: MAX_ACTIVE_SESSION_SECONDS,
    };
  }

  const nextActiveTotal = sanitizeSafeInt((creature.activeSecondsTotal || 0) + deltaSeconds, 0, 0, 100_000_000);
  nextSessionSec = sanitizeSafeInt(nextSessionSec + deltaSeconds, 0, 0, MAX_ACTIVE_SESSION_SECONDS);
  if (nextSessionSec >= MAX_ACTIVE_SESSION_SECONDS) {
    nextRestUntil = nowMs + REST_DURATION_MS;
  }

  const nextMaturity = Math.max(
    1,
    Number(creature.maturityLevel || 1),
    computeMaturityLevel(
      creature.evolutionLevel,
      creature.experienceCount,
      nextActiveTotal,
      (creature.quantumModules || []).length,
      creature.nourishmentPoints || 0
    )
  );

  const existingSkills = sanitizeSkillList(creature.skills, 400);
  let nextSkills = existingSkills;
  let nextSkillCooldownUntil = sanitizeSafeInt(creature.skillCooldownUntil, 0, 0);
  const gate = evaluateGrowthGate(
    {
      ...creature,
      activeSecondsTotal: nextActiveTotal,
      maturityLevel: nextMaturity,
      skills: existingSkills,
    },
    nowMs
  );

  let unlockedSkillName: string | null = null;
  if (gate.nextUnlockableSkill && nowMs >= nextSkillCooldownUntil) {
    nextSkills = sanitizeSkillList([...existingSkills, gate.nextUnlockableSkill.id], 400);
    nextSkillCooldownUntil = nowMs + SKILL_WAIT_MS;
    unlockedSkillName = gate.nextUnlockableSkill.name;
  }

  const updated: HomunculusCreature = {
    ...creature,
    activeSecondsTotal: nextActiveTotal,
    sessionActiveSeconds: nextSessionSec,
    sessionWindowStart: nextWindowStart,
    restingUntil: nextRestUntil,
    skills: nextSkills,
    skillCooldownUntil: nextSkillCooldownUntil,
    maturityLevel: nextMaturity,
    updatedAt: new Date(nowMs).toISOString(),
  };

  ws.creature = updated;
  if (unlockedSkillName) {
    ws = appendNotification(
      ws,
      uid,
      `Habilidad despertada: ${unlockedSkillName}`,
      `${creature.name || 'Tu Homúnculo'} asimiló "${unlockedSkillName}" tras cumplir su tiempo de espera.`
    );
  }
  if (nextRestUntil > nowMs && existingRestUntil === 0) {
    ws = appendNotification(
      ws,
      uid,
      'Ciclo de 1 hora completado',
      `${creature.name || 'Tu Homúnculo'} entra en reposo circadiano de 3 horas para asimilar su evolución.`
    );
  }
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function unlockEligibleSkillRecord(
  uid: string,
  creature: HomunculusCreature,
  skillId: string,
  nowMs = Date.now()
): Promise<HomunculusCreature> {
  const existingSkills = creature.skills || ['resonancia_germinal'];
  if (existingSkills.includes(skillId)) return creature;

  const gate = evaluateGrowthGate(creature, nowMs);
  if (gate.choicesRemaining <= 0) {
    throw new Error(`Has alcanzado el límite de ${MAX_DAILY_MATURITY_CHOICES} elecciones por hoy.`);
  }
  if (gate.skillWaitRemainingMs > 0) {
    const mins = Math.ceil(gate.skillWaitRemainingMs / 60000);
    throw new Error(`Debes esperar ${mins} min más antes de asimilar otra habilidad.`);
  }
  if (!gate.nextUnlockableSkill || gate.nextUnlockableSkill.id !== skillId) {
    throw new Error('Esta habilidad aún requiere más tiempo activo o madurez.');
  }

  let ws = await loadUserWorkspace(uid);
  const nextSkills = sanitizeSkillList([...existingSkills, skillId], 400);
  const nextMaturity = Math.round((Number(creature.maturityLevel || 1) + 0.3) * 10) / 10;
  const nextChoicesUsed = sanitizeSafeInt(gate.choicesUsedToday + 1, 1, 0, MAX_DAILY_MATURITY_CHOICES);

  const updated: HomunculusCreature = {
    ...creature,
    skills: nextSkills,
    skillCooldownUntil: nowMs + SKILL_WAIT_MS,
    maturityLevel: nextMaturity,
    dailyChoicesUsed: nextChoicesUsed,
    dailyChoicesDate: gate.todayKey,
    updatedAt: new Date(nowMs).toISOString(),
  };

  ws.creature = updated;
  ws = appendAccessLog(ws, uid, 'Habilidad asimilada', `Skill "${gate.nextUnlockableSkill.name}" despertada.`);
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function adoptBioFormRecord(
  uid: string,
  creature: HomunculusCreature,
  form: BioFormBlueprint,
  unlockSkillId?: string,
  nowMs = Date.now(),
  skipAccessLog = false
): Promise<HomunculusCreature> {
  let ws = await loadUserWorkspace(uid);
  const cleanId = (form.id || 'custom_form').slice(0, 128);
  const cleanName = (form.commonName || 'Organismo Terrestre').slice(0, 100);
  const cleanEra = (form.era || 'Registro Terrestre').slice(0, 80);
  const safeCategory: BioFormBlueprint['category'] =
    form.category === 'extant' || form.category === 'human' ? form.category : 'extinct';
  const safeBodyPlan =
    form.bodyPlan && ALLOWED_BODY_PLANS.has(form.bodyPlan) ? form.bodyPlan : undefined;
  const durationMs = 300_000; // 5 minutos fijos exactos (300 segundos)
  const existingSkills = sanitizeSkillList(creature.skills, 400);
  const skillToAdd = (unlockSkillId || form.skillId || '').trim().slice(0, 120);
  const nextSkills = skillToAdd ? sanitizeSkillList([...existingSkills, skillToAdd], 400) : existingSkills;

  const updated: HomunculusCreature = {
    ...creature,
    activeFormId: cleanId,
    activeFormName: cleanName,
    activeFormEra: cleanEra,
    activeFormCategory: safeCategory,
    activeFormBodyPlan: safeBodyPlan,
    activeFormExpiresAt: nowMs + durationMs,
    formMutationCount: sanitizeSafeInt((creature.formMutationCount ?? 0) + 1, 1, 0, 1_000_000),
    skills: nextSkills,
    updatedAt: new Date(nowMs).toISOString(),
  };

  ws.creature = updated;
  if (!skipAccessLog) {
    ws = appendAccessLog(
      ws,
      uid,
      'Metamorfosis biológica',
      `${creature.name || 'Homúnculo'} adoptó la forma temporal de ${cleanName} (${cleanEra}).`
    );
  }
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function installQuantumModuleRecord(
  uid: string,
  creature: HomunculusCreature,
  moduleDef: QuantumModuleDef,
  nowMs = Date.now()
): Promise<HomunculusCreature> {
  const existingMods = (creature.quantumModules || []).filter((m) => typeof m === 'string' && m.trim().length > 0);
  if (existingMods.includes(moduleDef.id)) return creature;

  const gate = evaluateGrowthGate(creature, nowMs);
  if (gate.choicesRemaining <= 0) {
    throw new Error(`Límite alcanzado: solo puedes elegir máximo ${MAX_DAILY_MATURITY_CHOICES} mejoras de madurez por día.`);
  }
  if (gate.quantumWaitRemainingMs > 0) {
    const mins = Math.ceil(gate.quantumWaitRemainingMs / 60000);
    throw new Error(`Debes esperar ${mins} min más para integrar la siguiente mejora cuántica.`);
  }

  let ws = await loadUserWorkspace(uid);
  const nextMods = Array.from(new Set([...existingMods, moduleDef.id.slice(0, 120)])).slice(0, 20);
  const nextDna = applyQuantumModuleToDna(
    creature.dna,
    creature.evolutionLevel,
    creature.experienceCount,
    creature.seedCode,
    moduleDef
  );
  const computedMaturity = computeMaturityLevel(
    creature.evolutionLevel,
    creature.experienceCount,
    creature.activeSecondsTotal || 0,
    nextMods.length,
    creature.nourishmentPoints || 0
  );
  const nextMaturity = Math.max(
    1,
    Math.round((Number(creature.maturityLevel || 1) + moduleDef.maturityBoost) * 10) / 10,
    computedMaturity
  );
  const nextChoicesUsed = sanitizeSafeInt(gate.choicesUsedToday + 1, 1, 0, MAX_DAILY_MATURITY_CHOICES);

  const updated: HomunculusCreature = {
    ...creature,
    quantumModules: nextMods,
    dna: nextDna,
    maturityLevel: nextMaturity,
    quantumCooldownUntil: nowMs + QUANTUM_UPGRADE_WAIT_MS,
    dailyChoicesUsed: nextChoicesUsed,
    dailyChoicesDate: gate.todayKey,
    updatedAt: new Date(nowMs).toISOString(),
  };

  ws.creature = updated;
  ws = appendAccessLog(
    ws,
    uid,
    'Mejora en Limbo',
    `Módulo "${moduleDef.name}" integrado (${nextChoicesUsed}/${MAX_DAILY_MATURITY_CHOICES} elecciones hoy).`
  );
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function loadExperiences(uid: string): Promise<Experience[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.experiences;
}

export async function loadRecycledItems(uid: string): Promise<RecycledWasteEntry[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.recycledItems;
}

export async function approveAndSaveExperience(
  uid: string,
  creature: HomunculusCreature,
  input: {
    category: ExperienceCategory;
    title: string;
    narrative: string;
    context: string;
    howItChangedMe: string;
    approximateDate: string;
    importance: number;
    hasAudio: boolean;
    audioTranscript: string;
    audioMetricsSummary: string;
    hasImage: boolean;
    imageObservableSummary: string;
    photoCount?: number;
    hasVideo?: boolean;
    videoDurationSec?: number;
    videoObservableSummary?: string;
    disposeAsTrash?: boolean;
    aiAnalysis: ExperienceAIAnalysis;
  },
  existingSnapshotCount: number
): Promise<{
  experience: Experience;
  updatedCreature: HomunculusCreature;
  newSnapshot: EvolutionSnapshot;
  wasteEntry: RecycledWasteEntry | null;
}> {
  let ws = await loadUserWorkspace(uid);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expId = createId('exp');
  const cleanPhotoCount = Math.min(3, Math.max(0, Number(input.photoCount ?? (input.hasImage ? 1 : 0))));
  const cleanVideoDur = input.hasVideo ? Math.min(10.5, Math.max(0.5, Number(input.videoDurationSec || 0))) : 0;
  const disposeAsTrash = input.disposeAsTrash !== false;
  const rawNarrativeLen = input.narrative.trim().length;

  const fallbackCode = `[HOM-COD::${input.category.toUpperCase()}|F:${cleanPhotoCount}|V:${cleanVideoDur}s|IMP:${input.importance}] :: ${
    input.aiAnalysis.valuesExpressed.slice(0, 3).join('/') || 'ESENCIA'
  } — ${input.aiAnalysis.evolutionHypothesis}`;

  const sanitizedAnalysis: ExperienceAIAnalysis = {
    ...input.aiAnalysis,
    aiKnowledgeCode: (input.aiAnalysis.aiKnowledgeCode || fallbackCode).slice(0, 900),
    summary: disposeAsTrash
      ? (input.aiAnalysis.aiKnowledgeCode || input.aiAnalysis.summary).slice(0, 500)
      : input.aiAnalysis.summary,
  };

  const experience: Experience = {
    id: expId,
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    category: input.category,
    title: input.title.trim().slice(0, 140) || 'Material digerido en papelera',
    narrative: disposeAsTrash ? TRASH_DISPOSED_MARKER : input.narrative.trim().slice(0, 8000),
    context: disposeAsTrash ? '' : input.context.trim().slice(0, 2000),
    howItChangedMe: disposeAsTrash ? '' : input.howItChangedMe.trim().slice(0, 2000),
    approximateDate: input.approximateDate.trim().slice(0, 40),
    importance: Math.min(5, Math.max(1, Math.round(input.importance))),
    hasAudio: input.hasAudio,
    audioTranscript: disposeAsTrash ? '' : input.audioTranscript.slice(0, 4000),
    audioMetricsSummary: input.audioMetricsSummary.slice(0, 500),
    hasImage: input.hasImage || cleanPhotoCount > 0,
    imageObservableSummary: disposeAsTrash ? '' : input.imageObservableSummary.slice(0, 1000),
    photoCount: cleanPhotoCount,
    hasVideo: Boolean(input.hasVideo),
    videoDurationSec: cleanVideoDur,
    videoObservableSummary: disposeAsTrash ? '' : (input.videoObservableSummary || '').slice(0, 1000),
    disposedToTrash: disposeAsTrash,
    aiAnalysis: sanitizedAnalysis,
    approvedByUser: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const evo = applyExperienceEvolution(
    creature.dna,
    creature.evolutionLevel,
    creature.experienceCount,
    experience.importance,
    experience.category,
    sanitizedAnalysis,
    creature.seedCode
  );

  const feeding = computeFeedingNourishmentGain({
    narrativeLength: rawNarrativeLen,
    photoCount: cleanPhotoCount,
    hasVideo: Boolean(input.hasVideo),
    videoDurationSec: cleanVideoDur,
    hasAudio: input.hasAudio,
  });

  let workingCreature: HomunculusCreature = {
    ...creature,
    dna: evo.nextDna,
    evolutionLevel: evo.nextLevel,
    stage: evo.nextStage,
    dominantEssence: evo.nextEssence,
    experienceCount: creature.experienceCount + 1,
    nourishmentPoints: Math.round(((creature.nourishmentPoints || 0) + feeding.nourishmentGain) * 10) / 10,
    maturityLevel: Math.max(
      Math.round(((creature.maturityLevel || 1) + feeding.maturityBoost) * 10) / 10,
      computeMaturityLevel(
        evo.nextLevel,
        creature.experienceCount + 1,
        creature.activeSecondsTotal || 0,
        (creature.quantumModules || []).length,
        (creature.nourishmentPoints || 0) + feeding.nourishmentGain
      )
    ),
    updatedAt: nowIso,
  };

  let wasteEntry: RecycledWasteEntry | null = null;
  if (disposeAsTrash) {
    const digest = digestDeletedItemToMutate({
      creature: workingCreature,
      item: {
        sourceType: 'experience',
        title: experience.title,
        content: input.narrative || sanitizedAnalysis.aiKnowledgeCode || sanitizedAnalysis.summary,
        category: experience.category,
        importance: experience.importance,
        hasMedia: experience.hasImage || Boolean(experience.hasVideo) || experience.hasAudio,
      },
      nowMs,
    });
    workingCreature = {
      ...workingCreature,
      dna: digest.nextDna,
      attributes: digest.nextAttributes,
      levelProgress: digest.nextLevelProgress,
      skills: digest.nextSkills,
      skillRanks: digest.nextSkillRanks,
      evolutionLevel: Math.max(workingCreature.evolutionLevel, digest.nextEvolutionLevel),
      maturityLevel: Math.max(workingCreature.maturityLevel || 1, digest.nextMaturityLevel),
      stage: digest.nextStage,
      dominantEssence: digest.nextEssence,
    };
    wasteEntry = {
      ...digest.wasteEntryDraft,
      id: createId('trash'),
      ownerId: uid,
      creatureId: PRIMARY_CREATURE_ID,
      aiDigestSummary: sanitizedAnalysis.aiKnowledgeCode || digest.mutationSummary,
      createdAt: nowIso,
    };
    ws.recycledItems = [wasteEntry, ...ws.recycledItems].slice(0, 160);
  } else {
    // Guardar experiencia también otorga XP moderada por introspección
    const curProg = workingCreature.levelProgress ?? createInitialLevelProgress();
    const xpGain = 18 + experience.importance * 5;
    const bioGain = 4 + experience.importance * 1.5;
    const { nextProgress } = grantXpAndBiomass(curProg, xpGain, bioGain);
    workingCreature = {
      ...workingCreature,
      levelProgress: nextProgress,
    };
  }

  const snapId = createId('snap');
  const newSnapshot: EvolutionSnapshot = {
    id: snapId,
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    versionNumber: Math.max(ws.snapshots.length, existingSnapshotCount) + 1,
    milestoneTitle: disposeAsTrash
      ? `Digestión · ${experience.title.slice(0, 48)}`
      : `Asimilación · ${experience.title.slice(0, 48)}`,
    triggerReason: `Recuerdo (${experience.category}) · ${evo.changedTraitsSummary.slice(0, 3).join(', ') || 'mutación'}`,
    stage: workingCreature.stage,
    evolutionLevel: workingCreature.evolutionLevel,
    traits: workingCreature.dna.traits,
    morphology: workingCreature.dna.morphology,
    learnedSummary: sanitizedAnalysis.summary.slice(0, 300),
    relatedExperienceId: expId,
    createdAt: nowIso,
  };

  ws.creature = workingCreature;
  ws.experiences = [experience, ...ws.experiences].slice(0, 200);
  ws.snapshots = [newSnapshot, ...ws.snapshots].slice(0, 200);
  ws = appendAccessLog(
    ws,
    uid,
    disposeAsTrash ? 'Papelera digerida' : 'Experiencia archivada',
    `"${experience.title}" asimilada (+${feeding.nourishmentGain} nutrición).`
  );
  await saveUserWorkspace(uid, ws);

  return {
    experience,
    updatedCreature: workingCreature,
    newSnapshot,
    wasteEntry,
  };
}

export async function updateExperienceRecord(
  uid: string,
  expId: string,
  updates: Partial<Pick<Experience, 'title' | 'narrative' | 'context' | 'howItChangedMe' | 'importance'>>
): Promise<void> {
  let ws = await loadUserWorkspace(uid);
  const nowIso = new Date().toISOString();
  ws.experiences = ws.experiences.map((e) => (e.id === expId ? { ...e, ...updates, updatedAt: nowIso } : e));
  ws = appendAccessLog(ws, uid, 'Memoria editada', `Registro ${expId} actualizado localmente.`);
  await saveUserWorkspace(uid, ws);
}

/**
 * Eliminar = Alimentar y Mutar.
 * Al eliminar cualquier recuerdo o experiencia de la biblioteca, el Homúnculo
 * lo fagocita como alimento de la papelera de reciclaje y evoluciona alineado a tus expectativas.
 */
export async function deleteExperienceRecord(
  uid: string,
  creature: HomunculusCreature,
  exp: Experience,
  existingSnapshotCount: number,
  aiSummaryOverride?: string
): Promise<{
  updatedCreature: HomunculusCreature;
  wasteEntry: RecycledWasteEntry;
  newSnapshot: EvolutionSnapshot;
  mutationSummary: string;
}> {
  let ws = await loadUserWorkspace(uid);
  ws.experiences = ws.experiences.filter((e) => e.id !== exp.id);
  await saveUserWorkspace(uid, ws);

  const feedRes = await feedTrashItemDirectlyRecord(
    uid,
    creature,
    {
      sourceType: 'memory',
      title: exp.title,
      content: `${exp.narrative} ${exp.howItChangedMe} ${exp.aiAnalysis?.summary || ''}`.trim(),
      category: exp.category,
      importance: exp.importance,
      hasMedia: exp.hasImage || Boolean(exp.hasVideo) || exp.hasAudio,
      aiSummaryOverride,
    },
    existingSnapshotCount
  );

  return feedRes;
}

export async function loadSnapshots(uid: string): Promise<EvolutionSnapshot[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.snapshots;
}

export async function loadMessages(uid: string): Promise<ConversationMessage[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.messages;
}

export async function persistConversationTurn(
  uid: string,
  creature: HomunculusCreature,
  params: {
    mode: ConversationMode;
    userContent: string;
    aiContent: string;
    evidenceRefs: string[];
    interpretations: string[];
    uncertainties: string[];
    subtleTraitInfluence: Partial<Record<TraitKey, number>>;
    silentBiologicalShift?: SilentBiologicalMutationDelta;
  }
): Promise<{
  userMsg: ConversationMessage;
  aiMsg: ConversationMessage;
  updatedCreature: HomunculusCreature;
}> {
  let ws = await loadUserWorkspace(uid);
  const nowIso = new Date().toISOString();
  const laterIso = new Date(Date.now() + 1).toISOString();

  const userMsg: ConversationMessage = {
    id: createId('msg'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    role: 'user',
    mode: params.mode,
    content: params.userContent.trim().slice(0, 4000),
    evidenceRefs: [],
    interpretations: [],
    uncertainties: [],
    createdAt: nowIso,
  };

  const aiMsg: ConversationMessage = {
    id: createId('msg'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    role: 'homunculus',
    mode: params.mode,
    content: params.aiContent.trim().slice(0, 6000),
    evidenceRefs: params.evidenceRefs.slice(0, 8),
    interpretations: params.interpretations.slice(0, 5),
    uncertainties: params.uncertainties.slice(0, 4),
    createdAt: laterIso,
  };

  const shiftedDna = applySubtleConversationShift(
    creature.dna,
    creature.evolutionLevel,
    creature.experienceCount,
    params.subtleTraitInfluence,
    creature.seedCode,
    params.silentBiologicalShift
  );

  const prog = creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(prog, 10, 2.5);
  const attrs = creature.attributes ?? createInitialAttributes();
  const nextAttrs: CreatureAttributes = {
    ...attrs,
    lucidity: Math.round((attrs.lucidity + 0.3) * 10) / 10,
  };
  const nextConvCount = creature.conversationCount + 1;
  const nextSkills = sanitizeSkillList(creature.skills, 400);

  const updatedCreature: HomunculusCreature = {
    ...creature,
    dna: shiftedDna,
    attributes: nextAttrs,
    levelProgress: nextProgress,
    skills: nextSkills,
    conversationCount: nextConvCount,
    updatedAt: laterIso,
  };

  ws.creature = updatedCreature;
  ws.messages = [...ws.messages, userMsg, aiMsg].slice(-120);
  await saveUserWorkspace(uid, ws);

  return { userMsg, aiMsg, updatedCreature };
}

export async function applyFacialShiftToCreature(
  uid: string,
  creature: HomunculusCreature,
  shift: Partial<Record<TraitKey, number>>,
  observationSummary: string
): Promise<HomunculusCreature> {
  let ws = await loadUserWorkspace(uid);
  const nextDna = applySubtleConversationShift(
    creature.dna,
    creature.evolutionLevel,
    creature.experienceCount,
    shift,
    creature.seedCode
  );
  const updated: HomunculusCreature = {
    ...creature,
    dna: nextDna,
    updatedAt: new Date().toISOString(),
  };
  ws.creature = updated;
  ws = appendAccessLog(ws, uid, 'Observación facial', observationSummary.slice(0, 260));
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function loadWorldNodes(uid: string): Promise<WorldStructureNode[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.worldNodes;
}

export async function persistWorldNode(
  uid: string,
  result: AutonomousWorldCreationResult,
  createdBy: 'homunculus' | 'offspring' = 'homunculus'
): Promise<WorldStructureNode> {
  let ws = await loadUserWorkspace(uid);
  const node: WorldStructureNode = {
    id: createId('node'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    kind: result.kind,
    title: result.title.slice(0, 80),
    reason: result.reason.slice(0, 240),
    primaryHex: /^#[0-9a-fA-F]{6}$/.test(result.primaryHex) ? result.primaryHex : '#38BDF8',
    secondaryHex: /^#[0-9a-fA-F]{6}$/.test(result.secondaryHex) ? result.secondaryHex : '#D4AF37',
    posX: Math.max(-9, Math.min(9, Number(result.posX || 0))),
    posY: Math.max(-0.5, Math.min(2.5, Number(result.posY || 0))),
    posZ: Math.max(-9, Math.min(9, Number(result.posZ || 0))),
    scale: Math.max(0.4, Math.min(2.2, Number(result.scale || 1))),
    rotationY: Number(result.rotationY || 0),
    createdBy,
    createdAt: new Date().toISOString(),
  };

  ws.worldNodes = [node, ...ws.worldNodes].slice(0, 60);
  if (ws.creature) {
    ws.creature = {
      ...ws.creature,
      dna: {
        ...ws.creature.dna,
        morphology: {
          ...ws.creature.dna.morphology,
          worldTintHex: node.primaryHex,
        },
      },
      updatedAt: new Date().toISOString(),
    };
  }
  ws = appendAccessLog(ws, uid, 'Creación autónoma en Limbo', `Erigió "${node.title}" (${node.kind}).`);
  await saveUserWorkspace(uid, ws);
  return node;
}

export async function loadOffspring(uid: string): Promise<OffspringEntity[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.offspring;
}

export async function birthNaturalOffspring(
  uid: string,
  creature: HomunculusCreature,
  existingCount: number
): Promise<{ child: OffspringEntity; updatedCreature: HomunculusCreature }> {
  let ws = await loadUserWorkspace(uid);
  const blueprint = generateOffspringBlueprint(creature, existingCount);
  const nowIso = new Date().toISOString();
  const child: OffspringEntity = {
    id: createId('child'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    ...blueprint,
    createdAt: nowIso,
  };

  const nextMaturity = Math.round((Number(creature.maturityLevel || 20) + 1.5) * 10) / 10;
  const updatedCreature: HomunculusCreature = {
    ...creature,
    reproductionPromptDismissed: true,
    maturityLevel: nextMaturity,
    updatedAt: nowIso,
  };

  ws.offspring = [child, ...ws.offspring].slice(0, 50);
  ws.creature = updatedCreature;
  ws = appendAccessLog(ws, uid, 'Reproducción natural', `Nació ${child.name} (${child.role}).`);
  ws = appendNotification(
    ws,
    uid,
    `Nuevo descendiente: ${child.name}`,
    `La sociedad de ${creature.name || 'tu Homúnculo'} suma un ${child.role} de Generación ${child.generation}.`
  );
  await saveUserWorkspace(uid, ws);
  return { child, updatedCreature };
}

export async function dismissReproductionPromptRecord(
  uid: string,
  creature: HomunculusCreature
): Promise<HomunculusCreature> {
  const ws = await loadUserWorkspace(uid);
  const updated: HomunculusCreature = {
    ...creature,
    reproductionPromptDismissed: true,
    updatedAt: new Date().toISOString(),
  };
  ws.creature = updated;
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function loadSupervisorTasks(uid: string): Promise<SupervisorTask[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.supervisorTasks;
}

export async function persistSupervisorAuditTasks(
  uid: string,
  audit: SupervisorAuditResult
): Promise<SupervisorTask[]> {
  const ws = await loadUserWorkspace(uid);
  const nowIso = new Date().toISOString();
  const createdTasks: SupervisorTask[] = audit.tasks.map((t) => ({
    id: createId('task'),
    ownerId: uid,
    creatureId: PRIMARY_CREATURE_ID,
    title: t.title,
    directive: t.directive,
    category: t.category,
    status: 'pending',
    rewardMaturity: t.rewardMaturity,
    rewardSkillHint: t.rewardSkillHint,
    createdAt: nowIso,
    completedAt: null,
  }));
  ws.supervisorTasks = [...createdTasks, ...ws.supervisorTasks].slice(0, 30);
  await saveUserWorkspace(uid, ws);
  return createdTasks;
}

export async function completeSupervisorTaskRecord(
  uid: string,
  creature: HomunculusCreature,
  task: SupervisorTask,
  nowMs = Date.now()
): Promise<HomunculusCreature> {
  if (task.status === 'completed') return creature;
  const gate = evaluateGrowthGate(creature, nowMs);
  if (gate.choicesRemaining <= 0) {
    throw new Error(`Ya realizaste las ${MAX_DAILY_MATURITY_CHOICES} elecciones máximas de madurez por hoy.`);
  }
  if (gate.quantumWaitRemainingMs > 0) {
    const mins = Math.ceil(gate.quantumWaitRemainingMs / 60000);
    throw new Error(`Debes esperar ${mins} min más antes de reclamar otro aumento de madurez.`);
  }

  let ws = await loadUserWorkspace(uid);
  const nowIso = new Date(nowMs).toISOString();
  const pacedReward = Math.min(1.0, Math.max(0.4, Number(task.rewardMaturity || 0.7)));
  const nextMaturity = Math.round((Number(creature.maturityLevel || 1) + pacedReward) * 10) / 10;
  const nextChoicesUsed = sanitizeSafeInt(gate.choicesUsedToday + 1, 1, 0, MAX_DAILY_MATURITY_CHOICES);

  const curProg = creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(curProg, 22, 8);

  const updated: HomunculusCreature = {
    ...creature,
    maturityLevel: nextMaturity,
    levelProgress: nextProgress,
    dailyChoicesUsed: nextChoicesUsed,
    dailyChoicesDate: gate.todayKey,
    quantumCooldownUntil: nowMs + QUANTUM_UPGRADE_WAIT_MS,
    updatedAt: nowIso,
  };

  ws.supervisorTasks = ws.supervisorTasks.map((t) =>
    t.id === task.id ? { ...t, status: 'completed', completedAt: nowIso } : t
  );
  ws.creature = updated;
  ws = appendAccessLog(
    ws,
    uid,
    'Tarea de control completada',
    `"${task.title}" (+${pacedReward} madurez · +22 XP).`
  );
  await saveUserWorkspace(uid, ws);
  return updated;
}

export async function loadAccessLogs(uid: string): Promise<AccessLog[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.accessLogs;
}

export async function logAccessEvent(uid: string, action: string, detail: string): Promise<void> {
  let ws = await loadUserWorkspace(uid);
  ws = appendAccessLog(ws, uid, action, detail);
  await saveUserWorkspace(uid, ws);
}

export async function loadNotifications(uid: string): Promise<NotificationItem[]> {
  const ws = await loadUserWorkspace(uid);
  return ws.notifications;
}

export async function createNotification(uid: string, title: string, body: string): Promise<void> {
  let ws = await loadUserWorkspace(uid);
  ws = appendNotification(ws, uid, title, body);
  await saveUserWorkspace(uid, ws);
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const ws = await loadUserWorkspace(uid);
  ws.notifications = ws.notifications.map((n) => (n.id === notifId ? { ...n, read: true } : n));
  await saveUserWorkspace(uid, ws);
}

export async function eraseAllUserData(uid: string): Promise<void> {
  await idbDeleteRecord(IDB_STORE_WORKSPACES, uid);
  removeLocalWorkspaceMirror(uid);
}

export async function loadEcosystemStateRecord(uid: string): Promise<EcosystemSupervisorState> {
  const ws = await loadUserWorkspace(uid);
  return ws.ecosystemState || createInitialEcosystemState();
}

export async function saveEcosystemStateRecord(
  uid: string,
  ecosystemState: EcosystemSupervisorState
): Promise<EcosystemSupervisorState> {
  const ws = await loadUserWorkspace(uid);
  ws.ecosystemState = ecosystemState;
  await saveUserWorkspace(uid, ws);
  return ecosystemState;
}

export async function recordDangerousCreatureEvasionRecord(
  uid: string,
  payload: {
    dangerId: string;
    memoryTitle: string;
    lessonUsed: string;
    biomassReward: number;
    xpReward: number;
    traitBoost: TraitKey;
  }
): Promise<{
  creature: HomunculusCreature;
  ecosystem: EcosystemSupervisorState;
}> {
  let ws = await loadUserWorkspace(uid);
  if (!ws.creature) {
    throw new Error('No hay Homúnculo activo para registrar la evasión.');
  }

  const nowIso = new Date().toISOString();
  const prevEco = ws.ecosystemState || createInitialEcosystemState();
  const targetDanger = prevEco.dangerousCreatures.find((d) => d.id === payload.dangerId);

  const updatedDangers = prevEco.dangerousCreatures.map((d) =>
    d.id === payload.dangerId
      ? {
          ...d,
          isEvaded: true,
          lastEvadedWithMemoryTitle: payload.memoryTitle.slice(0, 140),
          lastEncounterIso: nowIso,
        }
      : d
  );

  const nextActiveDanger = updatedDangers.find((d) => !d.isEvaded);
  const historyEntry: EvasionHistoryEntry = {
    id: createId('evade'),
    creatureName: targetDanger?.name || 'Criatura Peligrosa',
    memoryTitle: payload.memoryTitle.slice(0, 140),
    lessonUsed: payload.lessonUsed.slice(0, 500),
    evadedAtIso: nowIso,
    biomassReward: Math.max(0, Math.round(payload.biomassReward)),
    xpReward: Math.max(0, Math.round(payload.xpReward)),
  };

  const nextEco: EcosystemSupervisorState = {
    ...prevEco,
    globalTension: Math.max(15, prevEco.globalTension - 14),
    activeDangerId: nextActiveDanger?.id,
    dangerousCreatures: updatedDangers,
    evasionHistory: [historyEntry, ...prevEco.evasionHistory].slice(0, 40),
    lastSupervisorCycleIso: nowIso,
  };

  const creature = ws.creature;
  const curProgress = creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(
    curProgress,
    Math.max(0, Math.round(payload.xpReward)),
    Math.max(0, Math.round(payload.biomassReward))
  );

  const currentTraitVal = creature.dna.traits[payload.traitBoost] ?? 50;
  const nextTraits = {
    ...creature.dna.traits,
    [payload.traitBoost]: Math.min(999, Math.round((currentTraitVal + 1.5) * 10) / 10),
  };

  const updatedCreature: HomunculusCreature = {
    ...creature,
    levelProgress: nextProgress,
    nourishmentPoints:
      Math.round(((creature.nourishmentPoints || 0) + payload.biomassReward * 0.2) * 10) / 10,
    dna: {
      ...creature.dna,
      traits: nextTraits,
    },
    updatedAt: nowIso,
  };

  ws.creature = updatedCreature;
  ws.ecosystemState = nextEco;
  ws = appendAccessLog(
    ws,
    uid,
    'Evasión mnemónica',
    `Esquivó a "${historyEntry.creatureName}" usando "${historyEntry.memoryTitle}" (+${historyEntry.xpReward} XP).`
  );
  ws = appendNotification(
    ws,
    uid,
    `Amenaza esquivada: ${historyEntry.creatureName}`,
    `${updatedCreature.name || 'Tu Homúnculo'} usó la verdad de "${historyEntry.memoryTitle}" y ganó +${historyEntry.xpReward} XP.`
  );
  await saveUserWorkspace(uid, ws);

  return {
    creature: updatedCreature,
    ecosystem: nextEco,
  };
}

export async function applyInfiniteAdaptationRecord(
  uid: string,
  forged: ForgedAdaptationResult
): Promise<{
  creature: HomunculusCreature;
  ecosystem: EcosystemSupervisorState;
  summary: string;
}> {
  let ws = await loadUserWorkspace(uid);
  if (!ws.creature) {
    throw new Error('No hay Homúnculo activo para injertar habilidades infinitas.');
  }

  const nowIso = new Date().toISOString();
  const skill = forged.skill || {
    id: `dyn-skill-${Date.now()}`,
    title: 'Adaptación Cuántica',
    description: 'Genera estabilidad ante estresores externos.',
    category: 'supervivencia',
    energyCost: 10,
    unlockedAt: nowIso,
  };
  const mutation = forged.mutation || {
    id: `dyn-mut-${Date.now()}`,
    traitKey: 'resilience' as TraitKey,
    delta: 5,
    reason: 'Adaptación espontánea.',
    appliedAt: nowIso,
  };
  const summary = forged.supervisorSummary || forged.narrativeNote || 'Pulso de adaptación asimilado con éxito.';

  let updatedCreature = applyInfiniteAdaptationToCreature(
    ws.creature,
    skill,
    mutation,
    nowIso
  );

  if (forged.defenseSystem) {
    const prevDefs = updatedCreature.defenseSystems || [];
    updatedCreature = {
      ...updatedCreature,
      defenseSystems: [forged.defenseSystem, ...prevDefs].slice(0, 64),
    };
  }

  const curProg = updatedCreature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(curProg, 16, 6);
  const nextTier = Math.max(
    updatedCreature.worldExpansionTier ?? 1,
    ws.ecosystemState?.worldExpansionTier ?? 1
  );
  const nextRadius = computeExponentialArenaRadius(
    nextTier,
    (updatedCreature.dynamicSkills || []).length,
    (updatedCreature.defenseSystems || []).length,
    ws.worldNodes.length
  );

  updatedCreature = {
    ...updatedCreature,
    levelProgress: nextProgress,
    worldExpansionTier: nextTier,
    worldArenaRadius: nextRadius,
    updatedAt: nowIso,
  };

  const prevEco = ws.ecosystemState || createInitialEcosystemState();
  const nextEco: EcosystemSupervisorState = {
    ...prevEco,
    worldExpansionTier: nextTier,
    worldArenaRadius: nextRadius,
    lastSupervisorCycleIso: nowIso,
    supervisorDirective: `${summary} Radio del mundo expandido a ${nextRadius.toFixed(1)}m (Tier ${nextTier}).`,
  };

  ws.creature = updatedCreature;
  ws.ecosystemState = nextEco;
  ws = appendAccessLog(
    ws,
    uid,
    'Adaptación infinita IA',
    `${summary} (+16 XP · Mundo Tier ${nextTier})`
  );
  ws = appendNotification(
    ws,
    uid,
    `Nueva habilidad infinita: ${skill.title || skill.name || 'Adaptación'}`,
    `${mutation.reason || 'Mutación'} injertada. Mundo expandido a ${nextRadius.toFixed(1)}m.`
  );
  await saveUserWorkspace(uid, ws);

  return {
    creature: updatedCreature,
    ecosystem: nextEco,
    summary,
  };
}

export async function forgeDefenseSystemRecord(
  uid: string,
  preferredKind?: DefenseSystemKind,
  customTitle?: string
): Promise<{
  creature: HomunculusCreature;
  ecosystem: EcosystemSupervisorState;
  summary: string;
}> {
  let ws = await loadUserWorkspace(uid);
  if (!ws.creature) {
    throw new Error('No hay Homúnculo activo para forjar un sistema de defensa.');
  }

  const nowIso = new Date().toISOString();
  const newDefense = forgeLocalDefenseSystem({
    creature: ws.creature,
    preferredKind,
    customTitle,
  });

  const nextDefenses = [newDefense, ...(ws.creature.defenseSystems || [])].slice(0, 64);
  const prevTier = Math.max(ws.creature.worldExpansionTier ?? 1, ws.ecosystemState?.worldExpansionTier ?? 1);
  const nextTier = prevTier + 1;
  const nextRadius = computeExponentialArenaRadius(
    nextTier,
    (ws.creature.dynamicSkills || []).length,
    nextDefenses.length,
    ws.worldNodes.length
  );

  const curProg = ws.creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(curProg, 14, 4);

  const updatedCreature: HomunculusCreature = {
    ...ws.creature,
    defenseSystems: nextDefenses,
    worldExpansionTier: nextTier,
    worldArenaRadius: nextRadius,
    levelProgress: nextProgress,
    updatedAt: nowIso,
  };

  const prevEco = ws.ecosystemState || createInitialEcosystemState();
  const nextEco: EcosystemSupervisorState = {
    ...prevEco,
    worldExpansionTier: nextTier,
    worldArenaRadius: nextRadius,
    globalTension: Math.max(12, prevEco.globalTension - 6),
    lastSupervisorCycleIso: nowIso,
    supervisorDirective: `Defensa activa desplegada: "${newDefense.name}" (Poder ${newDefense.power}). El hábitat crece a Tier ${nextTier} (${nextRadius.toFixed(1)}m).`,
  };

  const summary = `${newDefense.name} desplegada (Poder ${newDefense.power}) · Mundo Tier ${nextTier} (${nextRadius.toFixed(1)}m).`;
  ws.creature = updatedCreature;
  ws.ecosystemState = nextEco;
  ws = appendAccessLog(ws, uid, 'Sistema de defensa forjado', summary);
  ws = appendNotification(ws, uid, `Defensa desplegada: ${newDefense.name}`, summary);
  await saveUserWorkspace(uid, ws);

  return {
    creature: updatedCreature,
    ecosystem: nextEco,
    summary,
  };
}

export async function engagePredatorCombatRecord(
  uid: string,
  dangerId: string
): Promise<{
  victory: boolean;
  combatSummary: string;
  creature: HomunculusCreature;
  ecosystem: EcosystemSupervisorState;
}> {
  let ws = await loadUserWorkspace(uid);
  if (!ws.creature) {
    throw new Error('No hay Homúnculo activo para combatir en el ecosistema.');
  }

  const prevEco = ws.ecosystemState || createInitialEcosystemState();
  const danger = prevEco.dangerousCreatures.find((d) => d.id === dangerId);
  if (!danger) {
    throw new Error('No se encontró la amenaza seleccionada en el ecosistema.');
  }

  const outcome = engagePredatorWithDefenseSystems(ws.creature, danger, prevEco);
  const nowIso = new Date().toISOString();

  const curProg = ws.creature.levelProgress ?? createInitialLevelProgress();
  const { nextProgress } = grantXpAndBiomass(curProg, outcome.xpReward, outcome.biomassReward);

  const updatedCreature: HomunculusCreature = {
    ...ws.creature,
    defenseSystems: outcome.updatedDefenses,
    worldExpansionTier: outcome.nextTier,
    worldArenaRadius: outcome.nextRadius,
    levelProgress: nextProgress,
    updatedAt: nowIso,
  };

  const historyEntry: EvasionHistoryEntry[] = outcome.victory
    ? [
        {
          id: createId('combat'),
          creatureName: danger.name,
          memoryTitle: `Defensa Activa (${(outcome.updatedDefenses[0]?.name || 'Sistema de Defensa').slice(0, 40)})`,
          lessonUsed: outcome.combatSummary,
          evadedAtIso: nowIso,
          biomassReward: outcome.biomassReward,
          xpReward: outcome.xpReward,
        },
        ...prevEco.evasionHistory,
      ].slice(0, 40)
    : prevEco.evasionHistory;

  const nextEco: EcosystemSupervisorState = {
    ...prevEco,
    globalTension: outcome.newTension,
    activeDangerId: outcome.nextDangers.find((d) => !d.isEvaded)?.id,
    dangerousCreatures: outcome.nextDangers,
    evasionHistory: historyEntry,
    worldExpansionTier: outcome.nextTier,
    worldArenaRadius: outcome.nextRadius,
    combatVictories: (prevEco.combatVictories ?? 0) + (outcome.victory ? 1 : 0),
    lastSupervisorCycleIso: nowIso,
    supervisorDirective: outcome.combatSummary,
  };

  ws.creature = updatedCreature;
  ws.ecosystemState = nextEco;
  ws = appendAccessLog(
    ws,
    uid,
    outcome.victory ? 'Victoria defensiva en hábitat' : 'Choque defensivo en hábitat',
    outcome.combatSummary
  );
  if (outcome.victory) {
    ws = appendNotification(
      ws,
      uid,
      `Depredador repelido: ${danger.name}`,
      outcome.combatSummary
    );
  }
  await saveUserWorkspace(uid, ws);

  return {
    victory: outcome.victory,
    combatSummary: outcome.combatSummary,
    creature: updatedCreature,
    ecosystem: nextEco,
  };
}


