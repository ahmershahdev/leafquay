import test from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

test(
  "two minutes of catalog and session reads",
  { timeout: 160000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "leaf-load-"));
    const server = fork("tests/start.js", [], {
      silent: true,
      env: {
        ...process.env,
        PORT: "3397",
        DATA_DIR: dir,
        NODE_ENV: "test",
        RESEND_API_KEY: "",
        RECAPTCHA_SITE_KEY: "",
        RECAPTCHA_SECRET_KEY: "",
      },
    });
    t.after(async () => {
      if (server.exitCode === null) {
        const done = once(server, "exit");
        server.send("stop");
        await done;
      }
      rmSync(dir, { recursive: true, force: true });
    });
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Test server exited");
      }),
    ]);
    const urls = ["/api/store", "/books", "/books/dune", "/api/suggest?q=dune"];
    const timings = [];
    const sessions = Array.from({ length: 6 }, () => ({ cookie: "" }));
    for (let round = 0; round < 60; round++) {
      await Promise.all(
        sessions.map(async (s, i) => {
          const before = performance.now();
          const path = urls[(round + i) % urls.length];
          const r = await fetch("http://127.0.0.1:3397" + path, {
            headers: { cookie: s.cookie },
            signal: AbortSignal.timeout(5000),
          });
          const body = await r.text();
          assert.equal(r.status, 200, path);
          if (path === "/api/store")
            assert.equal(JSON.parse(body).books.length, 64);
          else assert.match(body, /Dune|Leafquay/i);
          s.cookie = r.headers.get("set-cookie")?.split(";")[0] || s.cookie;
          timings.push(performance.now() - before);
        }),
      );
      await pause(2000);
    }
    timings.sort((a, b) => a - b);
    assert.equal(timings.length, 360);
    t.diagnostic(
      "Read latency in ms " +
        JSON.stringify(
          [50, 95, 99].map((n) =>
            Math.round(timings[Math.ceil((n * timings.length) / 100) - 1]),
          ),
        ),
    );
  },
);
