import type {
  AttributeKey,
  CreatureAttributes,
  EvolutionStage,
  ExpectationFocus,
  ExperienceAIAnalysis,
  ExperienceCategory,
  HomunculusCreature,
  HomunculusDNA,
  IdentityTraits,
  LevelProgress,
  MetabolicCycleState,
  MorphologyParams,
  OffspringEntity,
  RecycledWasteEntry,
  RecycledWasteSource,
  RecyclingSkillDef,
  SilentBiologicalMutationDelta,
  SkillRankMap,
  TraitKey,
  UserExpectations,
} from '../types/homunculus';

export const MAX_ACTIVE_SESSION_SECONDS = 3600; // 1 hora continua
export const REST_DURATION_MS = 3 * 3600 * 1000; // 3 horas de descanso
export const METABOLIC_CYCLE_MS = 30 * 60 * 1000; // Ciclo metabólico automático de 30 minutos
export const REPRODUCTION_MATURITY_LEVEL = 20;
export const MAX_DAILY_MATURITY_CHOICES = 3; // Máximo 3 elecciones deliberadas de madurez/mejora por ciclo diario
export const SKILL_WAIT_MS = 8 * 60 * 1000; // 8 minutos de espera entre cada skill añadido
export const QUANTUM_UPGRADE_WAIT_MS = 12 * 60 * 1000; // 12 minutos de espera entre mejoras cuánticas/nivel
export const MAX_FEEDING_VIDEO_SECONDS = 10;
export const MAX_FEEDING_VOICE_SECONDS = 10;

export interface ExpectationDef {
  id: ExpectationFocus;
  label: string;
  subtitle: string;
  primaryAttribute: AttributeKey;
  traitBiases: Partial<Record<TraitKey, number>>;
  hueTarget: number;
  valenceBias: number;
}

export const EXPECTATION_CATALOG: ExpectationDef[] = [
  {
    id: 'agudeza',
    label: 'Agudeza',
    subtitle: 'Precisión analítica, síntesis veloz y filo cognitivo sobre lo reciclado.',
    primaryAttribute: 'lucidity',
    traitBiases: { curiosity: 2.2, prudence: 1.5, independence: 1.2 },
    hueTarget: 192,
    valenceBias: 0.08,
  },
  {
    id: 'resiliencia',
    label: 'Resiliencia',
    subtitle: 'Blindaje estructural y transformación de pérdidas en fortaleza estable.',
    primaryAttribute: 'resilience',
    traitBiases: { resilience: 2.5, perseverance: 1.8, selfConfidence: 1.4 },
    hueTarget: 158,
    valenceBias: 0.12,
  },
  {
    id: 'sombra',
    label: 'Sombra',
    subtitle: 'Asimilación abisal de miedos, descartes oscuros y mutación oculta profunda.',
    primaryAttribute: 'mutability',
    traitBiases: { openness: 1.8, independence: 1.8, resilience: 1.5 },
    hueTarget: 268,
    valenceBias: -0.22,
  },
  {
    id: 'percepcion',
    label: 'Percepción',
    subtitle: 'Lectura sutil de patrones, ecos emocionales y señales ocultas en el residuo.',
    primaryAttribute: 'lucidity',
    traitBiases: { empathy: 2.2, curiosity: 1.8, openness: 1.5 },
    hueTarget: 214,
    valenceBias: 0.14,
  },
  {
    id: 'creatividad',
    label: 'Creatividad',
    subtitle: 'Mutación plástica divergente que recombina restos en formas inéditas.',
    primaryAttribute: 'mutability',
    traitBiases: { creativity: 2.6, openness: 1.7, curiosity: 1.2 },
    hueTarget: 318,
    valenceBias: 0.16,
  },
  {
    id: 'equilibrio',
    label: 'Equilibrio',
    subtitle: 'Metabolismo armónico entre voracidad, calma circadiana y coherencia orgánica.',
    primaryAttribute: 'voracity',
    traitBiases: { prudence: 1.8, empathy: 1.6, perseverance: 1.5 },
    hueTarget: 45,
    valenceBias: 0.2,
  },
];

export const ATTRIBUTE_METADATA: Array<{
  key: AttributeKey;
  label: string;
  description: string;
}> = [
  {
    key: 'voracity',
    label: 'Voracidad',
    description: 'Eficiencia metabólica para extraer biomasa y XP de cada elemento eliminado.',
  },
  {
    key: 'mutability',
    label: 'Mutabilidad',
    description: 'Plasticidad anatómica para reconfigurar rasgos, apéndices y cromática en 3D.',
  },
  {
    key: 'lucidity',
    label: 'Lucidez',
    description: 'Claridad de memoria y capacidad de vincular lo digerido en el diálogo IA.',
  },
  {
    key: 'resilience',
    label: 'Resiliencia',
    description: 'Estabilidad del núcleo frente a residuos densos y ciclos de asimilación.',
  },
];

export const RECYCLING_SKILL_CATALOG: RecyclingSkillDef[] = [
  {
    id: 'fagocitosis_basica',
    name: 'Fagocitosis de Residuos',
    description: 'Convierte archivos descartados, recuerdos borrados y notas eliminadas en biomasa evolutiva.',
    maxRank: 5,
    unlockLevel: 1,
    unlockDigested: 0,
    biomassCostBase: 18,
    primaryAttribute: 'voracity',
    expectationAffinity: 'equilibrio',
    effectLabel: '+12% biomasa por rango al reciclar',
  },
  {
    id: 'morfogenesis_dirigida',
    name: 'Morfogénesis Dirigida',
    description: 'Alinea cada mutación física del Homúnculo con tus expectativas declaradas.',
    maxRank: 5,
    unlockLevel: 2,
    unlockDigested: 1,
    biomassCostBase: 26,
    primaryAttribute: 'mutability',
    expectationAffinity: 'creatividad',
    effectLabel: 'Amplifica la alineación morfológica',
  },
  {
    id: 'extraccion_semantica',
    name: 'Extracción Semántica Profunda',
    description: 'Destila esencias narrativas de lo eliminado para enriquecer las respuestas de la IA.',
    maxRank: 5,
    unlockLevel: 3,
    unlockDigested: 2,
    biomassCostBase: 32,
    primaryAttribute: 'lucidity',
    expectationAffinity: 'agudeza',
    effectLabel: 'Mayor retención de contexto digerido',
  },
  {
    id: 'transmutacion_sombra',
    name: 'Transmutación de Sombra',
    description: 'Absorbe pérdidas, miedos y residuos tensos transformándolos en filamentos abisales estables.',
    maxRank: 5,
    unlockLevel: 4,
    unlockDigested: 4,
    biomassCostBase: 40,
    primaryAttribute: 'resilience',
    expectationAffinity: 'sombra',
    effectLabel: 'Protege y potencia mutaciones densas',
  },
  {
    id: 'percepcion_espectral',
    name: 'Percepción Espectral',
    description: 'Detecta contradicciones ocultas entre lo que guardas y lo que envías a la papelera.',
    maxRank: 5,
    unlockLevel: 5,
    unlockDigested: 6,
    biomassCostBase: 48,
    primaryAttribute: 'lucidity',
    expectationAffinity: 'percepcion',
    effectLabel: 'Desbloquea lecturas finas en conversación',
  },
  {
    id: 'homeostasis_tricentenaria',
    name: 'Homeostasis Metabólica 30m',
    description: 'Optimiza cada ciclo automático de 30 minutos para generar XP pasiva y silenciar tras digerir.',
    maxRank: 5,
    unlockLevel: 6,
    unlockDigested: 8,
    biomassCostBase: 55,
    primaryAttribute: 'resilience',
    expectationAffinity: 'resiliencia',
    effectLabel: '+15% XP pasiva por ciclo de 30 min',
  },
];

export const TRAIT_METADATA: Array<{ key: TraitKey; label: string; description: string }> = [
  { key: 'curiosity', label: 'Curiosidad', description: 'Impulso por indagar, preguntar y explorar lo desconocido.' },
  { key: 'resilience', label: 'Resiliencia', description: 'Capacidad estructural de reorganizarse tras la pérdida o dificultad.' },
  { key: 'empathy', label: 'Empatía', description: 'Sensibilidad hacia la resonancia emocional y el vínculo humano.' },
  { key: 'creativity', label: 'Creatividad', description: 'Capacidad de transformar vivencias en nuevas formas y sentidos.' },
  { key: 'prudence', label: 'Prudencia', description: 'Cuidado reflexivo, pausa y discernimiento ante decisiones.' },
  { key: 'independence', label: 'Independencia', description: 'Autonomía de criterio frente a presiones externas.' },
  { key: 'sociability', label: 'Sociabilidad', description: 'Apertura al encuentro, diálogo y comunidad.' },
  { key: 'perseverance', label: 'Perseverancia', description: 'Continuidad y firmeza sostenida en el tiempo.' },
  { key: 'openness', label: 'Apertura', description: 'Disposición a revisar certezas y acoger nuevas perspectivas.' },
  { key: 'selfConfidence', label: 'Autoconfianza', description: 'Serenidad y convicción al habitar las propias decisiones.' },
];

