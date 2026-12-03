/**
 * Masks personal data before any text leaves the server for an AI provider.
 * Conservative by design: it would rather mask a harmless number than leak a real one.
 */
const RULES: [RegExp, string][] = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[メール]"],
  [/〒?\s?\d{3}[-－ー]?\d{4}(?!\d)/g, "[郵便番号]"],
  [/(?:\+81[-\s]?|0)\d{1,4}[-－ー\s]?\d{1,4}[-－ー\s]?\d{3,4}(?!\d)/g, "[電話番号]"],
  [/\d{4}[-\s]?\d{4}[-\s]?\d{4}(?:[-\s]?\d{1,4})?/g, "[番号]"],
  [/\d{6,}/g, "[番号]"],
];

export function redact(text: string): { text: string; masked: number } {
  let masked = 0;
  let out = text;
  for (const [re, label] of RULES) {
    out = out.replace(re, () => {
      masked++;
      return label;
    });
  }
  return { text: out, masked };
}
