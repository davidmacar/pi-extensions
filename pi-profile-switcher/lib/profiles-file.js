import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** gentle-pi's saved agent model profiles file. */
export const PROFILES_KIND = "gentle-pi.agent_model_profiles";
export const PROFILES_PATH = join(homedir(), ".pi", "gentle-ai", "profiles.json");

/**
 * @typedef {{ profiles: string[], active?: string, error?: "missing" | "unreadable" | "unsupported" }} ProfilesSnapshot
 */

/**
 * Extracts the profile names and the saved active profile without touching the file.
 *
 * @param {unknown} value parsed profiles file
 * @returns {ProfilesSnapshot}
 */
export function parseProfiles(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { profiles: [], active: undefined, error: "unreadable" };
  }
  if (value.kind !== PROFILES_KIND) {
    return { profiles: [], active: undefined, error: "unsupported" };
  }
  const source = value.profiles && typeof value.profiles === "object" && !Array.isArray(value.profiles)
    ? value.profiles
    : {};
  const profiles = Object.keys(source).filter(name => {
    const entry = source[name];
    return name.trim().length > 0 && Boolean(entry) && typeof entry === "object" && !Array.isArray(entry);
  });
  const active = typeof value.active === "string" && value.active.trim().length > 0 ? value.active : undefined;
  return { profiles, active };
}

/**
 * Reads gentle-pi's profiles file through an injectable reader.
 *
 * @param {(path: string) => string} [readFile]
 * @param {string} [profilesPath]
 * @returns {ProfilesSnapshot}
 */
export function readProfilesFile(readFile = path => readFileSync(path, "utf8"), profilesPath = PROFILES_PATH) {
  let raw;
  try {
    raw = readFile(profilesPath);
  } catch (error) {
    return { profiles: [], active: undefined, error: error?.code === "ENOENT" ? "missing" : "unreadable" };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { profiles: [], active: undefined, error: "unreadable" };
  }
  return parseProfiles(parsed);
}
