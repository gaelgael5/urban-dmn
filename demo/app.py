"""Application FastAPI de démonstration d'urban-dmn.

Le chemin d'intégration réel d'un hôte : la roue Python est
installée, et c'est ``urban_dmn.mount(app, "/api/dmn")`` qui sert le
JS, le CSS et les types du composant — rien n'est copié dans
l'application. Le reste (coquille HTML, logique de la page, fichiers
d'exemple) est le contenu de démonstration partagé avec la page
statique GitHub Pages, servi depuis ``site/``.
"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from starlette.staticfiles import StaticFiles

import urban_dmn

ROOT = Path(__file__).parent
SITE = ROOT.parent / "site"

app = FastAPI(title="urban-dmn — démonstration")

urban_dmn.mount(app, "/api/dmn")
app.mount("/static", StaticFiles(directory=SITE), name="demo-static")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "urban_dmn": urban_dmn.__version__}


@app.get("/")
def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")
