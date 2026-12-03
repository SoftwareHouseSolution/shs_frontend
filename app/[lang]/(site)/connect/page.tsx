/* The QR page — what the printed QR code opens (/ar/connect/?src=qr). A visitor leaves a
   mobile number, it lands in the admin under Inbox → QR leads, and the page moves on to
   the company profile (Site settings → "after the QR page, open"; /customers by default).

   Not in the navigation and kept out of search results: it is a door for people holding
   the card, not a page for visitors browsing the site. */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConnectForm } from "@/components/connect/ConnectForm";
import { CONNECT_COPY } from "@/content/connect";
import { isLocale } from "@/content/i18n";
import { getSite } from "@/lib/api/content";

type Params = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const copy = CONNECT_COPY[lang];
  return {
    title: copy.metaTitle,
    description: copy.metaDescription,
    robots: { index: false, follow: false },
    alternates: { canonical: `/${lang}/connect`, languages: { en: "/en/connect", ar: "/ar/connect" } },
  };
}

export default async function ConnectPage({ params }: Params) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const copy = CONNECT_COPY[lang];
  const { settings } = await getSite(lang);

  return (
    <div className="swh-cx-page">
      <section className="swh-cx" aria-labelledby="swh-cx-title">
        <header className="swh-cx__head">
          <p className="swh-cx__eyebrow">{copy.eyebrow}</p>
          <h1 id="swh-cx-title" className="swh-cx__title">{copy.title}</h1>
          <p className="swh-cx__lede">{copy.lede}</p>
        </header>
        <ConnectForm lang={lang} fallback={settings.qrRedirectUrl || "/customers"} />
        <ul className="swh-cx__facts">
          {copy.facts(settings.sinceYear).map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
