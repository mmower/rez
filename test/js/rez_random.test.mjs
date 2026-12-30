// Tests for RezRandom (rez_random.js) and the random number support in RezGame.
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
vm.runInContext(
  src + "\n;window.__classes = {RezGame, RezBasicObject, RezRandom};",
  ctx
);
const { RezGame, RezBasicObject, RezRandom } = window.__classes;
const run = (code) => vm.runInContext(code, ctx);

// Values from the vm context belong to another realm, so normalise them before deep comparisons
const plain = (x) => JSON.parse(JSON.stringify(x));

function freshGame() {
  const game = new RezGame("game", {});
  RezBasicObject.game = game;
  return game;
}


test("the same seed gives the same sequence", () => {
  const a = new RezRandom(42);
  const b = new RezRandom(42);
  const seqA = [a.next(), a.next(), a.next()];
  const seqB = [b.next(), b.next(), b.next()];
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every((n) => n >= 0 && n < 1));
  assert.notDeepEqual(seqA, [new RezRandom(43).next(), 0, 0].slice(0, 3));
});

test("string seeds work and differ from each other", () => {
  assert.equal(new RezRandom("alpha").next(), new RezRandom("alpha").next());
  assert.notEqual(new RezRandom("alpha").next(), new RezRandom("beta").next());
});

test("state round-trips", () => {
  const rng = new RezRandom(7);
  rng.next();
  const saved = rng.state;
  const expected = [rng.next(), rng.next()];
  rng.state = saved;
  assert.deepEqual([rng.next(), rng.next()], expected);
  assert.equal(JSON.stringify(saved), JSON.stringify(plain(saved)));
  assert.throws(() => { rng.state = [1, 2, 3]; });
});

test("Math.random draws from Rez.rng", () => {
  window.Rez.rng.seed(99);
  const viaMath = run("Math.random()");
  window.Rez.rng.seed(99);
  assert.equal(window.Rez.rng.next(), viaMath);
});

test("@game rng_seed seeds the generator", () => {
  new RezGame("game", {rng_seed: "s1"});
  const first = run("Math.random()");
  new RezGame("game", {rng_seed: "s1"});
  assert.equal(run("Math.random()"), first);
});

test("the save archive includes the generator state", () => {
  const game = freshGame();
  window.Rez.rng.seed(5);
  assert.deepEqual(plain(game.gameArchive().rng_state), plain(window.Rez.rng.state));
});
