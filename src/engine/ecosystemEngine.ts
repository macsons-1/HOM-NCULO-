import type {
  ConsciousEntity,
  DangerousCreature,
  DefenseSystemEntry,
  DefenseSystemKind,
  DynamicMutationEntry,
  DynamicSkillEntry,
  EcosystemSupervisorState,
  Experience,
  HomunculusCreature,
  MorphologyParams,
  RecycledWasteEntry,
  SocialCommunityNode,
  TraitKey,
} from '../types/homunculus';

export function createInitialEcosystemState(): EcosystemSupervisorState {
  const nowIso = new Date().toISOString();

  const communities: SocialCommunityNode[] = [
    {
      id: 'comm-echo-chamber',
      kind: 'echo_chamber',
      name: 'Núcleo de Cámaras de Eco',
      description: 'Comunidad que amplifica opiniones idénticas y rechaza matices externos.',
      patternBehavior: 'Repite consignas circulares esperando validación unánime.',
      population: 34,
      resonanceLevel: 68,
      idealVirtue: 'openness',
      posX: -4.1,
      posZ: -3.2,
      primaryHex: '#f59e0b',
      secondaryHex: '#fef3c7',
    },
    {
      id: 'comm-hyper-burnout',
      kind: 'hyper_burnout',
      name: 'Colmena del Hiper-Rendimiento',
      description: 'Patrón social moderno de productividad incesante y desgaste afectivo.',
      patternBehavior: 'Oscila a máxima velocidad ignorando los ciclos circadianos de pausa.',
      population: 46,
      resonanceLevel: 74,
      idealVirtue: 'prudence',
      posX: 4.3,
      posZ: -2.8,
      primaryHex: '#ef4444',
      secondaryHex: '#fca5a5',
    },
    {
      id: 'comm-digital-vanity',
      kind: 'digital_vanity',
      name: 'Espejismo de Validación Efímera',
      description: 'Red atrapada en reflejos superficiales y comparación constante.',
      patternBehavior: 'Mide su valía en destellos momentáneos y métricas externas.',
      population: 29,
      resonanceLevel: 62,
      idealVirtue: 'selfConfidence',
      posX: 4.1,
      posZ: 3.4,
      primaryHex: '#ec4899',
      secondaryHex: '#fbcfe8',
    },
    {
      id: 'comm-symbiotic-care',
      kind: 'symbiotic_care',
      name: 'Claro de Cuidado Simbiótico',
      description: 'Comunidad consciente basada en escucha mutua, memoria compartida y pausa.',
      patternBehavior: 'Intercambia energía equilibrada con la flora y los arácnidos sintientes.',
      population: 38,
      resonanceLevel: 72,
      idealVirtue: 'empathy',
      posX: -3.8,
      posZ: 3.6,
      primaryHex: '#10b981',
      secondaryHex: '#a7f3d0',
    },
    {
      id: 'comm-dopamine-noise',
      kind: 'dopamine_noise',
      name: 'Torbellino de Ruido Inmediato',
      description: 'Flujo fragmentado de estímulos breves que erosionan la atención profunda.',
      patternBehavior: 'Salta sin tregua entre impulsos antes de consolidar un recuerdo.',
      population: 41,
      resonanceLevel: 66,
      idealVirtue: 'perseverance',
      posX: 0.2,
      posZ: -5.1,
      primaryHex: '#38bdf8',
      secondaryHex: '#bae6fd',
    },
  ];

  const consciousEntities: ConsciousEntity[] = [
    {
      id: 'ent-flora-lumen',
      kind: 'flora_sentient',
      name: 'Lirio Alveolar Consciente',
      awarenessLevel: 76,
      vitality: 90,
      posX: -2.4,
      posZ: 2.2,
      primaryHex: '#10b981',
      behaviorState: 'blooming',
      resonanceWithHomunculus: 74,
      message: 'Mis raíces recuerdan cada pausa serena que protegió tu núcleo.',
    },
    {
      id: 'ent-arachnid-weaver',
      kind: 'arachnid_weaver',
      name: 'Tejedora Arácnida de Resonancia',
      awarenessLevel: 82,
      vitality: 88,
      posX: 2.6,
      posZ: 2.1,
      primaryHex: '#a855f7',
      behaviorState: 'weaving',
      resonanceWithHomunculus: 69,
      message: 'Tejo hilos entre tus memorias y las defensas del hábitat para anticipar acechos.',
    },
    {
      id: 'ent-flora-amber',
      kind: 'flora_sentient',
      name: 'Helecho Mnémico Dorado',
      awarenessLevel: 71,
      vitality: 84,
      posX: -1.9,
      posZ: -2.5,
      primaryHex: '#d4af37',
      behaviorState: 'observing',
      resonanceWithHomunculus: 65,
      message: 'Convierto residuos reciclados en esporas de lucidez para el mundo en expansión.',
    },
  ];

  const dangerousCreatures: DangerousCreature[] = [
    {
      id: 'danger-shadow-dread',
      name: 'Espectro de la Parálisis',
      threatKind: 'shadow_dread',
      threatLevel: 3,
      description: 'Entidad abismal que se alimenta del miedo no procesado y el aislamiento.',
      weaknessTrait: 'resilience',
      weaknessConcept: 'resiliencia, coraje, superar miedo, firmeza, esperanza',
      posX: -3.1,
      posZ: 0.4,
      isEvaded: false,
      lastEncounterIso: nowIso,
    },
    {
      id: 'danger-oblivion-weaver',
      name: 'Devorador de Olvido',
      threatKind: 'oblivion_weaver',
      threatLevel: 4,
      description: 'Sombra reptante que borra la coherencia narrativa si no se defienden los vínculos.',
      weaknessTrait: 'lucidity' in ({} as Record<string, unknown>) ? 'prudence' : 'openness',
      weaknessConcept: 'verdad, memoria, claridad, aprendizaje, soltar, honestidad',
      posX: 3.3,
      posZ: 0.6,
      isEvaded: false,
      lastEncounterIso: nowIso,
    },
    {
      id: 'danger-burnout-harvester',
      name: 'Segador del Agotamiento',
      threatKind: 'burnout_harvester',
      threatLevel: 4,
      description: 'Depredador eléctrico surgido de la prisa extrema y la falta de límites.',
      weaknessTrait: 'prudence',
      weaknessConcept: 'calma, pausa, equilibrio, descanso, cuidado, límite',
      posX: 0.1,
      posZ: 3.8,
      isEvaded: false,
      lastEncounterIso: nowIso,
    },
  ];

  return {
    globalTension: 56,
    activeDangerId: dangerousCreatures[0].id,
    communities,
    consciousEntities,
    dangerousCreatures,
    supervisorDirective:
      'IA Supervisora activa: Armoniza las comunidades sociales, cultiva habilidades infinitas de supervivencia y forja sistemas de defensa junto a tu Homúnculo.',
    lastSupervisorCycleIso: nowIso,
    evasionHistory: [],
    worldExpansionTier: 1,
    worldArenaRadius: 8.6,
    combatVictories: 0,
  };
}

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function evaluateMemoryEvasion(
  creature: HomunculusCreature,
  danger: DangerousCreature,
  memory: {
    type: 'experience' | 'recycled_waste';
    title: string;
    contentOrSummary: string;
    valuesOrKeywords?: string[];
  }
): {
  success: boolean;
  explanation: string;
  biomassReward: number;
  xpReward: number;
  traitBoost: TraitKey;
  newTension: number;
} {
  const traitVal = Number(creature.dna.traits[danger.weaknessTrait] ?? 45);
  const memCorpus = normalizeText(
    `${memory.title} ${memory.contentOrSummary} ${(memory.valuesOrKeywords || []).join(' ')}`
  );
  const weaknessTerms = normalizeText(danger.weaknessConcept)
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const keywordMatches = weaknessTerms.filter((term) => {
    const words = term.split(/\s+/);
    return words.some((w) => w.length >= 4 && memCorpus.includes(w));
  });

  const skillDefenseBonus =
    (creature.dynamicSkills || []).length * 2.5 +
    (creature.defenseSystems || []).reduce((sum, d) => sum + (d.level ?? 1) * 2, 0);

  const effectiveScore = traitVal + keywordMatches.length * 14 + skillDefenseBonus;
  const requiredThreshold = 48 + danger.threatLevel * 5;
  const success = effectiveScore >= requiredThreshold || (traitVal >= 55 && keywordMatches.length >= 1);

  if (success) {
    const biomassReward = Math.round(14 + danger.threatLevel * 5 + keywordMatches.length * 4);
    const xpReward = Math.round(28 + danger.threatLevel * 10 + keywordMatches.length * 6);
    return {
      success: true,
      explanation: `Evasión pacífica lograda: la verdad de "${memory.title}" resonó con ${danger.weaknessTrait} y neutralizó a ${danger.name} sin violencia.`,
      biomassReward,
      xpReward,
      traitBoost: danger.weaknessTrait,
      newTension: Math.max(15, 48 - danger.threatLevel * 4),
    };
  }

  return {
    success: false,
    explanation: `La memoria "${memory.title}" aún no alcanza suficiente afinidad con ${danger.weaknessTrait} para esquivar a ${danger.name}. Fortalece ese rasgo o forja una defensa simbólica.`,
    biomassReward: 0,
    xpReward: 4,
    traitBoost: danger.weaknessTrait,
    newTension: Math.min(95, 62 + danger.threatLevel * 5),
  };
}

