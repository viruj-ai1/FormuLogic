"""Main entry point for the Constrained Multi-Objective Bayesian Optimization engine."""

from __future__ import annotations

from typing import Any, Iterator

import torch
from botorch.optim import optimize_acqf
from botorch.utils.multi_objective.pareto import is_non_dominated
from pydantic import BaseModel, Field
from torch import Tensor

from .acquisition import build_acquisition
from .constraints import CompiledConstraints, compile_constraints, feasibility_probability
from .data_adapter import AdaptedDataset, adapt_doe_runs, load_study_dataset, normalize_X, unnormalize_X
from .model import CMOBOModel, build_gp_model
from .robustness import evaluate_mc_robustness
from .schemas import CMOBORequest, CandidateResult, FactorSpec


class CMOBOOptimizationResult(BaseModel):
    """Full CMOBO optimization output including ranked candidates, observed Pareto front, and warnings."""

    candidates: list[CandidateResult] = Field(default_factory=list)
    observed_pareto_front: list[dict[str, Any]] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)

    def __len__(self) -> int:
        return len(self.candidates)

    def __iter__(self) -> Iterator[CandidateResult]:  # type: ignore[override]
        return iter(self.candidates)

    def __getitem__(self, idx: int) -> CandidateResult:
        return self.candidates[idx]


def _round_discrete_candidates(
    X_raw: Tensor,
    factors: list[FactorSpec],
) -> Tensor:
    """Round discrete factor columns to nearest valid level (or nearest integer within bounds)."""
    rounded = X_raw.clone()
    for j, f in enumerate(factors):
        if f.type == "discrete":
            for i in range(rounded.shape[0]):
                val = float(rounded[i, j].item())
                if f.levels:
                    nearest = min(f.levels, key=lambda lvl: abs(lvl - val))
                    rounded[i, j] = float(nearest)
                else:
                    clamped = max(f.low, min(f.high, round(val)))
                    rounded[i, j] = float(clamped)
    return rounded


def _compute_observed_pareto_front(
    ds: AdaptedDataset,
    compiled: CompiledConstraints,
) -> list[dict[str, Any]]:
    """Compute the non-dominated Pareto front among feasible observed runs."""
    n = ds.train_Y_raw.shape[0]
    feasible_indices: list[int] = []

    for i in range(n):
        ok = True
        for lim in compiled.hard_response_limits:
            val = float(ds.train_Y_raw[i, lim.response_index].item())
            if lim.lower is not None and val < lim.lower:
                ok = False
                break
            if lim.upper is not None and val > lim.upper:
                ok = False
                break
        if ok:
            feasible_indices.append(i)

    if not feasible_indices:
        return []

    feas_idx_tensor = torch.tensor(feasible_indices, dtype=torch.long)
    feas_Y_aligned = ds.train_Y[feas_idx_tensor]
    pareto_mask = is_non_dominated(feas_Y_aligned)

    X_raw_all = unnormalize_X(ds.train_X, ds.bounds)
    front: list[dict[str, Any]] = []
    for k, is_nd in enumerate(pareto_mask.tolist()):
        if not is_nd:
            continue
        orig_i = feasible_indices[k]
        front.append(
            {
                "factors": {
                    fname: float(X_raw_all[orig_i, j].item())
                    for j, fname in enumerate(ds.factor_names)
                },
                "responses": {
                    rname: float(ds.train_Y_raw[orig_i, rj].item())
                    for rj, rname in enumerate(ds.response_names)
                },
            }
        )
    return front


