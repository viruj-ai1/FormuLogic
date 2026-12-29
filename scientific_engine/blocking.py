"""Blocking factor assignment and block-effect ANOVA helpers."""

from __future__ import annotations

from typing import Any, Dict, List, Sequence
import numpy as np
from scipy import stats


def assign_blocks(
    coded_rows: Sequence[Sequence[float]],
    n_blocks: int = 2,
    design_name: str = "",
) -> List[int]:
    """Assign each run to a block (1..n_blocks).

    For Central Composite Designs with n_blocks == 2, separates axial points
    from factorial points (orthogonal-style split) and balances center points.
    Otherwise uses balanced round-robin assignment.
    """
    n_runs = len(coded_rows)
    if n_runs == 0:
        return []
    n_b = max(1, int(n_blocks))
    if n_b == 1:
        return [1] * n_runs

    name_lower = design_name.lower()
    if "central composite" in name_lower and n_b == 2:
        blocks: List[int] = []
        center_idx = 0
        for row in coded_rows:
            abs_vals = [abs(float(v)) for v in row]
            if all(v < 1e-9 for v in abs_vals):
                blocks.append(1 if center_idx % 2 == 0 else 2)
                center_idx += 1
            elif any(v > 1.0 + 1e-6 for v in abs_vals) or (
                abs_vals.count(0.0) == len(abs_vals) - 1
            ):
                blocks.append(2)
            else:
                blocks.append(1)
        return blocks

    return [(i % n_b) + 1 for i in range(n_runs)]


def compare_blocking_anova(
    X: np.ndarray,
    y: np.ndarray,
    blocks: Sequence[int],
) -> Dict[str, Any]:
    """Fit OLS with and without block fixed effects and return block SS, p-value, and RMSEs."""
    X_arr = np.asarray(X, dtype=float)
    y_arr = np.asarray(y, dtype=float)
    b_arr = np.asarray(blocks, dtype=int)
    n = len(y_arr)
    p = X_arr.shape[1]

    # Model without blocking
    beta_no, _, _, _ = np.linalg.lstsq(X_arr, y_arr, rcond=None)
    resid_no = y_arr - X_arr @ beta_no
    sse_no = float(np.sum(resid_no ** 2))
    df_no = max(1, n - p)
    rmse_no = float(np.sqrt(sse_no / df_no))

    # Build block dummy columns (reference coding against first sorted block)
    unique_blocks = sorted(set(int(b) for b in b_arr))
    n_b = len(unique_blocks)
    if n_b <= 1:
        return {
            "n_blocks": n_b,
            "block_ss": 0.0,
            "block_df": 0,
            "block_f": None,
            "block_p_value": None,
            "rmse_without_blocking": round(rmse_no, 6),
            "rmse_with_blocking": round(rmse_no, 6),
            "sse_without_blocking": round(sse_no, 6),
            "sse_with_blocking": round(sse_no, 6),
        }

    block_cols = np.column_stack([(b_arr == b).astype(float) for b in unique_blocks[1:]])
    X_blk = np.column_stack([X_arr, block_cols])
    p_blk = X_blk.shape[1]

    beta_blk, _, _, _ = np.linalg.lstsq(X_blk, y_arr, rcond=None)
    resid_blk = y_arr - X_blk @ beta_blk
    sse_blk = float(np.sum(resid_blk ** 2))
    df_blk = max(1, n - p_blk)
    rmse_blk = float(np.sqrt(sse_blk / df_blk))

    block_ss = max(0.0, sse_no - sse_blk)
    block_df = n_b - 1
    ms_block = block_ss / block_df if block_df > 0 else 0.0
    ms_err = sse_blk / df_blk if df_blk > 0 else 0.0
    if ms_err > 1e-12 and n > p_blk:
        f_stat = ms_block / ms_err
        p_val = float(stats.f.sf(f_stat, block_df, df_blk))
    elif ms_block > 1e-12 and n > p_blk:
        f_stat = float("inf")
        p_val = 0.0
    else:
        f_stat = None
        p_val = None

    return {
        "n_blocks": n_b,
        "block_ss": round(block_ss, 6),
        "block_df": block_df,
        "block_f": round(f_stat, 6) if f_stat is not None else None,
        "block_p_value": round(p_val, 8) if p_val is not None else None,
        "rmse_without_blocking": round(rmse_no, 6),
        "rmse_with_blocking": round(rmse_blk, 6),
        "sse_without_blocking": round(sse_no, 6),
        "sse_with_blocking": round(sse_blk, 6),
    }
