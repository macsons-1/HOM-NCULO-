import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeMetadata, type FileMetadataResult } from '../src/utils/fileMetadata.ts';
import { isNativeDeletionAvailable, deleteOriginals } from '../src/services/deletionBridge.ts';
import { EARTH_SPECIES_CATALOG } from '../src/engine/evolutionEngine.ts';

describe('HOMÚNCULO Reinvention & Curation Unit Tests', () => {
  it('describes metadata compactly and accurately', () => {
    const meta: FileMetadataResult = {
      name: 'recuerdo_abismo.png',
      extension: 'png',
      mimeType: 'image/png',
      sizeBytes: 2048576,
      lastModifiedIso: new Date().toISOString(),
      widthPx: 1920,
      heightPx: 1080,
    };

    const text = describeMetadata(meta);
    assert.ok(text.includes('recuerdo_abismo.png'));
    assert.ok(text.includes('.PNG'));
    assert.ok(text.includes('2.0 MB') || text.includes('2 MB'));
    assert.ok(text.includes('[1920×1080px]'));
  });

  it('deletionBridge reports native unavailable on web and never simulates deletion', async () => {
    assert.equal(isNativeDeletionAvailable(), false);

    const res = await deleteOriginals(['content://media/external/images/media/123'], 'system_trash');
    assert.deepEqual(res.deletedUris, []);
    assert.deepEqual(res.failedUris, ['content://media/external/images/media/123']);
    assert.equal(res.mode, 'system_trash');
  });

  it('contains reliable reference catalog species in EARTH_SPECIES_CATALOG', () => {
    const human = EARTH_SPECIES_CATALOG.find((s) => s.id === 'homo_sapiens_sapiens');
    assert.ok(human);
    assert.equal(human.category, 'human');

    const ediacaran = EARTH_SPECIES_CATALOG.find((s) => s.id === 'dickinsonia_costata');
    assert.ok(ediacaran);
    assert.equal(ediacaran.category, 'extinct');
  });

  it('deterministic candidate scoring formula correctly ranks candidates', () => {
    interface Candidate {
      name: string;
      polyCount: number;
      hasPbr: boolean;
      hasRig: boolean;
      anatomyScore: number;
      hasValidLicense: boolean;
    }

    const scoreCandidate = (c: Candidate): number => {
      let score = 100;
      if (c.polyCount > 50000) score -= 40;
      if (!c.hasPbr) score -= 30;
      if (!c.hasRig) score -= 25;
      score += (c.anatomyScore / 10) * 20;
      if (!c.hasValidLicense) score = 0;
      return Math.max(0, score);
    };

    const perfectCandidate: Candidate = {
      name: 'Australopithecus robustus',
      polyCount: 24000,
      hasPbr: true,
      hasRig: true,
      anatomyScore: 9,
      hasValidLicense: true,
    };

    const heavyCandidate: Candidate = {
      name: 'Titanis walleri',
      polyCount: 85000,
      hasPbr: true,
      hasRig: true,
      anatomyScore: 8,
      hasValidLicense: true,
    };

    const unlicensedCandidate: Candidate = {
      name: 'Stolen Asset',
      polyCount: 15000,
      hasPbr: true,
      hasRig: true,
      anatomyScore: 10,
      hasValidLicense: false,
    };

    assert.ok(scoreCandidate(perfectCandidate) > scoreCandidate(heavyCandidate));
    assert.equal(scoreCandidate(unlicensedCandidate), 0);
  });
});
