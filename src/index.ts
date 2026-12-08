import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import {
	API_KEY_ENV,
	isOfflineMode,
	LOG_PREFIX,
	PROVIDER_ID,
	PROVIDER_NAME,
	REQUEST_TIMEOUT_MS,
	resolveBaseUrl,
} from "./config.ts";
import { FALLBACK_MODELS, fetchVoraModels, type VoraChatModelConfig } from "./models.ts";

export interface RegisterVoraOptions {
	env?: NodeJS.ProcessEnv;
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
}

async function discoverModels(
	baseUrl: string,
	apiKey: string | undefined,
	signal: AbortSignal | undefined,
	fetchImpl?: typeof fetch,
): Promise<VoraChatModelConfig[]> {
	const discovered = await fetchVoraModels({
		baseUrl,
		apiKey,
		signal,
		fetchImpl,
	});
	if (discovered && discovered.length > 0) {
		return discovered;
	}
	return FALLBACK_MODELS.map((model) => ({ ...model }));
}

export async function registerVoraCompute(
	pi: ExtensionAPI,
	options: RegisterVoraOptions = {},
): Promise<void> {
	const env = options.env ?? process.env;
	const baseUrl = resolveBaseUrl(env);
	const apiKey = env[API_KEY_ENV]?.trim() || undefined;
	const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

	let models: VoraChatModelConfig[];
	if (isOfflineMode(env)) {
		models = FALLBACK_MODELS.map((model) => ({ ...model }));
	} else {
		const discovered = await fetchVoraModels({
			baseUrl,
			apiKey,
			signal: AbortSignal.timeout(timeoutMs),
			fetchImpl: options.fetchImpl,
		});
		if (!discovered) {
			console.warn(
				`${LOG_PREFIX} live model discovery failed; registering bundled fallback catalog.`,
			);
			models = FALLBACK_MODELS.map((model) => ({ ...model }));
		} else {
			models = discovered;
		}
	}

	pi.registerProvider(PROVIDER_ID, {
		name: PROVIDER_NAME,
		baseUrl,
		apiKey: `$${API_KEY_ENV}`,
		authHeader: true,
		api: "openai-completions",
		models,
		refreshModels: async (context) => {
			if (isOfflineMode(env)) {
				return FALLBACK_MODELS.map((model) => ({ ...model }));
			}
			const signal = context?.signal ?? AbortSignal.timeout(timeoutMs);
			return discoverModels(baseUrl, apiKey, signal, options.fetchImpl);
		},
	});
}

export default function voraCompute(pi: ExtensionAPI): Promise<void> {
	return registerVoraCompute(pi);
}
