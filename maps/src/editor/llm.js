// editor/llm.js — MULTI-PROVIDER LLM CLIENT (TODO rows 74, 76, 77, 78, 88): direct browser BYOK for Anthropic,
// OpenAI, and Google Gemini (keys saved only in browser localStorage, sent directly to the chosen vendor), PLUS
// automatic fallback to the optional local dev proxy (/api/llm, tools/llm-proxy.js) when env keys are configured.
// Live /models discovery filters out image/audio/utility models and keeps the single top model per active tier.
//
// A PROVIDER IS AN ENTRY IN `PROVIDERS` (row 88): its words and default models, and everything that differs between
// vendors — where a request goes and with which headers, how its body is built, how the answer is read, how its
// models are listed and curated. The browser's calls, the proxy and the tests all go through the entry: adding a
// vendor is adding an entry. No DOM in this file, so tools/llm-proxy.js and the tests (Node) import it too.

const STORE_KEY = "tnd-maps2:llm";

const OPENAI_SKIP = /(embedding|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|sora|live|search-preview|babbage|davinci|instruct|codex)/i;
const GEMINI_SKIP = /(image|imagen|veo|embedding|aqa|tts|live|audio|omni|robotics|nano[\s-]?banana|customtools|computer-use|vision-only|deep-research|decision|flash-lite)/i;
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";
const tier = word => ({ test: id => new RegExp("-" + word + "(?=$|-)", "i").test(id) });

