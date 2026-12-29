"""Generate demonstration response data for Study 3 from each run's coded factor settings.

Scenario A (higher temperature favoured):
  Y1 = 98.0 + 0.80*A + 0.40*D - 0.30*C + 0.25*A*D + noise(sd=0.08)
  Y2 = 0.110 + 0.035*A - 0.020*B + 0.015*D + noise(sd=0.004)
  Y3 = 0.070 + 0.020*D + 0.010*A - 0.008*B + noise(sd=0.003)
  Y4 = 20 + 6*A + 3*C - 2*B + noise(sd=1.0)
  Y5 = 1500 - 250*B - 150*C + 80*A + noise(sd=40)

Scenario B (lower temperature, more dosing favoured):
  Y1 = 98.0 - 0.70*A + 0.60*D + 0.35*B - 0.20*A*B + noise(sd=0.08)
  Y2 = 0.110 - 0.030*A + 0.025*D - 0.015*B + noise(sd=0.004)
  Y3 = 0.070 + 0.015*D - 0.012*A + 0.010*C + noise(sd=0.003)
  Y4 = 20 - 5*A - 2*C + 3*D + noise(sd=1.0)
  Y5 = 1500 + 200*B - 180*C - 90*D + noise(sd=40)

Run manually:
  PYTHONPATH=.:backend backend/.venv/bin/python backend/scripts/generate_demo_study3_data.py --scenario A --seed 42
"""

import argparse
import random
from fastapi.testclient import TestClient
import database
from app.main import app


def pick_obs(y2: float, y4: float, y5: float) -> str:
    if y2 >= 0.15:
        return "Slightly elevated residual impurities"
    if y5 >= 140 and y2 < 0.15:
        return "Higher residual solvent content"
    if 20 <= y4 <= 29:
        return "Consistent assay with moderate color variation"
    if y5 <= 80:
        return "Improved aqueous washing efficiency"
    return "Satisfactory impurity removal"


def generate_for_study(client: TestClient, study_id: int, scenario: str, seed: int) -> dict:
    rng = random.Random(seed)
    runs = client.get(f"/api/doe-studies/{study_id}/runs").json()
    updates = []
    for r in sorted(runs, key=lambda x: x["run_identifier"]):
        c = r.get("coded_values") or {}
        a = float(c.get("A", 0.0))
        b = float(c.get("B", 0.0))
        c_val = float(c.get("C", 0.0))
        d = float(c.get("D", 0.0))

        if scenario.upper() == "A":
            y1 = 98.0 + 0.80 * a + 0.40 * d - 0.30 * c_val + 0.25 * a * d + rng.gauss(0, 0.08)
            y2 = 0.110 + 0.035 * a - 0.020 * b + 0.015 * d + rng.gauss(0, 0.004)
            y3 = 0.070 + 0.020 * d + 0.010 * a - 0.008 * b + rng.gauss(0, 0.003)
            y4 = 20.0 + 6.0 * a + 3.0 * c_val - 2.0 * b + rng.gauss(0, 1.0)
            y5 = 1500.0 - 250.0 * b - 150.0 * c_val + 80.0 * a + rng.gauss(0, 40.0)
        else:
            y1 = 98.0 - 0.70 * a + 0.60 * d + 0.35 * b - 0.20 * a * b + rng.gauss(0, 0.08)
            y2 = 0.110 - 0.030 * a + 0.025 * d - 0.015 * b + rng.gauss(0, 0.004)
            y3 = 0.070 + 0.015 * d - 0.012 * a + 0.010 * c_val + rng.gauss(0, 0.003)
            y4 = 20.0 - 5.0 * a - 2.0 * c_val + 3.0 * d + rng.gauss(0, 1.0)
            y5 = 1500.0 + 200.0 * b - 180.0 * c_val - 90.0 * d + rng.gauss(0, 40.0)

        y1 = round(min(100.0, max(0.1, y1)), 2)
        y2 = round(max(0.001, y2), 3)
        y3 = round(max(0.001, y3), 3)
        y4 = round(max(1.0, y4), 1)
        y5 = round(max(1.0, y5), 1)

        updates.append({
            "run_id": r["id"],
            "response_values": {"Y1": y1, "Y2": y2, "Y3": y3, "Y4": y4, "Y5": y5},
            "observations": pick_obs(y2, y4, y5),
        })

    return client.put(f"/api/doe-studies/{study_id}/save-values", json={"updates": updates}).json()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenario", choices=["A", "B"], default="A")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--db", type=str, default=None)
    args = parser.parse_args()
    if args.db:
        database.DB_PATH = args.db
    client = TestClient(app)
    print(generate_for_study(client, 3, args.scenario, args.seed))


if __name__ == "__main__":
    main()
