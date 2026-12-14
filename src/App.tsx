import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Feather,
  GitBranch,
  LogOut,
  MessageCircle,
  Orbit,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  deleteLocalAccount,
  getCurrentLocalSession,
  listLocalAccountUsernames,
  loginLocalUser,
  logoutLocalUser,
  registerLocalUser,
} from './services/localAuthService';
import {
  adoptBioFormRecord,
  applyFacialShiftToCreature,
  applyInfiniteAdaptationRecord,
  approveAndSaveExperience,
  birthNaturalOffspring,
  completeSupervisorTaskRecord,
  createHomunculusSeed,
  deleteExperienceRecord,
  dismissReproductionPromptRecord,
  engagePredatorCombatRecord,
  ensureUserProfile,
  eraseAllUserData,
  feedTrashItemDirectlyRecord,
  forgeDefenseSystemRecord,
  installQuantumModuleRecord,
  loadAccessLogs,
  loadNotifications,
  loadUserWorkspace,
  markNotificationRead,
  persistConversationTurn,
  persistSupervisorAuditTasks,
  persistWorldNode,
  recordDangerousCreatureEvasionRecord,
  renameCreatureRecord,
  saveEcosystemStateRecord,
  syncCircadianAndSkillsRecord,
  syncMetabolicCycleRecord,
  toggleCreatureMuteRecord,
  unlockEligibleSkillRecord,
  updateCreatureExpectationsRecord,
  updateExperienceRecord,
  updateUserPlanTier,
  updateUserSettings,
  upgradeCreatureSkillRecord,
} from './services/localDbService';
import {
  autonomousWorldStepApi,
  ecosystemSupervisorStepApi,
  forgeInfiniteAdaptationApi,
  metabolicReactionApi,
  supervisorReviewApi,
} from './services/apiClient';
import { createInitialEcosystemState, stepEcosystemSupervisorCycle } from './engine/ecosystemEngine';
import {
  createInitialAttributes,
  createInitialExpectations,
  createInitialLevelProgress,
  createInitialSkillRanks,
  evaluateCircadianCycle,
  evaluateMetabolicCycle,
  findSpeciesById,
  MAX_ACTIVE_SESSION_SECONDS,
  pickNextPreferredSpecies,
  resolveBioFormFromQuery,
  type QuantumModuleDef,
} from './engine/evolutionEngine';
import { GenesisExperience } from './components/GenesisExperience';
import { HomunculusView } from './components/HomunculusView';
import { MemoryView } from './components/MemoryView';
import { ExperiencesView } from './components/ExperiencesView';
import { EvolutionView } from './components/EvolutionView';
import { ConversationView } from './components/ConversationView';
import { PrivacySettingsModal } from './components/PrivacySettingsModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { MacSonsFooter } from './components/MacSonsFooter';
import type {
  AccessLog,
  AmbientObservationContext,
  BioFormBlueprint,
  ConversationMessage,
  ConversationMode,
  DefenseSystemKind,
  EcosystemSupervisorState,
  EvolutionSnapshot,
  ExpectationFocus,
  Experience,
  ExperienceAIAnalysis,
  ExperienceCategory,
  HomunculusCreature,
  LocalAuthSession,
  NotificationItem,
  OffspringEntity,
  PlanTier,
  RecycledWasteEntry,
  RecycledWasteSource,
  SilentBiologicalMutationDelta,
  SupervisorTask,
  TraitKey,
  UserProfile,
  WorldStructureNode,
} from './types/homunculus';

type TabId = 'homunculus' | 'memory' | 'experiences' | 'evolution' | 'converse';

