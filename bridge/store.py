import hashlib
import json
import re
from pathlib import Path

import httpx

PIN_URL = "https://api.pinata.cloud/pinning/pinFileToIPFS"
DEFAULT_GATEWAY = "https://gateway.pinata.cloud"
TIMEOUT_S = 30
CID_PATTERN = re.compile(r"^[A-Za-z0-9-]{10,100}$")


def canonical_bytes(entry):
    return json.dumps(entry, sort_keys=True, separators=(",", ":")).encode("utf-8")


def valid_cid(cid):
    return bool(CID_PATTERN.match(cid))


class EntryStore:
    def __init__(self, cache_dir, jwt=None, gateway=None, transport=None):
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.jwt = jwt
        self.gateway = (gateway or DEFAULT_GATEWAY).rstrip("/")
        if not self.gateway.startswith("http"):
            self.gateway = f"https://{self.gateway}"
        self.client = httpx.Client(timeout=TIMEOUT_S, transport=transport)

    def _cache_path(self, cid):
        return self.cache_dir / f"{cid}.json"

    def gateway_url(self, cid):
        return f"{self.gateway}/ipfs/{cid}"

    def pin(self, entry):
        body = canonical_bytes(entry)
        name = f"autoevolve-{hashlib.sha256(body).hexdigest()[:16]}"
        response = self.client.post(
            PIN_URL,
            headers={"Authorization": f"Bearer {self.jwt}"},
            files={"file": (f"{name}.json", body, "application/json")},
            data={"pinataMetadata": json.dumps({"name": name}), "pinataOptions": json.dumps({"cidVersion": 1})},
        )
        response.raise_for_status()
        cid = response.json()["IpfsHash"]
        self._cache_path(cid).write_bytes(body)
        return cid

    def pin_baked(self, entry):
        body = canonical_bytes(entry)
        cid = "baked-" + hashlib.sha256(body).hexdigest()[:32]
        self._cache_path(cid).write_bytes(body)
        return cid

    def fetch(self, cid):
        cached = self._cache_path(cid)
        if cached.exists():
            return json.loads(cached.read_bytes())
        response = self.client.get(self.gateway_url(cid), follow_redirects=True)
        response.raise_for_status()
        entry = response.json()
        cached.write_bytes(canonical_bytes(entry))
        return entry
