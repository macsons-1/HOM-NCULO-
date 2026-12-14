import {
  loadPersistedWorldBlueprint,
  savePersistedWorldBlueprint,
  type DirectorStyleDirectives,
  type ProceduralPlacementItem,
  type WorldBiomeKind,
  type WorldSeedBlueprint,
  type WorldWeatherKind,
} from './DirectorState';

const BIOMES: WorldBiomeKind[] = [
  'abyssal_sanctuary',
  'obsidian_archipelago',
  'bioluminescent_grove',
  'basalt_caldera',
];

const WEATHERS: WorldWeatherKind[] = [
  'clear_aurora',
  'spore_mist',
  'ionized_rain',
  'solar_calm',
];

const BIOME_PALETTES: Record<
  WorldBiomeKind,
  { primary: string; secondary: string; fog: number; amp: number; freq: number }
> = {
  abyssal_sanctuary: {
    primary: '#38BDF8',
    secondary: '#D4AF37',
    fog: 0.044,
    amp: 0.34,
    freq: 0.34,
  },
  obsidian_archipelago: {
    primary: '#6366F1',
    secondary: '#2DD4BF',
    fog: 0.052,
    amp: 0.48,
    freq: 0.42,
  },
  bioluminescent_grove: {
    primary: '#10B981',
    secondary: '#F5D061',
    fog: 0.048,
    amp: 0.28,
    freq: 0.29,
  },
  basalt_caldera: {
    primary: '#F59E0B',
    secondary: '#A855F7',
    fog: 0.055,
    amp: 0.56,
    freq: 0.46,
  },
};

export function createSeededPrng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 133742;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic heightfield shared between WorldGenerationDirector and worldBuilder.ts
 * so props, vegetation, rocks, ruins, and interactive crystals sit flush on real 3D terrain.
 */
export function getProceduralTerrainHeight(
  x: number,
  z: number,
  blueprint: Pick<WorldSeedBlueprint, 'seed' | 'terrainAmplitude' | 'terrainFrequency'>
): number {
  const dist = Math.hypot(x, z);
  // Keep central sanctum ring smooth and navigable around the creature (r <= 2.35)
  const flatMask = Math.max(0, Math.min(1, (dist - 2.1) / 3.0));
  const phase = (blueprint.seed % 997) * 0.017;
  const f = blueprint.terrainFrequency;
  const ridge1 = Math.sin(x * f + phase) * Math.cos(z * f * 0.9 - phase);
  const ridge2 = Math.sin((x + z) * f * 1.65 + phase * 1.3) * 0.45;
  const basinBowl = Math.max(0, (dist - 10.5) * 0.14);
  return (ridge1 + ridge2) * blueprint.terrainAmplitude * flatMask + basinBowl * flatMask;
}

export class WorldGenerationDirector {
  private blueprint: WorldSeedBlueprint;
  private readonly maxPropsAbsolute = 96;

  constructor(initialSeed = 133742, directives?: DirectorStyleDirectives) {
    const persisted = loadPersistedWorldBlueprint();
    if (persisted) {
      this.blueprint = this.clampToDirectives(persisted, directives);
    } else {
      this.blueprint = this.generateFromSeed(initialSeed, directives);
      savePersistedWorldBlueprint(this.blueprint);
    }
  }

  public getBlueprint(): WorldSeedBlueprint {
    return this.blueprint;
  }

  public generateFromSeed(
    seed: number,
    directives?: DirectorStyleDirectives,
    overrides?: { biome?: WorldBiomeKind; weather?: WorldWeatherKind; revision?: number }
  ): WorldSeedBlueprint {
    const safeSeed = Math.max(1, Math.floor(Math.abs(seed)) % 9_999_999);
    const rand = createSeededPrng(safeSeed);

    const biome = overrides?.biome ?? BIOMES[Math.floor(rand() * BIOMES.length)];
    const weather = overrides?.weather ?? WEATHERS[Math.floor(rand() * WEATHERS.length)];
    const palette = BIOME_PALETTES[biome];

    const capProps = Math.min(
      this.maxPropsAbsolute,
      directives?.maxInstancedProps ?? 48
    );

    const floraCount = Math.max(6, Math.round(capProps * (biome === 'bioluminescent_grove' ? 0.46 : 0.34)));
    const rockCount = Math.max(6, Math.round(capProps * 0.34));
    const crystalCount = Math.max(4, Math.round(capProps * 0.2));
    const ruinCount = Math.max(2, Math.min(8, Math.round(capProps * 0.12)));
    const interactiveCount = Math.max(3, Math.min(6, 3 + Math.floor(rand() * 4)));

    const interactiveSpots: ProceduralPlacementItem[] = [];
    for (let i = 0; i < interactiveCount; i++) {
      const angle = (i / interactiveCount) * Math.PI * 2 + rand() * 0.45;
      const radius = 3.3 + rand() * 3.8;
      interactiveSpots.push({
        id: `node-${safeSeed}-${i}`,
        kind: 'interactive_node',
        x: Number((Math.cos(angle) * radius).toFixed(2)),
        z: Number((Math.sin(angle) * radius).toFixed(2)),
        scale: Number((0.85 + rand() * 0.45).toFixed(2)),
        rotationY: Number((rand() * Math.PI * 2).toFixed(2)),
        tintMix: Number(rand().toFixed(2)),
      });
    }

    const blueprint: WorldSeedBlueprint = {
      seed: safeSeed,
      revision: overrides?.revision ?? 1,
      biome,
      weather,
      dayCyclePhase: Number(rand().toFixed(3)),
      terrainRadius: 24,
      terrainAmplitude: palette.amp,
      terrainFrequency: palette.freq,
      floraCount,
      rockCount,
      crystalCount,
      ruinCount,
      interactiveCount,
      primaryTintHex: palette.primary,
      secondaryTintHex: palette.secondary,
      fogDensity: Number((palette.fog * (directives?.fogDensityMultiplier ?? 1)).toFixed(4)),
      interactiveSpots,
      lastMutatedIso: new Date().toISOString(),
    };

    this.blueprint = this.clampToDirectives(blueprint, directives);
    savePersistedWorldBlueprint(this.blueprint);
    return this.blueprint;
  }

