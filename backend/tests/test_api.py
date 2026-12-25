import uuid

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c


def test_health_and_providers(client: TestClient):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    p = client.get("/api/providers")
    assert p.status_code == 200
    body = p.json()
    provider_ids = {item["id"] for item in body["providers"]}
    assert {"openalex", "mdpi", "un_stats", "crossref", "europe_pmc", "semantic_scholar"}.issubset(provider_ids)
    assert body["google_scholar"]["supported"] is False


def test_auth_projects_isolation_and_validation(client: TestClient):
    email_a = f"test_{uuid.uuid4().hex[:8]}@example.edu"
    email_b = f"test_{uuid.uuid4().hex[:8]}@example.edu"

    # Unauthenticated request rejected
    assert client.get("/api/projects").status_code == 401

    # Register user A
    reg_a = client.post(
        "/api/auth/register",
        json={"email": email_a, "full_name": "Ada Researcher", "password": "SecurePassword123!"},
    )
    assert reg_a.status_code == 201
    token_a = reg_a.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"email": email_a, "full_name": "Ada Dup", "password": "SecurePassword123!"},
    )
    assert dup.status_code == 409

    # Login user A
    login = client.post("/api/auth/login", json={"email": email_a, "password": "SecurePassword123!"})
    assert login.status_code == 200

    # Create project & note as user A
    proj = client.post(
        "/api/projects",
        headers=headers_a,
        json={"title": "Sleep Literature Audit", "description": "Testing workspace CRUD"},
    )
    assert proj.status_code == 201
    proj_id = proj.json()["id"]

    note = client.post(
        f"/api/projects/{proj_id}/notes",
        headers=headers_a,
        json={"title": "Scope", "content": "Include RCTs and meta-analyses."},
    )
    assert note.status_code == 201

    # User B cannot access User A's project
    reg_b = client.post(
        "/api/auth/register",
        json={"email": email_b, "full_name": "Other User", "password": "SecurePassword123!"},
    )
    token_b = reg_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}
    assert client.get(f"/api/projects/{proj_id}", headers=headers_b).status_code == 404

    # Custom date mode without date bounds rejected
    bad_req = client.post(
        "/api/research",
        headers=headers_a,
        json={
            "intention": "verify",
            "raw_input": "Exercise improves sleep quality.",
            "date_mode": "custom",
        },
    )
    assert bad_req.status_code == 400

    # Document upload extraction works for TXT
    upload = client.post(
        "/api/research/upload-document",
        headers=headers_a,
        files={
            "file": (
                "draft.txt",
                b"Aerobic exercise improves sleep quality in adults with insomnia. "
                b"Long-term randomized trials confirm sustained reductions in depressive symptoms.",
                "text/plain",
            )
        },
    )
    assert upload.status_code == 200
    assert len(upload.json()["statements"]) >= 1

    # Encrypted Gemini API key save / mask / onboarding / remove (without hitting external Google API)
    save_key = client.post(
        "/api/settings/gemini-key",
        headers=headers_a,
        json={"api_key": "AIzaSyTestExampleKeyValue1234567890", "validate_live": False},
    )
    assert save_key.status_code == 200
    body_k = save_key.json()
    assert body_k["has_gemini_key"] is True
    assert body_k["gemini_onboarding_done"] is True
    assert body_k["gemini_key_hint"] == "AIza...7890"
    assert "AIzaSyTestExampleKeyValue1234567890" not in str(body_k)

    # Confirm key is encrypted at rest in DB
    from app.database import SessionLocal
    from app.models.user import User
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == email_a).first()
        assert u is not None and u.encrypted_gemini_key is not None
        assert "AIzaSyTestExampleKeyValue1234567890" not in u.encrypted_gemini_key

    del_key = client.delete("/api/settings/gemini-key", headers=headers_a)
    assert del_key.status_code == 200
    assert del_key.json()["has_gemini_key"] is False

    # Clean up test project
    assert client.delete(f"/api/projects/{proj_id}", headers=headers_a).status_code == 204
