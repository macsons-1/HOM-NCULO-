import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import JSZip from 'jszip';
import * as THREE from 'three';
import {
  isAllowedSketchfabArchiveUrl,
  isValidSketchfabUid,
  sanitizeSketchfabKeyword,
} from '../server/sketchfabService.ts';
import {
  extractGltfArchiveFromZip,
  fetchRandomSketchfabEvolutionModel,
  pickSketchfabKeyword,
  SKETCHFAB_ORGANIC_KEYWORDS,
} from '../src/services/sketchfabService.ts';
import {
  applyMutationToStoredMeshes,
  collectAndNormalizeLoadedModel,
  computeEffectiveBloomConfig,
} from '../src/three/sketchfabModelHelper.ts';

describe('Sketchfab Integration & JSZip 3D Pipeline', () => {
  it('validates Sketchfab UIDs, keywords, and SSRF-safe archive URLs', () => {
    assert.equal(isValidSketchfabUid('7w7pAfrCfjovwyEC'), true);
    assert.equal(isValidSketchfabUid('abc123def4567890abcd1234ef567890'), true);
    assert.equal(isValidSketchfabUid('../etc/passwd'), false);
    assert.equal(isValidSketchfabUid('short'), false);

    assert.equal(sanitizeSketchfabKeyword('  Opabinia!! <script> '), 'opabinia script');
    assert.equal(sanitizeSketchfabKeyword(''), SKETCHFAB_ORGANIC_KEYWORDS[0]);

    assert.equal(
      isAllowedSketchfabArchiveUrl('https://sketchfab-prod-media.s3.amazonaws.com/archives/model.zip'),
      true
    );
    assert.equal(
      isAllowedSketchfabArchiveUrl('https://media.sketchfab.com/models/abc/gltf.zip'),
      true
    );
    assert.equal(isAllowedSketchfabArchiveUrl('http://sketchfab.com/model.zip'), false);
    assert.equal(isAllowedSketchfabArchiveUrl('https://127.0.0.1/secret.zip'), false);
    assert.equal(isAllowedSketchfabArchiveUrl('https://169.254.169.254/latest/meta-data'), false);
    assert.equal(isAllowedSketchfabArchiveUrl('https://user:pass@media.sketchfab.com/a.zip'), false);
    assert.equal(isAllowedSketchfabArchiveUrl('https://evil.example.org/payload.zip'), false);
  });

  it('picks organic and marine keywords from hints and fallback pool', () => {
    assert.equal(pickSketchfabKeyword('Medusa abisal'), 'jellyfish');
    assert.equal(pickSketchfabKeyword('Trilobite fosil'), 'trilobite');
    assert.equal(pickSketchfabKeyword('Opabinia regalis'), 'opabinia');
    assert.equal(pickSketchfabKeyword('Célula germinal'), 'cell');
    assert.equal(pickSketchfabKeyword('Microorganismo'), 'microorganism');
    assert.equal(pickSketchfabKeyword('Crustáceo marino'), 'crustacean');

    const picked = pickSketchfabKeyword(undefined, () => 0.5);
    assert.ok((SKETCHFAB_ORGANIC_KEYWORDS as readonly string[]).includes(picked));
  });

  it('extracts .gltf, .bin, and textures with JSZip and maps URLs via THREE.LoadingManager', async () => {
    const zip = new JSZip();
    zip.file(
      'organism/scene.gltf',
      JSON.stringify({
        asset: { version: '2.0' },
        buffers: [{ uri: 'scene.bin', byteLength: 8 }],
      })
    );
    zip.file('organism/scene.bin', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
    zip.file('organism/textures/chitin_baseColor.png', new Uint8Array([137, 80, 78, 71]));

    const zipBytes = await zip.generateAsync({ type: 'uint8array' });

    const created: string[] = [];
    const revoked: string[] = [];
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    let seq = 0;

    URL.createObjectURL = () => {
      const url = `blob:homunculus-test/${++seq}`;
      created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
    };

    try {
      const extracted = await extractGltfArchiveFromZip(zipBytes);
      assert.equal(extracted.rootFileName, 'organism/scene.gltf');
      assert.equal(extracted.isBinaryGlb, false);
      assert.equal(extracted.fileCount, 3);
      assert.ok(extracted.rootObjectUrl.startsWith('blob:homunculus-test/'));

      const binUrl = extracted.resolveAssetUrl('./scene.bin');
      const texUrl = extracted.resolveAssetUrl('textures/chitin_baseColor.png');
      const encodedTexUrl = extracted.resolveAssetUrl('textures%2Fchitin_baseColor.png');

      assert.ok(binUrl.startsWith('blob:homunculus-test/'));
      assert.ok(texUrl.startsWith('blob:homunculus-test/'));
      assert.equal(texUrl, encodedTexUrl);
      assert.notEqual(binUrl, extracted.rootObjectUrl);

      const manager = extracted.createLoadingManager();
      assert.equal(manager.resolveURL('textures/chitin_baseColor.png'), texUrl);

      extracted.cleanup();
      extracted.cleanup(); // Idempotent second cleanup
      assert.equal(revoked.length, created.length);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('reduces bloom for Sketchfab models and normalizes/clones stored meshes across mutations', () => {
    const procBloom = computeEffectiveBloomConfig(0.55, false);
    const modelBloom = computeEffectiveBloomConfig(0.55, true);
    assert.ok(modelBloom.strength < procBloom.strength);
    assert.ok(modelBloom.strength <= 0.16);
    assert.ok(modelBloom.threshold > procBloom.threshold);

    const wrapper = new THREE.Group();
    const root = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(5, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#8899aa', emissiveIntensity: 1.8 })
    );
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(2, 1, 0.5),
      new THREE.MeshStandardMaterial({ color: '#446688' })
    );
    fin.position.set(6, 0, 0);
    root.add(core, fin);
    wrapper.add(root);

    const { storedMeshes, normalizedScale } = collectAndNormalizeLoadedModel(root, 2.15, 0.14);
    assert.equal(storedMeshes.length, 2);
    assert.ok(normalizedScale > 0 && normalizedScale < 1);
    assert.ok((core.material as THREE.MeshStandardMaterial).emissiveIntensity <= 0.42);

    const boxAfter = new THREE.Box3().setFromObject(root);
    const sizeAfter = boxAfter.getSize(new THREE.Vector3());
    const maxDimAfter = Math.max(sizeAfter.x, sizeAfter.y, sizeAfter.z);
    assert.ok(Math.abs(maxDimAfter - 2.15) < 0.05);

    const clonesLv2 = applyMutationToStoredMeshes(wrapper, storedMeshes, {
      mutationLevel: 2,
      accentHex: '#38bdf8',
      seed: 42,
    });
    assert.ok(clonesLv2 >= 2);
    const baseCoreScale = (core.userData.__baseScale as THREE.Vector3).x;
    assert.ok(core.scale.x >= baseCoreScale);

    const clonesLv6 = applyMutationToStoredMeshes(wrapper, storedMeshes, {
      mutationLevel: 6,
      accentHex: '#f5d061',
      seed: 42,
    });
    assert.ok(clonesLv6 > clonesLv2);
    assert.equal(
      wrapper.children.filter((c) => c.name === '__homunculusMutationClones').length,
      1
    );
  });

  it('falls back cleanly to null without throwing when offline', async () => {
    const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine: false },
    });

    try {
      const result = await fetchRandomSketchfabEvolutionModel({ keywordHint: 'opabinia' });
      assert.equal(result, null);
    } finally {
      if (origDescriptor) {
        Object.defineProperty(globalThis, 'navigator', origDescriptor);
      }
    }
  });
});
