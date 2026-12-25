import type { Locale } from "@/content/i18n";
import { apiRequest } from "./client";
import type { Occasion } from "./types";

/** One theme, on or not, for the admin's preview link. Called from the browser, uncached. */
export async function getOccasionPreview(lang: Locale, token: string): Promise<Occasion> {
  return (await apiRequest<Occasion>(`occasions/preview/${encodeURIComponent(token)}/`, { lang, cache: "no-store" })).data!;
}