export function stepEcosystemSupervisorCycle(
  prevState: EcosystemSupervisorState,
  creature: HomunculusCreature,
  experiences: Experience[],
  recycledItems: RecycledWasteEntry[]
): EcosystemSupervisorState {
  const nowIso = new Date().toISOString();
  const traits = creature.dna.traits;
  const avgHarmony =
    ((traits.empathy ?? 50) + (traits.openness ?? 50) + (traits.prudence ?? 50)) / 3;
  const skillBoost = Math.min(18, (creature.dynamicSkills || []).length * 1.5);
  const defensePower = (creature.defenseSystems || []).reduce((acc, d) => acc + (d.power ?? 10), 0);

  const nextCommunities = prevState.communities.map((comm) => {
    let delta = 0;
    if (comm.kind === 'symbiotic_care') {
      delta = avgHarmony >= 60 ? 4 : 1;
    } else if (comm.kind === 'echo_chamber' || comm.kind === 'hyper_burnout' || comm.kind === 'dopamine_noise') {
      delta = avgHarmony >= 62 ? -5 : avgHarmony >= 45 ? -2 : 3;
    } else {
      delta = (traits.selfConfidence ?? 50) >= 60 ? -3 : 2;
    }
    const nextRes = Math.min(98, Math.max(12, comm.resonanceLevel + delta));
    return {
      ...comm,
      resonanceLevel: nextRes,
      population: Math.max(12, comm.population + (comm.kind === 'symbiotic_care' && delta > 0 ? 1 : 0)),
    };
  });

  const memoryAnchor = experiences[0]?.title || recycledItems[0]?.title || 'el núcleo germinal';
  const nextEntities = prevState.consciousEntities.map((ent, idx) => ({
    ...ent,
    awarenessLevel: Math.min(100, ent.awarenessLevel + (avgHarmony >= 60 ? 2 : 1)),
    resonanceWithHomunculus: Math.min(100, ent.resonanceWithHomunculus + Math.round((skillBoost + defensePower * 0.08) * 0.25)),
    behaviorState:
      idx % 3 === 0
        ? ('blooming' as const)
        : idx % 3 === 1
          ? ('weaving' as const)
          : ('observing' as const),
    message:
      ent.kind === 'flora_sentient'
        ? `Florezco en sintonía con "${memoryAnchor.slice(0, 36)}"; mis esporas protegen el hábitat.`
        : `Mis hilos de resonancia amplifican ${ (creature.dynamicSkills || []).length } habilidades y ${ (creature.defenseSystems || []).length } defensas.`,
  }));

  const activeThreatCount = prevState.dangerousCreatures.filter((d) => !d.isEvaded).length;
  const tier = prevState.worldExpansionTier ?? Math.max(1, creature.worldExpansionTier ?? 1);
  const nextRadius = computeExponentialArenaRadius(
    tier,
    (creature.dynamicSkills || []).length,
    (creature.defenseSystems || []).length
  );

  // If all predators are currently cleared and world expanded, spawn an escalated predator wave so survival remains dynamic
  let nextDangers = [...prevState.dangerousCreatures];
  if (activeThreatCount === 0 && nextDangers.length < 12) {
    const waveIdx = nextDangers.length + 1;
    const angle = (waveIdx * 1.9) % (Math.PI * 2);
    const spawnDist = Math.min(nextRadius * 0.72, 4.2 + waveIdx * 0.65);
    const threatKinds: DangerousCreature['threatKind'][] = [
      'shadow_dread',
      'oblivion_weaver',
      'burnout_harvester',
    ];
    const traitsPool: TraitKey[] = ['resilience', 'openness', 'prudence', 'perseverance', 'empathy'];
    nextDangers.push({
      id: `danger-wave-${waveIdx}-${Date.now().toString(36)}`,
      name: `Leviatán del Horizonte #${waveIdx}`,
      threatKind: threatKinds[waveIdx % threatKinds.length],
      threatLevel: Math.min(12, 3 + Math.floor(tier / 2) + Math.floor(waveIdx / 2)),
      description: `Entidad emergente del sector expandido ${tier}; exige nuevas habilidades, mutaciones o defensas activas.`,
      weaknessTrait: traitsPool[waveIdx % traitsPool.length],
      weaknessConcept: 'adaptabilidad, defensa simbiótica, lucidez, firmeza, estrategia',
      posX: Number((Math.cos(angle) * spawnDist).toFixed(2)),
      posZ: Number((Math.sin(angle) * spawnDist).toFixed(2)),
      isEvaded: false,
      lastEncounterIso: nowIso,
    });
  }

  const baseTension = 42 + activeThreatCount * 8 - Math.round((avgHarmony - 50) * 0.35 + defensePower * 0.06);
  const nextTension = Math.min(95, Math.max(12, baseTension));

  return {
    ...prevState,
    globalTension: nextTension,
    activeDangerId: nextDangers.find((d) => !d.isEvaded)?.id,
    communities: nextCommunities,
    consciousEntities: nextEntities,
    dangerousCreatures: nextDangers,
    supervisorDirective: `IA de Control Supervisora: Tensión global en ${nextTension}%. Expansión del mundo Tier ${tier} (radio ${nextRadius.toFixed(1)}m). Protege las comunidades armónicas y forja mutaciones para enfrentar los acechos.`,
    lastSupervisorCycleIso: nowIso,
    worldExpansionTier: tier,
    worldArenaRadius: nextRadius,
  };
}

