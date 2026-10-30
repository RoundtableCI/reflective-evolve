import hashlib
import json
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from bridge.hub import EventHub, sse_frame
from bridge.store import EntryStore, valid_cid

ROOT = Path(__file__).parent.parent
BAKED_DIR = ROOT / "shared" / "baked"
CACHE_DIR = ROOT / "cache" / "entries"
SEPOLIA_CHAIN_ID = 11155111


def _baked_tx(payload):
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
    return f"baked-tx-{digest[:24]}"


def create_app(offline=None, store=None):
    load_dotenv(ROOT / ".env")
    if offline is None:
        offline = os.environ.get("OFFLINE") == "1"
    jwt = os.environ.get("PINATA_JWT")
    store = store or EntryStore(CACHE_DIR, jwt=jwt, gateway=os.environ.get("PINATA_GATEWAY"))
    registry = os.environ.get("REGISTRY_ADDRESS")
    hub = EventHub()

    app = FastAPI(title="AutoEvolve bridge")
    app.state.hub = hub
    app.add_middleware(
        CORSMiddleware,
        allow_origins=os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(","),
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    def require_chain():
        if offline:
            return
        raise HTTPException(503, "Chain calls are not configured yet. Set OFFLINE=1 to use baked replies.")

    def baked_tx_reply(payload, **extra):
        return {"tx": _baked_tx(payload), "baked": True, **extra}

    @app.get("/health")
    def health():
        return {
            "ok": True,
            "offline": offline,
            "chainId": SEPOLIA_CHAIN_ID,
            "registry": registry or None,
            "pinata": bool(jwt),
        }

    @app.post("/pin")
    def pin(entry: dict):
        if "entry_id" in entry:
            raise HTTPException(422, "entry_id must not be in the blob, it is derived from the CID")
        if offline:
            return {"cid": store.pin_baked(entry), "baked": True}
        if not jwt:
            raise HTTPException(503, "PINATA_JWT is not set")
        try:
            return {"cid": store.pin(entry)}
        except httpx.HTTPError as error:
            raise HTTPException(502, f"Pinata upload failed: {type(error).__name__}") from error

    @app.get("/entry/{cid}")
    def entry(cid: str):
        if not valid_cid(cid):
            raise HTTPException(400, "Invalid CID")
        try:
            return store.fetch(cid)
        except httpx.HTTPError as error:
            raise HTTPException(502, f"Gateway fetch failed: {type(error).__name__}") from error

    @app.get("/memory")
    def memory(task: str, k: int = 5):
        require_chain()
        seeded = json.loads((BAKED_DIR / "memory_seed.json").read_text(encoding="utf-8"))
        return seeded[: max(k, 0)]

    @app.post("/submit")
    def submit(body: dict):
        require_chain()
        return baked_tx_reply(body, status="verified")

    @app.post("/submit-negative")
    def submit_negative(body: dict):
        require_chain()
        return baked_tx_reply(body)

    @app.post("/evidence")
    def evidence(body: dict):
        require_chain()
        return baked_tx_reply(body)

    @app.post("/events")
    async def post_event(event: dict):
        hub.publish(event)
        return {"ok": True}

    @app.get("/events")
    async def stream_events(request: Request):
        queue = hub.subscribe()

        async def frames():
            try:
                while not await request.is_disconnected():
                    yield sse_frame(await queue.get())
            finally:
                hub.unsubscribe(queue)

        return StreamingResponse(frames(), media_type="text/event-stream")

    return app


app = create_app()
