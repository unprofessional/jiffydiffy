#!/usr/bin/env node
// Repeatable release pipeline for JiffyDiffy (mads, 2026-12-12:
// "hopefully you've established a repeatable pipeline by now").
//
// Usage: node scripts/release.mjs <version> [--notes <file>] [--no-wait]
//   e.g. node scripts/release.mjs 1.2.1 --notes scratch/notes-1.2.1.md
//
// Steps: clean-tree check -> bump 3 version fields -> local test gate ->
// commit + tag + push -> wait for release.yml -> publish draft with notes
// -> verify release + latest redirect + one artifact URL.
// CI (.github/workflows/release.yml) owns builds + draft creation; this
// script owns everything around it. No force-push, no history rewrite.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  }).trim();
const git = (...a) => sh("git", a);
const gh = (...a) => sh("gh", a);
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) die(`${cmd} ${args.join(" ")} failed`);
};
const die = (m) => {
  console.error(`release: ${m}`);
  process.exit(1);
};

const argv = process.argv.slice(2);
const version = argv.find((a) => !a.startsWith("--"));
const notesIdx = argv.indexOf("--notes");
const notesFile = notesIdx >= 0 ? argv[notesIdx + 1] : null;
const noWait = argv.includes("--no-wait");
if (!version || !/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/.test(version)) {
  die(
    "usage: node scripts/release.mjs <x.y.z[-rc.N]> [--notes <file>] [--no-wait]",
  );
}
const tag = `v${version}`;
const REPO = "unprofessional/jiffydiffy";

// ---- preflight
if (git("rev-parse", "--abbrev-ref", "HEAD") !== "develop")
  die("not on develop");
if (git("status", "--porcelain")) die("working tree not clean");
if (git("tag", "-l", tag)) die(`tag ${tag} already exists`);
if (notesFile && !existsSync(notesFile))
  die(`notes file missing: ${notesFile}`);

// ---- bump the three version fields
const bump = (path, re, repl) => {
  const s = readFileSync(path, "utf8");
  if (!re.test(s)) die(`version field not found in ${path}`);
  writeFileSync(path, s.replace(re, repl));
};
bump("package.json", /"version": "[^"]+"/, `"version": "${version}"`);
bump(
  "src-tauri/tauri.conf.json",
  /"version": "[^"]+"/,
  `"version": "${version}"`,
);
bump("src-tauri/Cargo.toml", /^version = "[^"]+"/m, `version = "${version}"`);
if (existsSync("src-tauri/Cargo.lock")) {
  const s = readFileSync("src-tauri/Cargo.lock", "utf8");
  writeFileSync(
    "src-tauri/Cargo.lock",
    s.replace(/(name = "jiffydiffy"\nversion = ")[^"]+(")/, `$1${version}$2`),
  );
}
sh("npx", ["prettier", "--write", "package.json", "src-tauri/tauri.conf.json"]);

// ---- local gate (CI repeats it, but never tag red)
console.log("release: local test gate");
run("pnpm", ["test"]);
run("./node_modules/.bin/tsc", ["--noEmit"]);

// ---- commit, tag, push
git(
  "add",
  "package.json",
  "src-tauri/tauri.conf.json",
  "src-tauri/Cargo.toml",
  "src-tauri/Cargo.lock",
);
git("commit", "-m", `release: ${tag}`);
const sha = git("rev-parse", "HEAD");
git("tag", tag);
git("push", "origin", "develop");
git("push", "origin", tag);
console.log(`release: pushed ${tag} at ${sha}`);

if (noWait) {
  console.log("release: --no-wait, stopping after push");
  process.exit(0);
}

// ---- wait for release.yml on this tag
console.log("release: waiting for CI");
const deadline = Date.now() + 25 * 60 * 1000;
let runId = null;
for (;;) {
  const runs = JSON.parse(
    gh(
      "run",
      "list",
      "--repo",
      REPO,
      "--workflow",
      "release.yml",
      "--limit",
      "5",
      "--json",
      "databaseId,headSha,status,conclusion",
    ),
  );
  const run = runs.find((r) => r.headSha === sha);
  if (run) {
    runId = run.databaseId;
    if (run.status === "completed") {
      if (run.conclusion !== "success") die(`CI ${run.conclusion} on ${tag}`);
      break;
    }
  }
  if (Date.now() > deadline) die("timed out waiting for CI");
  await new Promise((r) => setTimeout(r, 20000));
}
console.log(`release: CI green (run ${runId})`);

// ---- publish with notes
const prev = git("tag", "-l", "v*", "--sort=-v:refname")
  .split("\n")
  .find((t) => t && t !== tag);
const changelog = prev
  ? git("log", "--oneline", `${prev}..${tag}`)
  : git("log", "--oneline", "-5", tag);
const boiler = `Unsigned builds, by design. No store, no notarization, no warranty.

- macOS: Gatekeeper will complain. Right-click the app, Open, then Open again
  in the confirmation dialog. Full click-path: https://toolshed.devcru.org/install.html
- Windows: SmartScreen will complain. More info, Run anyway.
- Linux: AppImage needs chmod +x (some distros need libfuse2); .deb installs with apt.

Built by CI from the tagged source.`;
const notes = notesFile
  ? readFileSync(notesFile, "utf8")
  : `## Changes\n\n${changelog}\n\n${boiler}\n`;
writeFileSync("scratch/release-notes.tmp.md", notes);
gh(
  "release",
  "edit",
  tag,
  "--repo",
  REPO,
  "--draft=false",
  "--notes-file",
  "scratch/release-notes.tmp.md",
);

// ---- verify
const rel = JSON.parse(
  gh("release", "view", tag, "--repo", REPO, "--json", "isDraft,assets,url"),
);
if (rel.isDraft) die("release still draft after publish");
if (rel.assets.length < 5)
  die(`expected 5 artifacts, got ${rel.assets.length}`);
const latest = sh("curl", [
  "-s",
  "-o",
  "/dev/null",
  "-w",
  "%{redirect_url}",
  `https://github.com/${REPO}/releases/latest`,
]);
if (!latest.endsWith(tag))
  die(`latest redirect points at ${latest}, not ${tag}`);
const appimage = rel.assets.find((a) => a.name.endsWith(".AppImage"));
if (appimage) {
  // gh's asset json omits browser_download_url; build it from tag+name
  const dl = `https://github.com/${REPO}/releases/download/${tag}/${appimage.name}`;
  const code = sh("curl", [
    "-s",
    "-o",
    "/dev/null",
    "-w",
    "%{http_code}",
    "-L",
    dl,
  ]);
  if (code !== "200") die(`AppImage URL returned ${code}`);
}
console.log(
  `release: LIVE ${rel.url} (${rel.assets.length} artifacts, latest -> ${tag})`,
);
