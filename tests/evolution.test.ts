import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ANCESTRAL_BIOLOGY_SKILLS,
  applyExperienceEvolution,
  applyQuantumModuleToDna,
  applySubtleConversationShift,
  assignCosmicIdentity,
  computeFeedingNourishmentGain,
  computeMaturityLevel,
  computeMorphologyFromTraits,
  computeUnlockedSkills,
  COSMIC_NAME_CATALOG,
  createInitialAttributes,
  createInitialDNA,
  createInitialExpectations,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  determineStage,
  digestDeletedItemToMutate,
  EARTH_SPECIES_CATALOG,
  evaluateCircadianCycle,
  evaluateGrowthGate,
  evaluateMetabolicCycle,
  generateOffspringBlueprint,
  grantXpAndBiomass,
  MAX_ACTIVE_SESSION_SECONDS,
  MAX_DAILY_MATURITY_CHOICES,
  MAX_FORM_DURATION_MS,
  METABOLIC_CYCLE_MS,
  MIN_FORM_DURATION_MS,
  pickNextPreferredSpecies,
  QUANTUM_MODULE_CATALOG,
  QUANTUM_UPGRADE_WAIT_MS,
  resolveBioFormFromQuery,
  REST_DURATION_MS,
  SKILL_WAIT_MS,
  upgradeCreatureSkill,
} from '../src/engine/evolutionEngine.ts';
import type { ExperienceAIAnalysis, HomunculusCreature } from '../src/types/homunculus.ts';

const MOCK_ANALYSIS: ExperienceAIAnalysis = {
  summary: 'Relato de prueba.',
  relevantElements: ['persistencia', 'silencio'],
  valuesExpressed: ['Autenticidad', 'Coraje'],
  possibleLearnings: ['Cada cambio deja huella.'],
  relatedExperienceIds: [],
  evolutionHypothesis: 'La criatura articula nuevas estructuras simbólicas.',
  followUpQuestion: '¿Qué parte permanece intacta?',
  distinctionNote: 'Hecho declarado vs hipótesis simbólica.',
  traitDeltas: {
    curiosity: 4,
    resilience: 5,
    openness: 3,
  },
  newPatterns: ['Búsqueda reflexiva'],
  potentialContradiction: null,
  uncertaintyNote: 'Lectura abierta.',
};

