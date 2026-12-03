/**
 * Ordered cycle over the saved gentle-ai profile names.
 * The list keeps the order of `profiles.json`, so a cycle is deterministic across sessions.
 *
 * @param {readonly string[] | undefined} profiles
 * @param {string | undefined} current
 * @returns {string | undefined} next profile, or undefined when the list is empty
 */
export function nextProfile(profiles, current) {
  const list = Array.isArray(profiles)
    ? profiles.filter(name => typeof name === "string" && name.trim().length > 0)
    : [];
  if (list.length === 0) return undefined;
  const index = typeof current === "string" ? list.indexOf(current) : -1;
  if (index === -1) return list[0];
  return list[(index + 1) % list.length];
}
