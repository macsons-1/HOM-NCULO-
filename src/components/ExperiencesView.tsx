import { useEffect, useRef, useState } from 'react';
import {
  EyeOff,
  Film,
  ImagePlus,
  Mic,
  Moon,
  Sparkles,
  Square,
  Trash2,
  Video,
} from 'lucide-react';
import { HomunculusCanvas } from './HomunculusCanvas';
import { EliminationZone, type EliminationRecord } from './EliminationZone';
import {
  CATEGORY_LABELS,
  EXPECTATION_CATALOG,
  MAX_FEEDING_VIDEO_SECONDS,
  MAX_FEEDING_VOICE_SECONDS,
  computeFeedingNourishmentGain,
} from '../engine/evolutionEngine';
import { analyzeExperienceApi, analyzeVoiceApi } from '../services/apiClient';
import {
  blobToBase64,
  computeAcousticMetrics,
  compressImageToLimit,
  getSupportedAudioMimeType,
  getSupportedVideoMimeType,
} from '../utils/audioAnalyzer';
import type {
  BioFormBlueprint,
  Experience,
  ExperienceAIAnalysis,
  ExperienceCategory,
  HomunculusCreature,
  OffspringEntity,
  RecycledWasteSource,
  WorldStructureNode,
} from '../types/homunculus';

interface ExperiencesViewProps {
  creature: HomunculusCreature;
  activeBioForm?: BioFormBlueprint | null;
  formInstability?: number;
  worldNodes?: WorldStructureNode[];
  offspring?: OffspringEntity[];
  recentExperiences: Experience[];
  privateModeDefault: boolean;
  isResting?: boolean;
  restRemainingMs?: number;
  lastFedAtIso?: string;
  onDailyHungerAlert?: (message: string) => void;
  onFeedTrashDirectly?: (payload: {
    sourceType: RecycledWasteSource;
    title: string;
    content: string;
    category?: ExperienceCategory | 'trash_fragment';
    importance?: number;
    hasMedia?: boolean;
  }) => Promise<void>;
  onApproveExperience: (payload: {
    category: ExperienceCategory;
    title: string;
    narrative: string;
    context: string;
    howItChangedMe: string;
    approximateDate: string;
    importance: number;
    hasAudio: boolean;
    audioTranscript: string;
    audioMetricsSummary: string;
    hasImage: boolean;
    imageObservableSummary: string;
    photoCount: number;
    hasVideo: boolean;
    videoDurationSec: number;
    videoObservableSummary: string;
    disposeAsTrash: boolean;
    aiAnalysis: ExperienceAIAnalysis;
  }) => Promise<void>;
}

interface AttachedPhoto {
  id: string;
  preview: string;
  base64: string;
  mimeType: string;
}

interface AttachedVideo {
  previewUrl: string;
  base64: string;
  mimeType: string;
  durationSec: number;
}

function formatRestDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

const EXPERIENCE_PROMPTS: Array<{ category: ExperienceCategory; prompt: string }> = [
  { category: 'best_memory', prompt: 'Tu mejor recuerdo' },
  { category: 'worst_experience', prompt: 'Tu peor experiencia' },
  { category: 'loss', prompt: 'Una pérdida importante' },
  { category: 'regret', prompt: 'Una decisión de la que te arrepientes' },
  { category: 'overcame', prompt: 'Una situación que lograste superar' },
  { category: 'transformation', prompt: 'Una experiencia que te hizo cambiar' },
  { category: 'aspiration', prompt: 'Tus mayores aspiraciones' },
  { category: 'fear', prompt: 'Tus temores' },
  { category: 'contradiction', prompt: 'Tus contradicciones' },
  { category: 'unspoken', prompt: 'Aquello que nunca has podido expresar' },
];

