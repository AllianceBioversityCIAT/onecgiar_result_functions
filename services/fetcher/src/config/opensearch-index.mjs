export const DEFAULT_INDEX_PREFIX = "prms-results";

const VALID_PREFIX = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * Resolves the OpenSearch index prefix from an env object (P2-4274, DD-6/DD-7).
 *
 * `ENV=PROD` always yields the default: a prefix copied into the PROD Lambda must never move PROD's
 * writes or reads. Elsewhere the trimmed value is used when it is a plain index-name prefix;
 * blank/absent falls back silently, an invalid value falls back with an error naming it (a wildcard
 * or comma prefix would make reads match PROD indices).
 */
export function resolveIndexPrefix(env, logger = console) {
  if (env.ENV === "PROD") return DEFAULT_INDEX_PREFIX;

  const raw = env.OPENSEARCH_INDEX_PREFIX;
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "") return DEFAULT_INDEX_PREFIX;

  if (!VALID_PREFIX.test(value)) {
    logger.error(
      `[opensearch-index] Invalid OPENSEARCH_INDEX_PREFIX ${JSON.stringify(value)}; falling back to "${DEFAULT_INDEX_PREFIX}"`,
    );
    return DEFAULT_INDEX_PREFIX;
  }
  return value;
}

/**
 * Decides whether an ingest may write to OpenSearch (design §7, DD-2/DD-3).
 * Order matters: PROD first and unconditional, then the flag, then the PROD-read-set collision.
 *
 * @returns {{decision: "index"|"skip"|"refuse", reason?: string}}
 */
export function decideIndexing(env, prefix = DEFAULT_INDEX_PREFIX) {
  if (typeof prefix !== "string") prefix = DEFAULT_INDEX_PREFIX;
  if (env.ENV === "PROD") return { decision: "index" };
  if (env.INDEX_ON_INGEST !== "true") return { decision: "skip" };
  if (
    prefix === DEFAULT_INDEX_PREFIX ||
    prefix.startsWith(`${DEFAULT_INDEX_PREFIX}-`)
  ) {
    return {
      decision: "refuse",
      reason: `index prefix "${prefix}" is read by PROD (${DEFAULT_INDEX_PREFIX}-*)`,
    };
  }
  return { decision: "index" };
}
