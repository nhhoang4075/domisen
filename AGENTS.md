# AGENTS.md: guide for people and coding agents working on Domisen

Domisen is a smart home model: two ESP32 boards (`guard` and `comfort`) talk to a server over MQTT. Firmware is in `firmware/` (PlatformIO, C++), the server in `server/` (Bun, TypeScript, PostgreSQL), the dashboard in `web/` (React).

## Read first

1. `README.md`: setup, running the broker, flashing.
2. `docs/architecture.md`: **the architecture rules, mandatory**. Pure core, devices know nothing about hardware.
3. `docs/mqtt-topics.md`: topic names and payloads of every device. This is the contract.
4. `docs/gpio.md`: GPIO pins and wiring.
5. `docs/code-walkthrough.html`: illustrated explanation of the code and components (open in a browser).
6. `docs/server.md`: server behaviour, API, WebSocket and tables. For server work treat it like `docs/architecture.md`.

The documents in `docs/` are written in Vietnamese.

## Conventions

- **No comments in code.** Keep only tool directives such as shebangs. Put the reasons and non-obvious behaviour in the folder's `README.md`.
- **One README per code folder**, in two files: `README.md` (English) and `README.vi.md` (Vietnamese). Update both, in the same change as the code.
- **English** for identifiers, file and folder names, test names, logs, startup errors, branch names, commit messages and comments in config files.
- **Vietnamese** for what users read: interface text, alerts, notifications, event log sentences, user-facing API errors, OLED text, and the documents in `docs/`.

## Rules that must not be broken

- **Pure core.** `core`, `protocol`, `services` do not include Arduino, WiFi, PubSubClient or any adapter. `bash tools/check-purity.sh` must be clean.
- **One name, one source.** Topics are built only in `protocol/Topics.h`. No `"domisen/..."` strings elsewhere.
- **Devices know nothing about hardware.** GPIO pins, LEDC channels and sensor libraries appear only in `adapters_esp32` and in a board's `main.cpp`.
- **Every new port has a fake and a contract test.** Every new device has a test that runs on a laptop (`pio test -e native`).
- **Missing configuration stops the program**, it never carries on silently.
- **Never commit secrets.** `firmware/include/domisen_config.h` and `broker/passwd` are git-ignored; do not force them in, and do not paste passwords into issues, PRs or logs.
- Include paths are relative to `src/`: `#include <shared/core/Ports.h>`, never `../`.

## The spec is the source of truth

Code that differs from `docs/mqtt-topics.md` or `docs/architecture.md` is **a bug in the code**, even if it runs and the tests pass.

- **Do not edit a document to match the code.** Documents change only when the project owner decides to change the design.
- **If a document looks wrong or incomplete** (contradiction, missing detail, a better way): **stop and report it in the issue** with a comment saying what the document says, what you propose and why. Wait for the owner's approval. Do not substitute something "simpler".
- **Before coding**, list the concrete requirements in the issue and documents (field names, values, pins, libraries, error codes) and follow them exactly.
- Details the documents do not cover (function and variable names, file layout) are the implementer's choice, within the architecture.

## Writing issues

An issue **cannot** explain all the logic and APIs. Each task issue points the implementer to clear, reliable sources:

- A section **"Libraries and documents to read"** with: the libraries (full name, **pinned version**, which board uses it), the APIs (links to the official documentation of the exact function or class) and component documentation (datasheet, manufacturer guide).
- **Prefer official sources:** Espressif and PlatformIO documentation, the library's own repository and docs, the chip maker's datasheet. Community posts only as a supplement, marked as such.
- **Open every link before posting.** No links from memory. If there is no stable link, write "no link yet".
- State what is **unverified** (for example a library version that exists in the registry but has not been built with the pinned platform).
- Do not copy APIs into the issue. State **the goal, the concrete values from the project documents** (field names, pins, numbers) and where to read how to do it.

## Tools

PlatformIO, run in `firmware/`:

| Command | Job |
| --- | --- |
| `pio test -e native` | Core, protocol, services and contract tests on the laptop, no board. |
| `bash tools/check-purity.sh` | The core touches no hardware. |
| `pio run` | Builds both boards (needs `include/domisen_config.h`, copied from `domisen_config.example.h`; dummy values are fine for building). |

Server, run in `server/` (install once with `bun install` at the repo root):

| Command | Job |
| --- | --- |
| `bun test` | Core, services, API and MQTT adapter with fakes and an in-test broker. |
| `TEST_DATABASE_URL=postgres://.../domisen_test bun test` | Adds the PostgreSQL contract tests (CI always does). |
| `bun run typecheck` | TypeScript. |

Web, run in `web/` (the page is served by the server, see `web/README.md`):

| Command | Job |
| --- | --- |
| `bun test` | House state, charts, component HTML. |
| `bun run typecheck` | TypeScript. |
| `bun run build` | Trial bundle of the page. |

The web reuses `server/src/core` (devices, command checks, types) instead of copying it.

npm packages are pinned (no `^`), and `bun.lock` is committed.

Flashing is done by whoever has the hardware. Writing code needs no board: prove it with fakes, then list in the PR what must be tried on a board.

## Commits

English, [Conventional Commits](https://www.conventionalcommits.org/), a short first line saying what was done, for example `feat(firmware): add living/motion PIR sensor`. No AI `Co-Authored-By` trailer and no "Generated with..." line in PRs.

## Branches and PRs

- `main` is always green and nobody pushes to it directly: every change goes through a PR.
- Branch names are English, `<type>/<short-description>`, lower case with hyphens, for example `feat/pir-motion`, `fix/servo-angle`.
- **One PR does one thing.** The body says what was done, how it was checked (commands and results), what **must be tried on a board** (checklist for the owner), and `Closes #<issue>`.
- Merge with **squash merge**. Update a branch with `git rebase origin/main`, do not merge `main` into it. When several PRs touch `Ports.h`, `Device.h` or `main.cpp`, the later one rebases and resolves the conflicts.
- A PR is merged when CI is green and the owner approved. Review levels: **fix before merge**, **minor**, **later**. Minor items are also fixed in the same PR unless they depend on something that does not exist yet.
- Do not keep working on a merged branch; start a new one from `main`.

## Done means

- Firmware: `pio test -e native`, `bash tools/check-purity.sh` and `pio run` are green.
- Server: `bun test` (with `TEST_DATABASE_URL`) and `bun run typecheck` are green.
- Web: `bun test`, `bun run typecheck` and `bun run build` are green.
- **Every requirement** in the issue and `docs/mqtt-topics.md` was checked against the code. Test values come from the documents, not from the code.
- Documents are updated if behaviour really changed (and only with the owner's approval).
- The PR has a checklist of what to try on a board.