export function computeExponentialArenaRadius(
  expansionTier: number,
  dynamicSkillCount: number,
  defenseCount: number,
  worldNodeCount = 0
): number {
  const effectiveExponent = Math.max(
    0,
    expansionTier - 1 + dynamicSkillCount * 0.14 + defenseCount * 0.18 + worldNodeCount * 0.08
  );
  const radius = 8.6 * Math.pow(1.14, Math.min(12, effectiveExponent));
  return Number(Math.min(48, Math.max(8.6, radius)).toFixed(2));
}

export const DEFENSE_ARCHETYPE_CATALOG: Array<{
  kind: DefenseSystemKind;
  label: string;
  basePower: number;
  baseDurability: number;
  baseHex: string;
  description: string;
}> = [
  {
    kind: 'aegis_barrier',
    label: 'Cúpula Égida Prismática',
    basePower: 28,
    baseDurability: 100,
    baseHex: '#38bdf8',
    description: 'Campo de fuerza envolvente que absorbe impactos abismales.',
  },
  {
    kind: 'thorny_spines',
    label: 'Coraza de Espinas Biológicas',
    basePower: 34,
    baseDurability: 115,
    baseHex: '#10b981',
    description: 'Proyecciones quitinosas reactivas que repelen depredadores cercanos.',
  },
  {
    kind: 'sonic_disruptor',
    label: 'Disruptor Sónico Armónico',
    basePower: 38,
    baseDurability: 95,
    baseHex: '#f59e0b',
    description: 'Ondas de choque armónicas que desorientan colmenas y sombras.',
  },
  {
    kind: 'prism_turret',
    label: 'Centinela Prisma Orbital',
    basePower: 42,
    baseDurability: 110,
    baseHex: '#d4af37',
    description: 'Torreta flotante autónoma que concentra haces de lucidez defensiva.',
  },
  {
    kind: 'quantum_decoy',
    label: 'Señuelo Cuántico Fractal',
    basePower: 32,
    baseDurability: 120,
    baseHex: '#a855f7',
    description: 'Duplica la silueta energética para confundir ataques de alto nivel.',
  },
  {
    kind: 'bio_counterpulse',
    label: 'Contrapulso Bioeléctrico',
    basePower: 46,
    baseDurability: 105,
    baseHex: '#ef4444',
    description: 'Descarga defensiva de respuesta inmediata ante emboscadas.',
  },
];

