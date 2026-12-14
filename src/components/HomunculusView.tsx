import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Edit3,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AdamJensenTrademarkBadge } from './MacSonsFooter';
import { HomunculusCanvas } from './HomunculusCanvas';
import { HomunculusActionHud } from './HomunculusActionHud';
import { LimboChamberPanel } from './LimboChamberPanel';
import { NeuralGraphicsControlCenter } from './NeuralGraphicsControlCenter';
import { AutonomousDirectorPanel } from './AutonomousDirectorPanel';
import { neuralGraphicsCore } from '../graphics/NeuralGraphicsCore';
import { autonomousGameDirector } from '../graphics/director/AutonomousGameDirector';
import { convertCustomFilesToGlbUrl } from '../services/customModelService';
import { isDinosaurSpecies } from '../three/dinosaurProceduralBuilder';
import {
  STAGE_LABELS,
  TRAIT_METADATA,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  evaluateCircadianCycle,
  evaluateMetabolicCycle,
  isAnimalOrCreatureSpecies,
  pickNextPreferredSpecies,
  type QuantumModuleDef,
} from '../engine/evolutionEngine';
import {
  analyzeFaceApi,
  analyzeVoiceApi,
  speakTextApi,
  spontaneousSpeechApi,
} from '../services/apiClient';
import {
  blobToBase64,
  computeAcousticMetrics,
  playCreatureDistinctSound,
} from '../utils/audioAnalyzer';
import {
  fetchRandomSketchfabEvolutionModel,
  loadCachedSketchfabOnStartup,
  type LoadedSketchfabEvolutionModel,
} from '../services/sketchfabService';
import { EcosystemWorldPanel } from './EcosystemWorldPanel';
import {
  EVOLUTIONARY_SKILLS_CATALOG,
  type AutonomousMindSnapshot,
} from '../engine/autonomousMindEngine';
import type {
  AmbientObservationContext,
  BioFormBlueprint,
  ConversationMessage,
  DefenseSystemKind,
  EcosystemSupervisorState,
  EvolutionSnapshot,
  ExpectationFocus,
  Experience,
  FacialObservationResult,
  HomunculusCreature,
  OffspringEntity,
  RecycledWasteEntry,
  SupervisorTask,
  TraitKey,
  UserProfile,
  VoiceAnalysisResult,
  WorldStructureNode,
} from '../types/homunculus';

interface HomunculusViewProps {
  creature: HomunculusCreature;
  profile: UserProfile;
  activeBioForm: BioFormBlueprint | null;
  formInstability: number;
  worldNodes: WorldStructureNode[];
  offspring: OffspringEntity[];
  supervisorTasks: SupervisorTask[];
  inLimbo: boolean;
  circadianNowMs: number;
  worldActionLoading: boolean;
  supervisorLoading: boolean;
  reproLoading: boolean;
  ecosystem?: EcosystemSupervisorState;
  experiences?: Experience[];
  recycledItems?: RecycledWasteEntry[];
  messages?: ConversationMessage[];
  snapshots?: EvolutionSnapshot[];
  userName?: string;
  ecosystemLoading?: boolean;
  autonomousFreeWill?: boolean;
  onToggleAutonomousFreeWill?: () => void;
  ambientObservation?: AmbientObservationContext;
  onAmbientObservationChange?: (next: AmbientObservationContext | undefined) => void;
  onRunSupervisorEcosystemCycle?: () => Promise<void>;
  onEvadeDangerousCreature?: (payload: any) => Promise<void>;
  onSetInLimbo: (value: boolean) => void;
  onRenameCreature: (newName: string) => Promise<void>;
  onInstallQuantumModule: (mod: QuantumModuleDef) => Promise<void>;
  onUnlockSkill: (skillId: string) => Promise<void>;
  onUpgradeSkill: (skillId: string) => Promise<void>;
  onUpdateExpectations: (focuses: ExpectationFocus[], customIntent: string) => Promise<void>;
  onToggleMute: (updates: { isMuted?: boolean; autoMuteEnabled?: boolean }) => Promise<void>;
  onAdoptBioForm: (form: BioFormBlueprint, unlockSkillId?: string) => Promise<void>;
  onAutonomousWorldStep: (wishHint?: string) => Promise<void>;
  onRunSupervisorReview: () => Promise<void>;
  onCompleteTask: (task: SupervisorTask) => Promise<void>;
  onBirthOffspring: () => Promise<void>;
  onDismissReproductionPrompt: () => Promise<void>;
  onUpdateConsent: (updates: { consentCamera?: boolean; consentMic?: boolean }) => Promise<void>;
  onApplyFacialShift: (shift: Partial<Record<TraitKey, number>>, summary?: string) => Promise<void>;
  onGoToExperiences: () => void;
  onAskProactiveQuestion: () => void;
  onForgeInfiniteAdaptation?: (forged?: any) => Promise<void>;
  onForgeDefenseSystem?: (kind?: DefenseSystemKind, title?: string) => Promise<void>;
  onEngageCombat?: (dangerId: string) => Promise<void>;
  onOpenPrivacy?: () => void;
  unreadNotifs?: number;
}

const EMPTY_QUANTUM_MODULES: string[] = [];

function deriveGazeFromObservation(text?: string): { x: number; y: number } {
  const lower = (text || '').toLowerCase();
  let x = 0;
  let y = 0.06;
  if (lower.includes('izquierd')) x = -0.55;
  else if (lower.includes('derech')) x = 0.55;
  if (lower.includes('arriba') || lower.includes('elevad')) y = 0.42;
  else if (lower.includes('abajo') || lower.includes('inclinad')) y = -0.35;
  return { x, y };
}

function formatRemainingTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

interface SpatialSoundSystem {
  ctx: AudioContext;
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
  panner: PannerNode;
  convolver: ConvolverNode;
  reverbGain: GainNode;
  heartbeatGain: GainNode;
  breathGain: GainNode;
  droneGain: GainNode;
  noiseSource: AudioBufferSourceNode | null;
  droneOsc1: OscillatorNode | null;
  droneOsc2: OscillatorNode | null;
  heartbeatInterval: number | null;
  breathAnimId: number | null;
  active: boolean;
  dispose: () => void;
  setMuted: (muted: boolean) => void;
  updateBioState: (valence: number, tension: number, isResting: boolean) => void;
  triggerSpatialPulse: (px: number, py: number, intensity?: number) => void;
}

function buildProceduralReverbBuffer(ctx: AudioContext, seconds = 1.4, decay = 2.8): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  for (let i = 0; i < length; i++) {
    const factor = Math.exp((-i / length) * decay);
    left[i] = (Math.random() * 2 - 1) * factor * 0.45;
    right[i] = (Math.random() * 2 - 1) * factor * 0.45;
  }
  return buffer;
}

function buildPinkNoiseBuffer(ctx: AudioContext, seconds = 3.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }
  return buffer;
}

