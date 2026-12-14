import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import JSZip from 'jszip';
import * as THREE from 'three';
import {
  isAllowedSketchfabArchiveUrl,
  isValidSketchfabUid,
  sanitizeSketchfabKeyword,
  searchSketchfabModels,
} from '../server/sketchfabService.ts';
import {
  extractGltfArchiveFromZip,
  fetchRandomSketchfabEvolutionModel,
  loadCachedSketchfabOnStartup,
  pickSketchfabKeyword,
  SKETCHFAB_ORGANIC_KEYWORDS,
} from '../src/services/sketchfabService.ts';
import {
  computeEvictionUidsForCache,
  selectCachedCandidate,
  type CachedSketchfabZipRecord,
} from '../src/services/sketchfabCacheService.ts';
import {
  applyMutationToStoredMeshes,
  attachOrganicGpuDeformation,
  collectAndNormalizeLoadedModel,
  computeEffectiveBloomConfig,
  createOrganicGpuUniforms,
  extractDonorPartsForChimera,
} from '../src/three/sketchfabModelHelper.ts';
import {
  isAllowedAnimalOrCreatureSketchfabModel,
  isHumanOrNonCreatureText,
} from '../src/utils/creatureDownloadFilter.ts';
import {
  isAnimalOrCreatureSpecies,
  pickNextPreferredSpecies,
} from '../src/engine/metamorphosisCatalog.ts';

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

  it('picks animal and creature keywords from hints and fallback pool while blocking human terms', () => {
    assert.equal(pickSketchfabKeyword('Medusa abisal'), 'jellyfish');
    assert.equal(pickSketchfabKeyword('Trilobite fosil'), 'trilobite');
    assert.equal(pickSketchfabKeyword('Opabinia regalis'), 'opabinia');
    assert.equal(pickSketchfabKeyword('Célula germinal'), 'microorganism');
    assert.equal(pickSketchfabKeyword('Microorganismo'), 'microorganism');
    assert.equal(pickSketchfabKeyword('Crustáceo marino'), 'crustacean');
    assert.equal(pickSketchfabKeyword('Pulpo gigante'), 'octopus');
    assert.equal(pickSketchfabKeyword('Tiburón blanco'), 'shark');
    assert.equal(pickSketchfabKeyword('Velociraptor'), 'dinosaur');

    const picked = pickSketchfabKeyword(undefined, () => 0.5);
    assert.ok((SKETCHFAB_ORGANIC_KEYWORDS as readonly string[]).includes(picked));
    assert.equal(sanitizeSketchfabKeyword('Homo sapiens'), SKETCHFAB_ORGANIC_KEYWORDS[0]);
    assert.equal(sanitizeSketchfabKeyword('Anime Girl'), SKETCHFAB_ORGANIC_KEYWORDS[0]);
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

      // Verify Three.js runtime behavior where LoaderUtils.resolveURL prepends the model blob base URL
      assert.equal(manager.resolveURL('blob:http://localhost:3000/textures/chitin_baseColor.png'), texUrl);

      // Verify unresolvable or missing textures cleanly return 1x1 transparent PNG data URI
      const missingTex = manager.resolveURL('blob:http://localhost:3000/textures/Background_diffuse.png');
      assert.ok(missingTex.startsWith('data:image/png;base64,'));
      const missingBaseColor = manager.resolveURL('blob:http://localhost:3000/textures/1001_baseColor.png');
      assert.ok(missingBaseColor.startsWith('data:image/png;base64,'));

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

    const { storedMeshes, normalizedScale } = collectAndNormalizeLoadedModel(root, 1.6, 0.12);
    assert.equal(storedMeshes.length, 2);
    assert.ok(normalizedScale > 0 && normalizedScale < 1);
    assert.ok((core.material as THREE.MeshStandardMaterial).emissiveIntensity <= 0.42);

    const boxAfter = new THREE.Box3().setFromObject(root);
    const sizeAfter = boxAfter.getSize(new THREE.Vector3());
    const maxDimAfter = Math.max(sizeAfter.x, sizeAfter.y, sizeAfter.z);
    assert.ok(Math.abs(sizeAfter.y - 1.6) < 0.05);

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

  it('injects GPU breathing and underwater undulation vertex shader via onBeforeCompile', () => {
    const uniforms = createOrganicGpuUniforms();
    uniforms.uOrgTime.value = 3.2;
    uniforms.uOrgHeart.value = 0.7;

    const mat = new THREE.MeshStandardMaterial({ color: '#7dd3fc' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    const group = new THREE.Group();
    group.add(mesh);

    const patchedFirst = attachOrganicGpuDeformation(group, uniforms);
    const patchedSecond = attachOrganicGpuDeformation(group, uniforms);
    assert.equal(patchedFirst, 1);
    assert.equal(patchedSecond, 0);
    assert.ok(mat.customProgramCacheKey().includes('homunculus-organic-gpu-v1'));

    const mockShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
      fragmentShader: '',
    };
    mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    assert.equal(mockShader.uniforms.uOrgTime, uniforms.uOrgTime);
    assert.equal(mockShader.uniforms.uOrgHeart, uniforms.uOrgHeart);
    assert.ok(mockShader.vertexShader.includes('uniform float uOrgSwimAmp;'));
    assert.ok(mockShader.vertexShader.includes('orgSwimPhase'));
  });

  it('harvests donor limbs from previous model and grafts them symmetrically with GPU animation onto mutated body', () => {
    const uniforms = createOrganicGpuUniforms();

    // Model A (outgoing)
    const prevWrapper = new THREE.Group();
    const prevTorso = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#334155' })
    );
    const prevSpine = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: '#f43f5e' })
    );
    prevSpine.position.set(1.8, 0.4, 0.2);
    prevWrapper.add(prevTorso, prevSpine);
    const { storedMeshes: prevMeshes } = collectAndNormalizeLoadedModel(prevWrapper, 2.15, 0.14);

    const donors = extractDonorPartsForChimera(prevWrapper, prevMeshes, 'model-a', 2);
    assert.equal(donors.length, 2);
    assert.ok(donors[0].id.startsWith('model-a-part-'));

    // Model B (incoming)
    const nextWrapper = new THREE.Group();
    const nextBody = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9' })
    );
    nextWrapper.add(nextBody);
    const { storedMeshes: nextMeshes } = collectAndNormalizeLoadedModel(nextWrapper, 2.15, 0.14);

    const graftedCount = applyMutationToStoredMeshes(nextWrapper, nextMeshes, {
      mutationLevel: 3,
      accentHex: '#34d399',
      seed: 99,
      donorParts: donors,
      organicUniforms: uniforms,
    });
    assert.ok(graftedCount >= 4); // At least 2 donor parts mirrored bilaterally

    const cloneGroup = nextWrapper.getObjectByName('__homunculusMutationClones') as THREE.Group;
    assert.ok(cloneGroup);
    const leftMesh = cloneGroup.children[0] as THREE.Mesh;
    const rightMesh = cloneGroup.children[1] as THREE.Mesh;
    assert.ok(leftMesh.scale.x < 0 && rightMesh.scale.x > 0);
    assert.equal((leftMesh.material as THREE.MeshStandardMaterial).side, THREE.DoubleSide);
    assert.equal((leftMesh.material as THREE.MeshStandardMaterial).userData.__organicGpuPatched, true);

    donors.forEach((d) => d.dispose());
  });

  it('selects discovered species instantly from IndexedDB cache metadata and computes LRU eviction bounds', () => {
    const emptyBuf = new ArrayBuffer(1024);
    const records: CachedSketchfabZipRecord[] = [
      {
        uid: 'uid_jelly_11111111',
        name: 'Moon Jellyfish',
        author: 'Bio',
        faceCount: 8000,
        keyword: 'jellyfish',
        speciesHints: ['medusa abisal', 'jellyfish'],
        zipBytes: emptyBuf,
        sizeBytes: 40_000_000,
        cachedAt: 100,
        lastUsedAt: 200,
      },
      {
        uid: 'uid_trilo_22222222',
        name: 'Fossil Trilobite',
        author: 'Geo',
        faceCount: 12000,
        keyword: 'trilobite',
        speciesHints: ['trilobites', 'trilobite'],
        zipBytes: emptyBuf,
        sizeBytes: 50_000_000,
        cachedAt: 110,
        lastUsedAt: 500,
      },
      {
        uid: 'uid_opab_333333333',
        name: 'Opabinia Regalis',
        author: 'Cambrian',
        faceCount: 15000,
        keyword: 'opabinia',
        speciesHints: ['opabinia'],
        zipBytes: emptyBuf,
        sizeBytes: 45_000_000,
        cachedAt: 120,
        lastUsedAt: 900,
      },
    ];

    const jellyHit = selectCachedCandidate(records, {
      keyword: 'jellyfish',
      speciesHint: 'Medusa abisal',
    });
    assert.equal(jellyHit?.uid, 'uid_jelly_11111111');

    const evictUids = computeEvictionUidsForCache(records, 25_000_000, 10, 100_000_000);
    // Total is 135M + 25M = 160M -> must evict oldest (40M + 50M = 90M -> leaves 45M + 25M <= 100M)
    assert.deepEqual(evictUids, ['uid_jelly_11111111', 'uid_trilo_22222222']);
  });

  it('strictly allows only animals and creatures while blocking humans, humanoids, and characters', async () => {
    // Word-boundary safety: animals containing "man"/"men" substrings must be allowed
    assert.equal(isHumanOrNonCreatureText('Manta Ray'), false);
    assert.equal(isHumanOrNonCreatureText('Praying Mantis'), false);
    assert.equal(isHumanOrNonCreatureText('Black Caiman'), false);
    assert.equal(isHumanOrNonCreatureText('Axolotl Salamander'), false);

    // Human & humanoid blocks
    assert.equal(isHumanOrNonCreatureText('Human Male'), true);
    assert.equal(isHumanOrNonCreatureText('Homo sapiens sapiens'), true);
    assert.equal(isHumanOrNonCreatureText('Hombre de Neandertal'), true);
    assert.equal(isHumanOrNonCreatureText('Anime Girl Avatar'), true);
    assert.equal(isHumanOrNonCreatureText('Medieval Knight Soldier'), true);
    assert.equal(isHumanOrNonCreatureText('Human Skull'), true);

    // Sketchfab candidate gate
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Great White Shark',
        categories: [{ slug: 'animals-pets' }],
        tags: ['ocean', 'predator'],
        queryKeyword: 'shark',
      }),
      true
    );
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'T-Rex Dinosaur Skeleton',
        categories: [{ slug: 'science-technology' }],
        tags: ['dinosaur', 'fossil'],
        queryKeyword: 'dinosaur',
      }),
      true
    );
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Aurelia aurita',
        categories: [{ slug: 'animals-pets' }],
        tags: ['cnidarian'],
        queryKeyword: 'jellyfish',
      }),
      true
    );

    // Reject human/character/people candidates
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Realistic Human Woman',
        categories: [{ slug: 'people' }],
        tags: ['character', 'female'],
        queryKeyword: 'animal',
      }),
      false
    );
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Kaelen Warrior',
        categories: [{ slug: 'characters-creatures' }],
        tags: ['rpg', 'hero'],
        queryKeyword: 'creature',
      }),
      false
    );
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Perfect Cell Dragon Ball',
        categories: [{ slug: 'characters-creatures' }],
        tags: ['anime'],
        queryKeyword: 'creature',
      }),
      false
    );
    assert.equal(
      isAllowedAnimalOrCreatureSketchfabModel({
        name: 'Human Skull Scan',
        categories: [{ slug: 'science-technology' }],
        tags: ['anatomy'],
        queryKeyword: 'fossil',
      }),
      false
    );

    // Server search short-circuits human queries before hitting network
    const blockedSearch = await searchSketchfabModels({ keyword: 'Homo sapiens' });
    assert.equal(blockedSearch.keyword, 'blocked_human_query');
    assert.deepEqual(blockedSearch.models, []);

    // Client download & startup cache refuse human hints immediately
    assert.equal(await fetchRandomSketchfabEvolutionModel({ keywordHint: 'Ser Humano' }), null);
    assert.equal(await loadCachedSketchfabOnStartup('Hombre de Neandertal'), null);

    // Cache selection ignores human records even if previously cached
    const emptyBuf = new ArrayBuffer(256);
    const mixedCache: CachedSketchfabZipRecord[] = [
      {
        uid: 'uid_human_99999999',
        name: 'Cyberpunk Woman Character',
        author: 'Person',
        faceCount: 10000,
        keyword: 'creature',
        speciesHints: ['ser humano'],
        zipBytes: emptyBuf,
        sizeBytes: 1000,
        cachedAt: 100,
        lastUsedAt: 100,
      },
      {
        uid: 'uid_octo_88888888',
        name: 'Giant Pacific Octopus',
        author: 'Bio',
        faceCount: 9000,
        keyword: 'octopus',
        speciesHints: ['pulpo'],
        zipBytes: emptyBuf,
        sizeBytes: 1000,
        cachedAt: 200,
        lastUsedAt: 200,
      },
    ];
    assert.equal(selectCachedCandidate(mixedCache, { keyword: 'creature' }), null);
    assert.equal(selectCachedCandidate(mixedCache, { keyword: 'octopus' })?.uid, 'uid_octo_88888888');

    // Evolution random species picker never selects humans or hominids
    for (let i = 0; i < 100; i++) {
      const picked = pickNextPreferredSpecies(undefined, false);
      assert.equal(isAnimalOrCreatureSpecies(picked), true);
      assert.notEqual(picked.category, 'human');
      assert.notEqual(picked.bodyPlan, 'primate_hominid');
    }
  });
});
