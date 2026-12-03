/* Browser-side: the QR page's one request. The answer says where to send the visitor
   (Site settings → "after the QR page, open"); it is never taken from the page's URL. */

import type { Locale } from "@/content/i18n";
import { apiRequest } from "./client";

export async function submitLead(lang: Locale, payload: { phone: string; source: string; website: string }) {
  const res = await apiRequest<{ redirect: string }>("leads/", { method: "POST", lang, body: payload, cache: "no-store" });
  return res.data?.redirect || "/customers";
}