describe('HOMÚNCULO Evolution Engine & Lovecraftian Emotional Valence', () => {
  it('generates deterministic initial DNA with neutral emotional valence', () => {
    const dnaA = createInitialDNA('HM-1001-2002', 'Mi primer recuerdo bajo la lluvia.');
    const dnaB = createInitialDNA('HM-1001-2002', 'Mi primer recuerdo bajo la lluvia.');

    assert.deepEqual(dnaA.traits, dnaB.traits);
    assert.equal(dnaA.morphology.emotionalValence, 0);
    assert.ok(dnaA.morphology.tendrilCount >= 4 && dnaA.morphology.tendrilCount <= 12);
    for (const val of Object.values(dnaA.traits)) {
      assert.ok(val >= 25 && val <= 75);
    }
  });

  it('shifts emotionalValence negative and deepens abyssal Lovecraftian morphology on hardship experiences', () => {
    const base = createInitialDNA('HM-4411-9922', 'Inicio.');
    const { nextDna, nextLevel } = applyExperienceEvolution(
      base,
      10,
      0,
      5,
      'worst_experience',
      MOCK_ANALYSIS,
      'HM-4411-9922'
    );

    assert.ok(nextLevel > 10);
    assert.ok((nextDna.morphology.emotionalValence ?? 0) < -0.15);
    assert.ok((nextDna.morphology.eldritchDepth ?? 0) >= 0.35);
    assert.ok(nextDna.morphology.tendrilCount >= 5);
    assert.ok(nextDna.morphology.primaryHue >= 215 && nextDna.morphology.primaryHue <= 300);
  });

  it('shifts emotionalValence positive and expands luminous symmetry on positive experiences', () => {
    const base = createInitialDNA('HM-7788-1122', 'Inicio luminoso.');
    const { nextDna } = applyExperienceEvolution(
      base,
      20,
      1,
      5,
      'best_memory',
      MOCK_ANALYSIS,
      'HM-7788-1122'
    );

    const negMorph = computeMorphologyFromTraits(base.traits, 25, 2, 'HM-7788-1122', -0.8);
    assert.ok((nextDna.morphology.emotionalValence ?? 0) > 0.15);
    assert.ok(nextDna.morphology.symmetry > negMorph.symmetry);
    assert.ok(nextDna.morphology.luminescence >= negMorph.luminescence);
  });

  it('keeps conversation shifts ultra-subtle and preserves emotionalValence when no silent shift applies', () => {
    const base = createInitialDNA('HM-5511-3344', 'Semilla.');
    const evolved = applyExperienceEvolution(
      base,
      15,
      1,
      4,
      'fear',
      MOCK_ANALYSIS,
      'HM-5511-3344'
    );
    const prevValence = evolved.nextDna.morphology.emotionalValence;
    const prevCuriosity = evolved.nextDna.traits.curiosity;

    const afterChat = applySubtleConversationShift(
      evolved.nextDna,
      evolved.nextLevel,
      2,
      { curiosity: 10 },
      'HM-5511-3344'
    );

    assert.equal(afterChat.morphology.emotionalValence, prevValence);
    assert.ok(afterChat.traits.curiosity - prevCuriosity <= 0.81);
  });

  it('supports unbounded biological mutations from hidden triad consensus without upper ceiling', () => {
    const dna = createInitialDNA('HM-9001-7007', 'Eterno cambio.');
    dna.traits.curiosity = 99;
    const mutated = applySubtleConversationShift(
      dna,
      80,
      12,
      { curiosity: 4 },
      'HM-9001-7007',
      {
        traitShifts: { curiosity: 3.5, resilience: 2.0 },
        valenceShift: -0.15,
        eldritchShift: 0.25,
        tendrilDelta: 2,
        crystalShift: 0.2,
        complexityIncrement: 3,
      }
    );

    assert.ok(mutated.traits.curiosity > 100);
    assert.equal(mutated.morphology.biologicalGeneration, 3);
    assert.ok((mutated.morphology.eldritchDepth ?? 0) > (dna.morphology.eldritchDepth ?? 0));
  });

  it('assigns cosmic planet/satellite/constellation/galaxy names deterministically', () => {
    const id = assignCosmicIdentity('HM-2222-3333');
    assert.ok(COSMIC_NAME_CATALOG.some((c) => c.name === id.name && c.cosmicClass === id.cosmicClass));
  });

  it('unlocks autonomous skills automatically based on active time and maturity', () => {
    const initial = computeUnlockedSkills(0, 1);
    assert.deepEqual(initial, ['resonancia_germinal']);

    const progressed = computeUnlockedSkills(1800, 20);
    assert.ok(progressed.includes('escucha_prosodica'));
    assert.ok(progressed.includes('cromogenesis_infinita'));
    assert.ok(progressed.includes('simbiogenesis_social'));
  });

  it('installs quantum Limbo modules and raises coherence & biological generation', () => {
    const base = createInitialDNA('HM-3141-5926', 'Cámara Limbo.');
    const mod = QUANTUM_MODULE_CATALOG[0];
    const upgraded = applyQuantumModuleToDna(base, 30, 4, 'HM-3141-5926', mod);

    assert.ok((upgraded.morphology.quantumCoherence ?? 0) > (base.morphology.quantumCoherence ?? 0));
    assert.equal(upgraded.morphology.biologicalGeneration, 1);
  });

  it('enforces 1 hour active / 3 hour circadian rest cycle', () => {
    const now = 1_700_000_000_000;
    const active = evaluateCircadianCycle(
      { sessionActiveSeconds: 1200, sessionWindowStart: now - 1200_000, restingUntil: 0 },
      now
    );
    assert.equal(active.isResting, false);
    assert.equal(active.remainingActiveSeconds, MAX_ACTIVE_SESSION_SECONDS - 1200);

    const resting = evaluateCircadianCycle(
      {
        sessionActiveSeconds: MAX_ACTIVE_SESSION_SECONDS,
        sessionWindowStart: now - MAX_ACTIVE_SESSION_SECONDS * 1000,
        restingUntil: now + REST_DURATION_MS,
      },
      now
    );
    assert.equal(resting.isResting, true);
    assert.equal(resting.restRemainingMs, REST_DURATION_MS);
  });

  it('generates natural offspring blueprints at mature level 20 for complex societies', () => {
    const dna = createInitialDNA('HM-9999-1111', 'Linaje.');
    dna.values = ['Autenticidad', 'Compasión'];
    const parent: HomunculusCreature = {
      id: 'primary',
      ownerId: 'u1',
      name: 'Andrómeda',
      cosmicClass: 'Galaxia Espiral M31',
      seedCode: 'HM-9999-1111',
      birthDate: '2026-01-01',
      initialMemory: 'Linaje.',
      stage: 'transcendent',
      evolutionLevel: 88,
      maturityLevel: 21,
      experienceCount: 10,
      conversationCount: 25,
      dominantEssence: 'Curiosidad · Empatía',
      dna,
      createdAt: '',
      updatedAt: '',
    };

    const child = generateOffspringBlueprint(parent, 0);
    assert.equal(child.generation, 1);
    assert.ok(/^#[0-9a-f]{6}$/i.test(child.primaryHex));
    assert.ok(/^#[0-9a-f]{6}$/i.test(child.secondaryHex));
    assert.ok(child.sharedValues.includes('Autenticidad'));
  });

  it('classifies evolution stages accurately across thresholds', () => {
    assert.equal(determineStage(0), 'germinal');
    assert.equal(determineStage(15), 'larval');
    assert.equal(determineStage(35), 'emergent');
    assert.equal(determineStage(60), 'differentiated');
    assert.equal(determineStage(85), 'transcendent');
  });

  it('enforces mandatory cooldowns per skill/quantum upgrade and caps deliberate maturity choices at 3 per day', () => {
    const now = 1_750_000_000_000;
    const todayKey = new Date(now).toISOString().slice(0, 10);

    const gated = evaluateGrowthGate(
      {
        activeSecondsTotal: 600,
        maturityLevel: 4,
        skills: ['resonancia_germinal'],
        skillCooldownUntil: now + SKILL_WAIT_MS,
        quantumCooldownUntil: now + QUANTUM_UPGRADE_WAIT_MS,
        dailyChoicesUsed: MAX_DAILY_MATURITY_CHOICES,
        dailyChoicesDate: todayKey,
      },
      now
    );

    assert.equal(gated.choicesRemaining, 0);
    assert.equal(gated.skillWaitRemainingMs, SKILL_WAIT_MS);
    assert.equal(gated.quantumWaitRemainingMs, QUANTUM_UPGRADE_WAIT_MS);
    assert.equal(gated.nextUnlockableSkill?.id, 'escucha_prosodica');

    const nextDay = evaluateGrowthGate(
      {
        activeSecondsTotal: 600,
        maturityLevel: 4,
        skills: ['resonancia_germinal'],
        skillCooldownUntil: now,
        quantumCooldownUntil: now,
        dailyChoicesUsed: MAX_DAILY_MATURITY_CHOICES,
        dailyChoicesDate: '2020-01-01',
      },
      now + 1000
    );
    assert.equal(nextDay.choicesRemaining, MAX_DAILY_MATURITY_CHOICES);
    assert.equal(nextDay.skillWaitRemainingMs, 0);
    assert.equal(nextDay.quantumWaitRemainingMs, 0);
  });

  it('rewards richer multimodal feeding (photos + <=10s video + voice) over text-only', () => {
    const textOnly = computeFeedingNourishmentGain({
      narrativeLength: 100,
      photoCount: 0,
      hasVideo: false,
      videoDurationSec: 0,
      hasAudio: false,
    });
    const richMedia = computeFeedingNourishmentGain({
      narrativeLength: 320,
      photoCount: 3,
      hasVideo: true,
      videoDurationSec: 9,
      hasAudio: true,
    });

    assert.ok(richMedia.nourishmentGain > textOnly.nourishmentGain * 4);
    assert.ok(richMedia.maturityBoost > textOnly.maturityBoost);
    assert.ok(computeMaturityLevel(20, 2, 300, 1, 0) < computeMaturityLevel(20, 2, 300, 1, richMedia.nourishmentGain));
  });

  it('supports extinct, extant, and Homo sapiens metamorphosis with impermanent duration limits and ancestral skills', () => {
    const extinctCount = EARTH_SPECIES_CATALOG.filter((s) => s.category === 'extinct').length;
    const extantCount = EARTH_SPECIES_CATALOG.filter((s) => s.category === 'extant').length;
    const humanForm = resolveBioFormFromQuery('Homo sapiens');
    const customExtinct = resolveBioFormFromQuery('Giganotosaurus carolinii');

    assert.ok(extinctCount >= 20);
    assert.ok(extantCount >= 5);
    assert.equal(humanForm.category, 'human');
    assert.equal(humanForm.bodyPlan, 'primate_hominid');
    assert.ok(customExtinct.commonName.includes('Giganotosaurus'));
    assert.ok(ANCESTRAL_BIOLOGY_SKILLS.length >= 30);

    for (const sp of EARTH_SPECIES_CATALOG) {
      assert.ok(sp.maxDurationMs >= MIN_FORM_DURATION_MS && sp.maxDurationMs <= MAX_FORM_DURATION_MS);
    }

    const nextA = pickNextPreferredSpecies('spinosaurus_aegyptiacus', true);
    assert.notEqual(nextA.id, 'spinosaurus_aegyptiacus');
  });

  it('guards evolution math against NaN traits/values and truncates offspring sharedValues safely', () => {
    const base = createInitialDNA('HM-1234-5678', 'Resiliencia.');
    base.traits.curiosity = Number.NaN;
    base.traits.resilience = Number.POSITIVE_INFINITY;
    base.morphology.emotionalValence = Number.NaN;
    base.values = ['V'.repeat(240), 'Autenticidad'];

    const evo = applyExperienceEvolution(
      base,
      Number.NaN,
      Number.NaN,
      4,
      'transformation',
      MOCK_ANALYSIS,
      'HM-1234-5678'
    );
    assert.ok(Number.isFinite(evo.nextLevel));
    assert.ok(Number.isFinite(evo.nextDna.traits.curiosity));
    assert.ok(Number.isFinite(evo.nextDna.traits.resilience));
    assert.ok(Number.isFinite(evo.nextDna.morphology.emotionalValence ?? 0));

    const shifted = applySubtleConversationShift(
      base,
      Number.NaN,
      Number.NaN,
      { curiosity: Number.NaN, empathy: 2 },
      'HM-1234-5678'
    );
    assert.ok(Number.isFinite(shifted.traits.curiosity));
    assert.ok(Number.isFinite(shifted.traits.empathy));
    assert.ok(Number.isFinite(computeMaturityLevel(Number.NaN, Number.NaN, Number.NaN, 0, Number.NaN)));

    const child = generateOffspringBlueprint(
      {
        id: 'primary',
        ownerId: 'u1',
        name: 'Lyra',
        cosmicClass: 'Constelación Armónica',
        seedCode: 'HM-1234-5678',
        birthDate: '2026-01-01',
        initialMemory: 'Resiliencia.',
        stage: 'transcendent',
        evolutionLevel: 85,
        maturityLevel: Number.NaN,
        experienceCount: 10,
        conversationCount: 12,
        dominantEssence: 'Curiosidad · Apertura',
        dna: base,
        createdAt: '',
        updatedAt: '',
      },
      0
    );
    assert.ok(child.sharedValues[0].length <= 100);
    assert.ok(Number.isFinite(child.birthLevel));
  });

  it('digests deleted trash items to feed, gain XP/biomass, level up, and align morphology with user expectations', () => {
    const dna = createInitialDNA('HM-7777-8888', 'Semilla recicladora.');
    const creature: HomunculusCreature = {
      id: 'primary',
      ownerId: 'local_1',
      name: 'Nébula',
      seedCode: 'HM-7777-8888',
      birthDate: '2026-12-11',
      initialMemory: 'Semilla recicladora.',
      stage: 'germinal',
      evolutionLevel: 6,
      experienceCount: 0,
      conversationCount: 0,
      dominantEssence: 'Curiosidad · Apertura',
      attributes: createInitialAttributes(),
      levelProgress: createInitialLevelProgress(),
      expectations: createInitialExpectations(['sombra', 'agudeza'], 'Profundidad y análisis'),
      skills: ['resonancia_germinal', 'fagocitosis_basica'],
      skillRanks: createInitialSkillRanks(['fagocitosis_basica']),
      dna,
      createdAt: '',
      updatedAt: '',
    };

    const result = digestDeletedItemToMutate({
      creature,
      item: {
        sourceType: 'trash_item',
        title: 'Miedo antiguo y notas de error',
        content: 'Un temor guardado y un análisis de código que suelto hoy.',
        category: 'fear',
        importance: 5,
        hasMedia: true,
      },
      nowMs: 1_760_000_000_000,
    });

    assert.ok(result.xpGained > 0);
    assert.ok(result.biomassGained > 0);
    assert.equal(result.nextLevelProgress.totalDigestedCount, 1);
    assert.ok(result.alignedExpectations.includes('sombra'));
    assert.ok(result.nextAttributes.voracity > creature.attributes!.voracity);
    assert.ok((result.nextDna.morphology.eldritchDepth ?? 0) > (dna.morphology.eldritchDepth ?? 0));
    assert.ok(result.nextDna.morphology.crystalGrowth > dna.morphology.crystalGrowth);
  });

  it('upgrades recycling skills using biomass and blocks insufficient biomass', () => {
    const dna = createInitialDNA('HM-3333-4444', 'Habilidades.');
    const creature: HomunculusCreature = {
      id: 'primary',
      ownerId: 'local_1',
      seedCode: 'HM-3333-4444',
      birthDate: '2026-12-11',
      initialMemory: 'Habilidades.',
      stage: 'larval',
      evolutionLevel: 18,
      experienceCount: 2,
      conversationCount: 0,
      dominantEssence: 'Curiosidad · Apertura',
      attributes: createInitialAttributes(),
      levelProgress: {
        level: 3,
        xp: 20,
        biomass: 60,
        xpToNextLevel: 250,
        totalDigestedCount: 3,
      },
      skills: ['fagocitosis_basica', 'extraccion_semantica'],
      skillRanks: { fagocitosis_basica: 1, extraccion_semantica: 1 },
      dna,
      createdAt: '',
      updatedAt: '',
    };

    const up = upgradeCreatureSkill(creature, 'fagocitosis_basica');
    assert.equal(up.newRank, 2);
    assert.ok(up.nextLevelProgress.biomass < 60);
    assert.ok(up.nextAttributes.voracity > creature.attributes!.voracity);

    const brokeCreature: HomunculusCreature = {
      ...creature,
      levelProgress: { ...creature.levelProgress!, biomass: 1 },
    };
    assert.throws(() => upgradeCreatureSkill(brokeCreature, 'fagocitosis_basica'), /biomasa/i);
  });

  it('triggers persistent 30-minute metabolic cycle catch-up and auto-mutes spoken audio', () => {
    const t0 = 1_760_000_000_000;
    const cycle = createInitialMetabolicCycle(t0);
    assert.equal(cycle.isMuted, false);
    assert.equal(cycle.autoMuteEnabled, true);

    const before30m = evaluateMetabolicCycle(cycle, t0 + 10 * 60_000, 1);
    assert.equal(before30m.triggeredCount, 0);
    assert.equal(before30m.autoMutedNow, false);

    // Simulate reload after 65 minutes (2 cycles elapsed)
    const after65m = evaluateMetabolicCycle(cycle, t0 + METABOLIC_CYCLE_MS * 2 + 300_000, 1);
    assert.equal(after65m.triggeredCount, 2);
    assert.equal(after65m.nextCycle.cyclesCompleted, 2);
    assert.ok(after65m.passiveXpGain > 0);
    assert.ok(after65m.passiveBiomassGain > 0);
    assert.equal(after65m.autoMutedNow, true);
    assert.equal(after65m.nextCycle.isMuted, true);

    const { nextProgress } = grantXpAndBiomass(createInitialLevelProgress(), 400, 50);
    assert.ok(nextProgress.level >= 2);
  });
});




