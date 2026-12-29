import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Plus,
  Trash2,
  Sparkles,
  CheckCircle2,
  Sliders,
  Target,
  Calculator,
  Table,
  ShieldCheck,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  api,
  type CqaItem,
  type DesignRecommendation,
  type DoeFactor,
  type DoeResponse,
  type DoeRun,
  type DoeStudy,
  type ProcessParameter,
  type Project,
  type RiskAssessment,
  type UnitOperation,
} from '../api/client';
import { ExperimentalPlanSetup } from './ExperimentalPlanSetup';
import { ExperimentMatrixTable, ExecutionDataTable } from './ExperimentGridTables';
import { StudiesCommandCenter } from './StudiesCommandCenter';
import { appendStudyActivity } from './StudyAuditDrawer';
import {
  CategoricalPillsEditor,
  ContinuousRangeBar,
  getCategoricalPillClass,
} from './FactorBoundVisuals';
import { ModalShell, ModalHeader, FormField, ModalFooter } from './ui/Modal';
import { NumericInput } from './ui/NumericInput';
import { Phase6AnalysisPanel } from './Phase6AnalysisPanel';
import { Phase7OptimizationPanel } from './Phase7OptimizationPanel';
import { OptimalProcessSettingsCard } from './OptimalProcessSettingsCard';
import { GuideButton } from '../guides/GuideButton';
import { ImportGuideButton } from './ui/ImportGuidePopover';
import { ChemistryContextBanner } from './ChemistryContextBanner';
import {
  computeModelReadiness,
  hasSufficientExperimentalData,
} from '../utils/modelReadiness';

function parseOperatingRange(
  rangeStr: string,
  fallbackUnit = ''
): { low: number | null; center: number | null; high: number | null; unit: string } {
  const raw = (rangeStr || '').trim();
  if (!raw) return { low: null, center: null, high: null, unit: fallbackUnit };
  const rangeMatch = raw.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(-?\d+(?:\.\d+)?)\s*(.*)$/i);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    const center = Number(((low + high) / 2).toFixed(4));
    const unit = (rangeMatch[3] || fallbackUnit || '').trim();
    return { low, center, high, unit };
  }
  const singleMatch = raw.match(/(-?\d+(?:\.\d+)?)\s*(.*)$/);
  if (singleMatch) {
    const val = Number(singleMatch[1]);
    const unit = (singleMatch[2] || fallbackUnit || '').trim();
    return { low: null, center: val, high: null, unit };
  }
  return { low: null, center: null, high: null, unit: fallbackUnit };
}

function inferResponseFromCqa(cqa: CqaItem): { goal: string; unit: string } {
  const nameLower = (cqa.attribute_name || '').toLowerCase();
  const criteria = (cqa.acceptance_criteria || '').trim();
  const critLower = criteria.toLowerCase();

  let goal = 'Target';
  if (
    /impurit|isomer|byproduct|solvent|residual|moisture|water|color|apha|degrad/.test(nameLower) ||
    critLower.startsWith('<') ||
    critLower.startsWith('nmt')
  ) {
    goal = 'Minimize';
  } else if (
    /yield|purity|assay|conversion|recovery|selectivity|potency/.test(nameLower) ||
    critLower.startsWith('>') ||
    critLower.startsWith('nlt')
  ) {
    goal = 'Maximize';
  } else if (criteria.includes('-')) {
    goal = 'Within range';
  }

  const unitMatch = criteria.match(/(%\s*w\/w|wt%|ppm|ppb|µm|um|apha|mg\/ml|%)/i);
  const unit = unitMatch ? unitMatch[1] : '%';
  return { goal, unit };
}