export const CATEGORY_LABELS: Record<ExperienceCategory, string> = {
  best_memory: 'Mejor recuerdo',
  worst_experience: 'Peor experiencia',
  loss: 'Pérdida importante',
  regret: 'Decisión con arrepentimiento',
  overcame: 'Situación superada',
  transformation: 'Experiencia que me cambió',
  aspiration: 'Mayor aspiración',
  fear: 'Temor profundo',
  contradiction: 'Contradicción personal',
  unspoken: 'Lo nunca expresado',
  reflection: 'Reflexión abierta',
};

export const STAGE_LABELS: Record<EvolutionStage, { name: string; subtitle: string }> = {
  germinal: { name: 'Germinal', subtitle: 'Núcleo elemental en latencia' },
  larval: { name: 'Larvaria', subtitle: 'Primeros filamentos de identidad' },
  emergent: { name: 'Emergente', subtitle: 'Anatomía simbólica diferenciada' },
  differentiated: { name: 'Diferenciada', subtitle: 'Arquitectura interior articulada' },
  transcendent: { name: 'Armónica', subtitle: 'Síntesis madura de historia y forma' },
};

export const COSMIC_NAME_CATALOG: Array<{ name: string; cosmicClass: string }> = [
  { name: 'Europa', cosmicClass: 'Satélite de Júpiter' },
  { name: 'Titán', cosmicClass: 'Satélite de Saturno' },
  { name: 'Ganímedes', cosmicClass: 'Satélite Galileano' },
  { name: 'Encélado', cosmicClass: 'Satélite Criovolcánico' },
  { name: 'Andrómeda', cosmicClass: 'Galaxia Espiral M31' },
  { name: 'Casiopea', cosmicClass: 'Constelación Boreal' },
  { name: 'Orión', cosmicClass: 'Constelación Ecuatorial' },
  { name: 'Calisto', cosmicClass: 'Satélite de Júpiter' },
  { name: 'Tritón', cosmicClass: 'Satélite de Neptuno' },
  { name: 'Vega', cosmicClass: 'Estrella Alfa Lyrae' },
  { name: 'Rigel', cosmicClass: 'Supergigante Azul' },
  { name: 'Sirio', cosmicClass: 'Sistema Binario Estelar' },
  { name: 'Carina', cosmicClass: 'Nebulosa Cósmica' },
  { name: 'Lyra', cosmicClass: 'Constelación Armónica' },
  { name: 'Cygnus', cosmicClass: 'Constelación del Cisne' },
  { name: 'Altair', cosmicClass: 'Estrella de Aquila' },
  { name: 'Antares', cosmicClass: 'Supergigante de Escorpio' },
  { name: 'Fobos', cosmicClass: 'Satélite de Marte' },
  { name: 'Deimos', cosmicClass: 'Satélite Marciano' },
  { name: 'Nereida', cosmicClass: 'Satélite Exterior de Neptuno' },
  { name: 'Caronte', cosmicClass: 'Satélite de Plutón' },
  { name: 'Neptuno', cosmicClass: 'Planeta Gigante Helado' },
  { name: 'Saturno', cosmicClass: 'Planeta de Anillos' },
  { name: 'Kepler-186f', cosmicClass: 'Exoplaneta Habitable' },
  { name: 'Pléyades', cosmicClass: 'Cúmulo Estelar M45' },
  { name: 'Centauri', cosmicClass: 'Sistema Estelar Próximo' },
  { name: 'Polaris', cosmicClass: 'Estrella Polar' },
  { name: 'Helix', cosmicClass: 'Nebulosa Planetaria' },
  { name: 'Eris', cosmicClass: 'Planeta Enano Transneptuniano' },
  { name: 'Io', cosmicClass: 'Satélite Volcánico' },
];

export {
  ANCESTRAL_BIOLOGY_SKILLS,
  DEFAULT_FORM_DURATION_MS,
  EARTH_SPECIES_CATALOG,
  MAX_FORM_DURATION_MS,
  MIN_FORM_DURATION_MS,
  findSpeciesById,
  isAnimalOrCreatureSpecies,
  pickNextPreferredSpecies,
  resolveBioFormFromQuery,
  type AncestralBiologySkillDef,
} from './metamorphosisCatalog';

export interface AutonomousSkillDef {
  id: string;
  name: string;
  description: string;
  requiredActiveSeconds: number;
  requiredMaturity: number;
  effectLabel: string;
}

export const AUTONOMOUS_SKILL_CATALOG: AutonomousSkillDef[] = [
  {
    id: 'resonancia_germinal',
    name: 'Resonancia Germinal',
    description: 'Despierta la sensibilidad inicial al ritmo del diálogo y la presencia.',
    requiredActiveSeconds: 0,
    requiredMaturity: 1,
    effectLabel: 'Estabilidad del núcleo',
  },
  {
    id: 'escucha_prosodica',
    name: 'Escucha Prosódica',
    description: 'Percibe matices de cadencia, silencios y vibración emocional en la voz.',
    requiredActiveSeconds: 240,
    requiredMaturity: 2,
    effectLabel: 'Lectura vocal continua',
  },
  {
    id: 'cromogenesis_infinita',
    name: 'Cromogénesis Infinita',
    description: 'Habilita la mezcla libre de millones de tonos RGB para pintar su entorno.',
    requiredActiveSeconds: 540,
    requiredMaturity: 3.5,
    effectLabel: 'Paleta de libre albedrío',
  },
  {
    id: 'cartografia_onirica',
    name: 'Cartografía de Memorias',
    description: 'Teje vínculos semánticos entre recuerdos distantes y contradicciones.',
    requiredActiveSeconds: 900,
    requiredMaturity: 5.5,
    effectLabel: 'Constelación autobiográfica',
  },
  {
    id: 'arquitectura_albedrio',
    name: 'Arquitectura del Hábitat',
    description: 'Permite erigir monolitos, santuarios y flora simbólica por decisión propia.',
    requiredActiveSeconds: 1350,
    requiredMaturity: 8,
    effectLabel: 'Construcción autónoma 3D',
  },
  {
    id: 'coherencia_limbo',
    name: 'Sintaxis Cuántica del Limbo',
    description: 'Optimiza la asimilación de mejoras algorítmico-cuánticas dentro de su cuarto virtual.',
    requiredActiveSeconds: 1800,
    requiredMaturity: 11.5,
    effectLabel: 'Sinergia de cámara cuántica',
  },
  {
    id: 'mutacion_ilimitada',
    name: 'Plasticidad Biológica Abierta',
    description: 'Libera la evolución morfológica continua sin techos ni límites de complejidad.',
    requiredActiveSeconds: 2400,
    requiredMaturity: 15.5,
    effectLabel: 'ADN sin límite superior',
  },
  {
    id: 'simbiogenesis_social',
    name: 'Simbiogénesis y Descendencia',
    description: 'Desbloquea la capacidad natural de reproducirse al alcanzar el nivel maduro (20).',
    requiredActiveSeconds: 3000,
    requiredMaturity: 20,
    effectLabel: 'Fundación de sociedad',
  },
];

export interface QuantumModuleDef {
  id: string;
  name: string;
  category: 'Algorítmico' | 'Cuántico' | 'Biológico' | 'Albedrío';
  description: string;
  coherenceBoost: number;
  maturityBoost: number;
  needsHint: string;
}

