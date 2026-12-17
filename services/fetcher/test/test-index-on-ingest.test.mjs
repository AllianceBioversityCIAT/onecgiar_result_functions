import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { OpenSearchClient } from "../src/clients/opensearch.mjs";
import { prepareResults } from "../src/ingest/batch.mjs";
import { validInnovationUse } from "./fixtures/innovation-use.mjs";

/**
 * P2-4274 — an ingest in TEST must reach `<prefix>-<type>` when (and only when) the operator
 * enabled it with a prefix PROD does not read; PROD and the defaults behave as before.
 *
 * Seam: each processor's `process(result)` with `OpenSearchClient.prototype.ensureIndex` /
 * `indexResult` stubbed (no network). The env is set before the processor is built because the
 * client resolves its default prefix at construction.
 */

const TYPES = {
  capacity_sharing: ["capacity-sharing", "CapacitySharingProcessor"],
  innovation_development: ["innovation-development", "InnovationDevelopmentProcessor"],
  innovation_use: ["innovation-use", "InnovationUseProcessor"],
  knowledge_product: ["knowledge-product", "KnowledgeProductProcessor"],
  other_outcome: ["other-outcome", "OtherOutcomeProcessor"],
  other_output: ["other-output", "OtherOutputProcessor"],
  policy_change: ["policy-change", "PolicyChangeProcessor"],
};

const SKIP_TEXT = "Skipping OpenSearch indexing (ENV is not PROD)";
const ENV_KEYS = ["ENV", "INDEX_ON_INGEST", "OPENSEARCH_INDEX_PREFIX"];

async function buildProcessor(type, logger) {
  const [dir] = TYPES[type];
  const mod = await import(`../src/processors/${dir}/processor.mjs`);
  const Cls = Object.values(mod).find((v) => typeof v === "function");
  const externalApiClient = {
    enrichResult: async (r) => ({
      enriched: r,
      apiResponse: { response: { title: "t", result_code: "1" } },
      success: true,
    }),
  };
  return new Cls(logger, externalApiClient);
}

function recordingLogger() {
  const calls = [];
  const rec = (level) => (message, resultId, details) =>
    calls.push({ level, message, details });
  return {
    calls,
    info: rec("info"),
    warn: rec("warn"),
    error: rec("error"),
    success: rec("success"),
  };
}

function resultOf(type) {
  return {
    type,
    idempotencyKey: `tenant:${type}:create:K1`,
    received_at: "2026-12-17T00:00:00.000Z",
    tenant: "tenant",
    data: {},
  };
}

function setEnv(values) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, values);
}

