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
