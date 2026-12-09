import type { APIRoute } from "astro";
import { PageType } from "../lib/analytics/enums";
import { loadLanguages } from "../lib/content";
import { routeKeys, routes } from "../lib/routes";
import { formatGeorgianPhone, site } from "../lib/site";

const EXCLUDED_KEYS = new Set<string>(["privacy"]);
// Зона выезда подтверждена владельцем 10 декабря 2026: примерно 40 км вокруг
// Батуми, до Кобулети включительно.
const AREA_LINE =
  "Батуми и окрестности примерно в радиусе 40 км, включая Гонио, Чакви и Кобулети";

type AnyPage = {
  title?: string;
  description?: string;
  sections?: { title?: string; items?: unknown[] }[];
};

// Канонический источник цен — раздел «Примерные цены» страницы /prices/.
// Ключевые слова строки прайса -> ключ маршрута услуги.
const PRICE_ROW_MAP: [RegExp, string[]][] = [
  [/стиральной|посудомоечной/i, ["washing-machines", "dishwashers"]],
  [/варочной/i, ["hobs"]],
  [/духового/i, ["ovens"]],
  [/холодильника/i, ["refrigerators"]],
  [/сушильной/i, ["dryers"]],
  [/котла/i, ["gas-boilers"]],
  [/обслуживание кондиционера/i, ["ac-repair"]],
];

const KA_PRICE_ROW_MAP: [RegExp, string[]][] = [
  [/სარეცხი და ჭურჭლის/, ["washing-machines", "dishwashers"]],
  [/ქურის რემონტი/, ["hobs"]],
  [/ღუმელის/, ["ovens"]],
  [/მაცივრის/, ["refrigerators"]],
  [/საშრობი/, ["dryers"]],
  [/გაზის ქვაბის/, ["gas-boilers"]],
  [/კონდიციონერის მომსახურება/, ["ac-repair"]],
];

// Цены берутся из страницы /prices/ той же локали — тот же источник, что видит
// человек. Никаких отдельных цифр в llms.txt.
type PriceRules = {
  example: RegExp;
  diagnostics: RegExp;
  ac: RegExp;
  partialCleaning: RegExp;
  from: RegExp;
  afterDiagnostics: string;
  cleaning: (partial: string, service: string) => string;
};

const PRICE_RULES: Record<string, PriceRules> = {
  ru: {
    example: /примерн/i,
    diagnostics: /диагност/i, // диагностика идёт в шапку
    ac: /кондиционер/i,
    partialCleaning: /частичная чистка/i,
    from: /^от /,
    afterDiagnostics: "цена после диагностики",
    cleaning: (partial, service) =>
      `частичная чистка от ${partial}; обслуживание ${service}`,
  },
  ka: {
    example: /მაგალით/i,
    diagnostics: /დიაგნოსტიკა/,
    ac: /კონდიციონერ/,
    partialCleaning: /ნაწილობრივი წმენდა/,
    from: /-დან$/,
    afterDiagnostics: "ფასი დიაგნოსტიკის შემდეგ",
    cleaning: (partial, service) =>
      `მარტივი ნაწილობრივი წმენდა ${partial}; მომსახურება ${service}`,
  },
};

function priceRowsFrom(
  pricesPage: AnyPage | undefined,
  rows: [RegExp, string[]][],
  rules: PriceRules,
): Record<string, string> {
  const sections = pricesPage?.sections ?? [];
  const example = sections.find((s) => rules.example.test(s.title ?? ""));
  const priceRows: Record<string, string> = {};
  for (const item of example?.items ?? []) {
    const it = item as { label?: string; value?: string };
    if (!it.label || !it.value || rules.diagnostics.test(it.label)) continue;
    for (const [re, keys] of rows) {
      if (re.test(it.label)) {
        for (const key of keys) priceRows[key] = it.value;
        break;
      }
    }
  }
  // У ремонта кондиционера цена после диагностики; у чистки — из секции
  // «Кондиционеры»: частичная чистка стоит столько же, сколько «обслуживание
  // от 70 ₾» (цена подтверждена владельцем 10 декабря 2026).
  const acSection = sections.find((s) => rules.ac.test(s.title ?? ""));
  const partial = (acSection?.items ?? [])
    .map((item) => item as { label?: string; value?: string })
    .find((it) => it.label && it.value && rules.partialCleaning.test(it.label));
  if (priceRows["ac-repair"]) {
    priceRows["ac-cleaning"] = partial?.value
      ? rules.cleaning(
          partial.value.replace(rules.from, ""),
          priceRows["ac-repair"],
        )
      : priceRows["ac-repair"];
    priceRows["ac-repair"] = rules.afterDiagnostics;
  }
  return priceRows;
}

