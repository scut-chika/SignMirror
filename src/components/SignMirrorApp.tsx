'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Scale } from 'lucide-react';
import { ControlRail } from './ControlRail';
import { InspectionStage } from './InspectionStage';
import { TopBand } from './TopBand';
import { evaluateHeuristic } from '@/lib/evaluator';
import type {
  AuditMode,
  AuditReport,
  AuditSession,
  AvatarOption,
  GenerationResult,
  HealthInfo,
  IterationEntry,
  PipelineStage,
  ShowcasePreset,
  SignSpeakModel,
  TranslationResult,
} from '@/lib/types';

interface SignMirrorAppProps {
  presets: ShowcasePreset[];
  initialHealth: HealthInfo;
}

const POLL_INTERVAL_MS = 1800;
const STEP_TIMEOUT_MS = 120000;
const STORAGE_KEY = 'signmirror_audits_v1';
const MAX_SAVED_SESSIONS = 20;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSessionFromPreset(preset: ShowcasePreset): AuditSession | null {
  const now = new Date().toISOString();
  if (preset.cachedIterations && preset.cachedIterations.length > 0) {
    const iterations: IterationEntry[] = preset.cachedIterations.map((seed, idx) => {
      const report = evaluateHeuristic({
        sourceText: seed.sourceText,
        primary: seed.primary,
        crossCheck: seed.crossCheck ?? null,
      });
      return {
        version: idx + 1,
        sourceText: seed.sourceText,
        avatar: preset.avatar,
        videoUrl: seed.videoUrl,
        durationSec: seed.durationSec,
        primary: seed.primary,
        crossCheck: seed.crossCheck ?? null,
        report,
        elapsedMs: seed.elapsedMs,
        isCachedDemo: true,
        isSafeSplit: seed.isSafeSplit,
        pinnedFacts: seed.pinnedFacts,
        createdAt: now,
      };
    });
    const activeVersion = Math.min(
      Math.max(1, preset.initialActiveVersion ?? 1),
      iterations.length
    );
    return {
      id: `session_preset_${preset.id}`,
      label: preset.title,
      isCustom: false,
      presetId: preset.id,
      iterations,
      activeVersion,
      updatedAt: now,
    };
  }
  if (!preset.cachedRun) return null;
  const report = evaluateHeuristic({
    sourceText: preset.sourceText,
    primary: preset.cachedRun.primary,
  });
  const entry: IterationEntry = {
    version: 1,
    sourceText: preset.sourceText,
    avatar: preset.avatar,
    videoUrl: preset.cachedRun.videoUrl,
    durationSec: preset.cachedRun.durationSec,
    primary: preset.cachedRun.primary,
    crossCheck: null,
    report,
    elapsedMs: preset.cachedRun.elapsedMs,
    isCachedDemo: true,
    createdAt: now,
  };
  return {
    id: `session_preset_${preset.id}`,
    label: preset.title,
    isCustom: false,
    presetId: preset.id,
    iterations: [entry],
    activeVersion: 1,
    updatedAt: now,
  };
}

function serializeSessionsForStorage(list: AuditSession[]): AuditSession[] {
  return list.slice(0, MAX_SAVED_SESSIONS).map((s) => ({
    ...s,
    iterations: s.iterations.map((item) => ({
      ...item,
      // Local blob: object URLs become invalid after a reload, so drop them on persist.
      videoUrl: item.videoUrl.startsWith('blob:') ? '' : item.videoUrl,
    })),
  }));
}

