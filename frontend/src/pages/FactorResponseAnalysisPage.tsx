import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { api, type DoeFactor, type DoeResponse } from '../api/client';
import { Phase6AnalysisPanel } from '../components/Phase6AnalysisPanel';
import { CardGridSkeleton, EmptyState, ErrorBanner } from '../components/ui';

export const FactorResponseAnalysisPage: React.FC = () => {
  const { studyId: paramStudyId } = useParams();
  const [searchParams] = useSearchParams();
  const studyId = Number(paramStudyId || searchParams.get('studyId') || 0);

  const [factors, setFactors] = useState<DoeFactor[]>([]);
  const [responses, setResponses] = useState<DoeResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!studyId) return;
    setLoading(true);
    setError(null);
    Promise.all([api.listDoeFactors(studyId), api.listDoeResponses(studyId)])
      .then(([f, r]) => {
        setFactors(f || []);
        setResponses(r || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load study analysis');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [studyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!studyId) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-5 h-5" />}
        title="No DoE study selected"
        description="Select a DoE study from the DoE Studies page to inspect factor-response analysis and diagnostics."
      />
    );
  }

  if (loading) {
    return <CardGridSkeleton count={2} columns="grid-cols-1 md:grid-cols-2" />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-4">
      <Phase6AnalysisPanel studyId={studyId} factors={factors} responses={responses} />
    </div>
  );
};