  public enrichComposition(directives?: DirectorStyleDirectives): WorldSeedBlueprint {
    const cap = Math.min(this.maxPropsAbsolute, directives?.maxInstancedProps ?? 48);
    const currentTotal =
      this.blueprint.floraCount +
      this.blueprint.rockCount +
      this.blueprint.crystalCount +
      this.blueprint.ruinCount;

    if (currentTotal >= cap) {
      return this.blueprint;
    }

    const rand = createSeededPrng(this.blueprint.seed + this.blueprint.revision * 31);
    const boost = Math.max(2, Math.round((cap - currentTotal) * 0.5));
    const nextFlora = this.blueprint.floraCount + Math.round(boost * 0.45);
    const nextRocks = this.blueprint.rockCount + Math.round(boost * 0.35);
    const nextCrystals = this.blueprint.crystalCount + Math.max(1, Math.round(boost * 0.2));
    const nextRuins = Math.min(8, this.blueprint.ruinCount + (rand() > 0.5 ? 1 : 0));

    this.blueprint = this.clampToDirectives(
      {
        ...this.blueprint,
        revision: this.blueprint.revision + 1,
        floraCount: nextFlora,
        rockCount: nextRocks,
        crystalCount: nextCrystals,
        ruinCount: nextRuins,
        lastMutatedIso: new Date().toISOString(),
      },
      directives
    );
    savePersistedWorldBlueprint(this.blueprint);
    return this.blueprint;
  }

  public rotateEnvironmentalVariation(directives?: DirectorStyleDirectives): WorldSeedBlueprint {
    const curWeatherIdx = WEATHERS.indexOf(this.blueprint.weather);
    const nextWeather = WEATHERS[(curWeatherIdx + 1) % WEATHERS.length];
    const nextPhase = Number(((this.blueprint.dayCyclePhase + 0.24) % 1).toFixed(3));
    const nextPalette = BIOME_PALETTES[this.blueprint.biome];

    this.blueprint = this.clampToDirectives(
      {
        ...this.blueprint,
        revision: this.blueprint.revision + 1,
        weather: nextWeather,
        dayCyclePhase: nextPhase,
        fogDensity: Number(
          (
            nextPalette.fog *
            (nextWeather === 'spore_mist' ? 1.25 : 1.0) *
            (directives?.fogDensityMultiplier ?? 1)
          ).toFixed(4)
        ),
        lastMutatedIso: new Date().toISOString(),
      },
      directives
    );
    savePersistedWorldBlueprint(this.blueprint);
    return this.blueprint;
  }

  public advanceDayCycle(deltaSec: number): number {
    // Very slow atmospheric day/night harmonic cycle (~4 minutes full cycle)
    const nextPhase = (this.blueprint.dayCyclePhase + deltaSec / 240) % 1;
    this.blueprint.dayCyclePhase = nextPhase;
    return nextPhase;
  }

  public clampToDirectives(
    bp: WorldSeedBlueprint,
    directives?: DirectorStyleDirectives
  ): WorldSeedBlueprint {
    if (!directives) return bp;
    const cap = Math.min(this.maxPropsAbsolute, Math.max(12, directives.maxInstancedProps));
    const total = bp.floraCount + bp.rockCount + bp.crystalCount + bp.ruinCount;
    const palette = BIOME_PALETTES[bp.biome] || BIOME_PALETTES.abyssal_sanctuary;

    if (total <= cap) {
      return {
        ...bp,
        fogDensity: Number(
          (
            palette.fog *
            (bp.weather === 'spore_mist' ? 1.25 : 1.0) *
            directives.fogDensityMultiplier
          ).toFixed(4)
        ),
      };
    }

    const ratio = cap / Math.max(1, total);
    return {
      ...bp,
      floraCount: Math.max(4, Math.floor(bp.floraCount * ratio)),
      rockCount: Math.max(4, Math.floor(bp.rockCount * ratio)),
      crystalCount: Math.max(2, Math.floor(bp.crystalCount * ratio)),
      ruinCount: Math.max(1, Math.min(8, Math.floor(bp.ruinCount * ratio))),
      fogDensity: Number(
        (
          palette.fog *
          (bp.weather === 'spore_mist' ? 1.25 : 1.0) *
          directives.fogDensityMultiplier
        ).toFixed(4)
      ),
    };
  }

  public rebuildFromPersistedOrSeed(directives?: DirectorStyleDirectives): WorldSeedBlueprint {
    const persisted = loadPersistedWorldBlueprint();
    if (persisted) {
      this.blueprint = this.clampToDirectives(
        {
          ...persisted,
          revision: persisted.revision + 1,
          lastMutatedIso: new Date().toISOString(),
        },
        directives
      );
      savePersistedWorldBlueprint(this.blueprint);
      return this.blueprint;
    }
    return this.generateFromSeed(this.blueprint.seed, directives, {
      revision: this.blueprint.revision + 1,
    });
  }
}