const SERVICE_DESC: Record<string, string> = {
  "washing-machines": "слив, отжим, протечки, подшипники, модуль управления",
  dishwashers: "не сливает, не греет, протечки, плохо моет",
  hobs: "газовые и электрические конфорки, электроподжиг",
  ovens: "нагрев, термостат, плата, вентилятор",
  "ac-repair": "слабое охлаждение, протечки, заправка, электрика",
  "ac-cleaning": "фильтры, дренаж, дезинфекция",
  refrigerators: "не морозит, No Frost, компрессор, фреон",
  dryers: "долго сушит, нагрев, конденсат",
  "gas-boilers":
    "не зажигается, давление, теплообменник, колонки и водонагреватели",
  "gas-to-electric":
    "демонтаж газовой панели, герметизация крана, установка индукции или электро",
};

const KA_SERVICE_DESC: Record<string, string> = {
  "washing-machines": "ჩამონადენი, ცენტრფუგა, ჟონვა, საკისრები, მართვის მოდული",
  dishwashers: "არ ცლის, არ აცხელებს, ჟონავს, ცუდად რეცხავს",
  hobs: "გაზის და ელექტრო კონფორები, ელექტროანთება",
  ovens: "გათბობა, თერმოსტატი, დაფა, ვენტილატორი",
  "ac-repair": "სუსტი გაგრილება, ჟონვა, გაზის შევსება, ელექტრიკა",
  "ac-cleaning": "ფილტრები, დრენაჟი, დეზინფექცია",
  refrigerators: "არ აციებს, No Frost, კომპრესორი, ფრეონი",
  dryers: "დიდხანს შრება, გათბობა, კონდენსატი",
  "gas-boilers":
    "არ ინთება, წნევა, თბომცვლელი, კოლონკები და წყლის გამათბობლები",
  "gas-to-electric":
    "გაზის პანელის დემონტაჟი, ონკანის დალუქვა, ინდუქციის ან ელექტრო პანელის დაყენება",
};

