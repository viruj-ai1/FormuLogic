import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_qbd.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_product_project_unit_operation_flow():
    client = TestClient(main.app)

    # 1. Create Product
    r = client.post(
        "/api/products",
        json={
            "name": "Fosravuconazole",
            "api_name": "Fosravuconazole",
            "therapeutic_area": "Antifungal",
            "description": "Oral prodrug API",
        },
    )
    assert r.status_code == 201
    product = r.json()
    pid = product["id"]

    # 2. Create Project inside Product
    r = client.post(
        f"/api/products/{pid}/projects",
        json={
            "name": "Fosravuconazole API Development",
            "development_stage": "Process development",
            "objective": "Optimize synthesis process",
            "owner": "Dr. Sharma",
        },
    )
    assert r.status_code == 201
    project = r.json()
    prid = project["id"]
    assert project["product_id"] == pid
    assert project["scale"] == "Laboratory"
    assert project["version"] == "1.0"
    assert project["dosage_form"] == ""

    # 3. Add Unit Operations
    r1 = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={
            "name": "Step 1: Coupling Reaction",
            "operation_type": "Chemical Reaction",
            "description": "Key C-N coupling",
            "suggested_factors": ["Reaction temperature", "Reaction time"],
            "suggested_responses": ["Reaction conversion", "Product yield"],
        },
    )
    assert r1.status_code == 201
    uo1 = r1.json()
    assert uo1["sequence_order"] == 1

    r2 = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={
            "name": "Step 2: Crystallization",
            "operation_type": "Crystallization",
            "description": "Final API crystallization",
            "suggested_factors": ["Cooling rate", "Seed loading"],
            "suggested_responses": ["Crystal yield", "Particle size distribution"],
        },
    )
    assert r2.status_code == 201
    uo2 = r2.json()
    assert uo2["sequence_order"] == 2

    # 4. Reorder Unit Operations
    r_re = client.put(
        f"/api/projects/{prid}/unit-operations/reorder",
        json={"ordered_ids": [uo2["id"], uo1["id"]]},
    )
    assert r_re.status_code == 200
    reordered = r_re.json()
    assert reordered[0]["id"] == uo2["id"]
    assert reordered[0]["sequence_order"] == 1

    # 5. Approve Process Flow
    r_app = client.patch(
        f"/api/projects/{prid}",
        json={"process_flow_approved": True},
    )
    assert r_app.status_code == 200
    assert r_app.json()["process_flow_approved"] is True

    # 6. Cascade Delete Product
    r_del = client.delete(f"/api/products/{pid}")
    assert r_del.status_code == 204
    assert client.get(f"/api/projects/{prid}").status_code == 404


def test_list_products_endpoint():
    client = TestClient(main.app)
    r_empty = client.get("/api/products")
    assert r_empty.status_code == 200
    assert r_empty.json() == []

    client.post("/api/products", json={"name": "ProdA", "api_name": "API-A"})
    r_list = client.get("/api/products")
    assert r_list.status_code == 200
    assert len(r_list.json()) == 1
    assert r_list.json()[0]["name"] == "ProdA"
