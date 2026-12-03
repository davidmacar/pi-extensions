# pi-profile-switcher

Pi extension that cycles the **gentle-ai agent model profile** of the running session with a single keypress.

Press the shortcut (default `Alt+P`) and the session adopts the next saved profile in
`~/.pi/gentle-ai/profiles.json`, in file order, wrapping from the last profile to the first.
A short notice reports the applied profile.

## What it does and does not touch

- Applies the profile with gentle-pi's own profiles service in `mode: "session"`, which is the
  same code path as `/gentle:profiles` → **Use in this session**. The switch is immediate.
- Writes **no** configuration file. `profiles.json` and its `active` profile are untouched, so new
  sessions keep the saved default, and no repository pin is created or replaced.
- Subagents launched after the switch use the new profile, because gentle-pi binds the profile for
  the session and children read that binding on launch.

## Install

Add the extension to the `extensions` array in `~/.pi/agent/settings.json`:

```json
{
  "extensions": [
    "/home/<you>/Apps/ai-extensions/pi-profile-switcher/index.js"
  ]
}
```

Restart Pi. `/reload` recreates extension instances but can keep the previous ESM module cached, so
restart after editing this extension or its config.

## Shortcut

The default is `alt+p`. Pi's `~/.pi/agent/keybindings.json` does not remap extension shortcuts, so
this extension reads its own file, `~/.pi/agent/profile-switcher.json`:

```json
{
  "shortcut": "ctrl+alt+p"
}
```

Accepted forms are one key with optional modifiers, for example `alt+p`, `ctrl+shift+p`,
`alt+shift+p`, `f8`, `alt+space`. Invalid values fall back to `alt+p` and warn once at session start.
Changing the shortcut requires `/reload` or a restart, because shortcuts are registered on load.

`alt+p` is free on Linux and macOS. On Windows/WSL it is Pi's default for
`app.model.cycleBackward`, and Pi skips an extension shortcut that collides with a built-in one
(`Extension shortcut '...' conflicts with built-in shortcut. Skipping.`). Rebind that action in
`keybindings.json`, or pick another combo for this extension, before using it there.

## Behavior and failure modes

Cycle order is the key order of `profiles.json`. The current profile is resolved from live state,
in this order:

1. gentle-pi's in-process session binding (`Symbol.for("gentle-pi:session-profile-bindings")`),
2. the last profile this extension applied,
3. the saved `active` profile in `profiles.json`,
4. otherwise the cycle starts at the first profile.

Every outcome produces exactly one notice:

| Situation | Notice |
| --- | --- |
| Applied | `Session profile: <name>` (info) |
| gentle-pi refused the switch | `Profile <name> was not applied: <gentle-pi note>` (warning) |
| Profile missing from the file | `Profile <name> is not saved in gentle-ai profiles` (warning) |
| Another apply running | `Another gentle-ai profile change is in progress; try again` (warning) |
| gentle-pi asks for confirmation | `gentle-ai requires confirmation for <name>; open /gentle:profiles` (warning) |
| gentle-pi not loaded | `gentle-ai profiles service is unavailable; is gentle-pi loaded?` (error) |
| No saved profile | `No gentle-ai profile is saved` (warning) |

A second press while a switch is still running is ignored with a warning instead of stacking applies.
A repository pin or a frozen session can still make gentle-pi refuse the change; the warning carries
gentle-pi's own explanation.

## Tests

```sh
npm --prefix pi-profile-switcher test
```

The suite covers the cycle order, the `profiles.json` reader, the shortcut config loader, the binding
reader, the discovery and result mapping of gentle-pi's service, and the entry wiring through an
injected extension API. It needs no Pi session and no network.
