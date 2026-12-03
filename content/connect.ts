/* The QR page (/[lang]/connect): the copy. The page itself is app/[lang]/(site)/connect,
   the form components/connect/ConnectForm.tsx. */

import type { Locale } from "./i18n";

export type ConnectCopy = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  lede: string;
  label: string;
  placeholder: string;
  hint: string;
  submit: string;
  sending: string;
  opening: string;
  invalid: string;
  tooMany: string;
  privacy: string;
  privacyLink: string;
  facts: (since: number) => string[];
};

export const CONNECT_COPY: Record<Locale, ConnectCopy> = {
  en: {
    metaTitle: "Our company profile",
    metaDescription: "Leave your mobile number to open the Software House Solutions company profile.",
    eyebrow: "Company profile",
    title: "See the businesses that run on our systems",
    lede: "Leave your mobile number and we will open our company profile: our clients across Egypt and what we build for them.",
    label: "Your mobile number",
    placeholder: "010 1234 5678",
    hint: "Egyptian or international (+966…)",
    submit: "Open the company profile",
    sending: "One moment…",
    opening: "Opening the profile…",
    invalid: "That does not look like a phone number. Try e.g. 010 1234 5678.",
    tooMany: "Too many tries from this network. Opening the profile…",
    privacy: "We only use your number to get in touch about our services.",
    privacyLink: "Privacy policy",
    facts: (since) => [`Since ${since}`, "Jewellery & ERP systems", "Clients across Egypt"],
  },
  ar: {
    metaTitle: "ملف الشركة",
    metaDescription: "اترك رقم موبايلك لفتح ملف شركة سوفت وير هاوس سوليوشنز.",
    eyebrow: "ملف الشركة",
    title: "تعرّف على الشركات التي تعمل بأنظمتنا",
    lede: "اترك رقم موبايلك وسنفتح لك ملف الشركة: عملاؤنا في كل أنحاء مصر وما نقدّمه لهم.",
    label: "رقم الموبايل",
    placeholder: "010 1234 5678",
    hint: "رقم مصري أو دولي (⁦+966…⁩)",
    submit: "افتح ملف الشركة",
    sending: "لحظة واحدة…",
    opening: "جارٍ فتح الملف…",
    invalid: "الرقم غير صحيح. اكتبه مثل ⁦010 1234 5678⁩.",
    tooMany: "محاولات كثيرة من هذه الشبكة. جارٍ فتح الملف…",
    privacy: "نستخدم رقمك فقط للتواصل معك بخصوص خدماتنا.",
    privacyLink: "سياسة الخصوصية",
    facts: (since) => [`منذ ${since}`, "أنظمة ERP للذهب والمجوهرات", "عملاء في كل مصر"],
  },
};
