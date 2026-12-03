import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const DEFAULT_SHORTCUT = "alt+p";
export const DEFAULT_CONFIG_PATH = join(homedir(), ".pi", "agent", "profile-switcher.json");

const MODIFIERS = new Set(["ctrl", "alt", "shift", "super", "meta"]);
const NAMED_KEYS = new Set([
  "escape", "space", "tab", "enter", "backspace", "delete", "insert",
  "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
]);

/**
 * Normalizes a Pi key id such as `Alt+P` or `ctrl+shift+p`.
 * Returns undefined for anything Pi would not accept as a single key.
 *
 * @param {unknown} value
 * @returns {string | undefined}
 */
export function normalizeShortcut(value) {
  if (typeof value !== "string") return undefined;
  const parts = value.trim().toLowerCase().split("+");
  if (parts.length === 0 || parts.some(part => part.length === 0)) return undefined;
  const key = parts.at(-1);
  const modifiers = parts.slice(0, -1);
  if (new Set(modifiers).size !== modifiers.length) return undefined;
  if (!modifiers.every(modifier => MODIFIERS.has(modifier))) return undefined;
  const isCharacter = /^[a-z0-9]$/.test(key);
  const isFunctionKey = /^f([1-9]|1[0-2])$/.test(key);
  if (!isCharacter && !isFunctionKey && !NAMED_KEYS.has(key)) return undefined;
  return [...modifiers, key].join("+");
}

/**
 * @typedef {{ shortcut: string, configPath: string, error?: "unreadable" | "invalid-shortcut" }} SwitcherConfig
 */

/**
 * Loads the extension shortcut. Pi cannot remap extension shortcuts from
 * `~/.pi/agent/keybindings.json`, so this file is the supported override.
 *
 * @param {(path: string) => string} [readFile]
 * @param {string} [configPath]
 * @returns {SwitcherConfig}
 */
export function loadConfig(readFile = path => readFileSync(path, "utf8"), configPath = DEFAULT_CONFIG_PATH) {
  let raw;
  try {
    raw = readFile(configPath);
  } catch (error) {
    if (error?.code === "ENOENT") return { shortcut: DEFAULT_SHORTCUT, configPath };
    return { shortcut: DEFAULT_SHORTCUT, configPath, error: "unreadable" };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { shortcut: DEFAULT_SHORTCUT, configPath, error: "unreadable" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { shortcut: DEFAULT_SHORTCUT, configPath, error: "unreadable" };
  }
  if (parsed.shortcut === undefined) return { shortcut: DEFAULT_SHORTCUT, configPath };
  const shortcut = normalizeShortcut(parsed.shortcut);
  if (!shortcut) return { shortcut: DEFAULT_SHORTCUT, configPath, error: "invalid-shortcut" };
  return { shortcut, configPath };
}
