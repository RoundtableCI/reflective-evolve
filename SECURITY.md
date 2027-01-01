# Security

Report vulnerabilities privately through GitHub's "Report a vulnerability" button on the Security tab. Please do not open a public issue.

## Status

Experimental. Not audited. Use testnet wallets that hold nothing of value.

## What to know

- **Model-written code is untrusted.** It runs in a container with no network and read-only mounts. Code shipped in this repository runs in a plain subprocess. `HARNESS_SANDBOX=unsafe-local` removes the container for everything and lets model output read your files.
- **Memory entries are public and written by strangers.** They are quoted to the model as data, but that does not stop prompt injection. The sandbox is what limits the damage.
- **The bridge** refuses writes when it holds chain or Pinata credentials and no `BRIDGE_TOKEN` is set. Do not expose it publicly without TLS.
- **The proof** shows that committed scores improved under a committed weighting. It does not prove a lesson is correct or that a model produced the code.
