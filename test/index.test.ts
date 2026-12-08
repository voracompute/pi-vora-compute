import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { registerVoraCompute } from "../src/index.ts";
import { buildThinkingLevelMap, FALLBACK_MODELS, toProviderChatModel } from "../src/models.ts";

const LIVE_CATALOG_SAMPLE = {
	object: "list",
	default_model: "qwen4-35b-a3b",
	data: [
		{
			id: "qwen4-35b-a3b",
			name: "Qwen4 35B-A3B",
			type: "chat",
			deployment: "live",
			modalities: ["text", "image"],
			capabilities: ["chat", "streaming", "tools", "json", "reasoning", "vision"],
			context_window: 1_000_000,
			max_output_tokens: 32_768,
			vision_limits: {
				images: 8,
				bytes: 10_485_760,
				pixelsPerImage: 16_777_216,
			},
			reasoning: {
				supported: true,
				default_enabled: true,
				supported_efforts: ["none", "low", "medium", "high"],
				default_effort: "medium",
			},
		},
		{
			id: "future-pending-model",
			name: "Pending Model",
			type: "chat",
			deployment: "pending",
		},
		{
			id: "glide-9b",
			name: "GLiDE 9B",
			type: "decision",
			deployment: "live",
		},
	],
};

describe("toProviderChatModel", () => {
	it("maps Vora Compute live chat model metadata to Pi ProviderChatModelConfig", () => {
		const mapped = toProviderChatModel(LIVE_CATALOG_SAMPLE.data[0]);
		assert.ok(mapped);
		assert.equal(mapped.id, "qwen4-35b-a3b");
		assert.equal(mapped.name, "Qwen4 35B-A3B");
		assert.equal(mapped.reasoning, true);
		assert.equal(mapped.contextWindow, 1_000_000);
		assert.equal(mapped.maxTokens, 32_768);
		assert.deepEqual(mapped.input, ["text", "image"]);
		assert.deepEqual(mapped.thinkingLevelMap, {
			off: "none",
			minimal: "low",
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: null,
			max: null,
		});
		assert.deepEqual(mapped.inputLimits, {
			maxRequestBytes: 15_728_640,
			images: {
				maxPerRequest: 8,
				resize: { maxBytes: 10_485_760 },
			},
		});
		assert.deepEqual(mapped.cost, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
		assert.equal(mapped.compat?.thinkingFormat, "openai");
		assert.equal(mapped.compat?.supportsReasoningEffort, true);
		assert.equal(mapped.compat?.supportsStore, false);
	});

	it("filters out pending and non-chat models", () => {
		assert.equal(toProviderChatModel(LIVE_CATALOG_SAMPLE.data[1]), null);
		assert.equal(toProviderChatModel(LIVE_CATALOG_SAMPLE.data[2]), null);
	});

	it("returns undefined thinkingLevelMap when efforts are omitted", () => {
		assert.equal(buildThinkingLevelMap(undefined), undefined);
	});
});

describe("registerVoraCompute", () => {
	it("registers Vora Compute with live-discovered models from /v1/models", async () => {
		const calls: Array<{ name: string; config: any }> = [];
		const piStub = {
			registerProvider(name: string, config: any) {
				calls.push({ name, config });
			},
		} as any;

		const mockFetch: typeof fetch = async (input) => {
			assert.equal(String(input), "https://api.voracompute.com/v1/models");
			return new Response(JSON.stringify(LIVE_CATALOG_SAMPLE), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		};

		await registerVoraCompute(piStub, { env: {}, fetchImpl: mockFetch });

		assert.equal(calls.length, 1);
		assert.equal(calls[0].name, "vora");
		assert.equal(calls[0].config.name, "Vora Compute");
		assert.equal(calls[0].config.baseUrl, "https://api.voracompute.com/v1");
		assert.equal(calls[0].config.apiKey, "$VORA_API_KEY");
		assert.equal(calls[0].config.api, "openai-completions");
		assert.equal(calls[0].config.models.length, 1);
		assert.equal(calls[0].config.models[0].id, "qwen4-35b-a3b");
	});

	it("falls back to bundled catalog on network failure", async () => {
		const calls: Array<{ name: string; config: any }> = [];
		const piStub = {
			registerProvider(name: string, config: any) {
				calls.push({ name, config });
			},
		} as any;

		const failingFetch: typeof fetch = async () => {
			throw new Error("network unreachable");
		};

		await registerVoraCompute(piStub, { env: {}, fetchImpl: failingFetch });

		assert.equal(calls.length, 1);
		assert.equal(calls[0].config.models.length, FALLBACK_MODELS.length);
		assert.equal(calls[0].config.models[0].id, "qwen4-35b-a3b");
	});

	it("skips network requests in PI_OFFLINE mode and respects VORA_BASE_URL", async () => {
		const calls: Array<{ name: string; config: any }> = [];
		const piStub = {
			registerProvider(name: string, config: any) {
				calls.push({ name, config });
			},
		} as any;

		let fetched = false;
		const spyFetch: typeof fetch = async () => {
			fetched = true;
			throw new Error("should not be called");
		};

		await registerVoraCompute(piStub, {
			env: { PI_OFFLINE: "1", VORA_BASE_URL: "https://proxy.example.com/v1/" },
			fetchImpl: spyFetch,
		});

		assert.equal(fetched, false);
		assert.equal(calls[0].config.baseUrl, "https://proxy.example.com/v1");
		assert.equal(calls[0].config.models[0].id, "qwen4-35b-a3b");
	});
});
