import type { ProviderModelConfig } from "@earendil-works/pi-coding-agent";

import {
	DEFAULT_MAX_IMAGE_BYTES,
	DEFAULT_MAX_IMAGES_PER_REQUEST,
	MAX_REQUEST_BYTES,
} from "./config.ts";

export type VoraChatModelConfig = Extract<ProviderModelConfig, { type?: "chat" }>;

export interface VoraApiModel {
	id: string;
	name?: string;
	type?: string;
	deployment?: string;
	modalities?: string[];
	capabilities?: string[];
	context_window?: number;
	max_output_tokens?: number;
	vision_limits?: {
		images?: number;
		bytes?: number;
		pixelsPerImage?: number;
	};
	reasoning?: {
		supported?: boolean;
		supported_efforts?: string[];
		default_effort?: string;
	};
}

export interface VoraModelsResponse {
	data?: VoraApiModel[];
}

const VORA_OPENAI_COMPAT: NonNullable<VoraChatModelConfig["compat"]> = {
	supportsStore: false,
	supportsDeveloperRole: true,
	supportsReasoningEffort: true,
	supportsUsageInStreaming: true,
	maxTokensField: "max_tokens",
	thinkingFormat: "openai",
};

const ZERO_TOKEN_COST = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
} as const;

export function buildThinkingLevelMap(
	supportedEfforts?: string[],
): VoraChatModelConfig["thinkingLevelMap"] {
	if (!Array.isArray(supportedEfforts) || supportedEfforts.length === 0) {
		return undefined;
	}

	const efforts = new Set(supportedEfforts);
	return {
		off: efforts.has("none") ? "none" : null,
		minimal: efforts.has("low") ? "low" : null,
		low: efforts.has("low") ? "low" : null,
		medium: efforts.has("medium") ? "medium" : null,
		high: efforts.has("high") ? "high" : null,
		xhigh: efforts.has("xhigh") ? "xhigh" : null,
		max: efforts.has("max") ? "max" : null,
	};
}

export function isLiveChatModel(model: VoraApiModel): boolean {
	if (!model || typeof model.id !== "string" || model.id.trim().length === 0) {
		return false;
	}
	if (model.deployment && model.deployment !== "live") {
		return false;
	}
	if (model.type && model.type !== "chat") {
		return false;
	}
	return true;
}

export function toProviderChatModel(model: VoraApiModel): VoraChatModelConfig | null {
	if (!isLiveChatModel(model)) return null;

	const modalities = Array.isArray(model.modalities) ? model.modalities : [];
	const capabilities = Array.isArray(model.capabilities) ? model.capabilities : [];
	const supportsImage = modalities.includes("image") || capabilities.includes("vision");
	const input: ("text" | "image")[] = supportsImage ? ["text", "image"] : ["text"];
	const reasoning = model.reasoning?.supported === true || capabilities.includes("reasoning");
	const thinkingLevelMap = reasoning
		? buildThinkingLevelMap(model.reasoning?.supported_efforts)
		: undefined;

	const maxPerRequest =
		typeof model.vision_limits?.images === "number" && model.vision_limits.images > 0
			? model.vision_limits.images
			: DEFAULT_MAX_IMAGES_PER_REQUEST;
	const maxImageBytes =
		typeof model.vision_limits?.bytes === "number" && model.vision_limits.bytes > 0
			? model.vision_limits.bytes
			: DEFAULT_MAX_IMAGE_BYTES;

	return {
		type: "chat",
		id: model.id,
		name: model.name?.trim() || model.id,
		reasoning,
		...(thinkingLevelMap ? { thinkingLevelMap } : {}),
		input,
		inputLimits: {
			maxRequestBytes: MAX_REQUEST_BYTES,
			...(supportsImage
				? {
						images: {
							maxPerRequest,
							resize: {
								maxBytes: maxImageBytes,
							},
						},
					}
				: {}),
		},
		cost: { ...ZERO_TOKEN_COST },
		contextWindow:
			typeof model.context_window === "number" && model.context_window > 0
				? model.context_window
				: 1_000_000,
		maxTokens:
			typeof model.max_output_tokens === "number" && model.max_output_tokens > 0
				? model.max_output_tokens
				: 32_768,
		compat: { ...VORA_OPENAI_COMPAT },
	};
}

/**
 * Bundled fallback catalog verified against https://api.voracompute.com/v1/models
 * and https://inference.voracompute.com/docs/models. Used when PI_OFFLINE is set
 * or when live model discovery cannot reach the API.
 */
export const FALLBACK_MODELS: VoraChatModelConfig[] = [
	{
		type: "chat",
		id: "qwen4-35b-a3b",
		name: "Qwen4 35B-A3B",
		reasoning: true,
		thinkingLevelMap: {
			off: "none",
			minimal: "low",
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: null,
			max: null,
		},
		input: ["text", "image"],
		inputLimits: {
			maxRequestBytes: MAX_REQUEST_BYTES,
			images: {
				maxPerRequest: DEFAULT_MAX_IMAGES_PER_REQUEST,
				resize: {
					maxBytes: DEFAULT_MAX_IMAGE_BYTES,
				},
			},
		},
		cost: { ...ZERO_TOKEN_COST },
		contextWindow: 1_000_000,
		maxTokens: 32_768,
		compat: { ...VORA_OPENAI_COMPAT },
	},
];

export interface FetchVoraModelsOptions {
	baseUrl: string;
	apiKey?: string;
	signal?: AbortSignal;
	fetchImpl?: typeof fetch;
}

export async function fetchVoraModels(
	options: FetchVoraModelsOptions,
): Promise<VoraChatModelConfig[] | null> {
	const fetchFn = options.fetchImpl ?? fetch;
	const url = `${options.baseUrl.replace(/\/+$/, "")}/models`;
	const headers: Record<string, string> = {
		Accept: "application/json",
	};
	if (options.apiKey) {
		headers.Authorization = `Bearer ${options.apiKey}`;
	}

	try {
		const response = await fetchFn(url, {
			method: "GET",
			headers,
			signal: options.signal,
		});
		if (!response.ok) return null;

		const body = (await response.json()) as VoraModelsResponse;
		if (!Array.isArray(body?.data)) return null;

		const mapped = body.data
			.map(toProviderChatModel)
			.filter((entry): entry is VoraChatModelConfig => entry !== null);

		return mapped.length > 0 ? mapped : null;
	} catch {
		return null;
	}
}
