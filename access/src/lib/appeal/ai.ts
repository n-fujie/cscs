import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { redact } from "./redact";
import { localAiConfig } from "@/lib/ai/local";

/**
 * Swappable AI adapter. The app works fully without it: templates are the source of truth,
 * and the AI may only polish wording. Providers:
 *   AI_PROVIDER=none       (default) no external call
 *   AI_PROVIDER=anthropic  Claude via the official SDK (ANTHROPIC_API_KEY; a paid contract)
 *   AI_PROVIDER=local      a model on this machine (LOCAL_AI_URL, LOCAL_AI_MODEL; loopback only, see lib/ai/local.ts)
 * Add a provider by implementing PolishProvider and registering it in providerFor().
 */

export type PolishOutcome =
  | { status: "polished"; text: string; masked: number }
  | { status: "unavailable" | "refused" | "failed"; masked: number };

interface PolishProvider {
  polish(text: string, lang: "ja" | "en"): Promise<{ status: "polished"; text: string } | { status: "refused" | "failed" }>;
}

const SYSTEM = `You edit draft letters that a tenant sends to a landlord, management company, rent-guarantee company or credit bureau.
Rules:
- Improve clarity and politeness only. Keep the same language as the draft.
- Keep every fact, date, reference and request exactly as written. Do not add facts, reasons, legal claims, legal citations, threats or deadlines.
- Do not give legal advice or predict outcomes.
- Keep bracketed placeholders such as [電話番号] and blank lines for handwritten details unchanged.
- Return only the letter text.`;

class AnthropicProvider implements PolishProvider {
  private client = new Anthropic();
  private model = process.env.AI_MODEL || "claude-opus-5-5";

  async polish(text: string, lang: "ja" | "en") {
    try {
      const response = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: SYSTEM,
        messages: [{ role: "user", content: `Language: ${lang}\n\n<draft>\n${text}\n</draft>` }],
      });
      if (response.stop_reason === "refusal") return { status: "refused" as const };
      const out = response.content
        .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      if (!out || response.stop_reason === "max_tokens") return { status: "failed" as const };
      return { status: "polished" as const, text: out };
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) console.error("[ai] authentication failed");
      else if (error instanceof Anthropic.RateLimitError) console.error("[ai] rate limited");
      else if (error instanceof Anthropic.APIError) console.error(`[ai] API error ${error.status}`);
      else console.error("[ai] request failed");
      return { status: "failed" as const };
    }
  }
}

class LocalProvider implements PolishProvider {
  constructor(private cfg: { url: string; model: string }) {}
  async polish(text: string, lang: "ja" | "en") {
    try {
      const res = await fetch(`${this.cfg.url}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: this.cfg.model, temperature: 0.2, stream: false,
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: `Language: ${lang}\n\n<draft>\n${text}\n</draft>` }] }),
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) return { status: "failed" as const };
      const out = ((await res.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content?.trim();
      return out ? { status: "polished" as const, text: out } : { status: "failed" as const };
    } catch {
      return { status: "failed" as const };
    }
  }
}

function providerFor(name: string | undefined): PolishProvider | null {
  if (name === "anthropic") return new AnthropicProvider();
  if (name === "local") { const cfg = localAiConfig(); return "error" in cfg ? null : new LocalProvider(cfg); }
  return null;
}

export function aiConfigured(): boolean {
  return providerFor(process.env.AI_PROVIDER) !== null;
}

export async function polishLetter(text: string, lang: "ja" | "en"): Promise<PolishOutcome> {
  const { text: safe, masked } = redact(text);
  const provider = providerFor(process.env.AI_PROVIDER);
  if (!provider) return { status: "unavailable", masked };
  const r = await provider.polish(safe, lang);
  if (r.status === "polished") return { status: "polished", text: r.text, masked };
  return { status: r.status, masked };
}
