"""Monte Carlo robustness analysis for proposed CMOBO operating points."""

from __future__ import annotations

from typing import Sequence

import torch
from torch import Tensor

from .constraints import CompiledConstraints
from .data_adapter import normalize_X
from .model import CMOBOModel
from .schemas import (
    CandidateResult,
    FactorSpec,
    ResponseSpec,
    RobustnessPercentiles,
    RobustnessReport,
)

DTYPE = torch.float64


def _compute_pass_masks(
    samples_raw: Tensor,
    responses: Sequence[ResponseSpec],
    compiled_constraints: CompiledConstraints,
) -> tuple[Tensor, dict[str, float]]:
    """Compute joint and per-response pass boolean mask / probabilities on ``(N, m)`` raw samples."""
    n_samples, _ = samples_raw.shape
    joint_mask = torch.ones(n_samples, dtype=torch.bool, device=samples_raw.device)
    indiv_masks: dict[str, Tensor] = {
        r.name: torch.ones(n_samples, dtype=torch.bool, device=samples_raw.device)
        for r in responses
    }

    for lim in compiled_constraints.hard_response_limits:
        col = samples_raw[:, lim.response_index]
        ok = torch.ones(n_samples, dtype=torch.bool, device=samples_raw.device)
        if lim.lower is not None:
            ok = ok & (col >= lim.lower)
        if lim.upper is not None:
            ok = ok & (col <= lim.upper)
        indiv_masks[lim.response_name] = indiv_masks[lim.response_name] & ok
        joint_mask = joint_mask & ok

    indiv_probs = {
        name: float(mask.to(DTYPE).mean().item())
        for name, mask in indiv_masks.items()
    }
    return joint_mask, indiv_probs


def evaluate_mc_robustness(
    candidates: Sequence[CandidateResult],
    model: CMOBOModel,
    factors: Sequence[FactorSpec],
    responses: Sequence[ResponseSpec],
    compiled_constraints: CompiledConstraints,
    bounds: Tensor | None = None,
    mc_samples: int = 1000,
    factor_tolerances: dict[str, float] | None = None,
    seed: int | None = 42,
) -> list[CandidateResult]:
    """Evaluate Monte Carlo probability of meeting CQA specs and 5th/50th/95th percentiles.

    Args:
        candidates: Candidate operating points to stress-test.
        model: Fitted ``CMOBOModel`` wrapping ``ModelListGP``.
        factors: Factor specifications in engineering units.
        responses: Response specifications.
        compiled_constraints: Compiled hard response limits.
        bounds: Optional ``(2, d)`` engineering bounds tensor; derived from ``factors`` if omitted.
        mc_samples: Number of Monte Carlo posterior samples per candidate (default 1000).
        factor_tolerances: Optional ``{factor_name: +/-_tolerance}`` in engineering units.
        seed: Random seed for reproducible sampling.

    Returns:
        Updated ``CandidateResult`` list with populated ``robustness`` and ``robustness_score``.
    """
    if not candidates:
        return []

    if seed is not None:
        torch.manual_seed(seed)

    bounds_t = (
        bounds
        if bounds is not None
        else torch.tensor(
            [[float(f.low) for f in factors], [float(f.high) for f in factors]],
            dtype=DTYPE,
        )
    )
    signs = model.objective_signs.unsqueeze(0)
    q_levels = torch.tensor([0.05, 0.50, 0.95], dtype=DTYPE)

    model.model_list.eval()
    updated: list[CandidateResult] = []

    for cand in candidates:
        x_raw = torch.tensor(
            [[float(cand.factors[f.name]) for f in factors]],
            dtype=DTYPE,
        )
        x_norm = normalize_X(x_raw, bounds_t)

        with torch.no_grad():
            posterior = model.model_list.posterior(x_norm)
            draws = posterior.rsample(sample_shape=torch.Size([mc_samples]))
            # draws shape: (mc_samples, 1, m) -> (mc_samples, m) in original units
            samples_raw = draws.squeeze(1) * signs

        joint_mask, indiv_probs = _compute_pass_masks(
            samples_raw, responses, compiled_constraints
        )
        joint_prob = float(joint_mask.to(DTYPE).mean().item())

        quantiles = torch.quantile(samples_raw, q_levels, dim=0)
        percentiles: dict[str, RobustnessPercentiles] = {}
        for j, resp in enumerate(responses):
            percentiles[resp.name] = RobustnessPercentiles(
                p5=float(quantiles[0, j].item()),
                p50=float(quantiles[1, j].item()),
                p95=float(quantiles[2, j].item()),
            )

        perturbed_joint: float | None = None
        perturbed_indiv: dict[str, float] | None = None

        if factor_tolerances and any(float(v) > 0.0 for v in factor_tolerances.values()):
            # Perturb nominal factor settings uniformly within [-tol, +tol] (clamped to bounds)
            pert_raw = x_raw.repeat(mc_samples, 1)
            for j, f in enumerate(factors):
                tol = float(factor_tolerances.get(f.name, 0.0) or 0.0)
                if tol > 0.0:
                    delta = (torch.rand(mc_samples, dtype=DTYPE) * 2.0 - 1.0) * tol
                    pert_raw[:, j] = (pert_raw[:, j] + delta).clamp(float(f.low), float(f.high))

            pert_norm = normalize_X(pert_raw, bounds_t)
            with torch.no_grad():
                pert_post = model.model_list.posterior(pert_norm)
                pert_draws = pert_post.rsample(sample_shape=torch.Size([1]))
                pert_samples_raw = pert_draws.squeeze(0) * signs

            p_joint_mask, perturbed_indiv = _compute_pass_masks(
                pert_samples_raw, responses, compiled_constraints
            )
            perturbed_joint = float(p_joint_mask.to(DTYPE).mean().item())

        report = RobustnessReport(
            n_samples=mc_samples,
            joint_pass_probability=joint_prob,
            individual_pass_probabilities=indiv_probs,
            perturbed_joint_pass_probability=perturbed_joint,
            perturbed_individual_pass_probabilities=perturbed_indiv,
            percentiles=percentiles,
        )
        score = perturbed_joint if perturbed_joint is not None else joint_prob
        updated.append(
            cand.model_copy(
                update={
                    "robustness": report,
                    "robustness_score": score,
                }
            )
        )

    return updated
