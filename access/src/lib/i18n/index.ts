import { ja } from "./ja";
import { en } from "./en";

export const LANGS = ["ja", "en"] as const;
export type Lang = (typeof LANGS)[number];
export type Dict = typeof ja;

export function isLang(v: string): v is Lang {
  return (LANGS as readonly string[]).includes(v);
}

export function dict(lang: Lang): Dict {
  return lang === "en" ? en : ja;
}

export function otherLang(lang: Lang): Lang {
  return lang === "ja" ? "en" : "ja";
}