export const Phase3DoePanel: React.FC<{
  projectId: number;
  productId?: number;
  projectScale?: string;
  project?: Project;
  unitOps: UnitOperation[];
}> = ({ projectId, productId, projectScale, project, unitOps }) => {
  const [studies, setStudies] = useState<DoeStudy[]>([]);
  const [selectedStudy, setSelectedStudy] = useState<DoeStudy | null>(null);
  const [wizardStep, setWizardStep] = useState<'factors' | 'responses' | 'plan' | 'matrix' | 'execute' | 'analyze' | 'optimize'>('factors');
  const [focusResponseCode, setFocusResponseCode] = useState<string | undefined>(undefined);
  const [runs, setRuns] = useState<DoeRun[]>([]);
  const [showCoded, setShowCoded] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [createStudyError, setCreateStudyError] = useState('');
  const [creatingStudy, setCreatingStudy] = useState(false);
  const [studyTemplate, setStudyTemplate] = useState<'generic' | 'biocatalysis'>('generic');

  const [studyForm, setStudyForm] = useState({
    unit_operation_id: unitOps[0]?.id || 0,
    name: '',
    objective: 'Optimization',
    version: '1.0',
    factor_type_summary: 'Continuous',
    run_budget: 20,
    replicates: 0,
    center_points: 3,
    has_constraints: false,
    has_hard_to_change: false,
  });

  const [factors, setFactors] = useState<DoeFactor[]>([]);
  const [responses, setResponses] = useState<DoeResponse[]>([]);
  const [hasAnalyses, setHasAnalyses] = useState(false);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [isFittingModels, setIsFittingModels] = useState(false);
  const [hasFittedModels, setHasFittedModels] = useState(false);
  const [modelVersionSignature, setModelVersionSignature] = useState('');
  const [hasOptimized, setHasOptimized] = useState(false);
  const [confirmationsCount, setConfirmationsCount] = useState(0);
  const [optCoded, setOptCoded] = useState<Record<string, number>>({});
  const [optPredictions, setOptPredictions] = useState<Record<string, number>>({});
  const [optSolutions, setOptSolutions] = useState<any[]>([]);
  const [optSnapping, setOptSnapping] = useState(false);
  const [optError, setOptError] = useState('');
  const [recommendations, setRecommendations] = useState<DesignRecommendation[]>([]);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendError, setRecommendError] = useState('');
  const [factorEditMode, setFactorEditMode] = useState(false);
  const [editingFactorId, setEditingFactorId] = useState<number | null>(null);
  const [editFactorForm, setEditFactorForm] = useState({
    name: '',
    code: '',
    factor_type: 'Continuous',
    unit: '',
    low_level: '',
    center_level: '',
    high_level: '',
    levels_json: [] as string[],
  });
  const [respEditMode, setRespEditMode] = useState(false);
  const [editingRespId, setEditingRespId] = useState<number | null>(null);
  const [editRespForm, setEditRespForm] = useState({
    name: '',
    code: '',
    unit: '',
    goal: 'Maximize',
    goal_justification: '',
  });
  const [importingFactors, setImportingFactors] = useState(false);
  const [importingResponses, setImportingResponses] = useState(false);
  const [factorImportNotice, setFactorImportNotice] = useState('');
  const [respImportNotice, setRespImportNotice] = useState('');
  const autoImportedStudyIdsRef = useRef<Set<number>>(new Set());
  const autoFitAttemptedSigRef = useRef<string>('');
  const isFittingRef = useRef<boolean>(false);
  const activeStudyIdRef = useRef<number | null>(null);

  const [factorForm, setFactorForm] = useState({
    name: '',
    code: 'A',
    factor_type: 'Continuous',
    unit: '',
    low_level: '40',
    center_level: '50',
    high_level: '60',
    levels_json: [] as string[],
    is_hard_to_change: false,
    constraint_note: '',
    source: 'Process knowledge',
    justification: '',
  });

  const [respForm, setRespForm] = useState({
    name: '',
    code: 'Y1',
    unit: '%',
    analytical_method: 'HPLC',
    goal: 'Maximize',
    weight: 5,
    measurement_type: 'Continuous',
    goal_justification: '',
  });

  const [modelForm, setModelForm] = useState({
    main_effects: true,
    two_factor_interactions: true,
    quadratic_effects: true,
    higher_order_terms: false,
    blocking_effects: false,
  });

  const loadStudies = async () => {
    const list = await api.listDoeStudies(projectId);
    setStudies(list);
  };

  useEffect(() => {
    loadStudies();
  }, [projectId]);

  useEffect(() => {
    const onNavigateStep = (e: Event) => {
      const step = (e as CustomEvent<{ step?: typeof wizardStep }>).detail?.step;
      if (!step) return;
      if (!selectedStudy && studies.length > 0) {
        setSelectedStudy(studies[0]);
      }
      setWizardStep(step);
    };
    window.addEventListener('qbd:navigate-doe-step', onNavigateStep);
    return () => {
      window.removeEventListener('qbd:navigate-doe-step', onNavigateStep);
    };
  }, [selectedStudy, studies]);

  const uoIdsWithStudy = useMemo(
    () =>
      new Set(
        studies
          .filter((s) => (s.status || '').toLowerCase() !== 'deleted')
          .map((s) => s.unit_operation_id)
      ),
    [studies]
  );

  const availableUnitOps = useMemo(
    () => unitOps.filter((u) => !uoIdsWithStudy.has(u.id)),
    [unitOps, uoIdsWithStudy]
  );

  useEffect(() => {
    setStudyForm((f) => {
      if (availableUnitOps.some((u) => u.id === f.unit_operation_id)) {
        return f;
      }
      return { ...f, unit_operation_id: availableUnitOps[0]?.id || 0 };
    });
  }, [availableUnitOps]);

  const openNewStudyModal = (preferredUnitOpId?: number) => {
    setCreateStudyError('');
    const preselected =
      preferredUnitOpId && availableUnitOps.some((u) => u.id === preferredUnitOpId)
        ? preferredUnitOpId
        : availableUnitOps[0]?.id || 0;
    setStudyForm((f) => ({ ...f, unit_operation_id: preselected }));
    setShowNewModal(true);
  };

  const importFactorsFromFmea = async (
    study: DoeStudy,
    existingFactors: DoeFactor[],
    silent = false
  ): Promise<DoeFactor[]> => {
    setImportingFactors(true);
    if (!silent) setFactorImportNotice('');
    try {
      const risks = await api.listRiskAssessments(projectId);
      const highRisks = risks.filter((ra: RiskAssessment) =>
        (ra.risk_priority_decision || '').toLowerCase().startsWith('high')
      );

      const uniqueUoIds = Array.from(
        new Set(highRisks.map((ra) => ra.unit_operation_id).filter((id): id is number => Boolean(id)))
      );
      const uoParamLists = await Promise.all(uniqueUoIds.map((uoId) => api.listParameters(uoId)));
      const paramById = new Map<number, ProcessParameter>(
        uoParamLists.flat().map((p) => [p.id, p])
      );

      const existingNames = new Set(existingFactors.map((f) => f.name.trim().toLowerCase()));
      let nextCodeIdx = existingFactors.length;
      let addedCount = 0;
      const seenParamIds = new Set<number>();

      for (const ra of highRisks) {
        if (seenParamIds.has(ra.process_parameter_id)) continue;
        seenParamIds.add(ra.process_parameter_id);

        const param = paramById.get(ra.process_parameter_id);
        const paramName = (param?.name || ra.parameter_name || '').trim();
        if (!paramName || existingNames.has(paramName.toLowerCase())) continue;

        const parsed = parseOperatingRange(param?.operating_range || '', param?.unit || '');
        const code = String.fromCharCode(65 + nextCodeIdx);
        nextCodeIdx += 1;
        existingNames.add(paramName.toLowerCase());

        await api.createDoeFactor(study.id, {
          name: paramName,
          code,
          factor_type: 'Continuous',
          unit: parsed.unit,
          low_level: parsed.low,
          center_level: parsed.center,
          high_level: parsed.high,
          levels_json: [],
          is_hard_to_change: false,
          constraint_note: '',
          source: 'FMEA High Risk',
          justification: ra.rationale || param?.scientific_rationale || '',
          unit_operation_id: ra.unit_operation_id || study.unit_operation_id,
        });
        addedCount += 1;
      }

      if (addedCount > 0) {
        setFactorImportNotice(`Imported ${addedCount} high-risk factor${addedCount === 1 ? '' : 's'} from FMEA.`);
        return await api.listDoeFactors(study.id);
      } else if (!silent) {
        setFactorImportNotice('All high-risk FMEA parameters for this project are already in the study.');
      }
      return existingFactors;
    } finally {
      setImportingFactors(false);
    }
  };

  const importResponsesFromCqas = async (
    study: DoeStudy,
    existingResponses: DoeResponse[],
    silent = false
  ): Promise<DoeResponse[]> => {
    setImportingResponses(true);
    if (!silent) setRespImportNotice('');
    try {
      let resolvedProductId = productId;
      if (!resolvedProductId) {
        const proj = await api.getProject(projectId);
        resolvedProductId = proj.product_id;
      }
      const cqas = resolvedProductId ? await api.listCqas(resolvedProductId) : ([] as CqaItem[]);
      const candidateCqas = cqas.filter(
        (c) => (c.criticality_decision || '').toLowerCase() !== 'non-cqa'
      );

      const existingNames = new Set(existingResponses.map((r) => r.name.trim().toLowerCase()));
      let nextRespIdx = existingResponses.length + 1;
      let addedCount = 0;

      for (const cqa of candidateCqas) {
        const cqaName = (cqa.attribute_name || '').trim();
        if (!cqaName || existingNames.has(cqaName.toLowerCase())) continue;

        const inferred = inferResponseFromCqa(cqa);
        const code = `Y${nextRespIdx}`;
        nextRespIdx += 1;
        existingNames.add(cqaName.toLowerCase());

        await api.createDoeResponse(study.id, {
          name: cqaName,
          code,
          unit: inferred.unit,
          analytical_method: 'HPLC',
          lower_spec: null,
          upper_spec: null,
          target_value: null,
          goal: inferred.goal,
          weight: cqa.severity ?? 5,
          cqa_id: cqa.id,
          measurement_type: 'Continuous',
          goal_justification: cqa.scientific_justification || cqa.acceptance_criteria || '',
        });
        addedCount += 1;
      }

      if (addedCount > 0) {
        setRespImportNotice(
          `Imported ${addedCount} response${addedCount === 1 ? '' : 's'} from DS-QTPP & CQAs.`
        );
        return await api.listDoeResponses(study.id);
      } else if (!silent) {
        setRespImportNotice('All CQAs for this product are already in the study.');
      }
      return existingResponses;
    } finally {
      setImportingResponses(false);
    }
  };

  const loadStudyDetails = async (study: DoeStudy) => {
    let [f, r, runList] = await Promise.all([
      api.listDoeFactors(study.id),
      api.listDoeResponses(study.id),
      api.listDoeRuns(study.id),
    ]);

    if (!autoImportedStudyIdsRef.current.has(study.id)) {
      autoImportedStudyIdsRef.current.add(study.id);
      if (f.length === 0) {
        f = await importFactorsFromFmea(study, f, true);
      }
      if (r.length === 0) {
        r = await importResponsesFromCqas(study, r, true);
      }
    }

    setFactors(f);
    setResponses(r);
    setRuns(runList);

    try {
      const [analList, confList, cmoboHist] = await Promise.all([
        api.listDoeAnalyses(study.id).catch(() => []),
        api.listConfirmations(study.id).catch(() => []),
        api.cmoboHistory(study.id).catch(() => []),
      ]);
      setAnalyses(analList || []);
      setHasAnalyses((analList || []).length > 0);
      const fittedList = (analList || []).filter((a: any) => Boolean(a?.results?.coefficients));
      setHasFittedModels(fittedList.length > 0);
      const nextSig = fittedList
        .map((a: any) => `${a.response_code}:${a.version ?? 1}`)
        .sort()
        .join('|');
      setModelVersionSignature((prev) => {
        if (prev !== nextSig) {
          setOptSolutions([]);
          setOptPredictions({});
          setOptError('');
        }
        return nextSig;
      });
      setConfirmationsCount((confList || []).length);
      setHasOptimized((confList || []).length > 0 || (cmoboHist || []).length > 0);
    } catch {
      // ignore
    }
    setFactorForm((prev) => ({
      ...prev,
      code: String.fromCharCode(65 + f.length),
    }));
    setRespForm((prev) => ({
      ...prev,
      code: `Y${r.length + 1}`,
    }));
  };

  const fetchRecommendations = async (studyId: number) => {
    setLoadingRecommendations(true);
    setRecommendError('');
    try {
      const recs = await api.recommendDesigns(studyId);
      setRecommendations(recs);
    } catch (err: any) {
      setRecommendError(err?.message || 'Failed to load design recommendations.');
    } finally {
      setLoadingRecommendations(false);
    }
  };

  useEffect(() => {
    if (selectedStudy) {
      setRecommendations([]);
      setRecommendError('');
      const obj = (selectedStudy.objective || '').toLowerCase();
      if (obj === 'screening' || obj === 'characterization') {
        setModelForm({
          main_effects: true,
          two_factor_interactions: true,
          quadratic_effects: false,
          higher_order_terms: false,
          blocking_effects: false,
        });
      } else {
        setModelForm({
          main_effects: true,
          two_factor_interactions: true,
          quadratic_effects: true,
          higher_order_terms: false,
          blocking_effects: false,
        });
      }
      setFactorEditMode(false);
      setEditingFactorId(null);
      setRespEditMode(false);
      setEditingRespId(null);
      setOptSolutions([]);
      setOptPredictions({});
      setOptError('');
      autoFitAttemptedSigRef.current = '';
      loadStudyDetails(selectedStudy);
    }
  }, [selectedStudy?.id]);

  useEffect(() => {
    const init: Record<string, number> = {};
    factors.forEach((f) => (init[f.code] = 0));
    setOptCoded(init);
  }, [factors, selectedStudy?.id]);

  const refreshAnalyses = async (targetStudyId = selectedStudy?.id) => {
    if (!targetStudyId) return;
    try {
      const analList = await api.listDoeAnalyses(targetStudyId);
      setAnalyses(analList || []);
      setHasAnalyses((analList || []).length > 0);
      const fittedList = (analList || []).filter((a: any) => Boolean(a?.results?.coefficients));
      setHasFittedModels(fittedList.length > 0);
      const nextSig = fittedList
        .map((a: any) => `${a.response_code}:${a.version ?? 1}`)
        .sort()
        .join('|');
      setModelVersionSignature((prev) => {
        if (prev !== nextSig) {
          setOptSolutions([]);
          setOptPredictions({});
          setOptError('');
        }
        return nextSig;
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!selectedStudy || (wizardStep !== 'execute' && wizardStep !== 'optimize')) return;
    refreshAnalyses(selectedStudy.id);
  }, [wizardStep, selectedStudy?.id]);

  const readiness = React.useMemo(
    () =>
      computeModelReadiness({
        factors,
        responses,
        runs,
        analyses,
        isFitting: isFittingModels,
      }),
    [factors, responses, runs, analyses, isFittingModels]
  );

  // Automatically fit & validate models for all configured responses once sufficient experimental data is available
  useEffect(() => {
    activeStudyIdRef.current = selectedStudy?.id ?? null;
    if (!selectedStudy || isFittingRef.current || responses.length === 0) return;
    const { sufficient, dataSignature } = hasSufficientExperimentalData(factors, responses, runs);
    if (!sufficient || !dataSignature) return;

    const fittedCodes = new Set(
      (analyses || []).filter((a: any) => Boolean(a?.results?.coefficients)).map((a: any) => a.response_code)
    );
    const missingAny = responses.some((r) => !fittedCodes.has(r.code));
    const attemptKey = `${selectedStudy.id}|${dataSignature}`;

    if (autoFitAttemptedSigRef.current === attemptKey) return;
    if (!missingAny && fittedCodes.size === responses.length) {
      autoFitAttemptedSigRef.current = attemptKey;
      return;
    }

    autoFitAttemptedSigRef.current = attemptKey;
    const targetStudyId = selectedStudy.id;
    const targetResponses = [...responses];

    const runAutoFit = async () => {
      isFittingRef.current = true;
      setIsFittingModels(true);
      try {
        for (const resp of targetResponses) {
          if (activeStudyIdRef.current !== targetStudyId) return;
          await api.analyzeDoeStudy(targetStudyId, {
            response_code: resp.code,
            transformation: 'None',
            main_effects: true,
            two_factor_interactions: true,
            quadratic_effects: true,
          });
        }
        if (activeStudyIdRef.current === targetStudyId) {
          await refreshAnalyses(targetStudyId);
          toast.success(`Automatically fitted and validated models for ${targetResponses.length} response(s)`);
        }
      } catch (err: any) {
        if (activeStudyIdRef.current === targetStudyId) {
          setOptError(err?.message || 'Automatic model fitting encountered an issue');
        }
      } finally {
        isFittingRef.current = false;
        setIsFittingModels(false);
      }
    };
    runAutoFit();
  }, [selectedStudy?.id, factors, responses, runs]);

  const handleFindOptimal = async () => {
    if (!selectedStudy || !readiness.canOptimize) return;
    setOptError('');
    setOptSnapping(true);
    try {
      const sols = await api.optimizeStudy(selectedStudy.id);
      setOptSolutions(sols);
      setHasOptimized(true);
      if (sols.length > 0) {
        setOptCoded(sols[0].coded_settings);
        setOptPredictions(sols[0].predicted_responses);
        toast.success(`Optimal settings found (Score = ${(sols[0].overall_desirability * 100).toFixed(0)}%)`);
      }
    } catch (e: any) {
      setOptError(e.message || 'Optimization failed');
    } finally {
      setOptSnapping(false);
    }
  };

  const startEditFactor = (f: DoeFactor) => {
    setEditingFactorId(f.id);
    setEditFactorForm({
      name: f.name || '',
      code: f.code || '',
      factor_type: f.factor_type || 'Continuous',
      unit: f.unit || '',
      low_level: f.low_level !== null && f.low_level !== undefined ? String(f.low_level) : '',
      center_level: f.center_level !== null && f.center_level !== undefined ? String(f.center_level) : '',
      high_level: f.high_level !== null && f.high_level !== undefined ? String(f.high_level) : '',
      levels_json: Array.isArray(f.levels_json) ? f.levels_json : [],
    });
  };

  const handleSaveEditFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudy || editingFactorId === null || !editFactorForm.name.trim()) return;
    const prevFactor = factors.find((f) => f.id === editingFactorId);
    const nextLow = editFactorForm.low_level !== '' ? Number(editFactorForm.low_level) : null;
    const nextHigh = editFactorForm.high_level !== '' ? Number(editFactorForm.high_level) : null;
    await api.updateDoeFactor(editingFactorId, {
      name: editFactorForm.name,
      code: editFactorForm.code,
      factor_type: editFactorForm.factor_type,
      unit: editFactorForm.unit,
      low_level: nextLow,
      center_level: editFactorForm.center_level !== '' ? Number(editFactorForm.center_level) : null,
      high_level: nextHigh,
      levels_json: editFactorForm.levels_json,
    });
    if (prevFactor) {
      const diffs = [];
      const u = editFactorForm.unit ? ` ${editFactorForm.unit}` : '';
      if (prevFactor.low_level !== nextLow) {
        diffs.push({
          label: `${editFactorForm.name} Low`,
          before: `${prevFactor.low_level ?? '—'}${u}`,
          after: `${nextLow ?? '—'}${u}`,
        });
      }
      if (prevFactor.high_level !== nextHigh) {
        diffs.push({
          label: `${editFactorForm.name} High`,
          before: `${prevFactor.high_level ?? '—'}${u}`,
          after: `${nextHigh ?? '—'}${u}`,
        });
      }
      if (diffs.length > 0) {
        appendStudyActivity(selectedStudy.id, {
          action: 'Bounds Adjusted',
          actor: 'Scientist',
          detail: `Updated operating bounds for ${editFactorForm.name} (${editFactorForm.code}).`,
          diffs,
        });
      }
    }
    setEditingFactorId(null);
    loadStudyDetails(selectedStudy);
  };

  const startEditResponse = (r: DoeResponse) => {
    setEditingRespId(r.id);
    setEditRespForm({
      name: r.name || '',
      code: r.code || '',
      unit: r.unit || '',
      goal: r.goal || 'Maximize',
      goal_justification: r.goal_justification || '',
    });
  };

  const handleSaveEditResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudy || editingRespId === null || !editRespForm.name.trim()) return;
    await api.updateDoeResponse(editingRespId, editRespForm);
    setEditingRespId(null);
    loadStudyDetails(selectedStudy);
  };

  useEffect(() => {
    if (wizardStep !== 'plan' || !selectedStudy || factors.length === 0) return;
    let cancelled = false;
    const syncPlan = async () => {
      setLoadingRecommendations(true);
      setRecommendError('');
      try {
        await api.upsertDoeModel(selectedStudy.id, {
          ...modelForm,
          custom_terms: [],
        });
        const recs = await api.recommendDesigns(selectedStudy.id);
        if (!cancelled) {
          setRecommendations(recs);
        }
      } catch (err: any) {
        if (!cancelled) {
          setRecommendError(err?.message || 'Failed to load design recommendations.');
        }
      } finally {
        if (!cancelled) {
          setLoadingRecommendations(false);
        }
      }
    };
    syncPlan();
    return () => {
      cancelled = true;
    };
  }, [
    wizardStep,
    selectedStudy?.id,
    factors.length,
    modelForm.main_effects,
    modelForm.two_factor_interactions,
    modelForm.quadratic_effects,
    modelForm.higher_order_terms,
    modelForm.blocking_effects,
  ]);

  const handleCreateStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateStudyError('');
    if (!studyForm.name.trim() || !studyForm.unit_operation_id) return;

    setCreatingStudy(true);
    try {
      const freshStudies = await api.listDoeStudies(projectId);
      setStudies(freshStudies);
      const alreadyHasStudy = freshStudies.some(
        (s) =>
          (s.status || '').toLowerCase() !== 'deleted' &&
          s.unit_operation_id === studyForm.unit_operation_id
      );
      if (alreadyHasStudy) {
        setCreateStudyError(
          'This unit operation already has a DoE study. Please choose another unit operation or duplicate the existing study.'
        );
        return;
      }

      const created = await api.createDoeStudy(projectId, studyForm);
      if (studyTemplate === 'biocatalysis') {
        const bioFactors = [
          { name: 'Temperature', code: 'A', unit: '°C', low_level: 25, center_level: 37, high_level: 50, justification: 'Controls enzymatic reaction rate and thermal stability / denaturation.' },
          { name: 'pH', code: 'B', unit: 'pH', low_level: 6.0, center_level: 7.2, high_level: 8.5, justification: 'Governs enzyme catalytic activity and substrate/product ionization.' },
          { name: 'Buffer Concentration', code: 'C', unit: 'mM', low_level: 20, center_level: 100, high_level: 200, justification: 'Controls buffering capacity, ionic strength, and aqueous solubility.' },
          { name: 'Enzyme Loading', code: 'D', unit: 'wt%', low_level: 0.5, center_level: 2.0, high_level: 5.0, justification: 'Impacts conversion rate, total turnover number (TTN), and catalyst cost.' },
          { name: 'Reaction Time', code: 'E', unit: 'h', low_level: 1, center_level: 4, high_level: 12, justification: 'Determines conversion completeness and space-time yield (STY).' },
        ];
        for (const f of bioFactors) {
          await api.createDoeFactor(created.id, {
            ...f,
            factor_type: 'Continuous',
            levels_json: [],
            is_hard_to_change: false,
            constraint_note: '',
            source: 'Biocatalysis Template',
            unit_operation_id: created.unit_operation_id,
          });
        }
        const bioResponses = [
          { name: 'Yield', code: 'Y1', unit: '%', goal: 'Maximize', weight: 5 },
          { name: 'ee', code: 'Y2', unit: '%', goal: 'Maximize', weight: 5 },
          { name: 'STY', code: 'Y3', unit: 'g/(L·h)', goal: 'Maximize', weight: 4 },
          { name: 'TTN', code: 'Y4', unit: 'mol product/mol enzyme', goal: 'Maximize', weight: 4 },
          { name: 'E-factor/PMI', code: 'Y5', unit: 'kg waste/kg API', goal: 'Minimize', weight: 3 },
          { name: 'Purity', code: 'Y6', unit: '%', goal: 'Maximize', weight: 5 },
        ];
        for (const r of bioResponses) {
          await api.createDoeResponse(created.id, {
            ...r,
            measurement_type: 'Continuous',
            analytical_method: '',
            lower_spec: null,
            upper_spec: null,
            target_value: null,
            goal_justification: 'Biocatalysis Template KPI',
            cqa_id: null,
          });
        }
      }
      setShowNewModal(false);
      setStudyForm((f) => ({ ...f, name: '' }));
      setStudyTemplate('generic');
      await loadStudies();
      setSelectedStudy(created);
      await loadStudyDetails(created);
      toast.success(
        studyTemplate === 'biocatalysis'
          ? `Biocatalysis study "${created.name}" created with preset factors & responses`
          : `Study "${created.name}" created`
      );
    } catch (err: any) {
      setCreateStudyError(err?.message || 'Failed to create DoE study.');
    } finally {
      setCreatingStudy(false);
    }
  };

  const handleAddFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudy || !factorForm.name.trim()) return;
    await api.createDoeFactor(selectedStudy.id, {
      name: factorForm.name,
      code: factorForm.code,
      factor_type: factorForm.factor_type,
      unit: factorForm.unit,
      low_level: factorForm.low_level ? Number(factorForm.low_level) : null,
      center_level: factorForm.center_level ? Number(factorForm.center_level) : null,
      high_level: factorForm.high_level ? Number(factorForm.high_level) : null,
      levels_json: factorForm.levels_json,
      is_hard_to_change: factorForm.is_hard_to_change,
      constraint_note: factorForm.constraint_note,
      source: factorForm.source,
      justification: factorForm.justification,
      unit_operation_id: selectedStudy.unit_operation_id,
    });
    setFactorForm((f) => ({ ...f, name: '', justification: '', levels_json: [] }));
    loadStudyDetails(selectedStudy);
  };

  const handleAddResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudy || !respForm.name.trim()) return;
    await api.createDoeResponse(selectedStudy.id, {
      name: respForm.name,
      code: respForm.code,
      unit: respForm.unit,
      analytical_method: respForm.analytical_method,
      lower_spec: null,
      upper_spec: null,
      target_value: null,
      goal: respForm.goal,
      weight: respForm.weight,
      cqa_id: null,
      measurement_type: respForm.measurement_type,
      goal_justification: respForm.goal_justification,
    });
    setRespForm((f) => ({ ...f, name: '', goal_justification: '' }));
    loadStudyDetails(selectedStudy);
  };

  const handleSelectDesign = async (designName: string) => {
    if (!selectedStudy) return;
    await api.updateDoeStudy(selectedStudy.id, {
      selected_design: designName,
      status: 'Designed',
    });
    await api.generateDesign(selectedStudy.id);
    const updatedStudies = await api.listDoeStudies(projectId);
    const refreshed = updatedStudies.find((s) => s.id === selectedStudy.id) || selectedStudy;
    setSelectedStudy(refreshed);
    setStudies(updatedStudies);
    await loadStudyDetails(refreshed);
    setWizardStep('matrix');
    appendStudyActivity(selectedStudy.id, {
      action: 'Matrix Generated',
      actor: 'Scientist',
      detail: `Generated randomized experimental matrix using ${designName}.`,
    });
    toast.success(`Experimental matrix generated (${designName})`, {
      description: 'Randomized run order is ready for review and export.',
      action: {
        label: 'View Plan',
        onClick: () => setWizardStep('plan'),
      },
    });
  };

  if (unitOps.length === 0) {
    return (
      <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-8 text-center text-sm text-[var(--text-secondary)]">
        Add unit operations in <strong>1. Process Flow</strong> first before creating a DoE study.
      </div>
    );
  }

  if (!selectedStudy) {
    return (
      <>
        <StudiesCommandCenter
          studies={studies}
          unitOps={unitOps}
          project={project}
          onNewStudy={() => openNewStudyModal()}
          onOpenStudy={(study, initialStep = 'factors') => {
            setWizardStep(initialStep);
            setSelectedStudy(study);
          }}
        />

        <ModalShell
          open={showNewModal}
          onClose={() => setShowNewModal(false)}
          labelledBy="create-doe-study-title"
          size="md"
        >
          <ModalHeader
            title="Step 7 · Create DoE Study"
            titleId="create-doe-study-title"
          />
          <form onSubmit={handleCreateStudy} className="flex flex-col min-h-0">
            <div className="px-6 py-2 space-y-4 overflow-y-auto">
              <FormField
                label="Unit Operation"
                htmlFor="doe-unit-op"
                required
                hint={
                  availableUnitOps.length > 0
                    ? 'Only unit operations without a DoE study are shown.'
                    : undefined
                }
              >
                {availableUnitOps.length === 0 ? (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-canvas)] px-3.5 py-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                    All unit operations already have a DoE study. To run another study on one of them, use{' '}
                    <strong>Duplicate</strong> on an existing study.
                  </div>
                ) : (
                  <select
                    id="doe-unit-op"
                    value={studyForm.unit_operation_id}
                    onChange={(e) => {
                      setCreateStudyError('');
                      setStudyForm({ ...studyForm, unit_operation_id: Number(e.target.value) });
                    }}
                    className="w-full h-12 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)](--color-primary)]/70 px-3.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  >
                    {availableUnitOps.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.sequence_order}. {u.name}
                      </option>
                    ))}
                  </select>
                )}
              </FormField>
              {createStudyError && (
                <p className="text-xs font-medium text-rose-700">{createStudyError}</p>
              )}

              <FormField label="Study Template" htmlFor="doe-template">
                <select
                  id="doe-template"
                  value={studyTemplate}
                  onChange={(e) => setStudyTemplate(e.target.value as 'generic' | 'biocatalysis')}
                  className="w-full h-12 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)](--color-primary)]/70 px-3.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                >
                  <option value="generic">Generic (blank study)</option>
                  <option value="biocatalysis">Biocatalysis (5 preset factors, 6 KPI responses)</option>
                </select>
                {studyTemplate === 'biocatalysis' && (
                  <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    Auto-adds editable factors (Temperature, pH, Buffer Conc., Enzyme Loading, Reaction Time) and responses (Yield %, ee %, STY, TTN, E-factor/PMI, Purity %).
                  </p>
                )}
              </FormField>

              <FormField label="Study Name" htmlFor="doe-study-name" required>
                <input
                  id="doe-study-name"
                  required
                  value={studyForm.name}
                  onChange={(e) => setStudyForm({ ...studyForm, name: e.target.value })}
                  placeholder="e.g., Coupling Reaction Optimization"
                  className="w-full h-12 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)](--color-primary)]/70 px-3.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Experimental Objective" htmlFor="doe-objective" required>
                  <select
                    id="doe-objective"
                    value={studyForm.objective}
                    onChange={(e) => setStudyForm({ ...studyForm, objective: e.target.value })}
                    className="w-full h-12 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)](--color-primary)]/70 px-3.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  >
                    <option>Screening</option>
                    <option>Characterization</option>
                    <option>Optimization</option>
                    <option>Robustness</option>
                    <option>Mixture</option>
                    <option>Custom</option>
                  </select>
                </FormField>
                <FormField
                  label="Expected number of runs"
                  htmlFor="doe-run-budget"
                >
                  <NumericInput
                    id="doe-run-budget"
                    allowDecimal={false}
                    min={4}
                    value={studyForm.run_budget}
                    onChange={(v) =>
                      setStudyForm({ ...studyForm, run_budget: v === '' ? 4 : Number(v) })
                    }
                    className="w-full h-12 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)](--color-primary)]/70 px-3.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </FormField>
              </div>
            </div>

            <ModalFooter
              onCancel={() => setShowNewModal(false)}
              submitLabel="Create Study"
              submitting={creatingStudy}
              disabled={availableUnitOps.length === 0}
            />
          </form>
        </ModalShell>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="card-surface overflow-hidden">
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              onClick={() => setSelectedStudy(null)}
              className="text-xs font-medium text-[var(--color-primary-text)] hover:underline mb-1.5 cursor-pointer btn-press inline-flex items-center gap-1"
            >
              ← All DoE Studies
            </button>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">{selectedStudy.name}</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary-text)] border border-[var(--color-primary-border)] font-medium">
                {selectedStudy.objective}
              </span>
              {selectedStudy.selected_design && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {selectedStudy.selected_design}
                </span>
              )}
              <GuideButton
                guideId={
                  (
                    {
                      factors: 'step-factors',
                      responses: 'step-responses',
                      plan: 'step-plan-design',
                      matrix: 'step-matrix',
                      execute: 'step-execution',
                      analyze: 'step-analysis',
                      optimize: 'step-optimize',
                    } as const
                  )[wizardStep]
                }
                stepAnalysisContext={
                  wizardStep === 'analyze'
                    ? {
                        factors: factors.map((f) => ({
                          code: f.code,
                          name: f.name,
                          unit: f.unit ?? null,
                          type: f.factor_type ?? null,
                          low: f.low_level ?? null,
                          center: f.center_level ?? null,
                          high: f.high_level ?? null,
                        })),
                      }
                    : undefined
                }
              />
            </div>
          </div>

          {(() => {
            const steps = [
              { id: 'factors', label: 'Step 8 · Factors', icon: Sliders, done: factors.length > 0 },
              { id: 'responses', label: 'Step 9 · Responses', icon: Target, done: responses.length > 0 },
              { id: 'plan', label: 'Step 10 · Plan & Design', icon: Calculator, done: Boolean(selectedStudy.selected_design) },
              { id: 'matrix', label: 'Step 11 · Matrix', icon: Table, done: runs.length > 0 },
              { id: 'execute', label: 'Step 12 · Execution', icon: CheckCircle2, done: runs.some((r) => r.run_status === 'Completed') },
              { id: 'analyze', label: 'Step 13 · Analysis', icon: Sparkles, done: hasAnalyses },
              { id: 'optimize', label: 'Step 14 · Optimize', icon: Target, done: hasOptimized },
            ];
            const activeIndex = Math.max(0, steps.findIndex((st) => st.id === wizardStep));
            const completedCount = steps.filter((st) => st.done).length;
            const progressPct = Math.round((completedCount / steps.length) * 100);

            return (
              <div className="w-full lg:w-auto space-y-2">
                <nav aria-label="DOE Workflow Progress" className="flex items-center flex-wrap gap-1.5">
                  {steps.map((s, idx) => {
                    const Icon = s.icon;
                    const isActive = wizardStep === s.id;
                    const isUpcoming = !isActive && !s.done && idx > activeIndex;
                    return (
                      <React.Fragment key={s.id}>
                        <button
                          onClick={() => setWizardStep(s.id as typeof wizardStep)}
                          aria-current={isActive ? 'step' : undefined}
                          className={`relative btn-press min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 ${
                            isActive
                              ? 'text-white'
                              : s.done
                                ? 'bg-emerald-50/90 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100/70'
                                : isUpcoming
                                  ? 'bg-[var(--surface-canvas)] text-[var(--text-secondary)] border border-[var(--border)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="doe-active-step-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-lg bg-[var(--color-primary)] shadow-sm shadow-[var(--shadow-xs)] ring-2 ring-[var(--color-primary)]"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            {s.done && !isActive ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{s.label}</span>
                          </span>
                        </button>
                        {idx < steps.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={`hidden xl:block w-3 h-px transition-colors ${
                              s.done ? 'bg-emerald-300' : 'bg-[var(--surface-subtle)]'
                            }`}
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </nav>
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300 ease-out"
                      style={{ width: `${Math.max(8, progressPct)}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums shrink-0">
                    {completedCount}/{steps.length} complete
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        <ChemistryContextBanner
          study={selectedStudy}
          unitOp={unitOps.find((u) => u.id === selectedStudy.unit_operation_id)}
          projectScale={projectScale}
          productId={productId}
          factors={factors}
          responses={responses}
        />
      </div>

      {wizardStep === 'factors' && (
        <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                Step 8 · Define Factors (Actual & Coded Levels)
              </h3>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Specify input factors, coded symbols, and actual experimental levels (-1 / 0 / +1).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                {factors.length} {factors.length === 1 ? 'factor' : 'factors'}
              </span>
              <button
                type="button"
                disabled={importingFactors}
                onClick={async () => {
                  const updated = await importFactorsFromFmea(selectedStudy, factors, false);
                  setFactors(updated);
                  setFactorForm((prev) => ({
                    ...prev,
                    code: String.fromCharCode(65 + updated.length),
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {importingFactors ? 'Importing...' : 'Import from FMEA'}
              </button>
              <ImportGuideButton guideKey="fmea" />
              <button
                type="button"
                onClick={() => {
                  setFactorEditMode((v) => !v);
                  setEditingFactorId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${factorEditMode
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                    : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
                  }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                {factorEditMode ? 'Done Editing' : 'Edit Factors'}
              </button>
            </div>
          </div>

          {factorImportNotice && (
            <div className="mb-4 rounded-lg border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3.5 py-2 text-xs text-[var(--color-primary)] flex items-center justify-between gap-2">
              <span>{factorImportNotice}</span>
              <button
                type="button"
                onClick={() => setFactorImportNotice('')}
                className="text-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(factorEditMode || factors.length === 0) && (
            <form onSubmit={handleAddFactor} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Factor Name *</label>
                <input
                  required
                  placeholder="e.g., Reaction Temperature"
                  value={factorForm.name}
                  onChange={(e) => setFactorForm({ ...factorForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Code *</label>
                <input
                  required
                  placeholder="A, B..."
                  value={factorForm.code}
                  onChange={(e) => setFactorForm({ ...factorForm, code: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Type</label>
                <select
                  value={factorForm.factor_type}
                  onChange={(e) => setFactorForm({ ...factorForm, factor_type: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                >
                  <option>Continuous</option>
                  <option>Categorical</option>
                  <option>Block</option>
                  <option>Discrete</option>
                  <option>Mixture</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit</label>
                <input
                  placeholder="e.g., °C, wt%, eq"
                  value={factorForm.unit}
                  onChange={(e) => setFactorForm({ ...factorForm, unit: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              {factorForm.factor_type === 'Categorical' || factorForm.factor_type === 'Discrete' ? (
                <div className="md:col-span-9 space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Categorical Levels (Pills)
                  </label>
                  <CategoricalPillsEditor
                    levels={factorForm.levels_json}
                    onChange={(next) => setFactorForm({ ...factorForm, levels_json: next })}
                  />
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tip: Use Categorical levels when comparing alternatives (e.g., N₂ vs. Air). If a condition is always held constant (e.g., N₂ inerting), record it in Step 3 (CMAs &amp; CPPs) as a Fixed Control Parameter instead.
                  </p>
                </div>
              ) : (
                <>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Low (-1)</label>
                    <NumericInput
                      allowNegative
                      placeholder="Low (-1)"
                      value={factorForm.low_level}
                      onChange={(v) => setFactorForm({ ...factorForm, low_level: v })}
                      className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)] tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Center (0)</label>
                    <NumericInput
                      allowNegative
                      placeholder="Center (0)"
                      value={factorForm.center_level}
                      onChange={(v) => setFactorForm({ ...factorForm, center_level: v })}
                      className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)] tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">High (+1)</label>
                    <NumericInput
                      allowNegative
                      placeholder="High (+1)"
                      value={factorForm.high_level}
                      onChange={(v) => setFactorForm({ ...factorForm, high_level: v })}
                      className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)] tabular-nums"
                    />
                  </div>
                </>
              )}
              <div className="md:col-span-3 flex items-end">
                <button
                  type="submit"
                  className="btn-press min-h-[44px] sm:min-h-0 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add Factor
                </button>
              </div>
              {factorForm.factor_type !== 'Categorical' && factorForm.factor_type !== 'Discrete' && (
                <div className="md:col-span-12 pt-2 border-t border-[var(--border)]">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Safe Operating Range Preview
                    {(selectedStudy.selected_design || '').toLowerCase().includes('central composite') && (
                      <span className="ml-2 text-amber-700 font-semibold">
                        · Circumscribed CCD Axial (±α) zone highlighted in amber
                      </span>
                    )}
                  </div>
                  <ContinuousRangeBar
                    low={factorForm.low_level !== '' ? Number(factorForm.low_level) : null}
                    center={factorForm.center_level !== '' ? Number(factorForm.center_level) : null}
                    high={factorForm.high_level !== '' ? Number(factorForm.high_level) : null}
                    unit={factorForm.unit}
                    showAxial={(selectedStudy.selected_design || '').toLowerCase().includes('central composite')}
                    alpha={Math.pow(2, Math.min(Math.max(1, factors.length), 4) / 4)}
                  />
                </div>
              )}
            </form>
          )}

          {factors.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2 bg-[var(--surface-canvas)] border-b border-[var(--border)] text-[11px] text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-secondary)]">Range Guide:</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 h-2 rounded-full bg-emerald-300 border border-emerald-500/60" />
                  <span>Normal operating range (Low to High)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />
                  <span>Center / Target value</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 h-2 rounded-full bg-amber-300 border border-amber-400/80" />
                  <span>Extended test limits (Min/Max)</span>
                </span>
              </div>
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-16">Code</th>
                    <th className="py-3 px-3 min-w-[180px]">Factor</th>
                    <th className="py-3 px-3 w-32">Type</th>
                    <th className="py-3 px-3 min-w-[340px]">Operating Range / Levels</th>
                    <th className="py-3 px-3 w-24">Unit</th>
                    {factorEditMode && (
                      <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {factors.map((f) => {
                    if (editingFactorId === f.id) {
                      return (
                        <tr key={f.id} className="bg-[var(--color-primary-soft)]">
                          <td colSpan={8} className="p-4">
                            <form onSubmit={handleSaveEditFactor} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Code</label>
                                <input
                                  required
                                  value={editFactorForm.code}
                                  onChange={(e) => setEditFactorForm({ ...editFactorForm, code: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-3">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Factor Name *</label>
                                <input
                                  required
                                  value={editFactorForm.name}
                                  onChange={(e) => setEditFactorForm({ ...editFactorForm, name: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Type</label>
                                <select
                                  value={editFactorForm.factor_type}
                                  onChange={(e) => setEditFactorForm({ ...editFactorForm, factor_type: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                                >
                                  <option>Continuous</option>
                                  <option>Categorical</option>
                                  <option>Discrete</option>
                                  <option>Mixture</option>
                                </select>
                              </div>
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Low</label>
                                <NumericInput
                                  allowNegative
                                  value={editFactorForm.low_level}
                                  onChange={(v) => setEditFactorForm({ ...editFactorForm, low_level: v })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Center</label>
                                <NumericInput
                                  allowNegative
                                  value={editFactorForm.center_level}
                                  onChange={(v) => setEditFactorForm({ ...editFactorForm, center_level: v })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">High</label>
                                <NumericInput
                                  allowNegative
                                  value={editFactorForm.high_level}
                                  onChange={(v) => setEditFactorForm({ ...editFactorForm, high_level: v })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit</label>
                                <input
                                  value={editFactorForm.unit}
                                  onChange={(e) => setEditFactorForm({ ...editFactorForm, unit: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-2 flex items-center justify-end gap-2">
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingFactorId(null)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" /> Cancel
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={f.id} className="hover:bg-[var(--surface-canvas)] transition-colors">
                        <td className="py-3 pl-4 pr-2">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold text-xs">
                            {f.code}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{f.name}</span>
                            {f.source === 'FMEA High Risk' && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)]">
                                From FMEA
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-block text-xs px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium">
                            {f.factor_type}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {f.factor_type === 'Categorical' || f.factor_type === 'Discrete' ? (
                            <div className="flex flex-wrap gap-1.5">
                              {(f.levels_json || []).length > 0 ? (
                                f.levels_json.map((lvl, idx) => (
                                  <span
                                    key={lvl}
                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${getCategoricalPillClass(
                                      idx
                                    )}`}
                                  >
                                    {lvl}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-[var(--text-secondary)]">No levels added</span>
                              )}
                            </div>
                          ) : (
                            <ContinuousRangeBar
                              low={f.low_level}
                              center={f.center_level}
                              high={f.high_level}
                              unit={f.unit}
                              showAxial={(selectedStudy.selected_design || '').toLowerCase().includes('central composite')}
                              alpha={Math.pow(2, Math.min(Math.max(1, factors.length), 4) / 4)}
                            />
                          )}
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)]">{f.unit || '—'}</td>
                        {factorEditMode && (
                          <td className="py-3 pl-2 pr-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEditFactor(f)}
                                title="Edit factor"
                                aria-label="Edit factor"
                                className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteDoeFactor(f.id);
                                  loadStudyDetails(selectedStudy);
                                }}
                                title="Delete factor"
                                aria-label="Delete factor"
                                className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {wizardStep === 'responses' && (
        <div className="bg-[var(--surface-card)] rounded-xl border border-[var(--border)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                Step 9 · Define Responses & Optimization Goals
              </h3>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Specify measured responses, units, optimization goals, and scientific justification.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                {responses.length} {responses.length === 1 ? 'response' : 'responses'}
              </span>
              <button
                type="button"
                disabled={importingResponses}
                onClick={async () => {
                  const updated = await importResponsesFromCqas(selectedStudy, responses, false);
                  setResponses(updated);
                  setRespForm((prev) => ({
                    ...prev,
                    code: `Y${updated.length + 1}`,
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {importingResponses ? 'Importing...' : 'Import from CQAs'}
              </button>
              <ImportGuideButton guideKey="cqa" />
              <button
                type="button"
                onClick={() => {
                  setRespEditMode((v) => !v);
                  setEditingRespId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${respEditMode
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-border)] hover:bg-[var(--color-primary-hover)]'
                    : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-canvas)]'
                  }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                {respEditMode ? 'Done Editing' : 'Edit Responses'}
              </button>
            </div>
          </div>

          {respImportNotice && (
            <div className="mb-4 rounded-lg border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] px-3.5 py-2 text-xs text-[var(--color-primary)] flex items-center justify-between gap-2">
              <span>{respImportNotice}</span>
              <button
                type="button"
                onClick={() => setRespImportNotice('')}
                className="text-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(respEditMode || responses.length === 0) && (
            <form onSubmit={handleAddResponse} className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-6 bg-[var(--surface-canvas)] p-4 rounded-xl border border-[var(--border)]">
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Response Name *</label>
                <input
                  required
                  placeholder="e.g., Propofol Purity / Conversion"
                  value={respForm.name}
                  onChange={(e) => setRespForm({ ...respForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Code *</label>
                <input
                  required
                  placeholder="Y1, Y2..."
                  value={respForm.code}
                  onChange={(e) => setRespForm({ ...respForm, code: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit</label>
                <input
                  placeholder="e.g., %, ppm, µm"
                  value={respForm.unit}
                  onChange={(e) => setRespForm({ ...respForm, unit: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Optimization Goal</label>
                <select
                  value={respForm.goal}
                  onChange={(e) => setRespForm({ ...respForm, goal: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                >
                  <option>Maximize</option>
                  <option>Minimize</option>
                  <option>Target</option>
                  <option>Within range</option>
                </select>
              </div>
              <div className="md:col-span-9">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Goal Scientific Justification</label>
                <input
                  placeholder="Why this response and optimization direction matter for product quality"
                  value={respForm.goal_justification}
                  onChange={(e) => setRespForm({ ...respForm, goal_justification: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                />
              </div>
              <div className="md:col-span-3 flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add Response
                </button>
              </div>
            </form>
          )}

          {responses.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-canvas)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-16">Code</th>
                    <th className="py-3 px-3 min-w-[200px]">Response</th>
                    <th className="py-3 px-3 w-32">Goal</th>
                    <th className="py-3 px-3 w-24">Unit</th>
                    <th className="py-3 px-3 min-w-[240px]">Scientific Justification</th>
                    {respEditMode && (
                      <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {responses.map((r) => {
                    if (editingRespId === r.id) {
                      return (
                        <tr key={r.id} className="bg-[var(--color-primary-soft)]">
                          <td colSpan={6} className="p-4">
                            <form onSubmit={handleSaveEditResponse} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Code</label>
                                <input
                                  required
                                  value={editRespForm.code}
                                  onChange={(e) => setEditRespForm({ ...editRespForm, code: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-4">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Response Name *</label>
                                <input
                                  required
                                  value={editRespForm.name}
                                  onChange={(e) => setEditRespForm({ ...editRespForm, name: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Goal</label>
                                <select
                                  value={editRespForm.goal}
                                  onChange={(e) => setEditRespForm({ ...editRespForm, goal: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-sm bg-[var(--surface-card)]"
                                >
                                  <option>Maximize</option>
                                  <option>Minimize</option>
                                  <option>Target</option>
                                  <option>Within range</option>
                                </select>
                              </div>
                              <div className="md:col-span-1">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Unit</label>
                                <input
                                  value={editRespForm.unit}
                                  onChange={(e) => setEditRespForm({ ...editRespForm, unit: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Justification</label>
                                <input
                                  placeholder="Justification"
                                  value={editRespForm.goal_justification}
                                  onChange={(e) => setEditRespForm({ ...editRespForm, goal_justification: e.target.value })}
                                  className="w-full rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm bg-[var(--surface-card)]"
                                />
                              </div>
                              <div className="md:col-span-2 flex items-center justify-end gap-2">
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRespId(null)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-secondary)] text-xs font-medium hover:bg-[var(--surface-canvas)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" /> Cancel
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={r.id} className="hover:bg-[var(--surface-canvas)] transition-colors align-top">
                        <td className="py-3 pl-4 pr-2">
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold text-xs">
                            {r.code}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{r.name}</span>
                            {r.cqa_id !== null && r.cqa_id !== undefined && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)]">
                                From CQA
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap ${r.goal === 'Maximize'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : r.goal === 'Minimize'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)]'
                              }`}
                          >
                            {r.goal}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-medium text-[var(--text-secondary)]">{r.unit || '—'}</td>
                        <td className="py-3 px-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                          {r.goal_justification || '—'}
                        </td>
                        {respEditMode && (
                          <td className="py-3 pl-2 pr-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEditResponse(r)}
                                title="Edit response"
                                aria-label="Edit response"
                                className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteDoeResponse(r.id);
                                  loadStudyDetails(selectedStudy);
                                }}
                                title="Delete response"
                                aria-label="Delete response"
                                className="text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {wizardStep === 'plan' && (
        <ExperimentalPlanSetup
          selectedStudy={selectedStudy}
          factors={factors}
          modelForm={modelForm}
          setModelForm={setModelForm}
          recommendations={recommendations}
          loadingRecommendations={loadingRecommendations}
          recommendError={recommendError}
          onRetryRecommendations={() => fetchRecommendations(selectedStudy.id)}
          onConfirmDesign={handleSelectDesign}
          onGoToFactors={() => setWizardStep('factors')}
        />
      )}

      {wizardStep === 'matrix' && (
        <div className="space-y-6 animate-step-in">

          {/* Step 15: Experimental Matrix */}
          {runs.length === 0 ? (
            <div className="card-surface p-10 text-center flex flex-col items-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center">
                <Table className="w-5 h-5" />
              </div>
              <p className="text-sm text-[var(--text-secondary)] max-w-md">
                No experimental matrix has been generated yet. Confirm your experimental plan in Step 10 to build your randomized run table.
              </p>
              <button
                type="button"
                onClick={() => setWizardStep('plan')}
                className="btn-press px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer shadow-xs"
              >
                Go to Step 10 · Plan &amp; Design
              </button>
            </div>
          ) : (
            <ExperimentMatrixTable
              selectedStudy={selectedStudy}
              runs={runs}
              factors={factors}
              showCoded={showCoded}
              setShowCoded={setShowCoded}
            />
          )}
        </div>
      )}

      {wizardStep === 'execute' && (
        <div className="space-y-6 animate-step-in">
          {runs.length === 0 ? (
            <div className="card-surface p-10 text-center flex flex-col items-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-sm text-[var(--text-secondary)] max-w-md">
                Generate your experimental matrix in Step 10 before logging batch IDs and measured lab responses.
              </p>
              <button
                type="button"
                onClick={() => setWizardStep('plan')}
                className="btn-press px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] cursor-pointer shadow-xs"
              >
                Go to Step 10 · Plan &amp; Design
              </button>
            </div>
          ) : (
            <ExecutionDataTable
              selectedStudy={selectedStudy}
              runs={runs}
              factors={factors}
              responses={responses}
              onRefreshStudy={loadStudyDetails}
            />
          )}

          <OptimalProcessSettingsCard
            key={`opt-${selectedStudy.id}-${modelVersionSignature}`}
            factors={factors}
            responses={responses}
            solutions={optSolutions}
            snapping={optSnapping}
            error={optError}
            hasFittedModels={hasFittedModels}
            readiness={readiness}
            onFindOptimal={handleFindOptimal}
          />
        </div>
      )}

      {wizardStep === 'analyze' && (
        <Phase6AnalysisPanel
          studyId={selectedStudy.id}
          responses={responses}
          runs={runs}
          factors={factors}
          readiness={readiness}
          onAnalysesUpdated={() => refreshAnalyses(selectedStudy.id)}
          initialResponseCode={focusResponseCode}
        />
      )}

      {wizardStep === 'optimize' && (
        <Phase7OptimizationPanel
          studyId={selectedStudy.id}
          productId={productId}
          factors={factors}
          onOptimized={() => setHasOptimized(true)}
          sharedCoded={optCoded}
          sharedPredictions={optPredictions}
          onSharedCodedChange={setOptCoded}
          onSharedPredictionsChange={setOptPredictions}
          onSetOptimalConditions={handleFindOptimal}
          snapping={optSnapping}
          readiness={readiness}
          initialSolution={optSolutions[0] ?? null}
          analyses={analyses}
          modelVersion={modelVersionSignature || 'v1'}
          confirmationsCount={confirmationsCount}
          onNavigateToStep={(step, responseCode) => {
            setFocusResponseCode(responseCode);
            setWizardStep(step);
          }}
        />
      )}
    </div>
  );
};