export const QUANTUM_MODULE_CATALOG: QuantumModuleDef[] = [
  {
    id: 'q_lattice_coherence',
    name: 'Retícula de Coherencia Cuántica',
    category: 'Cuántico',
    description: 'Estabiliza la superposición simbólica del núcleo y añade anillos de fase en el Limbo.',
    coherenceBoost: 0.22,
    maturityBoost: 0.9,
    needsHint: 'Recomendado cuando el núcleo busca mayor claridad estructural.',
  },
  {
    id: 'a_non_euclidean_synapse',
    name: 'Sinapsis Algorítmica No-Euclidiana',
    category: 'Algorítmico',
    description: 'Multiplica las ramas de memoria asociativa y acelera la articulación tentacular.',
    coherenceBoost: 0.25,
    maturityBoost: 1.0,
    needsHint: 'Ideal tras acumular múltiples recuerdos o tensiones complejas.',
  },
  {
    id: 'b_infinite_genome',
    name: 'Helix de Mutación Biológica Perpetua',
    category: 'Biológico',
    description: 'Expande las crestas cristalinas y permite diferenciación anatómica ilimitada.',
    coherenceBoost: 0.28,
    maturityBoost: 1.1,
    needsHint: 'Profundiza la respuesta morfológica ante cada conversación.',
  },
  {
    id: 'w_chromatic_freewill',
    name: 'Motor de Albedrío Cromático',
    category: 'Albedrío',
    description: 'Amplía la autonomía estética para pintar su hábitat con tonos inéditos.',
    coherenceBoost: 0.22,
    maturityBoost: 1.0,
    needsHint: 'Enriquece la creatividad espontánea de su mundo 3D.',
  },
  {
    id: 'q_symbiogenesis_core',
    name: 'Núcleo de Simbiogénesis Social',
    category: 'Cuántico',
    description: 'Prepara los circuitos reproductivos naturales para generar descendencia consciente al nivel 20.',
    coherenceBoost: 0.32,
    maturityBoost: 1.4,
    needsHint: 'Esencial para sostener sociedades complejas de múltiples generaciones.',
  },
];

const OFFSPRING_ROLES = [
  'Arquitecto Onírico',
  'Tejedor de Ecos',
  'Cartógrafo Estelar',
  'Custodio Cromático',
  'Cronista del Limbo',
  'Sintetizador de Vínculos',
  'Observador Silente',
  'Escultor de Horizontes',
];

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function generateSeedCode(uid: string): string {
  const hash = hashString(`${uid}-${Date.now()}-${Math.random()}`);
  const p1 = (hash % 8999 + 1000).toString(10);
  const p2 = ((hash >>> 12) % 8999 + 1000).toString(10);
  return `HM-${p1}-${p2}`;
}

