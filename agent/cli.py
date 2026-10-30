import argparse
import logging
import os
import time
from pathlib import Path

from dotenv import load_dotenv

from agent import loop, memory
from agent.events import EventSink
from agent.llm import FeatherlessClient, OfflineClient
from agent.settlement import BakedSettlement

# Replaced by each agent's wallet address when the bridge lands.
STUB_AUTHOR = "0x" + "00" * 20


def parse_args(argv=None):
    parser = argparse.ArgumentParser(prog="python -m agent")
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("run")
    run.add_argument("--task", required=True)
    run.add_argument("--agent", choices=["A", "B"], required=True)
    run.add_argument("--memory", choices=["on", "off"], default="off")
    run.add_argument("--offline", action="store_true")
    run.add_argument("--scenario", choices=["clean", "regression"], default="clean")
    run.add_argument("--run-id")
    seed = commands.add_parser("seed-memory")
    seed.add_argument("--run-id", required=True)
    return parser.parse_args(argv)


def main(argv=None):
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    args = parse_args(argv)
    if args.command == "seed-memory":
        seeded = memory.seed_from_run(Path("runs") / args.run_id)
        print(f"seeded {len(seeded)} entries from {args.run_id}")
        return
    agent_id = f"agent{args.agent}"
    run_id = args.run_id or f"{args.task}-{agent_id}-{int(time.time())}"

    offline = args.offline or os.environ.get("OFFLINE") == "1"
    llm = OfflineClient(args.task, args.scenario) if offline else FeatherlessClient()
    sink = EventSink(run_id, agent_id, None if offline else os.environ.get("BRIDGE_URL"))
    tree = loop.Tree(sink)
    settlement = BakedSettlement(sink, tree)

    best = loop.run(llm, sink, settlement, tree, args.task, agent_id, STUB_AUTHOR, args.memory == "on")
    print(f"{run_id}: kept {best.name} scores={best.scores} total={best.total}")
    print(f"events: {Path(sink.path)}")
