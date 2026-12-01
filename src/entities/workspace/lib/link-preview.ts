import { brandDescription, type BrandMeta } from "./brand-metadata";

/**
 * Lectores de vista previa de enlaces: no ejecutan JavaScript y sólo leen el `<head>`. La lista de
 * Next (`html-bots.ts`) más los de mensajería que no trae (Telegram, Viber, Pinterest…).
 */
export const PREVIEW_BOT_UA =
  /WhatsApp|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|Viber|Pinterest|SkypeUriPreview|redditbot|vkShare|bitlybot|tumblr|quora link preview|Iframely|Embedly|Google-PageRenderer|applebot|Yeti/i;

export function isPreviewBot(userAgent: string | null): boolean {
  return Boolean(userAgent && PREVIEW_BOT_UA.test(userAgent));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * HTML mínimo con la marca de la bodega para un lector de vista previa (1.2.1). `src/proxy.ts` lo
 * responde en lugar de la página. Con `cacheComponents`, App Hosting entrega el cascarón
 * prerenderizado y los metadatos llegan en streaming dentro del `<body>`, también a WhatsApp, que
 * sólo lee el `<head>` y se quedaba con el dominio a secas. Aquí van en el `<head>` siempre.
 */
export function linkPreviewHtml(meta: BrandMeta, url: string): string {
  const title = escapeHtml(meta.name);
  const description = escapeHtml(brandDescription(meta));
  const tags = [
    `<meta charset="utf-8">`,
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="es_MX">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    `<meta property="og:site_name" content="${title}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`,
  ];
  if (meta.logoUrl) {
    const image = escapeHtml(meta.logoUrl);
    tags.push(
      `<meta property="og:image" content="${image}">`,
      `<meta property="og:image:alt" content="${title}">`,
      `<meta name="twitter:image" content="${image}">`,
    );
  }
  return `<!doctype html><html lang="es"><head>${tags.join("")}</head><body><h1>${title}</h1><p>${description}</p></body></html>`;
}