// An entry:
//   word, defaultModel, models, keyPlaceholder — what the settings show before the live list is in
//   maxTokens(model)            the output ceiling this model takes (an older snapshot rejects a larger one with a 400)
//   endpoint(model)             where a generation request is POSTed
//   headers(apiKey, browser)    the headers that carry the key (`browser`: sent from a page, not from the proxy)
//   request({ model, system, prompt, cap })   the request body
//   extract(data)               → { text, finishReason, truncated, usage, refusal } from the answer
//   empty(out, usage)           what to say when the answer holds no text
//   listModels(get, apiKey, browser)   the vendor's raw /models payload; `get(url, headers)` → its JSON
//   curate(payload)             → [{ id, label }]: the one newest model of each tier
export const PROVIDERS = {
  anthropic: {
    word: "Anthropic (Claude)",
    defaultModel: "claude-sonnet-5-5",
    models: [
      { id: "claude-fable-5-2", label: "Claude Fable 5.2 (claude-fable-5-2)" },
      { id: "claude-opus-5-5", label: "Claude Opus 5.5 (claude-opus-5-5)" },
      { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (claude-sonnet-5-5)" }
    ],
    keyPlaceholder: "sk-ant-…",
    maxTokens: m => /^claude-(?:sonnet|opus|fable|haiku)-(?:4-[5-9]|[5-9])/i.test(m) ? 32768 : /^claude-3/i.test(m) ? 8192 : 16384,
    endpoint: () => "https://api.anthropic.com/v1/messages",
    headers: (apiKey, browser) => ({
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      ...(browser ? { "anthropic-dangerous-direct-browser-access": "true" } : {})
    }),
    request({ model, system, prompt, cap }) {
      const body = { model, max_tokens: cap, system, messages: [{ role: "user", content: prompt }] };
      // Claude 5 thinks by itself, and its current models (Fable 5.x, Opus 5.5, Sonnet 5.5) answer
      // `thinking: { type: "disabled" }` with a 400. So thinking is never set: low effort keeps it short, and the
      // output goes into the JSON ops. An older model knows no effort setting and gets none.
      if (/^claude-(?:sonnet|opus|fable|mythos|haiku)-[5-9]/i.test(model)) body.output_config = { effort: "low" };
      return body;
    },
    extract(data) {
      const text = (data && Array.isArray(data.content)
        ? data.content.filter(b => b && b.type === "text" && typeof b.text === "string").map(b => b.text).join("\n")
        : "").trim();
      const finishReason = (data && data.stop_reason) || null;
      const u = data && data.usage;
      const usage = u ? { input: u.input_tokens || 0, output: u.output_tokens || 0, thoughts: 0 } : null;
      // a request the model's safeguards declined (HTTP 200, stop_reason "refusal"): said as that, not as "empty"
      const why = data && data.stop_details;
      const refusal = finishReason === "refusal" ? ((why && (why.explanation || why.category)) || "no reason was given") : null;
      return { text, finishReason, truncated: finishReason === "max_tokens", usage, refusal };
    },
    empty: (out, usage) => out.truncated ? `Anthropic hit max_tokens before emitting text${usage}.` : "Anthropic returned an empty response.",
    listModels: (get, apiKey, browser) => get("https://api.anthropic.com/v1/models?limit=100", PROVIDERS.anthropic.headers(apiKey, browser)),
    curate(payload) {
      const list = Array.isArray(payload.data) ? payload.data : [];
      const candidates = list
        .filter(m => m && typeof m.id === "string" && m.id && m.lifecycle !== "retired" && !/haiku/i.test(m.id))
        .map(m => ({
          id: m.id,
          label: m.display_name && m.display_name !== m.id ? `${m.display_name} (${m.id})` : m.id,
          _created: m.created_at ? Date.parse(m.created_at) || 0 : 0
        }));
      return pickTopPerTier(candidates, [
        { test: id => /\bfable\b|-fable-/i.test(id) },
        { test: id => /\bopus\b|-opus-/i.test(id) },
        { test: id => /\bsonnet\b|-sonnet-/i.test(id) }
      ]);
    }
  },
  openai: {
    word: "OpenAI (GPT)",
    defaultModel: "gpt-6.2-sol",
    models: [
      { id: "gpt-6.2-astra", label: "GPT-6.2 Astra (gpt-6.2-astra)" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol (gpt-6.2-sol)" },
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra (gpt-6.1-terra)" },
      { id: "gpt-6.1-luna", label: "GPT-6.1 Luna (gpt-6.1-luna)" }
    ],
    keyPlaceholder: "sk-…",
    maxTokens: m => /^(?:gpt-[5-9]|o[1-9])/i.test(m) ? 32768 : 16384,
    endpoint: () => "https://api.openai.com/v1/chat/completions",
    headers: apiKey => ({ "Authorization": "Bearer " + apiKey }),
    request({ model, system, prompt, cap }) {
      const body = {
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt }
        ]
      };
      if (/^(gpt-[5-9]|o[1-9])/i.test(model)) {
        body.max_completion_tokens = cap;
        body.reasoning_effort = "low";   // keep reasoning compact so large multi-level JSON ops never starve
      } else {
        body.max_tokens = cap;
      }
      return body;
    },
    extract(data) {
      const choice = data && data.choices && data.choices[0];
      const text = (choice && choice.message && typeof choice.message.content === "string" ? choice.message.content : "").trim();
      const finishReason = (choice && choice.finish_reason) || null;
      const u = data && data.usage;
      const thoughts = (u && u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) || 0;
      const totalComp = (u && u.completion_tokens) || 0;
      const usage = u ? { input: u.prompt_tokens || 0, output: Math.max(0, totalComp - thoughts), thoughts } : null;
      return { text, finishReason, truncated: finishReason === "length", usage, refusal: null };
    },
    empty: (out, usage) => out.truncated ? `OpenAI hit the output token limit before emitting JSON${usage}.` : "OpenAI returned an empty response.",
    listModels: (get, apiKey) => get("https://api.openai.com/v1/models", PROVIDERS.openai.headers(apiKey)),
    curate(payload) {
      const list = Array.isArray(payload.data) ? payload.data : [];
      const candidates = list
        .filter(m => m && typeof m.id === "string" && /^(gpt-|o[1-9]|chatgpt-)/i.test(m.id) && !OPENAI_SKIP.test(m.id))
        .map(m => ({ id: m.id, label: m.id, _created: m.created || 0 }));
      return pickTopPerTier(candidates, [tier("astra"), tier("sol"), tier("terra"), tier("luna")]);
    }
  },
  gemini: {
    word: "Google (Gemini)",
    defaultModel: "gemini-4-neon",
    models: [
      { id: "gemini-4-carbon", label: "Gemini 4 Carbon (gemini-4-carbon)" },
      { id: "gemini-4-neon", label: "Gemini 4 Neon (gemini-4-neon)" },
      { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (gemini-4-hydrogen)" },
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (gemini-3.8-flash)" }
    ],
    keyPlaceholder: "AIza…",
    maxTokens: m => /^gemini-(?:2\.5|[3-9]|\d{2})/i.test(m) ? 32768 : 16384,
    endpoint: model => `${GEMINI_API}/${encodeURIComponent(model)}:generateContent`,
    headers: apiKey => ({ "x-goog-api-key": apiKey }),
    request({ model, system, prompt, cap }) {
      const thinking = geminiThinkingConfig(model);
      return {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: cap,
          responseMimeType: "application/json",
          ...(thinking ? { thinkingConfig: thinking } : {})
        }
      };
    },
    extract(data) {
      const cand = data && data.candidates && data.candidates[0];
      const parts = cand && cand.content && cand.content.parts;
      // Skip `thought: true` reasoning parts so internal thinking never leaks stray braces into JSON output
      const text = (Array.isArray(parts)
        ? parts.filter(p => p && !p.thought && typeof p.text === "string").map(p => p.text).join("\n")
        : "").trim();
      const finishReason = (cand && cand.finishReason) || null;
      const u = data && data.usageMetadata;
      const usage = u ? { input: u.promptTokenCount || 0, output: u.candidatesTokenCount || 0, thoughts: u.thoughtsTokenCount || 0 } : null;
      return { text, finishReason, truncated: finishReason === "MAX_TOKENS", usage, refusal: null };
    },
    empty: (out, usage) => out.truncated ? `Gemini spent its output budget thinking before writing JSON${usage}. Try a simpler request or switch to a faster model.` : "Gemini returned an empty response.",
    // every page of /v1beta/models, so a newer model on a later page is never missed
    async listModels(get, apiKey) {
      const all = [];
      let pageToken = null;
      for (let page = 0; page < 5; page++) {
        const data = await get(GEMINI_API + "?pageSize=200" + (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""), PROVIDERS.gemini.headers(apiKey));
        if (data && Array.isArray(data.models)) all.push(...data.models);
        pageToken = data && data.nextPageToken;
        if (!pageToken) break;
      }
      return { models: all };
    },
    curate(payload) {
      const list = Array.isArray(payload.models) ? payload.models : [];
      const candidates = list
        .filter(m => {
          if (!m || typeof m.name !== "string") return false;
          const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (methods.length && !methods.includes("generateContent")) return false;
          const id = m.name.replace(/^models\//, "");
          const disp = typeof m.displayName === "string" ? m.displayName : "";
          if (!/^gemini-/i.test(id)) return false;
          if (/-latest$/i.test(id)) return false;
          return !GEMINI_SKIP.test(id) && !GEMINI_SKIP.test(disp);
        })
        .map(m => {
          const id = m.name.replace(/^models\//, "");
          const disp = typeof m.displayName === "string" && m.displayName.trim() ? m.displayName.trim() : "";
          return { id, label: disp && disp !== id ? `${disp} (${id})` : id, _created: 0 };
        });
      const hasGen4 = candidates.some(m => /^gemini-4(?=$|-)/i.test(m.id));
      // Carbon, Neon, Hydrogen, Flash — and Pro only while there is no Gemini 4
      return pickTopPerTier(candidates, [tier("carbon"), tier("neon"), tier("hydrogen"), ...(!hasGen4 ? [tier("pro")] : []), tier("flash")]);
    }
  }
};

const providerOf = provider => {
  if (!Object.hasOwn(PROVIDERS, provider)) throw new Error("Unknown AI provider: " + provider);
  return PROVIDERS[provider];
};

export function loadLlmConfig() {
  const base = { provider: "anthropic", models: {}, keys: {} };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      if (Object.hasOwn(PROVIDERS, parsed.provider)) base.provider = parsed.provider;
      if (parsed.models && typeof parsed.models === "object") base.models = { ...parsed.models };
      if (parsed.keys && typeof parsed.keys === "object") base.keys = { ...parsed.keys };
    }
  } catch { /* private browsing or invalid storage */ }
  return base;
}

