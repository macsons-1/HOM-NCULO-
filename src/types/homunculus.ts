export type EvolutionStage =
  | 'germinal'
  | 'larval'
  | 'emergent'
  | 'differentiated'
  | 'transcendent';

export type ExperienceCategory =
  | 'best_memory'
  | 'worst_experience'
  | 'loss'
  | 'regret'
  | 'overcame'
  | 'transformation'
  | 'aspiration'
  | 'fear'
  | 'contradiction'
  | 'unspoken'
  | 'reflection';

export type ConversationMode = 'mirror' | 'deep' | 'evolutionary';

export type PlanTier = 'free' | 'premium';

export type ExpectationFocus =
  | 'agudeza'
  | 'resiliencia'
  | 'sombra'
  | 'percepcion'
  | 'creatividad'
  | 'equilibrio';

export interface UserExpectations {
  focuses: ExpectationFocus[];
  customIntent: string;
  updatedAt: string;
}

export interface CreatureAttributes {
  voracity: number;   // Voracidad: capacidad de extraer XP/biomasa de lo eliminado
  mutability: number; // Mutabilidad: velocidad y amplitud de metamorfosis morfológica
  lucidity: number;   // Lucidez: claridad analítica, memoria e insight conversacional
  resilience: number; // Resiliencia: estabilidad estructural y tolerancia al ciclo metabólico
}

export type AttributeKey = keyof CreatureAttributes;

export interface LevelProgress {
  level: number;
  xp: number;
  biomass: number;
  xpToNextLevel: number;
  totalDigestedCount: number;
}

export type SkillRankMap = Record<string, number>;

export interface RecyclingSkillDef {
  id: string;
  name: string;
  description: string;
  maxRank: number;
  unlockLevel: number;
  unlockDigested: number;
  biomassCostBase: number;
  primaryAttribute: AttributeKey;
  expectationAffinity: ExpectationFocus;
  effectLabel: string;
}

export type RecycledWasteSource =
  | 'experience'
  | 'memory'
  | 'trash_item'
  | 'file_text'
  | 'conversation';

export interface RecycledWasteEntry {
  id: string;
  ownerId: string;
  creatureId: string;
  sourceType: RecycledWasteSource;
  title: string;
  category: ExperienceCategory | 'trash_fragment';
  preview: string;
  biomassGained: number;
  xpGained: number;
  alignedExpectations: ExpectationFocus[];
  attributeDeltas: Partial<CreatureAttributes>;
  aiDigestSummary: string;
  createdAt: string;
}

export interface MetabolicCycleState {
  cycleDurationMs: number;
  lastCycleAt: number;
  nextCycleAt: number;
  cyclesCompleted: number;
  autoMuteEnabled: boolean;
  isMuted: boolean;
  lastReaction: string;
  lastReactionAt: number;
}

export interface MetabolicReactionResult {
  reaction: string;
  digestNote: string;
  whisperTone: 'luminous' | 'reflective' | 'abyssal';
}

export type WorldStructureKind =
  | 'obelisk'
  | 'flora'
  | 'arch'
  | 'sanctuary'
  | 'spire'
  | 'lantern'
  | 'helix';

export interface IdentityTraits {
  curiosity: number;
  resilience: number;
  empathy: number;
  creativity: number;
  prudence: number;
  independence: number;
  sociability: number;
  perseverance: number;
  openness: number;
  selfConfidence: number;
}

export type TraitKey = keyof IdentityTraits;

export interface MorphologyParams {
  coreForm: number;        // 0..1 organic vs geometric facets
  symmetry: number;        // 0..1 bilateral/harmonic symmetry
  luminescence: number;    // 0..1+ internal bioluminescent intensity
  branching: number;       // 0..1+ structural complexity & spines
  eyeComplexity: number;   // 0..1+ ocular ring & pupil articulation
  crownStructure: number;  // 0..1+ golden halo & filigree development
  auraDensity: number;     // 0..1+ ambient bio-particle density
  surfaceRoughness: number;// 0.1..0.85 mineral vs obsidian sheen
  primaryHue: number;      // 0..360 base tint
  secondaryHue: number;    // 0..360 inner glow hue
  accentHue: number;       // 0..360 symbolic crest hue
  postureTilt: number;     // -0.35..0.35 expressive poise
  tendrilCount: number;    // 4..26 articulated appendages
  crystalGrowth: number;   // 0..2+ crystalline dorsal formations
  glyphDensity: number;    // 0..1+ procedural engraved glyphs
  emotionalValence?: number; // -1 (abyssal/negative) .. +1 (celestial/positive)
  eldritchDepth?: number;    // 0..2+ Lovecraftian anatomical intricacy
  seedArchetype?: number;    // 0..1 unique seed-driven anatomical silhouette
  membraneComplexity?: number; // 0..1+ secondary membrane & rib articulation
  biologicalGeneration?: number; // Cumulative unbounded DNA mutations
  quantumCoherence?: number;     // 0..2+ Limbo algorithmic-quantum resonance
  worldTintHex?: string;         // Free-will ambient chromatic signature
}

