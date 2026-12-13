import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Mic, Moon, Send, Sparkles, Square, Volume2, VolumeX } from 'lucide-react';
import { HomunculusCanvas } from './HomunculusCanvas';
import {
  converseApi,
  proactiveQuestionApi,
  speakTextApi,
  transcribeVoiceApi,
} from '../services/apiClient';
import {
  blobToBase64,
  computeAcousticMetrics,
  playCreatureDistinctSound,
} from '../utils/audioAnalyzer';
import type {
  AmbientObservationContext,
  BioFormBlueprint,
  ConversationMessage,
  ConversationMode,
  EvolutionSnapshot,
  Experience,
  HomunculusCreature,
  OffspringEntity,
  ProactiveQuestionResult,
  RecycledWasteEntry,
  SilentBiologicalMutationDelta,
  TraitKey,
  WorldStructureNode,
} from '../types/homunculus';

const MAX_MIRROR_SPEECH_SECONDS = 12;

interface ConversationViewProps {
  creature: HomunculusCreature;
  activeBioForm?: BioFormBlueprint | null;
  formInstability?: number;
  worldNodes?: WorldStructureNode[];
  offspring?: OffspringEntity[];
  userName: string;
  experiences: Experience[];
  recycledItems?: RecycledWasteEntry[];
  snapshots: EvolutionSnapshot[];
  messages: ConversationMessage[];
  privateModeDefault: boolean;
  consentMic: boolean;
  isMuted?: boolean;
  autoMuteEnabled?: boolean;
  onToggleMute?: (updates: { isMuted?: boolean; autoMuteEnabled?: boolean }) => Promise<void>;
  isResting?: boolean;
  restRemainingMs?: number;
  onUpdateConsentMic: () => Promise<void>;
  autoTriggerProactive?: boolean;
  onConsumedAutoTrigger?: () => void;
  ambientObservation?: AmbientObservationContext;
  onSpeakingStateChange?: (speaking: boolean) => void;
  onPersistTurn: (
    mode: ConversationMode,
    userText: string,
    replyData: {
      reply: string;
      evidenceUsed: string[];
      interpretations: string[];
      uncertainties: string[];
      subtleTraitInfluence: Partial<Record<TraitKey, number>>;
      silentBiologicalShift?: SilentBiologicalMutationDelta;
    }
  ) => Promise<void>;
}

function formatRestCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

const MODE_OPTIONS: Array<{ id: ConversationMode; label: string; desc: string }> = [
  { id: 'mirror', label: 'Modo Espejo', desc: 'Refleja con fidelidad lo que has compartido' },
  { id: 'deep', label: 'Modo Profundo', desc: 'Explora tensiones, contradicciones y cambios' },
  { id: 'evolutionary', label: 'Modo Evolutivo', desc: 'Narra cómo ha cambiado la criatura contigo' },
];

const SUGGESTED_QUESTIONS = [
  '¿Qué has aprendido de mí?',
  '¿Qué experiencia parece haber cambiado mi perspectiva?',
  '¿Qué contradicciones encuentras en mis relatos?',
  '¿Qué cosas he logrado superar?',
  '¿Qué valores aparecen repetidamente en mi historia?',
  '¿En qué he cambiado desde que naciste?',
];

// Lightweight procedural impulse response buffer (cached per context)
function createLightweightReverbBuffer(ctx: AudioContext, duration = 0.9, decay = 2.4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, decay);
      data[i] = (Math.random() * 2 - 1) * envelope * 0.45;
    }
  }
  return buffer;
}

