import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SHORTCUT, loadConfig, normalizeShortcut } from "../lib/config.js";

test("defaults to alt+p when no config file exists", () => {
  const config = loadConfig(() => {
    const error = new Error("ENOENT");
    error.code = "ENOENT";
    throw error;
  }, "/tmp/profile-switcher.json");

  assert.equal(DEFAULT_SHORTCUT, "alt+p");
  assert.equal(config.shortcut, "alt+p");
  assert.equal(config.error, undefined);
});

test("normalizes a custom shortcut to lower case", () => {
  assert.equal(normalizeShortcut("  ALT+P "), "alt+p");
  assert.equal(normalizeShortcut("Ctrl+Shift+P"), "ctrl+shift+p");
  assert.equal(normalizeShortcut("alt+shift+p"), "alt+shift+p");
});

test("rejects malformed shortcuts", () => {
  assert.equal(normalizeShortcut("p+alt"), undefined);
  assert.equal(normalizeShortcut("alt+"), undefined);
  assert.equal(normalizeShortcut("alt+p+q"), undefined);
  assert.equal(normalizeShortcut("alt p"), undefined);
  assert.equal(normalizeShortcut(""), undefined);
  assert.equal(normalizeShortcut(undefined), undefined);
});

test("reads the shortcut from the config file", () => {
  const config = loadConfig(() => JSON.stringify({ shortcut: "ctrl+alt+p" }), "/tmp/profile-switcher.json");

  assert.equal(config.shortcut, "ctrl+alt+p");
  assert.equal(config.error, undefined);
});

test("falls back to the default with an error when the config is invalid", () => {
  const config = loadConfig(() => JSON.stringify({ shortcut: "nope+nope+nope" }), "/tmp/profile-switcher.json");

  assert.equal(config.shortcut, "alt+p");
  assert.equal(config.error, "invalid-shortcut");
});

test("reports unreadable config JSON and keeps the default", () => {
  const config = loadConfig(() => "{", "/tmp/profile-switcher.json");

  assert.equal(config.shortcut, "alt+p");
  assert.equal(config.error, "unreadable");
});
