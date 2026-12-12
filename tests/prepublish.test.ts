import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Response } from 'express';
import { verifyLocalSession, type LocalSessionRequest } from '../server/authMiddleware.ts';
import { createInitialAttributes, createInitialDNA } from '../src/engine/evolutionEngine.ts';
import { hashPasswordWithSalt, normalizeUsername } from '../src/services/localAuthService.ts';
import { resolveBiologicalPattern } from '../src/three/biologicalTextures.ts';
import {
  buildCreatureVisualState,
  resolveCreatureArchetype,
} from '../src/three/realistCreatureRig.ts';
import type { BioFormBlueprint } from '../src/types/homunculus.ts';

interface MockResponseState {
  statusCode: number;
  body: unknown;
}

function createMockReq(headers: Record<string, string | undefined>): LocalSessionRequest {
  const normalized: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[k.toLowerCase()] = v;
  }
  return {
    header(name: string): string | undefined {
      return normalized[name.toLowerCase()];
    },
  } as LocalSessionRequest;
}

function createMockRes(): { res: Response; state: MockResponseState } {
  const state: MockResponseState = { statusCode: 200, body: null };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

describe('HOMÚNCULO Pre-Publish Security, Auth & Three.js Texture Selection', () => {
  it('rejects missing or malformed local session headers with 401', () => {
    const reqMissing = createMockReq({});
    const { res: resMissing, state: stateMissing } = createMockRes();
    let calledMissing = false;
    verifyLocalSession(reqMissing, resMissing, () => {
      calledMissing = true;
    });
    assert.equal(calledMissing, false);
    assert.equal(stateMissing.statusCode, 401);

    const reqInvalid = createMockReq({ 'x-homunculus-uid': '../bad' });
    const { res: resInvalid, state: stateInvalid } = createMockRes();
    let calledInvalid = false;
    verifyLocalSession(reqInvalid, resInvalid, () => {
      calledInvalid = true;
    });
    assert.equal(calledInvalid, false);
    assert.equal(stateInvalid.statusCode, 401);
  });

  it('accepts well-formed local device session headers and populates req.localUid & req.localUsername', () => {
    const req = createMockReq({
      'x-homunculus-uid': 'local_user_abc123',
      'x-homunculus-username': 'explorador.uno',
    });
    const { res } = createMockRes();
    let nextCalled = false;
    verifyLocalSession(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.localUid, 'local_user_abc123');
    assert.equal(req.localUsername, 'explorador.uno');
  });

  it('normalizes local usernames and generates deterministic SHA-256 salted password hashes', async () => {
    assert.equal(normalizeUsername('  Explorador Uno! '), 'explorador.uno');

    const h1 = await hashPasswordWithSalt('claveSegura2026', 'salt_aaa111');
    const h2 = await hashPasswordWithSalt('claveSegura2026', 'salt_aaa111');
    const h3 = await hashPasswordWithSalt('claveSegura2026', 'salt_bbb222');

    assert.equal(h1.length, 64);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
  });

  it('selects deterministic PBR biological patterns from morphology, attributes, and bioForm', () => {
    const baseDna = createInitialDNA('seed-pbr-test', 'memoria inicial de prueba');
    const baseAttrs = createInitialAttributes();

    assert.equal(
      resolveBiologicalPattern({ ...baseDna.morphology, emotionalValence: 0, coreForm: 0.4, symmetry: 0.5 }, null, baseAttrs),
      'organic_pores'
    );

    assert.equal(
      resolveBiologicalPattern(baseDna.morphology, null, { ...baseAttrs, resilience: 40 }),
      'carapace'
    );

    assert.equal(
      resolveBiologicalPattern({ ...baseDna.morphology, emotionalValence: -0.45 }, null, baseAttrs),
      'abyssal'
    );

    assert.equal(
      resolveBiologicalPattern({ ...baseDna.morphology, symmetry: 0.85, coreForm: 0.5 }, null, baseAttrs),
      'stripes'
    );

    const dinoForm = {
      id: 'tyrannosaurus',
      bodyPlan: 'theropod_apex',
      traits: {},
    } as unknown as BioFormBlueprint;
    assert.equal(resolveBiologicalPattern(baseDna.morphology, dinoForm, baseAttrs), 'scales');
  });

  it('derives CreatureVisualState cleanly from creature state, biomass, mute status, and bioForm archetype', () => {
    const baseDna = createInitialDNA('seed-rig-test', 'origen libre');
    const baseAttrs = createInitialAttributes();

    const speakingState = buildCreatureVisualState({
      morphology: baseDna.morphology,
      stage: 'emergent',
      attributes: baseAttrs,
      level: 8,
      biomass: 120,
      isSpeaking: true,
      isMuted: false,
      isResting: false,
      inLimbo: false,
    });
    assert.equal(speakingState.behaviorMode, 'speak');
    assert.equal(speakingState.biomass, 120);
    assert.equal(speakingState.isMuted, false);
    assert.ok(speakingState.limbCount >= 2 && speakingState.limbCount <= 8);

    const mutedRestState = buildCreatureVisualState({
      morphology: baseDna.morphology,
      stage: 'transcendent',
      attributes: { ...baseAttrs, resilience: 45 },
      level: 20,
      biomass: 300,
      isSpeaking: true,
      isMuted: true,
      isResting: true,
      inLimbo: false,
    });
    assert.equal(mutedRestState.behaviorMode, 'rest');
    assert.equal(mutedRestState.pattern, 'carapace');

    const cephaForm = {
      id: 'kraken',
      bodyPlan: 'cephalopod_mollusk',
      primaryHex: '#102030',
      secondaryHex: '#204060',
      accentHex: '#38bdf8',
      scaleFactor: 1.25,
      traits: {},
    } as unknown as BioFormBlueprint;
    assert.equal(resolveCreatureArchetype(baseDna.morphology, cephaForm), 'cephalopod');
  });
});