const SKILL_PREFIXES = [
  'Resonancia',
  'Mimetismo',
  'Sinapsis',
  'Caparazón',
  'Ecolocalización',
  'Simbiosis',
  'Fagocitosis',
  'Refracción',
  'Impulso',
  'Metamorfosis',
  'Hiper-Vínculo',
  'Velo',
];

const SKILL_SUFFIXES = [
  'de Basalto',
  'Abismal',
  'Cuántica',
  'Solar',
  'Arácnida',
  'del Horizonte',
  'Micelial',
  'Cristalina',
  'Bioluminiscente',
  'Evolutiva',
];

const MUTATION_TRAIT_POOL: TraitKey[] = [
  'resilience',
  'curiosity',
  'openness',
  'prudence',
  'creativity',
  'perseverance',
  'empathy',
  'selfConfidence',
];

export function forgeLocalInfiniteAdaptation(params: {
  creature: HomunculusCreature;
  ecosystem?: EcosystemSupervisorState;
  intentHint?: string;
}): {
  skill: DynamicSkillEntry;
  mutation: DynamicMutationEntry;
  supervisorSummary: string;
} {
  const existingSkillCount = (params.creature.dynamicSkills || []).length;
  const existingMutCount = (params.creature.dynamicMutations || []).length;
  const seq = existingSkillCount + existingMutCount + 1;
  const activeDanger = params.ecosystem?.dangerousCreatures.find((d) => !d.isEvaded);
  const nowIso = new Date().toISOString();

  const prefix = SKILL_PREFIXES[seq % SKILL_PREFIXES.length];
  const suffix = SKILL_SUFFIXES[(seq * 3) % SKILL_SUFFIXES.length];
  const categories: DynamicSkillEntry['category'][] = [
    'survival',
    'defense',
    'perception',
    'mobility',
    'adaptation',
  ];
  const category = activeDanger ? 'defense' : categories[seq % categories.length];
  const primaryTrait = activeDanger?.weaknessTrait || MUTATION_TRAIT_POOL[seq % MUTATION_TRAIT_POOL.length];
  const tier = Math.max(1, Math.floor(seq / 2) + 1);
  const powerScore = Math.round(18 + tier * 6.5 + (params.creature.levelProgress?.level ?? 1) * 1.4);

  const skillTitle = params.intentHint
    ? `${prefix} ${params.intentHint.slice(0, 26)} (Gen-${seq})`
    : `${prefix} ${suffix} Nv.${tier}`;
  const skill: DynamicSkillEntry = {
    id: `inf_skill_${seq}_${Date.now().toString(36)}`,
    title: skillTitle,
    name: skillTitle,
    description: activeDanger
      ? `Habilidad infinita sintetizada por la IA de Control para sobrevivir y contrarrestar a "${activeDanger.name}" (${activeDanger.threatKind}).`
      : `Habilidad adaptativa #${seq} forjada por la IA de Control para expandir la supervivencia del Homúnculo.`,
    category,
    energyCost: Math.max(10, tier * 5),
    tier,
    powerScore,
    traitSynergy: primaryTrait,
    effectSummary: `+${Math.round(powerScore * 0.45)} supervivencia · +${Math.round(tier * 1.5)} ${primaryTrait} · defensa ambiental`,
    createdBy: 'supervisor_ai',
    unlockedAt: nowIso,
    createdAtIso: nowIso,
  };

  const parts: DynamicMutationEntry['anatomicalPart'][] = [
    'carapace',
    'tendrils',
    'sensory_crown',
    'biolum_organs',
    'crystalline_spines',
    'aura_shield',
  ];
  const part = parts[seq % parts.length] || 'tendrils';
  const hue = Math.round(((params.creature.dna.morphology.primaryHue ?? 195) + seq * 37) % 360);
  const mutName = `Mutación ${suffix} #${seq}`;

  const mutation: DynamicMutationEntry = {
    id: `inf_mut_${seq}_${Date.now().toString(36)}`,
    title: mutName,
    name: mutName,
    description: `Alteración estructural autónoma en ${part.replace('_', ' ')} que incrementa la resistencia frente a amenazas de nivel creciente.`,
    traitKey: primaryTrait,
    delta: Number((1.8 + tier * 0.4).toFixed(1)),
    reason: `Adaptación morfológica por presión ambiental (${part})`,
    anatomicalPart: part,
    traitBonus: Number((1.8 + tier * 0.4).toFixed(1)),
    morphologyDeltas: {
      tendrilCountDelta: part === 'tendrils' ? 1 : 0,
      crystalGrowthDelta: part === 'crystalline_spines' || part === 'carapace' ? 0.16 : 0.06,
      eldritchDepthDelta: 0.11,
      luminescenceDelta: part === 'biolum_organs' || part === 'aura_shield' ? 0.15 : 0.05,
      membraneComplexityDelta: 0.12,
    },
    appliedAt: nowIso,
    createdAtIso: nowIso,
  };

  return {
    skill,
    mutation,
    supervisorSummary: `IA de Control injertó "${skill.name}" y "${mutation.name}" para supervivencia infinita.`,
  };
}

