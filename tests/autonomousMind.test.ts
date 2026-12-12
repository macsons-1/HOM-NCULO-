import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AutonomousAction,
  AutonomousCreatureMind,
  buildSensoryInputFromWorld,
  computeUnlockedSkillsForLevel,
  EvolutionarySkill,
} from '../src/engine/autonomousMindEngine.ts';
import { createInitialEcosystemState } from '../src/engine/ecosystemEngine.ts';

describe('HOMÚNCULO Autonomous Utility AI, Evolutionary GPU Skills & Steering', () => {
  it('unlocks EvolutionarySkills and GPU flag bitmasks at target levels', () => {
    const lv1 = computeUnlockedSkillsForLevel(1);
    assert.equal(lv1.skills.length, 0);
    assert.equal(lv1.gpuSkillFlags, 0);

    const lv4 = computeUnlockedSkillsForLevel(4);
    assert.ok(lv4.skills.includes(EvolutionarySkill.BIOLUMINESCENCE_PULSE));
    assert.ok(lv4.skills.includes(EvolutionarySkill.OPTICAL_MIMICRY));
    assert.equal(lv4.gpuSkillFlags, (1 << 0) | (1 << 1));

    const lv10 = computeUnlockedSkillsForLevel(10);
    assert.equal(lv10.skills.length, 5);
    assert.equal(lv10.gpuSkillFlags, 0b11111);
  });

  it('flees from nearby dangerous threat and steers away from threat vector', () => {
    const mind = new AutonomousCreatureMind(42);
    mind.syncLevelAndWeights(5, { cautionWeight: 0.9, curiosityWeight: 0.3 });
    mind.posX = 0;
    mind.posZ = 0;

    let snap = mind.thinkAndAct(
      0.05,
      1.2,
      {
        nearestFoodDistance: 0.9,
        nearestThreatDistance: 0.08,
        nearestAllyDistance: 0.85,
        noveltyInArea: 0.2,
        threatDirX: 1,
        threatDirZ: 0,
      },
      { arenaLimit: 2.8, allowLocomotion: true }
    );
    for (let i = 1; i <= 8; i++) {
      snap = mind.thinkAndAct(
        0.05,
        1.2 + i * 0.05,
        {
          nearestFoodDistance: 0.9,
          nearestThreatDistance: 0.08,
          nearestAllyDistance: 0.85,
          noveltyInArea: 0.2,
          threatDirX: 1,
          threatDirZ: 0,
        },
        { arenaLimit: 2.8, allowLocomotion: true }
      );
    }

    assert.equal(snap.action, AutonomousAction.FLEE_FROM_THREAT);
    assert.ok(snap.posX < 0, 'Creature should move away from +X predator');
    assert.ok(snap.mimicryFactor > 0, 'Optical mimicry activates under threat at level 5');
  });

  it('forages toward nearby food orb when hungry', () => {
    const mind = new AutonomousCreatureMind(7);
    mind.syncLevelAndWeights(2, { cautionWeight: 0.4, curiosityWeight: 0.2 });
    mind.energy = 0.22;
    mind.posX = 0;
    mind.posZ = 0;

    let snap = mind.thinkAndAct(
      0.05,
      0.8,
      {
        nearestFoodDistance: 0.08,
        nearestThreatDistance: 0.95,
        nearestAllyDistance: 0.9,
        noveltyInArea: 0.1,
        foodDirX: 0,
        foodDirZ: 1,
      },
      { arenaLimit: 2.8, allowLocomotion: true }
    );
    for (let i = 1; i <= 8; i++) {
      snap = mind.thinkAndAct(
        0.05,
        0.8 + i * 0.05,
        {
          nearestFoodDistance: 0.08,
          nearestThreatDistance: 0.95,
          nearestAllyDistance: 0.9,
          noveltyInArea: 0.1,
          foodDirX: 0,
          foodDirZ: 1,
        },
        { arenaLimit: 2.8, allowLocomotion: true }
      );
    }

    assert.equal(snap.action, AutonomousAction.FORAGE_ENERGY);
    assert.ok(snap.posZ > 0, 'Creature should swim toward +Z food orb');
  });

  it('applies cellular regeneration and echolocation sonar pulse at level 8+', () => {
    const mind = new AutonomousCreatureMind(9);
    mind.syncLevelAndWeights(8);
    mind.energy = 0.5;

    const snap = mind.thinkAndAct(
      0.08,
      2.0,
      {
        nearestFoodDistance: 0.8,
        nearestThreatDistance: 0.9,
        nearestAllyDistance: 0.8,
        noveltyInArea: 0.4,
      },
      { allowLocomotion: false, isResting: false }
    );

    assert.ok(snap.unlockedSkills.includes(EvolutionarySkill.CELLULAR_REGENERATION));
    assert.ok(snap.unlockedSkills.includes(EvolutionarySkill.ECHOLOCATION));
    assert.ok(snap.sonarPulse > 0);
  });

  it('ignores evaded predators and detects active threats in buildSensoryInputFromWorld', () => {
    const eco = createInitialEcosystemState();
    eco.dangerousCreatures = eco.dangerousCreatures.map((d, i) => ({
      ...d,
      isEvaded: i !== 0,
      posX: i === 0 ? 1.5 : 0.2,
      posZ: 0,
    }));

    const sensors = buildSensoryInputFromWorld({
      creatureX: 0,
      creatureZ: 0,
      arenaRadius: 7.5,
      ecosystem: eco,
    });

    // Nearest unevaded predator is at distance 1.5 / 7.5 = 0.2 (not the evaded one at 0.2/7.5)
    assert.ok(Math.abs(sensors.nearestThreatDistance - 0.2) < 0.01);
    assert.ok((sensors.threatDirX ?? 0) > 0.9);
  });

  it('curves smoothly at arena boundary without abrupt angle snaps', () => {
    const mind = new AutonomousCreatureMind(12);
    mind.posX = 2.79;
    mind.posZ = 0;
    mind.angle = 0; // heading outward along +X

    const snap = mind.thinkAndAct(
      0.016,
      1.0,
      {
        nearestFoodDistance: 0.9,
        nearestThreatDistance: 0.9,
        nearestAllyDistance: 0.9,
        noveltyInArea: 0.4,
      },
      { arenaLimit: 2.8, allowLocomotion: true }
    );

    // Position is softly clamped within arenaLimit, and angle turns smoothly (not an instant 180° PI jump)
    assert.ok(Math.hypot(snap.posX, snap.posZ) <= 2.8001);
    assert.ok(Math.abs(snap.angle) < Math.PI * 0.5, 'Boundary turn should be gradual per frame');
  });
});