export function saveLlmConfig(cfg) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

export function modelFor(cfg, provider = cfg.provider) {
  return (cfg.models && cfg.models[provider]) || PROVIDERS[provider].defaultModel;
}

export function keyFor(cfg, provider = cfg.provider) {
  return ((cfg.keys && cfg.keys[provider]) || "").trim();
}

// Extract comparable version tuple [major, minor, isCanonicalAlias, isStable] from a model ID so we can pick the
// single newest stable model in each tier (preferring clean aliases like `claude-sonnet-5-5` over dated snapshots).
function versionScore(id) {
  const clean = id.replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, "");   // a snapshot's date, Anthropic's way (-20250805) or OpenAI's (-2025-08-07)
  const isDated = clean !== id ? 0 : 1;
  const isStable = /(preview|exp|beta|alpha|latest)/i.test(clean) ? 0 : 1;
  // Match version numbers like 5-5, 6.2, 3.8, or standalone 4
  const m = clean.match(/(?:^|[-.])(\d+)(?:[.-](\d+))?(?=$|[-.])/);
  const major = m ? Number(m[1]) : 0;
  const minor = m && m[2] !== undefined ? Number(m[2]) : 0;
  return [major, minor, isStable, isDated];
}

function compareRank(a, b) {
  const sa = versionScore(a.id), sb = versionScore(b.id);
  for (let i = 0; i < sa.length; i++) if (sb[i] !== sa[i]) return sb[i] - sa[i];
  return (b._created || 0) - (a._created || 0) || a.id.localeCompare(b.id);
}

