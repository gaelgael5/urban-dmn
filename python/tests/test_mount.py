"""`pip install urban-dmn` puis `mount(app, chemin)` :
le JS, le CSS et les types sont servis à ce chemin."""

from starlette.applications import Starlette
from starlette.testclient import TestClient

import urban_dmn


def _mounted_client() -> TestClient:
    app = Starlette()
    urban_dmn.mount(app, "/api/dmn")
    return TestClient(app)


def test_mount_serves_the_component():
    client = _mounted_client()

    response = client.get("/api/dmn/urban-dmn.js")
    assert response.status_code == 200
    assert "urban-dmn" in response.text


def test_mount_serves_the_stylesheet():
    client = _mounted_client()

    response = client.get("/api/dmn/urban-dmn.css")
    assert response.status_code == 200


def test_mount_serves_the_types():
    client = _mounted_client()

    types = client.get("/api/dmn/types/contract/types.d.ts")
    assert types.status_code == 200
    assert "Delegates" in types.text


def test_mount_on_fastapi():
    from fastapi import FastAPI

    app = FastAPI()
    urban_dmn.mount(app, "/api/dmn")
    client = TestClient(app)

    assert client.get("/api/dmn/urban-dmn.js").status_code == 200
    assert client.get("/api/dmn/urban-dmn.css").status_code == 200


def test_version_is_pinnable():
    assert urban_dmn.__version__


def test_export_capabilities_are_published_for_servers():
    """Standard d'export urban-* (§1.1) : un serveur annonce les
    formats sans navigateur, depuis le paquet."""
    import json
    from pathlib import Path

    data = json.loads(
        (Path(urban_dmn.__file__).parent / "static" / "export-capabilities.json")
        .read_text(encoding="utf-8"))
    assert data["standard"] == "1"
    assert data["component"] == {
        "name": "urban-dmn", "version": urban_dmn.__version__}
    assert [f["id"] for f in data["formats"]] == ["svg", "png", "dmn"]

    client = _mounted_client()
    served = client.get("/api/dmn/export-capabilities.json")
    assert served.status_code == 200
    assert served.json() == data
