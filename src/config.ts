export const PROVIDER_ID = "vora";
export const PROVIDER_NAME = "Vora Compute";
export const DEFAULT_BASE_URL = "https://api.voracompute.com/v1";
export const API_KEY_ENV = "VORA_API_KEY";
export const BASE_URL_ENV = "VORA_BASE_URL";
export const REQUEST_TIMEOUT_MS = 5_000;
export const LOG_PREFIX = "[pi-vora-compute]";

/** Maximum serialized JSON request payload accepted by Vora Compute (15 MiB). */
export const MAX_REQUEST_BYTES = 15_728_640;

/** Default decoded image payload cap (10 MiB) and image count cap (8). */
export const DEFAULT_MAX_IMAGES_PER_REQUEST = 8;
export const DEFAULT_MAX_IMAGE_BYTES = 10_485_760;

export function resolveBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
	const raw = env[BASE_URL_ENV]?.trim();
	if (!raw) return DEFAULT_BASE_URL;
	return raw.replace(/\/+$/, "");
}

export function isOfflineMode(env: NodeJS.ProcessEnv = process.env): boolean {
	return /^(1|true|yes)$/i.test(env.PI_OFFLINE ?? "");
}
