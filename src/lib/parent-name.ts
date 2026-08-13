const commonThaiPrefixes = [
  "เด็กหญิง",
  "เด็กชาย",
  "นางสาว",
  "ด.ญ.",
  "ด.ช.",
  "น.ส.",
  "นาง",
  "นาย",
] as const;

function normalizedSpaces(value: string | null | undefined) {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function leadingPrefix(value: string, candidates: readonly string[]) {
  return candidates.find((candidate) => value === candidate || value.startsWith(`${candidate} `)) ?? null;
}

export function parseParentFullname(fullname: string, storedPrefix?: string | null) {
  let remaining = normalizedSpaces(fullname);
  const normalizedStoredPrefix = normalizedSpaces(storedPrefix);
  const candidates = Array.from(new Set([normalizedStoredPrefix, ...commonThaiPrefixes].filter(Boolean)))
    .sort((left, right) => right.length - left.length);
  let prefix: string | null = null;

  for (;;) {
    const matchedPrefix = leadingPrefix(remaining, candidates);
    if (!matchedPrefix) break;
    prefix ??= matchedPrefix;
    remaining = remaining.slice(matchedPrefix.length).trim();
  }

  const parts = remaining.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstname: remaining, lastname: "", prefix };
  }
  return {
    firstname: parts.slice(0, -1).join(" "),
    lastname: parts.at(-1) ?? "",
    prefix,
  };
}

export function formatParentFullname(parent: {
  firstname: string;
  lastname: string;
  prefix?: string | null;
}) {
  const parsed = parseParentFullname(
    [parent.prefix, parent.firstname, parent.lastname].filter(Boolean).join(" "),
    parent.prefix,
  );
  return [parsed.prefix, parsed.firstname, parsed.lastname].filter(Boolean).join(" ").trim() || "-";
}
