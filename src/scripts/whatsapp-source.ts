// Ссылки wa.me получают параметр text с тем, откуда пришёл клиент. Диспетчер видит
// строку в первом сообщении и заносит источник в карточку (правило 8 бота).
// Тексты страница отдаёт в data-wa-source (см. lib/whatsapp-source.ts).
import { detectSource } from "../lib/whatsapp-source";

const STORAGE_KEY = "traffic_source";

const text = JSON.parse(document.body.dataset.waSource || "{}");
const labels: Record<string, string> = text.labels || {};

// Непрямой заход важнее сохранённого: на второй странице referrer уже наш сайт,
// и источник первого захода берётся из сессии.
const detected = detectSource(new URL(window.location.href), document.referrer);
let stored: string | null = null;
try {
  stored = window.sessionStorage.getItem(STORAGE_KEY);
} catch {}
const source = detected === "site" ? (stored ?? detected) : detected;
try {
  window.sessionStorage.setItem(STORAGE_KEY, source);
} catch {}

function labelFor(key: string): string {
  if (key.startsWith("utm:")) return key.slice(4);
  return labels[key] ?? labels.site;
}

const suffix = `${text.connector}${labelFor(source)}`;
const opening = source === "site" ? `${text.intro}.` : `${text.intro}${suffix}`;

document
  .querySelectorAll<HTMLAnchorElement>('a[href*="wa.me/"]')
  .forEach((link) => {
    try {
      const url = new URL(link.href);
      const existing = url.searchParams.get("text");
      url.searchParams.set(
        "text",
        existing ? `${existing}\n${suffix}` : opening,
      );
      link.href = url.href;
    } catch {}
  });

export {};
