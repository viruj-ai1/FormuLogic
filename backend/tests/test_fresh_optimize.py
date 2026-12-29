import sys
from pathlib import Path
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app


def test_optimize_follows_updated_run_values():
    """Saving new Y1 values must immediately change /optimize predictions without manual re-analyze."""
    client = TestClient(app)
    runs = client.get("/api/doe-studies/3/runs").json()
    orig_y1 = [r["response_values"].get("Y1") for r in runs]

    try:
        # Set Y1 to 60..79
        updates_low = [
            {"run_id": r["id"], "response_values": {**(r["response_values"] or {}), "Y1": 60.0 + i}}
            for i, r in enumerate(runs)
        ]
        assert client.put("/api/doe-studies/3/save-values", json={"updates": updates_low}).status_code == 200
        opt_low = client.post("/api/doe-studies/3/optimize").json()[0]["predicted_responses"]["Y1"]
        assert 55.0 <= opt_low <= 85.0

        # Change Y1 to 90..99.5
        updates_high = [
            {"run_id": r["id"], "response_values": {**(r["response_values"] or {}), "Y1": 90.0 + 0.5 * i}}
            for i, r in enumerate(runs)
        ]
        assert client.put("/api/doe-studies/3/save-values", json={"updates": updates_high}).status_code == 200
        opt_high = client.post("/api/doe-studies/3/optimize").json()[0]["predicted_responses"]["Y1"]
        assert opt_high > opt_low + 10.0
    finally:
        # Restore original Y1 values
        restore = [
            {"run_id": r["id"], "response_values": {**(r["response_values"] or {}), "Y1": orig_y1[i]}}
            for i, r in enumerate(runs)
        ]
        client.put("/api/doe-studies/3/save-values", json={"updates": restore})
