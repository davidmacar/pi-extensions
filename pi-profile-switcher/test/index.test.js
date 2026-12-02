import { test } from "node:test";
import assert from "node:assert/strict";
import profileSwitcher from "../index.js";

const profiles = {
  profiles: ["default", "router-barato", "router-rapido", "uncensored"],
  active: "router-rapido",
};

function fakePi() {
  const shortcuts = new Map();
  const hooks = new Map();
  return {
    shortcuts,
    hooks,
    pi: {
      registerShortcut(key, options) {
        shortcuts.set(key, options);
      },
      on(event, handler) {
        hooks.set(event, handler);
      },
      events: { emit() {} },
    },
  };
}

function fakeContext() {
  const notices = [];
  return {
    notices,
    ctx: {
      hasUI: true,
      ui: { notify: (text, level) => notices.push({ text, level }) },
      sessionManager: { getSessionId: () => "session-1" },
    },
  };
}

function install(overrides = {}) {
  const { pi, shortcuts, hooks } = fakePi();
  const calls = [];
  profileSwitcher(pi, {
    readConfig: () => ({ shortcut: "alt+p", configPath: "/tmp/profile-switcher.json" }),
    readProfiles: () => profiles,
    readBinding: () => undefined,
    discover: async ({ context }) => {
      calls.push({ context });
      return {
        schema: "gentle-pi.desktop-profiles-service/v1",
        apply: async request => {
          calls.push({ request });
          return { status: "applied", notes: [] };
        },
        dispose() {},
      };
    },
    ...overrides,
  });
  return { pi, shortcuts, hooks, calls };
}

test("registers a shortcut with the configured key and a description", () => {
  const { shortcuts } = install({ readConfig: () => ({ shortcut: "ctrl+alt+p" }) });

  assert.equal(shortcuts.size, 1);
  assert.match(shortcuts.get("ctrl+alt+p").description, /profile/i);
  assert.equal(typeof shortcuts.get("ctrl+alt+p").handler, "function");
});

test("applies the next profile in session mode and notifies the applied name", async () => {
  const { shortcuts, calls } = install();
  const { ctx, notices } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(calls.at(-1).request, { profile: "uncensored", mode: "session" });
  assert.deepEqual(notices, [{ text: "Session profile: uncensored", level: "info" }]);
});

test("starts from the live session binding when one exists", async () => {
  const { shortcuts, calls } = install({ readBinding: () => "router-barato" });
  const { ctx } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(calls.at(-1).request, { profile: "router-rapido", mode: "session" });
});

test("starts from the saved active profile when the session has no binding", async () => {
  const { shortcuts, calls } = install({ readBinding: () => undefined });
  const { ctx } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(calls.at(-1).request, { profile: "uncensored", mode: "session" });
});

test("warns instead of switching when no profile is saved", async () => {
  const { shortcuts, calls } = install({ readProfiles: () => ({ profiles: [], active: undefined }) });
  const { ctx, notices } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.equal(calls.length, 0);
  assert.deepEqual(notices, [{ text: "No gentle-ai profile is saved", level: "warning" }]);
});

test("reports an unavailable gentle-pi service as an error", async () => {
  const { shortcuts } = install({ discover: async () => undefined });
  const { ctx, notices } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(notices, [
    { text: "gentle-ai profiles service is unavailable; is gentle-pi loaded?", level: "error" },
  ]);
});

test("reports gentle-pi's note when the profile was not applied", async () => {
  const { shortcuts } = install({
    discover: async () => ({
      schema: "gentle-pi.desktop-profiles-service/v1",
      apply: async () => ({ status: "not_applied", notes: [{ level: "warning", text: "Pinned to another profile." }] }),
      dispose() {},
    }),
  });
  const { ctx, notices } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(notices, [{ text: "Profile uncensored was not applied: Pinned to another profile.", level: "warning" }]);
});

test("ignores a second press while a switch is still running", async () => {
  let release;
  const gate = new Promise(resolve => {
    release = resolve;
  });
  let applies = 0;
  const { shortcuts } = install({
    discover: async () => ({
      schema: "gentle-pi.desktop-profiles-service/v1",
      apply: async () => {
        applies += 1;
        await gate;
        return { status: "applied", notes: [] };
      },
      dispose() {},
    }),
  });
  const { ctx, notices } = fakeContext();
  const handler = shortcuts.get("alt+p").handler;

  const first = handler(ctx);
  await handler(ctx);
  release();
  await first;

  assert.equal(applies, 1);
  assert.deepEqual(notices, [
    { text: "A gentle-ai profile switch is already in progress", level: "warning" },
    { text: "Session profile: uncensored", level: "info" },
  ]);
});

test("reports a thrown apply as an error instead of crashing the session", async () => {
  const { shortcuts } = install({
    discover: async () => ({
      schema: "gentle-pi.desktop-profiles-service/v1",
      apply: async () => {
        throw new Error("boom");
      },
      dispose() {},
    }),
  });
  const { ctx, notices } = fakeContext();

  await shortcuts.get("alt+p").handler(ctx);

  assert.deepEqual(notices, [{ text: "gentle-ai profile switch failed: boom", level: "error" }]);
});

test("warns once at session start when the shortcut config is invalid", () => {
  const { hooks } = install({
    readConfig: () => ({ shortcut: "alt+p", error: "invalid-shortcut", configPath: "/tmp/profile-switcher.json" }),
  });
  const { ctx, notices } = fakeContext();

  hooks.get("session_start")(ctx);

  assert.deepEqual(notices, [
    {
      text: "pi-profile-switcher: invalid shortcut in /tmp/profile-switcher.json; using alt+p. Run /reload after editing it.",
      level: "warning",
    },
  ]);
});

test("does not warn at session start when the config is valid", () => {
  const { hooks } = install();
  const { ctx, notices } = fakeContext();

  const handler = hooks.get("session_start");

  assert.equal(handler, undefined);
  assert.deepEqual(notices, []);
});
