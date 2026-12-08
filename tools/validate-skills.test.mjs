// Offline unit tests for the pure helpers in validate-skills.mjs.
// Run with: node --test tools/   (or `mise run verify:tools`)
import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify, checkPinInvariant } from "./validate-skills.mjs";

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
