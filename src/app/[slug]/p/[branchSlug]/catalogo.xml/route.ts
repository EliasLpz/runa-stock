import { catalogFeedResponse } from "../../../_store/catalog-feed";

/** Catálogo de la tienda de un punto (Fase 23): `https://{dominio}/p/{punto}/catalogo.xml`. */
export async function GET(
  request: Request,
  context: RouteContext<"/[slug]/p/[branchSlug]/catalogo.xml">,
) {
  const { slug, branchSlug } = await context.params;
  return catalogFeedResponse(request, decodeURIComponent(slug), decodeURIComponent(branchSlug));
}
