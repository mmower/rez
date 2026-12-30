// Tests for RezBehaviour (rez_behaviour.js): what happens when a behaviour fails.
// Run with: npm run test:js

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

// Load the whole JS runtime, in the same order the compiler concatenates it
const runtimeDir = new URL("../../assets/templates/runtime/", import.meta.url);
const src = readdirSync(runtimeDir)
  .filter((f) => /^rez_.*\.js$/.test(f))
  .sort()
  .map((f) => readFileSync(new URL(f, runtimeDir), "utf8"))
  .join("\n");

const window = { Rez: {} };
const ctx = vm.createContext({ window, Rez: window.Rez, console, crypto: globalThis.crypto });
vm.runInContext(src + "\n;window.__classes = {RezBehaviour};", ctx);
const { RezBehaviour } = window.__classes;

function behaviour(execute, owner = {}, children = []) {
  const b = new RezBehaviour("b_test", {execute: execute});
  b.owner = owner;
  b.children = children;
  return b;
}

// Same logic as the stdlib $sequence
const sequence = (b) => b.children.every((child) => child.executeBehaviour());

const pay = (b) => {
  b.owner.gold -= 10;
  return true;
};

test("executeBehaviour returns the boolean result of execute", () => {
  assert.equal(behaviour(() => true).executeBehaviour(), true);
  assert.equal(behaviour(() => false).executeBehaviour(), false);
});

test("a behaviour that returns false keeps the changes it made", () => {
  const owner = {gold: 25};
  const b = behaviour((b) => { b.owner.gold -= 10; return false; }, owner);
  assert.equal(b.executeBehaviour(), false);
  assert.equal(owner.gold, 15);
});

test("changes made before a later child fails are kept", () => {
  const owner = {gold: 25};
  const tree = behaviour(sequence, owner, [behaviour(pay, owner), behaviour(() => false, owner)]);
  assert.equal(tree.executeBehaviour(), false);
  assert.equal(owner.gold, 15);
});

test("a throw propagates out of the tree and earlier changes are kept", () => {
  const owner = {gold: 25};
  const refuse = () => { throw new Error("shop on fire"); };
  const tree = behaviour(sequence, owner, [behaviour(pay, owner), behaviour(refuse, owner)]);
  assert.throws(() => tree.executeBehaviour(), /shop on fire/);
  assert.equal(owner.gold, 15);
});

test("a non-boolean result throws", () => {
  assert.throws(() => behaviour(() => undefined).executeBehaviour(), /non-boolean: undefined/);
  assert.throws(() => behaviour(() => 1).executeBehaviour(), /non-boolean: number/);
});
