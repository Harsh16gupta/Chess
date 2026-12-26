import assert from "node:assert/strict";
import { test } from "node:test";
import { StockfishEngine } from "../src/utils/stockfish.ts";

test("only searches start workers, and turns reuse them", async (t) => {
  const workers = [];
  const original = globalThis.Worker;
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  globalThis.Worker = class {
    messages = [];
    terminated = false;
    constructor(url) {
      assert.equal(url, "/stockfish.js");
      workers.push(this);
    }
    postMessage(message) { this.messages.push(message); }
    terminate() { this.terminated = true; }
    reply(move) { this.onmessage({ data: "bestmove " + move }); }
  };

  const engine = new StockfishEngine();
  assert.equal(workers.length, 0);
  const first = engine.getBestMove("start", 5, 8);
  assert.deepEqual(workers[0].messages, [
    "uci", "isready", "setoption name Skill Level value 8", "position fen start", "go depth 5",
  ]);
  workers[0].reply("e2e4 ponder e7e5");
  assert.equal(await first, "e2e4");

  const pending = engine.getBestMove("next", 12, 20);
  assert.equal(workers.length, 1);
  engine.terminate();
  engine.terminate();
  assert.equal(workers[0].terminated, true);
  assert.equal(await pending, "");

  const restarted = engine.getBestMove("new", 1, 0);
  workers[0].reply("a2a4");
  workers[1].reply("d2d4");
  assert.equal(await restarted, "d2d4");
  const last = engine.getBestMove("terminal", 1, 0);
  workers[1].reply("(none)");
  assert.equal(await last, "");
  engine.terminate();
});
