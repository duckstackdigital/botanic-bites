const PATTERN = /^how to (?:care for|grow) (?:an? |the )?(.+?)(?: \((.+)\))?$/i;

/** "How to Care for a Venus Flytrap (Dionaea muscipula)" becomes a name to scan for and a Latin line under it. */
export function guideName(title: string): { name: string; latin: string | null } {
  const match = PATTERN.exec(title.trim());
  return match ? { name: match[1], latin: match[2] ?? null } : { name: title, latin: null };
}
