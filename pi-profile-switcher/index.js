import { loadConfig } from "./lib/config.js";
import { readProfilesFile } from "./lib/profiles-file.js";
import { nextProfile } from "./lib/cycle.js";
import { readLiveProfileName } from "./lib/binding.js";
import { describeApplyResult, discoverProfilesService } from "./lib/service.js";

export const IN_FLIGHT_TEXT = "A gentle-ai profile switch is already in progress";
export const NO_PROFILES_TEXT = "No gentle-ai profile is saved";

function notify(ctx, level, text) {
  try {
    ctx?.ui?.notify?.(text, level);
  } catch {
    // A notice that cannot be rendered must not break the switch.
  }
}

function sessionIdOf(ctx) {
  try {
    return ctx?.sessionManager?.getSessionId?.();
  } catch {
    return undefined;
  }
}

function describeConfigError(config) {
  const label = "pi-profile-switcher";
  if (config.error === "invalid-shortcut") {
    return `${label}: invalid shortcut in ${config.configPath}; using ${config.shortcut}. Run /reload after editing it.`;
  }
  return `${label}: cannot read ${config.configPath}; using ${config.shortcut}. Fix the JSON and run /reload.`;
}

/**
 * Pi extension entry point.
 *
 * @param {import("@earendil-works/pi-coding-agent").ExtensionAPI} pi
 * @param {object} [deps] injectable seams for tests
 */
export default function profileSwitcher(pi, {
  readConfig = loadConfig,
  readProfiles = readProfilesFile,
  discover = discoverProfilesService,
  readBinding = readLiveProfileName,
} = {}) {
  const config = readConfig();
  let pending = false;
  let lastApplied;

  if (config.error) {
    pi.on?.("session_start", ctx => notify(ctx, "warning", describeConfigError(config)));
  }
  if (typeof pi.registerShortcut !== "function") return;

  pi.registerShortcut(config.shortcut, {
    description: "Apply the next gentle-ai profile in this session",
    handler: async ctx => {
      if (pending) {
        notify(ctx, "warning", IN_FLIGHT_TEXT);
        return;
      }
      pending = true;
      try {
        const snapshot = readProfiles();
        if (!snapshot || !Array.isArray(snapshot.profiles) || snapshot.profiles.length === 0) {
          notify(ctx, "warning", NO_PROFILES_TEXT);
          return;
        }
        const current = readBinding(sessionIdOf(ctx)) ?? lastApplied ?? snapshot.active;
        const target = nextProfile(snapshot.profiles, current);
        const service = await discover({ events: pi.events, context: ctx });
        if (!service) {
          const outcome = describeApplyResult(target, undefined);
          notify(ctx, outcome.level, outcome.text);
          return;
        }
        try {
          const result = await service.apply({ profile: target, mode: "session" });
          if (result?.status === "applied") lastApplied = target;
          const outcome = describeApplyResult(target, result);
          notify(ctx, outcome.level, outcome.text);
        } finally {
          try {
            service.dispose?.();
          } catch {
            // Disposal is best effort.
          }
        }
      } catch (error) {
        notify(ctx, "error", `gentle-ai profile switch failed: ${error?.message ?? String(error)}`);
      } finally {
        pending = false;
      }
    },
  });
}
