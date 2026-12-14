import type {
  EcosystemSupervisorState,
  HomunculusCreature,
  IdentityTraits,
  OffspringEntity,
} from '../types/homunculus';

export enum EvolutionarySkill {
  BIOLUMINESCENCE_PULSE = 'BIOLUMINESCENCE_PULSE',
  OPTICAL_MIMICRY = 'OPTICAL_MIMICRY',
  ECHOLOCATION = 'ECHOLOCATION',
  CELLULAR_REGENERATION = 'CELLULAR_REGENERATION',
  SYMBIOTIC_LINK = 'SYMBIOTIC_LINK',
}

export interface EvolutionarySkillMeta {
  id: EvolutionarySkill;
  label: string;
  unlockLevel: number;
  gpuFlagBit: number;
}

export const EVOLUTIONARY_SKILLS_CATALOG: EvolutionarySkillMeta[] = [
  {
    id: EvolutionarySkill.BIOLUMINESCENCE_PULSE,
    label: 'Pulso Bioluminiscente',
    unlockLevel: 2,
    gpuFlagBit: 1 << 0,
  },
  {
    id: EvolutionarySkill.OPTICAL_MIMICRY,
    label: 'Mimetismo Óptico',
    unlockLevel: 4,
    gpuFlagBit: 1 << 1,
  },
  {
    id: EvolutionarySkill.ECHOLOCATION,
    label: 'Ecolocalización',
    unlockLevel: 6,
    gpuFlagBit: 1 << 2,
  },
  {
    id: EvolutionarySkill.CELLULAR_REGENERATION,
    label: 'Regeneración Celular',
    unlockLevel: 8,
    gpuFlagBit: 1 << 3,
  },
  {
    id: EvolutionarySkill.SYMBIOTIC_LINK,
    label: 'Vínculo Simbiótico',
    unlockLevel: 10,
    gpuFlagBit: 1 << 4,
  },
];

export enum AutonomousAction {
  EXPLORE_CURIOUSLY = 'EXPLORE_CURIOUSLY',
  FORAGE_ENERGY = 'FORAGE_ENERGY',
  FLEE_FROM_THREAT = 'FLEE_FROM_THREAT',
  SOCIALIZE_OR_BOND = 'SOCIALIZE_OR_BOND',
  REST_AND_REGENERATE = 'REST_AND_REGENERATE',
  USE_EVOLUTIONARY_SKILL = 'USE_EVOLUTIONARY_SKILL',
}

export const AUTONOMOUS_ACTION_LABELS: Record<AutonomousAction, string> = {
  [AutonomousAction.EXPLORE_CURIOUSLY]: 'Explorando con curiosidad',
  [AutonomousAction.FORAGE_ENERGY]: 'Buscando biomasa',
  [AutonomousAction.FLEE_FROM_THREAT]: 'Esquivando amenaza',
  [AutonomousAction.SOCIALIZE_OR_BOND]: 'Resonando con el entorno',
  [AutonomousAction.REST_AND_REGENERATE]: 'Regeneración celular',
  [AutonomousAction.USE_EVOLUTIONARY_SKILL]: 'Activando bio-habilidad',
};

const ALL_ACTIONS: AutonomousAction[] = [
  AutonomousAction.EXPLORE_CURIOUSLY,
  AutonomousAction.FORAGE_ENERGY,
  AutonomousAction.FLEE_FROM_THREAT,
  AutonomousAction.SOCIALIZE_OR_BOND,
  AutonomousAction.REST_AND_REGENERATE,
  AutonomousAction.USE_EVOLUTIONARY_SKILL,
];

export interface SensoryInput {
  nearestFoodDistance: number; // 0..1 normalized
  nearestThreatDistance: number; // 0..1 normalized
  nearestAllyDistance: number; // 0..1 normalized
  noveltyInArea: number; // 0..1
  foodDirX?: number;
  foodDirZ?: number;
  threatDirX?: number;
  threatDirZ?: number;
  allyDirX?: number;
  allyDirZ?: number;
}

export interface GenomeWeights {
  bodyLength: number; // 0.35..1.0
  bioluminescence: number; // 0.2..1.0
  translucency: number; // 0.2..0.9
  skinRoughness: number; // 0.1..0.85
  curiosityWeight: number; // 0..1
  cautionWeight: number; // 0..1
  sociabilityWeight: number; // 0..1
  adaptabilityRate: number; // 0.15..0.55
}

