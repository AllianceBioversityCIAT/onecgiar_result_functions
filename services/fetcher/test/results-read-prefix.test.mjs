import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { OpenSearchClient } from "../src/clients/opensearch.mjs";
import { ResultResponseMapper } from "../src/mappers/response-result.mjs";

/**
 * P2-4274 (TRI-R-3, TRI-R-4, DD-5/DD-6) — the read side searches the prefix its client writes to.
 *
 * `results.service` builds its client at module load (P-10), so every case sets the env first and
 * then imports the module fresh through a query-string cache bust. `makeRequest` is stubbed on the
 * prototype: no network.
 */
const ENV_KEYS = ["ENV", "OPENSEARCH_INDEX_PREFIX", "INDEX_ON_INGEST"];
const SOURCE = {
  result_code: "31301",
  result_id: 99,
  title: "Some result",
  created_date: "2025-03-01T10:00:00.000Z",
  last_updated_date: "2025-03-02T10:00:00.000Z",
  obj_version: { phase_year: 2025 },
  obj_result_type: { id: 1, name: "Policy change" },
};

let saved;
let calls;
let originalMakeRequest;
let importCounter = 0;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  calls = [];
  originalMakeRequest = OpenSearchClient.prototype.makeRequest;
  OpenSearchClient.prototype.makeRequest = async (method, path) => {
    calls.push(`${method} ${path}`);
    return { hits: { total: { value: 1 }, hits: [{ _source: SOURCE }] } };
  };
});

afterEach(() => {
  OpenSearchClient.prototype.makeRequest = originalMakeRequest;
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

async function freshService(env) {
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  importCounter += 1;
  return import(`../src/services/results.service.mjs?read-prefix=${importCounter}`);
}

const CASES = [
  {
    name: "TEST with OPENSEARCH_INDEX_PREFIX=test-prms-results",
    env: { ENV: "TEST", OPENSEARCH_INDEX_PREFIX: "test-prms-results" },
    path: "POST /test-prms-results-*/_search",
  },
  {
    name: "TEST with no prefix setting",
    env: { ENV: "TEST" },
    path: "POST /prms-results-*/_search",
  },
  {
    name: "TEST with an invalid prefix (*prms-results)",
    env: { ENV: "TEST", OPENSEARCH_INDEX_PREFIX: "*prms-results" },
    path: "POST /prms-results-*/_search",
  },
  {
    name: "PROD ignoring OPENSEARCH_INDEX_PREFIX=test-prms-results",
    env: { ENV: "PROD", OPENSEARCH_INDEX_PREFIX: "test-prms-results" },
    path: "POST /prms-results-*/_search",
  },
];

describe("results.service read target", () => {
  for (const { name, env, path } of CASES) {
    it(`getResult searches the client prefix — ${name}`, async () => {
      const service = await freshService(env);
      await service.getResult(1, 10, {});
      assert.deepEqual(calls, [path]);
    });

    it(`getResultByCode searches the client prefix — ${name}`, async () => {
      const service = await freshService(env);
      await service.getResultByCode("31301");
      assert.deepEqual(calls, [path]);
    });
  }

  it("keeps the mapped response shape untouched", async () => {
    const service = await freshService({
      ENV: "TEST",
      OPENSEARCH_INDEX_PREFIX: "test-prms-results",
    });
    const expected = new ResultResponseMapper(SOURCE);

    const list = await service.getResult(1, 10, {});
    assert.equal(list.statusCode, 200);
    assert.deepEqual(list.results.data, [expected]);

    const one = await service.getResultByCode("31301");
    assert.equal(one.statusCode, 200);
    assert.deepEqual(one.results, expected);
    assert.equal(one.results.result_code, 31301);
  });
});
