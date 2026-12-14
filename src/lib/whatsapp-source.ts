// Источник заявки — в первом сообщении клиента (решение владельца 02.12.2026):
// у 97% заявок в CRM источник был пуст, и цену заявки по каналам было не посчитать.
// detectSource вызывается в браузере (src/scripts/whatsapp-source.ts), тексты страница
// отдаёт в data-wa-source: бюджет JS на весь сайт — 3 800 байт.
import type { Language } from "./content";

export type WaSourceText = {
  intro: string;
  connector: string;
  labels: Record<string, string>;
};

export const WA_SOURCE_TEXT: Record<Language["code"], WaSourceText> = {
  ru: {
    intro: "Здравствуйте! Пишу с сайта tech-fix.ge",
    connector: " — источник: ",
    labels: {
      google_ads: "реклама Google",
      yandex_ads: "реклама Яндекс",
      meta: "реклама в Instagram/Facebook",
      google_search: "поиск Google",
      google_gbp: "профиль компании Google",
      google_maps: "Google Карты",
      yandex: "Яндекс",
      social: "Instagram/Facebook",
      site: "сайт",
    },
  },
  en: {
    intro: "Hello! Writing from the tech-fix.ge website",
    connector: " — source: ",
    labels: {
      google_ads: "Google ad",
      yandex_ads: "Yandex ad",
      meta: "Instagram/Facebook ad",
      google_search: "Google search",
      google_gbp: "Google Business Profile",
      google_maps: "Google Maps",
      yandex: "Yandex",
      social: "Instagram/Facebook",
      site: "website",
    },
  },
  ka: {
    intro: "გამარჯობა! ვწერთ tech-fix.ge-ის საიტიდან",
    connector: " — წყარო: ",
    labels: {
      google_ads: "Google-ის რეკლამა",
      yandex_ads: "Yandex-ის რეკლამა",
      meta: "Instagram/Facebook-ის რეკლამა",
      google_search: "Google-ის ძიება",
      google_gbp: "Google-ის ბიზნესპროფილი",
      google_maps: "Google რუკები",
      yandex: "Yandex",
      social: "Instagram/Facebook",
      site: "საიტი",
    },
  },
};

function referrerUrl(referrer: string): URL | null {
  try {
    return new URL(referrer);
  } catch {
    return null;
  }
}

// Реклама узнаётся по gclid / utm_source, остальное — по referrer.
// Неизвестный utm_source возвращается как «utm:<значение>».
export function detectSource(pageUrl: URL, referrer: string): string {
  const utm = (pageUrl.searchParams.get("utm_source") || "").toLowerCase();
  if (
    ["gclid", "gbraid", "wbraid"].some((key) => pageUrl.searchParams.has(key))
  )
    return "google_ads";
  if (
    utm === "google" &&
    pageUrl.searchParams.get("utm_medium") === "organic"
  ) {
    return pageUrl.searchParams.get("utm_campaign") === "gbp"
      ? "google_gbp"
      : "google_search";
  }
  if (/google|adwords|gaw/.test(utm)) return "google_ads";
  if (/yandex/.test(utm)) return "yandex_ads";
  if (/facebook|fb|instagram|insta|meta/.test(utm)) return "meta";
  if (utm) return `utm:${utm}`;

  const origin = referrerUrl(referrer);
  const host = origin?.hostname || "";
  if (origin && /(^|\.)google(\.[a-z]+)*$/.test(host)) {
    const path = origin.pathname;
    return host.startsWith("lpcal.") || path.startsWith("/maps")
      ? "google_maps"
      : path === "/search"
        ? "google_search"
        : "google";
  }
  if (/(^|\.)yandex\.[a-z]+$|(^|\.)ya\.ru$/.test(host)) return "yandex";
  if (/(^|\.)(instagram\.com|facebook\.com|fb\.com)$/.test(host))
    return "social";
  return "site";
}
