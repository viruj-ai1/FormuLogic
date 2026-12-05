"""DOE Design Generation Engine (P0 + P1 + Coordinate-Exchange D-Optimal)."""

import itertools
import random
from typing import List, Tuple
import numpy as np

from scientific_engine.models import DesignResult


def _build_model_matrix(
    coded_rows: List[List[float]],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
) -> np.ndarray:
    """Construct model matrix X from coded factor rows."""
    X_arr = np.array(coded_rows, dtype=float)
    n, k = X_arr.shape
    cols = [np.ones(n)]
    if main_effects:
        for j in range(k):
            cols.append(X_arr[:, j])
    if two_factor_interactions and k >= 2:
        for i, j in itertools.combinations(range(k), 2):
            cols.append(X_arr[:, i] * X_arr[:, j])
    if quadratic_effects:
        for j in range(k):
            cols.append(X_arr[:, j] ** 2)
    return np.column_stack(cols)


def _d_optimal_coordinate_exchange(
    k: int,
    n_runs: int,
    main_effects: bool,
    two_factor_interactions: bool,
    quadratic_effects: bool,
    seed: int = 42,
) -> List[List[float]]:
    """Coordinate-exchange search maximizing det(X^T X) over {-1, 0, +1}^k."""
    rng = random.Random(seed)
    levels = [-1.0, 0.0, 1.0] if quadratic_effects else [-1.0, 1.0]
    design = [[rng.choice(levels) for _ in range(k)] for _ in range(n_runs)]

    def score(rows: List[List[float]]) -> float:
        X = _build_model_matrix(rows, main_effects, two_factor_interactions, quadratic_effects)
        sign, logdet = np.linalg.slogdet(X.T @ X + 1e-8 * np.eye(X.shape[1]))
        return logdet if sign > 0 else -1e9

    best_score = score(design)
    for _ in range(3):  # 3 coordinate sweeps
        improved = False
        for i in range(n_runs):
            for j in range(k):
                orig = design[i][j]
                best_lvl = orig
                for lvl in levels:
                    if lvl == orig:
                        continue
                    design[i][j] = lvl
                    s = score(design)
                    if s > best_score + 1e-6:
                        best_score = s
                        best_lvl = lvl
                        improved = True
                design[i][j] = best_lvl
        if not improved:
            break
    return design


def generate_coded_matrix(
    design_name: str,
    k: int,
    center_points: int = 3,
    run_budget: int = 20,
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = True,
) -> Tuple[List[List[float]], int]:
    """Generate coded matrix for P0/P1 designs. Returns (rows, actual_center_points)."""
    name_lower = design_name.lower()
    rows: List[List[float]] = []

    if "box-behnken" in name_lower and k >= 3:
        for i, j in itertools.combinations(range(k), 2):
            for a, b in [(-1.0, -1.0), (-1.0, 1.0), (1.0, -1.0), (1.0, 1.0)]:
                r = [0.0] * k
                r[i], r[j] = a, b
                rows.append(r)
        for _ in range(center_points):
            rows.append([0.0] * k)
        return rows, center_points

    if "central composite" in name_lower:
        # 2^k factorial (capped at k=4 for 16 runs) + 2k axial + center points
        fact_k = min(k, 4)
        for combo in itertools.product([-1.0, 1.0], repeat=fact_k):
            r = list(combo) + [1.0 if sum(combo) >= 0 else -1.0] * (k - fact_k)
            rows.append(r)
        alpha = round(float(2 ** (fact_k / 4.0)), 3)
        for j in range(k):
            for sign in (-alpha, alpha):
                r = [0.0] * k
                r[j] = sign
                rows.append(r)
        for _ in range(center_points):
            rows.append([0.0] * k)
        return rows, center_points

    if "definitive screening" in name_lower and k >= 3:
        # 2k + 1 conference-like fold-over + center points
        for i in range(k):
            r_pos = [1.0 if j != i else 0.0 for j in range(k)]
            for j in range(k):
                if j != i and (i + j) % 2 == 1:
                    r_pos[j] = -1.0
            r_neg = [-v for v in r_pos]
            rows.append(r_pos)
            rows.append(r_neg)
        for _ in range(max(1, center_points)):
            rows.append([0.0] * k)
        return rows, max(1, center_points)

    if "plackett" in name_lower and k <= 11:
        # 12-run Plackett-Burman cyclic generator
        pb_gen = [1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1]
        for i in range(11):
            row = [float(pb_gen[(j - i) % 11]) for j in range(k)]
            rows.append(row)
        rows.append([-1.0] * k)
        for _ in range(center_points):
            rows.append([0.0] * k)
        return rows, center_points

    if "factorial" in name_lower and k <= 4:
        for combo in itertools.product([-1.0, 1.0], repeat=k):
            rows.append(list(combo))
        for _ in range(center_points):
            rows.append([0.0] * k)
        return rows, center_points

    # Default / D-Optimal / I-Optimal / Split-Plot / Mixture
    n_runs = max(run_budget, 1 + k + (k if quadratic_effects else 0) + 4)
    rows = _d_optimal_coordinate_exchange(
        k=k,
        n_runs=n_runs,
        main_effects=main_effects,
        two_factor_interactions=two_factor_interactions,
        quadratic_effects=quadratic_effects,
    )
    return rows, 0