export interface AutonomousMindSnapshot {
  action: AutonomousAction;
  actionLabel: string;
  energy: number;
  stress: number;
  posX: number;
  posZ: number;
  angle: number;
  speed: number;
  gpuSkillFlags: number;
  unlockedSkills: EvolutionarySkill[];
  bioluminescenceBoost: number;
  mimicryFactor: number;
  sonarPulse: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * clamp(alpha, 0, 1);
}

export function deriveGenomeWeights(params: {
  traits?: Partial<IdentityTraits>;
  level?: number;
  biomass?: number;
  valence?: number;
  roughness?: number;
}): GenomeWeights {
  const t = params.traits;
  const curiosity = clamp(((t?.curiosity ?? 55) / 100), 0.1, 1.0);
  const caution = clamp(((t?.prudence ?? 50) / 100), 0.1, 1.0);
  const sociability = clamp((((t?.sociability ?? 50) + (t?.empathy ?? 50)) / 200), 0.1, 1.0);
  const adaptability = clamp((((t?.openness ?? 50) + (t?.creativity ?? 50)) / 220), 0.15, 0.55);
  const levelBoost = clamp(((params.level ?? 1) - 1) * 0.03, 0, 0.45);
  const bioBoost = clamp((params.biomass ?? 20) / 140, 0, 0.5);

  return {
    bodyLength: clamp(0.42 + levelBoost * 0.7, 0.35, 0.95),
    bioluminescence: clamp(0.38 + bioBoost * 0.55 + (params.valence ?? 0) * 0.12, 0.25, 1.0),
    translucency: clamp(0.35 + (t?.openness ?? 50) * 0.004, 0.25, 0.85),
    skinRoughness: clamp(params.roughness ?? 0.42, 0.1, 0.85),
    curiosityWeight: curiosity,
    cautionWeight: caution,
    sociabilityWeight: sociability,
    adaptabilityRate: adaptability,
  };
}

export function computeUnlockedSkillsForLevel(level: number): {
  skills: EvolutionarySkill[];
  gpuSkillFlags: number;
} {
  const skills: EvolutionarySkill[] = [];
  let gpuSkillFlags = 0;
  for (const def of EVOLUTIONARY_SKILLS_CATALOG) {
    if (level >= def.unlockLevel) {
      skills.push(def.id);
      gpuSkillFlags |= def.gpuFlagBit;
    }
  }
  return { skills, gpuSkillFlags };
}

export function buildSensoryInputFromWorld(params: {
  creatureX: number;
  creatureZ: number;
  arenaRadius?: number;
  ecosystem?: EcosystemSupervisorState;
  offspring?: OffspringEntity[];
  foodPositions?: Array<{ x: number; z: number }>;
  noveltyHint?: number;
}): SensoryInput {
  const maxRange = Math.max(2.5, params.arenaRadius ?? 7.5);
  const cx = params.creatureX;
  const cz = params.creatureZ;

  // 1. Food orbs
  let nearestFoodDist = 1.0;
  let foodDirX = 0;
  let foodDirZ = 0;
  if (params.foodPositions && params.foodPositions.length > 0) {
    for (const f of params.foodPositions) {
      const dx = f.x - cx;
      const dz = f.z - cz;
      const d = Math.hypot(dx, dz);
      const norm = clamp(d / maxRange, 0, 1);
      if (norm < nearestFoodDist) {
        nearestFoodDist = norm;
        if (d > 0.001) {
          foodDirX = dx / d;
          foodDirZ = dz / d;
        }
      }
    }
  }

  // 2. Unevaded dangerous predators
  let nearestThreatDist = 1.0;
  let threatDirX = 0;
  let threatDirZ = 0;
  const threats = params.ecosystem?.dangerousCreatures ?? [];
  for (const threat of threats) {
    if (threat.isEvaded) continue;
    const dx = threat.posX - cx;
    const dz = threat.posZ - cz;
    const d = Math.hypot(dx, dz);
    const norm = clamp(d / maxRange, 0, 1);
    if (norm < nearestThreatDist) {
      nearestThreatDist = norm;
      if (d > 0.001) {
        threatDirX = dx / d;
        threatDirZ = dz / d;
      }
    }
  }

  // 3. Friendly conscious flora, symbiotic communities & offspring
  let nearestAllyDist = 1.0;
  let allyDirX = 0;
  let allyDirZ = 0;
  const allies: Array<{ x: number; z: number }> = [];
  for (const ent of params.ecosystem?.consciousEntities ?? []) {
    if (ent.kind === 'flora_sentient' || ent.kind === 'arachnid_weaver') {
      allies.push({ x: ent.posX, z: ent.posZ });
    }
  }
  for (const comm of params.ecosystem?.communities ?? []) {
    if (comm.kind === 'symbiotic_care') {
      allies.push({ x: comm.posX, z: comm.posZ });
    }
  }
  for (const child of params.offspring ?? []) {
    allies.push({ x: (child.name.length % 5) - 2, z: ((child.generation * 1.7) % 4) - 2 });
  }
  for (const a of allies) {
    const dx = a.x - cx;
    const dz = a.z - cz;
    const d = Math.hypot(dx, dz);
    const norm = clamp(d / maxRange, 0, 1);
    if (norm < nearestAllyDist) {
      nearestAllyDist = norm;
      if (d > 0.001) {
        allyDirX = dx / d;
        allyDirZ = dz / d;
      }
    }
  }

  return {
    nearestFoodDistance: nearestFoodDist,
    nearestThreatDistance: nearestThreatDist,
    nearestAllyDistance: nearestAllyDist,
    noveltyInArea: clamp(params.noveltyHint ?? 0.45, 0, 1),
    foodDirX,
    foodDirZ,
    threatDirX,
    threatDirZ,
    allyDirX,
    allyDirZ,
  };
}