function initSpatialSoundSystem(isInitiallyMuted: boolean): SpatialSoundSystem | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxClass) return null;

  try {
    const ctx = new AudioCtxClass();

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(24, ctx.currentTime);
    compressor.ratio.setValueAtTime(10, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.24, ctx.currentTime);

    const masterGain = ctx.createGain();
    const initialMasterLevel = isInitiallyMuted ? 0.0001 : 0.28;
    masterGain.gain.setValueAtTime(initialMasterLevel, ctx.currentTime);

    const convolver = ctx.createConvolver();
    try {
      convolver.buffer = buildProceduralReverbBuffer(ctx, 1.3, 3.2);
    } catch {
      // Reverb fallback
    }

    const reverbGain = ctx.createGain();
    reverbGain.gain.setValueAtTime(0.18, ctx.currentTime);

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.0;
    panner.maxDistance = 100.0;
    panner.rolloffFactor = 1.1;
    panner.coneInnerAngle = 360;

    if (panner.positionX) {
      panner.positionX.setValueAtTime(0, ctx.currentTime);
      panner.positionY.setValueAtTime(0.1, ctx.currentTime);
      panner.positionZ.setValueAtTime(1.8, ctx.currentTime);
    } else {
      panner.setPosition(0, 0.1, 1.8);
    }

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(isInitiallyMuted ? 0.0001 : 0.045, ctx.currentTime);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(140, ctx.currentTime);
    droneFilter.Q.setValueAtTime(2.5, ctx.currentTime);

    const droneOsc1 = ctx.createOscillator();
    droneOsc1.type = 'sine';
    droneOsc1.frequency.setValueAtTime(54, ctx.currentTime);

    const droneOsc2 = ctx.createOscillator();
    droneOsc2.type = 'sine';
    droneOsc2.frequency.setValueAtTime(55.2, ctx.currentTime);

    droneOsc1.connect(droneFilter);
    droneOsc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(panner);

    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.setValueAtTime(320, ctx.currentTime);
    breathFilter.Q.setValueAtTime(1.4, ctx.currentTime);

    const noiseBuffer = buildPinkNoiseBuffer(ctx, 3.5);
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    noiseSource.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(panner);

    const heartbeatGain = ctx.createGain();
    heartbeatGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    heartbeatGain.connect(panner);

    panner.connect(masterGain);
    panner.connect(convolver);
    convolver.connect(reverbGain);
    reverbGain.connect(masterGain);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    try {
      droneOsc1.start();
      droneOsc2.start();
      noiseSource.start();
    } catch {
      // Autoplay restriction safety
    }

    let heartbeatTimer: number | null = null;
    let breathAnimHandle: number | null = null;
    let isMutedState = isInitiallyMuted;
    let currentValence = 0;
    let currentTension = 40;
    let currentResting = false;

    const runBreathCycle = () => {
      if (ctx.state === 'closed') return;
      const now = performance.now() * 0.001;
      const period = currentResting ? 6.5 : 4.2;
      const phase = (Math.sin((now * 2 * Math.PI) / period) + 1) * 0.5;
      const baseAmp = isMutedState ? 0.00001 : currentResting ? 0.018 : 0.038;
      const currentAmp = baseAmp * Math.pow(phase, 1.8);
      breathGain.gain.setTargetAtTime(Math.max(0.00001, currentAmp), ctx.currentTime, 0.08);

      const targetFreq = currentResting ? 240 + phase * 120 : 320 + phase * 220;
      breathFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.1);

      breathAnimHandle = requestAnimationFrame(runBreathCycle);
    };
    breathAnimHandle = requestAnimationFrame(runBreathCycle);

    const fireHeartbeatThump = () => {
      if (ctx.state === 'closed' || isMutedState) return;
      const now = ctx.currentTime;
      const resting = currentResting;
      const f1 = resting ? 44 : 52;
      const f2 = resting ? 38 : 46;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(f1, now);
      osc1.frequency.exponentialRampToValueAtTime(f1 * 0.55, now + 0.12);

      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.linearRampToValueAtTime(resting ? 0.045 : 0.09, now + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc1.connect(gain1);
      gain1.connect(heartbeatGain);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(f2, now + 0.18);
      osc2.frequency.exponentialRampToValueAtTime(f2 * 0.52, now + 0.32);

      gain2.gain.setValueAtTime(0.0001, now + 0.18);
      gain2.gain.linearRampToValueAtTime(resting ? 0.032 : 0.068, now + 0.20);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc2.connect(gain2);
      gain2.connect(heartbeatGain);

      try {
        osc1.start(now);
        osc1.stop(now + 0.16);
        osc2.start(now + 0.18);
        osc2.stop(now + 0.36);
      } catch {
        // Safe trigger
      }

      window.setTimeout(() => {
        try {
          osc1.disconnect();
          gain1.disconnect();
          osc2.disconnect();
          gain2.disconnect();
        } catch {
          // Clean disconnect
        }
      }, 420);
    };

    const scheduleHeartbeat = () => {
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      const bpm = currentResting
        ? 48
        : Math.max(54, Math.min(108, 62 + (currentTension - 40) * 0.4 - currentValence * 12));
      const intervalMs = Math.round((60 / bpm) * 1000);
      heartbeatTimer = window.setInterval(() => {
        fireHeartbeatThump();
      }, intervalMs);
    };
    scheduleHeartbeat();

    const triggerSpatialPulse = (px: number, py: number, intensity = 0.06) => {
      if (ctx.state === 'closed' || isMutedState) return;
      const now = ctx.currentTime;
      const panOsc = ctx.createOscillator();
      const panFilter = ctx.createBiquadFilter();
      const panGain = ctx.createGain();

      panOsc.type = 'triangle';
      const baseFreq = 160 + (py + 1) * 80 + currentValence * 40;
      panOsc.frequency.setValueAtTime(baseFreq, now);
      panOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.6, now + 0.28);

      panFilter.type = 'lowpass';
      panFilter.frequency.setValueAtTime(700, now);

      panGain.gain.setValueAtTime(0.0001, now);
      panGain.gain.linearRampToValueAtTime(Math.min(0.12, intensity), now + 0.03);
      panGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      panOsc.connect(panFilter);
      panFilter.connect(panGain);
      panGain.connect(panner);

      try {
        panOsc.start(now);
        panOsc.stop(now + 0.32);
      } catch {
        // Safe trigger
      }

      window.setTimeout(() => {
        try {
          panOsc.disconnect();
          panFilter.disconnect();
          panGain.disconnect();
        } catch {
          // Cleanup
        }
      }, 360);
    };

    const updateBioState = (valence: number, tension: number, isResting: boolean) => {
      currentValence = valence;
      currentTension = tension;
      currentResting = isResting;

      if (ctx.state === 'closed') return;
      const now = ctx.currentTime;

      const dFreq1 = isResting ? 48 : 54 + valence * 6;
      const dFreq2 = isResting ? 49.2 : 55.4 + valence * 6;
      droneOsc1.frequency.setTargetAtTime(dFreq1, now, 0.4);
      droneOsc2.frequency.setTargetAtTime(dFreq2, now, 0.4);

      const dGain = isMutedState ? 0.0001 : isResting ? 0.022 : 0.048;
      droneGain.gain.setTargetAtTime(dGain, now, 0.3);

      scheduleHeartbeat();
    };

    const setMuted = (muted: boolean) => {
      isMutedState = muted;
      if (ctx.state === 'closed') return;
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.28, now, 0.15);
      droneGain.gain.setTargetAtTime(muted ? 0.0001 : currentResting ? 0.022 : 0.048, now, 0.15);
    };

    const dispose = () => {
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (breathAnimHandle !== null) {
        cancelAnimationFrame(breathAnimHandle);
        breathAnimHandle = null;
      }
      try {
        droneOsc1.stop();
        droneOsc2.stop();
        noiseSource.stop();
      } catch {
        // Safe stop
      }
      try {
        droneOsc1.disconnect();
        droneOsc2.disconnect();
        droneFilter.disconnect();
        droneGain.disconnect();
        noiseSource.disconnect();
        breathFilter.disconnect();
        breathGain.disconnect();
        heartbeatGain.disconnect();
        convolver.disconnect();
        reverbGain.disconnect();
        panner.disconnect();
        masterGain.disconnect();
        compressor.disconnect();
      } catch {
        // Cleanup
      }
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    };

    return {
      ctx,
      masterGain,
      compressor,
      panner,
      convolver,
      reverbGain,
      heartbeatGain,
      breathGain,
      droneGain,
      noiseSource,
      droneOsc1,
      droneOsc2,
      heartbeatInterval: heartbeatTimer,
      breathAnimId: breathAnimHandle,
      active: true,
      dispose,
      setMuted,
      updateBioState,
      triggerSpatialPulse,
    };
  } catch {
    return null;
  }
}

