import React from 'react';
import {
  HomunculusMaster3D,
  type BiologicalSurface,
  type CreatureArchetype,
  type Homunculus3DState,
} from './HomunculusMaster3D';

export type { CreatureArchetype, BiologicalSurface };

export interface HomunculusGameState {
  seed: number;
  level: number;
  biomass: number;
  archetype: CreatureArchetype;
  surface: BiologicalSurface;
  primaryColor: string;
  secondaryColor: string;
  accentGlowColor: string;
  bodyScale: number;
  limbCount: number;
  appendageLength: number;
  isSpeaking: boolean;
  isMuted: boolean;
  customGlbUrl?: string;
}

export interface HomunculusGameEngineProps {
  state: HomunculusGameState;
  feedSignal?: number;
  onCreatureTouch?: () => void;
  className?: string;
}

export const HomunculusGameEngine3D: React.FC<HomunculusGameEngineProps> = ({
  state,
  feedSignal = 0,
  onCreatureTouch,
  className = '',
}) => {
  const masterState: Homunculus3DState = {
    ...state,
    behaviorMode: state.isSpeaking && !state.isMuted ? 'speak' : 'roam',
  };
  return (
    <HomunculusMaster3D
      state={masterState}
      feedSignal={feedSignal}
      onCreatureTap={onCreatureTouch}
      className={className}
    />
  );
};
