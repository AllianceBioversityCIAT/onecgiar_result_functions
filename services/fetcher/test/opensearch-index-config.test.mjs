import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_INDEX_PREFIX,
  decideIndexing,
  resolveIndexPrefix,
} from "../src/config/opensearch-index.mjs";

/**
 * P2-4274 — pure decision module (TRI-R-3/4/5). Every case passes the env object in; nothing here
 * touches process.env or depends on import order (DD-1).
 */

const ENVS = ["PROD", "TEST", ""];
const FLAGS = [undefined, "", "TRUE", "true"];
const PREFIXES = [
  undefined,
  "  ",
  "test-prms-results",
  "prms-results",
  "prms-results-test",
  "*prms-results",
  "prms*",
  "a,b",
  "Test",
  "_x",
  "-x",
];

// Prefixes that pass `^[a-z0-9][a-z0-9._-]*$` after trimming.
const VALID = new Set(["test-prms-results", "prms-results", "prms-results-test"]);

function makeEnv(ENV, flag, prefix) {
  const env = { ENV };
  if (flag !== undefined) env.INDEX_ON_INGEST = flag;
  if (prefix !== undefined) env.OPENSEARCH_INDEX_PREFIX = prefix;
  return env;
}

function recorder() {
  const calls = [];
  return { calls, logger: { error: (...args) => calls.push(args) } };
}

describe("resolveIndexPrefix", () => {
  for (const ENV of ENVS) {
    for (const prefix of PREFIXES) {
      const label = `ENV=${JSON.stringify(ENV)} prefix=${JSON.stringify(prefix)}`;
      it(`resolves ${label}`, () => {
        const { calls, logger } = recorder();
        const got = resolveIndexPrefix(makeEnv(ENV, undefined, prefix), logger);

        const trimmed = prefix === undefined ? "" : prefix.trim();
        const expected =
          ENV === "PROD" || trimmed === "" || !VALID.has(trimmed)
            ? "prms-results"
            : trimmed;
        assert.equal(got, expected);

        const shouldLog = ENV !== "PROD" && trimmed !== "" && !VALID.has(trimmed);
        assert.equal(calls.length, shouldLog ? 1 : 0);
        if (shouldLog) {
          assert.ok(
            JSON.stringify(calls[0]).includes(trimmed),
            `error must name the rejected value ${trimmed}`,
          );
        }
      });
    }
  }

  it("PROD with prefix test-prms-results resolves prms-results", () => {
    const { calls, logger } = recorder();
    assert.equal(
      resolveIndexPrefix({ ENV: "PROD", OPENSEARCH_INDEX_PREFIX: "test-prms-results" }, logger),
      "prms-results",
    );
    assert.equal(calls.length, 0);
  });

  it("trims a valid prefix", () => {
    assert.equal(
      resolveIndexPrefix({ ENV: "TEST", OPENSEARCH_INDEX_PREFIX: "  test-prms-results " }),
      "test-prms-results",
    );
  });

  it("exports the default prefix", () => {
    assert.equal(DEFAULT_INDEX_PREFIX, "prms-results");
  });
});

describe("decideIndexing over the resolved prefix (TRI-R-4/5, DD-8)", () => {
  const silent = { error: () => {} };

  for (const ENV of ENVS) {
    for (const flag of FLAGS) {
      for (const prefix of PREFIXES) {
        const label = `ENV=${JSON.stringify(ENV)} flag=${JSON.stringify(flag)} prefix=${JSON.stringify(prefix)}`;
        it(`decides ${label}`, () => {
          const env = makeEnv(ENV, flag, prefix);
          const got = decideIndexing(env, resolveIndexPrefix(env, silent));

          // Independent expectation: only a trimmed, valid, non-colliding prefix may index off-PROD.
          const trimmed = prefix === undefined ? "" : prefix.trim();
          const safe = trimmed === "test-prms-results";
          let expected;
          if (ENV === "PROD") expected = "index";
          else if (flag !== "true") expected = "skip";
          else expected = safe ? "index" : "refuse";

          assert.equal(got.decision, expected);
          if (expected === "refuse") {
            assert.equal(typeof got.reason, "string");
            assert.ok(got.reason.includes("prms-results"), `reason must name prms-results: ${got.reason}`);
          }
        });
      }
    }
  }

  it("invalid prefix with flag on ends in refuse, not index", () => {
    const env = { ENV: "TEST", INDEX_ON_INGEST: "true", OPENSEARCH_INDEX_PREFIX: "*prms-results" };
    assert.equal(decideIndexing(env, resolveIndexPrefix(env, silent)).decision, "refuse");
  });
});

describe("decideIndexing with an already-resolved prefix", () => {
  it("PROD with prefix prms-results and no flag indexes (PROD branch first)", () => {
    assert.equal(decideIndexing({ ENV: "PROD" }, "prms-results").decision, "index");
  });

  it("TEST flag on, safe prefix indexes", () => {
    assert.equal(
      decideIndexing({ ENV: "TEST", INDEX_ON_INGEST: "true" }, "test-prms-results").decision,
      "index",
    );
  });

  it("refuse reason names the prefix", () => {
    const got = decideIndexing({ ENV: "TEST", INDEX_ON_INGEST: "true" }, "prms-results-test");
    assert.equal(got.decision, "refuse");
    assert.ok(got.reason.includes("prms-results-test"));
  });

  it("a non-string prefix is treated as the default and refused", () => {
    assert.equal(
      decideIndexing({ ENV: "TEST", INDEX_ON_INGEST: "true" }, null).decision,
      "refuse",
    );
  });
});