export function forgeLocalDefenseSystem(params: {
  creature: HomunculusCreature;
  preferredKind?: DefenseSystemKind;
  customTitle?: string;
}): DefenseSystemEntry {
  const existing = params.creature.defenseSystems || [];
  const nextIdx = existing.length + 1;
  const archetype =
    DEFENSE_ARCHETYPE_CATALOG.find((a) => a.kind === params.preferredKind) ||
    DEFENSE_ARCHETYPE_CATALOG[(nextIdx - 1) % DEFENSE_ARCHETYPE_CATALOG.length];
  const level = Math.max(1, Math.floor((params.creature.levelProgress?.level ?? 1) / 3) + 1);
  const skillFactor = 1 + (params.creature.dynamicSkills || []).length * 0.08;
  const angle = ((nextIdx * 73) % 360) * (Math.PI / 180);
  const orbitRadius = Number((2.2 + ((nextIdx - 1) % 4) * 0.65).toFixed(2));

  const title = params.customTitle?.trim().slice(0, 64) || `${archetype.label} #${nextIdx}`;
  const power = Math.round(archetype.basePower * skillFactor + level * 7);

  return {
    id: `def_${archetype.kind}_${nextIdx}_${Date.now().toString(36)}`,
    kind: archetype.kind,
    title,
    name: title,
    description: archetype.description,
    integrity: 100,
    powerLevel: power,
    power,
    level,
    durability: archetype.baseDurability + level * 12,
    maxDurability: archetype.baseDurability + level * 12,
    primaryHex: archetype.baseHex,
    orbitRadius,
    active: true,
    createdAt: new Date().toISOString(),
    createdAtIso: new Date().toISOString(),
  };
}

