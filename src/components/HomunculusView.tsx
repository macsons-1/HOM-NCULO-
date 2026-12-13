import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  Dna,
  Edit3,
  Eye,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  Orbit,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { HomunculusCanvas } from './HomunculusCanvas';
import { LimboChamberPanel } from './LimboChamberPanel';
import {
  TRAIT_METADATA,
  createInitialLevelProgress,
  createInitialMetabolicCycle,
  createInitialSkillRanks,
  evaluateCircadianCycle,
  evaluateMetabolicCycle,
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
}: HomunculusViewProps) {
  const [cameraPreset, setCameraPreset] = useState<'front' | 'orbit' | 'top' | 'close' | 'world'>('front');
  const [renderMode, setRenderMode] = useState<'anatomical' | 'organic' | 'arena'>('anatomical');
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<'none' | 'dna' | 'sensors'>('none');
  const [tapHint, setTapHint] = useState<string | null>(null);
  const [ecosystemPanelOpen, setEcosystemPanelOpen] = useState(false);
  const [mindSnap, setMindSnap] = useState<AutonomousMindSnapshot | null>(null);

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
    return () => {
      if (customGlbUrl) {
        URL.revokeObjectURL(customGlbUrl);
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Quick inline cosmic rename in top HUD
  const [renamingHud, setRenamingHud] = useState(false);
  const [hudNameDraft, setHudNameDraft] = useState(creature.name || '');

  // Voluntary Camera Facial Observation state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [faceLoading, setFaceLoading] = useState(false);
  const [faceResult, setFaceResult] = useState<FacialObservationResult | null>(null);
  const [sensorError, setSensorError] = useState<string | null>(null);

  // Voluntary Voice Observation state
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState<VoiceAnalysisResult | null>(null);

  // Live 3D Creature Adaptive Free-Will Voice & Thought Bubble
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

  // Discreet Consent-Gated Ambient Vision & Hearing Mode (zero camera clutter on viewport)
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
  const ambientRecorderRef = useRef<MediaRecorder | null>(null);
  const ambientCancellingRef = useRef(false);
  const prevAmbientFrameRef = useRef<Float32Array | null>(null);
  const ambientObservationRef = useRef<AmbientObservationContext | undefined>(ambientObservation);
  ambientObservationRef.current = ambientObservation;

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

  const stopAmbientPresence = useCallback(() => {
    ambientCancellingRef.current = true;
    if (ambientVadIntervalRef.current !== null) {
      clearInterval(ambientVadIntervalRef.current);
      ambientVadIntervalRef.current = null;
    }
    if (ambientVisionTimerRef.current !== null) {
      clearInterval(ambientVisionTimerRef.current);
      ambientVisionTimerRef.current = null;
    }
    if (ambientRecorderRef.current && ambientRecorderRef.current.state === 'recording') {
      try {
        ambientRecorderRef.current.stop();
      } catch {
        // Ignore recorder stop errors
      }
      ambientRecorderRef.current = null;
    }
    if (ambientStreamRef.current) {
      ambientStreamRef.current.getTracks().forEach((t) => t.stop());
      ambientStreamRef.current = null;
    }
    if (ambientAudioCtxRef.current && ambientAudioCtxRef.current.state !== 'closed') {
      ambientAudioCtxRef.current.close().catch(() => {});
      ambientAudioCtxRef.current = null;
    }
    setAmbientPresenceActive(false);
    setAmbientCapabilities({ vision: false, audio: false });
    setAmbientGaze(null);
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
      stopAmbientPresence();
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
    };
  }, [stopAmbientPresence]);

  const showBubble = useCallback(
    (payload: { speech: string; internalImpulse: string; moodTone: string }) => {
      setFreeSpeechBubble(payload);
      if (bubbleTimerRef.current !== null) clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = window.setTimeout(() => {
        setFreeSpeechBubble(null);
        bubbleTimerRef.current = null;
      }, 15_000);
    },
    []
  );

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
              if (reason === 'manual' && metabolic.autoMuteEnabled) {
                void onToggleMute({ isMuted: true });
                showTapHint('Voz libre concluida · Auto-mute activado');
              }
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
            }
          }
        }

        if (res.wantsToReshapeWorld && autonomousFreeWill && !circadian.isResting && !worldActionLoading) {
          void onAutonomousWorldStep(res.worldWishHint).catch(() => {});
        }
      } catch {
        // Non-blocking fallback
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
      metabolic.autoMuteEnabled,
      onAutonomousWorldStep,
      onToggleMute,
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
    if (!autonomousFreeWill || inLimbo || circadian.isResting) return;
    const timer = window.setInterval(() => {
      if (freeSpeechBusyRef.current || creatureSpeaking) return;
      void triggerFreeWillSpeech('autonomous_idle', undefined, !metabolic.isMuted);
    }, 155_000);
    return () => clearInterval(timer);
  }, [autonomousFreeWill, circadian.isResting, creatureSpeaking, inLimbo, metabolic.isMuted, triggerFreeWillSpeech]);

  // Occasional distinct procedural living creature sounds (different every time)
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
      if (!silentAutoAttempt) setSensorError(null);
      if (ambientStreamRef.current) return;
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!silentAutoAttempt) {
          setSensorError('Este navegador no admite acceso multimedia para presencia ambiental.');
        }
        return;
      }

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

        const hasVideo = stream.getVideoTracks().length > 0;
        const hasAudio = stream.getAudioTracks().length > 0;
        if (!hasVideo && !hasAudio) {
          throw new Error('No se detectaron sensores activos.');
        }

        ambientCancellingRef.current = false;
        ambientStreamRef.current = stream;
        setAmbientCapabilities({ vision: hasVideo, audio: hasAudio });
        setAmbientPresenceActive(true);
        if (!silentAutoAttempt) {
          await onUpdateConsent({
            consentCamera: hasVideo ? true : profile.consentCamera,
            consentMic: hasAudio ? true : profile.consentMic,
          });
        }

        if (hasVideo && ambientVideoRef.current) {
          ambientVideoRef.current.srcObject = stream;
          ambientVideoRef.current.play().catch(() => {});

          const sampleAmbientVision = async () => {
            const vid = ambientVideoRef.current;
            if (!vid || ambientCancellingRef.current || vid.videoWidth < 20) return;
            try {
              // Lightweight 16x12 grayscale diff so static frames do not burn external vision quota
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
              setAmbientGaze(deriveGazeFromObservation(res.headPostureAndGaze));
              const nextObs: AmbientObservationContext = {
                ...(ambientObservationRef.current || {}),
                faceSummary: res.observableExpression,
                headPostureAndGaze: res.headPostureAndGaze,
              };
              onAmbientObservationChange?.(nextObs);
              await onApplyFacialShift(res.suggestedPresenceShift || {}, res.observableExpression);
              if (
                !metabolic.isMuted &&
                prevFace &&
                prevFace !== res.observableExpression &&
                !creatureSpeaking
              ) {
                playCreatureDistinctSound({
                  valence,
                  tension: ecosystem?.globalTension ?? 40,
                  volume: 0.026,
                });
              }
            } catch {
              // Non-blocking ambient vision poll
            }
          };

          window.setTimeout(() => {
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
                          void triggerFreeWillSpeech('ambient_voice', nextObs, !metabolic.isMuted);
                        }
                      } catch {
                        // Ignore silent/transient audio error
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
            // AudioContext blocked; vision-only still works
          }
        }

        if (!silentAutoAttempt) {
          showTapHint('Presencia ambiental discreta activada en segundo plano.');
        }
      } catch {
        stopAmbientPresence();
        if (!silentAutoAttempt) {
          setSensorError('No se otorgó permiso de cámara/micrófono para la presencia ambiental.');
        }
      }
    },
    [
      creatureSpeaking,
      ecosystem?.globalTension,
      metabolic.isMuted,
      onAmbientObservationChange,
      onApplyFacialShift,
      onUpdateConsent,
      profile.consentCamera,
      profile.consentMic,
      stopAmbientPresence,
      triggerFreeWillSpeech,
      valence,
    ]
  );

  // If the user already granted camera or mic permissions previously, silently resume background presence
  useEffect(() => {
    if (!profile.consentCamera && !profile.consentMic) return;
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let cancelled = false;
    (async () => {
      try {
        const [camPerm, micPerm] = await Promise.all([
          navigator.permissions.query({ name: 'camera' as PermissionName }).catch(() => null),
          navigator.permissions.query({ name: 'microphone' as PermissionName }).catch(() => null),
        ]);
        if (cancelled) return;
        if (camPerm?.state === 'granted' || micPerm?.state === 'granted') {
          await startAmbientPresenceStream(true);
        }
      } catch {
        // Browser permissions query not supported
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile.consentCamera, profile.consentMic, startAmbientPresenceStream]);

  async function handleToggleAmbientPresence() {
    setSensorError(null);
    if (ambientPresenceActive) {
      stopAmbientPresence();
      showTapHint('Presencia ambiental discreta detenida.');
      return;
    }
    await startAmbientPresenceStream(false);
  }

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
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

  const showTapHint = (msg: string) => {
    setTapHint(msg);
    if (tapTimerRef.current !== null) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      setTapHint(null);
      tapTimerRef.current = null;
    }, 2800);
  };

  const handleGlbFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      showTapHint('Selecciona un archivo 3D local en formato .glb o .gltf.');
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setCustomGlbUrl(nextUrl);
    showTapHint(`Modelo 3D local cargado: ${file.name}`);
  };

  const handleCreatureTap = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignorar si el navegador bloquea vibración sin gesto
      }
    }
    if (!metabolic.isMuted && !circadian.isResting && !creatureSpeaking) {
      playCreatureDistinctSound({
        valence,
        tension: ecosystem?.globalTension ?? 40,
        volume: 0.052,
      });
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

  return (
    <div
      className={`relative w-full h-full flex flex-col overflow-hidden bg-[#07080C] ${
        isFullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >
      {/* Clean Top-Left Name + Action Controls (Zero Extra Stats/Level Clutter) */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-4 z-10 flex items-start justify-between gap-4">
        <div className="pointer-events-auto max-w-lg">
          {renamingHud ? (
            <form onSubmit={handleSaveHudName} className="flex items-center gap-2 mt-1">
              <input
                type="text"
                value={hudNameDraft}
                onChange={(e) => setHudNameDraft(e.target.value)}
                maxLength={60}
                autoFocus
                className="min-h-[36px] px-3 rounded-lg bg-[#11131B] border border-[#D4AF37]/60 text-sm text-[#F6F4EF] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#07080C] text-xs font-semibold"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setRenamingHud(false)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#11131B] border border-white/15 text-xs text-zinc-300"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="bg-[#090B12]/80 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2.5 shadow-lg space-y-1.5">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#FFFFFF] leading-tight">
                  {creature.name || 'Homúnculo'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setHudNameDraft(creature.name || '');
                    setRenamingHud(true);
                  }}
                  className="p-1.5 rounded-lg text-[#CBD5E1] hover:text-[#F5D061] hover:bg-white/10 transition-colors"
                  aria-label="Cambiar nombre de la criatura"
                  title="Cambiar nombre"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#E2E8F0] leading-tight">
                <span className="font-mono tabular-nums font-semibold text-[#F5D061] whitespace-nowrap">
                  Nv.{levelProgress.level} · {Math.floor(levelProgress.biomass)} bio
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-medium text-[#7DD3FC] whitespace-nowrap">
                  Ciclo 30m: {nextCycleMins}m
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                {activeBioForm ? (
                  <>
                    <span className="text-[#FDE68A] font-semibold whitespace-nowrap">
                      {activeBioForm.commonName}
                    </span>
                    <span className="text-[#CBD5E1] italic hidden sm:inline">
                      ({activeBioForm.scientificName})
                    </span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="text-[#E2E8F0] whitespace-nowrap">{activeBioForm.era}</span>
                    {Boolean(creature.activeFormExpiresAt && creature.activeFormExpiresAt > 0) && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-medium text-[#7DD3FC] whitespace-nowrap inline-block min-w-[74px]">
                          Muta en {Math.max(0, Math.ceil((Number(creature.activeFormExpiresAt || 0) - circadianNowMs) / 1000))}s
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="text-[#E2E8F0]">Forma Primordial · Metamorfosis continua</span>
                )}
                <button
                  type="button"
                  disabled={circadian.isResting}
                  onClick={() => {
                    const next = pickNextPreferredSpecies(activeBioForm?.id, true);
                    void onAdoptBioForm(next, next.skillId).catch((err) => {
                      showTapHint(err instanceof Error ? err.message : 'No se pudo completar la mutación.');
                    });
                  }}
                  className="ml-1 px-2.5 py-0.5 rounded-md bg-[#161B29] border border-[#7DD3FC]/40 text-[11px] font-semibold text-[#BAE6FD] hover:border-[#7DD3FC] transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  Mutar (Extinto)
                </button>
              </div>

              {mindSnap && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#CBD5E1] leading-tight min-h-[16px]">
                  <span className="text-[#6EE7B7] font-semibold whitespace-nowrap">
                    Conciencia: {mindSnap.actionLabel}
                  </span>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#F1F5F9] whitespace-nowrap">
                    Energía {Math.round(mindSnap.energy * 100)}%
                  </span>
                  {mindSnap.unlockedSkills.length > 0 && (
                    <>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#F5D061] whitespace-nowrap">
                        {mindSnap.unlockedSkills.length} bio-skills GPU
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#11131B]/95 border border-white/15 text-xs font-medium text-zinc-200 hover:border-white/30 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Ampliar espacio visual'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Maximize2 className="w-3.5 h-3.5 text-[#38BDF8]" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Vista normal' : 'Ampliar vista'}</span>
          </button>

          {!isFullscreen && (
            <>
              <button
                type="button"
                onClick={onAskProactiveQuestion}
                disabled={circadian.isResting}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#11131B]/95 border border-white/15 text-xs font-medium text-[#F6F4EF] hover:border-[#D4AF37]/60 flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-45"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>¿Qué quieres preguntarme?</span>
              </button>

              <button
                type="button"
                onClick={onGoToExperiences}
                disabled={circadian.isResting}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] transition-colors whitespace-nowrap disabled:opacity-45"
              >
                Alimentar experiencia
              </button>
            </>
          )}
        </div>
      </div>

      {/* Central Maximized 3D Viewport (Tap creature to enter LIMBO) */}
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
          inLimbo={inLimbo}
          isResting={circadian.isResting}
          isSpeaking={creatureSpeaking}
          externalGaze={ambientGaze}
          cameraPreset={cameraPreset}
          ecosystem={ecosystem}
          onCreatureTap={handleCreatureTap}
          onMindSnapshot={handleMindSnapshot}
        />
      </div>

      {/* Offscreen hidden video stream for Discreet Ambient Vision (activated only with explicit user consent) */}
      <video ref={ambientVideoRef} className="sr-only" muted playsInline aria-hidden="true" />

      {/* Honest Minimal Active Indicator for Discreet Ambient Presence */}
      {ambientPresenceActive && !inLimbo && (
        <div className="pointer-events-auto absolute top-16 right-4 z-10 bg-[#0B0E17]/92 backdrop-blur-md border border-[#7DD3FC]/45 rounded-xl px-3 py-1.5 flex items-center gap-2.5 text-xs text-[#E0F2FE] shadow-lg">
          <Radio className="w-3.5 h-3.5 text-[#6EE7B7]" />
          <span className="font-medium">
            {ambientCapabilities.vision && ambientCapabilities.audio
              ? 'Presencia discreta (visión + oído)'
              : ambientCapabilities.vision
                ? 'Presencia discreta (visión)'
                : 'Presencia discreta (oído)'}
          </span>
          <button
            type="button"
            onClick={stopAmbientPresence}
            className="text-rose-300 hover:text-rose-200 underline font-semibold"
          >
            Detener
          </button>
        </div>
      )}

      {/* Subtle Circadian Rest Banner */}
      {circadian.isResting && !inLimbo && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-10 bg-[#101428]/95 border border-indigo-400/50 rounded-xl px-4 py-2.5 text-xs text-indigo-50 flex items-center gap-2 whitespace-nowrap shadow-lg">
          <Moon className="w-4 h-4 text-indigo-300" />
          <span>
            Reposo de asimilación por{' '}
            <strong className="font-mono">{formatRemainingTime(circadian.restRemainingMs)}</strong>
          </span>
        </div>
      )}

      {/* Free-Will Spontaneous Speech Thought Card */}
      {freeSpeechBubble && !inLimbo && (
        <div className="pointer-events-auto absolute bottom-[126px] left-1/2 -translate-x-1/2 z-10 w-[min(560px,calc(100%-24px))] bg-[#0B0E17]/95 backdrop-blur-md border border-[#F5D061]/65 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#F5D061]">
              Libre albedrío · {freeSpeechBubble.internalImpulse}
            </p>
            <p className="font-serif text-sm sm:text-base text-[#FFFFFF] leading-snug">
              «{freeSpeechBubble.speech}»
            </p>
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

      {/* Tap Reaction Whisper */}
      {tapHint && (
        <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-10 bg-[#0B0E17]/95 border border-[#7DD3FC]/45 rounded-xl px-4 py-2 text-xs font-medium text-[#F8FAFC] whitespace-nowrap shadow-lg">
          {tapHint}
        </div>
      )}

      {/* Interactive Prompt to Tap Creature when not in Limbo */}
      {!inLimbo && activeSheet === 'none' && !tapHint && !circadian.isResting && dockExpanded && (
        <div className="pointer-events-none hidden sm:block absolute bottom-[112px] left-1/2 -translate-x-1/2 z-10 px-3 py-0.5 rounded-lg bg-[#090B12]/70 text-xs text-[#E2E8F0] tracking-wide whitespace-nowrap">
          {renderMode === 'arena' || customGlbUrl
            ? 'Toca el suelo para guiarlo · Toca a la criatura para entrar en su cuarto virtual LIMBO'
            : 'Toca a la criatura para entrar en su cuarto virtual LIMBO'}
        </div>
      )}

      {/* LIMBO Virtual Chamber Drawer */}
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

      {/* Collapsible Bottom Control Dock */}
      {!inLimbo && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 w-[min(860px,calc(100%-20px))] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockExpanded((v) => !v)}
            title={dockExpanded ? 'Ocultar controles (tecla H)' : 'Mostrar controles (tecla H)'}
            className="mb-1.5 min-h-[32px] px-3.5 py-1 rounded-lg bg-[#0B0E17]/95 border border-white/20 text-xs font-medium text-[#F1F5F9] hover:text-white flex items-center gap-1.5 transition-colors shadow"
          >
            {dockExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockExpanded ? 'Ocultar controles' : 'Mostrar controles'}</span>
          </button>

          {dockExpanded && (
            <div className="w-full bg-[#0B0E17]/95 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 shadow-2xl">
              {/* Camera Angle Controls */}
              <div className="flex items-center gap-1 bg-[#06080E] border border-white/10 p-1 rounded-xl overflow-x-auto">
                {(
                  [
                    ['front', 'Frontal'],
                    ['orbit', 'Órbita'],
                    ['top', 'Cenital'],
                    ['close', 'Detalle'],
                    ['world', 'Mundo'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCameraPreset(key)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      cameraPreset === key
                        ? 'bg-[#252C44] text-[#FFFFFF] border border-[#7DD3FC]/35'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Limbo, Form, GLB, Voice, DNA & Observation Triggers */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={glbInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleGlbFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() =>
                    setRenderMode((m) =>
                      m === 'anatomical' ? 'organic' : m === 'organic' ? 'arena' : 'anatomical'
                    )
                  }
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    renderMode === 'arena' && !customGlbUrl
                      ? 'bg-[#38BDF8]/20 border-[#7DD3FC]/60 text-[#E0F2FE]'
                      : renderMode === 'organic' && !customGlbUrl
                        ? 'bg-[#F5D061]/20 border-[#F5D061]/60 text-[#FEF3C7]'
                        : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                  title="Alternar entre Anatómico, Orgánico vivo y Arena táctil 3D"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F5D061]" />
                  <span>
                    {renderMode === 'arena'
                      ? 'Arena táctil'
                      : renderMode === 'organic'
                        ? 'Orgánico vivo'
                        : 'Anatómico'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (customGlbUrl) {
                      setCustomGlbUrl(null);
                      showTapHint('Modelo .GLB retirado; restaurada morfología procedural.');
                    } else {
                      glbInputRef.current?.click();
                    }
                  }}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    customGlbUrl
                      ? 'bg-emerald-950/55 border-emerald-400/60 text-emerald-100'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                  title="Cargar modelo .glb o .gltf local en el visor 3D"
                >
                  <Upload className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>{customGlbUrl ? 'Quitar .GLB' : '.GLB local'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSheet('none');
                    onSetInLimbo(true);
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-[#38BDF8]/22 border border-[#7DD3FC]/65 text-[#E0F2FE] hover:bg-[#38BDF8]/30 transition-colors whitespace-nowrap"
                >
                  <Cpu className="w-4 h-4 text-[#7DD3FC]" />
                  <span>
                    Entrar al Limbo{pendingTaskCount > 0 ? ` (${pendingTaskCount})` : ''}
                  </span>
                </button>

                {ecosystem && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      setEcosystemPanelOpen((v) => !v);
                    }}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                      ecosystemPanelOpen
                        ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                        : ecosystem.dangerousCreatures.some((d) => !d.isEvaded)
                        ? 'bg-rose-950/55 border-rose-400/65 text-rose-100 hover:bg-rose-900/60'
                        : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                    }`}
                  >
                    {ecosystem.dangerousCreatures.some((d) => !d.isEvaded) ? (
                      <ShieldAlert className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Orbit className="w-4 h-4 text-[#6EE7B7]" />
                    )}
                    <span>
                      Ecosistema ({ecosystem.dangerousCreatures.filter((d) => !d.isEvaded).length} peligros)
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSpeakIdentity}
                  disabled={freeSpeechLoading}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap disabled:opacity-50 ${
                    creatureSpeaking
                      ? 'bg-[#38BDF8]/22 border-[#7DD3FC]/65 text-[#E0F2FE]'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                  title="Escuchar un pensamiento espontáneo de libre albedrío"
                >
                  <Volume2 className="w-4 h-4 text-[#7DD3FC]" />
                  <span>
                    {freeSpeechLoading
                      ? 'Pensando...'
                      : creatureSpeaking
                        ? 'Detener voz'
                        : 'Voz libre'}
                  </span>
                </button>

                {onToggleAutonomousFreeWill && (
                  <button
                    type="button"
                    onClick={onToggleAutonomousFreeWill}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                      autonomousFreeWill
                        ? 'bg-[#F5D061]/20 border-[#F5D061]/60 text-[#FEF3C7]'
                        : 'bg-[#171C2B] border-white/20 text-[#CBD5E1]'
                    }`}
                    title="Permitir que el Homúnculo moldeé su mundo y hable libremente"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#F5D061]" />
                    <span>{autonomousFreeWill ? 'Albedrío ON' : 'Albedrío OFF'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleAmbientPresence()}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    ambientPresenceActive
                      ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                  title="Permitir visión y escucha ambiental discreta sin recuadro de cámara"
                >
                  <Radio className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>{ambientPresenceActive ? 'Presencia ON' : 'Presencia'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onToggleMute({ isMuted: !metabolic.isMuted })}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    metabolic.isMuted
                      ? 'bg-rose-950/55 border-rose-400/60 text-rose-100'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                  title={metabolic.autoMuteEnabled ? 'Auto-mute activo tras voz o ciclo de 30 min' : 'Silencio manual'}
                >
                  {metabolic.isMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-[#F5D061]" />}
                  <span>{metabolic.isMuted ? 'Silenciado' : 'Audio ON'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet(activeSheet === 'dna' ? 'none' : 'dna')}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    activeSheet === 'dna'
                      ? 'bg-[#F5D061]/20 border-[#F5D061]/60 text-[#FEF3C7]'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                >
                  <Dna className="w-4 h-4 text-[#F5D061]" />
                  <span>ADN</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet(activeSheet === 'sensors' ? 'none' : 'sensors')}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    activeSheet === 'sensors'
                      ? 'bg-[#38BDF8]/22 border-[#7DD3FC]/65 text-[#E0F2FE]'
                      : 'bg-[#171C2B] border-white/20 text-[#F1F5F9] hover:border-white/40'
                  }`}
                >
                  <Eye className="w-4 h-4 text-[#7DD3FC]" />
                  <span>Observación</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Expandable DNA Inspection Sheet */}
      {activeSheet === 'dna' && (
        <div className="absolute inset-x-3 bottom-3 z-20 max-w-3xl mx-auto bg-[#11131B] border border-white/12 rounded-2xl p-5 sm:p-6 max-h-[calc(100%-72px)] overflow-y-auto shadow-2xl">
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

      {/* Expandable Voluntary Multimodal Sensor Sheet */}
      {activeSheet === 'sensors' && (
        <div className="absolute inset-x-3 bottom-3 z-20 max-w-3xl mx-auto bg-[#11131B] border border-white/12 rounded-2xl p-5 sm:p-6 max-h-[calc(100%-72px)] overflow-y-auto shadow-2xl">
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
            {/* Facial Observation */}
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

            {/* Voice Observation */}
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

      {/* Conscious Ecosystem, Social Communities & Memory Evasion Panel */}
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
