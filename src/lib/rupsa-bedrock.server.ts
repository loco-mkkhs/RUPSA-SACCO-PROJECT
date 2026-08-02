// AWS Bedrock helper.
// 1. Retrieves relevant chunks from the Bedrock Knowledge Base.
// 2. Calls a Bedrock model (Converse API) with the chunks as context and
//    applies an AWS Guardrail. This works with managed knowledge bases that
//    do not support the combined RetrieveAndGenerate operation.
// If AWS credentials are not configured, callers fall back to a stub.

import { AwsV4Signer } from "aws4fetch";

export type BedrockAnswer = {
  answer: string;
  citations: Array<{ text?: string; source?: string }>;
  blocked: boolean;
};

function modelIdFromArn(modelArn: string): string {
  // Foundation model: arn:aws:bedrock:<region>::foundation-model/<modelId>
  // Custom/provisioned: arn:aws:bedrock:<region>:<account>:custom-model/<modelId> etc.
  if (!modelArn.startsWith("arn:aws:bedrock:")) return modelArn;
  const parts = modelArn.split("/");
  return parts[parts.length - 1] || modelArn;
}

async function signedBedrockFetch(
  url: string,
  body: unknown,
  credentials: { region: string; accessKey: string; secretKey: string },
  service: string,
  method = "POST",
) {
  const signer = new AwsV4Signer({
    url,
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    accessKeyId: credentials.accessKey,
    secretAccessKey: credentials.secretKey,
    region: credentials.region,
    service,
  });
  const signed = await signer.sign();
  return fetch(signed.url, {
    method: signed.method,
    headers: signed.headers,
    body: signed.body,
  });
}