export class AutonomousCreatureMind {
  readonly id: number;
  level: number;
  energy = 0.92;
  stress = 0.08;
  posX = 0;
  posZ = 0;
  angle = 0.7;
  currentAction: AutonomousAction = AutonomousAction.EXPLORE_CURIOUSLY;
  unlockedSkills: Set<EvolutionarySkill> = new Set();
  gpuSkillFlags = 0;
  genome: GenomeWeights;

  private actionMemoryBias: Float32Array = new Float32Array(ALL_ACTIONS.length);
  private sonarPhase = 0;
  private waypointX = 0;
  private waypointZ = 0;
  private hasWaypoint = false;
  private walkPauseRemaining = 0;
  private rngState = 1337;

  constructor(seed = 1, initialGenome?: GenomeWeights) {
    this.id = seed;
    this.level = 1;
    this.rngState = ((Math.abs(Math.floor(seed)) || 1) * 1664525 + 1013904223) >>> 0;
    this.genome = initialGenome || deriveGenomeWeights({});
    this.angle = ((seed * 1.618) % (Math.PI * 2));
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  syncFromCreature(creature?: Pick<HomunculusCreature, 'dna' | 'levelProgress' | 'evolutionLevel'> | null, levelOverride?: number): void {
    const effectiveLevel = Math.max(
      1,
      levelOverride ?? creature?.levelProgress?.level ?? Math.floor((creature?.evolutionLevel ?? 6) / 4)
    );
    this.level = effectiveLevel;
    const { skills, gpuSkillFlags } = computeUnlockedSkillsForLevel(effectiveLevel);
    this.unlockedSkills = new Set(skills);
    this.gpuSkillFlags = gpuSkillFlags;

    if (creature) {
      this.genome = deriveGenomeWeights({
        traits: creature.dna?.traits,
        level: effectiveLevel,
        biomass: creature.levelProgress?.biomass,
        valence: creature.dna?.morphology?.emotionalValence,
        roughness: creature.dna?.morphology?.surfaceRoughness,
      });
    }
  }

  syncLevelAndWeights(level: number, weights?: Partial<GenomeWeights>): void {
    this.level = Math.max(1, level);
    const { skills, gpuSkillFlags } = computeUnlockedSkillsForLevel(this.level);
    this.unlockedSkills = new Set(skills);
    this.gpuSkillFlags = gpuSkillFlags;
    if (weights) {
      this.genome = { ...this.genome, ...weights };
    }
  }

  reinforceAction(action: AutonomousAction, deltaBias: number): void {
    const idx = ALL_ACTIONS.indexOf(action);
    if (idx < 0) return;
    this.actionMemoryBias[idx] = clamp(
      this.actionMemoryBias[idx] + deltaBias * this.genome.adaptabilityRate,
      -0.4,
      0.8
    );
  }

  private calculateUtilityFor(
    action: AutonomousAction,
    foodDist: number,
    threatDist: number,
    sensors: SensoryInput
  ): number {
    const hunger = 1 - this.energy;
    switch (action) {
      case AutonomousAction.FORAGE_ENERGY: {
        const hungerUrgency = hunger * hunger * 1.8;
        const proximityBonus = 1 - clamp(foodDist, 0, 1);
        return hungerUrgency * 0.7 + proximityBonus * 0.5;
      }
      case AutonomousAction.FLEE_FROM_THREAT: {
        const danger = 1 - clamp(threatDist, 0, 1);
        return danger * danger * 2.0 * (0.5 + this.genome.cautionWeight);
      }
      case AutonomousAction.EXPLORE_CURIOUSLY: {
        return (this.genome.curiosityWeight * 0.8 + sensors.noveltyInArea * 0.4) * this.energy;
      }
      case AutonomousAction.SOCIALIZE_OR_BOND: {
        const allyProximity = 1 - clamp(sensors.nearestAllyDistance, 0, 1);
        return (this.genome.sociabilityWeight * 0.75 + allyProximity * 0.35) * (1 - this.stress);
      }
      case AutonomousAction.REST_AND_REGENERATE: {
        return this.energy < 0.25 && threatDist > 0.6 ? 0.9 : 0.1;
      }
      case AutonomousAction.USE_EVOLUTIONARY_SKILL: {
        if (this.unlockedSkills.size === 0) return 0;
        return (0.4 + this.stress * 0.5) * (this.unlockedSkills.size * 0.25);
      }
    }
  }

  thinkAndAct(
    deltaTime: number,
    timeElapsed: number,
    sensors: SensoryInput,
    options?: { arenaLimit?: number; allowLocomotion?: boolean; isResting?: boolean }
  ): AutonomousMindSnapshot {
    const dt = clamp(deltaTime, 0.001, 0.1);
    const arenaLimit = options?.arenaLimit ?? 3.5;
    const allowLocomotion = options?.allowLocomotion !== false;

    // 1. Metabolic energy cost + cellular regeneration
    const metabolicCost = (0.008 + this.genome.bodyLength * 0.01) * dt;
    this.energy = clamp(this.energy - metabolicCost, 0.15, 1.0);

    if (this.unlockedSkills.has(EvolutionarySkill.CELLULAR_REGENERATION) && this.energy > 0.2) {
      this.energy = Math.min(1.0, this.energy + 0.012 * dt);
    }
    if (options?.isResting) {
      this.energy = Math.min(1.0, this.energy + 0.04 * dt);
      this.stress = Math.max(0, this.stress - 0.08 * dt);
    }

    // 2. Echolocation sharpens perception radius by 0.5x
    const perceptionMult = this.unlockedSkills.has(EvolutionarySkill.ECHOLOCATION) ? 0.5 : 1.0;
    const effectiveFoodDist = sensors.nearestFoodDistance * perceptionMult;
    const effectiveThreatDist = sensors.nearestThreatDistance * perceptionMult;

    // Update stress smoothly based on threat proximity
    const rawThreatStress = effectiveThreatDist < 0.55 ? (0.55 - effectiveThreatDist) * 1.6 : 0;
    this.stress = clamp(this.stress + (rawThreatStress - this.stress) * Math.min(1, dt * 1.8), 0, 1);

    // 3. Utility AI Decision
    let bestAction = AutonomousAction.EXPLORE_CURIOUSLY;
    let highestUtility = -1;

    if (options?.isResting) {
      bestAction = AutonomousAction.REST_AND_REGENERATE;
    } else {
      for (let i = 0; i < ALL_ACTIONS.length; i++) {
        const action = ALL_ACTIONS[i];
        const baseUtility = this.calculateUtilityFor(action, effectiveFoodDist, effectiveThreatDist, sensors);
        // Histéresis suave para evitar oscilación rápida entre acciones empatadas
        const hysteresis = action === this.currentAction ? 0.08 : 0;
        const finalScore = Math.max(0, baseUtility + this.actionMemoryBias[i] + hysteresis);
        if (finalScore > highestUtility) {
          highestUtility = finalScore;
          bestAction = action;
        }
      }
    }

    this.currentAction = bestAction;

    // Gently decay memory biases over time so behavior stays adaptable
    for (let i = 0; i < this.actionMemoryBias.length; i++) {
      this.actionMemoryBias[i] *= Math.max(0, 1 - 0.015 * dt);
    }

    // 4. Movimiento calmado y ordenado hacia puntos aleatorios dentro del radio 3.5 con pausas de descanso y giro lerp
    const safeLimit = Math.min(3.5, Math.max(0.5, arenaLimit));
    let speed = 0;

    if (allowLocomotion) {
      if (bestAction === AutonomousAction.FLEE_FROM_THREAT && (sensors.threatDirX || sensors.threatDirZ)) {
        this.walkPauseRemaining = 0;
        this.hasWaypoint = false;
        speed = 0.28;
        const awayAngle = Math.atan2(-(sensors.threatDirZ ?? 0), -(sensors.threatDirX ?? 0));
        this.angle = lerpAngle(this.angle, awayAngle, clamp(dt * 3.2, 0.02, 0.25));
      } else if (bestAction === AutonomousAction.FORAGE_ENERGY && (sensors.foodDirX || sensors.foodDirZ)) {
        this.walkPauseRemaining = 0;
        this.hasWaypoint = false;
        speed = 0.24;
        const foodAngle = Math.atan2(sensors.foodDirZ ?? 0, sensors.foodDirX ?? 0);
        this.angle = lerpAngle(this.angle, foodAngle, clamp(dt * 2.8, 0.02, 0.22));
      } else if (bestAction === AutonomousAction.REST_AND_REGENERATE) {
        speed = 0;
      } else if (
        bestAction === AutonomousAction.SOCIALIZE_OR_BOND &&
        (sensors.allyDirX || sensors.allyDirZ) &&
        sensors.nearestAllyDistance < 0.75
      ) {
        this.walkPauseRemaining = 0;
        speed = 0.14;
        const allyAngle = Math.atan2(sensors.allyDirZ ?? 0, sensors.allyDirX ?? 0);
        this.angle = lerpAngle(this.angle, allyAngle, clamp(dt * 1.4, 0.01, 0.12));
      } else if (this.walkPauseRemaining > 0) {
        this.walkPauseRemaining = Math.max(0, this.walkPauseRemaining - dt);
        speed = 0;
      } else {
        if (!this.hasWaypoint) {
          const wpRadius = safeLimit * (0.25 + this.nextRand() * 0.65);
          const wpTheta = this.nextRand() * Math.PI * 2;
          this.waypointX = Math.cos(wpTheta) * wpRadius;
          this.waypointZ = Math.sin(wpTheta) * wpRadius;
          this.hasWaypoint = true;
        }

        const dxWp = this.waypointX - this.posX;
        const dzWp = this.waypointZ - this.posZ;
        const distWp = Math.hypot(dxWp, dzWp);

        if (distWp < 0.22) {
          this.hasWaypoint = false;
          this.walkPauseRemaining = 2.6 + this.nextRand() * 2.2;
          speed = 0;
        } else {
          speed = 0.16;
          const desiredAngle = Math.atan2(dzWp, dxWp);
          this.angle = lerpAngle(this.angle, desiredAngle, clamp(dt * 1.4, 0.01, 0.12));
        }
      }

      if (speed > 0) {
        this.posX += Math.cos(this.angle) * speed * dt;
        this.posZ += Math.sin(this.angle) * speed * dt;
      }

      // Contención circular suave dentro de safeLimit (máximo 3.5 unidades)
      const distFromCenter = Math.hypot(this.posX, this.posZ);
      if (distFromCenter > safeLimit) {
        const nx = this.posX / distFromCenter;
        const nz = this.posZ / distFromCenter;
        this.posX = nx * safeLimit;
        this.posZ = nz * safeLimit;
        const inwardAngle = Math.atan2(-nz, -nx);
        this.angle = lerpAngle(this.angle, inwardAngle, clamp(dt * 2.4, 0.02, 0.18));
        this.hasWaypoint = false;
      }
    }

    // 5. GPU visual modifiers from unlocked Evolutionary Skills
    const hasBioPulse = this.unlockedSkills.has(EvolutionarySkill.BIOLUMINESCENCE_PULSE);
    const hasMimicry = this.unlockedSkills.has(EvolutionarySkill.OPTICAL_MIMICRY);
    const hasSonar = this.unlockedSkills.has(EvolutionarySkill.ECHOLOCATION);

    const bioluminescenceBoost =
      this.genome.bioluminescence *
      (hasBioPulse ? 0.65 + 0.55 * Math.sin(timeElapsed * 2.8) : 0.35) +
      (bestAction === AutonomousAction.USE_EVOLUTIONARY_SKILL ? 0.45 : 0);

    const mimicryFactor =
      hasMimicry && (bestAction === AutonomousAction.FLEE_FROM_THREAT || this.stress > 0.35)
        ? clamp(0.4 + this.stress * 0.6, 0, 1)
        : 0;

    if (hasSonar) {
      this.sonarPhase = (this.sonarPhase + dt * 0.85) % 1;
    } else {
      this.sonarPhase = 0;
    }

    return {
      action: bestAction,
      actionLabel: AUTONOMOUS_ACTION_LABELS[bestAction],
      energy: this.energy,
      stress: this.stress,
      posX: this.posX,
      posZ: this.posZ,
      angle: this.angle,
      speed,
      gpuSkillFlags: this.gpuSkillFlags,
      unlockedSkills: Array.from(this.unlockedSkills),
      bioluminescenceBoost,
      mimicryFactor,
      sonarPulse: this.sonarPhase,
    };
  }
}
