import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { AdaptiveQualityEngine } from '../src/graphics/AdaptiveQualityEngine.ts';
import { FramePerformanceMonitor } from '../src/graphics/FramePerformanceMonitor.ts';
import {
  classifyCapabilityTier,
  detectGraphicsCapabilitiesSync,
} from '../src/graphics/GraphicsCapabilityDetector.ts';
import { GraphicsLifecycleManager } from '../src/graphics/GraphicsLifecycleManager.ts';
import { GraphicsMemoryManager } from '../src/graphics/GraphicsMemoryManager.ts';
import {
  assessProfileCompatibility,
  buildProfileConfig,
  PROFILE_CONFIGS,
  recommendProfileForCapabilities,
} from '../src/graphics/GraphicsProfileManager.ts';
import { resolveHybridBackendDecision } from '../src/graphics/NeuralGraphicsCore.ts';

describe('HOMÚNCULO Neural Graphics Engine', () => {
  it('classifies capability tiers honestly without inventing hidden device metrics', () => {
    const headlessReport = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      isSoftwareRenderer: false,
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      maxTextureSize: 4096,
      probeDurationMs: 2.2,
    });

    assert.equal(headlessReport.deviceMemoryGb, null);
    assert.equal(headlessReport.hardwareConcurrency, null);
    assert.ok(['mid', 'high', 'flagship'].includes(headlessReport.capabilityTier));

    const softwareTier = classifyCapabilityTier({
      webgl2Supported: true,
      isSoftwareRenderer: true,
      maxTextureSize: 8192,
      deviceMemoryGb: 16,
      hardwareConcurrency: 12,
      webgpuAdapterAvailable: false,
      probeDurationMs: 1.5,
      isMobileViewport: false,
    });
    assert.equal(softwareTier, 'low');
  });

  it('evaluates 5 profiles + AUTO and emits warning when manual preset exceeds hardware ceiling', () => {
    const lowCaps = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      isSoftwareRenderer: true,
      maxTextureSize: 2048,
    });

    assert.equal(recommendProfileForCapabilities(lowCaps), 'compatibility');
    const warnAssessment = assessProfileCompatibility('neural_max', lowCaps);
    assert.equal(warnAssessment.exceedsCapability, true);
    assert.ok(warnAssessment.warningMessage && warnAssessment.warningMessage.length > 20);
    assert.equal(warnAssessment.recommended, 'compatibility');

    const autoAssessment = assessProfileCompatibility('auto', lowCaps);
    assert.equal(autoAssessment.exceedsCapability, false);
    assert.equal(autoAssessment.effective, 'compatibility');

    const retroCfg = buildProfileConfig('ultra', lowCaps, 'retro_ps1');
    assert.equal(retroCfg.textureSize, 256);
    assert.equal(retroCfg.bloomEnabled, false);
    assert.ok(retroCfg.resolutionScale <= 0.46);
  });

  it('tracks real frame telemetry, dropped frames, and indirect thermal pressure in FramePerformanceMonitor', () => {
    const monitor = new FramePerformanceMonitor(30);
    for (let i = 0; i < 25; i++) {
      monitor.recordFrame(16.6, 60);
    }
    let snap = monitor.getSnapshot();
    assert.ok(snap.averageFps >= 58);
    assert.equal(snap.thermalPressure, 'normal');

    monitor.setPaused(true);
    monitor.recordFrame(100, 60);
    assert.equal(monitor.getSnapshot().totalMeasuredFrames, 25);

    monitor.setPaused(false);
    for (let i = 0; i < 55; i++) {
      monitor.recordFrame(42, 60);
    }
    snap = monitor.getSnapshot();
    assert.ok(snap.averageFps < 30);
    assert.ok(snap.droppedFrames >= 55);
    assert.notEqual(snap.thermalPressure, 'normal');
  });

  it('applies hysteresis in AdaptiveQualityEngine and steps down safely before recovering', () => {
    const engine = new AdaptiveQualityEngine(100);
    const monitor = new FramePerformanceMonitor(24);
    const baseCfg = { ...PROFILE_CONFIGS.ultra };

    // Populate sustained low FPS frames
    for (let i = 0; i < 24; i++) {
      monitor.recordFrame(42, 60);
    }
    const lowMetrics = monitor.getSnapshot();

    // First 2 evaluations build streak (hysteresis prevents immediate flip)
    let dec = engine.evaluate(lowMetrics, baseCfg, true, 1000);
    assert.equal(dec.stepLevel, 0);
    dec = engine.evaluate(lowMetrics, baseCfg, true, 1200);
    assert.equal(dec.stepLevel, 0);
    dec = engine.evaluate(lowMetrics, baseCfg, true, 1400);
    assert.equal(dec.stepLevel, 1);
    assert.equal(dec.effectiveConfig.softboxesEnabled, false);

    // Step down further under sustained load
    for (let t = 2000; t <= 4200; t += 250) {
      dec = engine.evaluate(lowMetrics, baseCfg, true, t);
    }
    assert.ok(dec.stepLevel >= 3);
    assert.ok(dec.effectiveConfig.particleDensity < baseCfg.particleDensity);

    // Recover smoothly when FPS returns to 60 and thermal pressure clears
    monitor.reset();
    for (let i = 0; i < 24; i++) {
      monitor.recordFrame(15.8, 60);
    }
    const goodMetrics = monitor.getSnapshot();
    const prevStep = engine.getStepLevel();
    for (let t = 5000; t <= 12000; t += 300) {
      dec = engine.evaluate(goodMetrics, baseCfg, true, t);
    }
    assert.ok(dec.stepLevel < prevStep);
  });

  it('prevents premature disposal of shared GPU resources in GraphicsMemoryManager', () => {
    const mm = new GraphicsMemoryManager();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    let disposedCount = 0;
    const origDispose = geo.dispose.bind(geo);
    geo.dispose = () => {
      disposedCount += 1;
      origDispose();
    };

    mm.trackGeometry(geo, 'shared-a');
    mm.trackGeometry(geo, 'shared-b');
    assert.equal(mm.getSnapshot().trackedGeometries, 1);

    mm.releaseGeometry(geo);
    assert.equal(disposedCount, 0);
    assert.equal(mm.getSnapshot().trackedGeometries, 1);

    mm.releaseGeometry(geo);
    assert.equal(disposedCount, 1);
    assert.equal(mm.getSnapshot().trackedGeometries, 0);
  });

  it('suspends and resumes cleanly via GraphicsLifecycleManager and resolves honest hybrid backend', () => {
    let pauses = 0;
    let resumes = 0;
    const lifecycle = new GraphicsLifecycleManager({
      onPause: () => {
        pauses += 1;
      },
      onResume: () => {
        resumes += 1;
      },
      onContextLost: () => {},
      onContextRestored: () => {},
    });

    lifecycle.setVisibilityStateForTest(true);
    assert.equal(lifecycle.isSuspended(), true);
    assert.equal(pauses, 1);

    lifecycle.setVisibilityStateForTest(false);
    assert.equal(lifecycle.isSuspended(), false);
    assert.equal(resumes, 1);
    lifecycle.dispose();

    const caps = detectGraphicsCapabilitiesSync({
      webgl2Supported: true,
      webgpuAdapterAvailable: true,
      isSoftwareRenderer: false,
      maxTextureSize: 8192,
    });
    const backend = resolveHybridBackendDecision(caps, 'ultra');
    assert.equal(backend.activeBackend, 'webgl2');
    assert.equal(backend.webgpuCompatibleWithCurrentShaders, false);
  });
});