export const GET: APIRoute = async () => {
  const languages = await loadLanguages();
  const byCode = (code: string) => languages.find((l) => l.code === code);
  const ru = byCode("ru") ?? languages[0];
  const en = byCode("en");
  const ka = byCode("ka");
  const pagesOf = (lang: typeof ru | undefined) =>
    (lang?.pages ?? {}) as Record<string, AnyPage>;
  const ruPages = pagesOf(ru);
  const kaPages = pagesOf(ka);

  const priceRows = priceRowsFrom(
    ruPages["prices"],
    PRICE_ROW_MAP,
    PRICE_RULES.ru,
  );
  const kaPriceRows = priceRowsFrom(
    kaPages["prices"],
    KA_PRICE_ROW_MAP,
    PRICE_RULES.ka,
  );

  const phone = `+995 ${formatGeorgianPhone(site.phone)}`;
  const phoneDigits = site.phone.replace(/\D/g, "");
  const u = (path: string) => site.baseUrl + path;

  const serviceLines = routeKeys
    .filter(
      (key) =>
        routes[key].pageType === PageType.Service && !EXCLUDED_KEYS.has(key),
    )
    .map((key) => {
      // SEO-заголовки иногда содержат «— цены от N ₾»: срезаем, чтобы в
      // llms.txt не было двух разных цен в одной строке (канон — страница цен).
      const rawTitle = ruPages[key]?.title ?? key;
      const title = rawTitle
        .replace(/\s*[—|–-]\s*цены[^|]*$/i, "")
        .replace(/\s*\|\s*$/, "");
      const desc = SERVICE_DESC[key] ?? "";
      const price = priceRows[key] ? `; цены: ${priceRows[key]}` : "";
      return `- [${title}](${u(ru.paths[key])}): ${desc}${price}`;
    });

  const articleLines = routeKeys
    .filter((key) => routes[key].pageType === PageType.Article)
    .map((key) => {
      const d = (ruPages[key]?.description ?? "").split(/[.!?]/)[0];
      return `- [${ruPages[key]?.title ?? key}](${u(ru.paths[key])}): ${d.toLowerCase()}.`;
    });

  // Грузинский блок: зеркальная структура русской (услуги с ценами,
  // типовые проблемы, статьи) — объём ka не меньше ru. Цены — из грузинской
  // страницы /ka/prices/.
  const kaServiceLines = routeKeys
    .filter(
      (key) =>
        routes[key].pageType === PageType.Service && !EXCLUDED_KEYS.has(key),
    )
    .map((key) => {
      const rawTitle = kaPages[key]?.title ?? key;
      const title = rawTitle
        .replace(/\s*[—|–-]\s*ფასები[^|]*$/i, "")
        .replace(/\s*\|\s*$/, "");
      const desc = KA_SERVICE_DESC[key] ?? "";
      const price = kaPriceRows[key] ? `; ფასები: ${kaPriceRows[key]}` : "";
      return `- [${title}](${u(ka!.paths[key])}): ${desc}${price}`;
    });

  const kaArticleLines = routeKeys
    .filter((key) => routes[key].pageType === PageType.Article)
    .map((key) => {
      const d = (kaPages[key]?.description ?? "").split(/[.!?]/)[0];
      return `- [${kaPages[key]?.title ?? key}](${u(ka!.paths[key])}): ${d.toLowerCase()}.`;
    });

  const body = `# ${site.name} — вызов мастера по ремонту бытовой техники в Батуми (Грузия)

> Выездной ремонт бытовой техники в Батуми и окрестностях: стиральные и
> посудомоечные машины, холодильники, сушильные машины, духовки, варочные панели,
> кондиционеры, газовые котлы, колонки и водонагреватели. Ежедневно 9:00–22:00.
> Диагностика 20 ₾ (при отказе от ремонта; при согласии — бесплатно). Цены зависят
> от типа техники: отдельные виды работ — от 40 ₾; окончательная стоимость — после
> диагностики, запчасти оплачиваются отдельно, гарантия 1 год на работу и
> установленные нами запчасти.
> Также установка и подключение техники: стиральные и посудомоечные машины,
> варочные панели, холодильники; замена газовой панели на электрическую или
> индукционную (газ→электро) за один визит.
> Зона выезда: ${AREA_LINE}.
> Телефон: ${phone} (звонки, WhatsApp, Viber, Telegram).
> Обслуживаем на русском, английском и грузинском.

## Основное

- [Главная](${u(ru.paths["home"])}): о сервисе, преимущества, зона выезда.
- [Все услуги](${u(ru.paths["services"])}): полный перечень услуг.
- [Цены](${u(ru.paths["prices"])}): актуальный прайс по всем видам работ.
- [Контакты](${u(ru.paths["contacts"])}): телефон, мессенджеры, часы и зона выезда.

## Услуги (рус)

${serviceLines.join("\n")}

## Типовые проблемы

- Машина не сливает воду, течёт, не греет или плохо моет.
- Холодильник не морозит или охлаждает слабо.
- Кондиционер не охлаждает, течёт или давно не чистился.
- Газовый котёл или колонка не включается, не зажигается, тухнет.

## Статьи

${articleLines.join("\n")}

## ქართული

> Tech Fix — საყოფაცხოვრებო ტექნიკის რემონტი ბათუმში და შემოგარენში. ხელოსანი
> გამოძახებით: სარეცხი და ჭურჭლის მანქანები, მაცივრები, საშრობი მანქანები, ღუმელები,
> ქურის ზედაპირები, კონდიციონერები, გაზის ქვაბები, კოლონკები და წყლის გამათბობლები.
> ასევე ტექნიკის დაყენება და მიერთება: სარეცხი და ჭურჭლის მანქანები, ქურის ზედაპირები,
> მაცივრები; გაზის პანელიდან ელექტროზე ან ინდუქციაზე გადასვლა ერთი ვიზიტით.
> ყოველდღე 9:00–22:00. დიაგნოსტიკა 20 ₾ (რემონტზე უარის შემთხვევაში; შეკეთების
> შემთხვევაში — უფასო). ფასები ტექნიკის ტიპის მიხედვით: ცალკეული სამუშაოები —
> 40 ₾-დან; საბოლოო ფასი — დიაგნოსტიკის შემდეგ, სათადარიგო ნაწილები ცალკე,
> გარანტია 1 წელი სამუშაოსა და ჩვენს მიერ დაყენებულ ნაწილებზე. გამოსვლის ზონა:
> ბათუმი და შემოგარენი დაახლოებით 40 კმ-ის რადიუსში, გონიო, ჩაქვი და ქობულეთის
> ჩათვლით.
> ტელეფონი: ${phone} (ზარები, WhatsApp, Viber, Telegram).
> ემსახურებით ქართულ, რუსულ და ინგლისურ ენებზე.

### მომსახურება (ქართულად)

${kaServiceLines.join("\n")}

### ტიპური პრობლემები

- მანქანა წყალს არ ცლის, ჟონავს, არ აცხელებს ან ცუდად რეცხავს.
- მაცივარი არ აციებს ან სუსტად აციებს, საყინულე არ ყინავს, წყალი დინება შესაძლოა დრენაჟის ბლოკიდან.
- კონდიციონერი არ აციებს, ჟონავს ან დიდი ხანია არ გაწმენდილა — ფილტრები და დრენაჟი საჭიროებენ მომსახურებას.
- გაზის ქვაბი ან კოლონკა არ ირთვება, არ ინთება, ქრება, წყალს ცუდად აცხელებს.
- ქურის ზედაპირი: კონფორი არ ინთება, სენსორული პანელი არ მუშაობს, ელექტროანთება არ ჩქარებს.
- ჭურჭლის სარეცხი მანქანა არ ცლის წყალს, ცუდად რეცხავს, ჟონავს მინის ქვეშ.
- საშრობი მანქანა დიდხანს შრება, გადახურდება, კონდენსატს არ ცლის.
- სარეცხი მანქანის დაყენება და მიერთება, ჭურჭლის სარეცხის ჩაყრა, ქურის ზედაპირის ჩასმა — ასევე ჩვენი სამუშაო.

### რეკომენდაცია

- დიაგნოსტიკა ადგილზე — 20 ₾, ფასი ვათანხმებთ სამუშაომდე.
- გადასვლა გაზიდან ელექტროზე: გაზის მოწყობილობის მოთხოვნები გადაამოწმეთ გაზმომარაგების ორგანიზაციასთან.
- გამოძახება ყოველდღე 9:00–22:00, ბათუმის ყველა უბანი და შემოგარენი დაახლოებით 40 კმ-ის რადიუსში (ქობულეთის ჩათვლით).

### ბმულები (ქართულად)

- [მთავარი გვერდი](${u(ka!.paths["home"])})
- [მომსახურება და ფასები](${u(ka!.paths["services"])})
- [ფასების გვერდი](${u(ka!.paths["prices"])})
- [გაზიდან ელექტროზე გადასვლა](${u(ka!.paths["gas-to-electric"])})
- [ჭურჭლის სარეცხი მანქანების რემონტი](${u(ka!.paths["dishwashers"])})
- [მაცივარი არ აციებს — რემონტი](${u(ka!.paths["refrigerator-not-cooling"])})
- [გაზის ქვაბი არ ინთება](${u(ka!.paths["gas-boiler-not-igniting"])})
- [კონტაქტი](${u(ka!.paths["contacts"])})

### სტატიები (ქართულად)

${kaArticleLines.join("\n")}

## English

> Tech Fix — on-site home appliance repair in Batumi, Georgia. Certified
> technician, same-day visits. Daily 9:00–22:00.
> Diagnostics 20 GEL (charged only if the repair is declined; free with repair).
> 1-year warranty. Prices vary by appliance (from 40 GEL). Batumi and the
> surrounding area within roughly 40 km, including Kobuleti.

- [Services & prices](${u(en!.paths["services"])})
- [Dishwasher repair](${u(en!.paths["dishwashers"])})
- [Gas boiler not igniting](${u(en!.paths["gas-boiler-not-igniting"])})
- [Contacts](${u(en!.paths["contacts"])})

## Контакты / Contacts

- [Телефон / Phone ${phone}](tel:${site.phone})
- [WhatsApp](https://wa.me/${phoneDigits})
- [Telegram](${site.telegram})
- [Сайт / Website ${site.baseUrl.replace(/^https?:\/\//, "")}](${site.baseUrl})

## Языковые версии / Languages

- [English — главная](${u(en!.paths["home"])})
- [ქართული — მთავარი](${u(ka!.paths["home"])})
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