def generate_design(
    design_name: str,
    k: int,
    center_points: int = 3,
    run_budget: int = 20,
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = True,
) -> DesignResult:
    """Generate a DOE design and return a typed DesignResult."""
    rows, actual_cp = generate_coded_matrix(
        design_name=design_name,
        k=k,
        center_points=center_points,
        run_budget=run_budget,
        main_effects=main_effects,
        two_factor_interactions=two_factor_interactions,
        quadratic_effects=quadratic_effects,
    )
    return DesignResult(
        design_name=design_name,
        coded_rows=rows,
        center_points=actual_cp,
        num_runs=len(rows),
        num_factors=k,
    )


def randomize_rows(rows: List[List[float]], seed: int | None = None) -> List[List[float]]:
    """Return a seeded, deterministically shuffled copy of coded rows."""
    out = [list(r) for r in rows]
    rng = random.Random(seed)
    rng.shuffle(out)
    return out


def generate_fractional_factorial(
    k: int,
    p: int = 1,
    center_points: int = 0,
    replicates: int = 1,
    seed: int | None = None,
) -> dict:
    """Generate a 2^(k-p) fractional factorial with generators, defining relation, resolution, and aliases."""
    if k == 4 and p == 1:
        base_rows = [list(c) for c in itertools.product([-1.0, 1.0], repeat=3)]
        rows = [r + [r[0] * r[1] * r[2]] for r in base_rows]
        generators = ["D = ABC"]
        defining_relation = "I = ABCD"
        resolution = "IV"
        aliases = {
            "A": "BCD",
            "B": "ACD",
            "C": "ABD",
            "D": "ABC",
            "AB": "CD",
            "AC": "BD",
            "AD": "BC",
        }
    else:
        base_k = max(1, k - p)
        base_rows = [list(c) for c in itertools.product([-1.0, 1.0], repeat=base_k)]
        rows = []
        for r in base_rows:
            ext = list(r)
            for idx in range(p):
                ext.append(float(np.prod(r[: min(len(r), 2 + idx)])))
            rows.append(ext[:k])
        generators = [f"F{base_k + i + 1} = prod(F1..F{min(base_k, 2 + i)})" for i in range(p)]
        defining_relation = "I = " + ", ".join(generators)
        resolution = "III" if k > 3 else "Full"
        aliases = {}

    full_rows = rows * max(1, replicates)
    for _ in range(center_points):
        full_rows.append([0.0] * k)
    if seed is not None:
        full_rows = randomize_rows(full_rows, seed=seed)

    return {
        "rows": full_rows,
        "center_points": center_points,
        "generators": generators,
        "defining_relation": defining_relation,
        "resolution": resolution,
        "aliases": aliases,
    }


def generate_ccd(
    k: int,
    face_type: str = "circumscribed",
    center_points: int = 3,
    replicates: int = 1,
    seed: int | None = None,
) -> dict:
    """Generate CCD (circumscribed, inscribed, or face-centered) with axial range warning."""
    fact_k = min(k, 4)
    alpha_circ = round(float(2 ** (fact_k / 4.0)), 3)
    warnings: List[str] = []

    if face_type == "face_centered":
        scale = 1.0
        alpha = 1.0
    elif face_type == "inscribed":
        scale = 1.0 / alpha_circ
        alpha = 1.0
    else:  # circumscribed
        scale = 1.0
        alpha = alpha_circ
        if alpha > 1.0:
            warnings.append(f"Axial points (alpha={alpha}) exceed coded [-1, 1] factor ranges.")

    rows: List[List[float]] = []
    for _ in range(max(1, replicates)):
        for combo in itertools.product([-1.0, 1.0], repeat=fact_k):
            r = [round(v * scale, 4) for v in combo] + [
                round((1.0 if sum(combo) >= 0 else -1.0) * scale, 4)
            ] * (k - fact_k)
            rows.append(r)
        for j in range(k):
            for sign in (-alpha, alpha):
                r = [0.0] * k
                r[j] = round(sign, 4)
                rows.append(r)
    for _ in range(center_points):
        rows.append([0.0] * k)

    if seed is not None:
        rows = randomize_rows(rows, seed=seed)

    return {
        "rows": rows,
        "face_type": face_type,
        "alpha": alpha,
        "center_points": center_points,
        "warnings": warnings,
    }
