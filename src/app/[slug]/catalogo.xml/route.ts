import { catalogFeedResponse } from "../_store/catalog-feed";

/** Catálogo de la tienda principal para Meta y Google (Fase 23): `https://{dominio}/catalogo.xml`. */
export async function GET(request: Request, context: RouteContext<"/[slug]/catalogo.xml">) {
  const { slug } = await context.params;
  return catalogFeedResponse(request, decodeURIComponent(slug), null);
}
