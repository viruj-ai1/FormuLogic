"""Unit tests for blocking factor assignment and block-effect ANOVA."""

import numpy as np

from scientific_engine.blocking import assign_blocks, compare_blocking_anova


def test_assign_blocks_balanced_and_ccd():
    rows = [[-1.0, -1.0], [-1.0, 1.0], [1.0, -1.0], [1.0, 1.0], [0.0, 0.0], [0.0, 0.0]]
    bal = assign_blocks(rows, n_blocks=2, design_name="Factorial")
    assert bal.count(1) == 3
    assert bal.count(2) == 3

    ccd_rows = [
        [-1.0, -1.0],
        [-1.0, 1.0],
        [1.0, -1.0],
        [1.0, 1.0],
        [-1.414, 0.0],
        [1.414, 0.0],
        [0.0, 0.0],
        [0.0, 0.0],
    ]
    ccd_blocks = assign_blocks(ccd_rows, n_blocks=2, design_name="Central Composite Design")
    # Factorial points in block 1, axial points in block 2, centers split evenly
    assert ccd_blocks[:4] == [1, 1, 1, 1]
    assert ccd_blocks[4:6] == [2, 2]
    assert sorted(ccd_blocks[6:]) == [1, 2]


def test_blocking_absorbs_lot_to_lot_shift():
    # Two-factor design replicated across 2 enzyme lots with a +10.0 lot shift
    pts = np.array([
        [-1.0, -1.0],
        [-1.0, 1.0],
        [1.0, -1.0],
        [1.0, 1.0],
        [-1.0, -1.0],
        [-1.0, 1.0],
        [1.0, -1.0],
        [1.0, 1.0],
    ])
    blocks = [1, 1, 1, 1, 2, 2, 2, 2]
    X = np.column_stack([np.ones(len(pts)), pts])
    # True response: y = 80 + 5*A + 3*B + (10 if block == 2 else 0)
    y = 80.0 + 5.0 * pts[:, 0] + 3.0 * pts[:, 1] + np.array([0.0 if b == 1 else 10.0 for b in blocks])

    res = compare_blocking_anova(X, y, blocks)
    assert res["n_blocks"] == 2
    assert res["block_ss"] > 100.0
    assert res["block_p_value"] is not None and res["block_p_value"] < 1e-4
    assert res["rmse_without_blocking"] > 4.0
    assert res["rmse_with_blocking"] < 1e-6