def suggest_candidates(request: CMOBORequest) -> CMOBOOptimizationResult:
    """Fit GP surrogates, optimize qLogNEHVI sequentially, and return ranked feasible candidates.

    Args:
        request: Validated ``CMOBORequest`` containing factors, responses, constraints, and data.

    Returns:
        ``CMOBOOptimizationResult`` with ranked ``CandidateResult`` items, ``observed_pareto_front``,
        and any feasibility ``warnings``.
    """
    if request.seed is not None:
        torch.manual_seed(request.seed)

    q = min(max(1, request.n_candidates), 10)
    warnings: list[str] = []

    if request.study_id is not None and not request.observations:
        ds = load_study_dataset(request.study_id)
    else:
        ds = adapt_doe_runs(
            request.observations,
            request.factors,
            request.responses,
            allow_replicates=True,
        )

    model: CMOBOModel = build_gp_model(
        ds.train_X,
        ds.train_Y,
        request.responses,
        objective_signs=ds.objective_signs,
    )
    compiled = compile_constraints(
        request.factors,
        request.responses,
        request.constraints,
        objective_signs=ds.objective_signs,
    )
    acq = build_acquisition(
        model=model,
        train_X=ds.train_X,
        train_Y=ds.train_Y,
        responses=request.responses,
        compiled_constraints=compiled,
        mc_samples=request.mc_samples,
        seed=request.seed,
    )

    candidates_unit, acq_values = optimize_acqf(
        acq_function=acq,
        bounds=compiled.bounds,
        q=q,
        num_restarts=6,
        raw_samples=96,
        sequential=True,
        inequality_constraints=compiled.inequality_constraints or None,
        equality_constraints=compiled.equality_constraints or None,
    )

    candidates_raw = _round_discrete_candidates(
        unnormalize_X(candidates_unit.detach(), ds.bounds),
        request.factors,
    )
    candidates_eval_unit = normalize_X(candidates_raw, ds.bounds)

    pred_mean, pred_std = model.predict(candidates_eval_unit)
    feas_probs = feasibility_probability(model, candidates_eval_unit, compiled)

    # Individual acquisition values (qLogNEHVI sequential returns scalar or 1D tensor)
    if acq_values.ndim == 0:
        acq_list = [float(acq_values.item())] * q
    else:
        acq_list = [float(v) for v in acq_values.reshape(-1).tolist()]
        if len(acq_list) < q:
            acq_list.extend([acq_list[-1] if acq_list else 0.0] * (q - len(acq_list)))

    # Filter infeasible candidates when hard response limits exist (threshold >= 0.5)
    has_hard_limits = len(compiled.hard_response_limits) > 0
    kept_indices = [
        i
        for i in range(q)
        if not has_hard_limits or float(feas_probs[i].item()) >= 0.5
    ]

    if has_hard_limits and len(kept_indices) < q:
        warnings.append(
            f"Only {len(kept_indices)} of {q} requested candidates met the >= 50% feasibility "
            f"probability threshold; returning {len(kept_indices)} feasible candidate(s) without padding."
        )

    # Determine Pareto status among kept candidates in aligned maximization space
    pareto_lookup: dict[int, bool] = {}
    if kept_indices:
        kept_tensor = torch.tensor(kept_indices, dtype=torch.long)
        kept_means_aligned = pred_mean[kept_tensor] * ds.objective_signs.unsqueeze(0)
        nd_mask = is_non_dominated(kept_means_aligned)
        for pos, orig_idx in enumerate(kept_indices):
            pareto_lookup[orig_idx] = bool(nd_mask[pos].item())

    # Rank by feasibility probability descending, then acquisition value descending
    kept_indices.sort(
        key=lambda i: (float(feas_probs[i].item()), acq_list[i]),
        reverse=True,
    )

    results: list[CandidateResult] = []
    for rank_idx, i in enumerate(kept_indices, start=1):
        results.append(
            CandidateResult(
                rank=rank_idx,
                factors={
                    f.name: float(candidates_raw[i, j].item())
                    for j, f in enumerate(request.factors)
                },
                predicted_means={
                    r.name: float(pred_mean[i, rj].item())
                    for rj, r in enumerate(request.responses)
                },
                predicted_stds={
                    r.name: float(pred_std[i, rj].item())
                    for rj, r in enumerate(request.responses)
                },
                feasibility_probability=float(feas_probs[i].item()),
                acquisition_value=acq_list[i],
                is_pareto=pareto_lookup.get(i, True),
            )
        )

    results = evaluate_mc_robustness(
        candidates=results,
        model=model,
        factors=request.factors,
        responses=request.responses,
        compiled_constraints=compiled,
        bounds=ds.bounds,
        mc_samples=1000,
        factor_tolerances=request.factor_tolerances or None,
        seed=request.seed,
    )

    observed_front = _compute_observed_pareto_front(ds, compiled)
    return CMOBOOptimizationResult(
        candidates=results,
        observed_pareto_front=observed_front,
        warnings=warnings,
    )


def run_cmobo_optimization(request: CMOBORequest) -> CMOBOOptimizationResult:
    """Alias for ``suggest_candidates``."""
    return suggest_candidates(request)
