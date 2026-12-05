"""Gaussian Process (GP) surrogate model builder and LOO-CV diagnostics for CMOBO."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

import torch
from botorch.fit import fit_gpytorch_mll
from botorch.models import ModelListGP, SingleTaskGP
from botorch.models.transforms.input import Normalize
from botorch.models.transforms.outcome import Standardize
from gpytorch.mlls import ExactMarginalLogLikelihood
from torch import Tensor

from .schemas import ResponseSpec


@dataclass
class LOOResponseMetrics:
    """Leave-one-out cross-validation metrics for a single response GP."""

    response_name: str
    r2: float
    rmse: float
    reliable: bool


@dataclass
class CMOBOModel:
    """Fitted ModelListGP bundle with sign metadata for original-unit predictions."""

    model_list: ModelListGP
    response_names: list[str]
    objective_signs: Tensor

    def predict(self, X: Tensor) -> tuple[Tensor, Tensor]:
        """Predict posterior mean and standard deviation in original response units.

        Args:
            X: Normalized factor points of shape ``(n, d)`` in ``[0, 1]^d``.

        Returns:
            Tuple ``(mean, std)`` of shape ``(n, m)`` in original engineering units.
        """
        self.model_list.eval()
        with torch.no_grad():
            posterior = self.model_list.posterior(X)
            mean = posterior.mean * self.objective_signs.unsqueeze(0)
            std = posterior.variance.clamp_min(1e-12).sqrt()
        return mean, std


def _fit_single_gp(train_x: Tensor, train_y_1d: Tensor) -> SingleTaskGP:
    """Build and fit one ``SingleTaskGP`` with input normalization and outcome standardization."""
    d = train_x.shape[-1]
    gp = SingleTaskGP(
        train_X=train_x,
        train_Y=train_y_1d.unsqueeze(-1),
        input_transform=Normalize(d=d),
        outcome_transform=Standardize(m=1),
    )
    mll = ExactMarginalLogLikelihood(gp.likelihood, gp)
    fit_gpytorch_mll(mll)
    gp.eval()
    return gp


def build_gp_model(
    train_X: Tensor,
    train_Y: Tensor,
    responses: Sequence[ResponseSpec],
    objective_signs: Tensor | None = None,
) -> CMOBOModel:
    """Fit one ``SingleTaskGP`` per response, wrapped in ``ModelListGP``.

    Args:
        train_X: Normalized training inputs of shape ``(n, d)`` in ``[0, 1]^d``.
        train_Y: Sign-aligned training targets of shape ``(n, m)``.
        responses: Response specifications matching the ``m`` columns of ``train_Y``.
        objective_signs: Optional ``(m,)`` tensor of ``+1``/``-1`` signs for un-flipping predictions.

    Returns:
        ``CMOBOModel`` wrapping ``ModelListGP`` and supporting ``.predict(X)`` in original units.
    """
    m = train_Y.shape[-1]
    if len(responses) != m:
        raise ValueError(f"Expected {len(responses)} response columns, got {m}.")

    signs = (
        objective_signs.to(dtype=train_Y.dtype, device=train_Y.device)
        if objective_signs is not None
        else torch.ones(m, dtype=train_Y.dtype, device=train_Y.device)
    )

    gps = [_fit_single_gp(train_X, train_Y[:, j]) for j in range(m)]
    model_list = ModelListGP(*gps)
    model_list.eval()

    return CMOBOModel(
        model_list=model_list,
        response_names=[r.name for r in responses],
        objective_signs=signs,
    )


def compute_loo_cv(
    train_X: Tensor,
    train_Y: Tensor,
    responses: Sequence[ResponseSpec],
    objective_signs: Tensor | None = None,
    r2_threshold: float = 0.5,
) -> dict[str, LOOResponseMetrics]:
    """Compute leave-one-out cross-validation ``R²`` and ``RMSE`` per response in original units."""
    n, m = train_Y.shape
    if n < 3:
        raise ValueError("At least 3 runs are required for leave-one-out cross-validation.")

    signs = (
        objective_signs.to(dtype=train_Y.dtype, device=train_Y.device)
        if objective_signs is not None
        else torch.ones(m, dtype=train_Y.dtype, device=train_Y.device)
    )

    metrics: dict[str, LOOResponseMetrics] = {}
    for j, resp in enumerate(responses):
        y_col_raw = train_Y[:, j] * signs[j]
        preds_raw: list[float] = []

        for i in range(n):
            mask = torch.ones(n, dtype=torch.bool, device=train_X.device)
            mask[i] = False
            gp_loo = _fit_single_gp(train_X[mask], train_Y[mask, j])
            with torch.no_grad():
                post = gp_loo.posterior(train_X[i : i + 1])
                pred_val = float((post.mean.squeeze() * signs[j]).item())
            preds_raw.append(pred_val)

        y_pred = torch.tensor(preds_raw, dtype=train_Y.dtype, device=train_Y.device)
        residuals = y_col_raw - y_pred
        rmse = float(torch.sqrt(torch.mean(residuals ** 2)).item())
        ss_res = float(torch.sum(residuals ** 2).item())
        ss_tot = float(torch.sum((y_col_raw - torch.mean(y_col_raw)) ** 2).item())
        r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 1e-12 else 0.0
        if not math.isfinite(r2):
            r2 = 0.0

        metrics[resp.name] = LOOResponseMetrics(
            response_name=resp.name,
            r2=r2,
            rmse=rmse,
            reliable=r2 >= r2_threshold,
        )

    return metrics
