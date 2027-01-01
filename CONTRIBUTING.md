# Contributing

Thanks for helping. Reflective Evolve is experimental, testnet-only software.

## Setup

    python -m venv .venv
    # activate it, then:
    pip install -r agent/requirements.txt -r bridge/requirements.txt
    pytest agent/tests bridge/tests

Dashboard: `cd dashboard && npm ci && npm test`. `npm run lint` still reports React Compiler warnings; fixing them is a good first issue. Contracts: `cd contracts && forge test` (clone with `--recurse-submodules`).

## Pull requests

- Open an issue first for anything large.
- Add a test for behaviour you change.
- Interfaces live in `shared/` and `docs/02-INTERFACES.md`. Change both together.
- Never commit keys, tokens or `.env` files. Use testnet wallets only.
- Treat memory entries and model output as untrusted input.