const NAV_ITEMS: Array<{ id: TabId; label: string; mobileLabel: string; icon: typeof Orbit }> = [
  { id: 'homunculus', label: 'MI HOMÚNCULO', mobileLabel: 'HOMÚNCULO', icon: Orbit },
  { id: 'memory', label: 'MEMORIA', mobileLabel: 'MEMORIA', icon: BookOpen },
  { id: 'experiences', label: 'PAPELERA / ALIMENTO', mobileLabel: 'ALIMENTAR', icon: Feather },
  { id: 'evolution', label: 'EVOLUCIÓN', mobileLabel: 'EVOLUCIÓN', icon: GitBranch },
  { id: 'converse', label: 'CONVERSAR', mobileLabel: 'CONVERSAR', icon: MessageCircle },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<LocalAuthSession | null>(null);
  const [existingUsernames, setExistingUsernames] = useState<string[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reactionBanner, setReactionBanner] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [creature, setCreature] = useState<HomunculusCreature | null>(null);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [recycledItems, setRecycledItems] = useState<RecycledWasteEntry[]>([]);
  const [snapshots, setSnapshots] = useState<EvolutionSnapshot[]>([]);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [worldNodes, setWorldNodes] = useState<WorldStructureNode[]>([]);
  const [offspring, setOffspring] = useState<OffspringEntity[]>([]);
  const [supervisorTasks, setSupervisorTasks] = useState<SupervisorTask[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [ecosystem, setEcosystem] = useState<EcosystemSupervisorState>(createInitialEcosystemState);

  const [activeTab, setActiveTab] = useState<TabId>('homunculus');
  const [inLimbo, setInLimbo] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [triggerProactiveOnOpen, setTriggerProactiveOnOpen] = useState(false);

  const [circadianNowMs, setCircadianNowMs] = useState(() => Date.now());
  const [localSessionOffsetSec, setLocalSessionOffsetSec] = useState(0);
  const [worldActionLoading, setWorldActionLoading] = useState(false);
  const [supervisorLoading, setSupervisorLoading] = useState(false);
  const [reproLoading, setReproLoading] = useState(false);
  const [ecosystemLoading, setEcosystemLoading] = useState(false);
  const [autonomousFreeWill, setAutonomousFreeWill] = useState(true);
  const [ambientObservation, setAmbientObservation] = useState<AmbientObservationContext | undefined>(
    undefined
  );

  const unsyncedSecondsRef = useRef(0);
  const syncingRef = useRef(false);
  const metabolicSyncingRef = useRef(false);
  const supervisorBusyRef = useRef(false);
  const worldBusyRef = useRef(false);
  const morphingRef = useRef(false);
  const lastAutoMorphAttemptRef = useRef(0);
  const bannerTimeoutRef = useRef<number | null>(null);
  const customBioFormsRef = useRef<Map<string, BioFormBlueprint>>(new Map());

  const creatureRef = useRef<HomunculusCreature | null>(null);
  const snapshotsCountRef = useRef(0);
  const worldNodesRef = useRef<WorldStructureNode[]>([]);
  const offspringRef = useRef<OffspringEntity[]>([]);
  const tasksRef = useRef<SupervisorTask[]>([]);
  const experiencesRef = useRef<Experience[]>([]);

  useEffect(() => {
    creatureRef.current = creature;
  }, [creature]);

  useEffect(() => {
    snapshotsCountRef.current = snapshots.length;
  }, [snapshots.length]);

  useEffect(() => {
    worldNodesRef.current = worldNodes;
  }, [worldNodes]);

  useEffect(() => {
    offspringRef.current = offspring;
  }, [offspring]);

  useEffect(() => {
    tasksRef.current = supervisorTasks;
  }, [supervisorTasks]);

  useEffect(() => {
    experiencesRef.current = experiences;
  }, [experiences]);

  useEffect(() => {
    return () => {
      if (bannerTimeoutRef.current !== null) {
        clearTimeout(bannerTimeoutRef.current);
      }
    };
  }, []);

  const showReactionBanner = useCallback((msg: string) => {
    setReactionBanner(msg);
    if (bannerTimeoutRef.current !== null) {
      clearTimeout(bannerTimeoutRef.current);
    }
    bannerTimeoutRef.current = window.setTimeout(() => {
      setReactionBanner(null);
      bannerTimeoutRef.current = null;
    }, 8500);
  }, []);

  const refreshKnownUsernames = useCallback(async () => {
    try {
      const list = await listLocalAccountUsernames();
      setExistingUsernames(list);
    } catch {
      // Ignore storage enumeration failure
    }
  }, []);

  const runSupervisorAuditFor = useCallback(
    async (
      uid: string,
      targetCreature: HomunculusCreature,
      nodesCount: number,
      childrenCount: number,
      currentTasks: SupervisorTask[]
    ) => {
      if (supervisorBusyRef.current) return;
      supervisorBusyRef.current = true;
      setSupervisorLoading(true);
      try {
        const pending = currentTasks.filter((t) => t.status === 'pending');
        const audit = await supervisorReviewApi({
          creatureName: targetCreature.name || targetCreature.seedCode,
          seedCode: targetCreature.seedCode,
          stage: targetCreature.stage,
          maturityLevel: targetCreature.maturityLevel ?? 1,
          activeMinutes: Math.floor((targetCreature.activeSecondsTotal ?? 0) / 60),
          quantumModules: targetCreature.quantumModules || [],
          skills: targetCreature.skills || [],
          worldNodesCount: nodesCount,
          offspringCount: childrenCount,
          pendingTasks: pending.map((t) => ({ title: t.title, category: t.category })),
        });
        if (audit.tasks.length > 0) {
          const added = await persistSupervisorAuditTasks(uid, audit);
          setSupervisorTasks((prev) => [...added, ...prev].slice(0, 25));
        }
      } catch {
        // Non-blocking periodic audit
      } finally {
        supervisorBusyRef.current = false;
        setSupervisorLoading(false);
      }
    },
    []
  );

  const executeMetabolicCycleIfDue = useCallback(
    async (uid: string, targetCreature: HomunculusCreature, nowMs = Date.now()) => {
      if (metabolicSyncingRef.current) return;
      const ranks = targetCreature.skillRanks ?? createInitialSkillRanks(targetCreature.skills);
      const check = evaluateMetabolicCycle(
        targetCreature.metabolicCycle,
        nowMs,
        ranks.homeostasis_tricentenaria ?? 0
      );
      if (check.triggeredCount <= 0) return;

      metabolicSyncingRef.current = true;
      try {
        const attrs = targetCreature.attributes ?? createInitialAttributes();
        const prog = targetCreature.levelProgress ?? createInitialLevelProgress();
        const expectations = targetCreature.expectations ?? createInitialExpectations();

        let aiReactionText: string | undefined;
        try {
          const res = await metabolicReactionApi({
            trigger: 'cycle_30m',
            creatureName: targetCreature.name || targetCreature.seedCode,
            level: prog.level,
            stage: targetCreature.stage,
            expectations: expectations.focuses,
            attributes: attrs,
            cyclesCompleted: check.nextCycle.cyclesCompleted,
            emotionalValence: targetCreature.dna.morphology.emotionalValence,
          });
          aiReactionText = `${res.reaction} (${res.digestNote})`;
        } catch {
          // Use deterministic reaction text inside syncMetabolicCycleRecord
        }

        const synced = await syncMetabolicCycleRecord(uid, targetCreature, {
          nowMs,
          reactionText: aiReactionText,
        });

        setCreature(synced.updatedCreature);
        const [logs, notifs] = await Promise.all([
          loadAccessLogs(uid),
          loadNotifications(uid),
        ]);
        setAccessLogs(logs);
        setNotifications(notifs);
        showReactionBanner(
          synced.updatedCreature.metabolicCycle?.lastReaction ||
            'Ciclo automático de 30 minutos completado.'
        );
      } catch {
        // Retry cleanly on next interval
      } finally {
        metabolicSyncingRef.current = false;
      }
    },
    [showReactionBanner]
  );

  const hydrateUserSpace = useCallback(
    async (activeSession: LocalAuthSession) => {
      setDataLoading(true);
      setErrorMsg(null);
      try {
        await ensureUserProfile(
          activeSession.uid,
          activeSession.displayName,
          activeSession.username
        );
        const ws = await loadUserWorkspace(activeSession.uid, {
          username: activeSession.username,
          displayName: activeSession.displayName,
        });

        setProfile(ws.profile);
        setCreature(ws.creature);
        setExperiences(ws.experiences);
        setRecycledItems(ws.recycledItems);
        setSnapshots(ws.snapshots);
        setMessages(ws.messages);
        setWorldNodes(ws.worldNodes);
        setOffspring(ws.offspring);
        setSupervisorTasks(ws.supervisorTasks);
        setAccessLogs(ws.accessLogs);
        setNotifications(ws.notifications);
        setEcosystem(ws.ecosystemState || createInitialEcosystemState());
        unsyncedSecondsRef.current = 0;
        setLocalSessionOffsetSec(0);

        let activeCreature = ws.creature;
        if (activeCreature) {
          let alreadyPinnedRaptor = false;
          try {
            alreadyPinnedRaptor = localStorage.getItem('homunculus_pinned_velociraptor_v1') === '1';
          } catch {
            alreadyPinnedRaptor = false;
          }
          if (!alreadyPinnedRaptor) {
            const raptorForm = findSpeciesById('velociraptor_mongoliensis');
            if (raptorForm && activeCreature.activeFormId !== raptorForm.id) {
              activeCreature = await adoptBioFormRecord(
                activeSession.uid,
                activeCreature,
                raptorForm,
                raptorForm.skillId,
                Date.now(),
                true
              );
              setCreature(activeCreature);
            }
            try {
              localStorage.setItem('homunculus_pinned_velociraptor_v1', '1');
            } catch {
              // Ignore private mode storage errors
            }
          }
        }

        if (activeCreature) {
          const nowMs = Date.now();
          await executeMetabolicCycleIfDue(activeSession.uid, activeCreature, nowMs);
          const cycle = evaluateCircadianCycle(activeCreature, nowMs);
          if (
            !cycle.isResting &&
            ws.supervisorTasks.filter((t) => t.status === 'pending').length === 0
          ) {
            void runSupervisorAuditFor(
              activeSession.uid,
              activeCreature,
              ws.worldNodes.length,
              ws.offspring.length,
              ws.supervisorTasks
            );
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Error cargando tus datos locales.');
      } finally {
        setDataLoading(false);
      }
    },
    [executeMetabolicCycleIfDue, runSupervisorAuditFor]
  );

  const clearWorkspaceState = useCallback(() => {
    setSession(null);
    setErrorMsg(null);
    setReactionBanner(null);
    setProfile(null);
    setCreature(null);
    setExperiences([]);
    setRecycledItems([]);
    setSnapshots([]);
    setMessages([]);
    setWorldNodes([]);
    setOffspring([]);
    setSupervisorTasks([]);
    setAccessLogs([]);
    setNotifications([]);
    setInLimbo(false);
    unsyncedSecondsRef.current = 0;
    setLocalSessionOffsetSec(0);
  }, []);

  // Bootstrap local device authentication session on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refreshKnownUsernames();
        const existing = await getCurrentLocalSession();
        if (cancelled) return;
        setSession(existing);
        setAuthReady(true);
        if (existing) {
          await hydrateUserSpace(existing);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthReady(true);
          setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar la sesión local.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateUserSpace, refreshKnownUsernames]);

  // Circadian 1h active / 3h rest tracker + 30-min persistent metabolic cycle checker
  useEffect(() => {
    if (!session || !creature) return;
    const uid = session.uid;

    const flushCircadian = async (deltaSec: number) => {
      const current = creatureRef.current;
      if (!current || syncingRef.current) return;
      syncingRef.current = true;
      try {
        const now = Date.now();
        const prevSkillsCount = (current.skills || []).length;
        const wasResting = Number(current.restingUntil || 0) > now;
        const updated = await syncCircadianAndSkillsRecord(uid, current, deltaSec, now);
        const nowResting = Number(updated.restingUntil || 0) > now;
        unsyncedSecondsRef.current = 0;
        setLocalSessionOffsetSec(0);
        setCreature((prev) =>
          prev
            ? {
                ...prev,
                activeSecondsTotal: updated.activeSecondsTotal,
                sessionActiveSeconds: updated.sessionActiveSeconds,
                sessionWindowStart: updated.sessionWindowStart,
                restingUntil: updated.restingUntil,
                skills: updated.skills,
                skillCooldownUntil: updated.skillCooldownUntil,
                maturityLevel: updated.maturityLevel,
              }
            : updated
        );
        if ((updated.skills || []).length > prevSkillsCount || (!wasResting && nowResting)) {
          const notifs = await loadNotifications(uid);
          setNotifications(notifs);
        }
      } catch {
        // Retry on next cycle
      } finally {
        syncingRef.current = false;
      }
    };

    const tickTimer = window.setInterval(() => {
      const now = Date.now();
      setCircadianNowMs(now);
      const current = creatureRef.current;
      if (!current) return;

      const restingUntil = Number(current.restingUntil || 0);
      if (restingUntil > 0 && now >= restingUntil) {
        void flushCircadian(0);
        return;
      }
      if (restingUntil > now) {
        return;
      }

      unsyncedSecondsRef.current += 1;
      setLocalSessionOffsetSec(unsyncedSecondsRef.current);

      const formExpiresAt = Number(current.activeFormExpiresAt || 0);
      const shouldExpireShift = Boolean(current.activeFormId && formExpiresAt > 0 && now >= formExpiresAt);
      const shouldInitialMorph = Boolean(!current.activeFormId && unsyncedSecondsRef.current >= 15);
      if (
        (shouldExpireShift || shouldInitialMorph) &&
        !morphingRef.current &&
        !syncingRef.current &&
        now - lastAutoMorphAttemptRef.current >= 10_000
      ) {
        lastAutoMorphAttemptRef.current = now;
        morphingRef.current = true;
        const nextForm = pickNextPreferredSpecies(current.activeFormId, true);
        customBioFormsRef.current.set(nextForm.id, nextForm);
        adoptBioFormRecord(uid, current, nextForm, nextForm.skillId, now, true)
          .then((updated) => {
            setCreature((prev) =>
              prev
                ? {
                    ...prev,
                    activeFormId: updated.activeFormId,
                    activeFormName: updated.activeFormName,
                    activeFormEra: updated.activeFormEra,
                    activeFormCategory: updated.activeFormCategory,
                    activeFormBodyPlan: updated.activeFormBodyPlan,
                    activeFormExpiresAt: updated.activeFormExpiresAt,
                    formMutationCount: updated.formMutationCount,
                    skills: updated.skills,
                  }
                : updated
            );
          })
          .catch(() => {
            // Non-blocking auto-shift retry on next cycle
          })
          .finally(() => {
            morphingRef.current = false;
          });
      }

      const projectedSession = (current.sessionActiveSeconds ?? 0) + unsyncedSecondsRef.current;
      if (unsyncedSecondsRef.current >= 60 || projectedSession >= MAX_ACTIVE_SESSION_SECONDS) {
        void flushCircadian(unsyncedSecondsRef.current);
      }
    }, 1000);

    // Check 30-minute persistent metabolic cycle every 15 seconds
    const metabolicTimer = window.setInterval(() => {
      const current = creatureRef.current;
      if (!current) return;
      void executeMetabolicCycleIfDue(uid, current, Date.now());
    }, 15_000);

    // Periodic Supervisor Control AI oversight every 10 active minutes
    const supervisorTimer = window.setInterval(() => {
      const current = creatureRef.current;
      if (!current) return;
      const cycle = evaluateCircadianCycle(current, Date.now());
      const pendingCount = tasksRef.current.filter((t) => t.status === 'pending').length;
      if (!cycle.isResting && pendingCount < 2) {
        void runSupervisorAuditFor(
          uid,
          current,
          worldNodesRef.current.length,
          offspringRef.current.length,
          tasksRef.current
        );
      }
    }, 10 * 60 * 1000);

    // Autonomous Free-Will World-Shaping timer (every 4.5 active min, respects free-tier quota & rest)
    const freeWillWorldTimer = window.setInterval(() => {
      if (!autonomousFreeWill || worldBusyRef.current) return;
      const current = creatureRef.current;
      if (!current) return;
      const cycle = evaluateCircadianCycle(current, Date.now());
      if (cycle.isResting || worldNodesRef.current.length >= 24) return;
      worldBusyRef.current = true;
      setWorldActionLoading(true);
      autonomousWorldStepApi({
        creatureName: current.name || current.seedCode,
        seedCode: current.seedCode,
        stage: current.stage,
        maturityLevel: current.maturityLevel ?? 1,
        dna: current.dna,
        skills: current.skills || [],
        existingWorldNodes: worldNodesRef.current.slice(0, 12).map((n) => ({
          title: n.title,
          kind: n.kind,
          primaryHex: n.primaryHex,
          posX: n.posX,
          posZ: n.posZ,
        })),
        offspringCount: offspringRef.current.length,
        recentMemories: experiencesRef.current.slice(0, 4).map((e) => e.title),
      })
        .then(async (creation) => {
          const node = await persistWorldNode(uid, creation, 'homunculus');
          const nextTint = creation.worldTintHex || node.primaryHex;
          setWorldNodes((prev) => [node, ...prev]);
          setCreature((prev) =>
            prev
              ? {
                  ...prev,
                  dna: {
                    ...prev.dna,
                    morphology: {
                      ...prev.dna.morphology,
                      worldTintHex: nextTint,
                    },
                  },
                }
              : prev
          );
          showReactionBanner(
            `${current.name || 'Tu Homúnculo'} moldeó su mundo por libre albedrío: "${node.title}".`
          );
        })
        .catch(() => {
          // Non-blocking autonomous shaping
        })
        .finally(() => {
          worldBusyRef.current = false;
          setWorldActionLoading(false);
        });
    }, 270_000);

    return () => {
      clearInterval(tickTimer);
      clearInterval(metabolicTimer);
      clearInterval(supervisorTimer);
      clearInterval(freeWillWorldTimer);
    };
  }, [session?.uid, Boolean(creature), autonomousFreeWill, executeMetabolicCycleIfDue, runSupervisorAuditFor, showReactionBanner]);

  const liveCreature = useMemo<HomunculusCreature | null>(() => {
    if (!creature) return null;
    if ((creature.restingUntil ?? 0) > circadianNowMs) return creature;
    return {
      ...creature,
      activeSecondsTotal: (creature.activeSecondsTotal ?? 0) + localSessionOffsetSec,
      sessionActiveSeconds: Math.min(
        MAX_ACTIVE_SESSION_SECONDS,
        (creature.sessionActiveSeconds ?? 0) + localSessionOffsetSec
      ),
    };
  }, [creature, circadianNowMs, localSessionOffsetSec]);

  const circadianState = useMemo(() => {
    if (!liveCreature) {
      return {
        isResting: false,
        restRemainingMs: 0,
        sessionActiveSeconds: 0,
        remainingActiveSeconds: MAX_ACTIVE_SESSION_SECONDS,
      };
    }
    return evaluateCircadianCycle(liveCreature, circadianNowMs);
  }, [liveCreature, circadianNowMs]);

  const activeBioForm = useMemo<BioFormBlueprint | null>(() => {
    const formId = liveCreature?.activeFormId;
    if (!formId || formId === 'homunculus_base') return null;
    const fromCatalog = findSpeciesById(formId);
    if (fromCatalog) return fromCatalog;
    const fromCache = customBioFormsRef.current.get(formId);
    if (fromCache) return fromCache;
    const reconstructed = resolveBioFormFromQuery(liveCreature.activeFormName || formId);
    return {
      ...reconstructed,
      id: formId,
      commonName: liveCreature.activeFormName || reconstructed.commonName,
      era: liveCreature.activeFormEra || reconstructed.era,
      category: liveCreature.activeFormCategory || reconstructed.category,
      bodyPlan: liveCreature.activeFormBodyPlan || reconstructed.bodyPlan,
    };
  }, [
    liveCreature?.activeFormId,
    liveCreature?.activeFormName,
    liveCreature?.activeFormEra,
    liveCreature?.activeFormCategory,
    liveCreature?.activeFormBodyPlan,
  ]);

  const formInstability = useMemo(() => {
    const expiresAt = Number(liveCreature?.activeFormExpiresAt || 0);
    if (!activeBioForm || !expiresAt) return 0;
    const rem = expiresAt - circadianNowMs;
    if (rem <= 0) return 1;
    if (rem < 15_000) return Math.min(1, Math.max(0, (15_000 - rem) / 15_000));
    return 0;
  }, [activeBioForm, liveCreature?.activeFormExpiresAt, circadianNowMs]);

  const handleRegisterLocal = async (data: {
    username: string;
    displayName: string;
    password: string;
  }) => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const nextSession = await registerLocalUser(data);
      setSession(nextSession);
      await refreshKnownUsernames();
      await hydrateUserSpace(nextSession);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la cuenta local.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginLocal = async (data: { username: string; password: string }) => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const nextSession = await loginLocalUser(data);
      setSession(nextSession);
      await hydrateUserSpace(nextSession);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Usuario o contraseña incorrectos.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logoutLocalUser();
    clearWorkspaceState();
    await refreshKnownUsernames();
  };

  const handleCreateSeed = async (
    initialMemory: string,
    expectations: { focuses: ExpectationFocus[]; customIntent: string }
  ) => {
    if (!session) return;
    setErrorMsg(null);
    try {
      const { creature: created, initialSnapshot } = await createHomunculusSeed(
        session.uid,
        profile?.displayName || session.displayName,
        initialMemory,
        session.username,
        expectations
      );
      setCreature(created);
      setSnapshots([initialSnapshot]);
      setRecycledItems([]);
      setWorldNodes([]);
      setOffspring([]);
      setSupervisorTasks([]);
      const [logs, notifs] = await Promise.all([
        loadAccessLogs(session.uid),
        loadNotifications(session.uid),
      ]);
      setAccessLogs(logs);
      setNotifications(notifs);
      setActiveTab('homunculus');
      void runSupervisorAuditFor(session.uid, created, 0, 0, []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo despertar la semilla.');
    }
  };

  const handleApproveExperience = async (payload: {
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
    photoCount?: number;
    hasVideo?: boolean;
    videoDurationSec?: number;
    videoObservableSummary?: string;
    disposeAsTrash?: boolean;
    aiAnalysis: ExperienceAIAnalysis;
  }) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const { experience, updatedCreature, newSnapshot, wasteEntry } = await approveAndSaveExperience(
      session.uid,
      activeCreature,
      payload,
      snapshots.length
    );
    setExperiences((prev) => [experience, ...prev]);
    if (wasteEntry) {
      setRecycledItems((prev) => [wasteEntry, ...prev]);
      showReactionBanner(
        `${updatedCreature.name || 'Homúnculo'} digirió "${experience.title}" (+${wasteEntry.xpGained} XP, +${wasteEntry.biomassGained} biomasa).`
      );
    }
    setCreature(updatedCreature);
    setSnapshots((prev) => [newSnapshot, ...prev]);
    const [logs, notifs] = await Promise.all([
      loadAccessLogs(session.uid),
      loadNotifications(session.uid),
    ]);
    setAccessLogs(logs);
    setNotifications(notifs);
    setActiveTab('homunculus');
  };

  const handleFeedTrashDirectly = async (payload: {
    sourceType: RecycledWasteSource;
    title: string;
    content: string;
    category?: ExperienceCategory | 'trash_fragment';
    importance?: number;
    hasMedia?: boolean;
  }) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;

    let aiSummaryOverride: string | undefined;
    try {
      const rx = await metabolicReactionApi({
        trigger: 'recycling',
        creatureName: activeCreature.name || activeCreature.seedCode,
        level: activeCreature.levelProgress?.level ?? 1,
        stage: activeCreature.stage,
        expectations: activeCreature.expectations?.focuses || ['agudeza', 'percepcion'],
        attributes: activeCreature.attributes ?? createInitialAttributes(),
        itemTitle: payload.title,
        itemContent: payload.content,
        emotionalValence: activeCreature.dna.morphology.emotionalValence,
      });
      aiSummaryOverride = `${rx.reaction} (${rx.digestNote})`;
    } catch {
      // Fall back to deterministic mutation summary inside feedTrashItemDirectlyRecord
    }

    const res = await feedTrashItemDirectlyRecord(
      session.uid,
      activeCreature,
      { ...payload, aiSummaryOverride },
      snapshotsCountRef.current
    );
    creatureRef.current = res.updatedCreature;
    snapshotsCountRef.current += 1;
    setCreature(res.updatedCreature);
    setRecycledItems((prev) => [res.wasteEntry, ...prev]);
    setSnapshots((prev) => [res.newSnapshot, ...prev]);
    const [logs, notifs] = await Promise.all([
      loadAccessLogs(session.uid),
      loadNotifications(session.uid),
    ]);
    setAccessLogs(logs);
    setNotifications(notifs);
    showReactionBanner(aiSummaryOverride || res.mutationSummary);
  };

  const handleUpdateExperience = async (
    expId: string,
    updates: Pick<
      Experience,
      'title' | 'narrative' | 'context' | 'howItChangedMe' | 'approximateDate' | 'importance'
    >
  ) => {
    if (!session) return;
    await updateExperienceRecord(session.uid, expId, updates);
    setExperiences((prev) => prev.map((e) => (e.id === expId ? { ...e, ...updates } : e)));
  };

  const handleDeleteExperience = async (exp: Experience) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;

    let aiSummaryOverride: string | undefined;
    try {
      const rx = await metabolicReactionApi({
        trigger: 'recycling',
        creatureName: activeCreature.name || activeCreature.seedCode,
        level: activeCreature.levelProgress?.level ?? 1,
        stage: activeCreature.stage,
        expectations: activeCreature.expectations?.focuses || ['agudeza', 'percepcion'],
        attributes: activeCreature.attributes ?? createInitialAttributes(),
        itemTitle: exp.title,
        itemContent: exp.narrative,
        emotionalValence: activeCreature.dna.morphology.emotionalValence,
      });
      aiSummaryOverride = `${rx.reaction} (${rx.digestNote})`;
    } catch {
      // Fall back safely to local mutation summary
    }

    const res = await deleteExperienceRecord(
      session.uid,
      activeCreature,
      exp,
      snapshots.length,
      aiSummaryOverride
    );
    setExperiences((prev) => prev.filter((e) => e.id !== exp.id));
    setRecycledItems((prev) => [res.wasteEntry, ...prev]);
    setSnapshots((prev) => [res.newSnapshot, ...prev]);
    setCreature(res.updatedCreature);
    const [logs, notifs] = await Promise.all([
      loadAccessLogs(session.uid),
      loadNotifications(session.uid),
    ]);
    setAccessLogs(logs);
    setNotifications(notifs);
    showReactionBanner(aiSummaryOverride || res.mutationSummary);
  };

  const handlePersistTurn = async (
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
  ) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const { userMsg, aiMsg, updatedCreature } = await persistConversationTurn(
      session.uid,
      activeCreature,
      {
        mode,
        userContent: userText,
        aiContent: replyData.reply,
        evidenceRefs: replyData.evidenceUsed,
        interpretations: replyData.interpretations,
        uncertainties: replyData.uncertainties,
        subtleTraitInfluence: replyData.subtleTraitInfluence,
        silentBiologicalShift: replyData.silentBiologicalShift,
      }
    );
    setMessages((prev) => [...prev, userMsg, aiMsg].slice(-120));
    setCreature(updatedCreature);
  };

  const handleApplyFacialShift = async (
    shift: Partial<Record<TraitKey, number>>,
    summary = 'Observación facial asimilada'
  ) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await applyFacialShiftToCreature(session.uid, activeCreature, shift, summary);
    setCreature(updated);
  };

  const handleRenameCreature = async (newName: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await renameCreatureRecord(session.uid, activeCreature, newName);
    setCreature(updated);
  };

  const handleUpdateExpectations = async (focuses: ExpectationFocus[], customIntent: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await updateCreatureExpectationsRecord(
      session.uid,
      activeCreature,
      focuses,
      customIntent
    );
    setCreature(updated);
    const logs = await loadAccessLogs(session.uid);
    setAccessLogs(logs);
  };

  const handleToggleMute = async (updates: { isMuted?: boolean; autoMuteEnabled?: boolean }) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await toggleCreatureMuteRecord(session.uid, activeCreature, updates);
    setCreature(updated);
  };

  const handleUpgradeSkill = async (skillId: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const { updatedCreature, summary } = await upgradeCreatureSkillRecord(
      session.uid,
      activeCreature,
      skillId
    );
    setCreature(updatedCreature);
    const logs = await loadAccessLogs(session.uid);
    setAccessLogs(logs);
    showReactionBanner(summary);
  };

  const handleInstallQuantumModule = async (mod: QuantumModuleDef) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await installQuantumModuleRecord(session.uid, activeCreature, mod);
    setCreature(updated);
    const logs = await loadAccessLogs(session.uid);
    setAccessLogs(logs);
  };

  const handleUnlockSkill = async (skillId: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await unlockEligibleSkillRecord(session.uid, activeCreature, skillId, Date.now());
    setCreature(updated);
    const [logs, notifs] = await Promise.all([
      loadAccessLogs(session.uid),
      loadNotifications(session.uid),
    ]);
    setAccessLogs(logs);
    setNotifications(notifs);
  };

  const handleAdoptBioForm = async (form: BioFormBlueprint, unlockSkillId?: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature || morphingRef.current) return;
    morphingRef.current = true;
    customBioFormsRef.current.set(form.id, form);
    try {
      const updated = await adoptBioFormRecord(
        session.uid,
        activeCreature,
        form,
        unlockSkillId,
        Date.now()
      );
      setCreature(updated);
      const logs = await loadAccessLogs(session.uid);
      setAccessLogs(logs);
    } finally {
      morphingRef.current = false;
    }
  };

  const handleAutonomousWorldStep = useCallback(async (wishHint?: string) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature || worldBusyRef.current) return;
    worldBusyRef.current = true;
    setWorldActionLoading(true);
    try {
      const creation = await autonomousWorldStepApi({
        creatureName: activeCreature.name || activeCreature.seedCode,
        seedCode: activeCreature.seedCode,
        stage: activeCreature.stage,
        maturityLevel: activeCreature.maturityLevel ?? 1,
        dna: activeCreature.dna,
        skills: activeCreature.skills || [],
        existingWorldNodes: worldNodesRef.current.slice(0, 12).map((n) => ({
          title: n.title,
          kind: n.kind,
          primaryHex: n.primaryHex,
          posX: n.posX,
          posZ: n.posZ,
        })),
        offspringCount: offspringRef.current.length,
        wishHint,
        recentMemories: experiencesRef.current.slice(0, 4).map((e) => e.title),
      });
      const node = await persistWorldNode(session.uid, creation, 'homunculus');
      const nextTint = creation.worldTintHex || node.primaryHex;
      setWorldNodes((prev) => [node, ...prev]);
      setCreature((prev) =>
        prev
          ? {
              ...prev,
              dna: {
                ...prev.dna,
                morphology: {
                  ...prev.dna.morphology,
                  worldTintHex: nextTint,
                },
              },
            }
          : prev
      );
      showReactionBanner(
        `${activeCreature.name || 'Tu Homúnculo'} moldeó su hábitat: "${node.title}" (${node.primaryHex}).`
      );
    } finally {
      worldBusyRef.current = false;
      setWorldActionLoading(false);
    }
  }, [creature, session, showReactionBanner]);

  const handleRunSupervisorReview = async () => {
    if (!session || !creature) return;
    await runSupervisorAuditFor(
      session.uid,
      liveCreature || creature,
      worldNodes.length,
      offspring.length,
      supervisorTasks
    );
  };

  const handleCompleteTask = async (task: SupervisorTask) => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await completeSupervisorTaskRecord(session.uid, activeCreature, task);
    setCreature(updated);
    setSupervisorTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, status: 'completed', completedAt: new Date().toISOString() } : t
      )
    );
  };

  const handleBirthOffspring = async () => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature || reproLoading) return;
    setReproLoading(true);
    try {
      const { child, updatedCreature } = await birthNaturalOffspring(
        session.uid,
        liveCreature || activeCreature,
        offspring.length
      );
      setOffspring((prev) => [child, ...prev]);
      setCreature(updatedCreature);
      const [logs, notifs] = await Promise.all([
        loadAccessLogs(session.uid),
        loadNotifications(session.uid),
      ]);
      setAccessLogs(logs);
      setNotifications(notifs);
    } finally {
      setReproLoading(false);
    }
  };

  const handleRunEcosystemSupervisorCycle = async () => {
    if (!session || !creature) return;
    setEcosystemLoading(true);
    try {
      const memoryTitles = [
        ...experiences.slice(0, 4).map((e) => e.title),
        ...recycledItems.slice(0, 3).map((r) => r.title),
      ];
      let directive = '';
      let adjustedTension = ecosystem.globalTension;
      try {
        const res = await ecosystemSupervisorStepApi({
          creatureName: creature.name || 'Homúnculo',
          stage: creature.stage,
          maturityLevel: creature.maturityLevel || 1,
          biomass: creature.levelProgress?.biomass || 20,
          globalTension: ecosystem.globalTension,
          communities: ecosystem.communities.map((c) => ({
            name: c.name,
            kind: c.kind,
            resonanceLevel: c.resonanceLevel,
          })),
          consciousEntities: ecosystem.consciousEntities.map((e) => ({
            name: e.name,
            kind: e.kind,
            behaviorState: e.behaviorState,
          })),
          dangerousCreatures: ecosystem.dangerousCreatures.map((d) => ({
            name: d.name,
            threatKind: d.threatKind,
            threatLevel: d.threatLevel,
            weaknessConcept: d.weaknessConcept,
            isEvaded: d.isEvaded,
          })),
          recentMemoryTitles: memoryTitles,
        });
        directive = res.supervisorDirective;
        adjustedTension = res.adjustedTension;
      } catch {
        // Local fallback
      }

      const nextState = stepEcosystemSupervisorCycle(ecosystem, creature, experiences, recycledItems);
      if (directive) {
        nextState.supervisorDirective = directive;
        nextState.globalTension = adjustedTension;
      }
      const saved = await saveEcosystemStateRecord(session.uid, nextState);
      setEcosystem(saved);
      showReactionBanner(nextState.supervisorDirective);
    } catch (err) {
      showReactionBanner(err instanceof Error ? err.message : 'Error al calibrar el ecosistema.');
    } finally {
      setEcosystemLoading(false);
    }
  };

  const handleEvadeDangerousCreature = async (payload: {
    dangerId: string;
    memoryTitle: string;
    lessonUsed: string;
    biomassReward: number;
    xpReward: number;
    traitBoost: TraitKey;
  }) => {
    if (!session) return;
    try {
      const res = await recordDangerousCreatureEvasionRecord(session.uid, payload);
      setCreature(res.creature);
      setEcosystem(res.ecosystem);
      showReactionBanner(
        `Evasión exitosa (+${payload.xpReward} XP, +${payload.biomassReward} Biomasa): "${payload.memoryTitle.slice(0, 35)}" protegió a la criatura.`
      );
    } catch (err) {
      showReactionBanner(err instanceof Error ? err.message : 'No se pudo registrar la evasión.');
    }
  };

  const handleForgeInfiniteAdaptation = async (forgedPayload?: any) => {
    if (!session || !creature) return;
    try {
      let forged = forgedPayload;
      if (!forged) {
        try {
          forged = await forgeInfiniteAdaptationApi({
            creature,
            activeDangerNames: (ecosystem.dangerousCreatures || []).map((d) => d.name),
            worldExpansionTier: ecosystem.worldExpansionTier || creature.worldExpansionTier || 1,
            includeDefenseSystem: true,
          });
        } catch {
          forged = {
            narrativeNote: 'Pulso evolutivo sintetizado para garantizar la supervivencia del espécimen.',
            skill: {
              id: `dyn-skill-${Date.now()}`,
              title: 'Adaptación Dinámica Local',
              description: 'Genera contramedidas automáticas ante fluctuaciones ambientales.',
              category: 'supervivencia',
              energyCost: 15,
              unlockedAt: new Date().toISOString(),
            },
          };
        }
      }
      const res = await applyInfiniteAdaptationRecord(session.uid, forged);
      setCreature(res.creature);
      setEcosystem(res.ecosystem);
      showReactionBanner(`Adaptación infinita adquirida: ${forged.narrativeNote || 'Sincronizado'}`);
    } catch (err) {
      showReactionBanner(err instanceof Error ? err.message : 'Error al forjar adaptación infinita.');
    }
  };

  const handleForgeDefenseSystem = async (preferredKind?: DefenseSystemKind, customTitle?: string) => {
    if (!session) return;
    try {
      const res = await forgeDefenseSystemRecord(session.uid, preferredKind, customTitle);
      setCreature(res.creature);
      setEcosystem(res.ecosystem);
      const defName = res.creature.defenseSystems?.[0]?.title || 'Sistema Defensivo';
      showReactionBanner(`Sistema de defensa desplegado: ${defName}`);
    } catch (err) {
      showReactionBanner(err instanceof Error ? err.message : 'Error al desplegar sistema de defensa.');
    }
  };

  const handleEngageCombat = async (dangerId: string) => {
    if (!session) return;
    try {
      const res = await engagePredatorCombatRecord(session.uid, dangerId);
      setCreature(res.creature);
      setEcosystem(res.ecosystem);
      showReactionBanner(`Combate táctico concluido: Victoria decisiva sobre la amenaza del ecosistema.`);
    } catch (err) {
      showReactionBanner(err instanceof Error ? err.message : 'Error al entablar combate táctico.');
    }
  };

  const handleDismissReproduction = async () => {
    const activeCreature = creatureRef.current || creature;
    if (!session || !activeCreature) return;
    const updated = await dismissReproductionPromptRecord(session.uid, activeCreature);
    setCreature(updated);
  };

  const handleUpdateSettings = async (updates: Partial<UserProfile>) => {
    if (!session || !profile) return;
    const updated = await updateUserSettings(session.uid, updates);
    setProfile(updated);
  };

  const handleUpdatePlan = async (planTier: PlanTier) => {
    if (!session || !profile) return;
    const updated = await updateUserPlanTier(session.uid, planTier);
    setProfile(updated);
  };

  const handleEraseAccount = async () => {
    if (!session) return;
    const { uid, username } = session;
    await eraseAllUserData(uid);
    await deleteLocalAccount(username);
    setPrivacyOpen(false);
    clearWorkspaceState();
    await refreshKnownUsernames();
  };

  if (!authReady || dataLoading) {
    return (
      <div className="min-h-[100dvh] bg-[#07080C] text-[#F1F0EE] flex flex-col items-center justify-center gap-4">
        <div
          className="w-4 h-4 rounded-full bg-[#38BDF8]"
          style={{ boxShadow: '0 0 24px 6px rgba(56,189,248,0.5)' }}
        />
        <p className="font-serif text-xl text-zinc-300">Despertando laboratorio local...</p>
      </div>
    );
  }

  if (!session || !liveCreature || !profile) {
    return (
      <GenesisExperience
        isAuthenticated={Boolean(session)}
        userName={profile?.displayName || session?.displayName || 'Explorador'}
        username={session?.username}
        existingUsernames={existingUsernames}
        authLoading={authLoading}
        onRegisterLocal={handleRegisterLocal}
        onLoginLocal={handleLoginLocal}
        onCreateSeed={handleCreateSeed}
        onSignOut={handleSignOut}
        errorMessage={errorMsg}
      />
    );
  }

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden bg-[#07080C] text-[#F1F0EE] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-6 bg-[#07090F]/96 border-b border-white/15 flex items-center justify-between gap-2 sm:gap-6">
        <button
          type="button"
          onClick={() => {
            setInLimbo(false);
            setActiveTab('homunculus');
          }}
          className="font-serif text-lg sm:text-xl font-semibold tracking-wider text-[#FFFFFF] whitespace-nowrap shrink-0 min-h-[40px] flex items-center"
        >
          HOMÚNCULO
        </button>

        <nav
          aria-label="Navegación principal escritorio"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-xs font-semibold tracking-wider text-[#CBD5E1]"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== 'homunculus') setInLimbo(false);
                setActiveTab(item.id);
              }}
              className={`min-h-[40px] px-1 transition-colors whitespace-nowrap shrink-0 border-b-2 flex items-center ${
                activeTab === item.id
                  ? 'text-[#F5D061] border-[#F5D061]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#131724] border border-white/20 text-xs font-semibold text-[#F1F5F9] hover:border-white/35 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Shield className="w-3.5 h-3.5 text-[#F5D061]" />
            <span>Privacidad{unreadNotifs > 0 ? ` (${unreadNotifs})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/20 text-[#CBD5E1] hover:text-white"
            aria-label="Cerrar sesión"
            title={`Cerrar sesión (@${profile.username})`}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Non-intrusive Digestion / 30m Metabolic Cycle Feedback Banner */}
      {reactionBanner && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-xl w-[calc(100%-24px)] bg-[#11131B]/95 border border-[#D4AF37]/45 rounded-xl px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3 text-xs text-[#F6F4EF]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="truncate sm:whitespace-normal">{reactionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setReactionBanner(null)}
            className="text-zinc-400 hover:text-white shrink-0 p-1"
            aria-label="Cerrar notificación"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 flex flex-col min-h-0">
        {activeTab === 'homunculus' && (
          <div className="h-[calc(100dvh-56px-64px)] md:h-[calc(100dvh-56px)] w-full overflow-hidden">
            <HomunculusView
              creature={liveCreature}
              profile={profile}
              activeBioForm={activeBioForm}
              formInstability={formInstability}
              worldNodes={worldNodes}
              offspring={offspring}
              supervisorTasks={supervisorTasks}
              inLimbo={inLimbo}
              circadianNowMs={circadianNowMs}
              worldActionLoading={worldActionLoading}
              supervisorLoading={supervisorLoading}
              reproLoading={reproLoading}
              onSetInLimbo={setInLimbo}
              onRenameCreature={handleRenameCreature}
              onInstallQuantumModule={handleInstallQuantumModule}
              onUnlockSkill={handleUnlockSkill}
              onUpgradeSkill={handleUpgradeSkill}
              onUpdateExpectations={handleUpdateExpectations}
              onToggleMute={handleToggleMute}
              onAdoptBioForm={handleAdoptBioForm}
              onAutonomousWorldStep={handleAutonomousWorldStep}
              onRunSupervisorReview={handleRunSupervisorReview}
              onCompleteTask={handleCompleteTask}
              onBirthOffspring={handleBirthOffspring}
              onDismissReproductionPrompt={handleDismissReproduction}
              onUpdateConsent={handleUpdateSettings}
              onApplyFacialShift={handleApplyFacialShift}
              ecosystem={ecosystem}
              experiences={experiences}
              recycledItems={recycledItems}
              messages={messages}
              snapshots={snapshots}
              userName={profile.displayName}
              ecosystemLoading={ecosystemLoading}
              autonomousFreeWill={autonomousFreeWill}
              onToggleAutonomousFreeWill={() => setAutonomousFreeWill((v) => !v)}
              ambientObservation={ambientObservation}
              onAmbientObservationChange={setAmbientObservation}
              onRunSupervisorEcosystemCycle={handleRunEcosystemSupervisorCycle}
              onEvadeDangerousCreature={handleEvadeDangerousCreature}
              onForgeInfiniteAdaptation={handleForgeInfiniteAdaptation}
              onForgeDefenseSystem={handleForgeDefenseSystem}
              onEngageCombat={handleEngageCombat}
              onGoToExperiences={() => {
                setInLimbo(false);
                setActiveTab('experiences');
              }}
              onAskProactiveQuestion={() => {
                setInLimbo(false);
                setTriggerProactiveOnOpen(true);
                setActiveTab('converse');
              }}
              onOpenPrivacy={() => setPrivacyOpen(true)}
              unreadNotifs={unreadNotifs}
            />
          </div>
        )}

        {activeTab === 'memory' && (
          <MemoryView
            creature={liveCreature}
            snapshots={snapshots}
            experiences={experiences}
            recycledItems={recycledItems}
            initialMemory={liveCreature.initialMemory}
            birthDate={liveCreature.birthDate}
            onUpdateExperience={handleUpdateExperience}
            onDeleteExperience={handleDeleteExperience}
            onFeedTrashDirectly={handleFeedTrashDirectly}
            onGoToExperiences={() => setActiveTab('experiences')}
          />
        )}

        {activeTab === 'experiences' && (
          <ExperiencesView
            creature={liveCreature}
            activeBioForm={activeBioForm}
            formInstability={formInstability}
            worldNodes={worldNodes}
            offspring={offspring}
            recentExperiences={experiences}
            privateModeDefault={profile.privateModeDefault}
            isResting={circadianState.isResting}
            restRemainingMs={circadianState.restRemainingMs}
            lastFedAtIso={recycledItems[0]?.createdAt || liveCreature.updatedAt || liveCreature.birthDate}
            onDailyHungerAlert={showReactionBanner}
            onFeedTrashDirectly={handleFeedTrashDirectly}
            onApproveExperience={handleApproveExperience}
          />
        )}

        {activeTab === 'evolution' && (
          <EvolutionView
            creature={liveCreature}
            activeBioForm={activeBioForm}
            formInstability={formInstability}
            worldNodes={worldNodes}
            offspring={offspring}
            snapshots={snapshots}
            recycledItems={recycledItems}
            circadianNowMs={circadianNowMs}
            onUpgradeSkill={handleUpgradeSkill}
            onUpdateExpectations={handleUpdateExpectations}
            onToggleMute={handleToggleMute}
          />
        )}

        {activeTab === 'converse' && (
          <ConversationView
            creature={liveCreature}
            activeBioForm={activeBioForm}
            formInstability={formInstability}
            worldNodes={worldNodes}
            offspring={offspring}
            userName={profile.displayName}
            experiences={experiences}
            recycledItems={recycledItems}
            snapshots={snapshots}
            messages={messages}
            privateModeDefault={profile.privateModeDefault}
            consentMic={profile.consentMic}
            isMuted={liveCreature.metabolicCycle?.isMuted ?? false}
            autoMuteEnabled={liveCreature.metabolicCycle?.autoMuteEnabled ?? true}
            onToggleMute={handleToggleMute}
            isResting={circadianState.isResting}
            restRemainingMs={circadianState.restRemainingMs}
            onUpdateConsentMic={() => handleUpdateSettings({ consentMic: true })}
            autoTriggerProactive={triggerProactiveOnOpen}
            onConsumedAutoTrigger={() => setTriggerProactiveOnOpen(false)}
            ambientObservation={ambientObservation}
            onPersistTurn={handlePersistTurn}
          />
        )}
      </main>

      {/* Mobile-First Fixed Bottom Navigation */}
      <nav
        aria-label="Navegación principal móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#080B14]/96 border-t border-white/18 grid grid-cols-5 min-h-[64px] pb-safe"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== 'homunculus') setInLimbo(false);
                setActiveTab(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[48px] px-1 pt-1.5 transition-colors ${
                active ? 'text-[#F5D061] bg-[#121728]/55' : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-2.5 right-2.5 h-[2px] rounded-full bg-[#F5D061]"
                />
              )}
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {privacyOpen && (
        <PrivacySettingsModal
          profile={profile}
          accessLogs={accessLogs}
          notifications={notifications}
          onClose={() => setPrivacyOpen(false)}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePlan={handleUpdatePlan}
          onMarkNotifRead={async (id) => {
            await markNotificationRead(session.uid, id);
            setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
          }}
          onEraseAccount={handleEraseAccount}
        />
      )}

      {/* MacSons Trademark Dedication Footer on document views */}
      {activeTab !== 'homunculus' && <MacSonsFooter />}
    </div>
  );
}