export function applyInfiniteAdaptationToCreature(
  creature: HomunculusCreature,
  skill: DynamicSkillEntry,
  mutation: DynamicMutationEntry,
  nowIso = new Date().toISOString()
): HomunculusCreature {
  const prevSkills = creature.dynamicSkills || [];
  const prevMuts = creature.dynamicMutations || [];
  const nextDynamicSkills = [skill, ...prevSkills].slice(0, 200);
  const nextDynamicMutations = [mutation, ...prevMuts].slice(0, 200);

  const nextTraits = { ...creature.dna.traits };
  const bonusVal = typeof mutation.traitBonus === 'number'
    ? mutation.traitBonus
    : (typeof mutation.traitBonus === 'object' && mutation.traitBonus !== null
        ? (mutation.traitBonus as any)[mutation.traitKey]
        : null) ?? mutation.delta ?? 2;
  const targetTrait = mutation.traitKey || 'resilience';
  nextTraits[targetTrait] = Number(Math.min(9999, (nextTraits[targetTrait] ?? 50) + bonusVal).toFixed(1));

  const morph: MorphologyParams = { ...creature.dna.morphology };
  const md = mutation.morphologyDeltas || {};
  morph.tendrilCount = Math.min(36, Math.max(4, morph.tendrilCount + (md.tendrilCount ?? md.tendrilCountDelta ?? 0)));
  morph.crystalGrowth = Number((morph.crystalGrowth + (md.crystalGrowth ?? md.crystalGrowthDelta ?? 0.08)).toFixed(2));
  morph.eldritchDepth = Number(((morph.eldritchDepth ?? 0.35) + (md.eldritchDepth ?? md.eldritchDepthDelta ?? 0.08)).toFixed(2));
  morph.luminescence = Number((morph.luminescence + (md.luminescence ?? md.luminescenceDelta ?? 0.08)).toFixed(2));
  morph.membraneComplexity = Number(((morph.membraneComplexity ?? 0.35) + (md.membraneComplexity ?? md.membraneComplexityDelta ?? 0.08)).toFixed(2));
  morph.biologicalGeneration = (morph.biologicalGeneration ?? 0) + 1;

  const prevTier = creature.worldExpansionTier ?? 1;
  const nextTier = Math.max(prevTier, 1 + Math.floor((nextDynamicSkills.length + (creature.defenseSystems || []).length) / 2));
  const nextRadius = computeExponentialArenaRadius(
    nextTier,
    nextDynamicSkills.length,
    (creature.defenseSystems || []).length
  );

  return {
    ...creature,
    skills: Array.from(new Set([...(creature.skills || []), skill.title, skill.name])).filter((s): s is string => Boolean(s)).slice(0, 400),
    dynamicSkills: nextDynamicSkills,
    dynamicMutations: nextDynamicMutations,
    worldExpansionTier: nextTier,
    worldArenaRadius: nextRadius,
    evolutionLevel: Number(((creature.evolutionLevel ?? 6) + 1.5).toFixed(1)),
    maturityLevel: Number(((creature.maturityLevel ?? 1) + 0.6).toFixed(1)),
    dna: {
      ...creature.dna,
      traits: nextTraits,
      morphology: morph,
    },
    updatedAt: nowIso,
  };
}

