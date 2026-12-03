/**
 * Client for gentle-pi's own profiles service.
 *
 * gentle-pi answers `gentle:desktop:profiles-service` with a service whose `apply`
 * runs the very same code path as "/gentle:profiles -> Use in this session", so this
 * extension never writes profiles.json and never reimplements the apply logic.
 *
 * Contract source (gentle-pi 5.1.0): `lib/desktop-rpc-profiles.ts` (channel, schema,
 * 100 ms discovery, shape check) and `extensions/gentle-ai.ts` (owner responder).
 */
export const SERVICE_CHANNEL = "gentle:desktop:profiles-service";
export const SERVICE_SCHEMA = "gentle-pi.desktop-profiles-service/v1";
export const DISCOVERY_TIMEOUT_MS = 100;

function isProfilesServiceShape(value) {
  if (!value || typeof value !== "object") return false;
  return value.schema === SERVICE_SCHEMA
    && typeof value.apply === "function"
    && typeof value.dispose === "function";
}

function disposeQuietly(service) {
  try {
    service.dispose();
  } catch {
    // A service that fails to dispose cannot block the switch.
  }
}

/**
 * Emits the discovery event and resolves with the first shape-valid responder.
 * Resolves undefined when nobody answers within the timeout, when emit throws,
 * or when every responder has the wrong shape.
 *
 * @param {{ events: { emit(channel: string, payload: unknown): void }, context: unknown, timeoutMs?: number }} options
 * @returns {Promise<any>}
 */
export function discoverProfilesService({ events, context, timeoutMs = DISCOVERY_TIMEOUT_MS }) {
  return new Promise(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      resolve(undefined);
    }, timeoutMs);
    const respond = value => {
      if (!isProfilesServiceShape(value)) return;
      if (settled) {
        disposeQuietly(value);
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    try {
      events.emit(SERVICE_CHANNEL, { context, respond });
    } catch {
      settled = true;
      clearTimeout(timer);
      resolve(undefined);
    }
  });
}

/**
 * Turns a gentle-pi apply result into one notice. Every status has a distinct message.
 *
 * @param {string} name
 * @param {unknown} result
 * @returns {{ level: "info" | "warning" | "error", text: string }}
 */
export function describeApplyResult(name, result) {
  if (!result || typeof result !== "object") {
    return { level: "error", text: "gentle-ai profiles service is unavailable; is gentle-pi loaded?" };
  }
  switch (result.status) {
    case "applied":
      return { level: "info", text: `Session profile: ${name}` };
    case "not_applied": {
      const note = Array.isArray(result.notes)
        ? result.notes.find(item => item && typeof item.text === "string" && item.text.trim().length > 0)
        : undefined;
      return {
        level: "warning",
        text: note ? `Profile ${name} was not applied: ${note.text}` : `Profile ${name} was not applied`,
      };
    }
    case "unknown_profile":
      return { level: "warning", text: `Profile ${name} is not saved in gentle-ai profiles` };
    case "busy":
      return { level: "warning", text: "Another gentle-ai profile change is in progress; try again" };
    case "confirmation_required":
      return { level: "warning", text: `gentle-ai requires confirmation for ${name}; open /gentle:profiles` };
    default:
      return { level: "error", text: `gentle-ai returned an unexpected profile result: ${String(result.status)}` };
  }
}