// Pick the single top model for each named tier in `tiers` order, falling back to sorted candidates if none match.
function pickTopPerTier(candidates, tiers) {
  const picked = [];
  for (const { test } of tiers) {
    const matches = candidates.filter(m => test(m.id)).sort(compareRank);
    if (matches.length) picked.push({ id: matches[0].id, label: matches[0].label });
  }
  if (picked.length) return picked;
  return candidates.sort(compareRank).slice(0, 8).map(({ id, label }) => ({ id, label }));
}

// A vendor's /models JSON payload → a crisp, curated [{ id, label }] list (the entry's `curate`).
export function parseProviderModels(provider, payload) {
  if (!payload || typeof payload !== "object" || !Object.hasOwn(PROVIDERS, provider)) return [];
  return PROVIDERS[provider].curate(payload);
}

// Probe the optional local dev proxy (tools/serve.js). On static hosting this returns all false gracefully.
export async function probeLocalProxy() {
  const none = Object.fromEntries(Object.keys(PROVIDERS).map(p => [p, false]));
  try {
    const res = await fetch("/api/llm-status", { cache: "no-store" });
    if (!res.ok) return none;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return none;
    const data = await res.json();
    const p = data && data.providers;
    return p ? Object.fromEntries(Object.keys(PROVIDERS).map(k => [k, !!p[k]])) : none;
  } catch { return none; }
}

// What a vendor (or the proxy) said went wrong, out of whichever shape it answered in.
function errorDetail(status, data, fallback) {
  return (data && ((data.error && (data.error.message || (typeof data.error === "string" ? data.error : ""))) || data.message)) || fallback || ("HTTP " + status);
}

// Ask for JSON; an answer that is not ok is thrown, with the vendor's reason: `message` for a person, and `status`
// and `detail` for the proxy to pass on. `fetchFn` is given so the proxy and the tests bring their own.
export async function askJson(fetchFn, url, init) {
  const res = await fetchFn(url, init);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = errorDetail(res.status, data, res.statusText);
    throw Object.assign(new Error(`LLM error (${res.status}): ${detail}`), { status: res.status, detail });
  }
  return data;
}

// The vendor's raw /models payload, asked with `apiKey` through `fetchFn` (the browser's, or the proxy's).
export function listProviderModels(provider, apiKey, { fetchFn = fetch, browser = false } = {}) {
  return providerOf(provider).listModels((url, headers) => askJson(fetchFn, url, { headers }), apiKey, browser);
}

