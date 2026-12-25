"use client";

/* Decides which occasion theme is on, colours the page, and loads the decorations.

   Rendered by the [lang] layout on every page, but the decorations themselves are a separate
   bundle fetched only when there is one to show — a visitor on an ordinary day downloads
   none of it. The layout's inline script has already painted the colours; this keeps them
   right afterwards: at the moment a theme starts or ends in an open tab, when the visitor
   turns it off, and in the admin's preview. */

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { currentOccasion, OFF_STORAGE_KEY, occasionVariables, PREVIEW_PARAM, PREVIEW_STORAGE_KEY, TINT_ATTRIBUTE } from "@/content/occasions";
import type { Locale } from "@/content/i18n";
import { getOccasionPreview } from "@/lib/api/occasions";
import type { Occasion } from "@/lib/api/types";

const OccasionLayer = dynamic(() => import("./OccasionLayer").then((m) => m.OccasionLayer), { ssr: false });

/** setTimeout cannot hold more than ~24.8 days; a longer wait is simply taken in steps. */
const LONGEST_WAIT = 2 ** 31 - 1;

function paint(occasion: Occasion | null) {
  const root = document.documentElement;
  if (occasion?.tintSite) {
    for (const [name, value] of Object.entries(occasionVariables(occasion))) root.style.setProperty(name, value);
    root.setAttribute(TINT_ATTRIBUTE, "");
  } else {
    root.removeAttribute(TINT_ATTRIBUTE);
  }
}

const read = (store: () => Storage, key: string) => {
  try {
    return store().getItem(key);
  } catch {
    return null; // storage blocked: the theme simply shows
  }
};
const write = (store: () => Storage, key: string, value: string | null) => {
  try {
    if (value === null) store().removeItem(key);
    else store().setItem(key, value);
  } catch {}
};

export function OccasionMount({ occasions, lang }: { occasions: Occasion[]; lang: Locale }) {
  /* Null until mounted: the server cannot know the visitor's clock or choice. */
  const [now, setNow] = useState<number | null>(null);
  const [offKey, setOffKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<Occasion | null>(null);

  const occasion = preview ?? (now === null ? null : currentOccasion(occasions, now));
  const off = occasion !== null && offKey === occasion.key;

  useLayoutEffect(() => {
    setNow(Date.now());
    setOffKey(read(() => localStorage, OFF_STORAGE_KEY));
  }, []);

  /* Look again at the next start or end, and when a sleeping tab wakes up. */
  useEffect(() => {
    if (now === null) return;
    const tick = () => setNow(Date.now());
    const edges = occasions.flatMap((o) => [o.startsAt, o.endsAt]).flatMap((iso) => (iso ? [Date.parse(iso)] : []));
    const next = Math.min(...edges.filter((t) => t > now));
    const timer = Number.isFinite(next) ? window.setTimeout(tick, Math.min(next - now + 50, LONGEST_WAIT)) : undefined;
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [now, occasions]);

  /* The admin's preview link: /ar?occasion=<token>. A dead link shows the site as it is. */
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get(PREVIEW_PARAM);
    if (fromLink) write(() => sessionStorage, PREVIEW_STORAGE_KEY, fromLink);
    const token = fromLink ?? read(() => sessionStorage, PREVIEW_STORAGE_KEY);
    if (!token) return;
    let live = true;
    getOccasionPreview(lang, token)
      .then((o) => live && setPreview(o))
      .catch(() => write(() => sessionStorage, PREVIEW_STORAGE_KEY, null));
    return () => {
      live = false;
    };
  }, [lang]);

  /* Layout effect, so a change is on screen in the same frame. The colours are left alone
     until the clock has been read: the inline script has already set them. */
  useLayoutEffect(() => {
    if (now === null) return;
    paint(off ? null : occasion);
  }, [now, off, occasion]);
  // Pages outside this layout (the E-Jewelry install page) keep their own colours.
  useLayoutEffect(() => () => paint(null), []);

  const setOff = useCallback(
    (value: boolean) => {
      const key = value && occasion ? occasion.key : null;
      setOffKey(key);
      write(() => localStorage, OFF_STORAGE_KEY, key);
    },
    [occasion],
  );
  const endPreview = useCallback(() => {
    write(() => sessionStorage, PREVIEW_STORAGE_KEY, null);
    const url = new URL(window.location.href);
    url.searchParams.delete(PREVIEW_PARAM);
    window.history.replaceState(window.history.state, "", url);
    setPreview(null);
  }, []);

  if (!occasion) return null;
  return (
    <OccasionLayer key={occasion.key} occasion={occasion} lang={lang} off={off} onOff={setOff} onEndPreview={preview ? endPreview : undefined} />
  );
}
