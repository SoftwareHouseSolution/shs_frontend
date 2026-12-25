"use client";

/* Everything an occasion theme adds to the page, loaded only while one is on:

   - the hanging decoration, under the menu bar and behind its panels;
   - OccasionStage, the moving part, inside the page's top picture;
   - OccasionCard, the greeting and the visitor's own off switch.

   The first two are drawn into elements other components own (the bar, the hero), through
   portals: those components stay unaware of occasions, and the decorations scroll, layer
   and mirror with them for free. */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { artOf } from "@/content/occasions";
import { DIR, type Locale } from "@/content/i18n";
import type { Occasion } from "@/lib/api/types";
import { OccasionCard } from "./OccasionCard";
import { OccasionStage } from "./OccasionStage";

type Props = {
  occasion: Occasion;
  lang: Locale;
  off: boolean;
  onOff: (off: boolean) => void;
  /** Present only in the admin's preview. */
  onEndPreview?: () => void;
};

export function OccasionLayer({ occasion, lang, off, onOff, onEndPreview }: Props) {
  const pathname = usePathname();
  const [bar, setBar] = useState<Element | null>(null);
  const [top, setTop] = useState<Element | null>(null);
  const art = artOf(occasion);

  // The bar outlives navigations; the top picture is a new element on every page.
  useEffect(() => {
    setBar(document.querySelector(".swh-nav"));
    setTop(document.querySelector("[data-nav-hero]"));
  }, [pathname]);

  return (
    <>
      {!off && bar && occasion.showStrip
        ? createPortal(
            <div className="swh-occ-strip" aria-hidden="true" style={{ backgroundImage: `url("${occasion.stripImage ?? art.strip}")` }}>
              {/* Two sets of bulbs that brighten in turn; an uploaded strip has none. */}
              {occasion.stripImage ? null : art.glow.map((src) => <i key={src} style={{ backgroundImage: `url("${src}")` }} />)}
            </div>,
            bar,
          )
        : null}
      {!off && top?.isConnected
        ? createPortal(<OccasionStage key={pathname} occasion={occasion} rtl={DIR[lang] === "rtl"} compact={!top.classList.contains("hero-carousel")} />, top)
        : null}
      <OccasionCard occasion={occasion} lang={lang} off={off} onOff={onOff} onEndPreview={onEndPreview} />
    </>
  );
}
