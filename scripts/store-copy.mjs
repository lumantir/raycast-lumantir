// Builds a clean copy of this extension for the Raycast Store, without the files that only serve our own repo.
//
//   node scripts/store-copy.mjs <empty-or-new-folder>
//   cd <folder> && npm ci && npx ray build && npx ray lint && npm run publish
//
// Only files known to git (tracked, or new and not ignored) are copied, so node_modules, out/ and the generated
// raycast-env.d.ts never leak. Publishing always runs from the copy, never from this folder.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Developer-only paths (relative to the extension root) left out of the store copy. */
export const EXCLUDE = [
  "test/", // node:test suite and its fake server
  "tsconfig.test.json", // compiles the client for the tests
  "LICENSE", // the store applies its own license to every extension
  ".github/", // CI for our repo
  "scripts/", // this script
];

/** package.json scripts that only make sense with the excluded files. */
export const DROP_SCRIPTS = ["test"];

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = process.argv[2] ? resolve(process.argv[2]) : null;
if (!dest) {
  console.error("usage: node scripts/store-copy.mjs <destination folder>");
  process.exit(2);
}
if (existsSync(dest) && readdirSync(dest).length > 0) {
  console.error(`refusing to write into a folder that is not empty: ${dest}`);
  process.exit(2);
}

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "."], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean)
  .filter((f) => existsSync(join(root, f)))
  .filter((f) => !EXCLUDE.some((x) => (x.endsWith("/") ? f.startsWith(x) : f === x)));

for (const f of files) {
  mkdirSync(dirname(join(dest, f)), { recursive: true });
  cpSync(join(root, f), join(dest, f));
}

const pkgPath = join(dest, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
for (const s of DROP_SCRIPTS) delete pkg.scripts?.[s];
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

console.log(`${files.length} files copied to ${dest}`);
console.log(`left out: ${EXCLUDE.join(", ")}; package.json scripts dropped: ${DROP_SCRIPTS.join(", ")}`);
