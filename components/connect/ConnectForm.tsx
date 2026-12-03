"use client";

/* The QR page's form: one phone field, one button.

   The number is checked here only loosely (enough digits); the API normalises it (Arabic
   digits, 010…, +20…, 0020…) and is the judge. Whatever the API says next is where the
   visitor goes, so a visitor is never stuck on this page: a network failure or a busy
   server sends them on anyway (to the same destination, as known at build time). Only a number the API refuses keeps
   them here, with the reason under the field.

   The number is remembered on the device so the next scan has it filled in. */

import { useEffect, useId, useState } from "react";
import { CONNECT_COPY } from "@/content/connect";
import { href, type Locale } from "@/content/i18n";
import { ApiCode, ApiResponseError, ApiValidationError } from "@/lib/api/envelope";
import { submitLead } from "@/lib/api/leads";

const STORE_KEY = "swh-connect-phone";
/** `fallback` is the same destination, read when the page was built: used only when the
    API cannot be reached, so the visitor still lands where the admin chose. */
export function ConnectForm({ lang, fallback }: { lang: Locale; fallback: string }) {
  const copy = CONNECT_COPY[lang];
  const id = useId();
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      setPhone(localStorage.getItem(STORE_KEY) ?? "");
    } catch {
      /* private mode: start empty */
    }
  }, []);

  const go = (to: string) => {
    setState("done");
    window.setTimeout(() => window.location.assign(href(lang, to)), 650);
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state !== "idle") return;
    const digits = phone.replace(/[^\d٠-٩۰-۹]/g, "");
    if (digits.length < 8) {
      setError(copy.invalid);
      return;
    }
    setError("");
    setState("sending");
    try {
      const to = await submitLead(lang, {
        phone,
        source: new URLSearchParams(window.location.search).get("src") ?? "",
        website: (document.getElementById(`${id}-website`) as HTMLInputElement | null)?.value ?? "",
      });
      try {
        localStorage.setItem(STORE_KEY, phone);
      } catch {
        /* not remembered, no harm */
      }
      go(to);
    } catch (err) {
      if (err instanceof ApiValidationError) {
        setState("idle");
        setError(err.fieldErrors.phone?.[0] ?? copy.invalid);
        return;
      }
      if (err instanceof ApiResponseError && err.code === ApiCode.RATE_LIMIT_EXCEEDED) setError(copy.tooMany);
      go(fallback);
    }
  }

  const busy = state !== "idle";
  return (
    <form className="swh-cx__form" onSubmit={onSubmit} noValidate data-state={state}>
      <label className="swh-cx__label" htmlFor={`${id}-phone`}>
        {copy.label}
      </label>
      <div className="swh-cx__field" data-invalid={error ? "" : undefined}>
        <svg className="swh-cx__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5Z" />
          <path d="M10.5 18.5h3" />
        </svg>
        <input
          id={`${id}-phone`}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder={copy.placeholder}
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (error) setError("");
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint ${id}-error`}
          disabled={busy}
          required
          maxLength={40}
        />
      </div>
      <p className="swh-cx__hint" id={`${id}-hint`}>
        {copy.hint}
      </p>
      <p className="swh-cx__error" id={`${id}-error`} role="alert">
        {error}
      </p>

      {/* Honeypot: hidden from people, filled in by bots. */}
      <div className="swh-cx__trap" aria-hidden="true">
        <label>
          Website
          <input id={`${id}-website`} type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <button className="swh-cx__submit" type="submit" disabled={busy} aria-live="polite">
        {state === "idle" && (
          <>
            <span>{copy.submit}</span>
            <svg className="swh-cx__arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </>
        )}
        {state === "sending" && (
          <>
            <span className="swh-cx__spinner" aria-hidden="true" />
            <span>{copy.sending}</span>
          </>
        )}
        {state === "done" && (
          <>
            <svg className="swh-cx__check" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span>{copy.opening}</span>
          </>
        )}
      </button>

      <p className="swh-cx__privacy">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3Z" />
        </svg>
        <span>
          {copy.privacy} <a href={href(lang, "/privacy")}>{copy.privacyLink}</a>
        </span>
      </p>
    </form>
  );
}
