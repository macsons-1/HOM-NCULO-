import type { AutonomousMindSnapshot } from '../../engine/autonomousMindEngine';
import type { EvolutionStage, IdentityTraits } from '../../types/homunculus';
import type { CreatureTelemetrySummary } from './DirectorState';

export interface CreatureMotionDirectives {
  animationTimeScale: number;
  locomotionSpeedMultiplier: number;
  bioluminescenceBoost: number;
  postureCalmness: number;
}

export class CreatureDirector {
  private summary: CreatureTelemetrySummary = {
    name: 'Homúnculo',
    stage: 'larval',
    bioFormName: null,
    level: 1,
    biomass: 0,
    actionLabel: 'Vigilante',
    energyPct: 100,
    isResting: false,
    isSpeaking: false,
    traitsSignature: 'init',
    identityPreserved: true,
  };

  public updateFromCreature(input: {
    name?: string;
    stage: EvolutionStage;
    bioFormName?: string | null;
    level: number;
    biomass: number;
    energyPct?: number;
    isResting?: boolean;
    isSpeaking?: boolean;
    traits?: IdentityTraits;
    mindSnap?: AutonomousMindSnapshot | null;
  }): CreatureTelemetrySummary {
    const traitsSignature = input.traits
      ? `${Math.round(input.traits.curiosity)}-${Math.round(input.traits.empathy)}-${Math.round(input.traits.resilience)}-${Math.round(input.traits.creativity)}`
      : this.summary.traitsSignature;

    this.summary = {
      name: input.name?.trim() || this.summary.name,
      stage: input.stage,
      bioFormName: input.bioFormName !== undefined ? input.bioFormName : this.summary.bioFormName,
      level: Math.max(1, input.level),
      biomass: Math.max(0, Math.round(input.biomass)),
      actionLabel: input.isResting
        ? 'Reposo circadiano'
        : input.mindSnap?.actionLabel || this.summary.actionLabel,
      energyPct:
        typeof input.energyPct === 'number'
          ? Math.max(0, Math.min(100, Math.round(input.energyPct)))
          : this.summary.energyPct,
      isResting: Boolean(input.isResting),
      isSpeaking: Boolean(input.isSpeaking),
      traitsSignature,
      identityPreserved: true,
    };

    return this.summary;
  }

  public getSummary(): CreatureTelemetrySummary {
    return this.summary;
  }

  public resolveMotionDirectives(adaptiveStepLevel: number): CreatureMotionDirectives {
    const restMult = this.summary.isResting ? 0.42 : 1.0;
    const perfScale = adaptiveStepLevel >= 5 ? 0.88 : 1.0;

    return {
      animationTimeScale: Number((restMult * perfScale).toFixed(2)),
      locomotionSpeedMultiplier: this.summary.isResting ? 0.28 : 1.0,
      bioluminescenceBoost: this.summary.isSpeaking ? 0.35 : this.summary.isResting ? -0.15 : 0.1,
      postureCalmness: this.summary.isResting ? 0.9 : 0.35,
    };
  }
}
