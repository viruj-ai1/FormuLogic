import React, { useEffect, useMemo, useState } from 'react';
import {
  api,
  getStudyModelDiagnostics,
  type DoeFactor,
  type DoeResponse,
  type DoeRun,
  type ModelDiagnosticItem,
} from '../api/client';
import { FactorResponseExplorer } from './FactorResponseExplorer';
import { AnovaModelQualityCard } from './AnovaModelQualityCard';
import type { FittedResponseModel } from './PredictionProfilerGrid';
import type { ModelReadinessInfo } from '../utils/modelReadiness';

export const Phase6AnalysisPanel: React.FC<{
  studyId: number;
  responses: DoeResponse[];
  runs?: DoeRun[];
  factors?: DoeFactor[];
  readiness?: ModelReadinessInfo;
  onAnalysesUpdated?: () => void;
  initialResponseCode?: string;
}> = ({ studyId, responses, factors = [], initialResponseCode }) => {
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [diagnostics, setDiagnostics] = useState<ModelDiagnosticItem[]>([]);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [selectedRespCode, setSelectedRespCode] = useState<string>(
    initialResponseCode || responses[0]?.code || ''
  );

  useEffect(() => {
    if (initialResponseCode && responses.some((r) => r.code === initialResponseCode)) {
      setSelectedRespCode(initialResponseCode);
    }
  }, [initialResponseCode, responses]);

  useEffect(() => {
    if (responses.length > 0 && !responses.some((r) => r.code === selectedRespCode)) {
      setSelectedRespCode(responses[0].code);
    }
  }, [responses, selectedRespCode]);

  useEffect(() => {
    api
      .listDoeAnalyses(studyId)
      .then((list) => setAnalyses(list || []))
      .catch(() => {});
  }, [studyId]);

  useEffect(() => {
    let cancelled = false;
    setDiagLoading(true);
    setDiagError(null);
    getStudyModelDiagnostics(studyId)
      .then((res) => {
        if (!cancelled) setDiagnostics(res || []);
      })
      .catch((err: any) => {
        if (!cancelled) setDiagError(err?.message || 'Failed to load model diagnostics.');
      })
      .finally(() => {
        if (!cancelled) setDiagLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studyId, analyses.length]);

  const fittedModels: FittedResponseModel[] = useMemo(() => {
    const map = new Map<string, any>();
    analyses.forEach((a) => {
      if (a?.results?.coefficients) {
        map.set(a.response_code, a);
      }
    });
    return Array.from(map.values()).map((a) => ({
      response_code: a.response_code,
      coefficients: a.results.coefficients,
      rmse: Number(a.results?.quality?.rmse || 0),
    }));
  }, [analyses]);

  return (
    <div className="space-y-6">
      <FactorResponseExplorer
        factors={factors}
        responses={responses}
        models={fittedModels}
        selectedRespCode={selectedRespCode}
        onSelectRespCode={setSelectedRespCode}
      />
      <AnovaModelQualityCard
        responses={responses}
        factors={factors}
        selectedRespCode={selectedRespCode}
        onSelectRespCode={setSelectedRespCode}
        diagnostics={diagnostics}
        loading={diagLoading}
        error={diagError}
      />
    </div>
  );
};