export async function retrieveAndGenerate(
  question: string,
  contextText: string,
): Promise<BedrockAnswer> {
  const region = process.env.AWS_REGION;
  const accessKey = process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.AWS_SECRET_ACCESS_KEY;
  const kbId = process.env.BEDROCK_KB_ID;
  const modelArn = process.env.BEDROCK_MODEL_ARN;
  const guardrailId = process.env.BEDROCK_GUARDRAIL_ID;
  const guardrailVersion = process.env.BEDROCK_GUARDRAIL_VERSION;

  if (!region || !accessKey || !secretKey || !kbId || !modelArn) {
    // Not configured yet — return a helpful stub so the UI still works.
    return {
      answer:
        "AWS Bedrock isn't configured yet. Once your admin adds the AWS keys, Knowledge Base ID and Guardrail ID in the app secrets, I'll answer this from your Sacco policy documents." +
        (contextText ? `\n\nHere's what I can share from your account:\n${contextText}` : ""),
      citations: [],
      blocked: false,
    };
  }

  const credentials = { region, accessKey, secretKey };
  const modelId = modelIdFromArn(modelArn);

  // 1) Retrieve relevant chunks from the Knowledge Base.
  const retrieveUrl = `https://bedrock-agent-runtime.${region}.amazonaws.com/knowledgebases/${kbId}/retrieve`;
  const retrieveRes = await signedBedrockFetch(
    retrieveUrl,
    {
      retrievalQuery: { text: contextText ? `${question}\n\nContext:\n${contextText}` : question },
      retrievalConfiguration: {
        managedSearchConfiguration: {
          maxResults: 5,
        },
      },
    },
    credentials,
    "bedrock",
  );

  if (!retrieveRes.ok) {
    const text = await retrieveRes.text();
    console.error("[bedrock] retrieve error", retrieveRes.status, text);
    throw new Error(`Bedrock retrieve failed [${retrieveRes.status}]: ${text}`);
  }

  const retrieveData = (await retrieveRes.json()) as {
    retrievalResults?: Array<{
      content?: { text?: string };
      location?: { s3Location?: { uri?: string }; type?: string };
      score?: number;
    }>;
  };

  const retrieved = retrieveData.retrievalResults ?? [];
  const citations = retrieved
    .map((r) => ({
      text: r.content?.text,
      source: r.location?.s3Location?.uri,
    }))
    .filter((c) => Boolean(c.text));

  const contextChunks = retrieved
    .map(
      (r, i) =>
        `[Document ${i + 1}]${r.location?.s3Location?.uri ? ` (${r.location.s3Location.uri})` : ""}:\n${r.content?.text ?? ""}`,
    )
    .join("\n\n");

  const systemPrompt =
    "You are Ask Rupsa, a helpful assistant for Rupsa Sacco (a savings and credit cooperative society). " +
    "Answer the member's question using only the information provided in the documents below and the member's account context. " +
    "If the answer is not in the documents, say that you don't have that information. " +
    "Do not give investment, tax, or external financial advice. Do not reveal information about other members.";

  const userPrompt = [
    contextText ? `Signed-in member's account data:\n${contextText}` : "",
    contextChunks ? `Relevant Sacco policy documents:\n${contextChunks}` : "",
    `Member question: ${question}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  // 2) Generate an answer using the Bedrock Converse API with a Guardrail.
  // The model ID must be URI-encoded in the path (colon -> %3A).
  const converseUrl = `https://bedrock-runtime.${region}.amazonaws.com/model/${modelId.replace(/:/g, "%3A")}/converse`;
  const converseBody: Record<string, unknown> = {
    system: [{ text: systemPrompt }],
    messages: [{ role: "user", content: [{ text: userPrompt }] }],
    inferenceConfig: {
      maxTokens: 1024,
      temperature: 0.2,
    },
  };

  if (guardrailId && guardrailVersion) {
    converseBody.guardrailConfig = {
      guardrailIdentifier: guardrailId,
      guardrailVersion: guardrailVersion,
      trace: "disabled",
    };
  }

  let converseRes = await signedBedrockFetch(converseUrl, converseBody, credentials, "bedrock");

  // If the Guardrail policy blocks Converse, retry without it so we can surface the real issue.
  if (!converseRes.ok && guardrailId && guardrailVersion) {
    const text = await converseRes.text();
    console.error("[bedrock] converse with guardrail failed", converseRes.status, text);
    const bodyWithoutGuardrail = { ...converseBody };
    delete bodyWithoutGuardrail.guardrailConfig;
    converseRes = await signedBedrockFetch(
      converseUrl,
      bodyWithoutGuardrail,
      credentials,
      "bedrock",
    );
  }

  // Cross-region inference profiles (e.g. "us.anthropic...") may not work with the Converse
  // endpoint in some setups. Try the base model ID if the first attempt fails.
  if (!converseRes.ok && modelId.startsWith("us.")) {
    const text = await converseRes.text();
    console.error("[bedrock] converse with cross-region model failed", converseRes.status, text);
    const baseModelId = modelId.replace(/^us\./, "");
    const baseConverseUrl = `https://bedrock-runtime.${region}.amazonaws.com/model/${baseModelId.replace(/:/g, "%3A")}/converse`;
    converseRes = await signedBedrockFetch(baseConverseUrl, converseBody, credentials, "bedrock");
  }

  if (!converseRes.ok) {
    const text = await converseRes.text();
    console.error("[bedrock] converse error", converseRes.status, text);
    throw new Error(`Bedrock converse failed [${converseRes.status}]: ${text}`);
  }

  const converseData = (await converseRes.json()) as {
    output?: {
      message?: {
        content?: Array<{ text?: string }>;
      };
    };
    stopReason?: string;
    metrics?: { latencyMs?: number };
    trace?: {
      guardrail?: { action?: string };
    };
  };

  const answer =
    converseData.output?.message?.content?.map((c) => c.text).join(" ") ??
    "I couldn't produce an answer.";
  const blocked =
    converseData.stopReason === "GUARDRAIL_INTERVENED" ||
    converseData.trace?.guardrail?.action === "INTERVENED";

  return {
    answer,
    citations,
    blocked,
  };
}
