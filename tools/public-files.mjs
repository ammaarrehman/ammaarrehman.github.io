import { readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));

export function publicFiles() {
  const names = readFileSync(join(root,"tools/public-files.txt"), "utf8").trim().split(/\r?\n/);
  if (new Set(names).size !== names.length) throw new Error("duplicate public path");
  for (const name of names) {
    if (!/^[\w./-]+$/.test(name) || name.split("/").some(s => !s || s === "." || s === "..")) throw new Error("invalid public path " + name);
  }
  return names;
}

// Only called with reviewed manifest entries. Reject symlinks in any component.
export function publicFile(name) {
  const path = join(root,name);
  try { return realpathSync(path) === path && statSync(path).isFile() ? path : null; }
  catch { return null; }
}
