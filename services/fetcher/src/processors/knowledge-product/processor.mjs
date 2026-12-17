import { OpenSearchClient } from "../../clients/opensearch.mjs";
import { decideIndexing } from "../../config/opensearch-index.mjs";
import { Logger } from "../../utils/logger.mjs";

export class KnowledgeProductProcessor  {
  logger;

  constructor(logger, externalApiClient) {
    this.externalApiClient = externalApiClient;
    this.openSearchClient = new OpenSearchClient();
    this.logger = logger;
  }

  async process(result) {
    const resultId = result.idempotencyKey;

    try {
      this.logger.info("Starting knowledge product processing", resultId, {
        type: result.type,
      });

      const normalizedLeadCenter = (() => {
        const lc = (result).lead_center;
        if (!lc) return undefined;
        if (typeof lc === "string") return lc;
        if (typeof lc === "object") {
          return (
            lc.acronym ||
            lc.name ||
            (lc.institution_id ? `INST-${lc.institution_id}` : undefined)
          );
        }
        return undefined;
      })();

      const resultForEnrichment = {
        ...result,
        lead_center: normalizedLeadCenter,
      };

      const enrichedResult = this.enrichWithFixedFields(resultForEnrichment);

      this.logger.info("Sending to external API (single call)", resultId);
      const {
        enriched: externallyEnrichedResult,
        apiResponse: externalApiResponse,
        success: externalSuccess = true,
        error: externalError,
      } = await this.externalApiClient.enrichResult(enrichedResult);

      if (!externalSuccess) {
        const message =
          externalError || "External API failed; skipping OpenSearch indexing";
        this.logger.error(message, resultId);
        return {
          success: false,
          error: message,
          externalSuccess,
          externalError: externalError || message,
          externalApiResponse,
        };
      }

      if (!externalApiResponse) {
        this.logger.warn(
          "External API did not return enrichment (using local enriched result)",
          resultId
        );
      }

      // Index outside PROD only when enabled with a prefix PROD does not read (P2-4274)
      const env = process.env.ENV || "";
      const indexing = decideIndexing(process.env, this.openSearchClient.indexPrefix);
      if (indexing.decision === "skip") {
        this.logger.info("Skipping OpenSearch indexing (ENV is not PROD)", resultId, {
          env,
        });
        return {
          success: true,
          result: externallyEnrichedResult,
          externalApiResponse,
          opensearchResponse: null,
        };
      }
      if (indexing.decision === "refuse") {
        this.logger.warn(
          `Refusing OpenSearch indexing: ${indexing.reason}`,
          resultId,
          { env, indexPrefix: this.openSearchClient.indexPrefix }
        );
        return {
          success: true,
          result: externallyEnrichedResult,
          externalApiResponse,
          opensearchResponse: null,
        };
      }

      await this.openSearchClient.ensureIndex(result.type);

      this.logger.info("Indexing in OpenSearch", resultId);
      const indexDoc = externalApiResponse?.response ?? null;

      if (!indexDoc) {
        this.logger.warn("No response data to index in OpenSearch", resultId);
        return {
          success: true,
          result: externallyEnrichedResult,
          externalApiResponse,
          opensearchResponse: null,
        };
      }

      const opensearchResponse = await this.openSearchClient.indexResult({
        ...indexDoc,
        // Override fields from external API to ensure consistency
        type: result.type,
        idempotencyKey: result.idempotencyKey,
        received_at: result.received_at,
        tenant: result.tenant,
      });

      this.logger.success(
        "Knowledge product processed successfully",
        resultId,
        {
          hasExternalId: !!externallyEnrichedResult.result_id,
          hasResultCode: !!externallyEnrichedResult.result_code,
          opensearchVersion: opensearchResponse._version,
        }
      );

      return {
        success: true,
        result: externallyEnrichedResult,
        externalApiResponse,
        opensearchResponse,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      const externalApiResponse =
        (error && typeof error === "object" && "apiResponse" in error)
          ? error.apiResponse
          : error?.responseBody;
      this.logger.error("Knowledge product processing failed", resultId, error);

      return {
        success: false,
        error: errorMessage,
        externalError: errorMessage,
        externalApiResponse,
      };
    }
  }

  enrichWithFixedFields(result) {
    const enriched = { ...result };
    enriched.data = {
      ...(enriched.data || {}),
      result_type_id: 6,
      result_level_id: 4,
    };
    return enriched;
  }

  /**
   * Proccess multiples knowledge products in parallel (con límite de concurrencia)
   */
  async processBatch(
    results,
    concurrency = 5
  ) {
    const batches = [];
    for (let i = 0; i < results.length; i += concurrency) {
      batches.push(results.slice(i, i + concurrency));
    }

    const allResults = [];

    for (const batch of batches) {
      const batchPromises = batch.map((result) => this.process(result));
      const batchResults = await Promise.allSettled(batchPromises);

      for (const settledResult of batchResults) {
        if (settledResult.status === "fulfilled") {
          allResults.push(settledResult.value);
        } else {
          allResults.push({
            success: false,
            error: settledResult.reason?.message || "Promise rejected",
          });
        }
      }
    }

    return allResults;
  }
}
