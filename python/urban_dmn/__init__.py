"""urban-dmn — DMN decision editor web component.

The package embeds the built JS and CSS (and the TypeScript types) of
the ``<urban-dmn>`` custom element, and serves them from a FastAPI /
Starlette application::

    import urban_dmn
    urban_dmn.mount(app, "/api/dmn")

The page then loads ``<path>/urban-dmn.js`` (ES module) and
``<path>/urban-dmn.css``, and uses the ``<urban-dmn>`` element.
"""

from pathlib import Path

__version__ = "1.0.0"

STATIC_DIR = Path(__file__).parent / "static"


def mount(app, path: str = "/api/dmn") -> None:
    """Serves the component's built assets at ``path``.

    ``app`` is a FastAPI or Starlette application. The JS module is
    then available at ``{path}/urban-dmn.js``, the stylesheet at
    ``{path}/urban-dmn.css``, the TypeScript types under
    ``{path}/types/`` and the export capabilities (urban-* export
    standard) at ``{path}/export-capabilities.json``.
    """

    from starlette.staticfiles import StaticFiles

    app.mount(path, StaticFiles(directory=STATIC_DIR), name="urban-dmn")
