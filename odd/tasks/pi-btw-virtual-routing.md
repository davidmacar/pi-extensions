# Pi BTW virtual routing
Branch: feat/opencode-plugin-package. Scope: one Pi integration work unit (~250 authored lines); pushed to the existing feature branch, no PR or merge. Runner: Node tests plus an isolated Pi/BTW smoke.

## Specs
- S1. “Entonces Consigue que la extensión de PI consiga resolver este problema”. The preceding problem is that `/btw` cannot use `sol rapido o deepseek-rapido` and reports `Error: No API key found for router.` The normal `/btw` path must use the selected virtual route's speed ranking and failover, without requiring an API key for `router` or holding the session to a physical override.
- S2. Implementation constraint: use the existing Pi routing/recovery code in an independent BTW child, keep the primary Pi and OpenCode paths intact, and avoid duplicate background probes, cache writes, or Channels-card repairs. Do not edit installed package source or shared auth. Document modes outside the BTW child extension contract.

## Allowed edit surfaces
- failover-router/pi/index.js
- failover-router/pi/btw.js
- failover-router/pi/test/btw.test.js
- failover-router/pi/README.md
- odd/tasks/pi-btw-virtual-routing.md

## Tasks
- T1 (S1–S2): scoped writer + parent — done in `f4ac86b`; companion, regression tests and docs; focused 2/2 and full 388/388.
- T2 (S1–S2): parent + independent verifier, Risk: item 3 (shared Pi router installer and recovery hooks) — done for runtime verification and local activation; code boundary `f4ac86b`. Parent compared the docs to the installed version; independent source comparison was unavailable under verifier access limits.

## Log
L1. “Entonces Consigue que la extensión de PI consiga resolver este problema”.
L2. Prior active-session evidence: a `router/*` selection produced Pi's missing-key error in BTW; a physical override answered but lost virtual routing. Pi BTW 0.8.1 documents an explicit per-child extension allowlist in `btw.json`; ordinary BTW can load a repo-owned companion entrypoint without editing `pi-btw`.
L3. Writer RED: focused tests failed on the missing entrypoint. GREEN: focused 2/2, existing recovery 23/23. Parent reran focused 2/2 and the router suite (388/388, exit 0).
L4. Installed Pi 1.6.1 / Pi BTW 0.8.1 RPC loopback: the first harness invocation failed on an unsupported `--no-project` flag. After removing it (the subprocess already runs in a temp project), baseline reproduced the exact missing-key error with zero dispatches. With the companion allowlisted, both `router/sol-rapido` and `router/deepseek-rapido` attempted the fastest fixture first, received HTTP 429, rotated to the next, and completed. No external provider was contacted. This proves the original missing-key error comes from the child path in this runtime, not from a blocking parent preflight.
L5. Primary CLI differential (HEAD before `f4ac86b` vs. candidate): identical stdout and stderr, both exit 0, both virtual routes listed. Independent verifier: focused 2/2, recovery 23/23 on baseline and candidate, and child isolation/malformed snapshot scratch probe 1/1. Independent source comparison was unavailable because the installed package was path-restricted for the verifier and network disallowed. Parent compared the installed README and implementation for model override, project precedence, and excluded modes.
L6. Local activation: added the companion to `~/.pi/agent/btw.json` and validated the JSON and extension import. Cleared the previous physical override; `/btw:model` in the active session reported `router/sol-rapido (pi-virtual) (inherits main thread)`. Real provider traffic was not used to verify this change. Only the four Pi work-unit files were committed; prior unrelated edits and removals were preserved. No push, PR, or merge.
L7. Review slice boundary: `f4ac86b` contains 262 authored changed lines; the branch-wide slice measured 909 changed lines since `origin/master`. Treat the BTW fix as its own work unit; choose delivery shape only on publication request.
L8. “commitea y pushea los cambios”. Fast-forwarded the existing `origin/feat/opencode-plugin-package` branch from `e53f576` to `f4ac86b`; a remote ref lookup verified the exact commit. No other local edits, PR, or merge were included.