// One generation request to the vendor, asked with `apiKey` through `fetchFn` → the entry's `extract` of the answer.
export async function askProvider(provider, { model, apiKey, system, prompt, maxTokens, signal }, { fetchFn = fetch, browser = false } = {}) {
  const entry = providerOf(provider);
  const data = await askJson(fetchFn, entry.endpoint(model), {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", ...entry.headers(apiKey, browser) },
    body: JSON.stringify(buildProviderRequest(provider, { model, system, prompt, maxTokens }))
  });
  return entry.extract(data);
}

// Fetch the currently available models directly from the chosen provider (or via the local proxy if env key is active).
export async function fetchProviderModels({ provider, apiKey, useProxy = false }) {
  const entry = providerOf(provider);
  const key = (apiKey || "").trim();
  let payload, source;
  if (key) {
    source = "live";
    payload = await listProviderModels(provider, key, { browser: true });
  } else if (useProxy) {
    source = "proxy";
    const data = await askJson(fetch, `/api/llm-models?provider=${encodeURIComponent(provider)}`, { cache: "no-store" });
    payload = data && data.payload ? data.payload : data;
  } else {
    return { models: entry.models, source: "fallback" };
  }
  const models = parseProviderModels(provider, payload);
  if (!models.length) throw new Error(`No compatible text models returned by ${entry.word}.`);
  return { models, source };
}

// Model-aware output ceiling (row 85): modern thinking models (Gemini 2.5/3/4, Claude 4.5/5+, GPT-5/6+/o-series)
// support >=32k output tokens; older snapshots stay at 16k / 8k so vendors never reject max_tokens with HTTP 400.
export function maxTokensFor(provider, model = "") {
  return Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider].maxTokens(String(model || "").trim()) : 16384;
}

// Gemini thinking guard (row 85): Gemini 3/4 and 2.5 bill internal thoughts against maxOutputTokens.
// Without a cap, multi-level map prompts spend the entire budget thinking and emit zero JSON.
// Note: Gemini 3/4 takes thinkingLevel ("low" — never "minimal", which 400s); Gemini 2.5 takes thinkingBudget.
export function geminiThinkingConfig(model = "") {
  const m = String(model || "").trim();
  if (/^gemini-(?:[3-9]|\d{2})/i.test(m)) return { thinkingLevel: "low" };
  if (/^gemini-2\.5/i.test(m)) return { thinkingBudget: 1024 };
  return null;
}

// Pure vendor request body builder (shared by browser BYOK, the proxy, and unit tests): the entry's `request`.
export function buildProviderRequest(provider, { model, system, prompt, maxTokens }) {
  return providerOf(provider).request({ model, system, prompt, cap: maxTokens || maxTokensFor(provider, model) });
}

// Pure response extractor (exported for unit tests): skips thinking/thought parts, detects token-limit truncation,
// and reports token usage ({ input, output, thoughts }) when supplied by the vendor. The entry's `extract`.
export function extractProviderText(provider, data) {
  if (!Object.hasOwn(PROVIDERS, provider)) return { text: "", finishReason: null, truncated: false, usage: null, refusal: null };
  return PROVIDERS[provider].extract(data);
}

function usageNote(u) {
  if (!u) return "";
  const parts = [];
  if (u.thoughts) parts.push(`${u.thoughts.toLocaleString()} thought`);
  parts.push(`${u.output.toLocaleString()} output`);
  return ` (${parts.join(" / ")} tokens)`;
}

// An answer that is no answer — declined, or without text — is thrown, with the reason. → the answer otherwise.
function answered(out, word, empty) {
  if (out.refusal) throw new Error(`${word} declined this request: ${out.refusal}`);
  if (typeof out.text !== "string" || !out.text.trim()) throw new Error(empty(out, usageNote(out.usage)));
  return out;
}

async function callLocalProxy({ provider, model, system, prompt, maxTokens, signal }) {
  const data = await askJson(fetch, "/api/llm", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, model, system, prompt, maxTokens })
  });
  const out = { text: "", truncated: false, finishReason: null, usage: null, refusal: null, ...(data && typeof data === "object" ? data : {}) };
  answered(out, "The model", (o, usage) => o.truncated ? `Model hit output token limit before emitting JSON${usage}.` : "Local proxy returned an empty response.");
  return { ...out, text: out.text.trim(), truncated: !!out.truncated };
}