export function ConversationView({
  creature,
  activeBioForm = null,
  formInstability = 0,
  worldNodes = [],
  offspring = [],
  userName,
  experiences,
  recycledItems = [],
  snapshots,
  messages,
  privateModeDefault,
  consentMic,
  isMuted = false,
  autoMuteEnabled = true,
  onToggleMute,
  isResting = false,
  restRemainingMs = 0,
  onUpdateConsentMic,
  autoTriggerProactive = false,
  onConsumedAutoTrigger,
  ambientObservation,
  onSpeakingStateChange,
  onPersistTurn,
}: ConversationViewProps) {
  const [mode, setMode] = useState<ConversationMode>('mirror');
  const [showMirror3D, setShowMirror3D] = useState(true);
  const emotionalValence = creature.dna.morphology.emotionalValence ?? 0;
  const vocalTimbreLabel =
    emotionalValence >= 0.15
      ? 'Voz clara y suave'
      : emotionalValence <= -0.15
        ? 'Voz grave y profunda'
        : 'Voz serena';
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [privateSession, setPrivateSession] = useState(privateModeDefault);
  const [ephemeralMessages, setEphemeralMessages] = useState<ConversationMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Proactive questioning grounded in Homúnculo's awareness
  const [proactiveLoading, setProactiveLoading] = useState(false);
  const [proactiveQuestion, setProactiveQuestion] = useState<ProactiveQuestionResult | null>(null);
  const [latestFollowUp, setLatestFollowUp] = useState<string | null>(null);

  // Direct Microphone Conversation state
  const [recordingMic, setRecordingMic] = useState(false);
  const [mirrorTimedActive, setMirrorTimedActive] = useState(false);
  const [micElapsedSec, setMicElapsedSec] = useState(0);
  const [transcribingMic, setTranscribingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const micAutoStopRef = useRef<number | null>(null);
  const micStartMsRef = useRef<number>(0);

  // Optional Gemini TTS Voice Playback
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  // Immersive Web Audio Spatial & Bio-Layer Engine
  const spatialCtxRef = useRef<AudioContext | null>(null);
  const masterLimiterRef = useRef<DynamicsCompressorNode | null>(null);
  const voicePannerRef = useRef<PannerNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);
  const bioAmbienceGainRef = useRef<GainNode | null>(null);
  const bioOscBreathRef = useRef<OscillatorNode | null>(null);
  const bioOscPulseRef = useRef<OscillatorNode | null>(null);
  const bioTimerRef = useRef<number | null>(null);
  const userGestureGrantedRef = useRef<boolean>(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const onSpeakingStateChangeRef = useRef(onSpeakingStateChange);
  onSpeakingStateChangeRef.current = onSpeakingStateChange;

  const visibleMessages = privateSession ? [...messages, ...ephemeralMessages] : messages;
  const effectiveVoiceOn = voiceOutputEnabled && !isMuted;

  // Initialize Web Audio graph strictly after user gesture
  const initSpatialAudioEngine = useCallback(() => {
    if (spatialCtxRef.current && spatialCtxRef.current.state !== 'closed') {
      if (spatialCtxRef.current.state === 'suspended' && userGestureGrantedRef.current) {
        void spatialCtxRef.current.resume();
      }
      return spatialCtxRef.current;
    }

    try {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtxClass();
      spatialCtxRef.current = ctx;

      // Master Compressor / Limiter to protect speaker and ears
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-22, ctx.currentTime);
      limiter.knee.setValueAtTime(14, ctx.currentTime);
      limiter.ratio.setValueAtTime(10, ctx.currentTime);
      limiter.attack.setValueAtTime(0.003, ctx.currentTime);
      limiter.release.setValueAtTime(0.24, ctx.currentTime);
      limiter.connect(ctx.destination);
      masterLimiterRef.current = limiter;

      // Master Voice Gain
      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.85, ctx.currentTime);
      voiceGainRef.current = vGain;

      // 3D Spatial HRTF Panner for Creature's speech & presence
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1.2;
      panner.maxDistance = 18;
      panner.rolloffFactor = 1.1;
      panner.coneInnerAngle = 360;
      // Position creature relative to camera: slightly to the left/center front
      panner.positionX.setValueAtTime(showMirror3D ? -0.32 : 0, ctx.currentTime);
      panner.positionY.setValueAtTime(0.08, ctx.currentTime);
      panner.positionZ.setValueAtTime(-0.95, ctx.currentTime);
      voicePannerRef.current = panner;

      // Procedural Reverb bus
      const conv = ctx.createConvolver();
      conv.buffer = createLightweightReverbBuffer(ctx, 0.85, 2.8);
      const reverbWetGain = ctx.createGain();
      reverbWetGain.gain.setValueAtTime(0.16, ctx.currentTime);
      conv.connect(reverbWetGain);
      reverbWetGain.connect(limiter);
      convolverRef.current = conv;

      vGain.connect(panner);
      panner.connect(limiter);
      panner.connect(conv);

      // Subtle biological ambient breath & heartbeat layer
      const bioGain = ctx.createGain();
      bioGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      bioGain.connect(limiter);
      bioAmbienceGainRef.current = bioGain;

      // Low breath oscillator (LFO modulated)
      const breathOsc = ctx.createOscillator();
      breathOsc.type = 'sine';
      breathOsc.frequency.setValueAtTime(42 + emotionalValence * 12, ctx.currentTime);
      const breathFilter = ctx.createBiquadFilter();
      breathFilter.type = 'lowpass';
      breathFilter.frequency.setValueAtTime(140, ctx.currentTime);

      const breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.024, ctx.currentTime);

      breathOsc.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(bioGain);
      breathOsc.start();
      bioOscBreathRef.current = breathOsc;

      // Heartbeat pulse sub-oscillator
      const pulseOsc = ctx.createOscillator();
      pulseOsc.type = 'triangle';
      pulseOsc.frequency.setValueAtTime(54, ctx.currentTime);
      const pulseFilter = ctx.createBiquadFilter();
      pulseFilter.type = 'lowpass';
      pulseFilter.frequency.setValueAtTime(110, ctx.currentTime);

      const pulseGain = ctx.createGain();
      pulseGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      pulseOsc.connect(pulseFilter);
      pulseFilter.connect(pulseGain);
      pulseGain.connect(bioGain);
      pulseOsc.start();
      bioOscPulseRef.current = pulseOsc;

      // Heartbeat rhythmic trigger (double-beat synchronized to resting or valence state)
      const beatIntervalMs = isResting ? 1350 : Math.max(750, 920 - Math.round(emotionalValence * 120));
      bioTimerRef.current = window.setInterval(() => {
        if (!spatialCtxRef.current || spatialCtxRef.current.state !== 'running' || !mountedRef.current) return;
        const now = spatialCtxRef.current.currentTime;
        const targetGain = effectiveVoiceOn && !isResting ? 0.038 : 0.015;

        // Lubricated double-thump (lub-dub)
        pulseGain.gain.cancelScheduledValues(now);
        pulseGain.gain.setValueAtTime(0.0001, now);
        pulseGain.gain.linearRampToValueAtTime(targetGain, now + 0.04);
        pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

        pulseGain.gain.setValueAtTime(0.0001, now + 0.22);
        pulseGain.gain.linearRampToValueAtTime(targetGain * 0.72, now + 0.26);
        pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);
      }, beatIntervalMs);

      return ctx;
    } catch {
      return null;
    }
  }, [effectiveVoiceOn, emotionalValence, isResting, showMirror3D]);

  // Adjust biological gain smoothly based on mute and resting state
  useEffect(() => {
    const ctx = spatialCtxRef.current;
    const bioGain = bioAmbienceGainRef.current;
    if (!ctx || !bioGain) return;
    const now = ctx.currentTime;
    bioGain.gain.cancelScheduledValues(now);
    if (effectiveVoiceOn && userGestureGrantedRef.current) {
      bioGain.gain.setTargetAtTime(isResting ? 0.012 : 0.026, now, 0.35);
    } else {
      bioGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
  }, [effectiveVoiceOn, isResting]);

  // Battery saving: Suspend Web Audio when tab is hidden, resume when visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      const ctx = spatialCtxRef.current;
      if (!ctx || ctx.state === 'closed') return;
      if (document.hidden) {
        if (ctx.state === 'running') {
          void ctx.suspend();
        }
      } else {
        if (userGestureGrantedRef.current && !isMuted && ctx.state === 'suspended') {
          void ctx.resume();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isMuted]);

  const stopAudioPlayback = useCallback(() => {
    if (activeSourceNodeRef.current) {
      try {
        activeSourceNodeRef.current.stop();
        activeSourceNodeRef.current.disconnect();
      } catch {
        // Source already terminated
      }
      activeSourceNodeRef.current = null;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (mountedRef.current) {
      setSpeakingId(null);
    }
    onSpeakingStateChangeRef.current?.(false);
  }, []);

  const stopMicResources = useCallback(() => {
    if (micTimerRef.current !== null) {
      clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micAutoStopRef.current !== null) {
      clearTimeout(micAutoStopRef.current);
      micAutoStopRef.current = null;
    }
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mountedRef.current) {
      setMicLevel(0);
      setMirrorTimedActive(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors during unmount
        }
      }
      stopAudioPlayback();
      stopMicResources();

      if (bioTimerRef.current !== null) {
        clearInterval(bioTimerRef.current);
        bioTimerRef.current = null;
      }
      if (bioOscBreathRef.current) {
        try {
          bioOscBreathRef.current.stop();
          bioOscBreathRef.current.disconnect();
        } catch {}
        bioOscBreathRef.current = null;
      }
      if (bioOscPulseRef.current) {
        try {
          bioOscPulseRef.current.stop();
          bioOscPulseRef.current.disconnect();
        } catch {}
        bioOscPulseRef.current = null;
      }
      if (spatialCtxRef.current && spatialCtxRef.current.state !== 'closed') {
        spatialCtxRef.current.close().catch(() => {});
        spatialCtxRef.current = null;
      }
    };
  }, [stopAudioPlayback, stopMicResources]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, proactiveQuestion]);

  const buildAwarenessContext = useCallback(
    () => ({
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
      recycledFeed: recycledItems.slice(0, 10).map((r) => ({
        title: r.title,
        sourceType: r.sourceType,
        biomassGained: r.biomassGained,
        xpGained: r.xpGained,
        alignedExpectations: r.alignedExpectations,
        aiDigestSummary: r.aiDigestSummary,
      })),
      experiences: experiences.slice(0, 20).map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        approximateDate: e.approximateDate,
        narrative: e.narrative,
        howItChangedMe: e.howItChangedMe,
        values: e.aiAnalysis?.valuesExpressed || [],
      })),
      snapshots: snapshots.slice(0, 10).map((s) => ({
        versionNumber: s.versionNumber,
        milestoneTitle: s.milestoneTitle,
        stage: s.stage,
        learnedSummary: s.learnedSummary,
      })),
      recentHistory: visibleMessages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      })),
    }),
    [creature, experiences, recycledItems, snapshots, userName, visibleMessages]
  );

  const playHomunculusVoice = useCallback(
    async (text: string, id: string, forceManual = false) => {
      stopAudioPlayback();
      if (!text.trim() || !mountedRef.current) return;
      userGestureGrantedRef.current = true;
      if (forceManual && isMuted && onToggleMute) {
        await onToggleMute({ isMuted: false });
      }
      setSpeakingId(id);
      onSpeakingStateChangeRef.current?.(true);

      try {
        const { audioBase64, mimeType } = await speakTextApi(text, emotionalValence);
        if (!mountedRef.current) return;

        // Route through spatial Web Audio graph if available
        const sCtx = initSpatialAudioEngine();
        if (sCtx && voiceGainRef.current) {
          if (sCtx.state === 'suspended') {
            await sCtx.resume();
          }

          const binary = atob(audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }

          try {
            const decodedBuffer = await sCtx.decodeAudioData(bytes.buffer.slice(0));
            if (!mountedRef.current) return;

            const bufferSource = sCtx.createBufferSource();
            bufferSource.buffer = decodedBuffer;
            bufferSource.connect(voiceGainRef.current);
            activeSourceNodeRef.current = bufferSource;

            bufferSource.onended = () => {
              if (mountedRef.current) setSpeakingId(null);
              activeSourceNodeRef.current = null;
              onSpeakingStateChangeRef.current?.(false);
              if (autoMuteEnabled && onToggleMute) {
                void onToggleMute({ isMuted: true });
              }
            };

            bufferSource.start();
            return;
          } catch {
            // Fallback to HTMLAudioElement if decode fails
          }
        }

        const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
        activeAudioRef.current = audio;
        audio.onended = () => {
          if (mountedRef.current) setSpeakingId(null);
          activeAudioRef.current = null;
          onSpeakingStateChangeRef.current?.(false);
          if (autoMuteEnabled && onToggleMute) {
            void onToggleMute({ isMuted: true });
          }
        };
        audio.onerror = () => {
          if (mountedRef.current) setSpeakingId(null);
          activeAudioRef.current = null;
          onSpeakingStateChangeRef.current?.(false);
        };
        await audio.play();
      } catch {
        if (mountedRef.current) setSpeakingId(null);
        onSpeakingStateChangeRef.current?.(false);
        if (!isMuted) {
          playCreatureDistinctSound({
            valence: emotionalValence,
            tension: 40,
            volume: 0.048,
          });
        }
      }
    },
    [autoMuteEnabled, emotionalValence, initSpatialAudioEngine, isMuted, onToggleMute, stopAudioPlayback]
  );

  const handleGenerateProactiveQuestion = useCallback(async () => {
    if (proactiveLoading) return;
    userGestureGrantedRef.current = true;
    initSpatialAudioEngine();
    setProactiveLoading(true);
    setErrorMsg(null);
    try {
      const q = await proactiveQuestionApi(buildAwarenessContext());
      setProactiveQuestion(q);
      setMode(q.suggestedMode);
      if (effectiveVoiceOn) {
        void playHomunculusVoice(q.question, 'proactive');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar la pregunta del Homúnculo.');
    } finally {
      setProactiveLoading(false);
    }
  }, [buildAwarenessContext, effectiveVoiceOn, initSpatialAudioEngine, playHomunculusVoice, proactiveLoading]);

  useEffect(() => {
    if (autoTriggerProactive) {
      onConsumedAutoTrigger?.();
      void handleGenerateProactiveQuestion();
    }
  }, [autoTriggerProactive, handleGenerateProactiveQuestion, onConsumedAutoTrigger]);

  const sendMessage = useCallback(
    async (
      textToSend: string,
      voiceExtras?: {
        voiceAudioBase64?: string;
        voiceAudioMimeType?: string;
        voiceAcousticSummary?: string;
      }
    ) => {
      const clean = textToSend.trim();
      if (!clean || sending || isResting) return;
      userGestureGrantedRef.current = true;
      initSpatialAudioEngine();
      setSending(true);
      setErrorMsg(null);
      setInput('');

      try {
        const res = await converseApi({
          ...buildAwarenessContext(),
          mode,
          userMessage: clean,
          ambientObservation,
          ...voiceExtras,
        });

        setLatestFollowUp(res.followUpPrompt || null);
        setProactiveQuestion(null);

        if (privateSession) {
          const nowId = String(Date.now());
          const botMsgId = `b_${nowId}`;
          setEphemeralMessages((prev) => [
            ...prev,
            {
              id: `u_${nowId}`,
              ownerId: creature.ownerId,
              creatureId: creature.id,
              role: 'user',
              mode,
              content: clean,
              evidenceRefs: [],
              interpretations: [],
              uncertainties: [],
              createdAt: new Date().toISOString(),
            },
            {
              id: botMsgId,
              ownerId: creature.ownerId,
              creatureId: creature.id,
              role: 'homunculus',
              mode,
              content: res.reply,
              evidenceRefs: res.evidenceUsed,
              interpretations: res.interpretations,
              uncertainties: res.uncertainties,
              createdAt: new Date().toISOString(),
            },
          ]);
          if (effectiveVoiceOn) {
            const spoken = res.followUpPrompt ? `${res.reply} ${res.followUpPrompt}` : res.reply;
            void playHomunculusVoice(spoken, botMsgId);
          }
        } else {
          await onPersistTurn(mode, clean, {
            reply: res.reply,
            evidenceUsed: res.evidenceUsed,
            interpretations: res.interpretations,
            uncertainties: res.uncertainties,
            subtleTraitInfluence: res.subtleTraitInfluence || {},
            silentBiologicalShift: res.silentBiologicalShift,
          });
          if (effectiveVoiceOn) {
            const spoken = res.followUpPrompt ? `${res.reply} ${res.followUpPrompt}` : res.reply;
            void playHomunculusVoice(spoken, `turn_${Date.now()}`);
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo obtener respuesta.');
      } finally {
        setSending(false);
      }
    },
    [
      ambientObservation,
      buildAwarenessContext,
      creature.id,
      creature.ownerId,
      effectiveVoiceOn,
      initSpatialAudioEngine,
      isResting,
      mode,
      onPersistTurn,
      playHomunculusVoice,
      privateSession,
      sending,
    ]
  );

  const handleToggleDirectMic = async (timedMirror = false) => {
    userGestureGrantedRef.current = true;
    initSpatialAudioEngine();
    setErrorMsg(null);

    if (recordingMic && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingMic(false);
      return;
    }

    try {
      if (!consentMic) {
        await onUpdateConsentMic();
      }
      stopAudioPlayback();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;

      // Live Web Audio volume meter with controlled analyser
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        if (!micStreamRef.current || !mountedRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        levelRafRef.current = requestAnimationFrame(updateMeter);
      };
      levelRafRef.current = requestAnimationFrame(updateMeter);

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopMicResources();
        if (!mountedRef.current) return;
        setRecordingMic(false);
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setErrorMsg('Audio demasiado breve. Intenta hablar unos segundos más.');
          return;
        }
        setTranscribingMic(true);
        try {
          const [audioBase64, acoustic] = await Promise.all([
            blobToBase64(blob),
            computeAcousticMetrics(blob),
          ]);
          if (!mountedRef.current) return;
          const mime = blob.type || 'audio/webm';
          const { transcript } = await transcribeVoiceApi({
            audioBase64,
            audioMimeType: mime,
          });
          if (!mountedRef.current) return;
          if (!transcript.trim()) {
            setErrorMsg('No se detectaron palabras claras. Puedes hablar más cerca del micrófono o escribir.');
            return;
          }
          const summary = `Duración ${acoustic.durationSec.toFixed(1)}s · RMS ${acoustic.avgRms.toFixed(3)} · Pico ${acoustic.peakDb.toFixed(1)}dB · Silencios ${(acoustic.pauseRatio * 100).toFixed(0)}%`;
          await sendMessage(transcript, {
            voiceAudioBase64: audioBase64,
            voiceAudioMimeType: mime,
            voiceAcousticSummary: summary,
          });
        } catch (err) {
          if (mountedRef.current) {
            setErrorMsg(err instanceof Error ? err.message : 'No se pudo transcribir tu voz.');
          }
        } finally {
          if (mountedRef.current) setTranscribingMic(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingMic(true);
      micStartMsRef.current = Date.now();
      setMicElapsedSec(0);
      setMirrorTimedActive(timedMirror);

      micTimerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - micStartMsRef.current) / 1000;
        setMicElapsedSec(Math.round(elapsed * 10) / 10);
      }, 120);

      if (timedMirror) {
        micAutoStopRef.current = window.setTimeout(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
        }, MAX_MIRROR_SPEECH_SECONDS * 1000);
      }
    } catch (err) {
      stopMicResources();
      if (mountedRef.current) {
        setErrorMsg(
          err instanceof Error && err.message.includes('permission')
            ? 'No se pudo acceder al micrófono. Revisa los permisos del navegador.'
            : 'No se pudo iniciar la grabación por micrófono. Verifica permisos e intenta de nuevo.'
        );
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const isMirrorLiveVisible = mode === 'mirror' || showMirror3D;
  const creatureMirrorReactive =
    Boolean(speakingId) || recordingMic || sending || transcribingMic;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 pb-20 md:pb-5 flex flex-col min-h-[calc(100dvh-56px-64px)] lg:h-[calc(100dvh-56px)]">
      {/* Header & Mode Switcher */}
      <div className="space-y-3 border-b border-white/10 pb-3.5 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#F6F4EF]">
              Diálogo con {creature.name || 'tu Homúnculo'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {experiences.length} memorias integradas · <span className="text-[#D4AF37]">{vocalTimbreLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {mode !== 'mirror' && (
              <button
                type="button"
                onClick={() => {
                  userGestureGrantedRef.current = true;
                  setShowMirror3D((v) => !v);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-white/12 bg-[#11131B] text-xs font-medium text-zinc-300 hover:border-[#38BDF8]/50 flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform"
              >
                <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{showMirror3D ? 'Ocultar 3D' : 'Ver criatura 3D'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleGenerateProactiveQuestion}
              disabled={proactiveLoading || sending || isResting}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#F7E7B4] text-xs font-medium flex items-center gap-2 hover:bg-[#D4AF37]/20 transition-all active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{proactiveLoading ? 'Indagando...' : 'Que me pregunte'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                userGestureGrantedRef.current = true;
                if (effectiveVoiceOn) {
                  stopAudioPlayback();
                  if (onToggleMute) {
                    void onToggleMute({ isMuted: true });
                  } else {
                    setVoiceOutputEnabled(false);
                  }
                } else {
                  setVoiceOutputEnabled(true);
                  initSpatialAudioEngine();
                  if (onToggleMute) {
                    void onToggleMute({ isMuted: false });
                  }
                }
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap ${
                effectiveVoiceOn
                  ? 'bg-[#38BDF8]/15 border-[#38BDF8]/45 text-[#BAE6FD]'
                  : 'bg-rose-950/30 border-rose-400/35 text-rose-200'
              }`}
              title="Activar o silenciar voz hablada del Homúnculo"
            >
              {effectiveVoiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>
                {isMuted
                  ? 'Auto-silenciado · Reactivar'
                  : effectiveVoiceOn
                    ? 'Voz activa'
                    : 'Solo texto'}
              </span>
            </button>

            {onToggleMute && (
              <button
                type="button"
                onClick={() => {
                  userGestureGrantedRef.current = true;
                  void onToggleMute({ autoMuteEnabled: !autoMuteEnabled });
                }}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-[11px] font-mono transition-colors whitespace-nowrap ${
                  autoMuteEnabled
                    ? 'bg-[#D4AF37]/12 border-[#D4AF37]/40 text-[#F7E7B4]'
                    : 'bg-[#11131B] border-white/12 text-zinc-400'
                }`}
                title="Silenciar automáticamente tras cada turno de voz o ciclo de 30 min"
              >
                Auto-mute: {autoMuteEnabled ? 'ON' : 'OFF'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setPrivateSession((v) => !v)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                privateSession
                  ? 'bg-[#4C1D95]/30 border-[#8B5CF6]/50 text-[#DDD6FE]'
                  : 'bg-[#11131B] border-white/12 text-zinc-300'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>{privateSession ? 'Privada' : 'Guardar'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                userGestureGrantedRef.current = true;
                setMode(opt.id);
                if (opt.id === 'mirror') {
                  setShowMirror3D(true);
                  setVoiceOutputEnabled(true);
                  initSpatialAudioEngine();
                }
              }}
              className={`text-left rounded-xl p-2.5 border transition-all active:scale-[0.99] ${
                mode === opt.id
                  ? 'bg-[#191D2B] border-[#D4AF37]/50 shadow-sm'
                  : 'bg-[#11131B] border-white/8 hover:border-white/20'
              }`}
            >
              <p className="text-xs font-medium text-[#F6F4EF]">{opt.label}</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Main Responsive Layout: Optional Live 3D Mirror Stage + Dialogue Stream */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3">
        {isMirrorLiveVisible && (
          <div className="lg:col-span-5 flex flex-col gap-3 min-h-0">
            <div className="relative h-[220px] sm:h-[260px] lg:flex-1 rounded-2xl overflow-hidden bg-[#07080C] border border-white/12">
              <HomunculusCanvas
                morphology={creature.dna.morphology}
                stage={creature.stage}
                bioForm={activeBioForm}
                formInstability={formInstability}
                worldNodes={worldNodes}
                offspring={offspring}
                quantumModules={creature.quantumModules || []}
                attributes={creature.attributes}
                level={creature.levelProgress?.level ?? 1}
                inLimbo={false}
                isResting={isResting}
                isSpeaking={creatureMirrorReactive}
                cameraPreset="close"
              />
              <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-[#07080C]/85 border border-white/10 text-zinc-200 font-medium">
                  {mode === 'mirror' ? 'Modo Espejo en vivo' : creature.name || 'Homúnculo'}
                </span>
                {recordingMic && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-400/40 font-mono text-rose-200">
                    {mirrorTimedActive
                      ? `${micElapsedSec.toFixed(1)}s / ${MAX_MIRROR_SPEECH_SECONDS}s`
                      : 'Escuchando'}
                  </span>
                )}
              </div>
            </div>

            {mode === 'mirror' && (
              <div className="bg-[#11131B] border border-[#D4AF37]/30 rounded-xl p-3.5 space-y-2.5 shrink-0">
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Conversa cara a cara durante unos segundos. Al detener o llegar a {MAX_MIRROR_SPEECH_SECONDS}s, tu Homúnculo te responderá con su voz en audio espacial.
                </p>
                <button
                  type="button"
                  onClick={() => handleToggleDirectMic(true)}
                  disabled={sending || transcribingMic || isResting}
                  className={`min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-45 ${
                    recordingMic
                      ? 'bg-rose-500/25 border border-rose-400/60 text-rose-100'
                      : 'bg-[#D4AF37] text-[#07080C] hover:bg-[#E5C158]'
                  }`}
                >
                  {recordingMic ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      <span>
                        Enviar ahora ({micElapsedSec.toFixed(1)}s / ${MAX_MIRROR_SPEECH_SECONDS}s)
                      </span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>
                        {transcribingMic
                          ? 'Escuchando tu mensaje...'
                          : sending
                            ? 'Respondiendo en espejo...'
                            : `Hablar unos segundos (${MAX_MIRROR_SPEECH_SECONDS}s máx)`}
                      </span>
                    </>
                  )}
                </button>
                {recordingMic && (
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#D4AF37] transition-all duration-100"
                      style={{
                        width: `${Math.min(100, (micElapsedSec / MAX_MIRROR_SPEECH_SECONDS) * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div
          className={`${
            isMirrorLiveVisible ? 'lg:col-span-7' : 'lg:col-span-12'
          } flex flex-col min-h-0`}
        >
          {isResting && (
            <div className="mt-3 rounded-xl bg-[#101325] border border-indigo-400/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-indigo-100 shrink-0">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
                <span>
                  {creature.name || 'Tu Homúnculo'} completó su hora de actividad y descansa 3 horas para consolidar sus memorias.
                </span>
              </div>
              <span className="font-mono text-indigo-200 shrink-0">
                {formatRestCountdown(restRemainingMs)}
              </span>
            </div>
          )}

          {/* Proactive Question Card */}
          {proactiveQuestion && (
            <div className="mt-3 rounded-2xl bg-[#131724] border border-[#D4AF37]/40 p-4 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37]">
                  Pregunta desde la memoria del Homúnculo
                </span>
                <button
                  type="button"
                  onClick={() => playHomunculusVoice(proactiveQuestion.question, 'proactive', true)}
                  className="text-[11px] text-[#38BDF8] hover:underline flex items-center gap-1 active:scale-[0.98]"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{speakingId === 'proactive' ? 'Reproduciendo...' : 'Escuchar'}</span>
                </button>
              </div>
              <p className="font-serif text-lg text-[#F6F4EF] leading-snug">
                «{proactiveQuestion.question}»
              </p>
              <p className="text-xs text-zinc-400">
                <strong className="text-zinc-200">Anclado en:</strong> {proactiveQuestion.groundedInMemory} ·{' '}
                {proactiveQuestion.curiosityReason}
              </p>
              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleDirectMic(mode === 'mirror')}
                  disabled={transcribingMic || sending}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#E5C158] transition-all active:scale-[0.98]"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{recordingMic ? 'Detener respuesta de voz' : 'Responder con micrófono'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProactiveQuestion(null)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 text-xs text-zinc-300 hover:text-white"
                >
                  Ocultar
                </button>
              </div>
            </div>
          )}

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
            {visibleMessages.length === 0 && !proactiveQuestion && (
              <div className="space-y-4 py-3">
                <p className="text-xs text-zinc-400">
                  Inicia hablando por micrófono, pidiendo al Homúnculo que te haga una pregunta, o eligiendo un punto de partida:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="text-left text-xs text-zinc-200 bg-[#11131B] hover:bg-[#171A24] border border-white/10 rounded-xl px-4 py-3 transition-colors active:scale-[0.99]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 space-y-3 ${
                      isUser
                        ? 'bg-[#1D2233] text-[#F6F4EF]'
                        : 'bg-[#11131B] border border-white/10 text-zinc-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm leading-relaxed whitespace-pre-line">{msg.content}</p>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() =>
                            speakingId === msg.id
                              ? stopAudioPlayback()
                              : playHomunculusVoice(msg.content, msg.id, true)
                          }
                          className="shrink-0 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-[#38BDF8] hover:bg-white/5 active:scale-[0.92] transition-transform"
                          aria-label="Escuchar respuesta del Homúnculo"
                          title="Escuchar respuesta"
                        >
                          <Volume2 className={`w-4 h-4 ${speakingId === msg.id ? 'text-[#38BDF8]' : ''}`} />
                        </button>
                      )}
                    </div>

                    {!isUser &&
                      (msg.evidenceRefs.length > 0 ||
                        msg.interpretations.length > 0 ||
                        msg.uncertainties.length > 0) && (
                        <div className="pt-2.5 border-t border-white/8 space-y-1.5 text-[11px]">
                          {msg.evidenceRefs.length > 0 && (
                            <p className="text-[#38BDF8]">
                              <strong>Evidencia declarada:</strong> {msg.evidenceRefs.join(' · ')}
                            </p>
                          )}
                          {msg.interpretations.length > 0 && (
                            <p className="text-[#D4AF37]">
                              <strong>Interpretación simbólica:</strong> {msg.interpretations.join(' · ')}
                            </p>
                          )}
                          {msg.uncertainties.length > 0 && (
                            <p className="text-zinc-400">
                              <strong>Incertidumbres:</strong> {msg.uncertainties.join(' · ')}
                            </p>
                          )}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="text-xs text-zinc-400 italic">
                El Homúnculo está sintetizando sus memorias...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Follow-up prompt whisper above composer */}
          {latestFollowUp && !sending && (
            <div className="mb-2 rounded-xl bg-[#0D1018] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-zinc-300">
                <strong className="text-[#D4AF37]">El Homúnculo indaga:</strong> {latestFollowUp}
              </p>
              <button
                type="button"
                onClick={() => handleToggleDirectMic(false)}
                className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#171B28] border border-white/12 text-[11px] text-[#38BDF8] hover:text-white flex items-center gap-1 whitespace-nowrap active:scale-[0.97]"
              >
                <Mic className="w-3 h-3" />
                <span>{recordingMic ? 'Detener' : 'Hablar'}</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <p className="mb-2 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-3.5 py-2 shrink-0">
              {errorMsg}
            </p>
          )}

          {/* Composer with Direct Microphone Conversation */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-3 border-t border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleDirectMic(mode === 'mirror')}
              disabled={sending || transcribingMic || isResting}
              className={`min-h-[46px] min-w-[46px] px-3 rounded-xl border flex items-center justify-center gap-2 transition-all active:scale-[0.95] shrink-0 disabled:opacity-45 ${
                recordingMic
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : 'bg-[#11131B] border-white/12 text-[#38BDF8] hover:border-[#38BDF8]/50'
              }`}
              aria-label={recordingMic ? 'Detener grabación de voz' : 'Hablar directamente por micrófono'}
              title={recordingMic ? 'Detener y enviar voz' : 'Conversar por micrófono'}
            >
              {recordingMic ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
            </button>

            {recordingMic ? (
              <div className="flex-1 min-h-[46px] rounded-xl bg-[#11131B] border border-rose-400/35 px-4 flex items-center justify-between gap-3">
                <span className="text-xs text-rose-200">
                  {mirrorTimedActive
                    ? `Modo Espejo escuchando (${micElapsedSec.toFixed(1)}s / ${MAX_MIRROR_SPEECH_SECONDS}s)...`
                    : 'Escuchando tu voz... toca el botón para enviar'}
                </span>
                <div className="w-24 h-2 rounded-full bg-white/10 overflow-hidden shrink-0">
                  <div
                    className="h-full bg-rose-400 transition-all duration-75"
                    style={{ width: `${Math.max(8, micLevel)}%` }}
                  />
                </div>
              </div>
            ) : (
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={3500}
                disabled={transcribingMic || isResting}
                placeholder={
                  isResting
                    ? `En reposo profundo (${formatRestCountdown(restRemainingMs)})...`
                    : transcribingMic
                      ? 'Transcribiendo tu voz...'
                      : 'Escribe o usa el micrófono para responder directamente...'
                }
                className="flex-1 min-h-[46px] rounded-xl bg-[#11131B] border border-white/12 px-4 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60 disabled:opacity-50"
              />
            )}

            <button
              type="submit"
              disabled={!input.trim() || sending || recordingMic || transcribingMic || isResting}
              className="min-h-[46px] min-w-[46px] px-4 rounded-xl bg-[#D4AF37] text-[#07080C] font-semibold flex items-center justify-center hover:bg-[#E5C158] transition-all active:scale-[0.95] disabled:opacity-50"
              aria-label="Enviar mensaje"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
