# urban-dmn (Python package)

Serves the built assets of the `<urban-dmn>` web component — a DMN
decision editor built on [Apache KIE](https://github.com/apache/incubator-kie-tools)'s
React DMN editor — from a FastAPI / Starlette application.

```python
from fastapi import FastAPI
import urban_dmn

app = FastAPI()
urban_dmn.mount(app, "/api/dmn")
```

The page then loads `/api/dmn/urban-dmn.js` (ES module) and
`/api/dmn/urban-dmn.css`, and uses the `<urban-dmn>` element.
TypeScript types for the host are served under `/api/dmn/types/`.

See the [repository](https://github.com/gaelgael5/urban-dmn) for the
component itself.