export function SignMirrorApp({ presets, initialHealth }: SignMirrorAppProps) {
  const [auditMode, setAuditMode] = useState<AuditMode>('generate');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('custom');
  const [sourceText, setSourceText] = useState<string>('');
  const [avatar, setAvatar] = useState<AvatarOption>('default-female');
  const [primaryModel, setPrimaryModel] = useState<SignSpeakModel>('iris.5.gaze');
  const [crossCheckEnabled, setCrossCheckEnabled] = useState<boolean>(false);

  const [stage, setStage] = useState<PipelineStage>('idle');
  const [failedStepIndex, setFailedStepIndex] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Type any English notice to run a free ASL-LEX preflight, then verify live with IRIS 5.'
  );
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const [sessions, setSessions] = useState<AuditSession[]>([]);
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [showBoundaries, setShowBoundaries] = useState<boolean>(false);
  const [completedRuns, setCompletedRuns] = useState<number>(0);
  const [currentCaption, setCurrentCaption] = useState<string>('');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const runStartRef = useRef<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Restore saved audit history from localStorage strictly on the client after mount.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (item): item is AuditSession =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as AuditSession).id === 'string' &&
              Array.isArray((item as AuditSession).iterations) &&
              (item as AuditSession).iterations.length > 0
          );
          setSessions(valid.slice(0, MAX_SAVED_SESSIONS));
        }
      }
    } catch {
      // Ignore corrupt or blocked localStorage gracefully.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeSessionsForStorage(sessions)));
    } catch {
      // Ignore quota errors gracefully.
    }
  }, [sessions, hydrated]);

  const secondaryModel: SignSpeakModel = primaryModel === 'iris.5.gaze' ? 'iris.5.glance' : 'iris.5.gaze';

  const isRunning =
    stage === 'generating' ||
    stage === 'staging' ||
    stage === 'translating' ||
    stage === 'evaluating';

  const activeSession = useMemo(() => {
    if (!activeSessionId) return null;
    return sessions.find((s) => s.id === activeSessionId) ?? null;
  }, [sessions, activeSessionId]);

  const history = useMemo(() => activeSession?.iterations ?? [], [activeSession]);

  const currentEntry = useMemo(() => {
    if (!activeSession) return null;
    return (
      activeSession.iterations.find((item) => item.version === activeSession.activeVersion) ??
      activeSession.iterations[activeSession.iterations.length - 1] ??
      null
    );
  }, [activeSession]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    runStartRef.current = Date.now();
    setElapsedSec(0);
    timerRef.current = setInterval(() => {
      setElapsedSec((Date.now() - runStartRef.current) / 1000);
    }, 200);
  };

  const handleSelectCustom = () => {
    if (isRunning) return;
    setSelectedPresetId('custom');
    setSourceText('');
    setUploadedFile(null);
    setActiveSessionId(null);
    setStage('idle');
    setFailedStepIndex(null);
    setErrorDetail(null);
    setElapsedSec(0);
    setCurrentCaption('');
    setStatusMessage(
      auditMode === 'upload'
        ? 'Enter expected English meaning and attach an ASL video file.'
        : 'Type any English notice to run a free ASL-LEX preflight, then verify live with IRIS 5.'
    );
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleAuditModeChange = (nextMode: AuditMode) => {
    if (isRunning || nextMode === auditMode) return;
    setAuditMode(nextMode);
    setErrorDetail(null);
    setFailedStepIndex(null);
    if (stage === 'idle' || stage === 'error') {
      setStatusMessage(
        nextMode === 'upload'
          ? 'Enter expected English meaning and attach an ASL video file.'
          : 'Type any English notice to run a free ASL-LEX preflight, then verify live with IRIS 5.'
      );
    }
  };

  const handleClearHistory = () => {
    if (isRunning) return;
    setSessions([]);
    setActiveSessionId(null);
    setStage('idle');
    setFailedStepIndex(null);
    setElapsedSec(0);
    setErrorDetail(null);
    setCurrentCaption('');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    setStatusMessage('Saved history cleared. Ready for a new audit.');
  };

  const handleSourceTextChange = (next: string) => {
    setSourceText(next);
    if (selectedPresetId !== 'custom') {
      const preset = presets.find((p) => p.id === selectedPresetId);
      if (!preset || preset.sourceText !== next) {
        setSelectedPresetId('custom');
      }
    }
  };

  const handleSelectSession = (session: AuditSession) => {
    if (isRunning) return;
    const latest =
      session.iterations.find((i) => i.version === session.activeVersion) ??
      session.iterations[session.iterations.length - 1];
    setActiveSessionId(session.id);
    setSelectedPresetId(session.isCustom ? 'custom' : (session.presetId ?? 'custom'));
    if (latest) {
      setSourceText(latest.sourceText);
      setAvatar(latest.avatar);
      setElapsedSec(latest.elapsedMs / 1000);
      setStatusMessage(
        latest.isCachedDemo
          ? `Viewing cached real API run (${session.label}).`
          : `Viewing v${latest.version} of "${session.label}" (${latest.report.fidelityScore}/100).`
      );
    }
    setStage('completed');
    setFailedStepIndex(null);
    setErrorDetail(null);
    setCurrentCaption('');
  };

  const handleSelectVersion = (version: number) => {
    if (!activeSession) return;
    const target = activeSession.iterations.find((item) => item.version === version);
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? { ...s, activeVersion: version } : s))
    );
    if (target) {
      setSourceText(target.sourceText);
      setCurrentCaption('');
      if (!isRunning) {
        const preset = presets.find((p) => p.id === activeSession.presetId);
        const cachedNote = target.isCachedDemo ? preset?.cachedIterations?.[version - 1]?.note : undefined;
        setStage('completed');
        setFailedStepIndex(null);
        setErrorDetail(null);
        setElapsedSec(target.elapsedMs / 1000);
        setStatusMessage(
          cachedNote ?? `Viewing v${version} of "${activeSession.label}" (${target.report.fidelityScore}/100).`
        );
      }
    }
  };

  const handleSelectPreset = (preset: ShowcasePreset) => {
    if (isRunning) return;
    setAuditMode('generate');
    setUploadedFile(null);
    setSelectedPresetId(preset.id);
    setSourceText(preset.sourceText);
    setAvatar(preset.avatar);
    setErrorDetail(null);
    setCurrentCaption('');

    const existing = sessions.find((s) => s.presetId === preset.id && !s.isCustom);
    if (existing) {
      handleSelectSession(existing);
      return;
    }

    const built = buildSessionFromPreset(preset);
    if (built) {
      setSessions((prev) => [built, ...prev]);
      setActiveSessionId(built.id);
      const activeIter =
        built.iterations.find((i) => i.version === built.activeVersion) ?? built.iterations[0];
      setSourceText(activeIter.sourceText);
      setStage('completed');
      setFailedStepIndex(null);
      setElapsedSec(activeIter.elapsedMs / 1000);
      setStatusMessage(
        preset.cachedIterations?.[built.activeVersion - 1]?.note ??
          preset.cachedRun?.note ??
          `Loaded cached results for "${preset.title}".`
      );
    } else {
      setActiveSessionId(null);
      setStage('idle');
      setFailedStepIndex(null);
      setElapsedSec(0);
      setStatusMessage(`Loaded "${preset.title}". Click Run Live Verification to generate and audit with Sign-Speak.`);
    }
  };

  const runLiveVerification = async (
    overrideText?: string,
    options?: { appendIteration?: boolean; pinnedFacts?: string[]; isSafeSplit?: boolean }
  ) => {
    const textToVerify = (overrideText ?? sourceText).trim();
    if (textToVerify.length < 3) {
      setErrorDetail('Please enter at least 3 characters of English text.');
      return;
    }
    if (overrideText) {
      setSourceText(overrideText);
    }

    setErrorDetail(null);
    setFailedStepIndex(null);
    startTimer();
    let currentStepIdx = 0;

    try {
      // STEP 1: Generate ASL avatar video (slg.3.md)
      currentStepIdx = 0;
      setStage('generating');
      setStatusMessage('Generating ASL avatar video with Sign-Speak slg.3.md...');

      const genRes = await fetch('/api/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToVerify, avatar }),
      });
      const genData = (await genRes.json()) as GenerationResult & { error?: string };
      if (!genRes.ok) {
        throw new Error(genData.error || 'Failed to start ASL generation.');
      }

      let genJob: GenerationResult = genData;
      const genStart = Date.now();
      while (genJob.status !== 'completed') {
        if (genJob.status === 'failed') {
          throw new Error(genJob.error || 'ASL generation job failed.');
        }
        if (Date.now() - genStart > STEP_TIMEOUT_MS) {
          throw new Error('Timed out waiting for ASL avatar generation.');
        }
        await sleep(POLL_INTERVAL_MS);
        const pollRes = await fetch(`/api/generations/${encodeURIComponent(genJob.id)}`);
        const pollData = (await pollRes.json()) as GenerationResult & { error?: string };
        if (!pollRes.ok) throw new Error(pollData.error || 'Failed while polling generation status.');
        genJob = pollData;
      }

      if (!genJob.videoUrl) {
        throw new Error('Generation completed without a downloadable video URL.');
      }

      // STEP 2: Stage video back to /v1/files
      currentStepIdx = 1;
      setStage('staging');
      setStatusMessage('Staging generated ASL video into Sign-Speak /v1/files for blind back-translation...');

      const upRes = await fetch('/api/verify/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl: genJob.videoUrl }),
      });
      const upData = (await upRes.json()) as { fileId?: string; status?: string; error?: string };
      if (!upRes.ok || !upData.fileId) {
        throw new Error(upData.error || 'Failed to stage generated video.');
      }

      let fileStatus = String(upData.status ?? 'processing').toLowerCase();
      const fileStart = Date.now();
      while (!['ready', 'completed', 'succeeded'].includes(fileStatus)) {
        if (['failed', 'rejected', 'error'].includes(fileStatus)) {
          throw new Error('Sign-Speak rejected the staged video file.');
        }
        if (Date.now() - fileStart > STEP_TIMEOUT_MS) {
          throw new Error('Timed out waiting for staged file to become ready.');
        }
        await sleep(1400);
        const fRes = await fetch(`/api/verify/files/${encodeURIComponent(upData.fileId)}`);
        const fData = (await fRes.json()) as {
          status?: string;
          rawStatus?: string;
          error?: string;
        };
        if (!fRes.ok) throw new Error(fData.error || 'Failed while checking staged file status.');
        fileStatus = String(fData.rawStatus ?? fData.status ?? '').toLowerCase();
      }

      // STEP 3: Blind Back-Translation via IRIS 5
      currentStepIdx = 2;
      setStage('translating');
      setStatusMessage(
        crossCheckEnabled
          ? `Running blind back-translation in parallel with ${primaryModel} and ${secondaryModel}...`
          : `Running blind back-translation with Sign-Speak ${primaryModel}...`
      );

      const trStartRes = await fetch('/api/translations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: upData.fileId,
          primaryModel,
          crossCheck: crossCheckEnabled,
        }),
      });
      const trStartData = (await trStartRes.json()) as {
        jobs?: TranslationResult[];
        error?: string;
      };
      if (!trStartRes.ok || !trStartData.jobs || trStartData.jobs.length === 0) {
        throw new Error(trStartData.error || 'Failed to start IRIS 5 translation.');
      }

      const pollTranslation = async (initialJob: TranslationResult): Promise<TranslationResult> => {
        let job = initialJob;
        const t0 = Date.now();
        while (job.status !== 'completed') {
          if (job.status === 'failed') {
            throw new Error(job.error || `IRIS 5 job (${job.model}) failed.`);
          }
          if (Date.now() - t0 > STEP_TIMEOUT_MS) {
            throw new Error(`Timed out waiting for ${job.model}.`);
          }
          await sleep(POLL_INTERVAL_MS);
          const pRes = await fetch(`/api/translations/${encodeURIComponent(job.id)}`);
          const pData = (await pRes.json()) as TranslationResult & { error?: string };
          if (!pRes.ok) throw new Error(pData.error || `Failed polling ${job.model}.`);
          job = pData;
        }
        return job;
      };

      const completedJobs = await Promise.all(trStartData.jobs.map((j) => pollTranslation(j)));
      const primary =
        completedJobs.find((j) => j.model === primaryModel) ?? completedJobs[0];
      const crossCheck =
        completedJobs.find((j) => j.model !== primary.model) ?? null;

      // STEP 4: Semantic Diff & Risk Audit
      currentStepIdx = 3;
      setStage('evaluating');
      setStatusMessage('Comparing intent vs. back-translation and generating ASL-friendly rewrites...');

      const evalRes = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceText: textToVerify, primary, crossCheck }),
      });
      const report = (await evalRes.json()) as AuditReport & { error?: string };
      if (!evalRes.ok) {
        throw new Error(report.error || 'Semantic evaluation failed.');
      }

      const totalMs = Date.now() - runStartRef.current;
      stopTimer();
      setElapsedSec(totalMs / 1000);

      const now = new Date().toISOString();
      if (options?.appendIteration && activeSessionId) {
        setSessions((prev) =>
          prev.map((s) => {
            if (s.id !== activeSessionId) return s;
            const nextVersion = s.iterations.length + 1;
            const entry: IterationEntry = {
              version: nextVersion,
              sourceText: textToVerify,
              avatar,
              videoUrl: genJob.videoUrl!,
              durationSec: genJob.durationSec,
              primary,
              crossCheck,
              report,
              elapsedMs: totalMs,
              isCachedDemo: false,
              isSafeSplit: options?.isSafeSplit,
              pinnedFacts: options?.pinnedFacts,
              createdAt: now,
            };
            return {
              ...s,
              iterations: [...s.iterations, entry],
              activeVersion: nextVersion,
              updatedAt: now,
            };
          })
        );
      } else {
        const matchedPreset =
          selectedPresetId !== 'custom'
            ? presets.find((p) => p.id === selectedPresetId && p.sourceText.trim() === textToVerify)
            : undefined;
        const isCustom = !matchedPreset;
        const newSessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const entry: IterationEntry = {
          version: 1,
          sourceText: textToVerify,
          avatar,
          videoUrl: genJob.videoUrl!,
          durationSec: genJob.durationSec,
          primary,
          crossCheck,
          report,
          elapsedMs: totalMs,
          isCachedDemo: false,
          isSafeSplit: options?.isSafeSplit,
          pinnedFacts: options?.pinnedFacts,
          createdAt: now,
        };
        const newSession: AuditSession = {
          id: newSessionId,
          label: matchedPreset ? matchedPreset.title : 'Custom Notice',
          isCustom,
          presetId: matchedPreset?.id ?? null,
          iterations: [entry],
          activeVersion: 1,
          updatedAt: now,
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(newSessionId);
      }

      setStage('completed');
      setCompletedRuns((n) => n + 1);
      setStatusMessage(
        report.verdict === 'verified'
          ? `Round-trip verified (${report.fidelityScore}/100). Ready to publish.`
          : report.highConfidenceTrap
            ? `Caught a High-Confidence Trap (${((report.primaryConfidence ?? 0) * 100).toFixed(1)}% confidence, wrong meaning). Apply a rewrite to re-verify.`
            : `Detected semantic drift (${report.fidelityScore}/100). Review the highlighted words.`
      );
    } catch (err) {
      stopTimer();
      const message = err instanceof Error ? err.message : 'Unexpected verification error.';
      setStage('error');
      setFailedStepIndex(currentStepIdx);
      setErrorDetail(message);
      setStatusMessage(message);
    }
  };

  const runUploadedVideoAudit = async () => {
    const textToVerify = sourceText.trim();
    if (textToVerify.length < 3) {
      setErrorDetail('Please enter at least 3 characters describing the expected English meaning.');
      return;
    }
    if (!uploadedFile) {
      setErrorDetail('Please attach an ASL video file (.mp4, .webm, or .mov).');
      return;
    }

    setErrorDetail(null);
    setFailedStepIndex(null);
    startTimer();
    let currentStepIdx = 0;

    try {
      // STEP 1: Upload local video file to server proxy -> Sign-Speak /v1/files
      currentStepIdx = 0;
      setStage('generating');
      setStatusMessage(`Uploading "${uploadedFile.name}" to Sign-Speak IRIS 5...`);

      const form = new FormData();
      form.append('file', uploadedFile);
      const upRes = await fetch('/api/verify/upload-file', {
        method: 'POST',
        body: form,
      });
      const upData = (await upRes.json()) as { fileId?: string; status?: string; error?: string };
      if (!upRes.ok || !upData.fileId) {
        throw new Error(upData.error || 'Failed to upload video file.');
      }

      // STEP 2: Poll file readiness
      currentStepIdx = 1;
      setStage('staging');
      setStatusMessage('Waiting for Sign-Speak /v1/files to validate the uploaded video...');

      let fileStatus = String(upData.status ?? 'processing').toLowerCase();
      const fileStart = Date.now();
      while (!['ready', 'completed', 'succeeded'].includes(fileStatus)) {
        if (['failed', 'rejected', 'error'].includes(fileStatus)) {
          throw new Error('Sign-Speak rejected the uploaded video file.');
        }
        if (Date.now() - fileStart > STEP_TIMEOUT_MS) {
          throw new Error('Timed out waiting for uploaded file validation.');
        }
        await sleep(1400);
        const fRes = await fetch(`/api/verify/files/${encodeURIComponent(upData.fileId)}`);
        const fData = (await fRes.json()) as {
          status?: string;
          rawStatus?: string;
          error?: string;
        };
        if (!fRes.ok) throw new Error(fData.error || 'Failed while checking uploaded file status.');
        fileStatus = String(fData.rawStatus ?? fData.status ?? '').toLowerCase();
      }

      // STEP 3: Blind Back-Translation via IRIS 5
      currentStepIdx = 2;
      setStage('translating');
      setStatusMessage(
        crossCheckEnabled
          ? `Running blind back-translation in parallel with ${primaryModel} and ${secondaryModel}...`
          : `Running blind back-translation with Sign-Speak ${primaryModel}...`
      );

      const trStartRes = await fetch('/api/translations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: upData.fileId,
          primaryModel,
          crossCheck: crossCheckEnabled,
        }),
      });
      const trStartData = (await trStartRes.json()) as {
        jobs?: TranslationResult[];
        error?: string;
      };
      if (!trStartRes.ok || !trStartData.jobs || trStartData.jobs.length === 0) {
        throw new Error(trStartData.error || 'Failed to start IRIS 5 translation.');
      }

      const pollTranslation = async (initialJob: TranslationResult): Promise<TranslationResult> => {
        let job = initialJob;
        const t0 = Date.now();
        while (job.status !== 'completed') {
          if (job.status === 'failed') {
            throw new Error(job.error || `IRIS 5 job (${job.model}) failed.`);
          }
          if (Date.now() - t0 > STEP_TIMEOUT_MS) {
            throw new Error(`Timed out waiting for ${job.model}.`);
          }
          await sleep(POLL_INTERVAL_MS);
          const pRes = await fetch(`/api/translations/${encodeURIComponent(job.id)}`);
          const pData = (await pRes.json()) as TranslationResult & { error?: string };
          if (!pRes.ok) throw new Error(pData.error || `Failed polling ${job.model}.`);
          job = pData;
        }
        return job;
      };

      const completedJobs = await Promise.all(trStartData.jobs.map((j) => pollTranslation(j)));
      const primary = completedJobs.find((j) => j.model === primaryModel) ?? completedJobs[0];
      const crossCheck = completedJobs.find((j) => j.model !== primary.model) ?? null;

      // STEP 4: Semantic Diff & Risk Audit
      currentStepIdx = 3;
      setStage('evaluating');
      setStatusMessage('Comparing expected meaning vs. back-translation...');

      const evalRes = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceText: textToVerify, primary, crossCheck }),
      });
      const report = (await evalRes.json()) as AuditReport & { error?: string };
      if (!evalRes.ok) {
        throw new Error(report.error || 'Semantic evaluation failed.');
      }

      const totalMs = Date.now() - runStartRef.current;
      stopTimer();
      setElapsedSec(totalMs / 1000);

      const now = new Date().toISOString();
      const previewUrl = URL.createObjectURL(uploadedFile);
      const newSessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const entry: IterationEntry = {
        version: 1,
        sourceText: textToVerify,
        avatar,
        videoUrl: previewUrl,
        durationSec: primary.inputSeconds ?? null,
        primary,
        crossCheck,
        report,
        elapsedMs: totalMs,
        isCachedDemo: false,
        sourceKind: 'uploaded',
        uploadedFileName: uploadedFile.name,
        createdAt: now,
      };
      const newSession: AuditSession = {
        id: newSessionId,
        label: uploadedFile.name,
        isCustom: true,
        presetId: null,
        iterations: [entry],
        activeVersion: 1,
        updatedAt: now,
      };
      setSessions((prev) => [newSession, ...prev].slice(0, MAX_SAVED_SESSIONS));
      setActiveSessionId(newSessionId);
      setStage('completed');
      setCompletedRuns((n) => n + 1);
      setStatusMessage(
        report.verdict === 'verified'
          ? `Uploaded video verified (${report.fidelityScore}/100).`
          : report.highConfidenceTrap
            ? `Caught a High-Confidence Trap (${((report.primaryConfidence ?? 0) * 100).toFixed(1)}% confidence, wrong meaning).`
            : `Detected semantic drift (${report.fidelityScore}/100). Review the highlighted words.`
      );
    } catch (err) {
      stopTimer();
      const message = err instanceof Error ? err.message : 'Unexpected upload audit error.';
      setStage('error');
      setFailedStepIndex(currentStepIdx);
      setErrorDetail(message);
      setStatusMessage(message);
    }
  };

  const handleVideoTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const t = e.currentTarget.currentTime;
    const segments = currentEntry?.primary.segments ?? [];
    const active = segments.find((seg) => t >= seg.start && t <= seg.end + 0.15);
    setCurrentCaption(active?.text ?? '');
  };

  const llmBadgeLabel =
    initialHealth.llmProviderLabel ??
    (initialHealth.llmProvider === 'gemini'
      ? 'Gemini Referee'
      : initialHealth.llmProvider === 'openai'
        ? 'LLM Referee'
        : 'Rule Engine');

  const refereeLabel =
    currentEntry?.report.evaluatorSource === 'heuristic' ? 'Built-in rule engine' : llmBadgeLabel;

  return (
    <div className="print-flow flex min-h-dvh flex-col lg:h-dvh lg:min-h-[600px] lg:overflow-clip">
      <TopBand
        presets={presets}
        selectedPresetId={selectedPresetId}
        hasActiveContent={activeSessionId !== null || sourceText.trim().length > 0 || uploadedFile !== null}
        isRunning={isRunning}
        showBoundaries={showBoundaries}
        onToggleBoundaries={() => setShowBoundaries((v) => !v)}
        onSelectCustom={handleSelectCustom}
        onSelectPreset={handleSelectPreset}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="print-flow flex-1 outline-none lg:grid lg:min-h-0 lg:grid-cols-[minmax(400px,37%)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]"
      >
        <ControlRail
          auditMode={auditMode}
          onAuditModeChange={handleAuditModeChange}
          uploadedFile={uploadedFile}
          onUploadedFileChange={setUploadedFile}
          textareaRef={textareaRef}
          sourceText={sourceText}
          onSourceTextChange={handleSourceTextChange}
          onClear={handleSelectCustom}
          primaryModel={primaryModel}
          secondaryModel={secondaryModel}
          onPrimaryModelChange={setPrimaryModel}
          avatar={avatar}
          onAvatarChange={setAvatar}
          crossCheckEnabled={crossCheckEnabled}
          onCrossCheckChange={setCrossCheckEnabled}
          isRunning={isRunning}
          onRun={() =>
            auditMode === 'upload'
              ? runUploadedVideoAudit()
              : runLiveVerification(undefined, { appendIteration: false })
          }
          errorDetail={errorDetail}
          stage={stage}
          statusMessage={statusMessage}
          elapsedSec={elapsedSec}
          failedStepIndex={failedStepIndex}
          history={history}
          currentVersion={currentEntry?.version ?? null}
          onSelectVersion={handleSelectVersion}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onClearHistory={handleClearHistory}
        />

        <InspectionStage
          auditMode={auditMode}
          presets={presets}
          onSelectPreset={handleSelectPreset}
          entry={currentEntry}
          history={history}
          sessionId={activeSessionId}
          completedRuns={completedRuns}
          stage={stage}
          isRunning={isRunning}
          elapsedSec={elapsedSec}
          caption={currentCaption}
          refereeLabel={refereeLabel}
          onTimeUpdate={handleVideoTimeUpdate}
          onVideoEnded={() => setCurrentCaption('')}
          onSelectVersion={handleSelectVersion}
          onApplyRewrite={(text) => {
            setAuditMode('generate');
            void runLiveVerification(text, { appendIteration: true });
          }}
          onRegenerate={(text) => {
            setAuditMode('generate');
            void runLiveVerification(text, { appendIteration: activeSessionId !== null });
          }}
          onSafeSplit={(plan) => {
            setAuditMode('generate');
            void runLiveVerification(plan.signableCoreText, {
              appendIteration: true,
              pinnedFacts: plan.pinnedFacts,
              isSafeSplit: true,
            });
          }}
        />
      </main>

      <footer className="no-print flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600 lg:h-8 lg:flex-nowrap lg:px-5 lg:py-0">
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <li className="flex items-center gap-1.5 whitespace-nowrap">
            {initialHealth.signSpeakConfigured ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            )}
            {initialHealth.signSpeakConfigured ? 'Sign-Speak connected' : 'Sign-Speak key missing'}
          </li>
          <li className="flex items-center gap-1.5 whitespace-nowrap">
            <Scale className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            {llmBadgeLabel}
          </li>
          {initialHealth.aslLexCount ? (
            <li className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
              <BookOpen className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              ASL-LEX 2.0, {initialHealth.aslLexCount.toLocaleString('en-US')} signs
            </li>
          ) : null}
        </ul>
        <p className="truncate">Built for the Sign-Speak IRIS 5 Hackathon with slg.3.md and iris.5</p>
      </footer>
    </div>
  );
}