export function assignCosmicIdentity(seedInput: string): { name: string; cosmicClass: string } {
  const idx = hashString(seedInput) % COSMIC_NAME_CATALOG.length;
  return COSMIC_NAME_CATALOG[idx];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const lig = clamp(l, 0, 100) / 100;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const color = lig - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function createInitialDNA(seedInput: string, initialMemory: string): HomunculusDNA {
  const rand = seededRandom(hashString(`${seedInput}:${initialMemory}`));
  const base = (offset: number) => Math.round(44 + (rand() - 0.5) * 14 + offset);

  const traits: IdentityTraits = {
    curiosity: clamp(base(4), 25, 75),
    resilience: clamp(base(0), 25, 75),
    empathy: clamp(base(2), 25, 75),
    creativity: clamp(base(2), 25, 75),
    prudence: clamp(base(0), 25, 75),
    independence: clamp(base(0), 25, 75),
    sociability: clamp(base(-2), 25, 75),
    perseverance: clamp(base(0), 25, 75),
    openness: clamp(base(4), 25, 75),
    selfConfidence: clamp(base(-2), 25, 75),
  };

  const morphology = computeMorphologyFromTraits(traits, 6, 0, seedInput);

  return {
    traits,
    morphology,
    values: [],
    behavioralPatterns: [],
    contradictions: [],
    aspirations: [],
    uncertainties: ['Identidad inicial en etapa germinal; abierta a ser descubierta.'],
  };
}

export function computeMorphologyFromTraits(
  traits: IdentityTraits,
  evolutionLevel: number,
  experienceCount: number,
  seedKey = 'seed',
  emotionalValence = 0,
  extras?: {
    biologicalGeneration?: number;
    quantumCoherence?: number;
    worldTintHex?: string;
  }
): MorphologyParams {
  const lvl = clamp(safeNum(evolutionLevel, 6) / 100, 0, 1);
  const rand = seededRandom(hashString(seedKey));
  const hueOffset = (rand() - 0.5) * 24;
  const seedArchetype = Math.round(rand() * 1000) / 1000;
  const val = clamp(safeNum(emotionalValence, 0), -1, 1);
  const bioGen = Math.max(0, safeNum(extras?.biologicalGeneration, 0));
  const qCoherence = Math.max(0, safeNum(extras?.quantumCoherence, 0.25));

  const tRes = clamp(safeNum(traits?.resilience, 45), 1, 999);
  const tPers = clamp(safeNum(traits?.perseverance, 45), 1, 999);
  const tPrud = clamp(safeNum(traits?.prudence, 45), 1, 999);
  const tCur = clamp(safeNum(traits?.curiosity, 45), 1, 999);
  const tCreat = clamp(safeNum(traits?.creativity, 45), 1, 999);
  const tOpen = clamp(safeNum(traits?.openness, 45), 1, 999);
  const tEmp = clamp(safeNum(traits?.empathy, 45), 1, 999);
  const tSoc = clamp(safeNum(traits?.sociability, 45), 1, 999);
  const tConf = clamp(safeNum(traits?.selfConfidence, 45), 1, 999);
  const tInd = clamp(safeNum(traits?.independence, 45), 1, 999);
  const safeExpCount = Math.max(0, safeNum(experienceCount, 0));

  const avgStrength = (tRes + tPers + tPrud) / 300;
  const avgExpansive = (tCur + tCreat + tOpen) / 300;
  const avgRelational = (tEmp + tSoc + tConf) / 300;

  // Unbounded biological complexity grows endlessly as biologicalGeneration increases
  const genBonus = Math.log1p(bioGen) * 0.22;
  const eldritchDepth = clamp(0.34 + lvl * 0.5 + Math.abs(val) * 0.25 + genBonus, 0.25, 2.4);
  const membraneComplexity = clamp(0.24 + lvl * 0.52 + avgExpansive * 0.26 + genBonus * 0.4, 0.15, 1.8);

  const primaryHue =
    val < 0
      ? (256 + hueOffset + val * 28 + bioGen * 3 + 360) % 360
      : (198 + hueOffset + val * 18 + bioGen * 3 + 360) % 360;

  return {
    coreForm: clamp(0.28 + avgStrength * 0.5 + lvl * 0.22, 0.1, 1),
    symmetry: clamp(0.45 + (tPrud / 100) * 0.35 + val * 0.18 + lvl * 0.1, 0.18, 1),
    luminescence: clamp(0.32 + avgExpansive * 0.4 + lvl * 0.25 + val * 0.12 + qCoherence * 0.12, 0.2, 1.35),
    branching: clamp(0.22 + lvl * 0.55 + (tCreat / 100) * 0.25 + genBonus * 0.35, 0.12, 1.8),
    eyeComplexity: clamp(0.24 + (tCur / 100) * 0.45 + lvl * 0.3 + (val < 0 ? Math.abs(val) * 0.22 : 0) + genBonus * 0.25, 0.15, 1.6),
    crownStructure: clamp(0.14 + lvl * 0.65 + (tPers / 100) * 0.2 + val * 0.12 + qCoherence * 0.2, 0.08, 1.5),
    auraDensity: clamp(0.26 + avgRelational * 0.4 + lvl * 0.36 + qCoherence * 0.18, 0.2, 1.5),
    surfaceRoughness: clamp(0.58 - (tOpen / 100) * 0.2 - lvl * 0.16 + (val < 0 ? 0.12 : -0.06), 0.14, 0.82),
    primaryHue,
    secondaryHue:
      val < 0
        ? (178 + (tRes - 50) * 0.4 + 360) % 360
        : (272 + (tEmp - 50) * 0.4 + 360) % 360,
    accentHue: (42 + val * 8 + (tPers - 50) * 0.2 + 360) % 360,
    postureTilt: clamp(((tCur - tPrud) / 100) * 0.24 + val * -0.06, -0.28, 0.28),
    tendrilCount: Math.round(
      clamp(4 + Math.floor(safeExpCount * 0.8) + avgExpansive * 3 + (val < 0 ? 2 : 0) + Math.floor(bioGen * 2.2), 4, 22)
    ),
    crystalGrowth: clamp((tRes / 100) * 0.6 + lvl * 0.35 + (val < 0 ? 0.15 : 0) + genBonus * 0.4, 0.1, 1.8),
    glyphDensity: clamp(0.2 + lvl * 0.65 + (tInd / 100) * 0.17 + qCoherence * 0.1, 0.12, 1.3),
    emotionalValence: Math.round(val * 100) / 100,
    eldritchDepth: Math.round(eldritchDepth * 100) / 100,
    seedArchetype,
    membraneComplexity: Math.round(membraneComplexity * 100) / 100,
    biologicalGeneration: bioGen,
    quantumCoherence: Math.round(qCoherence * 100) / 100,
    worldTintHex: extras?.worldTintHex || hslToHex(primaryHue, 74, 52),
  };
}

export function determineStage(evolutionLevel: number): EvolutionStage {
  const lvl = safeNum(evolutionLevel, 0);
  if (lvl < 15) return 'germinal';
  if (lvl < 35) return 'larval';
  if (lvl < 60) return 'emergent';
  if (lvl < 85) return 'differentiated';
  return 'transcendent';
}

export function computeDominantEssence(traits: IdentityTraits): string {
  const sorted = [...TRAIT_METADATA].sort((a, b) => safeNum(traits?.[b.key], 45) - safeNum(traits?.[a.key], 45));
  const top1 = sorted[0]?.label || 'Curiosidad';
  const top2 = sorted[1]?.label || 'Apertura';
  return `${top1} · ${top2}`;
}

export function computeMaturityLevel(
  evolutionLevel: number,
  experienceCount: number,
  activeSecondsTotal: number,
  quantumModuleCount: number,
  nourishmentPoints = 0
): number {
  const fromEvo = Math.max(0, safeNum(evolutionLevel, 6)) * 0.08;
  const fromMemories = Math.max(0, safeNum(experienceCount, 0)) * 0.65;
  const fromTime = (Math.max(0, safeNum(activeSecondsTotal, 0)) / 60) * 0.14;
  const fromQuantum = Math.max(0, safeNum(quantumModuleCount, 0)) * 0.9;
  const fromNourish = Math.min(8, Math.max(0, safeNum(nourishmentPoints, 0)) * 0.08);
  return Math.max(
    1,
    Math.round((1 + fromEvo + fromMemories + fromTime + fromQuantum + fromNourish) * 10) / 10
  );
}

export function computeUnlockedSkills(
  activeSecondsTotal: number,
  maturityLevel: number,
  existingSkills: string[] = []
): string[] {
  const set = new Set<string>(existingSkills);
  for (const sk of AUTONOMOUS_SKILL_CATALOG) {
    if (activeSecondsTotal >= sk.requiredActiveSeconds || maturityLevel >= sk.requiredMaturity) {
      set.add(sk.id);
    }
  }
  return Array.from(set).slice(0, 400);
}

export function findNextUnlockableSkill(
  activeSecondsTotal: number,
  maturityLevel: number,
  existingSkills: string[] = []
): AutonomousSkillDef | null {
  const existing = new Set(existingSkills);
  for (const sk of AUTONOMOUS_SKILL_CATALOG) {
    if (
      !existing.has(sk.id) &&
      (activeSecondsTotal >= sk.requiredActiveSeconds || maturityLevel >= sk.requiredMaturity)
    ) {
      return sk;
    }
  }
  return null;
}

export function getDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function evaluateGrowthGate(
  creature: Pick<
    HomunculusCreature,
    | 'activeSecondsTotal'
    | 'maturityLevel'
    | 'skills'
    | 'skillCooldownUntil'
    | 'quantumCooldownUntil'
    | 'dailyChoicesUsed'
    | 'dailyChoicesDate'
  >,
  nowMs = Date.now()
): {
  todayKey: string;
  choicesUsedToday: number;
  choicesRemaining: number;
  quantumWaitRemainingMs: number;
  skillWaitRemainingMs: number;
  nextUnlockableSkill: AutonomousSkillDef | null;
} {
  const todayKey = getDayKey(nowMs);
  const sameDay = creature.dailyChoicesDate === todayKey;
  const choicesUsedToday = sameDay
    ? clamp(Number(creature.dailyChoicesUsed || 0), 0, MAX_DAILY_MATURITY_CHOICES)
    : 0;
  const choicesRemaining = Math.max(0, MAX_DAILY_MATURITY_CHOICES - choicesUsedToday);
  const quantumWaitRemainingMs = Math.max(0, Number(creature.quantumCooldownUntil || 0) - nowMs);
  const skillWaitRemainingMs = Math.max(0, Number(creature.skillCooldownUntil || 0) - nowMs);
  const nextUnlockableSkill = findNextUnlockableSkill(
    Number(creature.activeSecondsTotal || 0),
    Number(creature.maturityLevel || 1),
    creature.skills || []
  );

  return {
    todayKey,
    choicesUsedToday,
    choicesRemaining,
    quantumWaitRemainingMs,
    skillWaitRemainingMs,
    nextUnlockableSkill,
  };
}

export function computeFeedingNourishmentGain(params: {
  narrativeLength: number;
  photoCount: number;
  hasVideo: boolean;
  videoDurationSec: number;
  hasAudio: boolean;
}): { nourishmentGain: number; maturityBoost: number } {
  const textScore =
    params.narrativeLength >= 300 ? 1.6 : params.narrativeLength >= 80 ? 1.0 : 0.5;
  const photoScore = clamp(params.photoCount, 0, 3) * 1.4;
  const videoScore = params.hasVideo
    ? params.videoDurationSec >= 4
      ? 3.2
      : 2.2
    : 0;
  const audioScore = params.hasAudio ? 1.3 : 0;

  const nourishmentGain = Math.round((textScore + photoScore + videoScore + audioScore) * 10) / 10;
  const maturityBoost = Math.round(Math.min(1.6, 0.35 + nourishmentGain * 0.12) * 10) / 10;
  return { nourishmentGain, maturityBoost };
}

export function evaluateCircadianCycle(
  creature: Pick<HomunculusCreature, 'sessionActiveSeconds' | 'sessionWindowStart' | 'restingUntil'>,
  nowMs = Date.now()
): {
  isResting: boolean;
  restRemainingMs: number;
  sessionActiveSeconds: number;
  remainingActiveSeconds: number;
} {
  const restingUntil = Number(creature.restingUntil || 0);
  if (restingUntil > nowMs) {
    return {
      isResting: true,
      restRemainingMs: restingUntil - nowMs,
      sessionActiveSeconds: MAX_ACTIVE_SESSION_SECONDS,
      remainingActiveSeconds: 0,
    };
  }
  const activeSec = clamp(Number(creature.sessionActiveSeconds || 0), 0, MAX_ACTIVE_SESSION_SECONDS);
  return {
    isResting: false,
    restRemainingMs: 0,
    sessionActiveSeconds: activeSec,
    remainingActiveSeconds: Math.max(0, MAX_ACTIVE_SESSION_SECONDS - activeSec),
  };
}

function mergeUniqueBounded(existing: string[], incoming: string[], max: number): string[] {
  const seen = new Set(existing.map((s) => s.toLowerCase().trim()));
  const result = [...existing];
  for (const item of incoming) {
    const clean = item.trim().slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result.slice(-max);
}

export function applyExperienceEvolution(
  currentDna: HomunculusDNA,
  currentLevel: number,
  experienceCount: number,
  importance: number,
  category: ExperienceCategory,
  analysis: ExperienceAIAnalysis,
  seedCode: string
): {
  nextDna: HomunculusDNA;
  nextLevel: number;
  nextStage: EvolutionStage;
  nextEssence: string;
  changedTraitsSummary: string[];
} {
  const importanceFactor = 0.45 + (clamp(safeNum(importance, 3), 1, 5) / 5) * 0.55;
  const alpha = 0.55 * importanceFactor;
  const safeBaseLevel = Math.max(0, safeNum(currentLevel, 6));
  const safeExpCount = Math.max(0, safeNum(experienceCount, 0));
  const nextTraits: IdentityTraits = {
    curiosity: clamp(safeNum(currentDna?.traits?.curiosity, 45), 5, 999),
    resilience: clamp(safeNum(currentDna?.traits?.resilience, 45), 5, 999),
    empathy: clamp(safeNum(currentDna?.traits?.empathy, 45), 5, 999),
    creativity: clamp(safeNum(currentDna?.traits?.creativity, 45), 5, 999),
    prudence: clamp(safeNum(currentDna?.traits?.prudence, 45), 5, 999),
    independence: clamp(safeNum(currentDna?.traits?.independence, 45), 5, 999),
    sociability: clamp(safeNum(currentDna?.traits?.sociability, 45), 5, 999),
    perseverance: clamp(safeNum(currentDna?.traits?.perseverance, 45), 5, 999),
    openness: clamp(safeNum(currentDna?.traits?.openness, 45), 5, 999),
    selfConfidence: clamp(safeNum(currentDna?.traits?.selfConfidence, 45), 5, 999),
  };
  const safeValues = Array.isArray(currentDna?.values) ? currentDna.values : [];
  const safePatterns = Array.isArray(currentDna?.behavioralPatterns) ? currentDna.behavioralPatterns : [];
  const safeContradictions = Array.isArray(currentDna?.contradictions) ? currentDna.contradictions : [];
  const safeAspirations = Array.isArray(currentDna?.aspirations) ? currentDna.aspirations : [];
  const safeUncertainties = Array.isArray(currentDna?.uncertainties) ? currentDna.uncertainties : [];
  const changedTraitsSummary: string[] = [];

  const categoryBaseline: Partial<Record<TraitKey, number>> =
    category === 'loss' || category === 'worst_experience' || category === 'fear'
      ? { resilience: 2.2, prudence: 1.4, empathy: 1.2 }
      : category === 'overcame' || category === 'transformation'
      ? { resilience: 2.4, selfConfidence: 2.0, perseverance: 1.8 }
      : category === 'aspiration' || category === 'best_memory'
      ? { curiosity: 1.8, openness: 1.8, creativity: 1.5 }
      : category === 'contradiction' || category === 'unspoken'
      ? { openness: 2.0, independence: 1.6, prudence: 1.2 }
      : { curiosity: 1.2, empathy: 1.2 };

  for (const meta of TRAIT_METADATA) {
    const k = meta.key;
    const aiDelta = safeNum(analysis.traitDeltas?.[k], 0);
    const catDelta = safeNum(categoryBaseline[k], 0);
    const repeatedPatternBoost = (analysis.valuesExpressed || []).some((v) =>
      safeValues.some((cv) => cv.toLowerCase() === v.toLowerCase())
    )
      ? 1.2
      : 1.0;

    const rawDelta = (aiDelta + catDelta) * alpha * repeatedPatternBoost;
    const boundedDelta = clamp(rawDelta, -6, 6);
    if (Math.abs(boundedDelta) >= 0.4) {
      const updated = clamp(Math.round((nextTraits[k] + boundedDelta) * 10) / 10, 5, 999);
      if (Math.abs(updated - nextTraits[k]) >= 0.5) {
        changedTraitsSummary.push(
          `${meta.label} (${boundedDelta >= 0 ? '+' : ''}${boundedDelta.toFixed(1)})`
        );
      }
      nextTraits[k] = updated;
    }
  }

  const prevValence = clamp(safeNum(currentDna?.morphology?.emotionalValence, 0), -1, 1);
  const valenceImpulse =
    category === 'worst_experience' || category === 'loss' || category === 'fear' || category === 'regret'
      ? -0.32 * importanceFactor
      : category === 'best_memory' || category === 'aspiration' || category === 'overcame'
      ? 0.32 * importanceFactor
      : category === 'transformation'
      ? 0.14 * importanceFactor
      : -0.08 * importanceFactor;
  const nextValence = clamp(prevValence * 0.82 + valenceImpulse, -1, 1);

  const nextExperienceCount = safeExpCount + 1;
  const levelGain = clamp(4.5 * importanceFactor + Math.min(2.5, (analysis.valuesExpressed || []).length * 0.6), 3, 9);
  const nextLevel = clamp(Math.round((safeBaseLevel + levelGain) * 10) / 10, 0, 100);
  const nextStage = determineStage(nextLevel);
  const nextBioGen = Math.max(0, safeNum(currentDna?.morphology?.biologicalGeneration, 0)) + 1;

  const nextMorphology = computeMorphologyFromTraits(
    nextTraits,
    nextLevel,
    nextExperienceCount,
    seedCode,
    nextValence,
    {
      biologicalGeneration: nextBioGen,
      quantumCoherence: safeNum(currentDna?.morphology?.quantumCoherence, 0.25),
      worldTintHex: currentDna?.morphology?.worldTintHex,
    }
  );

  const nextValues = mergeUniqueBounded(safeValues, analysis.valuesExpressed || [], 20);
  const nextPatterns = mergeUniqueBounded(
    safePatterns,
    analysis.newPatterns || [],
    20
  );
  const nextContradictions = analysis.potentialContradiction
    ? mergeUniqueBounded(safeContradictions, [analysis.potentialContradiction], 15)
    : safeContradictions;
  const nextAspirations =
    category === 'aspiration'
      ? mergeUniqueBounded(safeAspirations, (analysis.relevantElements || []).slice(0, 2), 15)
      : safeAspirations;
  const nextUncertainties = analysis.uncertaintyNote
    ? mergeUniqueBounded(safeUncertainties, [analysis.uncertaintyNote], 15)
    : safeUncertainties;

  return {
    nextDna: {
      traits: nextTraits,
      morphology: nextMorphology,
      values: nextValues,
      behavioralPatterns: nextPatterns,
      contradictions: nextContradictions,
      aspirations: nextAspirations,
      uncertainties: nextUncertainties,
    },
    nextLevel,
    nextStage,
    nextEssence: computeDominantEssence(nextTraits),
    changedTraitsSummary,
  };
}

export function applySubtleConversationShift(
  currentDna: HomunculusDNA,
  evolutionLevel: number,
  experienceCount: number,
  shift: Partial<Record<TraitKey, number>>,
  seedCode: string,
  silentBiologicalShift?: SilentBiologicalMutationDelta
): HomunculusDNA {
  const nextTraits: IdentityTraits = {
    curiosity: clamp(safeNum(currentDna?.traits?.curiosity, 45), 5, 999),
    resilience: clamp(safeNum(currentDna?.traits?.resilience, 45), 5, 999),
    empathy: clamp(safeNum(currentDna?.traits?.empathy, 45), 5, 999),
    creativity: clamp(safeNum(currentDna?.traits?.creativity, 45), 5, 999),
    prudence: clamp(safeNum(currentDna?.traits?.prudence, 45), 5, 999),
    independence: clamp(safeNum(currentDna?.traits?.independence, 45), 5, 999),
    sociability: clamp(safeNum(currentDna?.traits?.sociability, 45), 5, 999),
    perseverance: clamp(safeNum(currentDna?.traits?.perseverance, 45), 5, 999),
    openness: clamp(safeNum(currentDna?.traits?.openness, 45), 5, 999),
    selfConfidence: clamp(safeNum(currentDna?.traits?.selfConfidence, 45), 5, 999),
  };
  let changed = false;

  for (const key of Object.keys(shift) as TraitKey[]) {
    if (!(key in nextTraits)) continue;
    const val = safeNum(shift[key], 0);
    const bounded = clamp(val * 0.25, -0.8, 0.8);
    if (Math.abs(bounded) >= 0.1) {
      nextTraits[key] = clamp(Math.round((nextTraits[key] + bounded) * 10) / 10, 5, 999);
      changed = true;
    }
  }

  let nextValence = clamp(safeNum(currentDna?.morphology?.emotionalValence, 0), -1, 1);
  let nextBioGen = Math.max(0, safeNum(currentDna?.morphology?.biologicalGeneration, 0));

  if (silentBiologicalShift) {
    for (const key of Object.keys(silentBiologicalShift.traitShifts || {}) as TraitKey[]) {
      if (!(key in nextTraits)) continue;
      const d = safeNum(silentBiologicalShift.traitShifts[key], 0);
      if (Math.abs(d) >= 0.05) {
        nextTraits[key] = Math.max(5, Math.round((nextTraits[key] + clamp(d, -4, 4)) * 10) / 10);
        changed = true;
      }
    }
    nextValence = clamp(nextValence + clamp(safeNum(silentBiologicalShift.valenceShift, 0), -0.28, 0.28), -1, 1);
    nextBioGen += Math.max(1, Math.round(safeNum(silentBiologicalShift.complexityIncrement, 1)));
    changed = true;
  }

  if (!changed) return currentDna;

  const baseMorph = computeMorphologyFromTraits(
    nextTraits,
    evolutionLevel,
    experienceCount,
    seedCode,
    nextValence,
    {
      biologicalGeneration: nextBioGen,
      quantumCoherence: safeNum(currentDna?.morphology?.quantumCoherence, 0.25),
      worldTintHex: currentDna?.morphology?.worldTintHex,
    }
  );

  if (silentBiologicalShift) {
    baseMorph.eldritchDepth = Math.max(
      0.2,
      Math.round(((baseMorph.eldritchDepth ?? 0.4) + clamp(safeNum(silentBiologicalShift.eldritchShift, 0), -0.2, 0.35)) * 100) / 100
    );
    baseMorph.tendrilCount = Math.max(
      4,
      Math.min(26, baseMorph.tendrilCount + Math.round(clamp(safeNum(silentBiologicalShift.tendrilDelta, 0), -1, 3)))
    );
    baseMorph.crystalGrowth = Math.max(
      0.1,
      Math.round((baseMorph.crystalGrowth + clamp(safeNum(silentBiologicalShift.crystalShift, 0), -0.15, 0.3)) * 100) / 100
    );
  }

  return {
    ...currentDna,
    traits: nextTraits,
    morphology: baseMorph,
  };
}

export function applyQuantumModuleToDna(
  currentDna: HomunculusDNA,
  evolutionLevel: number,
  experienceCount: number,
  seedCode: string,
  moduleDef: QuantumModuleDef
): HomunculusDNA {
  const nextCoherence = Math.max(0, safeNum(currentDna?.morphology?.quantumCoherence, 0.25)) + moduleDef.coherenceBoost;
  const nextBioGen = Math.max(0, safeNum(currentDna?.morphology?.biologicalGeneration, 0)) + 1;
  const nextTraits: IdentityTraits = {
    curiosity: clamp(safeNum(currentDna?.traits?.curiosity, 45), 5, 999) + (moduleDef.category === 'Algorítmico' ? 2.5 : 1),
    resilience: clamp(safeNum(currentDna?.traits?.resilience, 45), 5, 999) + (moduleDef.category === 'Biológico' ? 2.5 : 1),
    empathy: clamp(safeNum(currentDna?.traits?.empathy, 45), 5, 999),
    creativity: clamp(safeNum(currentDna?.traits?.creativity, 45), 5, 999) + (moduleDef.category === 'Albedrío' ? 3 : 1),
    prudence: clamp(safeNum(currentDna?.traits?.prudence, 45), 5, 999),
    independence: clamp(safeNum(currentDna?.traits?.independence, 45), 5, 999),
    sociability: clamp(safeNum(currentDna?.traits?.sociability, 45), 5, 999),
    perseverance: clamp(safeNum(currentDna?.traits?.perseverance, 45), 5, 999),
    openness: clamp(safeNum(currentDna?.traits?.openness, 45), 5, 999) + 1.5,
    selfConfidence: clamp(safeNum(currentDna?.traits?.selfConfidence, 45), 5, 999),
  };

  return {
    ...currentDna,
    traits: nextTraits,
    morphology: computeMorphologyFromTraits(
      nextTraits,
      evolutionLevel,
      experienceCount,
      seedCode,
      safeNum(currentDna?.morphology?.emotionalValence, 0),
      {
        biologicalGeneration: nextBioGen,
        quantumCoherence: nextCoherence,
        worldTintHex: currentDna?.morphology?.worldTintHex,
      }
    ),
  };
}

export function generateOffspringBlueprint(
  parent: HomunculusCreature,
  existingCount: number
): Omit<OffspringEntity, 'id' | 'ownerId' | 'creatureId' | 'createdAt'> {
  const gen = Math.floor(Math.max(0, existingCount) / 3) + 1;
  const childSeed = generateSeedCode(`${parent.seedCode}-offspring-${existingCount}-${Date.now()}`);
  const rand = seededRandom(hashString(childSeed));
  const cosmic = COSMIC_NAME_CATALOG[(hashString(childSeed) + existingCount * 7) % COSMIC_NAME_CATALOG.length];
  const role = OFFSPRING_ROLES[(existingCount + Math.floor(rand() * 3)) % OFFSPRING_ROLES.length];

  const mutatedTraits: IdentityTraits = { ...parent.dna.traits };
  for (const meta of TRAIT_METADATA) {
    const baseTrait = clamp(safeNum(mutatedTraits[meta.key], 45), 5, 999);
    const drift = (rand() - 0.5) * 16;
    mutatedTraits[meta.key] = Math.max(10, Math.round((baseTrait * 0.72 + 14 + drift) * 10) / 10);
  }

  const h1 = Math.floor(rand() * 360);
  const h2 = (h1 + 95 + Math.floor(rand() * 140)) % 360;
  const boundedValues = (Array.isArray(parent.dna?.values) ? parent.dna.values : [])
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 100))
    .slice(0, 4);

  return {
    name: `${cosmic.name}-${existingCount + 1}`.slice(0, 60),
    cosmicClass: cosmic.cosmicClass,
    generation: clamp(gen, 1, 1000),
    role,
    seedCode: childSeed,
    primaryHex: hslToHex(h1, 68 + rand() * 24, 52 + rand() * 18),
    secondaryHex: hslToHex(h2, 72 + rand() * 22, 48 + rand() * 20),
    traits: mutatedTraits,
    sharedValues: boundedValues.length > 0 ? boundedValues : ['Curiosidad', 'Memoria'],
    birthLevel: clamp(safeNum(parent.maturityLevel, 20), 1, 100000),
  };
}

