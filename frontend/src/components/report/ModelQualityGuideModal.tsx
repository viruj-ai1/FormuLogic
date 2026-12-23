import React from 'react';
import type { ReportFactor } from '../../types/report';
import { GuideModal } from '../../guides/GuideModal';
import type { GuideCoefficientSample } from '../../guides/stepAnalysisGuide';
import type { GuideTabId } from './modelQualityGuideContent';

export type { GuideCoefficientSample };

export interface ModelQualityGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: GuideTabId;
  factors: ReportFactor[];
  sampleCoefficients?: GuideCoefficientSample[];
  sampleResponseName?: string;
}

export const ModelQualityGuideModal: React.FC<ModelQualityGuideModalProps> = ({
  open,
  onClose,
  initialTab = 'metrics',
  factors,
  sampleCoefficients = [],
  sampleResponseName,
}) => (
  <GuideModal
    guideId="step-analysis"
    open={open}
    onClose={onClose}
    initialTabId={initialTab}
    stepAnalysisContext={{
      factors,
      sampleCoefficients,
      sampleResponseName,
    }}
  />
);
