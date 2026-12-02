/**
 * gentle-pi keeps its in-process session profile bindings on a globalThis symbol map
 * (gentle-pi `lib/session-profile-binding.ts`). The store is symbol-keyed, so a separate
 * extension in the same Pi process reads it without importing gentle-pi modules.
 */
export const BINDING_REGISTRY_SYMBOL = Symbol.for("gentle-pi:session-profile-bindings");

/**
 * @param {string | undefined} sessionId
 * @param {any} [scope]
 * @returns {string | undefined} profile bound to that session, when gentle-pi bound one
 */
export function readLiveProfileName(sessionId, scope = globalThis) {
  if (typeof sessionId !== "string" || sessionId.trim().length === 0) return undefined;
  try {
    const registry = scope?.[BINDING_REGISTRY_SYMBOL];
    if (!(registry instanceof Map)) return undefined;
    const name = registry.get(sessionId)?.name;
    return typeof name === "string" && name.trim().length > 0 ? name : undefined;
  } catch {
    return undefined;
  }
}
