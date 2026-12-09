# Настройка профиля и переадресации

## Google Business Profile

Tech Fix работает с выездом. По адресу Шериф Химшиашвили, 57 клиенты не принимаются.

1. Войти в аккаунт владельца профиля Tech Fix в Google Search или Google Maps.
2. Открыть «Изменить профиль» → «Местоположение» → адрес компании.
3. Отключить показ адреса клиентам и сохранить.
4. В разделе зоны обслуживания указать только фактические территории. Проверить доступные районы и фактический выезд мастеров перед сохранением.
5. Открыть публичный профиль и проверить, что контакты, график и зона обслуживания актуальны. Ссылка на профиль и отзывы сохраняется.

Google: https://support.google.com/business/answer/9157481

## Cloudflare Pages — Bulk Redirect

Сначала в Workers & Pages открыть проект technical-service и убедиться, что batumi.tech-fix.ge указан в Custom domains. Пользователь подтвердил, что production-адрес technical-service.pages.dev больше не используется.

1. В Cloudflare Dashboard открыть Rules → Bulk Redirects, создать список и одну запись.
2. Source URL: `technical-service.pages.dev` без схемы. Target URL: `https://batumi.tech-fix.ge`. Статус: 301.
3. Включить Subpath matching, Preserve path suffix и Preserve query string. Выключить Include subdomains: так preview-адреса и другие поддомены не попадут под правило.
4. Создать и включить Bulk Redirect Rule, использующее этот список. DNS и настройки самого проекта менять не требуется.
5. Проверить `https://technical-service.pages.dev/services/dishwashers/?source=test`: Location должен указывать на `https://batumi.tech-fix.ge/services/dishwashers/?source=test`. Проверить корневой URL и фактический preview URL, который должен оставаться доступен.

Cloudflare: https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/
Cloudflare параметры: https://developers.cloudflare.com/rules/url-forwarding/bulk-redirects/reference/parameters/
