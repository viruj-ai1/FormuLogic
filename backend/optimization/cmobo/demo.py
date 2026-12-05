"""Self-contained CMOBO demo script for a synthetic 4-factor API process optimization."""

from __future__ import annotations

import itertools
import math
import random

from optimization.cmobo.optimizer import suggest_candidates
from optimization.cmobo.schemas import (
    CMOBORequest,
    ConstraintSpec,
    FactorSpec,
    ResponseSpec,
)


def simulate_api_process(
    temp: float,
    ph: float,
    time_h: float,
    solvent_ratio: float,
    rng: random.Random,
) -> dict[str, float]:
    """Synthetic API-process simulator (4 CPPs -> Yield, Purity, Impurity, Cost)."""
    # Normalized coordinates around a sweet spot near Temp=68, pH=6.8, Time=5.5, SolventRatio=0.45
    t_n = (temp - 68.0) / 15.0
    ph_n = (ph - 6.8) / 1.5
    tm_n = (time_h - 5.5) / 2.5
    sr_n = (solvent_ratio - 0.45) / 0.25

    yield_val = (
        94.5
        - 4.2 * t_n * t_n
        - 2.8 * ph_n * ph_n
        - 2.5 * tm_n * tm_n
        - 1.8 * sr_n * sr_n
        + 1.1 * t_n * sr_n
        + rng.gauss(0.0, 0.15)
    )
    purity_val = (
        99.1
        - 0.7 * t_n * t_n
        - 0.5 * ph_n * ph_n
        - 0.35 * max(0.0, temp - 72.0) / 10.0
        + 0.2 * sr_n
        + rng.gauss(0.0, 0.05)
    )
    impurity_val = (
        0.22
        + 0.14 * max(0.0, (temp - 65.0) / 10.0) ** 1.4
        + 0.08 * ph_n * ph_n
        + 0.06 * max(0.0, tm_n)
        + rng.gauss(0.0, 0.015)
    )
    cost_val = (
        420.0
        + 18.0 * solvent_ratio * 10.0
        + 12.0 * time_h
        + 1.5 * temp
        + rng.gauss(0.0, 2.0)
    )

    return {
        "Yield": round(min(99.5, max(65.0, yield_val)), 2),
        "Purity": round(min(99.9, max(90.0, purity_val)), 2),
        "Impurity": round(max(0.02, impurity_val), 3),
        "Cost": round(max(200.0, cost_val), 1),
    }


def build_ccd_dataset(factors: list[FactorSpec], seed: int = 42) -> list[dict]:
    """Generate a 4-factor Central Composite Design (2^4 factorial + 8 axial + 3 center = 27 runs)."""
    rng = random.Random(seed)
    alpha = 1.414  # Face/practical axial alpha scaled within bounds

    coded_points: list[tuple[float, float, float, float]] = []
    # 16 factorial corners (-1, +1)
    for combo in itertools.product((-1.0, 1.0), repeat=4):
        coded_points.append(combo)
    # 8 axial points
    for axis in range(4):
        for sign in (-1.0, 1.0):
            pt = [0.0, 0.0, 0.0, 0.0]
            pt[axis] = sign * alpha
            coded_points.append(tuple(pt))  # type: ignore[arg-type]
    # 3 center points
    for _ in range(3):
        coded_points.append((0.0, 0.0, 0.0, 0.0))

    runs: list[dict] = []
    for idx, c in enumerate(coded_points, start=1):
        actual: dict[str, float] = {}
        for j, f in enumerate(factors):
            mid = 0.5 * (f.low + f.high)
            half = 0.5 * (f.high - f.low) / alpha
            val = min(f.high, max(f.low, mid + c[j] * half))
            actual[f.name] = round(val, 3)

        resp = simulate_api_process(
            actual["Temperature"],
            actual["pH"],
            actual["Time"],
            actual["SolventRatio"],
            rng,
        )
        runs.append(
            {
                "run_identifier": f"CCD-{idx:03d}",
                "actual_values": actual,
                "response_values": resp,
            }
        )
    return runs


def main() -> None:
    factors = [
        FactorSpec(name="Temperature", low=50.0, high=90.0, type="continuous"),
        FactorSpec(name="pH", low=5.0, high=8.5, type="continuous"),
        FactorSpec(name="Time", low=2.0, high=10.0, type="continuous"),
        FactorSpec(name="SolventRatio", low=0.2, high=0.8, type="continuous"),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize", min_limit=90.0),
        ResponseSpec(name="Purity", goal="maximize"),
        ResponseSpec(name="Impurity", goal="minimize", max_limit=0.5),
        ResponseSpec(name="Cost", goal="minimize"),
    ]
    constraints = [
        ConstraintSpec(kind="factor_bound", enforcement="hard", target_name="Temperature", upper=75.0),
        ConstraintSpec(kind="factor_bound", enforcement="hard", target_name="Time", upper=7.0),
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=90.0),
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.5),
    ]

    observations = build_ccd_dataset(factors, seed=42)
    print(f"Seeded {len(observations)} CCD runs for synthetic API process.\n")

    for round_num in (1, 2):
        print(f"=== CMOBO Round {round_num} ===")
        req = CMOBORequest(
            factors=factors,
            responses=responses,
            constraints=constraints,
            observations=observations,
            n_candidates=5,
            mc_samples=64,
            factor_tolerances={"Temperature": 2.0, "Time": 0.25},
            seed=42 + round_num,
        )
        res = suggest_candidates(req)
        if res.warnings:
            print("Warnings:", res.warnings)

        print(f"Proposed Candidates ({len(res.candidates)}):")
        for c in res.candidates:
            rob = c.robustness.perturbed_joint_pass_probability if c.robustness else None
            print(
                f"  Rank {c.rank} | Pareto={c.is_pareto} | "
                f"Factors={ {k: round(v, 2) for k, v in c.factors.items()} } | "
                f"Means={ {k: round(v, 2) for k, v in c.predicted_means.items()} } | "
                f"Feas={c.feasibility_probability:.2%} | Rob={f'{rob:.2%}' if rob is not None else 'N/A'}"
            )

        print(f"\nObserved Feasible Pareto Front ({len(res.observed_pareto_front)} points):")
        for pt in res.observed_pareto_front[:5]:
            print(
                f"  Factors={ {k: round(v, 2) for k, v in pt['factors'].items()} } -> "
                f"Responses={ {k: round(v, 2) for k, v in pt['responses'].items()} }"
            )

        # Simulate experimental confirmation on top candidate before Round 2
        if round_num == 1 and res.candidates:
            top = res.candidates[0]
            rng = random.Random(100 + round_num)
            obs_resp = simulate_api_process(
                top.factors["Temperature"],
                top.factors["pH"],
                top.factors["Time"],
                top.factors["SolventRatio"],
                rng,
            )
            observations.append(
                {
                    "run_identifier": f"CMOBO-CONF-{round_num}",
                    "actual_values": top.factors,
                    "response_values": obs_resp,
                }
            )
            print(f"\nSimulated Confirmation Run Added: {top.factors} -> {obs_resp}\n")


if __name__ == "__main__":
    main()
