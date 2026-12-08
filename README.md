# pi-vora-compute

[Vora Compute](https://voracompute.com/inference) model provider extension for [Pi Coding Agent](https://pi.dev).

Run open-weight coding and agentic models on GPUs in the European Union with FP8 precision, zero API prompt retention, and flat-rate unlimited token plans.

## Features

- **EU-hosted open-weight inference**: connects Pi to `https://api.voracompute.com/v1` (`openai-completions`).
- **Flagship model ready out of the box**: `qwen4-35b-a3b` (**Qwen4 35B-A3B**, FP8, 1,000,000 context window, 32,768 max output, vision, tool calling, structured JSON, and adjustable reasoning effort `none` / `low` / `medium` / `high`).
- **Live catalog discovery + offline fallback**: fetches live chat models from `https://api.voracompute.com/v1/models` on startup and `/reload`, falling back to the bundled catalog when offline (`PI_OFFLINE=1`) or unreachable.
- **Zero prompt retention**: API prompts and completions are not stored or used for training.

## Installation

Install from npm with Pi's package manager:

```bash
pi install npm:pi-vora-compute
```

Or try it for a single session without installing:

```bash
pi -e npm:pi-vora-compute
```

## Setup

1. Create an API key (`vora_sk_...`) in the [Vora Compute console](https://inference.voracompute.com/console/keys). API keys require an active paid plan or pilot grant — see [pricing](https://voracompute.com/inference#pricing).
2. Export `VORA_API_KEY` in your shell:

```bash
export VORA_API_KEY="vora_sk_..."
```

3. Start Pi and select `vora/qwen4-35b-a3b` via `/model` (or pass `--model vora/qwen4-35b-a3b`):

```bash
pi --model vora/qwen4-35b-a3b
```

## Configuration

| Environment variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VORA_API_KEY` | Yes | — | Your `vora_sk_...` API key from [Vora Compute API keys](https://inference.voracompute.com/console/keys). |
| `VORA_BASE_URL` | No | `https://api.voracompute.com/v1` | Optional custom OpenAI-compatible base URL override. |
| `PI_OFFLINE` | No | — | Set to `1` to skip live `/v1/models` discovery and use the bundled catalog. |

## Models & Limits

| Model ID | Display Name | Precision | Context | Max Output | Reasoning Effort | Modalities |
| --- | --- | --- | --- | --- | --- | --- |
| `qwen4-35b-a3b` | Qwen4 35B-A3B | FP8 | 1,000,000 | 32,768 | `none`, `low`, `medium`, `high` | Text, Image |

- Up to 4 admitted concurrent requests per account (up to 2 concurrent long requests above 262,144 tokens).
- Vision supports up to 8 base64 JPEG, PNG, or WebP images (10 MiB decoded, 15 MiB max JSON request payload).
- See full [Models & limits](https://inference.voracompute.com/docs/models) and live [Status](https://inference.voracompute.com/status).

## License

MIT