export async function callLlm({ provider, model, apiKey, useProxy = false, system, prompt, maxTokens, signal }) {
  const entry = providerOf(provider);
  const chosenModel = (model || entry.defaultModel).trim();
  const cap = maxTokens || maxTokensFor(provider, chosenModel);
  if (apiKey && apiKey.trim()) {
    const out = await askProvider(provider, { model: chosenModel, apiKey: apiKey.trim(), system, prompt, maxTokens: cap, signal }, { browser: true });
    return answered(out, entry.word.replace(/ \(.*\)$/, ""), entry.empty);
  }
  if (useProxy) {
    return callLocalProxy({ provider, model: chosenModel, system, prompt, maxTokens: cap, signal });
  }
  throw new Error(`No API key configured for ${entry.word}. Open AI Settings to paste your key (or set an env key for tools/serve.js).`);
}

// ── NANO BANANA 3 IMAGE GENERATION (TODO row 79) ──
export const IMAGE_MODELS = [
  { id: "gemini-nano-banana-3", label: "Nano Banana 3 (gemini-nano-banana-3)" },
  { id: "gemini-3-pro-image", label: "Nano Banana Pro (gemini-3-pro-image)" },
  { id: "gemini-3.1-flash-image", label: "Nano Banana 2 (gemini-3.1-flash-image)" }
];

// Extract the generated base64 image + optional caption from a Gemini generateContent response (pure, unit-tested).
export function extractImagePart(data) {
  const cand = data && data.candidates && data.candidates[0];
  const parts = cand && cand.content && cand.content.parts;
  if (!Array.isArray(parts)) return { mimeType: null, data: null, caption: "" };
  let mimeType = null, imgData = null;
  const captions = [];
  for (const p of parts) {
    if (!p || p.thought) continue;
    const inl = p.inlineData || p.inline_data;
    if (inl && typeof inl.data === "string" && inl.data.length && !imgData) {
      mimeType = inl.mimeType || inl.mime_type || "image/png";
      imgData = inl.data;
    } else if (typeof p.text === "string" && p.text.trim()) {
      captions.push(p.text.trim());
    }
  }
  return { mimeType, data: imgData, caption: captions.join("\n") };
}

// Where an image request goes, and its body: shared by the browser's direct call and the proxy.
export const imageEndpoint = model => PROVIDERS.gemini.endpoint(model);
export function imageRequestBody({ prompt, referencePngBase64 = null, aspectRatio = "16:9" }) {
  const parts = [{ text: prompt }];
  if (referencePngBase64) parts.push({ inlineData: { mimeType: "image/png", data: referencePngBase64 } });
  return { contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio } } };
}

export async function callNanoBanana({
  model = "gemini-nano-banana-3",
  apiKey,
  useProxy = false,
  prompt,
  referencePngBase64 = null,
  aspectRatio = "16:9"
}) {
  const chosenModel = (model || "gemini-nano-banana-3").trim();
  const key = (apiKey || "").trim();
  if (key) {
    let data;
    try {
      data = await askJson(fetch, imageEndpoint(chosenModel), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...PROVIDERS.gemini.headers(key) },
        body: JSON.stringify(imageRequestBody({ prompt, referencePngBase64, aspectRatio }))
      });
    } catch (e) {
      if (e.status === 404 && chosenModel === "gemini-nano-banana-3") {
        throw new Error(e.message + " — If your Gemini key does not yet have gemini-nano-banana-3 enabled, pick Nano Banana Pro or Nano Banana 2 in the Model dropdown above.");
      }
      throw e;
    }
    const out = extractImagePart(data);
    if (!out.data) throw new Error(out.caption || `${chosenModel} returned no image.`);
    return out;
  }
  if (useProxy) {
    const data = await askJson(fetch, "/api/llm-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: chosenModel, prompt, referencePngBase64, aspectRatio })
    });
    if (!data || !data.data) throw new Error("Local proxy returned no image.");
    return { mimeType: data.mimeType || "image/png", data: data.data, caption: data.caption || "" };
  }
  throw new Error("No Google Gemini API key configured. Paste your Gemini API key above (shared with AI Assistant) or set GEMINI_API_KEY in tools/serve.js.");
}