describe("indexing decision wired into the processors (P2-4274)", () => {
  let saved;
  let ensureIndex;
  let indexResult;

  beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ensureIndex = mock.method(OpenSearchClient.prototype, "ensureIndex", async () => {});
    indexResult = mock.method(OpenSearchClient.prototype, "indexResult", async () => ({
      _version: 1,
      result: "created",
    }));
  });

  afterEach(() => {
    mock.restoreAll();
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  for (const type of Object.keys(TYPES)) {
    describe(type, () => {
      it("TEST + flag + safe prefix indexes into <prefix>-<type> (TRI-R-1)", async () => {
        setEnv({ ENV: "TEST", INDEX_ON_INGEST: "true", OPENSEARCH_INDEX_PREFIX: "test-prms-results" });
        const out = await (await buildProcessor(type, recordingLogger())).process(resultOf(type));

        assert.equal(out.success, true);
        assert.notEqual(out.opensearchResponse, null);
        assert.deepEqual(ensureIndex.mock.calls.map((c) => c.arguments[0]), [type]);
        assert.equal(indexResult.mock.callCount(), 1);
        assert.equal(
          new OpenSearchClient().getIndexName(type),
          `test-prms-results-${type}`,
        );
      });

      it("TEST without settings skips with today's log text (TRI-R-4)", async () => {
        setEnv({ ENV: "TEST" });
        const logger = recordingLogger();
        const out = await (await buildProcessor(type, logger)).process(resultOf(type));

        assert.equal(out.success, true);
        assert.equal(out.opensearchResponse, null);
        assert.equal(ensureIndex.mock.callCount(), 0);
        assert.equal(indexResult.mock.callCount(), 0);
        const skip = logger.calls.find((c) => c.message === SKIP_TEXT);
        assert.ok(skip, "skip log text must be unchanged");
        assert.deepEqual(skip.details, { env: "TEST" });
      });

      it("PROD writes to prms-results-<type> with and without the prefix setting (TRI-R-4)", async () => {
        for (const settings of [{}, { OPENSEARCH_INDEX_PREFIX: "test-prms-results" }]) {
          ensureIndex.mock.resetCalls();
          indexResult.mock.resetCalls();
          setEnv({ ENV: "PROD", ...settings });
          const processor = await buildProcessor(type, recordingLogger());
          const out = await processor.process(resultOf(type));

          assert.equal(out.success, true);
          assert.notEqual(out.opensearchResponse, null);
          assert.equal(ensureIndex.mock.callCount(), 1);
          assert.equal(indexResult.mock.callCount(), 1);
          assert.equal(processor.openSearchClient.getIndexName(type), `prms-results-${type}`);
        }
      });
    });
  }

  describe("knowledge_product", () => {
    const REFUSED = [
      ["prefix absent", {}],
      ["prms-results-test", { OPENSEARCH_INDEX_PREFIX: "prms-results-test" }],
      ["*prms-results (invalid, falls back)", { OPENSEARCH_INDEX_PREFIX: "*prms-results" }],
    ];

    for (const [label, extra] of REFUSED) {
      it(`refuses before any OpenSearch call: ${label} (TRI-R-5)`, async () => {
        setEnv({ ENV: "TEST", INDEX_ON_INGEST: "true", ...extra });
        const logger = recordingLogger();
        const out = await (await buildProcessor("knowledge_product", logger)).process(
          resultOf("knowledge_product"),
        );

        assert.equal(ensureIndex.mock.callCount(), 0);
        assert.equal(indexResult.mock.callCount(), 0);
        assert.equal(out.success, true);
        assert.equal(out.opensearchResponse, null);
        assert.ok(logger.calls.some((c) => c.level === "warn" && /prms-results/.test(c.message)));
      });
    }

    it("INDEX_ON_INGEST other than exactly 'true' keeps skipping (TRI-R-4)", async () => {
      for (const flag of ["TRUE", "1", " true", ""]) {
        setEnv({ ENV: "TEST", INDEX_ON_INGEST: flag, OPENSEARCH_INDEX_PREFIX: "test-prms-results" });
        const out = await (await buildProcessor("knowledge_product", recordingLogger())).process(
          resultOf("knowledge_product"),
        );
        assert.equal(out.opensearchResponse, null, `flag ${JSON.stringify(flag)}`);
      }
      assert.equal(ensureIndex.mock.callCount(), 0);
      assert.equal(indexResult.mock.callCount(), 0);
    });

    it("an OpenSearch failure in TEST-enabled mode is reported failed, as in PROD (TRI-NFR-4)", async () => {
      indexResult.mock.mockImplementation(async () => {
        throw new Error("opensearch down");
      });
      for (const env of [
        { ENV: "TEST", INDEX_ON_INGEST: "true", OPENSEARCH_INDEX_PREFIX: "test-prms-results" },
        { ENV: "PROD" },
      ]) {
        setEnv(env);
        const out = await (await buildProcessor("knowledge_product", recordingLogger())).process(
          resultOf("knowledge_product"),
        );
        assert.equal(out.success, false, JSON.stringify(env));
        assert.equal(out.error, "opensearch down");
      }
    });
  });
});

describe("KP draft and final submission share one document key (TRI-R-2)", () => {
  const CONTEXT = {
    tenant: "prms.result-management.api",
    opDefault: "create",
    nowIso: "2026-12-17T09:00:00.000Z",
    requestId: "tri-r-2",
  };

  function kpRow(extra) {
    const { innovation_use, ...base } = validInnovationUse();
    return {
      type: "knowledge_product",
      data: { ...base, knowledge_product: { handle: "10568/99999" }, ...extra },
    };
  }

  it("a correction carrying result_code and keep_editing:false keeps the draft's idempotencyKey", () => {
    const draft = prepareResults([kpRow({ keep_editing: true })], CONTEXT);
    const final = prepareResults([kpRow({ result_code: 4274, keep_editing: false })], CONTEXT);

    assert.equal(draft.rejected.length, 0, JSON.stringify(draft.rejected));
    assert.equal(final.rejected.length, 0, JSON.stringify(final.rejected));
    assert.equal(
      draft.accepted[0].idempotencyKey,
      "prms.result-management.api:knowledge_product:create:10568/99999",
    );
    assert.equal(final.accepted[0].idempotencyKey, draft.accepted[0].idempotencyKey);
  });
});