export function engagePredatorWithDefenseSystems(
  creature: HomunculusCreature,
  danger: DangerousCreature,
  ecosystem: EcosystemSupervisorState
): {
  victory: boolean;
  combatSummary: string;
  xpReward: number;
  biomassReward: number;
  nextTier: number;
  nextRadius: number;
  nextDangers: DangerousCreature[];
  updatedDefenses: DefenseSystemEntry[];
  newTension: number;
} {
  const activeDefenses = (creature.defenseSystems || []).filter((d) => d.active);
  const totalDefensePower = activeDefenses.reduce((s, d) => s + (d.power ?? 10), 0);
  const dynamicSkillsPower = (creature.dynamicSkills || []).reduce((s, sk) => s + (sk.powerScore ?? 5) * 0.4, 0);
  const traitPower = (creature.dna.traits[danger.weaknessTrait] ?? 45) * 0.5 + (creature.dna.traits.resilience ?? 45) * 0.35;

  const creatureCombatPower = Math.round(totalDefensePower + dynamicSkillsPower + traitPower);
  const dangerPowerRequired = Math.round(45 + danger.threatLevel * 22);
  const victory = creatureCombatPower >= dangerPowerRequired && activeDefenses.length > 0;

  const prevTier = ecosystem.worldExpansionTier ?? creature.worldExpansionTier ?? 1;
  const nextTier = victory ? prevTier + 1 : prevTier;
  const nextRadius = computeExponentialArenaRadius(
    nextTier,
    (creature.dynamicSkills || []).length,
    activeDefenses.length
  );
  const nowIso = new Date().toISOString();

  if (victory) {
    const xpReward = Math.round(42 + danger.threatLevel * 16 + activeDefenses.length * 6);
    const biomassReward = Math.round(24 + danger.threatLevel * 8);
    const nextDangers = ecosystem.dangerousCreatures.map((d) =>
      d.id === danger.id
        ? {
            ...d,
            isEvaded: true,
            lastEvadedWithMemoryTitle: `Defensa Táctica (${activeDefenses.map((x) => x.name).slice(0, 2).join(', ')})`,
            lastEncounterIso: nowIso,
          }
        : d
    );
    const updatedDefenses = (creature.defenseSystems || []).map((d) => ({
      ...d,
      level: (d.level ?? 1) + 1,
      power: Math.round((d.power ?? 10) * 1.12 + 4),
    }));

    return {
      victory: true,
      combatSummary: `¡Victoria defensiva! Poder combinado (${creatureCombatPower}) superó a ${danger.name} (${dangerPowerRequired}). El mundo se expande al Tier ${nextTier} (${nextRadius}m) y tus sistemas de defensa subieron de nivel.`,
      xpReward,
      biomassReward,
      nextTier,
      nextRadius,
      nextDangers,
      updatedDefenses,
      newTension: Math.max(14, ecosystem.globalTension - 18),
    };
  }

  const updatedDefenses = (creature.defenseSystems || []).map((d) => ({
    ...d,
    durability: Math.max(20, (d.durability ?? 100) - Math.round(danger.threatLevel * 5)),
  }));

  return {
    victory: false,
    combatSummary:
      activeDefenses.length === 0
        ? `Tu Homúnculo aún no tiene sistemas de defensa activos. Forja al menos una defensa antes de enfrentar a ${danger.name} (requiere poder ${dangerPowerRequired}).`
        : `Choque intenso contra ${danger.name}: tu poder defensivo actual (${creatureCombatPower}) necesita alcanzar ${dangerPowerRequired}. Agrega otra defensa o pide una mutación a la IA de Control.`,
    xpReward: 8,
    biomassReward: 4,
    nextTier,
    nextRadius,
    nextDangers: ecosystem.dangerousCreatures,
    updatedDefenses,
    newTension: Math.min(95, ecosystem.globalTension + 8),
  };
}