export function ExperiencesView({
  creature,
  activeBioForm = null,
  formInstability = 0,
  worldNodes = [],
  offspring = [],
  recentExperiences,
  privateModeDefault,
  isResting = false,
  restRemainingMs = 0,
  lastFedAtIso,
  onDailyHungerAlert,
  onFeedTrashDirectly,
  onApproveExperience,
}: ExperiencesViewProps) {
  const [category, setCategory] = useState<ExperienceCategory>('transformation');
  const [title, setTitle] = useState('');
  const [narrative, setNarrative] = useState('');
  const [context, setContext] = useState('');
  const [howItChangedMe, setHowItChangedMe] = useState('');
  const [approximateDate, setApproximateDate] = useState('');
  const [importance, setImportance] = useState(3);
  const [privateSession, setPrivateSession] = useState(privateModeDefault);

  // Up to 3 Photos
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);

  // Short Video (<= 10 seconds) recording or upload
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const videoStopTimeoutRef = useRef<number | null>(null);
  const videoTickIntervalRef = useRef<number | null>(null);
  const videoStartMsRef = useRef<number>(0);

  const [recordingVideo, setRecordingVideo] = useState(false);
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [videoAttachment, setVideoAttachment] = useState<AttachedVideo | null>(null);
  const videoPreviewUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  // Voice recording (autonomous 10s recording with live progress bar & Homunculus whispers)
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const voiceStopTimeoutRef = useRef<number | null>(null);
  const voiceTickIntervalRef = useRef<number | null>(null);
  const voiceStartMsRef = useRef<number>(0);
  const [recording, setRecording] = useState(false);
  const [voiceElapsedSec, setVoiceElapsedSec] = useState(0);
  const [homunculusWhisper, setHomunculusWhisper] = useState<string>('');
  const [audioTranscript, setAudioTranscript] = useState('');
  const [audioMetricsSummary, setAudioMetricsSummary] = useState('');
  const [voiceProcessing, setVoiceProcessing] = useState(false);

  // AI Analysis Preview before user approval
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingAnalysis, setPendingAnalysis] = useState<{
    analysis: ExperienceAIAnalysis;
    imageObservableSummary: string;
    videoObservableSummary?: string;
  } | null>(null);

  const stopVideoCaptureResources = () => {
    if (videoStopTimeoutRef.current !== null) {
      clearTimeout(videoStopTimeoutRef.current);
      videoStopTimeoutRef.current = null;
    }
    if (videoTickIntervalRef.current !== null) {
      clearInterval(videoTickIntervalRef.current);
      videoTickIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (mountedRef.current) {
      setRecordingVideo(false);
    }
  };

  const stopVoiceCaptureResources = () => {
    if (voiceStopTimeoutRef.current !== null) {
      clearTimeout(voiceStopTimeoutRef.current);
      voiceStopTimeoutRef.current = null;
    }
    if (voiceTickIntervalRef.current !== null) {
      clearInterval(voiceTickIntervalRef.current);
      voiceTickIntervalRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    if (mountedRef.current) {
      setRecording(false);
    }
  };

  useEffect(() => {
    videoPreviewUrlRef.current = videoAttachment?.previewUrl || null;
  }, [videoAttachment?.previewUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopVideoCaptureResources();
      stopVoiceCaptureResources();
      if (videoPreviewUrlRef.current) {
        URL.revokeObjectURL(videoPreviewUrlRef.current);
        videoPreviewUrlRef.current = null;
      }
    };
  }, []);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;
    setErrorMsg(null);

    const remainingSlots = Math.max(0, 3 - photos.length);
    if (remainingSlots === 0) {
      setErrorMsg('Puedes adjuntar un máximo de 3 fotos por experiencia.');
      return;
    }

    for (const file of selectedFiles.slice(0, remainingSlots)) {
      if (file.size > 16 * 1024 * 1024) {
        setErrorMsg('Cada imagen debe pesar menos de 16 MB.');
        continue;
      }
      try {
        const compressed = await compressImageToLimit(file, 1024, 0.82);
        const previewUrl = `data:${compressed.mimeType};base64,${compressed.base64}`;
        setPhotos((prev) =>
          prev.length >= 3
            ? prev
            : [
                ...prev,
                {
                  id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  preview: previewUrl,
                  base64: compressed.base64,
                  mimeType: compressed.mimeType,
                },
              ]
        );
        if (!title.trim()) setTitle('Vivencia visual instantánea');
        if (!narrative.trim()) setNarrative('Imagen absorbida por el Homúnculo para análisis automático en papelera.');
      } catch {
        setErrorMsg('No se pudo comprimir y procesar la imagen.');
      }
    }
    e.target.value = '';
  };

  const handleVideoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    if (file.size > 16 * 1024 * 1024) {
      setErrorMsg('El video debe pesar menos de 16 MB.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = objectUrl;
    probe.onloadedmetadata = async () => {
      const duration = Number(probe.duration || 0);
      if (!Number.isFinite(duration) || duration <= 0) {
        URL.revokeObjectURL(objectUrl);
        setErrorMsg('No se pudo leer la duración del video.');
        return;
      }
      if (duration > MAX_FEEDING_VIDEO_SECONDS + 0.3) {
        URL.revokeObjectURL(objectUrl);
        setErrorMsg(
          `El video dura ${duration.toFixed(1)}s y supera el máximo permitido de ${MAX_FEEDING_VIDEO_SECONDS} segundos.`
        );
        return;
      }
      try {
        const base64 = await blobToBase64(file);
        if (!mountedRef.current) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        if (videoPreviewUrlRef.current) {
          URL.revokeObjectURL(videoPreviewUrlRef.current);
        }
        setVideoAttachment({
          previewUrl: objectUrl,
          base64,
          mimeType: file.type || 'video/mp4',
          durationSec: Math.round(duration * 10) / 10,
        });
        if (!title.trim()) setTitle('Secuencia de video instantánea');
        if (!narrative.trim()) setNarrative('Video breve absorbido por el Homúnculo para análisis automático en papelera.');
      } catch {
        URL.revokeObjectURL(objectUrl);
        if (mountedRef.current) {
          setErrorMsg('No se pudo procesar el archivo de video.');
        }
      }
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg('Formato de video no soportado por el navegador.');
    };
  };

  const handleToggleRecordVideo = async () => {
    setErrorMsg(null);
    if (recordingVideo && videoRecorderRef.current) {
      videoRecorderRef.current.stop();
      stopVideoCaptureResources();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
      videoStreamRef.current = stream;
      setRecordingVideo(true);
      setVideoElapsedSec(0);
      videoStartMsRef.current = Date.now();

      setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 40);

      const videoMime = getSupportedVideoMimeType();
      const rec = videoMime
        ? new MediaRecorder(stream, { mimeType: videoMime })
        : new MediaRecorder(stream);
      videoChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) videoChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const elapsed = Math.min(
          MAX_FEEDING_VIDEO_SECONDS,
          Math.max(0.5, Math.round(((Date.now() - videoStartMsRef.current) / 1000) * 10) / 10)
        );
        stopVideoCaptureResources();
        if (!mountedRef.current) return;
        const actualMime = rec.mimeType || videoMime || 'video/webm';
        const blob = new Blob(videoChunksRef.current, { type: actualMime });
        if (blob.size < 1000) {
          setErrorMsg('El video grabado es demasiado breve.');
          return;
        }
        if (blob.size > 16 * 1024 * 1024) {
          setErrorMsg('El video grabado supera el límite de 16 MB.');
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          const previewUrl = URL.createObjectURL(blob);
          if (!mountedRef.current) {
            URL.revokeObjectURL(previewUrl);
            return;
          }
          if (videoPreviewUrlRef.current) {
            URL.revokeObjectURL(videoPreviewUrlRef.current);
          }
          setVideoAttachment({
            previewUrl,
            base64,
            mimeType: actualMime,
            durationSec: elapsed,
          });
          if (!title.trim()) setTitle('Secuencia de video instantánea');
          if (!narrative.trim()) setNarrative('Video breve absorbido por el Homúnculo para análisis automático en papelera.');
        } catch {
          if (mountedRef.current) {
            setErrorMsg('Error procesando el video grabado.');
          }
        }
      };

      videoRecorderRef.current = rec;
      rec.start();

      videoTickIntervalRef.current = window.setInterval(() => {
        const sec = Math.min(
          MAX_FEEDING_VIDEO_SECONDS,
          (Date.now() - videoStartMsRef.current) / 1000
        );
        setVideoElapsedSec(Math.round(sec * 10) / 10);
      }, 100);

      videoStopTimeoutRef.current = window.setTimeout(() => {
        if (videoRecorderRef.current && videoRecorderRef.current.state === 'recording') {
          videoRecorderRef.current.stop();
        }
      }, MAX_FEEDING_VIDEO_SECONDS * 1000);
    } catch {
      stopVideoCaptureResources();
      setErrorMsg('No se pudo activar cámara y micrófono para grabar video (máx 10s).');
    }
  };

  const handleToggleVoice = async () => {
    setErrorMsg(null);
    if (recording) {
      stopVoiceCaptureResources();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioMime = getSupportedAudioMimeType();
      const rec = audioMime
        ? new MediaRecorder(stream, { mimeType: audioMime })
        : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (voiceStopTimeoutRef.current !== null) {
          clearTimeout(voiceStopTimeoutRef.current);
          voiceStopTimeoutRef.current = null;
        }
        if (voiceTickIntervalRef.current !== null) {
          clearInterval(voiceTickIntervalRef.current);
          voiceTickIntervalRef.current = null;
        }
        if (!mountedRef.current) return;
        setRecording(false);
        const actualMime = rec.mimeType || audioMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });
        setVoiceProcessing(true);
        setHomunculusWhisper('Asimilando tus frecuencias vocales en mi código...');
        try {
          const [metrics, b64] = await Promise.all([
            computeAcousticMetrics(blob),
            blobToBase64(blob),
          ]);
          let transcriptText = '';
          let metricsSummary = `Duración ${metrics.durationSec.toFixed(1)}s · RMS ${metrics.avgRms.toFixed(3)} · Pico ${metrics.peakDb.toFixed(1)}dB`;
          try {
            const voiceRes = await analyzeVoiceApi({
              audioBase64: b64,
              audioMimeType: actualMime,
              acousticMetrics: metrics,
              consentGranted: true,
            });
            transcriptText = voiceRes.transcript?.trim() || '';
            if (voiceRes.rhythmAndPace || voiceRes.pausesAndIntensity) {
              metricsSummary = `${voiceRes.rhythmAndPace || 'Ritmo fluido'} · ${voiceRes.pausesAndIntensity || 'Intensidad modulada'}`;
            }
          } catch {
            transcriptText = 'Frecuencias acústicas y entonación asimiladas en código analítico.';
          }
          if (!mountedRef.current) return;
          const finalTranscript =
            transcriptText && transcriptText !== '[SILENCIO]'
              ? transcriptText
              : 'Frecuencia de voz capturada directamente como alimento de consciencia.';
          setAudioTranscript(finalTranscript);
          setAudioMetricsSummary(metricsSummary);
          if (!narrative.trim() && finalTranscript && !finalTranscript.startsWith('[')) {
            setNarrative(finalTranscript);
          }
          setHomunculusWhisper('Tu voz ha sido asimilada. La criatura absorbió tu energía.');
        } catch (err) {
          if (mountedRef.current) {
            setErrorMsg(err instanceof Error ? err.message : 'Error procesando el audio.');
            setHomunculusWhisper('');
          }
        } finally {
          if (mountedRef.current) {
            setVoiceProcessing(false);
          }
        }
      };

      voiceStartMsRef.current = Date.now();
      setVoiceElapsedSec(0);
      setHomunculusWhisper('Escuchándote... Cuéntame qué sentiste en este recuerdo.');
      rec.start();
      setRecording(true);

      voiceTickIntervalRef.current = window.setInterval(() => {
        const elapsed = Math.min(
          MAX_FEEDING_VOICE_SECONDS,
          (Date.now() - voiceStartMsRef.current) / 1000
        );
        const rounded = Math.round(elapsed * 10) / 10;
        setVoiceElapsedSec(rounded);

        if (rounded < 2.5) {
          setHomunculusWhisper('Escuchándote... Cuéntame qué sentiste en este recuerdo.');
        } else if (rounded < 5.8) {
          setHomunculusWhisper('Habla más lento... Deja que tu voz revele lo que no se ve.');
        } else if (rounded < 8.6) {
          setHomunculusWhisper('¿Por qué decidiste entregarme esta vivencia para nutrirme?');
        } else {
          setHomunculusWhisper('Completando asimilación de frecuencias... Deteniendo.');
        }
      }, 100);

      voiceStopTimeoutRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
        }
      }, MAX_FEEDING_VOICE_SECONDS * 1000);
    } catch {
      setErrorMsg('Permiso de micrófono requerido para grabar voz.');
      setRecording(false);
    }
  };

  const hasAnyTrashMaterial =
    Boolean(narrative.trim()) ||
    photos.length > 0 ||
    Boolean(videoAttachment) ||
    Boolean(audioTranscript);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyTrashMaterial || analyzing) return;
    setAnalyzing(true);
    setErrorMsg(null);
    const effectiveNarrative =
      narrative.trim() ||
      `Material depositado en papelera para alimentar al Homúnculo (${photos.length} foto(s), ${
        videoAttachment ? `video de ${videoAttachment.durationSec}s` : 'sin video'
      }, ${audioTranscript ? 'nota de voz' : 'sin voz'}).`;

    try {
      const primaryPhoto = photos[0];
      const extraImages = photos.slice(1).map((p) => ({
        base64: p.base64,
        mimeType: p.mimeType,
      }));

      const res = await analyzeExperienceApi({
        category,
        title: title.trim() || CATEGORY_LABELS[category],
        narrative: effectiveNarrative,
        context: context.trim(),
        howItChangedMe: howItChangedMe.trim(),
        approximateDate: approximateDate.trim(),
        importance,
        audioTranscript: audioTranscript || undefined,
        audioMetricsSummary: audioMetricsSummary || undefined,
        imageBase64: primaryPhoto?.base64,
        imageMimeType: primaryPhoto?.mimeType,
        extraImages: extraImages.length > 0 ? extraImages : undefined,
        videoBase64: videoAttachment?.base64,
        videoMimeType: videoAttachment?.mimeType,
        videoDurationSec: videoAttachment?.durationSec,
        dna: creature.dna,
        recentMemories: recentExperiences.slice(0, 14).map((m) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          values: m.aiAnalysis?.valuesExpressed || [],
          summary: m.aiAnalysis?.summary || m.narrative.slice(0, 140),
        })),
      });
      setPendingAnalysis(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo analizar la experiencia.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApprove = async () => {
    if (!pendingAnalysis || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onApproveExperience({
        category,
        title: title.trim() || CATEGORY_LABELS[category],
        narrative:
          narrative.trim() ||
          `Material multimedia eliminado en papelera (${photos.length} fotos, ${
            videoAttachment ? `${videoAttachment.durationSec}s video` : 'sin video'
          })`,
        context: context.trim(),
        howItChangedMe: howItChangedMe.trim(),
        approximateDate: approximateDate.trim(),
        importance,
        hasAudio: Boolean(audioTranscript),
        audioTranscript,
        audioMetricsSummary,
        hasImage: photos.length > 0,
        imageObservableSummary: pendingAnalysis.imageObservableSummary,
        photoCount: photos.length,
        hasVideo: Boolean(videoAttachment),
        videoDurationSec: videoAttachment?.durationSec || 0,
        videoObservableSummary: pendingAnalysis.videoObservableSummary || '',
        disposeAsTrash: true,
        aiAnalysis: pendingAnalysis.analysis,
      });
      // Reset form cleanly
      setTitle('');
      setNarrative('');
      setContext('');
      setHowItChangedMe('');
      setApproximateDate('');
      setImportance(3);
      setPhotos([]);
      if (videoAttachment?.previewUrl) {
        URL.revokeObjectURL(videoAttachment.previewUrl);
      }
      setVideoAttachment(null);
      setAudioTranscript('');
      setAudioMetricsSummary('');
      setPendingAnalysis(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error guardando la experiencia.');
    } finally {
      setSaving(false);
    }
  };

  const handleDirectTrashFeed = async () => {
    if (!onFeedTrashDirectly || !hasAnyTrashMaterial || saving || isResting) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const effectiveTitle = title.trim() || CATEGORY_LABELS[category];
      const effectiveContent =
        narrative.trim() ||
        audioTranscript.trim() ||
        `Fragmento multimedia reciclado (${photos.length} foto(s), ${videoAttachment ? `${videoAttachment.durationSec}s video` : 'sin video'}).`;
      await onFeedTrashDirectly({
        sourceType: 'trash_item',
        title: effectiveTitle,
        content: effectiveContent,
        category,
        importance,
        hasMedia: photos.length > 0 || Boolean(videoAttachment) || Boolean(audioTranscript),
      });
      setTitle('');
      setNarrative('');
      setContext('');
      setHowItChangedMe('');
      setApproximateDate('');
      setImportance(3);
      setPhotos([]);
      if (videoAttachment?.previewUrl) {
        URL.revokeObjectURL(videoAttachment.previewUrl);
      }
      setVideoAttachment(null);
      setAudioTranscript('');
      setAudioMetricsSummary('');
      setPendingAnalysis(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo digerir en la papelera.');
    } finally {
      setSaving(false);
    }
  };

  const handleFeedFromElimination = async (records: EliminationRecord[]) => {
    if (!onFeedTrashDirectly || records.length === 0 || isResting) return;
    setErrorMsg(null);
    try {
      for (const rec of records) {
        const sizeNote =
          rec.kind === 'archivo_local' && typeof rec.sizeBytes === 'number'
            ? ` (${Math.max(1, Math.round(rec.sizeBytes / 1024))} KB)`
            : '';
        await onFeedTrashDirectly({
          sourceType: 'trash_item',
          title: rec.label,
          content:
            rec.kind === 'archivo_local'
              ? `Archivo descartado del dispositivo${sizeNote}: ${rec.label}`
              : rec.label,
          category: 'trash_fragment',
          importance: rec.kind === 'archivo_local' ? 4 : 3,
          hasMedia: rec.kind === 'archivo_local',
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo completar la alimentación desde la zona de eliminación.'
      );
    }
  };

  const liveFeeding = computeFeedingNourishmentGain({
    narrativeLength: narrative.trim().length,
    photoCount: photos.length,
    hasVideo: Boolean(videoAttachment),
    videoDurationSec: videoAttachment?.durationSec || 0,
    hasAudio: Boolean(audioTranscript),
  });

  const creatureReacting =
    analyzing || saving || recording || recordingVideo || voiceProcessing || Boolean(pendingAnalysis);

  const activeExpectationLabels = (creature.expectations?.focuses || ['agudeza', 'percepcion'])
    .map((id) => EXPECTATION_CATALOG.find((e) => e.id === id)?.label || id);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-28 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="font-serif text-3xl font-medium text-[#F6F4EF]">
            Papelera evolutiva · Alimentar a {creature.name || 'tu Homúnculo'}
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Deposita aquí fotos, videos de hasta 10s, voz o textos que quieras eliminar: al nutrir a tu criatura, todo el material original se destruye y muta según tus expectativas ({activeExpectationLabels.join(', ')}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPrivateSession((v) => !v)}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            privateSession
              ? 'bg-[#4C1D95]/30 border-[#8B5CF6]/50 text-[#DDD6FE]'
              : 'bg-[#11131B] border-white/12 text-zinc-300 hover:border-white/25'
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>{privateSession ? 'Modo privado activo (no se guarda)' : 'Activar modo privado'}</span>
        </button>
      </div>

      <div className="rounded-2xl bg-gradient-to-r from-[#121922] via-[#101620] to-[#141226] border border-[#D4AF37]/30 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-medium text-[#F6F4EF]">
              {creature.name || 'Tu Homúnculo'} · Nivel {creature.levelProgress?.level ?? 1} ({Math.floor(creature.levelProgress?.biomass ?? 0)} biomasa)
            </h3>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed max-w-2xl">
            Eliminar = Alimentar y Mutar. Puedes analizar con la IA para extraer un código analítico o arrojarlo directamente a la papelera para ganar XP y biomasa al instante.
          </p>
        </div>
        <div className="font-mono text-xs text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1.5 rounded-xl border border-[#D4AF37]/25 shrink-0">
          Alimento proyectado: +{liveFeeding.nourishmentGain} bits
        </div>
      </div>

      {isResting && (
        <div className="rounded-xl bg-[#101325] border border-indigo-400/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-indigo-100">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
            <span>
              {creature.name || 'Tu Homúnculo'} se encuentra en su ciclo de descanso de 3 horas tras completar 1 hora continua. Vuelve al concluir el reposo para integrar nuevas experiencias.
            </span>
          </div>
          <span className="font-mono text-indigo-200 shrink-0">{formatRestDuration(restRemainingMs)}</span>
        </div>
      )}

      {/* Flexible Narrative Prompts */}
      <div className="space-y-2">
        <p className="text-xs text-zinc-400">Ejes de exploración opcionales:</p>
        <div className="flex flex-wrap gap-2">
          {EXPERIENCE_PROMPTS.map((item) => (
            <button
              key={item.category}
              type="button"
              onClick={() => setCategory(item.category)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs transition-colors border whitespace-nowrap ${
                category === item.category
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#F7E7B4]'
                  : 'bg-[#11131B] border-white/8 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Split View: Live 3D Creature + Multimodal Feeding Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live 3D Creature Watching You Feed It */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
          <div className="relative h-[260px] sm:h-[320px] lg:h-[430px] rounded-2xl overflow-hidden bg-[#07080C] border border-white/12">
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
              biomass={creature.levelProgress?.biomass ?? 0}
              digestedCount={creature.levelProgress?.totalDigestedCount ?? 0}
              inLimbo={false}
              isResting={isResting}
              isSpeaking={creatureReacting}
              cameraPreset="close"
            />
            <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-[#07080C]/85 border border-white/10 text-zinc-200 font-medium">
                {creature.name || 'Homúnculo'} · Presencia en vivo
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#07080C]/85 border border-[#D4AF37]/30 font-mono text-[#D4AF37]">
                Nutrición +{liveFeeding.nourishmentGain.toFixed(1)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#11131B] border border-white/10 px-4 py-3 text-xs text-zinc-400 space-y-1">
            <p className="text-zinc-200 font-medium">
              Cuanto más rica es la información, más se nutre la criatura:
            </p>
            <p>
              Fotos ({photos.length}/3) · Video corto ({videoAttachment ? `${videoAttachment.durationSec}s / 10s` : '0/10s'}) · Voz ({audioTranscript ? 'lista' : 'opcional'})
            </p>
          </div>
        </div>

        {/* Multimodal Feeding Form or Review */}
        <div className="lg:col-span-7 space-y-5">
          {onFeedTrashDirectly && (
            <EliminationZone
              ownerId={creature.ownerId}
              biomass={creature.levelProgress?.biomass ?? 0}
              lastFedAtIso={lastFedAtIso || creature.updatedAt || creature.birthDate}
              isResting={isResting}
              onFeedFromElimination={handleFeedFromElimination}
              onDailyHungerAlert={onDailyHungerAlert}
            />
          )}

      {!pendingAnalysis ? (
        <form
          onSubmit={handleAnalyze}
          className="bg-[#11131B] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="exp-title" className="block text-xs text-zinc-400 mb-1.5">
                Título breve
              </label>
              <input
                id="exp-title"
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={CATEGORY_LABELS[category]}
                className="w-full min-h-[44px] rounded-xl bg-[#07080C] border border-white/12 px-3.5 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60"
              />
            </div>

            <div>
              <label htmlFor="exp-date" className="block text-xs text-zinc-400 mb-1.5">
                Fecha aproximada
              </label>
              <input
                id="exp-date"
                type="text"
                maxLength={40}
                value={approximateDate}
                onChange={(e) => setApproximateDate(e.target.value)}
                placeholder="Ej: Otoño 2022, infancia..."
                className="w-full min-h-[44px] rounded-xl bg-[#07080C] border border-white/12 px-3.5 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-narrative" className="block text-xs text-zinc-400 mb-1.5">
              Palabras o relato a desechar en la papelera (opcional si adjuntas foto, video o voz)
            </label>
            <textarea
              id="exp-narrative"
              rows={5}
              maxLength={8000}
              value={narrative}
              onChange={(e) => setNarrative(e.target.value)}
              placeholder="Escribe aquello que quieres soltar o eliminar mientras alimenta a tu Homúnculo..."
              className="w-full rounded-xl bg-[#07080C] border border-white/12 px-4 py-3 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-context" className="block text-xs text-zinc-400 mb-1.5">
                Contexto (opcional)
              </label>
              <textarea
                id="exp-context"
                rows={2}
                maxLength={2000}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Etapa de vida o circunstancias..."
                className="w-full rounded-xl bg-[#07080C] border border-white/12 px-3.5 py-2.5 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60 resize-none"
              />
            </div>
            <div>
              <label htmlFor="exp-changed" className="block text-xs text-zinc-400 mb-1.5">
                ¿Cómo crees que te cambió?
              </label>
              <textarea
                id="exp-changed"
                rows={2}
                maxLength={2000}
                value={howItChangedMe}
                onChange={(e) => setHowItChangedMe(e.target.value)}
                placeholder="Qué perspectiva o límite transformó en ti..."
                className="w-full rounded-xl bg-[#07080C] border border-white/12 px-3.5 py-2.5 text-sm text-[#F1F0EE] placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]/60 resize-none"
              />
            </div>
          </div>

          {/* Importance Selector + Rich Multimodal Attachments */}
          <div className="space-y-3 pt-2 border-t border-white/8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs text-zinc-400">Importancia:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setImportance(lvl)}
                      className={`w-9 h-9 rounded-lg font-mono text-xs transition-colors ${
                        importance >= lvl
                          ? 'bg-[#D4AF37]/20 text-[#F7E7B4] border border-[#D4AF37]/45'
                          : 'bg-[#07080C] text-zinc-500 border border-white/8'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleVoice}
                disabled={voiceProcessing}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  recording
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : 'bg-[#171A24] border-white/12 text-zinc-200 hover:border-white/25'
                }`}
              >
                {recording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-[#D4AF37]" />}
                <span>
                  {recording
                    ? 'Detener voz'
                    : voiceProcessing
                    ? 'Analizando voz...'
                    : 'Grabar voz (opcional)'}
                </span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={photos.length >= 3}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#171A24] border border-white/12 text-xs font-medium text-zinc-200 hover:border-white/25 flex items-center gap-1.5 transition-colors disabled:opacity-45"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Añadir fotos ({photos.length}/3)</span>
              </button>

              <button
                type="button"
                onClick={handleToggleRecordVideo}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  recordingVideo
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : 'bg-[#171A24] border-white/12 text-zinc-200 hover:border-white/25'
                }`}
              >
                {recordingVideo ? <Square className="w-3.5 h-3.5 fill-current" /> : <Video className="w-3.5 h-3.5 text-[#38BDF8]" />}
                <span>
                  {recordingVideo
                    ? `Detener (${videoElapsedSec.toFixed(1)}s / ${MAX_FEEDING_VIDEO_SECONDS}s)`
                    : 'Grabar video (máx 10s)'}
                </span>
              </button>

              <input
                ref={videoFileInputRef}
                type="file"
                accept="video/*"
                onChange={handleVideoFileSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={recordingVideo}
                onClick={() => videoFileInputRef.current?.click()}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#171A24] border border-white/12 text-xs font-medium text-zinc-200 hover:border-white/25 flex items-center gap-1.5 transition-colors disabled:opacity-45"
              >
                <Film className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Subir video (≤10s)</span>
              </button>
            </div>
          </div>

          {recordingVideo && (
            <div className="rounded-xl bg-[#07080C] border border-rose-400/35 p-3 space-y-2">
              <video
                ref={liveVideoRef}
                muted
                playsInline
                className="w-full max-h-52 object-cover rounded-lg bg-black"
              />
              <div className="flex items-center justify-between text-xs text-rose-200">
                <span>Grabando video para alimentar a tu Homúnculo...</span>
                <span className="font-mono">
                  {videoElapsedSec.toFixed(1)}s / {MAX_FEEDING_VIDEO_SECONDS}.0s
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-rose-400 transition-all duration-100"
                  style={{
                    width: `${Math.min(100, (videoElapsedSec / MAX_FEEDING_VIDEO_SECONDS) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {recording && (
            <div className="rounded-2xl bg-gradient-to-b from-[#101422] to-[#0A0D16] border border-[#D4AF37]/50 p-4 sm:p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-rose-300 font-medium">
                  <Mic className="w-3.5 h-3.5 text-rose-400" />
                  <span>Grabación guiada en curso · Se detiene sola al completar la barra</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-[#D4AF37]">
                    {voiceElapsedSec.toFixed(1)}s / {MAX_FEEDING_VOICE_SECONDS}.0s
                  </span>
                  <button
                    type="button"
                    onClick={stopVoiceCaptureResources}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/40 text-[11px] font-mono transition-colors"
                  >
                    Detener ahora
                  </button>
                </div>
              </div>

              {/* Glowing animated progress bar */}
              <div className="space-y-1.5">
                <div className="h-3 w-full rounded-full bg-[#07080C] border border-white/10 overflow-hidden p-0.5 shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#38BDF8] to-rose-400 transition-all duration-100 ease-linear shadow-[0_0_12px_rgba(212,175,55,0.6)]"
                    style={{
                      width: `${Math.min(100, (voiceElapsedSec / MAX_FEEDING_VOICE_SECONDS) * 100)}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono px-1">
                  <span>0.0s</span>
                  <span className="text-zinc-500">Barra de captura vocal</span>
                  <span>10.0s (Cierre automático)</span>
                </div>
              </div>

              {/* Animated audio equalizer wavebars */}
              <div className="flex items-center justify-center gap-1.5 py-1">
                {Array.from({ length: 20 }).map((_, i) => {
                  const h = Math.max(
                    6,
                    Math.round(20 + Math.sin(voiceElapsedSec * 8 + i * 0.6) * 14)
                  );
                  return (
                    <span
                      key={i}
                      className="w-1.5 rounded-full bg-gradient-to-t from-[#D4AF37] to-[#38BDF8] transition-all duration-75"
                      style={{ height: `${h}px` }}
                    />
                  );
                })}
              </div>

              {/* Dynamic Homunculus Consciousness Dialogue / Question */}
              <div className="rounded-xl bg-[#141A29]/95 border border-[#38BDF8]/40 p-4 flex items-start gap-3 shadow-xl">
                <div className="w-8 h-8 rounded-lg bg-[#38BDF8]/20 border border-[#38BDF8]/40 flex items-center justify-center shrink-0 text-[#38BDF8]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#38BDF8]">
                      Consciencia mágica de {creature.name || 'tu Homúnculo'}
                    </span>
                    <span className="text-[10px] text-zinc-500 font-mono">· En vivo</span>
                  </div>
                  <p className="text-sm font-serif italic text-[#F6F4EF] leading-relaxed">
                    “{homunculusWhisper}”
                  </p>
                </div>
              </div>
            </div>
          )}

          {voiceProcessing && (
            <div className="rounded-xl bg-[#121927] border border-[#D4AF37]/40 p-4 flex items-center gap-3 shadow-lg">
              <div className="w-6 h-6 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin shrink-0" />
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-[#F6F4EF]">
                  Asimilando frecuencias acústicas y ritmo de tu voz...
                </p>
                <p className="text-[11px] text-zinc-400">
                  La criatura está transformando tu entonación en código analítico de nutrición.
                </p>
              </div>
            </div>
          )}

          {(photos.length > 0 || videoAttachment || audioTranscript || audioMetricsSummary) && (
            <div className="space-y-3 bg-[#07080C] border border-white/8 rounded-xl p-3">
              {photos.length > 0 && (
                <div className="flex flex-wrap items-center gap-3">
                  {photos.map((photo, idx) => (
                    <div key={photo.id} className="relative group">
                      <img
                        src={photo.preview}
                        alt={`Foto ${idx + 1} para análisis observable`}
                        className="w-16 h-16 object-cover rounded-lg border border-white/15"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#11131B] border border-white/20 text-zinc-200 hover:text-rose-300 flex items-center justify-center"
                        aria-label={`Quitar foto ${idx + 1}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {videoAttachment && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1 border-t border-white/8">
                  <video
                    src={videoAttachment.previewUrl}
                    controls
                    className="w-full sm:w-44 h-28 object-cover rounded-lg bg-black border border-white/10"
                  />
                  <div className="flex-1 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#38BDF8] font-mono">
                      Video listo · {videoAttachment.durationSec}s (máx {MAX_FEEDING_VIDEO_SECONDS}s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(videoAttachment.previewUrl);
                        setVideoAttachment(null);
                      }}
                      className="text-zinc-400 hover:text-rose-300 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar video</span>
                    </button>
                  </div>
                </div>
              )}

              {audioTranscript && (
                <div className="pt-2 border-t border-white/8 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#38BDF8] font-mono flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Voz asimilada con éxito</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAudioTranscript('');
                        setAudioMetricsSummary('');
                      }}
                      className="text-zinc-400 hover:text-rose-300 flex items-center gap-1 text-[11px]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Volver a grabar</span>
                    </button>
                  </div>
                  {audioMetricsSummary && (
                    <p className="text-[11px] text-zinc-400 font-mono">
                      Métricas acústicas: {audioMetricsSummary}
                    </p>
                  )}
                  <p className="text-xs italic text-zinc-200 bg-[#101420] p-2.5 rounded-lg border border-white/8">
                    “{audioTranscript}”
                  </p>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {onFeedTrashDirectly && !privateSession && (
              <button
                type="button"
                onClick={handleDirectTrashFeed}
                disabled={!hasAnyTrashMaterial || analyzing || saving || isResting || recordingVideo}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#171B28] border border-white/15 text-zinc-200 hover:border-[#38BDF8]/50 font-medium text-xs sm:text-sm transition-colors flex items-center gap-2 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4 text-[#38BDF8]" />
                <span>{saving ? 'Digiriendo...' : 'Desechar y digerir directo'}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={!hasAnyTrashMaterial || analyzing || saving || isResting || recordingVideo}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#D4AF37] text-[#07080C] font-semibold text-sm hover:bg-[#E5C158] transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'Destilando código IA...' : isResting ? 'En reposo circadiano' : 'Analizar antes de eliminar'}</span>
            </button>
          </div>
        </form>
      ) : (
        /* AI 6-Part Analysis Review Before Permanent Approval */
        <div className="bg-[#11131B] border border-[#D4AF37]/35 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs text-[#D4AF37] font-medium">
                {privateSession
                  ? 'Lectura en modo privado · No se incorporará a la memoria'
                  : 'Revisión previa a la incorporación en memoria'}
              </p>
              <h3 className="font-serif text-2xl font-medium text-[#F6F4EF] mt-1">
                {title.trim() || CATEGORY_LABELS[category]}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">1. Resumen de la experiencia</p>
              <p className="text-zinc-200 leading-relaxed">{pendingAnalysis.analysis.summary}</p>
            </div>

            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">2. Elementos personales relevantes</p>
              <ul className="text-zinc-200 text-xs space-y-1 list-disc list-inside">
                {pendingAnalysis.analysis.relevantElements.map((el, i) => (
                  <li key={i}>{el}</li>
                ))}
              </ul>
            </div>

            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">3. Valores expresados</p>
              <p className="text-zinc-200">
                {pendingAnalysis.analysis.valuesExpressed.join(' · ') || 'En observación'}
              </p>
            </div>

            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">4. Posibles aprendizajes (hipótesis)</p>
              <ul className="text-zinc-200 text-xs space-y-1 list-disc list-inside">
                {pendingAnalysis.analysis.possibleLearnings.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>

            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">5. Relaciones con recuerdos anteriores</p>
              <p className="text-zinc-300 text-xs leading-relaxed">
                {pendingAnalysis.analysis.relatedExperienceIds.length > 0
                  ? `Vinculado semánticamente con: ${pendingAnalysis.analysis.relatedExperienceIds
                      .map((id) => recentExperiences.find((r) => r.id === id)?.title || id)
                      .join(' · ')}`
                  : 'Primer nodo temático de esta línea narrativa.'}
              </p>
            </div>

            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5">
              <p className="text-xs text-zinc-400">6. Posible influencia en el Homúnculo</p>
              <p className="text-zinc-200 text-xs leading-relaxed">
                {pendingAnalysis.analysis.evolutionHypothesis}
              </p>
            </div>
          </div>

          {pendingAnalysis.analysis.aiKnowledgeCode && (
            <div className="bg-[#07080C] border border-[#D4AF37]/35 rounded-xl p-4 space-y-1.5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37]">
                Código de conocimiento IA (única huella conservada tras la papelera)
              </p>
              <p className="font-mono text-xs text-zinc-200 leading-relaxed break-words">
                {pendingAnalysis.analysis.aiKnowledgeCode}
              </p>
            </div>
          )}

          <div className="bg-[#07080C] border border-[#38BDF8]/25 rounded-xl p-4 space-y-2">
            <p className="text-xs text-[#38BDF8] font-medium">Pregunta de seguimiento reflexiva</p>
            <p className="font-serif text-lg text-[#F6F4EF]">
              «{pendingAnalysis.analysis.followUpQuestion}»
            </p>
            <p className="text-xs text-zinc-400">
              Al confirmar, las fotos, video, audio y palabras originales se eliminarán de la papelera y solo permanecerá este código analítico para tu Homúnculo.
            </p>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/25 rounded-xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          {pendingAnalysis.videoObservableSummary && (
            <div className="bg-[#0B0D14] border border-white/8 rounded-xl p-4 space-y-1.5 text-xs">
              <p className="text-zinc-400">Lectura visual del video breve (se eliminará al entregar)</p>
              <p className="text-zinc-200 leading-relaxed">
                {pendingAnalysis.videoObservableSummary}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPendingAnalysis(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-white/12 text-xs font-medium text-zinc-300 hover:text-white"
            >
              {privateSession ? 'Finalizar sesión privada' : 'Cancelar'}
            </button>

            {!privateSession && (
              <button
                type="button"
                onClick={handleApprove}
                disabled={saving || isResting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07080C] text-xs font-semibold hover:bg-[#E5C158] flex items-center gap-2 disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{saving ? 'Eliminando y nutriendo...' : 'Eliminar en papelera y alimentar'}</span>
              </button>
            )}
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