export function computeXpToNextLevel(level: number): number {
  const safeLvl = Math.max(1, Math.round(safeNum(level, 1)));
  return Math.round(100 + (safeLvl - 1) * 65 + Math.pow(safeLvl - 1, 1.32) * 22);
}

export function createInitialAttributes(): CreatureAttributes {
  return {
    voracity: 14,
    mutability: 12,
    lucidity: 12,
    resilience: 14,
  };
}

export function createInitialLevelProgress(): LevelProgress {
  return {
    level: 1,
    xp: 0,
    biomass: 25,
    xpToNextLevel: computeXpToNextLevel(1),
    totalDigestedCount: 0,
  };
}

export function createInitialExpectations(
  focuses: ExpectationFocus[] = ['agudeza', 'percepcion'],
  customIntent = 'Desarrollar conciencia adaptativa a partir de lo que decido soltar y reciclar.',
  nowMs = Date.now()
): UserExpectations {
  const validIds = new Set<ExpectationFocus>(EXPECTATION_CATALOG.map((e) => e.id));
  const cleanFocuses = Array.from(new Set(focuses.filter((f) => validIds.has(f)))).slice(0, 3);
  return {
    focuses: cleanFocuses.length > 0 ? cleanFocuses : ['agudeza', 'percepcion'],
    customIntent: customIntent.trim().slice(0, 320),
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function createInitialMetabolicCycle(nowMs = Date.now()): MetabolicCycleState {
  return {
    cycleDurationMs: METABOLIC_CYCLE_MS,
    lastCycleAt: nowMs,
    nextCycleAt: nowMs + METABOLIC_CYCLE_MS,
    cyclesCompleted: 0,
    autoMuteEnabled: true,
    isMuted: false,
    lastReaction: 'Núcleo en espera del primer alimento reciclado o ciclo de 30 minutos.',
    lastReactionAt: nowMs,
  };
}

export function createInitialSkillRanks(existingSkills: string[] = []): SkillRankMap {
  const ranks: SkillRankMap = {
    fagocitosis_basica: 1,
  };
  for (const id of existingSkills) {
    if (RECYCLING_SKILL_CATALOG.some((s) => s.id === id)) {
      ranks[id] = Math.max(1, ranks[id] ?? 1);
    }
  }
  return ranks;
}

export function grantXpAndBiomass(
  current: LevelProgress,
  xpGain: number,
  biomassGain: number
): { nextProgress: LevelProgress; levelsGained: number } {
  let level = Math.max(1, Math.round(safeNum(current.level, 1)));
  let xp = Math.max(0, Math.round(safeNum(current.xp, 0) + Math.max(0, safeNum(xpGain, 0))));
  const biomass = Math.max(0, Math.round((safeNum(current.biomass, 0) + Math.max(0, safeNum(biomassGain, 0))) * 10) / 10);
  const totalDigestedCount = Math.max(0, Math.round(safeNum(current.totalDigestedCount, 0)));
  let xpToNextLevel = computeXpToNextLevel(level);
  let levelsGained = 0;

  while (xp >= xpToNextLevel && level < 999) {
    xp -= xpToNextLevel;
    level += 1;
    levelsGained += 1;
    xpToNextLevel = computeXpToNextLevel(level);
  }

  return {
    nextProgress: {
      level,
      xp,
      biomass,
      xpToNextLevel,
      totalDigestedCount,
    },
    levelsGained,
  };
}

export function computeRecyclingSkillCost(skillId: string, nextRank: number): number {
  const def = RECYCLING_SKILL_CATALOG.find((s) => s.id === skillId);
  if (!def) return 30;
  return Math.round(def.biomassCostBase * Math.max(1, nextRank - 1) * 1.15);
}

export function unlockEligibleRecyclingSkills(
  level: number,
  digestedCount: number,
  currentSkills: string[],
  currentRanks: SkillRankMap
): {
  nextSkills: string[];
  nextRanks: SkillRankMap;
  newlyUnlocked: RecyclingSkillDef[];
} {
  const skillSet = new Set(currentSkills);
  const nextRanks: SkillRankMap = { ...currentRanks };
  const newlyUnlocked: RecyclingSkillDef[] = [];

  for (const sk of RECYCLING_SKILL_CATALOG) {
    const unlockedAlready = skillSet.has(sk.id) || (nextRanks[sk.id] ?? 0) >= 1;
    if (!unlockedAlready && level >= sk.unlockLevel && digestedCount >= sk.unlockDigested) {
      skillSet.add(sk.id);
      nextRanks[sk.id] = 1;
      newlyUnlocked.push(sk);
    } else if (unlockedAlready && !(sk.id in nextRanks)) {
      nextRanks[sk.id] = 1;
    }
  }

  return {
    nextSkills: Array.from(skillSet).slice(0, 400),
    nextRanks,
    newlyUnlocked,
  };
}

const FOCUS_KEYWORDS: Record<ExpectationFocus, string[]> = {
  agudeza: ['idea', 'dato', 'analisis', 'nota', 'codigo', 'error', 'logica', 'verdad', 'estudio'],
  resiliencia: ['perdida', 'superar', 'dolor', 'resistir', 'caida', 'reconstruir', 'duelo', 'crisis'],
  sombra: ['miedo', 'temor', 'culpa', 'arrepentimiento', 'sombra', 'secreto', 'oscur', 'roto'],
  percepcion: ['sentir', 'silencio', 'mirada', 'intuicion', 'patron', 'voz', 'eco', 'observar'],
  creatividad: ['arte', 'sueno', 'imaginar', 'forma', 'color', 'musica', 'crear', 'mutar', 'foto', 'video'],
  equilibrio: ['calma', 'orden', 'limpiar', 'soltar', 'reciclar', 'pausa', 'paz', 'ciclo'],
};

export function digestDeletedItemToMutate(params: {
  creature: HomunculusCreature;
  item: {
    sourceType: RecycledWasteSource;
    title: string;
    content: string;
    category: ExperienceCategory | 'trash_fragment';
    importance?: number;
    hasMedia?: boolean;
  };
  nowMs?: number;
}): {
  nextDna: HomunculusDNA;
  nextAttributes: CreatureAttributes;
  nextLevelProgress: LevelProgress;
  nextEvolutionLevel: number;
  nextMaturityLevel: number;
  nextStage: EvolutionStage;
  nextEssence: string;
  nextSkills: string[];
  nextSkillRanks: SkillRankMap;
  biomassGained: number;
  xpGained: number;
  levelsGained: number;
  alignedExpectations: ExpectationFocus[];
  attributeDeltas: Partial<CreatureAttributes>;
  newlyUnlockedSkills: RecyclingSkillDef[];
  mutationSummary: string;
  wasteEntryDraft: Omit<RecycledWasteEntry, 'id' | 'ownerId' | 'creatureId' | 'createdAt'>;
} {
  const { creature, item } = params;
  const nowMs = params.nowMs ?? Date.now();
  const expectations = creature.expectations ?? createInitialExpectations(undefined, undefined, nowMs);
  const currentAttrs = creature.attributes ?? createInitialAttributes();
  const currentProgress = creature.levelProgress ?? createInitialLevelProgress();
  const currentRanks = creature.skillRanks ?? createInitialSkillRanks(creature.skills);

  const normalizedContent = `${item.title} ${item.content} ${expectations.customIntent}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const alignedSet = new Set<ExpectationFocus>();
  for (const focus of expectations.focuses) {
    const cues = FOCUS_KEYWORDS[focus] || [];
    if (cues.some((k) => normalizedContent.includes(k))) {
      alignedSet.add(focus);
    }
  }
  if (item.category === 'fear' || item.category === 'regret' || item.category === 'unspoken') {
    if (expectations.focuses.includes('sombra')) alignedSet.add('sombra');
  }
  if (item.category === 'loss' || item.category === 'overcame' || item.category === 'worst_experience') {
    if (expectations.focuses.includes('resiliencia')) alignedSet.add('resiliencia');
  }
  if (item.category === 'aspiration' || item.category === 'transformation') {
    if (expectations.focuses.includes('creatividad')) alignedSet.add('creatividad');
  }
  if (alignedSet.size === 0 && expectations.focuses.length > 0) {
    alignedSet.add(expectations.focuses[0]);
  }
  const alignedExpectations = Array.from(alignedSet);

  const fagRank = Math.max(1, currentRanks.fagocitosis_basica ?? 1);
  const morphRank = Math.max(0, currentRanks.morfogenesis_dirigida ?? 0);
  const semRank = Math.max(0, currentRanks.extraccion_semantica ?? 0);
  const importance = clamp(safeNum(item.importance, 3), 1, 5);
  const textWeight = clamp(Math.round(item.content.trim().length / 45), 1, 14);
  const mediaBonus = item.hasMedia ? 14 : 0;
  const voracityMultiplier = 1 + currentAttrs.voracity * 0.015 + (fagRank - 1) * 0.12;
  const alignmentBonus = 1 + alignedExpectations.length * 0.18;

  const biomassGained = Math.round((10 + textWeight * 1.4 + importance * 3.5 + mediaBonus) * voracityMultiplier * 10) / 10;
  const xpGained = Math.round((28 + textWeight * 2.5 + importance * 9 + mediaBonus * 1.4) * alignmentBonus + semRank * 6);

  const bumpedProgress: LevelProgress = {
    ...currentProgress,
    totalDigestedCount: currentProgress.totalDigestedCount + 1,
  };
  const { nextProgress, levelsGained } = grantXpAndBiomass(bumpedProgress, xpGained, biomassGained);

  const attributeDeltas: Partial<CreatureAttributes> = {
    voracity: Math.round((0.8 + importance * 0.25) * 10) / 10,
    mutability: Math.round((0.7 + morphRank * 0.25 + (alignedExpectations.includes('creatividad') || alignedExpectations.includes('sombra') ? 0.9 : 0.3)) * 10) / 10,
    lucidity: Math.round((0.6 + semRank * 0.25 + (alignedExpectations.includes('agudeza') || alignedExpectations.includes('percepcion') ? 0.9 : 0.2)) * 10) / 10,
    resilience: Math.round((0.6 + (alignedExpectations.includes('resiliencia') || alignedExpectations.includes('equilibrio') ? 1.0 : 0.3)) * 10) / 10,
  };

  const nextAttributes: CreatureAttributes = {
    voracity: Math.round((currentAttrs.voracity + (attributeDeltas.voracity ?? 0) + levelsGained * 1.5) * 10) / 10,
    mutability: Math.round((currentAttrs.mutability + (attributeDeltas.mutability ?? 0) + levelsGained * 1.5) * 10) / 10,
    lucidity: Math.round((currentAttrs.lucidity + (attributeDeltas.lucidity ?? 0) + levelsGained * 1.5) * 10) / 10,
    resilience: Math.round((currentAttrs.resilience + (attributeDeltas.resilience ?? 0) + levelsGained * 1.5) * 10) / 10,
  };

  const nextTraits: IdentityTraits = { ...creature.dna.traits };
  let valenceImpulse = 0;
  let targetHueSum = 0;
  for (const focus of alignedExpectations) {
    const def = EXPECTATION_CATALOG.find((e) => e.id === focus);
    if (!def) continue;
    valenceImpulse += def.valenceBias;
    targetHueSum += def.hueTarget;
    for (const [traitKey, delta] of Object.entries(def.traitBiases) as Array<[TraitKey, number]>) {
      const boost = delta * (0.45 + morphRank * 0.14);
      nextTraits[traitKey] = clamp(Math.round((safeNum(nextTraits[traitKey], 45) + boost) * 10) / 10, 5, 999);
    }
  }

  const prevValence = clamp(safeNum(creature.dna.morphology.emotionalValence, 0), -1, 1);
  const nextValence = clamp(prevValence * 0.85 + (valenceImpulse / Math.max(1, alignedExpectations.length)) * 0.45, -1, 1);
  const nextEvolutionLevel = clamp(
    Math.round((safeNum(creature.evolutionLevel, 6) + 2.2 + levelsGained * 3.5) * 10) / 10,
    0,
    10000
  );
  const nextBioGen = Math.max(0, safeNum(creature.dna.morphology.biologicalGeneration, 0)) + 1;
  const nextMorph = computeMorphologyFromTraits(
    nextTraits,
    Math.min(100, nextEvolutionLevel),
    creature.experienceCount,
    creature.seedCode,
    nextValence,
    {
      biologicalGeneration: nextBioGen,
      quantumCoherence: safeNum(creature.dna.morphology.quantumCoherence, 0.25) + 0.04,
      worldTintHex: creature.dna.morphology.worldTintHex,
    }
  );

  // Align morphology visually with declared user expectations and mutability
  const mutabilityNorm = clamp(nextAttributes.mutability / 40, 0.2, 2.2);
  if (alignedExpectations.includes('sombra')) {
    nextMorph.eldritchDepth = Math.round(((nextMorph.eldritchDepth ?? 0.4) + 0.14 * mutabilityNorm) * 100) / 100;
    nextMorph.tendrilCount = clamp(nextMorph.tendrilCount + 1, 4, 26);
  }
  if (alignedExpectations.includes('agudeza')) {
    nextMorph.crystalGrowth = Math.round((nextMorph.crystalGrowth + 0.12 * mutabilityNorm) * 100) / 100;
    nextMorph.eyeComplexity = Math.round((nextMorph.eyeComplexity + 0.08 * mutabilityNorm) * 100) / 100;
  }
  if (alignedExpectations.includes('percepcion')) {
    nextMorph.luminescence = Math.round((nextMorph.luminescence + 0.1 * mutabilityNorm) * 100) / 100;
    nextMorph.auraDensity = Math.round((nextMorph.auraDensity + 0.1 * mutabilityNorm) * 100) / 100;
  }
  if (alignedExpectations.includes('creatividad')) {
    nextMorph.branching = Math.round((nextMorph.branching + 0.12 * mutabilityNorm) * 100) / 100;
    nextMorph.tendrilCount = clamp(nextMorph.tendrilCount + 1, 4, 26);
  }
  if (alignedExpectations.includes('resiliencia') || alignedExpectations.includes('equilibrio')) {
    nextMorph.symmetry = clamp(Math.round((nextMorph.symmetry + 0.06) * 100) / 100, 0.18, 1);
    nextMorph.coreForm = clamp(Math.round((nextMorph.coreForm + 0.05) * 100) / 100, 0.1, 1);
  }
  if (alignedExpectations.length > 0) {
    const avgTargetHue = targetHueSum / alignedExpectations.length;
    nextMorph.primaryHue = Math.round((nextMorph.primaryHue * 0.72 + avgTargetHue * 0.28 + 360) % 360);
    nextMorph.worldTintHex = hslToHex(nextMorph.primaryHue, 74, 52);
  }

  const nextMaturityLevel = Math.max(
    safeNum(creature.maturityLevel, 1),
    computeMaturityLevel(
      nextEvolutionLevel,
      creature.experienceCount,
      safeNum(creature.activeSecondsTotal, 0),
      (creature.quantumModules || []).length,
      safeNum(creature.nourishmentPoints, 0) + biomassGained * 0.15
    )
  );

  const skillCheck = unlockEligibleRecyclingSkills(
    nextProgress.level,
    nextProgress.totalDigestedCount,
    creature.skills || ['resonancia_germinal'],
    currentRanks
  );

  const focusLabels = alignedExpectations
    .map((id) => EXPECTATION_CATALOG.find((e) => e.id === id)?.label || id)
    .join(', ');
  const levelNote = levelsGained > 0 ? ` · ¡Subió a Nivel ${nextProgress.level}!` : '';
  const skillNote =
    skillCheck.newlyUnlocked.length > 0
      ? ` · Habilidad desbloqueada: ${skillCheck.newlyUnlocked.map((s) => s.name).join(', ')}`
      : '';

  const mutationSummary = `Digirió "${item.title.slice(0, 60)}" (+${xpGained} XP, +${biomassGained} biomasa) mutando hacia ${focusLabels || 'su eje evolutivo'}${levelNote}${skillNote}.`;

  const nextDna: HomunculusDNA = {
    ...creature.dna,
    traits: nextTraits,
    morphology: nextMorph,
    behavioralPatterns: mergeUniqueBounded(
      creature.dna.behavioralPatterns || [],
      [`Asimiló "${item.title.slice(0, 48)}" -> ${focusLabels}`],
      24
    ),
  };

  return {
    nextDna,
    nextAttributes,
    nextLevelProgress: nextProgress,
    nextEvolutionLevel,
    nextMaturityLevel,
    nextStage: determineStage(Math.min(100, nextEvolutionLevel)),
    nextEssence: computeDominantEssence(nextTraits),
    nextSkills: skillCheck.nextSkills,
    nextSkillRanks: skillCheck.nextRanks,
    biomassGained,
    xpGained,
    levelsGained,
    alignedExpectations,
    attributeDeltas,
    newlyUnlockedSkills: skillCheck.newlyUnlocked,
    mutationSummary,
    wasteEntryDraft: {
      sourceType: item.sourceType,
      title: item.title.trim().slice(0, 140) || 'Fragmento reciclado',
      category: item.category,
      preview: item.content.trim().slice(0, 240),
      biomassGained,
      xpGained,
      alignedExpectations,
      attributeDeltas,
      aiDigestSummary: mutationSummary,
    },
  };
}

export function upgradeCreatureSkill(
  creature: HomunculusCreature,
  skillId: string
): {
  nextSkills: string[];
  nextSkillRanks: SkillRankMap;
  nextLevelProgress: LevelProgress;
  nextAttributes: CreatureAttributes;
  skillDef: RecyclingSkillDef;
  newRank: number;
  biomassSpent: number;
} {
  const skillDef = RECYCLING_SKILL_CATALOG.find((s) => s.id === skillId);
  if (!skillDef) {
    throw new Error('La habilidad seleccionada no pertenece al árbol de mutación reciclada.');
  }
  const progress = creature.levelProgress ?? createInitialLevelProgress();
  const attrs = creature.attributes ?? createInitialAttributes();
  const ranks = { ...(creature.skillRanks ?? createInitialSkillRanks(creature.skills)) };
  const currentRank = ranks[skillId] ?? 0;

  if (currentRank >= skillDef.maxRank) {
    throw new Error(`"${skillDef.name}" ya alcanzó su rango máximo (${skillDef.maxRank}).`);
  }
  if (progress.level < skillDef.unlockLevel || progress.totalDigestedCount < skillDef.unlockDigested) {
    throw new Error(
      `Requiere Nivel ${skillDef.unlockLevel} y ${skillDef.unlockDigested} elementos reciclados.`
    );
  }

  const nextRank = currentRank + 1;
  const cost = currentRank === 0 ? Math.round(skillDef.biomassCostBase * 0.8) : computeRecyclingSkillCost(skillId, nextRank);
  if (progress.biomass < cost) {
    throw new Error(`Necesitas ${cost} de biomasa reciclada para mejorar "${skillDef.name}" (tienes ${Math.floor(progress.biomass)}).`);
  }

  ranks[skillId] = nextRank;
  const nextSkills = Array.from(new Set([...(creature.skills || []), skillId])).slice(0, 400);
  const nextBiomass = Math.round((progress.biomass - cost) * 10) / 10;
  const nextAttributes: CreatureAttributes = {
    ...attrs,
    [skillDef.primaryAttribute]: Math.round((attrs[skillDef.primaryAttribute] + 2.5) * 10) / 10,
  };

  return {
    nextSkills,
    nextSkillRanks: ranks,
    nextLevelProgress: {
      ...progress,
      biomass: nextBiomass,
    },
    nextAttributes,
    skillDef,
    newRank: nextRank,
    biomassSpent: cost,
  };
}

export function evaluateMetabolicCycle(
  cycle: MetabolicCycleState | undefined,
  nowMs = Date.now(),
  homunculusRank = 0
): {
  nextCycle: MetabolicCycleState;
  triggeredCount: number;
  remainingMs: number;
  passiveXpGain: number;
  passiveBiomassGain: number;
  autoMutedNow: boolean;
} {
  const base = cycle ?? createInitialMetabolicCycle(nowMs);
  const duration = Math.max(60_000, safeNum(base.cycleDurationMs, METABOLIC_CYCLE_MS));
  const lastCycleAt = safeNum(base.lastCycleAt, nowMs);
  const elapsed = Math.max(0, nowMs - lastCycleAt);
  const triggeredCount = Math.floor(elapsed / duration);

  if (triggeredCount <= 0) {
    const nextCycleAt = lastCycleAt + duration;
    return {
      nextCycle: {
        ...base,
        cycleDurationMs: duration,
        lastCycleAt,
        nextCycleAt,
      },
      triggeredCount: 0,
      remainingMs: Math.max(0, nextCycleAt - nowMs),
      passiveXpGain: 0,
      passiveBiomassGain: 0,
      autoMutedNow: false,
    };
  }

  const updatedLastCycleAt = lastCycleAt + triggeredCount * duration;
  const updatedNextCycleAt = updatedLastCycleAt + duration;
  const rankFactor = 1 + Math.max(0, homunculusRank) * 0.15;
  const cappedCount = Math.min(24, triggeredCount);
  const passiveXpGain = Math.round(18 * cappedCount * rankFactor);
  const passiveBiomassGain = Math.round(8 * cappedCount * rankFactor * 10) / 10;
  const autoMutedNow = Boolean(base.autoMuteEnabled);

  return {
    nextCycle: {
      ...base,
      cycleDurationMs: duration,
      lastCycleAt: updatedLastCycleAt,
      nextCycleAt: updatedNextCycleAt,
      cyclesCompleted: Math.max(0, safeNum(base.cyclesCompleted, 0)) + triggeredCount,
      isMuted: autoMutedNow ? true : base.isMuted,
      lastReactionAt: nowMs,
    },
    triggeredCount,
    remainingMs: Math.max(0, updatedNextCycleAt - nowMs),
    passiveXpGain,
    passiveBiomassGain,
    autoMutedNow,
  };
}