export function HomunculusView({
  creature,
  profile,
  activeBioForm,
  formInstability,
  worldNodes,
  offspring,
  supervisorTasks,
  inLimbo,
  circadianNowMs,
  worldActionLoading,
  supervisorLoading,
  reproLoading,
  ecosystem,
  experiences = [],
  recycledItems = [],
  messages = [],
  snapshots = [],
  userName = profile.displayName,
  ecosystemLoading = false,
  autonomousFreeWill = true,
  onToggleAutonomousFreeWill,
  ambientObservation,
  onAmbientObservationChange,
  onRunSupervisorEcosystemCycle,
  onEvadeDangerousCreature,
  onSetInLimbo,
  onRenameCreature,
  onInstallQuantumModule,
  onUnlockSkill,
  onUpgradeSkill,
  onUpdateExpectations,
  onToggleMute,
  onAdoptBioForm,
  onAutonomousWorldStep,
  onRunSupervisorReview,
  onCompleteTask,
  onBirthOffspring,
  onDismissReproductionPrompt: _onDismissReproductionPrompt,
  onUpdateConsent,
  onApplyFacialShift,
  onGoToExperiences,
  onAskProactiveQuestion,
  onForgeInfiniteAdaptation,
  onForgeDefenseSystem,
  onEngageCombat,
  onOpenPrivacy,
  unreadNotifs = 0,
}: HomunculusViewProps) {
  const [cameraPreset, setCameraPreset] = useState<'front' | 'orbit' | 'top' | 'close' | 'world'>('front');
  const [renderMode, setRenderMode] = useState<'anatomical' | 'organic' | 'arena'>('arena');
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [sketchfabModel, setSketchfabModel] = useState<LoadedSketchfabEvolutionModel | null>(null);
  const [sketchfabLoading, setSketchfabLoading] = useState(false);
  const recentSketchfabUidsRef = useRef<string[]>([]);
  const sketchfabAbortRef = useRef<AbortController | null>(null);
  const prevEvolutionSigRef = useRef<{
    stage: string;
    level: number;
    bioFormId: string;
    mutationsCount: number;
  } | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<'none' | 'dna' | 'sensors' | 'graphics' | 'director'>('none');
  const [tapHint, setTapHint] = useState<string | null>(null);
  const [ecosystemPanelOpen, setEcosystemPanelOpen] = useState(false);
  const [mindSnap, setMindSnap] = useState<AutonomousMindSnapshot | null>(null);

  const valence = creature.dna.morphology.emotionalValence ?? 0;
  const eldritchPct = Math.round((creature.dna.morphology.eldritchDepth ?? 0.35) * 100);
  const circadian = evaluateCircadianCycle(creature, circadianNowMs);
  const levelProgress = creature.levelProgress ?? createInitialLevelProgress();
  const skillRanks = creature.skillRanks ?? createInitialSkillRanks(creature.skills);
  const metabolic = creature.metabolicCycle ?? createInitialMetabolicCycle(circadianNowMs);
  const evalMetabolic = evaluateMetabolicCycle(
    metabolic,
    circadianNowMs,
    skillRanks.homeostasis_tricentenaria ?? 0
  );
  const nextCycleMins = Math.max(0, Math.ceil(evalMetabolic.remainingMs / 60000));
  const pendingTaskCount = supervisorTasks.filter((t) => t.status === 'pending').length;

  const spatialAudioRef = useRef<SpatialSoundSystem | null>(null);
  const userGestureAllowedRef = useRef<boolean>(false);

  const ensureAudioUnlocked = useCallback(() => {
    userGestureAllowedRef.current = true;
    if (!spatialAudioRef.current) {
      spatialAudioRef.current = initSpatialSoundSystem(metabolic.isMuted);
    }
    if (spatialAudioRef.current && spatialAudioRef.current.ctx.state === 'suspended') {
      spatialAudioRef.current.ctx.resume().catch(() => {});
    }
  }, [metabolic.isMuted]);

  useEffect(() => {
    const handleFirstInteraction = () => {
      ensureAudioUnlocked();
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, [ensureAudioUnlocked]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        if (spatialAudioRef.current && spatialAudioRef.current.ctx.state === 'running') {
          spatialAudioRef.current.ctx.suspend().catch(() => {});
        }
      } else {
        if (
          userGestureAllowedRef.current &&
          spatialAudioRef.current &&
          spatialAudioRef.current.ctx.state === 'suspended'
        ) {
          spatialAudioRef.current.ctx.resume().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (spatialAudioRef.current) {
      spatialAudioRef.current.setMuted(metabolic.isMuted);
      spatialAudioRef.current.updateBioState(
        valence,
        ecosystem?.globalTension ?? 40,
        circadian.isResting
      );
    }
  }, [metabolic.isMuted, valence, ecosystem?.globalTension, circadian.isResting]);

  useEffect(() => {
    return () => {
      if (spatialAudioRef.current) {
        spatialAudioRef.current.dispose();
        spatialAudioRef.current = null;
      }
    };
  }, []);

  const handleMindSnapshot = useCallback((next: AutonomousMindSnapshot) => {
    setMindSnap((prev) => {
      if (
        prev &&
        prev.action === next.action &&
        Math.round(prev.energy * 100) === Math.round(next.energy * 100) &&
        prev.unlockedSkills.length === next.unlockedSkills.length
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (customGlbUrl) {
      neuralGraphicsCore.memoryManager.trackBlobUrl(customGlbUrl);
    }
    return () => {
      if (customGlbUrl) {
        neuralGraphicsCore.memoryManager.releaseBlobUrl(customGlbUrl);
      }
    };
  }, [customGlbUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockExpanded((v) => !v);
      } else if (e.key === 'Escape') {
        setActiveSheet('none');
        setEcosystemPanelOpen(false);
        setRenamingHud(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [renamingHud, setRenamingHud] = useState(false);
  const [hudNameDraft, setHudNameDraft] = useState(creature.name || '');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [faceLoading, setFaceLoading] = useState(false);
  const [faceResult, setFaceResult] = useState<FacialObservationResult | null>(null);
  const [sensorError, setSensorError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState<VoiceAnalysisResult | null>(null);

  const [creatureSpeaking, setCreatureSpeaking] = useState(false);
  const [freeSpeechLoading, setFreeSpeechLoading] = useState(false);
  const [freeSpeechBubble, setFreeSpeechBubble] = useState<{
    speech: string;
    internalImpulse: string;
    moodTone: string;
  } | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const freeSpeechBusyRef = useRef(false);
  const bubbleTimerRef = useRef<number | null>(null);
  const initialFreeSpeechRef = useRef(false);

  const [ambientPresenceActive, setAmbientPresenceActive] = useState(false);
  const [ambientCapabilities, setAmbientCapabilities] = useState<{ vision: boolean; audio: boolean }>({
    vision: false,
    audio: false,
  });
  const [ambientGaze, setAmbientGaze] = useState<{ x: number; y: number } | null>(null);
  const ambientVideoRef = useRef<HTMLVideoElement | null>(null);
  const ambientStreamRef = useRef<MediaStream | null>(null);
  const ambientAudioCtxRef = useRef<AudioContext | null>(null);
  const ambientVadIntervalRef = useRef<number | null>(null);
  const ambientVisionTimerRef = useRef<number | null>(null);
  const ambientInitialVisionTimerRef = useRef<number | null>(null);
  const ambientRecorderRef = useRef<MediaRecorder | null>(null);
  const ambientCancellingRef = useRef(false);
  const ambientSessionTokenRef = useRef(0);
  const autoAmbientAttemptedRef = useRef(false);
  const ambientPausedStorageKey = `homunculus_ambient_paused_${profile.uid || profile.username || 'local'}`;
  const ambientUserPausedRef = useRef<boolean>(
    (() => {
      if (typeof window === 'undefined') return false;
      try {
        return window.localStorage.getItem(ambientPausedStorageKey) === '1';
      } catch {
        return false;
      }
    })()
  );
  useEffect(() => {
    try {
      ambientUserPausedRef.current = window.localStorage.getItem(ambientPausedStorageKey) === '1';
    } catch {
      ambientUserPausedRef.current = false;
    }
  }, [ambientPausedStorageKey]);

  const prevAmbientFrameRef = useRef<Float32Array | null>(null);
  const ambientObservationRef = useRef<AmbientObservationContext | undefined>(ambientObservation);
  ambientObservationRef.current = ambientObservation;
  const ambientRuntimeRef = useRef({
    creatureSpeaking,
    globalTension: ecosystem?.globalTension ?? 40,
    isMuted: metabolic.isMuted,
    valence,
  });
  ambientRuntimeRef.current = {
    creatureSpeaking,
    globalTension: ecosystem?.globalTension ?? 40,
    isMuted: metabolic.isMuted,
    valence,
  };

  const stopAmbientPresence = useCallback(
    (userRequested = false) => {
      ambientCancellingRef.current = true;
      ambientSessionTokenRef.current += 1;
      if (userRequested) {
        ambientUserPausedRef.current = true;
        try {
          window.localStorage.setItem(ambientPausedStorageKey, '1');
        } catch {
          // Safe storage
        }
        onAmbientObservationChange?.(undefined);
      }
      if (ambientInitialVisionTimerRef.current !== null) {
        clearTimeout(ambientInitialVisionTimerRef.current);
        ambientInitialVisionTimerRef.current = null;
      }
      if (ambientVadIntervalRef.current !== null) {
        clearInterval(ambientVadIntervalRef.current);
        ambientVadIntervalRef.current = null;
      }
      if (ambientVisionTimerRef.current !== null) {
        clearInterval(ambientVisionTimerRef.current);
        ambientVisionTimerRef.current = null;
      }
      if (ambientRecorderRef.current) {
        try {
          if (ambientRecorderRef.current.state === 'recording') {
            ambientRecorderRef.current.stop();
          }
        } catch {
          // Safe stop
        }
        ambientRecorderRef.current = null;
      }
      if (ambientStreamRef.current) {
        ambientStreamRef.current.getTracks().forEach((t) => t.stop());
        ambientStreamRef.current = null;
      }
      if (ambientVideoRef.current) {
        try {
          ambientVideoRef.current.pause();
          ambientVideoRef.current.srcObject = null;
        } catch {
          // Safe video cleanup
        }
      }
      if (ambientAudioCtxRef.current && ambientAudioCtxRef.current.state !== 'closed') {
        ambientAudioCtxRef.current.close().catch(() => {});
        ambientAudioCtxRef.current = null;
      }
      prevAmbientFrameRef.current = null;
      setAmbientPresenceActive(false);
      setAmbientCapabilities({ vision: false, audio: false });
      setAmbientGaze(null);
    },
    [ambientPausedStorageKey, onAmbientObservationChange]
  );

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) {
        clearTimeout(tapTimerRef.current);
      }
      if (bubbleTimerRef.current !== null) {
        clearTimeout(bubbleTimerRef.current);
      }
      stopCameraStream();
      stopAmbientPresence(false);
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
    };
  }, [stopAmbientPresence, stopCameraStream]);

  const showBubble = useCallback(
    (payload: { speech: string; internalImpulse: string; moodTone: string }) => {
      setFreeSpeechBubble(payload);
      if (bubbleTimerRef.current !== null) clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = window.setTimeout(() => {
        setFreeSpeechBubble(null);
        bubbleTimerRef.current = null;
      }, 24_000);
    },
    []
  );

  const showTapHint = useCallback((msg: string) => {
    setTapHint(msg);
    if (tapTimerRef.current !== null) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      setTapHint(null);
      tapTimerRef.current = null;
    }, 2800);
  }, []);

  const triggerFreeWillSpeech = useCallback(
    async (
      reason: 'manual' | 'autonomous_idle' | 'ambient_vision' | 'ambient_voice' | 'world_shaped',
      obsOverride?: AmbientObservationContext,
      playAudio = true
    ) => {
      if (freeSpeechBusyRef.current) return;
      freeSpeechBusyRef.current = true;
      if (reason === 'manual') setFreeSpeechLoading(true);
      try {
        const res = await spontaneousSpeechApi({
          userName,
          creatureName: creature.name || creature.seedCode,
          initialMemory: creature.initialMemory,
          seedCode: creature.seedCode,
          stage: creature.stage,
          evolutionLevel: creature.evolutionLevel,
          maturityLevel: creature.maturityLevel ?? 1,
          dna: creature.dna,
          attributes: creature.attributes,
          levelProgress: creature.levelProgress,
          expectations: creature.expectations
            ? {
                focuses: creature.expectations.focuses,
                customIntent: creature.expectations.customIntent,
              }
            : undefined,
          skillRanks: creature.skillRanks,
          recycledFeed: recycledItems.slice(0, 8).map((r) => ({
            title: r.title,
            sourceType: r.sourceType,
            biomassGained: r.biomassGained,
            xpGained: r.xpGained,
            alignedExpectations: r.alignedExpectations,
            aiDigestSummary: r.aiDigestSummary,
          })),
          experiences: experiences.slice(0, 14).map((e) => ({
            id: e.id,
            title: e.title,
            category: e.category,
            approximateDate: e.approximateDate,
            narrative: e.narrative,
            howItChangedMe: e.howItChangedMe,
            values: e.aiAnalysis?.valuesExpressed || [],
          })),
          snapshots: snapshots.slice(0, 6).map((s) => ({
            versionNumber: s.versionNumber,
            milestoneTitle: s.milestoneTitle,
            stage: s.stage,
            learnedSummary: s.learnedSummary,
          })),
          recentHistory: messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          ambientObservation: obsOverride || ambientObservationRef.current,
          triggerReason: reason,
          worldNodesCount: worldNodes.length,
          ecosystemTension: ecosystem?.globalTension ?? 40,
          activeBioFormName: activeBioForm?.commonName,
        });

        showBubble({
          speech: res.speech,
          internalImpulse: res.internalImpulse,
          moodTone: res.moodTone,
        });

        if (playAudio) {
          setCreatureSpeaking(true);
          try {
            const { audioBase64, mimeType } = await speakTextApi(res.speech, valence);
            const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
            voiceAudioRef.current = audio;
            audio.onended = () => {
              setCreatureSpeaking(false);
              voiceAudioRef.current = null;
            };
            audio.onerror = () => {
              setCreatureSpeaking(false);
              voiceAudioRef.current = null;
            };
            await audio.play();
          } catch {
            setCreatureSpeaking(false);
            if (!metabolic.isMuted) {
              playCreatureDistinctSound({
                valence,
                tension: ecosystem?.globalTension ?? 40,
                volume: 0.055,
              });
              spatialAudioRef.current?.triggerSpatialPulse(0, 0, 0.09);
            }
          }
        }

        if (res.wantsToReshapeWorld && autonomousFreeWill && !circadian.isResting && !worldActionLoading) {
          void onAutonomousWorldStep(res.worldWishHint).catch(() => {});
        }
      } catch {
        // Fallback
      } finally {
        freeSpeechBusyRef.current = false;
        setFreeSpeechLoading(false);
      }
    },
    [
      activeBioForm?.commonName,
      autonomousFreeWill,
      circadian.isResting,
      creature,
      ecosystem?.globalTension,
      experiences,
      messages,
      metabolic.isMuted,
      onAutonomousWorldStep,
      recycledItems,
      showBubble,
      snapshots,
      userName,
      valence,
      worldActionLoading,
      worldNodes.length,
    ]
  );

  useEffect(() => {
    if (!autonomousFreeWill || inLimbo) return;
    let initialTimer: number | null = null;
    if (!initialFreeSpeechRef.current) {
      initialTimer = window.setTimeout(() => {
        if (initialFreeSpeechRef.current) return;
        initialFreeSpeechRef.current = true;
        if (freeSpeechBusyRef.current || creatureSpeaking) return;
        void triggerFreeWillSpeech('autonomous_idle', undefined, !metabolic.isMuted && !circadian.isResting);
      }, 10_000);
    }
    const timer = window.setInterval(() => {
      if (freeSpeechBusyRef.current || creatureSpeaking) return;
      void triggerFreeWillSpeech('autonomous_idle', undefined, !metabolic.isMuted && !circadian.isResting);
    }, 60_000);
    return () => {
      if (initialTimer !== null) clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [autonomousFreeWill, circadian.isResting, creatureSpeaking, inLimbo, metabolic.isMuted, triggerFreeWillSpeech]);

  useEffect(() => {
    if (metabolic.isMuted || circadian.isResting || creatureSpeaking || inLimbo) return;
    let cancelled = false;
    let timerId: number | null = null;
    const scheduleNext = () => {
      const delayMs = 32_000 + Math.floor(Math.random() * 26_000);
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (!freeSpeechBusyRef.current && !creatureSpeaking) {
          playCreatureDistinctSound({
            valence,
            tension: ecosystem?.globalTension ?? 40,
            volume: 0.042,
          });
          spatialAudioRef.current?.triggerSpatialPulse(
            (Math.random() - 0.5) * 1.6,
            (Math.random() - 0.5) * 0.8,
            0.06
          );
        }
        scheduleNext();
      }, delayMs);
    };
    scheduleNext();
    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [circadian.isResting, creatureSpeaking, ecosystem?.globalTension, inLimbo, metabolic.isMuted, valence]);

  async function handleSpeakIdentity() {
    ensureAudioUnlocked();
    if (creatureSpeaking && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
      setCreatureSpeaking(false);
      return;
    }
    if (metabolic.isMuted) {
      await onToggleMute({ isMuted: false });
    }
    await triggerFreeWillSpeech('manual', undefined, true);
  }

  const startAmbientPresenceStream = useCallback(
    async (silentAutoAttempt = false) => {
      if (silentAutoAttempt && ambientUserPausedRef.current) return;
      if (!silentAutoAttempt) setSensorError(null);
      if (ambientStreamRef.current) return;
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!silentAutoAttempt) {
          setSensorError('Este navegador no admite acceso multimedia para presencia ambiental.');
        }
        return;
      }

      const requestToken = ++ambientSessionTokenRef.current;
      ambientCancellingRef.current = false;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            audio: true,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            });
          }
        }

        if (
          ambientCancellingRef.current ||
          ambientSessionTokenRef.current !== requestToken ||
          (silentAutoAttempt && ambientUserPausedRef.current)
        ) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const hasVideo = stream.getVideoTracks().length > 0;
        const hasAudio = stream.getAudioTracks().length > 0;
        if (!hasVideo && !hasAudio) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error('No se detectaron sensores activos.');
        }

        ambientStreamRef.current = stream;
        setAmbientCapabilities({ vision: hasVideo, audio: hasAudio });
        setAmbientPresenceActive(true);
        if (!silentAutoAttempt) {
          await onUpdateConsent({
            consentCamera: hasVideo ? true : profile.consentCamera,
            consentMic: hasAudio ? true : profile.consentMic,
          });
          if (ambientCancellingRef.current || ambientSessionTokenRef.current !== requestToken) {
            return;
          }
        }

        if (hasVideo && ambientVideoRef.current) {
          ambientVideoRef.current.srcObject = stream;
          ambientVideoRef.current.play().catch(() => {});

          const sampleAmbientVision = async () => {
            const vid = ambientVideoRef.current;
            if (!vid || ambientCancellingRef.current || vid.videoWidth < 20) return;
            try {
              const thumb = document.createElement('canvas');
              thumb.width = 16;
              thumb.height = 12;
              const tCtx = thumb.getContext('2d');
              if (tCtx) {
                tCtx.drawImage(vid, 0, 0, 16, 12);
                const imgData = tCtx.getImageData(0, 0, 16, 12).data;
                const luma = new Float32Array(16 * 12);
                for (let i = 0; i < luma.length; i++) {
                  const p = i * 4;
                  luma[i] = (imgData[p] * 0.299 + imgData[p + 1] * 0.587 + imgData[p + 2] * 0.114) / 255;
                }
                const prev = prevAmbientFrameRef.current;
                prevAmbientFrameRef.current = luma;
                if (prev && prev.length === luma.length) {
                  let diffSum = 0;
                  for (let i = 0; i < luma.length; i++) {
                    diffSum += Math.abs(luma[i] - prev[i]);
                  }
                  if (diffSum / luma.length < 0.035) {
                    return;
                  }
                }
              }

              const canvas = document.createElement('canvas');
              canvas.width = Math.min(320, vid.videoWidth);
              canvas.height = Math.min(240, vid.videoHeight);
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
              const base64 = dataUrl.split(',')[1];
              const prevFace = ambientObservationRef.current?.faceSummary;
              const res = await analyzeFaceApi({
                imageBase64: base64,
                imageMimeType: 'image/jpeg',
                previousObservation: prevFace,
                consentGranted: true,
              });
              if (ambientCancellingRef.current) return;
              const gazeCoords = deriveGazeFromObservation(res.headPostureAndGaze);
              setAmbientGaze(gazeCoords);
              if (spatialAudioRef.current && spatialAudioRef.current.panner.positionX) {
                spatialAudioRef.current.panner.positionX.setTargetAtTime(
                  gazeCoords.x * 2.2,
                  spatialAudioRef.current.ctx.currentTime,
                  0.3
                );
                spatialAudioRef.current.panner.positionY.setTargetAtTime(
                  gazeCoords.y * 1.5,
                  spatialAudioRef.current.ctx.currentTime,
                  0.3
                );
              }
              const nextObs: AmbientObservationContext = {
                ...(ambientObservationRef.current || {}),
                faceSummary: res.observableExpression,
                headPostureAndGaze: res.headPostureAndGaze,
              };
              onAmbientObservationChange?.(nextObs);
              await onApplyFacialShift(res.suggestedPresenceShift || {}, res.observableExpression);
              const rt = ambientRuntimeRef.current;
              if (
                !rt.isMuted &&
                prevFace &&
                prevFace !== res.observableExpression &&
                !rt.creatureSpeaking
              ) {
                playCreatureDistinctSound({
                  valence: rt.valence,
                  tension: rt.globalTension,
                  volume: 0.026,
                });
                spatialAudioRef.current?.triggerSpatialPulse(gazeCoords.x, gazeCoords.y, 0.04);
              }
            } catch {
              // Non-blocking ambient poll
            }
          };

          ambientInitialVisionTimerRef.current = window.setTimeout(() => {
            ambientInitialVisionTimerRef.current = null;
            if (!ambientCancellingRef.current) void sampleAmbientVision();
          }, 12_000);
          ambientVisionTimerRef.current = window.setInterval(() => {
            void sampleAmbientVision();
          }, 180_000);
        }

        if (hasAudio) {
          try {
            const audioOnlyStream = new MediaStream(stream.getAudioTracks());
            const ctx = new AudioContext();
            ambientAudioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(audioOnlyStream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            const buf = new Uint8Array(analyser.fftSize);

            let speechActive = false;
            let speechStartMs = 0;
            let lastLoudMs = 0;
            let lastUploadMs = 0;
            let voiceBusy = false;

            ambientVadIntervalRef.current = window.setInterval(() => {
              if (ambientCancellingRef.current || voiceBusy) return;
              analyser.getByteTimeDomainData(buf);
              let sumSq = 0;
              for (let i = 0; i < buf.length; i++) {
                const norm = (buf[i] - 128) / 128;
                sumSq += norm * norm;
              }
              const rms = Math.sqrt(sumSq / buf.length);
              const now = Date.now();

              if (!speechActive) {
                if (rms > 0.032 && now - lastUploadMs > 24_000) {
                  speechActive = true;
                  speechStartMs = now;
                  lastLoudMs = now;
                  try {
                    const rec = new MediaRecorder(audioOnlyStream);
                    const chunks: Blob[] = [];
                    rec.ondataavailable = (ev) => {
                      if (ev.data.size > 0) chunks.push(ev.data);
                    };
                    rec.onstop = async () => {
                      if (ambientCancellingRef.current || chunks.length === 0) return;
                      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
                      if (blob.size < 900) return;
                      voiceBusy = true;
                      lastUploadMs = Date.now();
                      try {
                        const [acousticMetrics, audioBase64] = await Promise.all([
                          computeAcousticMetrics(blob),
                          blobToBase64(blob),
                        ]);
                        const vRes = await analyzeVoiceApi({
                          audioBase64,
                          audioMimeType: blob.type || 'audio/webm',
                          acousticMetrics,
                          consentGranted: true,
                        });
                        if (ambientCancellingRef.current) return;
                        const cleanTranscript = (vRes.transcript || '').trim();
                        if (cleanTranscript && !cleanTranscript.startsWith('[')) {
                          const nextObs: AmbientObservationContext = {
                            ...(ambientObservationRef.current || {}),
                            voiceSummary: vRes.rhythmAndPace,
                            heardTranscript: cleanTranscript.slice(0, 260),
                          };
                          onAmbientObservationChange?.(nextObs);
                          void triggerFreeWillSpeech(
                            'ambient_voice',
                            nextObs,
                            !ambientRuntimeRef.current.isMuted
                          );
                        }
                      } catch {
                        // Silent fallback
                      } finally {
                        voiceBusy = false;
                      }
                    };
                    ambientRecorderRef.current = rec;
                    rec.start();
                  } catch {
                    speechActive = false;
                  }
                }
              } else {
                if (rms > 0.025) lastLoudMs = now;
                const elapsedSpeech = now - speechStartMs;
                const silenceMs = now - lastLoudMs;
                if ((silenceMs > 1150 && elapsedSpeech > 750) || elapsedSpeech > 7500) {
                  speechActive = false;
                  if (ambientRecorderRef.current && ambientRecorderRef.current.state === 'recording') {
                    ambientRecorderRef.current.stop();
                    ambientRecorderRef.current = null;
                  }
                }
              }
            }, 140);
          } catch {
            // Audio context restricted
          }
        }

        if (!silentAutoAttempt) {
          showTapHint('Presencia ambiental discreta activada en segundo plano.');
        }
      } catch {
        stopAmbientPresence(false);
        if (!silentAutoAttempt) {
          setSensorError('No se otorgó permiso de cámara/micrófono para la presencia ambiental.');
        }
      }
    },
    [
      onAmbientObservationChange,
      onApplyFacialShift,
      onUpdateConsent,
      profile.consentCamera,
      profile.consentMic,
      showTapHint,
      stopAmbientPresence,
      triggerFreeWillSpeech,
    ]
  );

  useEffect(() => {
    if (!profile.consentCamera && !profile.consentMic) return;
    if (ambientUserPausedRef.current || autoAmbientAttemptedRef.current || ambientStreamRef.current) {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let cancelled = false;
    (async () => {
      try {
        const [camPerm, micPerm] = await Promise.all([
          navigator.permissions.query({ name: 'camera' as PermissionName }).catch(() => null),
          navigator.permissions.query({ name: 'microphone' as PermissionName }).catch(() => null),
        ]);
        if (
          cancelled ||
          ambientUserPausedRef.current ||
          autoAmbientAttemptedRef.current ||
          ambientStreamRef.current
        ) {
          return;
        }
        if (camPerm?.state === 'granted' || micPerm?.state === 'granted') {
          autoAmbientAttemptedRef.current = true;
          await startAmbientPresenceStream(true);
        }
      } catch {
        // Query unsupported
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile.consentCamera, profile.consentMic, startAmbientPresenceStream]);

  function handleStopAmbientPresenceClick() {
    setSensorError(null);
    stopAmbientPresence(true);
    showTapHint('Presencia ambiental discreta detenida.');
  }

  async function handleToggleAmbientPresence() {
    ensureAudioUnlocked();
    setSensorError(null);
    if (ambientPresenceActive || ambientStreamRef.current) {
      handleStopAmbientPresenceClick();
      return;
    }
    ambientUserPausedRef.current = false;
    try {
      window.localStorage.removeItem(ambientPausedStorageKey);
    } catch {
      // Safe storage
    }
    await startAmbientPresenceStream(false);
  }

  async function handleStartCamera() {
    setSensorError(null);
    try {
      if (!profile.consentCamera) {
        await onUpdateConsent({ consentCamera: true });
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setSensorError('No se pudo acceder a la cámara. Verifica los permisos del navegador.');
    }
  }

  async function handleCaptureFace() {
    if (!videoRef.current || faceLoading) return;
    setFaceLoading(true);
    setSensorError(null);
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(640, video.videoWidth || 640);
      canvas.height = Math.min(480, video.videoHeight || 480);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas no disponible');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const base64 = dataUrl.split(',')[1];

      const result = await analyzeFaceApi({
        imageBase64: base64,
        imageMimeType: 'image/jpeg',
        previousObservation: faceResult?.observableExpression,
        consentGranted: true,
      });
      setFaceResult(result);
      await onApplyFacialShift(result.suggestedPresenceShift || {}, result.observableExpression);
      stopCameraStream();
    } catch (err) {
      setSensorError(err instanceof Error ? err.message : 'Error analizando la captura.');
    } finally {
      setFaceLoading(false);
    }
  }

  async function handleToggleRecording() {
    setSensorError(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    try {
      if (!profile.consentMic) {
        await onUpdateConsent({ consentMic: true });
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setVoiceLoading(true);
        try {
          const [acousticMetrics, audioBase64] = await Promise.all([
            computeAcousticMetrics(blob),
            blobToBase64(blob),
          ]);
          const res = await analyzeVoiceApi({
            audioBase64,
            audioMimeType: blob.type || 'audio/webm',
            acousticMetrics,
            consentGranted: true,
          });
          setVoiceResult(res);
        } catch (err) {
          setSensorError(err instanceof Error ? err.message : 'Error analizando audio.');
        } finally {
          setVoiceLoading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setSensorError('No se pudo acceder al micrófono. Verifica los permisos del navegador.');
    }
  }

  const mutationTier =
    (creature.dynamicMutations?.length ?? 0) + Math.max(0, levelProgress.level - 1);

  const handleSketchfabLoadFailed = useCallback(() => {
    setSketchfabModel((prev) => {
      prev?.archive.cleanup();
      return null;
    });
    showTapHint('Respaldo procedural activo para la morfología 3D.');
  }, [showTapHint]);

  const triggerSketchfabEvolution = useCallback(
    async (keywordHint?: string, announce = false) => {
      if (customGlbUrl) return;
      sketchfabAbortRef.current?.abort();
      const controller = new AbortController();
      sketchfabAbortRef.current = controller;
      setSketchfabLoading(true);
      try {
        const loaded = await fetchRandomSketchfabEvolutionModel({
          keywordHint,
          excludeUids: recentSketchfabUidsRef.current,
          maxFaces: 36000,
          timeoutMs: 12000,
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          loaded?.archive.cleanup();
          return;
        }
        if (loaded) {
          recentSketchfabUidsRef.current = [
            loaded.uid,
            ...recentSketchfabUidsRef.current.filter((u) => u !== loaded.uid),
          ].slice(0, 8);
          setSketchfabModel((prev) => {
            prev?.archive.cleanup();
            return loaded;
          });
          showTapHint(
            loaded.fromCache
              ? `Morfología 3D local (${loaded.keyword}): ${loaded.name}`
              : `Morfología 3D (${loaded.keyword}): ${loaded.name}`
          );
        } else if (announce) {
          showTapHint('Sin conexión 3D externa; usando morfología procedural de respaldo.');
        }
      } finally {
        if (sketchfabAbortRef.current === controller) {
          setSketchfabLoading(false);
        }
      }
    },
    [customGlbUrl, showTapHint]
  );

  const activeDinoType = isDinosaurSpecies(activeBioForm?.id || activeBioForm?.commonName);
  const isHumanBlockedForm = Boolean(activeBioForm && !isAnimalOrCreatureSpecies(activeBioForm));

  // Al reabrir la app, carga al instante la especie animal/criatura descubierta desde IndexedDB sin gastar datos (excepto dinosaurios procedurales o formas bloqueadas)
  const startupCacheAttemptedRef = useRef(false);
  useEffect(() => {
    if (startupCacheAttemptedRef.current || customGlbUrl || activeDinoType || isHumanBlockedForm) return;
    startupCacheAttemptedRef.current = true;
    let cancelled = false;
    const hint = activeBioForm?.commonName || activeBioForm?.scientificName || creature.stage;
    void loadCachedSketchfabOnStartup(hint).then((cached) => {
      if (cancelled || !cached) return;
      if (sketchfabAbortRef.current) {
        cached.archive.cleanup();
        return;
      }
      recentSketchfabUidsRef.current = [cached.uid];
      setSketchfabModel((prev) => {
        if (prev) {
          cached.archive.cleanup();
          return prev;
        }
        return cached;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeBioForm?.commonName, activeBioForm?.scientificName, activeDinoType, creature.stage, customGlbUrl, isHumanBlockedForm]);

  useEffect(() => {
    if ((activeDinoType || isHumanBlockedForm) && !customGlbUrl && sketchfabModel) {
      sketchfabAbortRef.current?.abort();
      setSketchfabModel((prev) => {
        prev?.archive.cleanup();
        return null;
      });
    }
  }, [activeDinoType, customGlbUrl, isHumanBlockedForm, sketchfabModel]);

  useEffect(() => {
    const cur = {
      stage: creature.stage,
      level: levelProgress.level,
      bioFormId: activeBioForm?.id || 'primordial',
      mutationsCount: creature.dynamicMutations?.length ?? 0,
    };
    const prev = prevEvolutionSigRef.current;
    if (!prev) {
      prevEvolutionSigRef.current = cur;
      return;
    }
    prevEvolutionSigRef.current = cur;

    if (activeDinoType || isHumanBlockedForm) {
      return;
    }

    const majorEvolutionChanged =
      prev.stage !== cur.stage ||
      prev.level !== cur.level ||
      prev.bioFormId !== cur.bioFormId;
    const mutationIncreased = cur.mutationsCount > prev.mutationsCount;

    if (!customGlbUrl && (majorEvolutionChanged || (mutationIncreased && !sketchfabModel))) {
      const hint = activeBioForm?.commonName || activeBioForm?.scientificName || creature.stage;
      void triggerSketchfabEvolution(hint, majorEvolutionChanged);
    }
  }, [
    creature.stage,
    levelProgress.level,
    activeBioForm?.id,
    activeBioForm?.commonName,
    activeBioForm?.scientificName,
    activeDinoType,
    isHumanBlockedForm,
    creature.dynamicMutations?.length,
    customGlbUrl,
    sketchfabModel,
    triggerSketchfabEvolution,
  ]);

  useEffect(() => {
    return () => {
      sketchfabAbortRef.current?.abort();
      setSketchfabModel((prev) => {
        prev?.archive.cleanup();
        return null;
      });
    };
  }, []);

  const handleGlbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;
    try {
      const nextUrl = await convertCustomFilesToGlbUrl(files);
      setCustomGlbUrl(nextUrl);
      showTapHint('Modelo 3D (.glb/.gltf/.obj/.mtl) cargado y asignado a la criatura.');
    } catch (err) {
      showTapHint(err instanceof Error ? err.message : 'No se pudo procesar el modelo 3D.');
    }
  };

  const handleCreatureTap = () => {
    ensureAudioUnlocked();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // Safe vibration
      }
    }
    if (!metabolic.isMuted && !circadian.isResting && !creatureSpeaking) {
      playCreatureDistinctSound({
        valence,
        tension: ecosystem?.globalTension ?? 40,
        volume: 0.052,
      });
      spatialAudioRef.current?.triggerSpatialPulse(0, 0, 0.1);
    }
    setActiveSheet('none');
    if (!inLimbo) {
      onSetInLimbo(true);
      showTapHint(`Ingresando al cuarto cuántico LIMBO de ${creature.name || 'tu Homúnculo'}`);
    } else {
      showTapHint(`${creature.name || 'Homúnculo'} percibe tu presencia`);
    }
  };

  const handleSaveHudName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = hudNameDraft.trim();
    if (clean) {
      try {
        await onRenameCreature(clean);
      } catch (err) {
        showTapHint(err instanceof Error ? err.message : 'No se pudo actualizar el nombre.');
      }
    }
    setRenamingHud(false);
  };

  const activeThreatCount =
    ecosystem?.dangerousCreatures.filter((d) => !d.isEvaded).length ?? 0;
  const stageMeta = STAGE_LABELS[creature.stage];
  const energyPct = Math.round((mindSnap?.energy ?? 1) * 100);

  useEffect(() => {
    autonomousGameDirector.reportCreatureTelemetry({
      name: creature.name || creature.seedCode,
      stage: creature.stage,
      bioFormName: activeBioForm?.commonName || null,
      level: levelProgress.level,
      biomass: levelProgress.biomass,
      energyPct,
      isResting: circadian.isResting,
      isSpeaking: creatureSpeaking,
      traits: creature.dna.traits,
      mindSnap,
    });
    autonomousGameDirector.reportAudioState(metabolic.isMuted);
  }, [
    creature.name,
    creature.seedCode,
    creature.stage,
    creature.dna.traits,
    activeBioForm?.commonName,
    levelProgress.level,
    levelProgress.biomass,
    energyPct,
    circadian.isResting,
    creatureSpeaking,
    mindSnap,
    metabolic.isMuted,
  ]);

  return (
    <div
      className={`relative w-full h-full flex flex-col overflow-hidden bg-[#07080C] select-none ${
        isFullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >
      {/* ZONA A: BARRA SUPERIOR — ESTADO DEL HOMÚNCULO + AVISOS ORDENADOS */}
      <div className="pointer-events-none absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 z-10 flex flex-col gap-2 max-w-4xl mx-auto">
        <div className="pointer-events-auto w-full bg-[#080B14]/92 border border-white/15 rounded-2xl px-3 py-2.5 shadow-xl">
          {renamingHud ? (
            <form
              onSubmit={handleSaveHudName}
              className="flex flex-wrap items-center gap-1.5 w-full"
            >
              <input
                type="text"
                value={hudNameDraft}
                onChange={(e) => setHudNameDraft(e.target.value)}
                maxLength={60}
                autoFocus
                className="min-h-[36px] flex-1 min-w-[140px] px-2.5 rounded-lg bg-[#11131B] border border-white/15 text-xs text-[#F6F4EF] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-bold shrink-0"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setRenamingHud(false)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#11131B] border border-white/15 text-xs text-zinc-300 shrink-0"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-1.5 w-full min-w-0">
              {/* Fila 1: Identidad de la criatura y acciones rápidas */}
              <div className="flex items-center justify-between gap-2 w-full min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  <h2 className="font-serif text-base sm:text-lg font-semibold text-[#FFFFFF] leading-none tracking-wide truncate">
                    {creature.name || 'Homúnculo'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setHudNameDraft(creature.name || '');
                      setRenamingHud(true);
                    }}
                    className="p-1 rounded-md text-zinc-400 hover:text-[#F5D061] transition-colors shrink-0"
                    aria-label="Cambiar nombre de la criatura"
                    title="Cambiar nombre"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#111829] border border-[#F5D061]/30 text-[#FDE68A] leading-none shrink-0">
                    {stageMeta.name}
                  </span>

                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none truncate max-w-[105px] sm:max-w-[180px] ${
                      activeBioForm
                        ? 'bg-[#0E1526] border border-[#38BDF8]/40 text-[#7DD3FC]'
                        : 'bg-white/5 border border-white/10 text-zinc-300'
                    }`}
                  >
                    {activeBioForm ? activeBioForm.commonName : 'Primordial'}
                  </span>
                </div>

                {/* Quick Top-Right Stage Utility */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {!isFullscreen && (
                    <button
                      type="button"
                      onClick={onGoToExperiences}
                      disabled={circadian.isResting}
                      className="min-h-[34px] px-2.5 sm:px-3 py-1 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#07080C] text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-45 shadow-md flex items-center gap-1.5"
                      title="Alimentar al Homúnculo"
                    >
                      <span>Alimentar</span>
                    </button>
                  )}

                  {isFullscreen && onOpenPrivacy && (
                    <button
                      type="button"
                      onClick={onOpenPrivacy}
                      className="min-h-[34px] min-w-[34px] px-2 py-1 rounded-xl bg-[#101524] border border-white/15 text-xs font-medium text-zinc-200 hover:text-white hover:border-[#F5D061]/55 flex items-center justify-center gap-1 transition-colors shadow-sm"
                      aria-label="Privacidad y configuración"
                      title="Privacidad y configuración"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#F5D061]" />
                      {unreadNotifs > 0 && (
                        <span className="font-mono text-[10px] text-[#F5D061]">{unreadNotifs}</span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsFullscreen((v) => !v)}
                    className="min-h-[34px] min-w-[34px] px-2 sm:px-2.5 py-1 rounded-xl bg-[#101524] border border-white/15 text-xs font-medium text-zinc-200 hover:text-white hover:border-[#38BDF8]/55 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
                    aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Ampliar escena 3D'}
                    title={isFullscreen ? 'Salir de pantalla completa' : 'Ampliar escena 3D'}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4 text-[#38BDF8]" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-[#38BDF8]" />
                    )}
                    <span className="hidden sm:inline">{isFullscreen ? 'Normal' : 'Expandir'}</span>
                  </button>
                </div>
              </div>

              {/* Fila 2: Telemetría compacta sin cortes ni desbordamiento */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-[#E2E8F0] leading-tight w-full min-w-0">
                <span className="font-mono tabular-nums font-bold text-[#F5D061]">
                  Nv.{levelProgress.level}
                </span>
                <span className="text-zinc-600 font-mono" aria-hidden="true">·</span>
                <span className="font-mono text-zinc-300">
                  {Math.floor(levelProgress.biomass)} bio
                </span>
                <span className="text-zinc-600 font-mono sm:hidden" aria-hidden="true">·</span>
                <span className="text-[#FDE68A] font-medium sm:hidden">
                  {stageMeta.name}
                </span>
                <span className="text-zinc-600 font-mono" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      circadian.isResting
                        ? 'bg-indigo-400'
                        : activeThreatCount > 0
                          ? 'bg-amber-400'
                          : 'bg-[#34D399]'
                    }`}
                  />
                  <span className="text-[#A7F3D0] truncate">
                    {circadian.isResting ? 'Reposo' : mindSnap?.actionLabel || 'Vigilante'}
                  </span>
                </span>
                <span className="text-zinc-600 font-mono hidden sm:inline" aria-hidden="true">·</span>
                <span className="font-mono text-zinc-300 hidden sm:inline">
                  {energyPct}%
                </span>
                <span className="text-zinc-600 font-mono" aria-hidden="true">·</span>
                <span className="font-mono text-[#38BDF8]">
                  Ciclo {nextCycleMins}m
                </span>
                {Boolean(creature.activeFormExpiresAt && creature.activeFormExpiresAt > 0) && (
                  <>
                    <span className="text-zinc-600 font-mono" aria-hidden="true">·</span>
                    <span className="font-mono text-[#FDE68A]" title="Tiempo restante de la forma actual (bloqueada 5 minutos)">
                      {(() => {
                        const remSec = Math.max(0, Math.ceil((Number(creature.activeFormExpiresAt || 0) - circadianNowMs) / 1000));
                        const mm = Math.floor(remSec / 60).toString().padStart(2, '0');
                        const ss = (remSec % 60).toString().padStart(2, '0');
                        return `${mm}:${ss}`;
                      })()}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Reposo de asimilación (flujo vertical ordenado, w-full, sin solapamientos) */}
        {circadian.isResting && !inLimbo && (
          <div className="pointer-events-auto w-full bg-[#101428]/95 border border-indigo-400/50 rounded-xl px-3 py-2 text-xs text-indigo-50 flex items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="truncate font-medium">Reposo de asimilación</span>
            </div>
            <strong className="font-mono text-indigo-200 shrink-0">
              {formatRemainingTime(circadian.restRemainingMs)}
            </strong>
          </div>
        )}

        {/* Presencia discreta (flujo vertical ordenado, w-full, sin solapamientos) */}
        {ambientPresenceActive && !inLimbo && (
          <div className="pointer-events-auto w-full bg-[#0B0E17]/95 border border-[#7DD3FC]/45 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#E0F2FE] shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <Radio className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
              <span className="font-medium truncate">
                {ambientCapabilities.vision && ambientCapabilities.audio
                  ? 'Presencia discreta (visión + oído)'
                  : ambientCapabilities.vision
                    ? 'Presencia discreta (visión)'
                    : 'Presencia discreta (oído)'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleStopAmbientPresenceClick}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-400/50 text-rose-200 hover:text-white hover:border-rose-300 font-semibold shrink-0 transition-colors"
            >
              Detener
            </button>
          </div>
        )}

        {tapHint && (
          <div className="pointer-events-none w-full bg-[#0B0E17]/95 border border-[#7DD3FC]/45 rounded-xl px-3 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg break-words">
            {tapHint}
          </div>
        )}

        {!inLimbo && activeSheet === 'none' && !tapHint && !circadian.isResting && sketchfabLoading && (
          <div className="pointer-events-none w-full bg-[#090B12]/92 border border-[#7DD3FC]/35 rounded-xl px-3 py-1.5 text-[11px] text-[#E2E8F0] truncate">
            Cargando anatomía 3D orgánica...
          </div>
        )}
      </div>

      {/* ZONA B: ÁREA CENTRAL — ESCENARIO 3D PROTAGONISTA */}
      <div className="flex-1 w-full min-h-0">
        <HomunculusCanvas
          morphology={creature.dna.morphology}
          stage={creature.stage}
          bioForm={activeBioForm}
          formInstability={formInstability}
          worldNodes={worldNodes}
          offspring={offspring}
          quantumModules={creature.quantumModules || EMPTY_QUANTUM_MODULES}
          attributes={creature.attributes}
          traits={creature.dna.traits}
          level={levelProgress.level}
          biomass={levelProgress.biomass}
          digestedCount={levelProgress.totalDigestedCount}
          isMuted={metabolic.isMuted}
          renderMode={renderMode}
          customGlbUrl={customGlbUrl}
          sketchfabModel={sketchfabModel}
          mutationTier={mutationTier}
          inLimbo={inLimbo}
          isResting={circadian.isResting}
          isSpeaking={creatureSpeaking}
          externalGaze={ambientGaze}
          cameraPreset={cameraPreset}
          ecosystem={ecosystem}
          onCreatureTap={handleCreatureTap}
          onMindSnapshot={handleMindSnapshot}
          onSketchfabLoadFailed={handleSketchfabLoadFailed}
        />
      </div>

      <video ref={ambientVideoRef} className="sr-only" muted playsInline aria-hidden="true" />

      {freeSpeechBubble && !inLimbo && (
        <div className="pointer-events-auto absolute bottom-[96px] sm:bottom-[104px] left-1/2 -translate-x-1/2 z-10 w-[min(540px,calc(100%-24px))] bg-[#0B0E17]/96 border border-[#F5D061]/60 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="space-y-1">
              <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#F5D061]">
                Libre albedrío · {freeSpeechBubble.internalImpulse}
              </p>
              <p className="font-serif text-sm sm:text-base text-[#FFFFFF] leading-snug">
                «{freeSpeechBubble.speech}»
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={freeSpeechLoading}
                onClick={() => void handleSpeakIdentity()}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#141926] border border-[#F5D061]/45 text-[11px] font-semibold text-[#FEF3C7] hover:border-[#F5D061] disabled:opacity-50 transition-colors"
              >
                {freeSpeechLoading ? 'Pensando...' : creatureSpeaking ? 'Detener voz' : 'Otra opinión'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFreeSpeechBubble(null);
                  onAskProactiveQuestion();
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#0E1624] border border-[#7DD3FC]/45 text-[11px] font-semibold text-[#E0F2FE] hover:border-[#7DD3FC] transition-colors"
              >
                Dialogar
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFreeSpeechBubble(null)}
            className="text-slate-300 hover:text-white p-1 shrink-0"
            aria-label="Cerrar pensamiento del Homúnculo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {inLimbo && (
        <div className="absolute inset-x-3 top-16 bottom-3 z-20 flex items-end justify-center pointer-events-none">
          <div className="w-full max-w-4xl max-h-full pointer-events-auto flex flex-col">
            <LimboChamberPanel
              creature={creature}
              activeBioForm={activeBioForm}
              formInstability={formInstability}
              worldNodes={worldNodes}
              offspring={offspring}
              tasks={supervisorTasks}
              isResting={circadian.isResting}
              circadianNowMs={circadianNowMs}
              worldActionLoading={worldActionLoading}
              supervisorLoading={supervisorLoading}
              reproLoading={reproLoading}
              onClose={() => onSetInLimbo(false)}
              onRenameCreature={onRenameCreature}
              onInstallQuantumModule={onInstallQuantumModule}
              onUnlockSkill={onUnlockSkill}
              onUpgradeSkill={onUpgradeSkill}
              onUpdateExpectations={onUpdateExpectations}
              onToggleMute={onToggleMute}
              onAdoptBioForm={onAdoptBioForm}
              onAutonomousWorldStep={() => onAutonomousWorldStep()}
              onRunSupervisorReview={onRunSupervisorReview}
              onCompleteTask={onCompleteTask}
              onBirthOffspring={onBirthOffspring}
            />
          </div>
        </div>
      )}

      {/* Desktop XL Attribution Badge — Zero Overlap on Smaller Screens */}
      {!inLimbo && (
        <div className="pointer-events-auto hidden xl:flex absolute bottom-3.5 left-4 z-20 items-center gap-2.5 bg-[#080B14]/94 border border-[#F5D061]/35 rounded-2xl px-3 py-2 shadow-2xl select-none max-w-[290px]">
          <AdamJensenTrademarkBadge />
          <div className="flex flex-col min-w-0 text-left">
            <span className="text-xs font-semibold text-white tracking-wide truncate">
              MacSons<sup className="text-[9px] text-[#F5D061] ml-0.5 font-bold">TM</sup> · Colectivo Hijos de la Mac
            </span>
            <span className="text-[11px] text-[#CBD5E1] truncate">
              Síguenos en{' '}
              <a
                href="https://youtube.com/@macsons.1"
                target="_blank"
                rel="noreferrer"
                className="text-[#7DD3FC] hover:text-[#BAE6FD] underline font-semibold transition-colors"
              >
                YouTube macsons.1
              </a>
            </span>
          </div>
        </div>
      )}

      {/* Hidden GLB File Input */}
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf,.obj,.mtl,image/*"
        multiple
        onChange={handleGlbFileChange}
        className="hidden"
      />

      {/* ZONA C: PANEL DE ACCIONES ORGANIZADO EN 5 CATEGORÍAS */}
      {!inLimbo && (
        <div className="pointer-events-none absolute bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 xl:left-auto xl:right-4 xl:translate-x-0 z-20 w-[calc(100%-16px)] max-w-[660px]">
          <HomunculusActionHud
            dockExpanded={dockExpanded}
            onToggleDock={() => setDockExpanded((v) => !v)}
            cameraPreset={cameraPreset}
            onSelectCameraPreset={setCameraPreset}
            renderMode={renderMode}
            onSelectRenderMode={setRenderMode}
            sketchfabModel={sketchfabModel}
            onRestoreProceduralFromSketchfab={() => {
              setSketchfabModel((prev) => {
                prev?.archive.cleanup();
                return null;
              });
              setRenderMode('anatomical');
              showTapHint('Modo procedural restaurado.');
            }}
            customGlbUrl={customGlbUrl}
            onTriggerGlbUpload={() => glbInputRef.current?.click()}
            onClearCustomGlb={() => {
              setCustomGlbUrl(null);
              showTapHint('Modelo .GLB retirado; restaurada morfología procedural.');
            }}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            stage={creature.stage}
            activeBioForm={activeBioForm}
            isResting={circadian.isResting}
            onMutate={() => {
              const next = pickNextPreferredSpecies(activeBioForm?.id, true);
              void onAdoptBioForm(next, next.skillId).catch((err) => {
                showTapHint(
                  err instanceof Error ? err.message : 'No se pudo completar la mutación.'
                );
              });
            }}
            activeSheet={activeSheet}
            onOpenSheet={setActiveSheet}
            pendingTaskCount={pendingTaskCount}
            onEnterLimbo={() => onSetInLimbo(true)}
            hasEcosystem={Boolean(ecosystem)}
            ecosystemPanelOpen={ecosystemPanelOpen}
            onToggleEcosystem={() => setEcosystemPanelOpen((v) => !v)}
            activeThreatCount={activeThreatCount}
            worldNodesCount={worldNodes.length}
            energyPct={energyPct}
            nextCycleMins={nextCycleMins}
            onAskProactiveQuestion={onAskProactiveQuestion}
            onGoToExperiences={onGoToExperiences}
            freeSpeechLoading={freeSpeechLoading}
            creatureSpeaking={creatureSpeaking}
            onSpeakIdentity={() => void handleSpeakIdentity()}
            ambientPresenceActive={ambientPresenceActive}
            onToggleAmbientPresence={() => void handleToggleAmbientPresence()}
            autonomousFreeWill={autonomousFreeWill}
            onToggleAutonomousFreeWill={onToggleAutonomousFreeWill}
            isMuted={metabolic.isMuted}
            onToggleMute={() => {
              ensureAudioUnlocked();
              void onToggleMute({ isMuted: !metabolic.isMuted });
            }}
            onOpenPrivacy={onOpenPrivacy}
            unreadNotifs={unreadNotifs}
          />
        </div>
      )}

      {activeSheet === 'dna' && (
        <div className="absolute inset-x-3 bottom-3 z-30 max-w-3xl mx-auto bg-[#11131B] border border-white/15 rounded-2xl p-5 sm:p-6 max-h-[calc(100%-72px)] overflow-y-auto shadow-2xl">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <h3 className="font-serif text-xl font-medium text-[#F6F4EF]">
                Estructura HOMUNCULUS DNA
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Evolución morfológica adaptativa y continua
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5"
              aria-label="Cerrar panel de ADN"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 mt-4">
            {TRAIT_METADATA.map((t) => {
              const val = creature.dna.traits[t.key];
              return (
                <div key={t.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium">{t.label}</span>
                    <span className="font-mono text-[#38BDF8]">{val.toFixed(1)}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#38BDF8] to-[#D4AF37]"
                      style={{ width: `${Math.min(100, Math.max(4, val))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-200 font-medium">Polaridad emocional (Abismal ↔ Luminosa)</span>
              <span className="font-mono text-[#D4AF37]">
                {valence >= 0 ? `+${valence.toFixed(2)}` : valence.toFixed(2)} · Eldritch {eldritchPct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#1F2433] to-[#D4AF37] relative">
              <div
                className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#F6F4EF] border border-[#07080C]"
                style={{ left: `calc(${((valence + 1) * 50).toFixed(1)}% - 6px)` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-4 border-t border-white/10 text-xs">
            <div>
              <p className="text-[#D4AF37] font-medium mb-1.5">Valores recurrentes</p>
              <p className="text-zinc-300 leading-relaxed">
                {creature.dna.values.length > 0
                  ? creature.dna.values.join(' · ')
                  : 'Aún en descubrimiento a través de tus relatos.'}
              </p>
            </div>
            <div>
              <p className="text-[#38BDF8] font-medium mb-1.5">Contradicciones e incertidumbres</p>
              <p className="text-zinc-300 leading-relaxed">
                {creature.dna.contradictions[0] ||
                  creature.dna.uncertainties[0] ||
                  'Sin tensiones registradas todavía.'}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/10 text-xs">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[#38BDF8] font-medium">Bio-Habilidades Evolutivas en GPU</p>
              <span className="font-mono text-zinc-400">
                Nv. {levelProgress.level} · {EVOLUTIONARY_SKILLS_CATALOG.filter((s) => levelProgress.level >= s.unlockLevel).length}/5 activas
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {EVOLUTIONARY_SKILLS_CATALOG.map((sk) => {
                const unlocked = levelProgress.level >= sk.unlockLevel;
                return (
                  <div
                    key={sk.id}
                    className={`rounded-lg px-3 py-2 border flex items-center justify-between ${
                      unlocked
                        ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                        : 'bg-black/30 border-white/8 text-zinc-500'
                    }`}
                  >
                    <span className="font-medium truncate">{sk.label}</span>
                    <span className="font-mono text-[10px] shrink-0 ml-2">
                      {unlocked ? 'ACTIVA' : `Nv.${sk.unlockLevel}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'sensors' && (
        <div className="absolute inset-x-3 bottom-3 z-30 max-w-3xl mx-auto bg-[#11131B] border border-white/15 rounded-2xl p-5 sm:p-6 max-h-[calc(100%-72px)] overflow-y-auto shadow-2xl">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <h3 className="font-serif text-xl font-medium text-[#F6F4EF]">
                Observación multimodal voluntaria
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Cámara y micrófono permanecen apagados hasta que autorices expresamente cada captura.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setActiveSheet('none');
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5"
              aria-label="Cerrar panel de sensores"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-300 bg-[#07080C] border border-white/8 rounded-xl p-3.5 mt-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <p>
                Puedes usar capturas manuales o activar la <strong className="text-[#F6F4EF]">Presencia Ambiental Discreta</strong>: con tu permiso expreso, la criatura observa tu mirada y escucha pausas vocales sin superponer recuadros de cámara sobre el mundo 3D.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleAmbientPresence()}
              className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap transition-colors ${
                ambientPresenceActive
                  ? 'bg-rose-600/80 text-white hover:bg-rose-500'
                  : 'bg-[#38BDF8] text-[#07080C] hover:bg-[#7DD3FC]'
              }`}
            >
              {ambientPresenceActive ? 'Detener presencia discreta' : 'Activar presencia discreta'}
            </button>
          </div>

          {sensorError && (
            <p className="mt-3 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-2.5">
              {sensorError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div className="bg-[#0B0D14] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#F6F4EF]">Observación facial</span>
                <span className="text-xs text-zinc-500">
                  {profile.consentCamera ? 'Autorizada' : 'Sin permiso previo'}
                </span>
              </div>

              {cameraOpen ? (
                <div className="space-y-3">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="w-full h-44 object-cover rounded-lg bg-black"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureFace}
                      disabled={faceLoading}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors"
                    >
                      {faceLoading ? 'Analizando gestos...' : 'Capturar observación'}
                    </button>
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="min-h-[40px] px-3 rounded-lg border border-white/12 text-xs text-zinc-300"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="w-full min-h-[44px] rounded-xl bg-[#171A24] hover:bg-[#1E2230] border border-white/12 text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors"
                >
                  <Camera className="w-4 h-4 text-[#38BDF8]" />
                  <span>Activar cámara voluntariamente</span>
                </button>
              )}

              {faceResult && (
                <div className="text-xs space-y-1.5 pt-2 border-t border-white/8 text-zinc-300">
                  <p>
                    <strong className="text-[#F6F4EF]">Expresión observable:</strong>{' '}
                    {faceResult.observableExpression}
                  </p>
                  <p>
                    <strong className="text-[#F6F4EF]">Postura y mirada:</strong>{' '}
                    {faceResult.headPostureAndGaze}
                  </p>
                  <p className="text-zinc-400 italic">{faceResult.ethicalBoundaryNote}</p>
                </div>
              )}
            </div>

            <div className="bg-[#0B0D14] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#F6F4EF]">Análisis de voz</span>
                <span className="text-xs text-zinc-500">
                  {profile.consentMic ? 'Autorizado' : 'Sin permiso previo'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleToggleRecording}
                disabled={voiceLoading}
                className={`w-full min-h-[44px] rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                  recording
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : 'bg-[#171A24] hover:bg-[#1E2230] border-white/12 text-zinc-200'
                }`}
              >
                {recording ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    <span>Detener y analizar voz</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-[#D4AF37]" />
                    <span>{voiceLoading ? 'Procesando acústica...' : 'Grabar muestra de voz'}</span>
                  </>
                )}
              </button>

              {voiceResult && (
                <div className="text-xs space-y-1.5 pt-2 border-t border-white/8 text-zinc-300">
                  <p>
                    <strong className="text-[#F6F4EF]">Ritmo y velocidad:</strong>{' '}
                    {voiceResult.rhythmAndPace}
                  </p>
                  <p>
                    <strong className="text-[#F6F4EF]">Pausas e intensidad:</strong>{' '}
                    {voiceResult.pausesAndIntensity}
                  </p>
                  <p className="text-zinc-400">
                    «{voiceResult.transcript}»
                  </p>
                </div>
              )}

              {!voiceResult && !recording && (
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Medimos ritmo, pausas silenciosas, intensidad relativa y variaciones expresivas sin
                  conservar el archivo de audio sin tu permiso.
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setCameraPreset('front');
                setActiveSheet('none');
              }}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Volver a vista completa</span>
            </button>
          </div>
        </div>
      )}

      {activeSheet === 'graphics' && (
        <div className="absolute inset-x-3 bottom-3 z-30 max-w-4xl mx-auto max-h-[calc(100%-72px)] overflow-y-auto">
          <NeuralGraphicsControlCenter
            onClose={() => setActiveSheet('none')}
            onOpenDirector={() => setActiveSheet('director')}
          />
        </div>
      )}

      {activeSheet === 'director' && (
        <div className="absolute inset-x-3 bottom-3 z-30 max-w-4xl mx-auto max-h-[calc(100%-72px)] overflow-y-auto">
          <AutonomousDirectorPanel
            onClose={() => setActiveSheet('none')}
            onOpenGraphicsCenter={() => setActiveSheet('graphics')}
          />
        </div>
      )}

      {ecosystemPanelOpen && ecosystem && (
        <div className="absolute inset-x-3 top-16 bottom-3 z-30 flex items-center justify-center pointer-events-none">
          <div className="w-full max-w-4xl max-h-full overflow-y-auto pointer-events-auto">
            <EcosystemWorldPanel
              creature={creature}
              ecosystem={ecosystem}
              experiences={experiences}
              recycledItems={recycledItems}
              isResting={circadian.isResting}
              isLoading={ecosystemLoading}
              onRunSupervisorCycle={onRunSupervisorEcosystemCycle || (async () => {})}
              onEvadeDanger={onEvadeDangerousCreature || (async () => {})}
              onForgeInfiniteAdaptation={onForgeInfiniteAdaptation || (async () => {})}
              onForgeDefenseSystem={onForgeDefenseSystem || (async () => {})}
              onEngageCombat={onEngageCombat || (async () => {})}
              onClose={() => setEcosystemPanelOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
