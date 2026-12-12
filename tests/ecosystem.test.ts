import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createInitialEcosystemState,
  evaluateMemoryEvasion,
  stepEcosystemSupervisorCycle,
} from '../src/engine/ecosystemEngine.ts';
import { createInitialDNA } from '../src/engine/evolutionEngine.ts';
import type { HomunculusCreature } from '../src/types/homunculus.ts';

function buildMockCreature(resilienceOverride = 55): HomunculusCreature {
  const dna = createInitialDNA('HM-ECOSYS-1', 'Semilla del mundo consciente.');
  dna.traits.resilience = resilienceOverride;
  return {
    id: 'primary',
    ownerId: 'local-test',
    name: 'Aurelia',
    seedCode: 'HM-ECOSYS-1',
    birthDate: new Date().toISOString(),
    initialMemory: 'Semilla del mundo consciente.',
    stage: 'differentiated',
    evolutionLevel: 12,
    maturityLevel: 12,
    experienceCount: 5,
    conversationCount: 4,
    dominantEssence: 'Equilibrio',
    dna,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('HOMÚNCULO Conscious Ecosystem, Social Patterns & Memory Evasion', () => {
  it('initializes communities with modern social patterns, conscious flora/arachnids, and dangerous predators', () => {
    const eco = createInitialEcosystemState();
    assert.ok(eco.communities.length >= 5);
    assert.ok(eco.communities.some((c) => c.kind === 'echo_chamber'));
    assert.ok(eco.communities.some((c) => c.kind === 'hyper_burnout'));
    assert.ok(eco.communities.some((c) => c.kind === 'symbiotic_care'));

    assert.ok(eco.consciousEntities.some((e) => e.kind === 'flora_sentient'));
    assert.ok(eco.consciousEntities.some((e) => e.kind === 'arachnid_weaver'));
    assert.ok(eco.dangerousCreatures.length >= 3);
    assert.ok(eco.supervisorDirective.length > 20);
  });

  it('evades dangerous creature peacefully when memory wisdom resonates with its weakness', () => {
    const eco = createInitialEcosystemState();
    const shadowDread = eco.dangerousCreatures.find((d) => d.threatKind === 'shadow_dread')!;
    const creature = buildMockCreature(60);

    const res = evaluateMemoryEvasion(creature, shadowDread, {
      type: 'experience',
      title: 'Superar el miedo con resiliencia y coraje',
      contentOrSummary: 'Aprendí a mantenerme firme y aceptar la prueba difícil con esperanza.',
      valuesOrKeywords: ['Coraje', 'Resiliencia'],
    });

    assert.equal(res.success, true);
    assert.ok(res.biomassReward > 10);
    assert.ok(res.xpReward > 20);
    assert.equal(res.traitBoost, 'resilience');
  });

  it('rejects evasion if trait is very low and memory lacks thematic affinity', () => {
    const eco = createInitialEcosystemState();
    const shadowDread = eco.dangerousCreatures.find((d) => d.threatKind === 'shadow_dread')!;
    const creature = buildMockCreature(18);

    const res = evaluateMemoryEvasion(creature, shadowDread, {
      type: 'recycled_waste',
      title: 'archivo_borroso.tmp',
      contentOrSummary: 'Archivo temporal sin contexto emocional',
      valuesOrKeywords: [],
    });

    assert.equal(res.success, false);
    assert.ok(res.newTension > 60);
  });

  it('updates communities, conscious flora/arachnids, and tension on supervisor cycle step', () => {
    const eco = createInitialEcosystemState();
    const creature = buildMockCreature(70);
    creature.dna.traits.empathy = 80;
    creature.dna.traits.openness = 75;
    creature.dna.traits.prudence = 78;

    const next = stepEcosystemSupervisorCycle(eco, creature, [], []);
    const nextEcho = next.communities.find((c) => c.kind === 'echo_chamber')!;
    const prevEcho = eco.communities.find((c) => c.kind === 'echo_chamber')!;

    assert.ok(nextEcho.resonanceLevel < prevEcho.resonanceLevel);
    assert.ok(next.supervisorDirective.includes('Tensión global'));
  });
});
