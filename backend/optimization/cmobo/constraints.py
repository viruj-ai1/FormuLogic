"""Constraint engine translating factor bounds, linear factor constraints, and CQA limits."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Sequence

import torch
from torch import Tensor

from .model import CMOBOModel
from .schemas import ConstraintSpec, FactorSpec, ResponseSpec

DTYPE = torch.float64


@dataclass
class HardResponseLimit:
    """Single hard response specification limit in original engineering units."""

    response_index: int
    response_name: str
    sign: float
    lower: float | None = None
    upper: float | None = None


@dataclass
class SoftResponseLimit:
    """Soft response limit that penalizes violations without blocking feasibility."""

    response_index: int
    response_name: str
    sign: float
    lower: float | None = None
    upper: float | None = None
    penalty_weight: float = 1.0
    label: str = ""


@dataclass
class CompiledConstraints:
    """Compiled hard/soft constraints for BoTorch ``optimize_acqf`` and ``qLogNEHVI``."""

    bounds: Tensor
    inequality_constraints: list[tuple[Tensor, Tensor, float]] = field(default_factory=list)
    equality_constraints: list[tuple[Tensor, Tensor, float]] = field(default_factory=list)
    outcome_constraints: list[Callable[[Tensor], Tensor]] = field(default_factory=list)
    hard_response_limits: list[HardResponseLimit] = field(default_factory=list)
    soft_response_limits: list[SoftResponseLimit] = field(default_factory=list)


def _make_lower_outcome_constraint(idx: int, sign: float, lower: float) -> Callable[[Tensor], Tensor]:
    """Return BoTorch outcome constraint callable (<= 0 iff raw_y >= lower)."""

    def _constraint(samples: Tensor) -> Tensor:
        raw_y = samples[..., idx] * sign
        return lower - raw_y

    return _constraint


def _make_upper_outcome_constraint(idx: int, sign: float, upper: float) -> Callable[[Tensor], Tensor]:
    """Return BoTorch outcome constraint callable (<= 0 iff raw_y <= upper)."""

    def _constraint(samples: Tensor) -> Tensor:
        raw_y = samples[..., idx] * sign
        return raw_y - upper

    return _constraint


def compile_constraints(
    factors: Sequence[FactorSpec],
    responses: Sequence[ResponseSpec],
    constraints: Sequence[ConstraintSpec] = (),
    objective_signs: Tensor | None = None,
) -> CompiledConstraints:
    """Translate factor bounds, linear factor constraints, and CQA limits into BoTorch space.

    Args:
        factors: Factor specifications defining engineering ``[low, high]`` bounds.
        responses: Response specifications (optional ``min_limit`` / ``max_limit`` are added as hard limits).
        constraints: Explicit ``factor_bound``, ``linear_factor``, and ``response_limit`` constraints.
        objective_signs: Optional ``(m,)`` tensor of ``+1``/``-1`` signs used in ``train_Y``.

    Returns:
        ``CompiledConstraints`` with normalized ``bounds`` in ``[0, 1]^d``, normalized
        ``inequality_constraints`` / ``equality_constraints`` for ``optimize_acqf``,
        ``outcome_constraints`` (``<= 0`` feasible) for ``qLogNoisyExpectedHypervolumeImprovement``,
        and metadata for ``feasibility_probability`` and soft violation reporting.
    """
    d = len(factors)
    m = len(responses)
    factor_idx = {f.name: i for i, f in enumerate(factors)}
    resp_idx = {r.name: j for j, r in enumerate(responses)}

    if objective_signs is not None:
        signs = [float(objective_signs[j].item()) for j in range(m)]
    else:
        signs = [-1.0 if r.goal.lower() == "minimize" else 1.0 for r in responses]

    norm_low = [0.0] * d
    norm_high = [1.0] * d

    inequality_constraints: list[tuple[Tensor, Tensor, float]] = []
    equality_constraints: list[tuple[Tensor, Tensor, float]] = []
    outcome_constraints: list[Callable[[Tensor], Tensor]] = []
    hard_response_limits: list[HardResponseLimit] = []
    soft_response_limits: list[SoftResponseLimit] = []

    # 1. Implicit hard limits from ResponseSpec.min_limit / max_limit
    for j, resp in enumerate(responses):
        if resp.min_limit is not None or resp.max_limit is not None:
            hard_response_limits.append(
                HardResponseLimit(
                    response_index=j,
                    response_name=resp.name,
                    sign=signs[j],
                    lower=resp.min_limit,
                    upper=resp.max_limit,
                )
            )
            if resp.min_limit is not None:
                outcome_constraints.append(
                    _make_lower_outcome_constraint(j, signs[j], float(resp.min_limit))
                )
            if resp.max_limit is not None:
                outcome_constraints.append(
                    _make_upper_outcome_constraint(j, signs[j], float(resp.max_limit))
                )

    # 2. Explicit ConstraintSpec items
    for c in constraints:
        if c.kind == "factor_bound":
            if not c.target_name or c.target_name not in factor_idx:
                raise ValueError(f"Unknown factor '{c.target_name}' in factor_bound constraint.")
            idx = factor_idx[c.target_name]
            f = factors[idx]
            span = f.high - f.low
            if c.lower is not None:
                norm_l = max(0.0, min(1.0, (float(c.lower) - f.low) / span))
                norm_low[idx] = max(norm_low[idx], norm_l)
            if c.upper is not None:
                norm_u = max(0.0, min(1.0, (float(c.upper) - f.low) / span))
                norm_high[idx] = min(norm_high[idx], norm_u)
            if norm_low[idx] > norm_high[idx] + 1e-12:
                raise ValueError(
                    f"Infeasible factor_bound constraint for '{c.target_name}': "
                    f"normalized [{norm_low[idx]:.4f}, {norm_high[idx]:.4f}]."
                )

        elif c.kind == "linear_factor":
            if not c.coefficients or c.rhs is None:
                raise ValueError("linear_factor constraint requires coefficients and rhs.")
            indices_list: list[int] = []
            norm_coeffs: list[float] = []
            raw_lower_offset = 0.0
            for fname, coeff in c.coefficients.items():
                if fname not in factor_idx:
                    raise ValueError(f"Unknown factor '{fname}' in linear_factor constraint.")
                idx = factor_idx[fname]
                f = factors[idx]
                span = f.high - f.low
                indices_list.append(idx)
                norm_coeffs.append(float(coeff) * span)
                raw_lower_offset += float(coeff) * f.low

            rhs_norm = float(c.rhs) - raw_lower_offset
            idx_tensor = torch.tensor(indices_list, dtype=torch.long)

            if c.sense == "<=":
                # BoTorch inequality_constraints enforce sum(coeff * x) >= rhs
                coeff_tensor = torch.tensor([-v for v in norm_coeffs], dtype=DTYPE)
                inequality_constraints.append((idx_tensor, coeff_tensor, -rhs_norm))
            elif c.sense == ">=":
                coeff_tensor = torch.tensor(norm_coeffs, dtype=DTYPE)
                inequality_constraints.append((idx_tensor, coeff_tensor, rhs_norm))
            elif c.sense == "==":
                coeff_tensor = torch.tensor(norm_coeffs, dtype=DTYPE)
                equality_constraints.append((idx_tensor, coeff_tensor, rhs_norm))

        elif c.kind == "response_limit":
            if not c.target_name or c.target_name not in resp_idx:
                raise ValueError(f"Unknown response '{c.target_name}' in response_limit constraint.")
            j = resp_idx[c.target_name]
            if c.lower is None and c.upper is None:
                raise ValueError(f"response_limit for '{c.target_name}' must set lower or upper.")

            if c.enforcement == "hard":
                hard_response_limits.append(
                    HardResponseLimit(
                        response_index=j,
                        response_name=c.target_name,
                        sign=signs[j],
                        lower=c.lower,
                        upper=c.upper,
                    )
                )
                if c.lower is not None:
                    outcome_constraints.append(
                        _make_lower_outcome_constraint(j, signs[j], float(c.lower))
                    )
                if c.upper is not None:
                    outcome_constraints.append(
                        _make_upper_outcome_constraint(j, signs[j], float(c.upper))
                    )
            else:
                soft_response_limits.append(
                    SoftResponseLimit(
                        response_index=j,
                        response_name=c.target_name,
                        sign=signs[j],
                        lower=c.lower,
                        upper=c.upper,
                        penalty_weight=float(c.penalty_weight),
                        label=c.name or c.target_name,
                    )
                )

    bounds = torch.tensor([norm_low, norm_high], dtype=DTYPE)
    return CompiledConstraints(
        bounds=bounds,
        inequality_constraints=inequality_constraints,
        equality_constraints=equality_constraints,
        outcome_constraints=outcome_constraints,
        hard_response_limits=hard_response_limits,
        soft_response_limits=soft_response_limits,
    )


def feasibility_probability(
    model: CMOBOModel,
    X: Tensor,
    compiled: CompiledConstraints,
) -> Tensor:
    """Compute posterior probability in ``[0, 1]`` that all hard response limits are satisfied at ``X``.

    Args:
        model: Fitted ``CMOBOModel`` returning ``(mean, std)`` in original engineering units.
        X: Normalized candidate points of shape ``(n, d)`` in ``[0, 1]^d``.
        compiled: ``CompiledConstraints`` containing ``hard_response_limits``.

    Returns:
        1D tensor of shape ``(n,)`` with joint feasibility probabilities.
    """
    n = X.shape[0]
    if not compiled.hard_response_limits:
        return torch.ones(n, dtype=DTYPE, device=X.device)

    mean, std = model.predict(X)
    normal = torch.distributions.Normal(
        torch.tensor(0.0, dtype=mean.dtype, device=mean.device),
        torch.tensor(1.0, dtype=mean.dtype, device=mean.device),
    )

    # Group limits by response index so two-sided [lower, upper] on the same response uses P(L <= Y <= U)
    limits_by_resp: dict[int, tuple[float | None, float | None]] = {}
    for lim in compiled.hard_response_limits:
        prev_l, prev_u = limits_by_resp.get(lim.response_index, (None, None))
        next_l = lim.lower if prev_l is None else (max(prev_l, lim.lower) if lim.lower is not None else prev_l)
        next_u = lim.upper if prev_u is None else (min(prev_u, lim.upper) if lim.upper is not None else prev_u)
        limits_by_resp[lim.response_index] = (next_l, next_u)

    joint_prob = torch.ones(n, dtype=mean.dtype, device=mean.device)
    for j, (lower, upper) in limits_by_resp.items():
        mu_j = mean[:, j]
        sd_j = std[:, j].clamp_min(1e-9)
        cdf_upper = normal.cdf((upper - mu_j) / sd_j) if upper is not None else torch.ones_like(mu_j)
        cdf_lower = normal.cdf((lower - mu_j) / sd_j) if lower is not None else torch.zeros_like(mu_j)
        prob_j = (cdf_upper - cdf_lower).clamp(0.0, 1.0)
        joint_prob = joint_prob * prob_j

    return joint_prob


def evaluate_soft_violations(
    model: CMOBOModel,
    X: Tensor,
    compiled: CompiledConstraints,
) -> tuple[Tensor, list[list[dict[str, Any]]]]:
    """Compute soft-constraint violation penalties and per-candidate violation reports.

    Returns:
        Tuple ``(penalties, reports)`` where ``penalties`` has shape ``(n,)`` and
        ``reports[i]`` lists any violated soft limits for candidate ``i``.
    """
    n = X.shape[0]
    penalties = torch.zeros(n, dtype=DTYPE, device=X.device)
    reports: list[list[dict[str, Any]]] = [[] for _ in range(n)]

    if not compiled.soft_response_limits:
        return penalties, reports

    mean, _ = model.predict(X)
    for lim in compiled.soft_response_limits:
        mu_j = mean[:, lim.response_index]
        for i in range(n):
            val = float(mu_j[i].item())
            viol = 0.0
            if lim.lower is not None and val < lim.lower:
                viol = max(viol, lim.lower - val)
            if lim.upper is not None and val > lim.upper:
                viol = max(viol, val - lim.upper)
            if viol > 0.0:
                penalties[i] += lim.penalty_weight * viol
                reports[i].append(
                    {
                        "constraint": lim.label or lim.response_name,
                        "response": lim.response_name,
                        "predicted_mean": val,
                        "lower": lim.lower,
                        "upper": lim.upper,
                        "violation": viol,
                        "penalty": lim.penalty_weight * viol,
                    }
                )

    return penalties, reports
