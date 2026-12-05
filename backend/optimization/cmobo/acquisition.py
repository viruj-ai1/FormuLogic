"""Acquisition function builder for Constrained Multi-Objective Bayesian Optimization."""

from __future__ import annotations

from typing import Sequence

import torch
from botorch.acquisition.multi_objective.logei import qLogNoisyExpectedHypervolumeImprovement
from botorch.sampling.normal import SobolQMCNormalSampler
from torch import Tensor

from .constraints import CompiledConstraints
from .model import CMOBOModel
from .schemas import ResponseSpec


def compute_ref_point(train_Y: Tensor, margin: float = 0.1) -> Tensor:
    """Compute a conservative nadir reference point in sign-aligned maximization space.

    Args:
        train_Y: Sign-aligned observed responses of shape ``(n, m)`` (all maximized).
        margin: Relative safety margin subtracted below each objective's minimum.

    Returns:
        1D tensor of shape ``(m,)`` strictly below the observed minima.
    """
    y_min = train_Y.min(dim=0).values
    y_max = train_Y.max(dim=0).values
    span = (y_max - y_min).clamp_min(1.0)
    return y_min - margin * span


def build_acquisition(
    model: CMOBOModel,
    train_X: Tensor,
    train_Y: Tensor,
    responses: Sequence[ResponseSpec],
    compiled_constraints: CompiledConstraints,
    mc_samples: int = 128,
    seed: int | None = 42,
    ref_point: Tensor | None = None,
) -> qLogNoisyExpectedHypervolumeImprovement:
    """Construct ``qLogNoisyExpectedHypervolumeImprovement`` with data-driven ref point and constraints.

    Args:
        model: Fitted ``CMOBOModel`` wrapping ``ModelListGP``.
        train_X: Normalized baseline inputs ``(n, d)`` in ``[0, 1]^d``.
        train_Y: Sign-aligned observed responses ``(n, m)``.
        responses: Response specifications.
        compiled_constraints: Compiled outcome constraints from ``constraints.py``.
        mc_samples: Number of quasi-Monte Carlo samples for the Sobol sampler.
        seed: Random seed for ``SobolQMCNormalSampler``.
        ref_point: Optional explicit reference point in sign-aligned space.

    Returns:
        Configured ``qLogNoisyExpectedHypervolumeImprovement`` acquisition function.
    """
    if len(responses) != train_Y.shape[-1]:
        raise ValueError("responses length must match train_Y columns.")

    rp = ref_point if ref_point is not None else compute_ref_point(train_Y)
    sampler = SobolQMCNormalSampler(
        sample_shape=torch.Size([mc_samples]),
        seed=seed,
    )
    constraints = compiled_constraints.outcome_constraints or None

    return qLogNoisyExpectedHypervolumeImprovement(
        model=model.model_list,
        ref_point=rp.tolist(),
        X_baseline=train_X,
        sampler=sampler,
        prune_baseline=True,
        constraints=constraints,
    )
