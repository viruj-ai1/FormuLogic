import React, { useEffect, useState } from 'react';
import { Shield, FileText, Printer, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';

export const Phase8ReportPanel: React.FC<{ projectId: number }> = ({ projectId }) => {
  const [cs, setCs] = useState({
    material_controls: '',
    cpp_operating_ranges: '',
    in_process_controls: '',
    finished_api_specs: '',
    analytical_monitoring: '',
    process_monitoring: '',
    approval_status: 'Draft',
    approved_by: '',
  });
  const [report, setReport] = useState<any | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [confStudyId, setConfStudyId] = useState<number>(0);
  const [confirmations, setConfirmations] = useState<any[]>([]);
  const [studyFactors, setStudyFactors] = useState<any[]>([]);
  const [studyRuns, setStudyRuns] = useState<any[]>([]);
  const [studyAnalyses, setStudyAnalyses] = useState<any[]>([]);
  const [confForm, setConfForm] = useState({
    run_type: 'Predicted Optimum',
    pred_y1: '90.0',
    obs_y1: '89.5',
    notes: '',
  });

  useEffect(() => {
    api.getControlStrategy(projectId).then((d) => setCs((prev) => ({ ...prev, ...d })));
    api.getProjectReport(projectId).then((rep) => {
      setReport(rep);
      if (rep?.doe_studies?.length > 0) {
        const sid = rep.doe_studies[0].id;
        setConfStudyId(sid);
      }
    });
  }, [projectId]);

  useEffect(() => {
    if (!confStudyId) return;
    Promise.all([
      api.listConfirmations(confStudyId),
      api.listDoeFactors(confStudyId),
      api.listDoeRuns(confStudyId),
      api.listDoeAnalyses(confStudyId),
    ])
      .then(([confs, facs, runs, anals]) => {
        setConfirmations(confs);
        setStudyFactors(facs);
        setStudyRuns(runs);
        setStudyAnalyses(anals);
      })
      .catch(() => {});
  }, [confStudyId]);

  const handleAddConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confStudyId) return;
    await api.createConfirmation(confStudyId, {
      run_type: confForm.run_type,
      factor_settings: {},
      predicted_responses: { Y1: Number(confForm.pred_y1) },
      observed_responses: { Y1: Number(confForm.obs_y1) },
      notes: confForm.notes,
    });
    setConfirmations(await api.listConfirmations(confStudyId));
    setConfForm((f) => ({ ...f, notes: '' }));
  };

  const handleSaveCs = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await api.upsertControlStrategy(projectId, cs);
    setCs(updated);
    setSavedMsg('Control strategy saved.');
    setTimeout(() => setSavedMsg(''), 3000);
    api.getProjectReport(projectId).then(setReport);
  };

  return (
    <div className="space-y-6">
      {/* Step 31: Confirmation Experiments */}
      {confStudyId > 0 && (
        <div className="card-surface p-6 no-print">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">
            Step 31 · Confirmation Experiments
          </h2>
          <form onSubmit={handleAddConfirmation} className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <select
              value={confForm.run_type}
              onChange={(e) => setConfForm({ ...confForm, run_type: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option>Predicted Optimum</option>
              <option>Boundary Condition</option>
              <option>Operating Point</option>
              <option>Robust Setpoint</option>
            </select>
            <input
              type="number"
              step="any"
              placeholder="Predicted Y1"
              value={confForm.pred_y1}
              onChange={(e) => setConfForm({ ...confForm, pred_y1: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            />
            <input
              type="number"
              step="any"
              placeholder="Observed Y1"
              value={confForm.obs_y1}
              onChange={(e) => setConfForm({ ...confForm, obs_y1: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            />
            <input
              placeholder="Verification notes"
              value={confForm.notes}
              onChange={(e) => setConfForm({ ...confForm, notes: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
            >
              Record Confirmation
            </button>
          </form>
          {confirmations.length > 0 && (
            <div className="space-y-1.5 text-xs">
              {confirmations.map((c) => (
                <div key={c.id} className="border border-slate-200 rounded p-2.5 flex justify-between">
                  <span className="font-medium text-slate-800">{c.run_type}</span>
                  <span className="font-mono text-slate-600">
                    Pred: {JSON.stringify(c.predicted_responses)} · Obs: {JSON.stringify(c.observed_responses)} · Err: {JSON.stringify(c.prediction_errors)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 32: Control Strategy */}
      <div className="card-surface p-6 no-print">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Shield className="w-5 h-5 text-indigo-600" />
              Step 32 · Pharmaceutical Control Strategy (ICH Q11)
            </h2>
            <p className="text-xs text-slate-500">
              Connect established DOE knowledge to material controls, CPP ranges, IPCs, and monitoring.
            </p>
          </div>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> {savedMsg}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveCs} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: 'material_controls', label: 'Material Controls (CMAs)' },
            { key: 'cpp_operating_ranges', label: 'CPP Operating Ranges' },
            { key: 'in_process_controls', label: 'In-Process Controls (IPCs)' },
            { key: 'finished_api_specs', label: 'Finished API Specifications' },
            { key: 'analytical_monitoring', label: 'Analytical Monitoring' },
            { key: 'process_monitoring', label: 'Continued Process Verification / Monitoring' },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-medium text-slate-700 mb-1">{f.label}</label>
              <textarea
                rows={2}
                value={(cs as any)[f.key] || ''}
                onChange={(e) => setCs({ ...cs, [f.key]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          ))}
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <select
                value={cs.approval_status}
                onChange={(e) => setCs({ ...cs, approval_status: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                <option>Draft</option>
                <option>Approved</option>
              </select>
              <input
                placeholder="Approved by (QA / Process Lead)"
                value={cs.approved_by || ''}
                onChange={(e) => setCs({ ...cs, approved_by: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
            >
              Save Control Strategy
            </button>
          </div>
        </form>
      </div>

      {/* Step 33: Final Development Report (Print-Ready QA/RA Preview) */}
      {report && (() => {
        const activeStudy =
          (report.doe_studies || []).find((s: any) => s.id === confStudyId) ||
          report.doe_studies?.[0] ||
          null;
        const latestAnalysis = studyAnalyses[0]?.results || null;

        return (
          <div className="print-report-sheet card-surface p-8 space-y-6">
            {/* Screen-only toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 no-print">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  Step 33 · QA / RA Report Preview &amp; Print-Ready View
                </h2>
                <p className="text-xs text-slate-500">
                  Formatted for regulatory &amp; QA review—sidebars and controls hide automatically when printing or saving to PDF.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {report.doe_studies?.length > 1 && (
                  <select
                    value={confStudyId}
                    onChange={(e) => setConfStudyId(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                  >
                    {report.doe_studies.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                </button>
              </div>
            </div>

            {/* Print Document Header */}
            <div className="print-section border-b-2 border-slate-900 pb-4 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                  {report.regulatory_alignment || 'ICH Q8 · Q9 · Q11 Pharmaceutical Development Summary'}
                </div>
                <h1 className="font-serif text-2xl font-bold text-slate-900 mt-1">
                  {report.product?.name || 'API'} — QbD &amp; DoE Development Report
                </h1>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  Project: <strong>{report.project?.name}</strong> (v{report.project?.version},{' '}
                  {report.project?.scale}) · Process:{' '}
                  {(report.unit_operations || []).map((u: any) => u.name).join(' → ') || 'N/A'}
                </p>
              </div>
              <span className="print-badge inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-900 border border-slate-300">
                Status: {report.control_strategy?.approval_status || cs.approval_status || 'Draft'}
              </span>
            </div>

            {/* Section 1: QTPP & Linked CQAs */}
            <section className="print-section space-y-2.5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
                1. QTPP &amp; Linked Master CQAs
              </h3>
              {(report.cqas || []).length === 0 ? (
                <p className="text-xs text-slate-500">No CQAs recorded.</p>
              ) : (
                <table className="w-full text-xs text-left border-collapse border border-slate-300 tabular-nums">
                  <thead className="bg-slate-100 text-slate-700 font-semibold">
                    <tr>
                      <th className="border border-slate-300 px-2.5 py-1.5">CQA Attribute</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Acceptance Criteria</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Quality Impact</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Severity</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.cqas || []).map((c: any) => (
                      <tr key={c.id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                          {c.attribute_name}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{c.acceptance_criteria || '—'}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{c.quality_impact || '—'}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{c.severity}/5</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <span className="print-badge px-2 py-0.5 rounded border border-slate-300 text-[11px] font-medium">
                            {c.criticality_decision}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Section 2: Selected Design & Rationale */}
            {activeStudy && (
              <section className="print-section space-y-2.5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
                  2. Selected Design &amp; Rationale ({activeStudy.name})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div className="border border-slate-300 rounded p-2.5">
                    <div className="text-slate-500">Objective</div>
                    <div className="font-semibold text-slate-900">{activeStudy.objective}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2.5">
                    <div className="text-slate-500">Selected Design</div>
                    <div className="font-semibold text-slate-900">{activeStudy.selected_design || 'Pending'}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2.5">
                    <div className="text-slate-500">Total Runs / Center Pts</div>
                    <div className="font-semibold text-slate-900">
                      {studyRuns.length || activeStudy.run_budget} / {activeStudy.center_points}
                    </div>
                  </div>
                  <div className="border border-slate-300 rounded p-2.5">
                    <div className="text-slate-500">D-Efficiency</div>
                    <div className="font-semibold text-slate-900">
                      {activeStudy.design_evaluation?.d_efficiency
                        ? `${activeStudy.design_evaluation.d_efficiency}%`
                        : '—'}
                    </div>
                  </div>
                </div>
                {activeStudy.design_evaluation?.aliasing_summary && (
                  <p className="text-xs text-slate-700">
                    <strong>Aliasing &amp; Power:</strong> {activeStudy.design_evaluation.aliasing_summary} ·{' '}
                    {activeStudy.design_evaluation.power_summary}
                  </p>
                )}
              </section>
            )}

            {/* Section 3: Run Matrix */}
            {studyRuns.length > 0 && (
              <section className="print-section space-y-2.5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
                  3. Run Matrix ({studyRuns.length} Runs)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] text-left border-collapse border border-slate-300 tabular-nums">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="border border-slate-300 px-2 py-1">Run ID</th>
                        <th className="border border-slate-300 px-2 py-1">StdOrder</th>
                        <th className="border border-slate-300 px-2 py-1">Block</th>
                        {studyFactors.map((f: any) => (
                          <th key={f.id} className="border border-slate-300 px-2 py-1">
                            {f.code} ({f.unit || 'actual'})
                          </th>
                        ))}
                        <th className="border border-slate-300 px-2 py-1">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studyRuns.map((run: any) => (
                        <tr key={run.id}>
                          <td className="border border-slate-300 px-2 py-1 font-semibold">
                            {run.run_identifier} {run.is_center_point ? '(CP)' : ''}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">{run.standard_order}</td>
                          <td className="border border-slate-300 px-2 py-1">{run.block_id}</td>
                          {studyFactors.map((f: any) => (
                            <td key={f.id} className="border border-slate-300 px-2 py-1 font-mono">
                              {run.actual_values?.[f.code] ?? run.coded_values?.[f.code]}
                            </td>
                          ))}
                          <td className="border border-slate-300 px-2 py-1">{run.run_status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Section 4: ANOVA Summary */}
            <section className="print-section space-y-2.5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
                4. ANOVA &amp; Model Quality Summary
              </h3>
              {!latestAnalysis ? (
                <p className="text-xs text-slate-500">No statistical model fitted yet for the selected study.</p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-slate-500">R²</div>
                      <div className="font-bold text-slate-900">{latestAnalysis.quality?.r2}</div>
                    </div>
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-slate-500">Adjusted R²</div>
                      <div className="font-bold text-slate-900">{latestAnalysis.quality?.adj_r2}</div>
                    </div>
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-slate-500">Predicted R²</div>
                      <div className="font-bold text-slate-900">{latestAnalysis.quality?.pred_r2}</div>
                    </div>
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-slate-500">Model RMSE</div>
                      <div className="font-bold text-slate-900">{latestAnalysis.quality?.rmse}</div>
                    </div>
                  </div>
                  <table className="w-full text-xs text-left border-collapse border border-slate-300 tabular-nums">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="border border-slate-300 px-2.5 py-1.5">Source</th>
                        <th className="border border-slate-300 px-2.5 py-1.5">SS</th>
                        <th className="border border-slate-300 px-2.5 py-1.5">DF</th>
                        <th className="border border-slate-300 px-2.5 py-1.5">MS</th>
                        <th className="border border-slate-300 px-2.5 py-1.5">F-value</th>
                        <th className="border border-slate-300 px-2.5 py-1.5">p-value</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">Model</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.ss_model}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.df_model}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.ms_model}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.f_model}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{latestAnalysis.anova?.p_model}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">Residual</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.ss_residual}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.df_residual}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.ms_residual}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">—</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">—</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">Total</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.ss_total}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{latestAnalysis.anova?.df_total}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">—</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">—</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">—</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Section 5: Optimal Design Space & Control Strategy */}
            <section className="print-section space-y-2.5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
                5. Optimal Design Space &amp; Control Strategy (ICH Q11)
              </h3>
              <table className="w-full text-xs text-left border-collapse border border-slate-300">
                <tbody>
                  <tr>
                    <th className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 w-48">Material Controls (CMAs)</th>
                    <td className="border border-slate-300 px-2.5 py-1.5">{cs.material_controls || '—'}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-50 px-2.5 py-1.5">CPP Operating Ranges</th>
                    <td className="border border-slate-300 px-2.5 py-1.5">{cs.cpp_operating_ranges || '—'}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-50 px-2.5 py-1.5">In-Process Controls (IPCs)</th>
                    <td className="border border-slate-300 px-2.5 py-1.5">{cs.in_process_controls || '—'}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-50 px-2.5 py-1.5">Finished API Specifications</th>
                    <td className="border border-slate-300 px-2.5 py-1.5">{cs.finished_api_specs || '—'}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-50 px-2.5 py-1.5">Analytical &amp; Process Monitoring</th>
                    <td className="border border-slate-300 px-2.5 py-1.5">
                      {[cs.analytical_monitoring, cs.process_monitoring].filter(Boolean).join(' · ') || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>
        );
      })()}
    </div>
  );
};
