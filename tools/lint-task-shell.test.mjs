// Offline unit tests for the TOML `run`-block parser in lint-task-shell.mjs.
// Run with: node --test tools/   (or `mise run verify:tools`)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseString, parseValue, extractCommandsFromText } from "./lint-task-shell.mjs";

test("multi-line ''' block strips the leading newline", () => {
  const cmds = extractCommandsFromText("[tasks.a]\nrun = '''\necho hi\n'''\n");
  assert.equal(cmds.length, 1);
  assert.equal(cmds[0].body, "echo hi\n");
  assert.equal(cmds[0].index, null);
  assert.equal(cmds[0].line, 2);
});

test("single-line basic string unescapes \\\" ", () => {
  const cmds = extractCommandsFromText('run = "echo \\"hi\\""\n');
  assert.equal(cmds.length, 1);
  assert.equal(cmds[0].body, 'echo "hi"');
});

test("single-line literal string is taken verbatim", () => {
  const cmds = extractCommandsFromText(`run = 'test -n "$(x)"'\n`);
  assert.equal(cmds.length, 1);
  assert.equal(cmds[0].body, 'test -n "$(x)"');
});

test("array yields one command per element with 1-based index", () => {
  const cmds = extractCommandsFromText('run = ["a b", "c d"]\n');
  assert.deepEqual(cmds.map((c) => c.body), ["a b", "c d"]);
  assert.deepEqual(cmds.map((c) => c.index), [1, 2]);
});

test("array may span lines and contain comments", () => {
  const cmds = extractCommandsFromText('run = [\n  "a", # note\n  "b"\n]\n');
  assert.deepEqual(cmds.map((c) => c.body), ["a", "b"]);
});

test("a 'run =' line inside a multi-line body is not a second command", () => {
  const cmds = extractCommandsFromText("run = '''\nrun = oops\n'''\nrun = \"second\"\n");
  assert.equal(cmds.length, 2);
  assert.equal(cmds[0].body, "run = oops\n");
  assert.equal(cmds[1].body, "second");
});

test("doctor-check run keys are extracted like task run keys", () => {
  const cmds = extractCommandsFromText("[doctor.checks.git]\nrun = \"git --version\"\n");
  assert.equal(cmds.length, 1);
  assert.equal(cmds[0].body, "git --version");
});

test("parseString reports unterminated strings", () => {
  assert.throws(() => parseString('"no close', 0), /unterminated basic string/);
  assert.throws(() => parseString("'''no close", 0), /unterminated multi-line string/);
});

test("parseValue rejects a malformed array token", () => {
  assert.throws(() => parseValue("[ bareword ]", 0), /unexpected token in run array/);
});
