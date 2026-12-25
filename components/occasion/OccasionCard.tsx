"use client";

/* The greeting card, and the small button it waits behind.

   It opens by itself once per browser for each occasion, on the home page only — someone
   who scanned the QR code or is writing a review came to do one thing. It never takes
   focus and never covers the page: it is a corner card, not a dialog.

   The button takes the card's place once it is closed and stays for as long as the theme is
   on, because it is also the way to turn the decorations off and back on (WCAG 2.2.2:
   moving content needs an off switch). */

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { PillButton } from "@/components/ds/PillButton";
import { href as localeHref, pathWithoutLocale, type Locale } from "@/content/i18n";
import { artOf, SEEN_STORAGE_KEY } from "@/content/occasions";
import { UI } from "@/content/ui";
import type { Occasion } from "@/lib/api/types";

/** After the page has settled and the preloader has gone. */
const OPEN_AFTER_MS = 1800;
/** On a phone the card is as wide as the picture and would hide the characters, so they walk
    in and say their greeting first. */
const OPEN_AFTER_GREETING_MS = 9000;

const ICONS = {
  tree: "M12 2.5 7.5 9H10l-4 5.500h3L4.500 19.500h15L15 14.500h3L14 9h2.500zM12 19.500v2.500",
  crescent: "M19.500 14.800A8.300 8.300 0 1 1 10.200 3.500a6.700 6.700 0 0 0 9.300 11.300ZM17 4l.8 1.900 1.900.8-1.900.8L17 9.400l-.8-1.900-1.900-.8 1.900-.8z",
  sparkle: "M10.500 3.500 12.400 9.100 18 11l-5.600 1.900-1.900 5.600-1.900-5.600L3 11l5.600-1.900zM18.500 15.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z",
};

type Props = { occasion: Occasion; lang: Locale; off: boolean; onOff: (off: boolean) => void; onEndPreview?: () => void };

export function OccasionCard({ occasion, lang, off, onOff, onEndPreview }: Props) {
  const ui = UI[lang];
  const art = artOf(occasion);
  const pathname = usePathname();
  const home = pathWithoutLocale(pathname).replace(/\/$/, "") === "";
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const isPreview = Boolean(onEndPreview);

  useEffect(() => {
    if (!home || off || !occasion.showCard) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(SEEN_STORAGE_KEY);
    } catch {}
    if (seen === occasion.key && !isPreview) return;
    const greetFirst = occasion.showCharacters && artOf(occasion).walkers.length > 0 && window.matchMedia("(max-width: 799px)").matches;
    const timer = window.setTimeout(() => {
      setOpen(true);
      try {
        if (!isPreview) localStorage.setItem(SEEN_STORAGE_KEY, occasion.key);
      } catch {}
    }, greetFirst ? OPEN_AFTER_GREETING_MS : OPEN_AFTER_MS);
    return () => window.clearTimeout(timer);
    // Once per page: turning the decorations back on must not reopen the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, occasion, isPreview]);

  /* The card and the button swap places, so focus follows — but only when it was on the one
     that is going away. A card that opens by itself never takes it. flushSync: the arriving
     one is inert until React has committed. */
  const swap = (next: boolean) => {
    const leaving = next ? buttonRef.current : cardRef.current;
    const move = leaving?.contains(document.activeElement);
    flushSync(() => setOpen(next));
    if (move) (next ? closeRef : buttonRef).current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      swap(false);
    }
  };

  const picture = occasion.cardImage;
  const greeting = occasion.greeting || ui.occasionDecorations;

  return (
    <div className="swh-occ" onKeyDown={onKeyDown}>
      <div ref={cardRef} id={id} className="swh-occ-card" role="region" aria-label={greeting} inert={!open}>
        <div className="swh-occ-card__top" data-scene={picture || art.scene ? "" : undefined}>
          {/* Fetched when the card first opens, not with the page. */}
          {open && picture ? <img src={picture} alt="" /> : null}
          {open && !picture && art.scene ? (
            <>
              <img className="swh-theme-light" src={art.scene.day} alt="" loading="lazy" />
              <img className="swh-theme-dark" src={art.scene.night} alt="" loading="lazy" />
            </>
          ) : null}
        </div>
        <button ref={closeRef} type="button" className="swh-occ-card__close" onClick={() => swap(false)} aria-label={ui.occasionClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <div className="swh-occ-card__body">
          <p className="swh-occ-card__greeting">{greeting}</p>
          {occasion.message ? <p className="swh-occ-card__message">{occasion.message}</p> : null}
          {occasion.button ? (
            <PillButton variant="primary" arrow href={localeHref(lang, occasion.button.url)}>
              {occasion.button.label}
            </PillButton>
          ) : null}
          <button type="button" role="switch" aria-checked={!off} className="swh-occ-card__switch" onClick={() => onOff(!off)}>
            <span>{ui.occasionDecorations}</span>
            <i aria-hidden="true" />
          </button>
          {onEndPreview ? (
            <button type="button" className="swh-occ-card__end" onClick={onEndPreview}>
              {ui.occasionEndPreview}
            </button>
          ) : null}
        </div>
      </div>
      <button
        ref={buttonRef}
        type="button"
        className="swh-occ-button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${greeting} — ${ui.occasionOpen}`}
        inert={open}
        onClick={() => swap(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={ICONS[art.icon]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {isPreview ? <span>{ui.occasionPreview}</span> : null}
      </button>
    </div>
  );
}
