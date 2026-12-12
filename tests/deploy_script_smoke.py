#!/usr/bin/env python3
"""Exercise Docker CLI deployment and rollback with a local fake Docker command."""

import json
import os
from pathlib import Path
import subprocess
import tempfile


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "deploy-unraid.sh"


FAKE_DOCKER = r'''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path

state_path = Path(os.environ["MOCK_DOCKER_STATE"])
trace_path = Path(os.environ["MOCK_DOCKER_TRACE"])
state = json.loads(state_path.read_text())
args = sys.argv[1:]
with trace_path.open("a") as trace:
    trace.write(json.dumps(args) + "\n")

def save():
    state_path.write_text(json.dumps(state))

if args[0] == "build":
    raise SystemExit(0)
if args[:2] == ["container", "inspect"]:
    raise SystemExit(0 if args[2] in state else 1)
if args[0] == "stop":
    state[args[1]]["running"] = False
    save()
    raise SystemExit(0)
if args[0] == "rename":
    state[args[2]] = state.pop(args[1])
    save()
    raise SystemExit(0)
if args[0] == "run":
    name = args[args.index("--name") + 1]
    state[name] = {"image": args[-1], "running": True, "health": os.environ.get("MOCK_HEALTH", "healthy")}
    save()
    print("mock-container-id")
    raise SystemExit(0)
if args[0] == "inspect":
    name = args[-1]
    if name not in state:
        raise SystemExit(1)
    print(state[name]["health"])
    raise SystemExit(0)
if args[0] == "logs":
    print("mock startup log")
    raise SystemExit(0)
if args[0] == "rm":
    name = args[-1]
    state.pop(name, None)
    save()
    raise SystemExit(0)
if args[0] == "start":
    state[args[1]]["running"] = True
    save()
    raise SystemExit(0)
print("unexpected fake docker invocation: " + repr(args), file=sys.stderr)
raise SystemExit(2)
'''


def run_case(health: str) -> tuple[subprocess.CompletedProcess[str], dict, list[list[str]]]:
    with tempfile.TemporaryDirectory(prefix="pisteurr-deploy-test-") as temporary:
        root = Path(temporary)
        fake_bin = root / "bin"
        fake_bin.mkdir()
        docker = fake_bin / "docker"
        docker.write_text(FAKE_DOCKER)
        docker.chmod(0o755)

        sources = {}
        publishers = {}
        for key in (
            "SOURCE_MOVIES", "SOURCE_TV", "SOURCE_ANIMES", "SOURCE_DOCUMENTAIRES",
            "SOURCE_REALITYTV", "SOURCE_SHORTS", "SOURCE_STANDUPS", "SOURCE_THEATRE",
        ):
            path = root / key.lower()
            path.mkdir()
            sources[key] = path
            if key == "SOURCE_MOVIES":
                publisher = path / "selected"
                publisher.mkdir()
                publishers[key.replace("SOURCE_", "PUBLISH_")] = publisher
        temporary = root / "temporary"
        temporary.mkdir()
        env_file = root / ".env"
        env_file.write_text("\n".join([
            "PUID=99", "PGID=100", "WEB_BIND_IP=127.0.0.1", "WEB_PORT=8787",
            *(f"{key}={value}" for key, value in sources.items()),
            *(f"{key}={value}" for key, value in publishers.items()),
            "PUBLISH_MOVIES_REL=selected", f"TEMP_DIR={temporary}", "",
        ]))

        state_path = root / "state.json"
        state_path.write_text(json.dumps({
            "piste-claire-preview": {"image": "legacy", "running": True, "health": "healthy"},
        }))
        trace_path = root / "trace.jsonl"
        environment = os.environ | {
            "PATH": f"{fake_bin}:{os.environ['PATH']}",
            "MOCK_DOCKER_STATE": str(state_path),
            "MOCK_DOCKER_TRACE": str(trace_path),
            "MOCK_HEALTH": health,
        }
        result = subprocess.run(
            [str(SCRIPT), "--env-file", str(env_file), "--replace-container", "piste-claire-preview"],
            text=True, capture_output=True, env=environment, check=False,
        )
        return result, json.loads(state_path.read_text()), [
            json.loads(line) for line in trace_path.read_text().splitlines()
        ]


def main() -> None:
    success, state, trace = run_case("healthy")
    assert success.returncode == 0, success.stderr
    assert set(state) == {"pisteurr"}, state
    assert state["pisteurr"]["running"] is True
    commands = [args[0] for args in trace]
    assert commands.index("build") < commands.index("stop") < commands.index("rename") < commands.index("run") < commands.index("rm")
    run_args = trace[commands.index("run")]
    assert run_args.count("--mount") == 10
    assert "--read-only" in run_args and "--cap-drop" in run_args
    assert "127.0.0.1:8787:8080" in run_args
    assert any(arg.startswith("type=bind,source=") and ",target=/media/publish/movies" in arg
               for arg in run_args)
    assert any(arg.startswith("type=bind,source=") and ",target=/work" in arg for arg in run_args)
    assert "PISTE_PUBLISH_MOVIES_REL=selected" in run_args

    failed, state, trace = run_case("unhealthy")
    assert failed.returncode != 0
    assert set(state) == {"piste-claire-preview"}, state
    assert state["piste-claire-preview"]["running"] is True, state
    assert state["piste-claire-preview"]["image"] == "legacy", state
    assert "start" in [args[0] for args in trace]
    print("Docker CLI deployment waits for health; failed upgrades restore the previous container.")


if __name__ == "__main__":
    main()
