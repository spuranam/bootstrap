// Offline unit tests for the pure helpers in validate-skills.mjs.
// Run with: node --test tools/   (or `mise run verify:tools`)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  slugify,
  checkPinInvariant,
  checkClaudeSkillAdapters,
  checkClaudeInstructionBridge,
} from "./validate-skills.mjs";

test("slugify matches GitHub heading anchors", () => {
  assert.equal(slugify("Start here"), "start-here");
  assert.equal(slugify("Python/Google Cloud nuance"), "pythongoogle-cloud-nuance");
});

test("slugify collapses an em-dash into the double hyphen used by ADR anchors", () => {
  // "ADR-016 — Homebrew zsh ..." must slug to adr-016--homebrew-zsh-...
  assert.equal(
    slugify("ADR-016 — Homebrew zsh with pinned Oh My Zsh"),
    "adr-016--homebrew-zsh-with-pinned-oh-my-zsh",
  );
});

test("checkPinInvariant passes when versions match", () => {
  const core = 'python = "3.14.10"';
  const macos = 'CLOUDSDK_PYTHON = "/x/.local/share/mise/installs/python/3.14.10/bin/python"';
  assert.deepEqual(checkPinInvariant(core, macos), []);
});

test("checkPinInvariant flags a drifted version", () => {
  const core = 'python = "3.14.10"';
  const macos = 'CLOUDSDK_PYTHON = "/x/python/3.14.9/bin/python"';
  const errs = checkPinInvariant(core, macos);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /does not reference the config.toml python pin 3\.14\.10/);
});

test("checkPinInvariant reports a missing pin or missing CLOUDSDK_PYTHON", () => {
  assert.match(checkPinInvariant('node = "26"', 'CLOUDSDK_PYTHON = "/p"')[0], /could not find the python/);
  assert.match(checkPinInvariant('python = "3.14.10"', 'FOO = "bar"')[0], /could not find CLOUDSDK_PYTHON/);
});

const skillNames = ["cloud-development", "credential-setup", "workstation-bootstrap"];
const validAdapters = skillNames.map((name) => ({
  name,
  isSymlink: true,
  target: `../../.agents/skills/${name}`,
}));

test("checkClaudeSkillAdapters accepts relative links to canonical skills", () => {
  assert.deepEqual(checkClaudeSkillAdapters(skillNames, validAdapters), []);
});

test("checkClaudeSkillAdapters reports missing, incorrect, and extra adapters", () => {
  const errs = checkClaudeSkillAdapters(skillNames, [
    { name: "cloud-development", isSymlink: false, target: "" },
    { name: "credential-setup", isSymlink: true, target: "../../elsewhere" },
    { name: "unlisted", isSymlink: true, target: "../../.agents/skills/unlisted" },
  ]);
  assert.equal(errs.length, 4);
  assert.match(errs[0], /expected a symlink/);
  assert.match(errs[1], /expected relative target/);
  assert.match(errs[2], /missing adapter/);
  assert.match(errs[3], /unexpected adapter/);
});

test("checkClaudeInstructionBridge requires a shared AGENTS.md import", () => {
  assert.deepEqual(checkClaudeInstructionBridge("@AGENTS.md\n"), []);
  assert.match(checkClaudeInstructionBridge("Read AGENTS.md when needed." )[0], /expected an @AGENTS\.md import/);
});
