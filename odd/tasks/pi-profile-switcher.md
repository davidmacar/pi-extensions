# Pi profile switcher extension

New Pi extension `pi-profile-switcher` that cycles the active gentle-ai agent-model profile in the **running session** from a keyboard shortcut (default `alt+p`, configurable).
Ordering: session-only apply through gentle-pi's own profiles service seam; no global config writes.

## Specs

S1. The extension ships in this repository as its own package at `pi-profile-switcher/`, ESM, `node:test`, no build step, following the conventions of `pi-telegram-notifier/` (user: "Quiero crear una nueva extensión que pueda gestionar esto", L1).

S2. Default shortcut is `Alt + P`; each press applies the **next** saved profile in `profiles.json` file order, wrapping from the last to the first, and shows one short notice naming the applied profile. User's exact words: "utilizando el shortcut de Alt + P (aunque puede ser personalizable este combo)" (L1); selected behavior: "Ciclo directo al siguiente perfil" (L2).

S3. The shortcut is customizable through the extension's own config file, because Pi's `~/.pi/agent/keybindings.json` cannot remap extension shortcuts. User: "aunque puede ser personalizable este combo" (L1). Changing it requires `/reload`.

S4. Applying a profile affects only the current session: `mode: "session"` on gentle-pi's service, which applies immediately, writes no `profiles.json`/`active`, and leaves new sessions on the saved active profile. Selected scope: "Solo la sesión actual" (L2). No repository pin is created or replaced.

S5. No silent failures. Every outcome produces exactly one notice: applied profile name (info), not-applied with gentle-pi's own notes (warning), unknown profile (warning), busy apply (warning), confirmation required (warning), service unavailable or throw (error). A second press while one switch is in flight is ignored with a warning instead of stacking applies.

S6. Profile order and the current profile come from live state, not from a cached list: profile names in `profiles.json` key order, current profile from gentle-pi's in-process session binding map (`Symbol.for("gentle-pi:session-profile-bindings")`), falling back to the last profile this extension applied, then to `profiles.json` `active`, then to the first profile in the list.

## Tasks

- T1 scaffold package and cycle logic (S2, S6) — inline — f64f313
- T2 profiles.json reader (S2, S6) — inline — f64f313
- T3 shortcut config loader (S3) — inline — f64f313
- T4 gentle-pi profiles service client (S4, S5) — inline — 5dca121
- T5 extension entry wiring and notices (S2, S5, S6) — inline — d937196
- T6 documentation and repository README (S1, S3) — inline — docs commit
- T7 install into `~/.pi/agent/settings.json` and runtime smoke (S1, S2) — inline — not committed (user config outside the repository)

## Log

L1. User request, verbatim: "En otra sesión he querido implementar el cambiar entre profiles de Gentle-ai. Quiero crear una nueva extensión que pueda gestionar esto utilizando el shortcut de Alt + P (aunque puede ser personalizable este combo)."

L2. User decisions via structured question: behavior = "Ciclo directo al siguiente perfil" (press applies the next saved profile with a brief notice); scope = "Solo la sesión actual" (no global `active` write).

L3. Evidence (gentle-pi 5.1.0, Pi 1.7.0): session apply is reachable without shared files through `pi.events.emit("gentle:desktop:profiles-service", { context, respond })` → `service.apply({ profile, mode: "session" })`, which runs the same code path as "/gentle:profiles → Use in this session" (`extensions/gentle-ai.ts:6502-6570`, `lib/desktop-rpc-profiles.ts:14-130`). Current profile is readable from `globalThis[Symbol.for("gentle-pi:session-profile-bindings")]` (`lib/session-profile-binding.ts:33-47`). Extension shortcuts use `pi.registerShortcut(key, { description, handler })` (`dist/core/extensions/types.d.ts:1282-1286`) and are not remappable from `keybindings.json`. `alt+p` is the default for reserved `app.model.cycleBackward` only on Windows/WSL (`docs/keybindings.md:154`).

L4. Test evidence: `npm --prefix pi-profile-switcher test` → 41 tests, 41 pass, 0 fail. Observed RED before implementation (`ERR_MODULE_NOT_FOUND`, 0/6 files passing) and GREEN after.

L5. Runtime evidence (real Pi TUI, `pi --no-session`, tmux-driven): `/hotkeys` lists `Alt+P  Apply the next gentle-ai profile in this session`; three presses applied `uncensored`, `all-deepseek-rapido`, `default` in file order with the notice `Session profile: <name>` and the footer marker `(session)`; `profiles.json` kept `active: "router-rapido"` and its mtime, proving the switch never writes the global active profile (S4). Wrapping past the last profile is covered by the unit test, not by this smoke.
