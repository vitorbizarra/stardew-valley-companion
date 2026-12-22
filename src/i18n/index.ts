/**
 * Translations, keyed by the English text. English is the source: a text that
 * has no translation is shown as it is.
 */
import { CONTENT_PT } from "./content.pt-BR.ts";
import { UI_PT } from "./ui.pt-BR.ts";

export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "pt-BR", label: "Português (Brasil)" },
] as const;
export type Language = (typeof LANGUAGES)[number]["value"];

/** Interface texts. Being a key of the dictionary, none can go untranslated. */
export type Message = keyof typeof UI_PT;
type Vars = Record<string, string | number>;

const DICTIONARIES: Record<Language, Record<string, string>> = {
  // Only for keys that carry a note to tell two meanings apart.
  en: { "Fish (plural)": "Fish" },
  "pt-BR": { ...CONTENT_PT, ...UI_PT },
};

/** `{name}` in a text is replaced by `vars.name`. */
export function translate(language: Language, text: string, vars: Vars = {}): string {
  const dictionary = DICTIONARIES[language];
  const found = Object.hasOwn(dictionary, text) ? dictionary[text]! : text;
  return found.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

let current: Language = "en";

/** Set by the store while rendering, before anything below it asks for a text. */
export function setLanguage(language: Language): void {
  current = language;
}
export const currentLanguage = (): Language => current;

/** An interface text in the player's language. */
export const t = (message: Message, vars?: Vars): string => translate(current, message, vars);
/** A text that comes from data, such as a room's name. */
export const tData = (text: string, vars?: Vars): string => translate(current, text, vars);

/** A price. `decimals` is for averages. */
export function gold(amount: number, language: Language = current, decimals = 0): string {
  const text = amount.toFixed(decimals);
  return translate(language, "{amount}g", { amount: language === "en" ? text : text.replace(".", ",") });
}

/** Lower case without accents, for comparing what the player types. */
export const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
