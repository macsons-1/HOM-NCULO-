import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectGraphicsCapabilitiesSync } from '../src/graphics/GraphicsCapabilityDetector.ts';
import { GraphicsMemoryManager } from '../src/graphics/GraphicsMemoryManager.ts';
import { PROFILE_CONFIGS } from '../src/graphics/GraphicsProfileManager.ts';
import { autonomousGameDirector } from '../src/graphics/director/AutonomousGameDirector.ts';
import { GraphicsDecisionEngine } from '../src/graphics/director/GraphicsDecisionEngine.ts';
import { GraphicsStyleDirector } from '../src/graphics/director/GraphicsStyleDirector.ts';
import { PerformanceDirector } from '../src/graphics/director/PerformanceDirector.ts';
import { ResourceDirector } from '../src/graphics/director/ResourceDirector.ts';
import {
  createSeededPrng,
  getProceduralTerrainHeight,
  WorldGenerationDirector,
} from '../src/graphics/director/WorldGenerationDirector.ts';

describe('HOMÚNCULO Autonomous Game Director (AGD)', () => {
  it('generates deterministic 3D world blueprints and continuous sanctuary-safe terrain', () => {
    const styleDirector = new GraphicsStyleDirector();
    const caps = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      isSoftwareRenderer: false,
      maxTextureSize: 4096,
    });
    const directives = styleDirector.resolveStyleDirectives('realistic_evolution', caps, 0, true);

    const w1 = new WorldGenerationDirector(424242, directives);
    const w2 = new WorldGenerationDirector(424242, directives);
    const b1 = w1.getBlueprint();
    const b2 = w2.getBlueprint();

    assert.equal(b1.seed, b2.seed);
    assert.equal(b1.biome, b2.biome);
    assert.equal(b1.floraCount, b2.floraCount);
    assert.equal(b1.rockCount, b2.rockCount);
    assert.equal(b1.ruinCount, b2.ruinCount);
    assert.equal(b1.interactiveSpots.length, b2.interactiveSpots.length);

    // Center sanctuary pedestal stays smooth and safe around origin (r <= 2.1)
    const centerH = getProceduralTerrainHeight(0, 0, b1);
    const innerEdgeH = getProceduralTerrainHeight(1.4, 1.0, b1);
    assert.equal(centerH, 0);
    assert.equal(innerEdgeH, 0);

    // Deterministic seeded PRNG produces identical sequences
    const rngA = createSeededPrng(987654);
    const rngB = createSeededPrng(987654);
    assert.equal(rngA(), rngB());
    assert.equal(rngA(), rngB());
  });

  it('maps visual profiles (RETRO PS1, REALISTIC EVOLUTION, CINEMATIC MAX) with hardware caps', () => {
    const styleDirector = new GraphicsStyleDirector();
    const midCaps = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      isSoftwareRenderer: false,
      maxTextureSize: 4096,
      deviceMemoryGb: 4,
      hardwareConcurrency: 6,
      viewportWidth: 390,
      viewportHeight: 844,
    });

    const retro = styleDirector.resolveStyleDirectives('retro_ps1', midCaps, 0, true);
    const realistic = styleDirector.resolveStyleDirectives('realistic_evolution', midCaps, 0, true);
    const cinematic = styleDirector.resolveStyleDirectives('cinematic_max', midCaps, 0, true);

    assert.equal(retro.maxTextureResolution, 256);
    assert.equal(retro.bloomScale, 0);
    assert.ok(retro.fogDensityMultiplier > realistic.fogDensityMultiplier);
    assert.ok(cinematic.maxInstancedProps >= realistic.maxInstancedProps);
    assert.ok(cinematic.bloomScale > realistic.bloomScale);
    assert.equal(styleDirector.mapProfileToArtisticStyle('retro_ps1'), 'retro_ps1');
    assert.equal(styleDirector.mapProfileToArtisticStyle('realistic_evolution'), 'cinematic_realism');
    assert.equal(styleDirector.mapProfileToArtisticStyle('cinematic_max'), 'stylized_next_gen');
  });

  it('guards against optimization loops with circuit breaker and detects faulty change rollback', () => {
    const engine = new GraphicsDecisionEngine();
    const perfDirector = new PerformanceDirector();
    const mm = new GraphicsMemoryManager();
    const resourceDirector = new ResourceDirector(mm);
    const styleDirector = new GraphicsStyleDirector();
    const caps = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      isSoftwareRenderer: false,
      maxTextureSize: 4096,
    });
    const directives = styleDirector.resolveStyleDirectives('realistic_evolution', caps, 0, true);
    const worldDir = new WorldGenerationDirector(333111, directives);

    const perfEval = perfDirector.evaluate(
      {
        averageFps: 19,
        currentFps: 18,
        averageFrameTimeMs: 52,
        p95FrameTimeMs: 58,
        fpsVariance: 12,
        droppedFrames: 20,
        contextLossCount: 0,
        thermalPressure: 'throttled',
        totalMeasuredFrames: 120,
        isPaused: false,
      },
      { ...PROFILE_CONFIGS.enhanced },
      { width: 800, height: 600, pixelRatio: 1.5 }
    );
    assert.equal(perfEval.pressureState, 'critical');

    const resourceBudget = resourceDirector.evaluateBudget(caps);

    // Faulty change caused steep drop right after config change -> proposes rollback
    const rollbackProposal = engine.evaluate({
      autoManageEnabled: true,
      isSuspended: false,
      perfOutcome: perfEval,
      resourceBudget,
      worldBlueprint: worldDir.getBlueprint(),
      maxPropsCap: directives.maxInstancedProps,
      currentStepLevel: 1,
      canRollbackConfig: true,
      lastConfigChangedAtMs: 5_000,
      preChangeFps: 56,
      nowMs: 8_000,
    });
    assert.equal(rollbackProposal.type, 'revert_faulty_change');

    // Sustained downscale loop trips circuit breaker after max actions in window (max 6)
    let actionCount = 0;
    for (let t = 20_000; t <= 42_000; t += 2_000) {
      const p = engine.evaluate({
        autoManageEnabled: true,
        isSuspended: false,
        perfOutcome: perfEval,
        resourceBudget,
        worldBlueprint: worldDir.getBlueprint(),
        maxPropsCap: directives.maxInstancedProps,
        currentStepLevel: 0,
        canRollbackConfig: false,
        lastConfigChangedAtMs: 0,
        preChangeFps: null,
        nowMs: t,
      });
      if (p.type !== 'noop') actionCount += 1;
    }
    assert.ok(actionCount >= 1 && actionCount <= 6);
  });

  it('coordinates creature continuity, visual profile rollback, world variation, and background suspension', () => {
    autonomousGameDirector.setAutoManageEnabled(true);
    autonomousGameDirector.reportCreatureTelemetry({
      name: 'Nereida',
      stage: 'emergent',
      bioFormName: 'Tiktaalik',
      level: 4,
      biomass: 310,
      energyPct: 88,
      isResting: false,
      isSpeaking: false,
    });

    const initialWorld = autonomousGameDirector.generateNewWorldSeed(515151, 'bioluminescent_grove');
    assert.equal(initialWorld.seed, 515151);
    assert.equal(initialWorld.biome, 'bioluminescent_grove');

    autonomousGameDirector.setVisualProfile('retro_ps1');
    let snap = autonomousGameDirector.getSnapshot();
    assert.equal(snap.visualProfile, 'retro_ps1');
    assert.equal(snap.creature.identityPreserved, true);
    assert.equal(snap.creature.name, 'Nereida');
    assert.equal(snap.canRollbackConfig, true);

    const rolledBack = autonomousGameDirector.rollbackLastChange();
    assert.equal(rolledBack, true);
    snap = autonomousGameDirector.getSnapshot();
    assert.equal(snap.creature.name, 'Nereida');
    assert.equal(snap.creature.identityPreserved, true);

    const varied = autonomousGameDirector.triggerEnvironmentalVariation();
    assert.equal(varied.seed, 515151);

    autonomousGameDirector.reportLifecycleSuspended(true);
    assert.equal(autonomousGameDirector.getSnapshot().status, 'suspended');
    assert.equal(autonomousGameDirector.getSnapshot().subsystems.graphics, 'suspended');

    autonomousGameDirector.reportLifecycleSuspended(false);
    assert.notEqual(autonomousGameDirector.getSnapshot().status, 'suspended');
  });
});