export interface HomunculusDNA {
  traits: IdentityTraits;
  morphology: MorphologyParams;
  values: string[];
  behavioralPatterns: string[];
  contradictions: string[];
  aspirations: string[];
  uncertainties: string[];
}

export interface LocalUserAccount {
  uid: string;
  username: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface LocalAuthSession {
  uid: string;
  username: string;
  displayName: string;
  loggedInAt: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  planTier: PlanTier;
  privateModeDefault: boolean;
  notificationsEnabled: boolean;
  consentCamera: boolean;
  consentMic: boolean;
  retentionDays: number;
  createdAt: string;
  updatedAt: string;
}

export type BioBodyPlan =
  | 'homunculus_base'
  | 'ediacaran_frond'
  | 'cambrian_arthropod'
  | 'placoderm_leviathan'
  | 'theropod_apex'
  | 'sauropod_colossus'
  | 'armored_megafauna'
  | 'pterosaur_soarer'
  | 'saber_predator'
  | 'cephalopod_mollusk'
  | 'primate_hominid';

export type SpeciesOriginCategory = 'extinct' | 'extant' | 'human';

export type LocomotionMode =
  | 'hover'
  | 'swim'
  | 'bipedal'
  | 'quadruped'
  | 'fly'
  | 'humanoid';

export interface BioFormTraits {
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
  clawLength?: number;
}

export interface BioFormBlueprint {
  id: string;
  commonName: string;
  scientificName: string;
  era: string;
  category: SpeciesOriginCategory;
  bodyPlan: BioBodyPlan;
  locomotion: LocomotionMode;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  scaleFactor: number;
  maxDurationMs: number;
  biologicalNotes: string;
  traits: BioFormTraits;
  skillId?: string;
}

export interface HomunculusCreature {
  id: string;
  ownerId: string;
  name?: string;
  cosmicClass?: string;
  seedCode: string;
  birthDate: string;
  initialMemory: string;
  stage: EvolutionStage;
  evolutionLevel: number;
  maturityLevel?: number;
  experienceCount: number;
  conversationCount: number;
  activeSecondsTotal?: number;
  sessionActiveSeconds?: number;
  sessionWindowStart?: number;
  restingUntil?: number;
  reproductionPromptDismissed?: boolean;
  skills?: string[];
  skillRanks?: SkillRankMap;
  quantumModules?: string[];
  skillCooldownUntil?: number;
  quantumCooldownUntil?: number;
  dailyChoicesUsed?: number;
  dailyChoicesDate?: string;
  nourishmentPoints?: number;
  attributes?: CreatureAttributes;
  levelProgress?: LevelProgress;
  expectations?: UserExpectations;
  metabolicCycle?: MetabolicCycleState;
  activeFormId?: string;
  activeFormName?: string;
  activeFormEra?: string;
  activeFormCategory?: SpeciesOriginCategory;
  activeFormBodyPlan?: BioBodyPlan;
  activeFormExpiresAt?: number;
  formMutationCount?: number;
  dominantEssence: string;
  dna: HomunculusDNA;
  dynamicSkills?: DynamicSkillEntry[];
  dynamicMutations?: DynamicMutationEntry[];
  defenseSystems?: DefenseSystemEntry[];
  worldExpansionTier?: number;
  worldArenaRadius?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorldStructureNode {
  id: string;
  ownerId: string;
  creatureId: string;
  kind: WorldStructureKind;
  title: string;
  reason: string;
  primaryHex: string;
  secondaryHex: string;
  posX: number;
  posY: number;
  posZ: number;
  scale: number;
  rotationY: number;
  createdBy: 'homunculus' | 'offspring';
  createdAt: string;
}

export interface OffspringEntity {
  id: string;
  ownerId: string;
  creatureId: string;
  name: string;
  cosmicClass: string;
  generation: number;
  role: string;
  seedCode: string;
  primaryHex: string;
  secondaryHex: string;
  traits: IdentityTraits;
  sharedValues: string[];
  birthLevel: number;
  createdAt: string;
}

export interface SupervisorTask {
  id: string;
  ownerId: string;
  creatureId: string;
  title: string;
  directive: string;
  category: 'limbo' | 'dialogue' | 'world' | 'memory' | 'society';
  status: 'pending' | 'completed';
  rewardMaturity: number;
  rewardSkillHint: string;
  createdAt: string;
  completedAt: string | null;
}

export interface ExperienceAIAnalysis {
  summary: string;
  aiKnowledgeCode?: string;
  relevantElements: string[];
  valuesExpressed: string[];
  possibleLearnings: string[];
  relatedExperienceIds: string[];
  evolutionHypothesis: string;
  followUpQuestion: string;
  distinctionNote: string;
  traitDeltas: Partial<Record<TraitKey, number>>;
  newPatterns?: string[];
  potentialContradiction?: string | null;
  uncertaintyNote?: string;
}

export interface Experience {
  id: string;
  ownerId: string;
  creatureId: string;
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
  disposedToTrash?: boolean;
  aiAnalysis: ExperienceAIAnalysis;
  approvedByUser: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EvolutionSnapshot {
  id: string;
  ownerId: string;
  creatureId: string;
  versionNumber: number;
  milestoneTitle: string;
  triggerReason: string;
  stage: EvolutionStage;
  evolutionLevel: number;
  traits: IdentityTraits;
  morphology: MorphologyParams;
  learnedSummary: string;
  relatedExperienceId: string;
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  ownerId: string;
  creatureId: string;
  role: 'user' | 'homunculus';
  mode: ConversationMode;
  content: string;
  evidenceRefs: string[];
  interpretations: string[];
  uncertainties: string[];
  createdAt: string;
}

export interface AccessLog {
  id: string;
  ownerId: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface FacialObservationResult {
  observableExpression: string;
  headPostureAndGaze: string;
  sessionVariationNote: string;
  ethicalBoundaryNote: string;
  suggestedPresenceShift: Partial<Record<TraitKey, number>>;
}

export interface VoiceAnalysisResult {
  transcript: string;
  rhythmAndPace: string;
  pausesAndIntensity: string;
  expressiveVariation: string;
  acousticSummary: string;
}

export interface SilentBiologicalMutationDelta {
  traitShifts: Partial<Record<TraitKey, number>>;
  valenceShift: number;
  eldritchShift: number;
  tendrilDelta: number;
  crystalShift: number;
  complexityIncrement: number;
}

export interface ConverseResult {
  reply: string;
  evidenceUsed: string[];
  interpretations: string[];
  uncertainties: string[];
  followUpPrompt: string;
  subtleTraitInfluence: Partial<Record<TraitKey, number>>;
  silentBiologicalShift?: SilentBiologicalMutationDelta;
}

export interface ProactiveQuestionResult {
  question: string;
  groundedInMemory: string;
  curiosityReason: string;
  suggestedMode: ConversationMode;
}

export interface NarrativeTensionItem {
  title: string;
  memoryATitle: string;
  memoryBTitle: string;
  observation: string;
  openQuestion: string;
}

export interface NarrativeTensionAudit {
  tensions: NarrativeTensionItem[];
  overallSynthesis: string;
  ethicalDisclaimer: string;
}

export interface AutonomousWorldCreationResult {
  kind: WorldStructureKind;
  title: string;
  reason: string;
  primaryHex: string;
  secondaryHex: string;
  worldTintHex?: string;
  posX: number;
  posY: number;
  posZ: number;
  scale: number;
  rotationY: number;
}

export interface AmbientObservationContext {
  faceSummary?: string;
  headPostureAndGaze?: string;
  voiceSummary?: string;
  heardTranscript?: string;
}

export interface SpontaneousSpeechResult {
  speech: string;
  moodTone: 'luminous' | 'reflective' | 'abyssal' | 'curious';
  internalImpulse: string;
  wantsToReshapeWorld: boolean;
  worldWishHint?: string;
}

export interface SupervisorAuditResult {
  observation: string;
  tasks: Array<{
    title: string;
    directive: string;
    category: 'limbo' | 'dialogue' | 'world' | 'memory' | 'society';
    rewardMaturity: number;
    rewardSkillHint: string;
  }>;
}

export type SocialPatternType =
  | 'echo_chamber'
  | 'hyper_burnout'
  | 'digital_vanity'
  | 'symbiotic_care'
  | 'dopamine_noise';

export interface SocialCommunityNode {
  id: string;
  kind: SocialPatternType;
  name: string;
  description: string;
  patternBehavior: string;
  population: number;
  resonanceLevel: number; // 0..100
  idealVirtue: TraitKey;
  posX: number;
  posZ: number;
  primaryHex: string;
  secondaryHex: string;
}

export type ConsciousEntityType =
  | 'flora_sentient'
  | 'arachnid_weaver'
  | 'spore_drifter';

export interface ConsciousEntity {
  id: string;
  kind: ConsciousEntityType;
  name: string;
  awarenessLevel: number; // 0..100
  vitality: number;
  posX: number;
  posZ: number;
  primaryHex: string;
  behaviorState: 'resting' | 'blooming' | 'observing' | 'weaving';
  resonanceWithHomunculus: number;
  message: string;
}

export type ThreatKind =
  | 'shadow_dread'
  | 'oblivion_weaver'
  | 'burnout_harvester';

export interface DangerousCreature {
  id: string;
  name: string;
  threatKind: ThreatKind;
  threatLevel: number; // 1..5
  description: string;
  weaknessTrait: TraitKey;
  weaknessConcept: string;
  posX: number;
  posZ: number;
  isEvaded: boolean;
  lastEvadedWithMemoryId?: string;
  lastEvadedWithMemoryTitle?: string;
  lastEncounterIso: string;
}

export interface EvasionHistoryEntry {
  id: string;
  creatureName: string;
  memoryTitle: string;
  lessonUsed: string;
  evadedAtIso: string;
  biomassReward: number;
  xpReward: number;
}

export interface EcosystemSupervisorState {
  globalTension: number; // 0..100
  activeDangerId?: string;
  communities: SocialCommunityNode[];
  consciousEntities: ConsciousEntity[];
  dangerousCreatures: DangerousCreature[];
  supervisorDirective: string;
  lastSupervisorCycleIso: string;
  evasionHistory: EvasionHistoryEntry[];
  worldArenaRadius?: number;
  worldExpansionTier?: number;
  combatVictories?: number;
}

export type DefenseSystemKind =
  | 'aegis_barrier'
  | 'thorny_spines'
  | 'sonic_disruptor'
  | 'prism_turret'
  | 'quantum_decoy'
  | 'bio_counterpulse';

export interface DefenseSystemEntry {
  id: string;
  kind: DefenseSystemKind;
  title: string;
  name?: string;
  description: string;
  integrity: number; // 0..100
  powerLevel: number;
  power?: number;
  level?: number;
  orbitRadius?: number;
  durability?: number;
  maxDurability?: number;
  primaryHex: string;
  active: boolean;
  createdAt: string;
  createdAtIso?: string;
}

export interface DynamicSkillEntry {
  id: string;
  title: string;
  name?: string;
  description: string;
  category: string;
  energyCost: number;
  effectSummary?: string;
  powerScore?: number;
  tier?: number;
  traitSynergy?: any;
  createdBy?: string;
  unlockedAt: string;
  createdAtIso?: string;
}

export interface DynamicMutationEntry {
  id: string;
  title?: string;
  name?: string;
  description?: string;
  traitKey: TraitKey;
  delta: number;
  reason: string;
  anatomicalPart?: string;
  traitBonus?: number;
  morphologyDeltas?: Partial<MorphologyParams> & Record<string, any>;
  appliedAt: string;
  createdAtIso?: string;
}

export interface ForgedAdaptationResult {
  skill?: DynamicSkillEntry;
  mutation?: DynamicMutationEntry;
  defense?: DefenseSystemEntry;
  defenseSystem?: DefenseSystemEntry;
  narrativeNote?: string;
  supervisorSummary?: string;
  nextTier?: number;
}

export interface GitHubRepoSummary {
  id: number;
  name?: string;
  full_name?: string;
  fullName?: string;
  private: boolean;
  html_url?: string;
  default_branch?: string;
  defaultBranch?: string;
}

export interface GitHubRobotRun {
  id: number;
  name?: string;
  status: string;
  conclusion: string | null;
  html_url?: string;
  headBranch?: string;
  created_at?: string;
}

export interface GitHubSyncStatus {
  synced: boolean;
  configured?: boolean;
  connected?: boolean;
  user?: any;
  commitSha?: string;
  repoFullName?: string;
  message?: string;
}



export interface LocalUserWorkspace {
  version: 'homunculo_archive_v2';
  exportedAt: string;
  profile: UserProfile;
  creature: HomunculusCreature | null;
  experiences: Experience[];
  recycledItems: RecycledWasteEntry[];
  snapshots: EvolutionSnapshot[];
  messages: ConversationMessage[];
  worldNodes: WorldStructureNode[];
  offspring: OffspringEntity[];
  supervisorTasks: SupervisorTask[];
  accessLogs: AccessLog[];
  notifications: NotificationItem[];
  ecosystemState?: EcosystemSupervisorState;
}

