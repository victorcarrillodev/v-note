// Casos de uso del asistente (spec 015, RF-25): prompts puros y llamadas al proveedor (puerto), sin plataforma.
import { appError, err, ok, type Result } from "@vnote/shared";
import type { AiProvider } from "../ports/AiProvider";

export type AssistantLang = "es" | "en";
export type CardSuggestion = { front: string; back: string };

// shortcut: se recorta el texto a 12 000 caracteres para no exceder el contexto de modelos locales pequeños; si hace falta, resumir por partes.
const MAX_INPUT = 12_000;
const clip = (s: string) => (s.length > MAX_INPUT ? s.slice(0, MAX_INPUT) : s);

export function summaryPrompt(text: string, lang: AssistantLang): string {
  return lang === "en"
    ? `Summarize the following study notes in English in at most 5 short bullet points. Reply with the bullets only.\n\n---\n${clip(text)}`
    : `Resume en español los siguientes apuntes de estudio en un máximo de 5 viñetas breves. Responde solo con las viñetas.\n\n---\n${clip(text)}`;
}

export function cardsPrompt(text: string, lang: AssistantLang): string {
  return lang === "en"
    ? `Create up to 10 review flashcards in English from the following notes. Write one card per line with the format: question :: answer. Reply with the cards only.\n\n---\n${clip(text)}`
    : `Crea hasta 10 tarjetas de repaso en español a partir de los siguientes apuntes. Escribe una tarjeta por renglón con el formato: pregunta :: respuesta. Responde solo con las tarjetas.\n\n---\n${clip(text)}`;
}

export function explainCodePrompt(code: string, language: string, lang: AssistantLang): string {
  const fence = "```";
  return lang === "en"
    ? `Explain step by step, in English and for a student, what the following ${language} code does. Be brief.\n\n${fence}${language}\n${clip(code)}\n${fence}`
    : `Explica paso a paso, en español y para un estudiante, qué hace el siguiente código ${language}. Sé breve.\n\n${fence}${language}\n${clip(code)}\n${fence}`;
}

/** Tarjetas de la respuesta: un renglón «pregunta :: respuesta» cada una (se toleran viñetas y numeración). */
export function parseCards(reply: string): CardSuggestion[] {
  return reply.split(/\r?\n/).flatMap((line) => {
    const l = line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "");
    const i = l.indexOf("::");
    if (i < 1) return [];
    const front = l.slice(0, i).trim(), back = l.slice(i + 2).trim();
    return front && back ? [{ front, back }] : [];
  });
}

const empty = () => err(appError("INVALID", "No hay texto para el asistente", { reason: "empty" }));

async function ask(ai: AiProvider, prompt: string, signal?: AbortSignal): Promise<Result<string>> {
  const r = await ai.complete(prompt, signal);
  return r.ok ? ok(r.value.trim()) : r;
}

export async function summarize(ai: AiProvider, text: string, lang: AssistantLang, signal?: AbortSignal): Promise<Result<string>> {
  return text.trim() === "" ? empty() : ask(ai, summaryPrompt(text, lang), signal);
}

export async function cards(ai: AiProvider, text: string, lang: AssistantLang, signal?: AbortSignal): Promise<Result<CardSuggestion[]>> {
  if (text.trim() === "") return empty();
  const r = await ask(ai, cardsPrompt(text, lang), signal);
  return r.ok ? ok(parseCards(r.value)) : r;
}

export async function explainCode(ai: AiProvider, code: string, language: string, lang: AssistantLang, signal?: AbortSignal): Promise<Result<string>> {
  return code.trim() === "" ? empty() : ask(ai, explainCodePrompt(code, language, lang), signal);
}
