import { Product, ProductImage, ProductVariant } from "@/types";
import crypto from "crypto";

export interface ShopifyOAuthConfig {
  clientId: string;
  clientSecret: string;
  scopes: string[];
  redirectUri: string;
}

export const SHOPIFY_CONFIG: ShopifyOAuthConfig = {
  clientId: process.env.SHOPIFY_CLIENT_ID || "",
  clientSecret: process.env.SHOPIFY_CLIENT_SECRET || "",
  scopes: ["read_products", "read_inventory"],
  redirectUri: process.env.SHOPIFY_REDIRECT_URI || `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/auth/shopify/callback`,
};

export const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2026-04";
export const shopifyOAuthConfigured = () => Boolean(process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET);

/** Only real *.myshopify.com domains, so a crafted "shop" can't point our requests elsewhere. */
export function normalizeShopDomain(input: string | null | undefined): string | null {
  const d = (input || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(d) ? d : null;
}

/** Shopify signs OAuth redirects with the app secret (hex HMAC of the sorted query, minus hmac). */
export function verifyOAuthHmac(params: URLSearchParams): boolean {
  const hmac = params.get("hmac");
  if (!hmac || !SHOPIFY_CONFIG.clientSecret) return false;
  const message = Array.from(params.entries())
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const digest = crypto.createHmac("sha256", SHOPIFY_CONFIG.clientSecret).update(message).digest("hex");
  return digest.length === hmac.length && crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmac));
}

/** Checks a token works and returns the shop's name. Used for custom-app (Admin API token) connections. */
export async function verifyAccessToken(shopDomain: string, accessToken: string): Promise<{ name: string; scopes: string }> {
  const res = await fetch(`https://${shopDomain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": accessToken },
    body: JSON.stringify({ query: "{ shop { name } currentAppInstallation { accessScopes { handle } } }" }),
  });
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "Shopify rejected that access token." : `Shopify returned ${res.status}.`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || "Shopify rejected that access token.");
  const scopes = (json.data?.currentAppInstallation?.accessScopes || []).map((s: any) => s.handle);
  if (!scopes.includes("read_products")) throw new Error("The token needs the read_products scope.");
  return { name: json.data?.shop?.name || shopDomain, scopes: scopes.join(",") };
}

/**
 * Generate Shopify OAuth Authorization URL
 */
export function getShopifyAuthUrl(shopDomain: string, state: string): string {
  const cleanDomain = shopDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const scopes = SHOPIFY_CONFIG.scopes.join(",");
  const redirectUri = encodeURIComponent(SHOPIFY_CONFIG.redirectUri);

  return `https://${cleanDomain}/admin/oauth/authorize?client_id=${SHOPIFY_CONFIG.clientId}&scope=${scopes}&redirect_uri=${redirectUri}&state=${encodeURIComponent(state)}`;
}

/**
 * Exchange OAuth authorization code for permanent access token
 */
export async function exchangeCodeForAccessToken(
  shopDomain: string,
  code: string
): Promise<{ accessToken: string; scopes: string }> {
  const cleanDomain = shopDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");

  const res: Response = await fetch(`https://${cleanDomain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: SHOPIFY_CONFIG.clientId,
      client_secret: SHOPIFY_CONFIG.clientSecret,
      code,
    }),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Shopify OAuth token exchange failed: ${errorBody}`);
  }

  const data = await res.json();
  return {
    accessToken: data.access_token,
    scopes: data.scope,
  };
}

const PRODUCTS_GRAPHQL_QUERY = `
  query getProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          descriptionHtml
          vendor
          productType
          tags
          images(first: 8) {
            edges {
              node {
                id
                url
                altText
                width
                height
              }
            }
          }
          variants(first: 20) {
            edges {
              node {
                id
                title
                sku
                barcode
                price
                compareAtPrice
                inventoryQuantity
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
          metafields(first: 5) {
            edges {
              node {
                namespace
                key
                value
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Fetch all products from Shopify via Admin GraphQL API with cursor pagination & rate-limit throttling
 */
export async function fetchAllShopifyProducts(
  shopDomain: string,
  accessToken: string,
  maxProducts: number = 200
): Promise<Product[]> {
  const cleanDomain = shopDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const allProducts: Product[] = [];
  let hasNextPage = true;
  let cursor: string | null = null;
  const pageSize = 50;

  while (hasNextPage && allProducts.length < maxProducts) {
    const response: Response = await fetch(`https://${cleanDomain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": accessToken,
      },
      body: JSON.stringify({
        query: PRODUCTS_GRAPHQL_QUERY,
        variables: {
          first: pageSize,
          after: cursor,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Shopify GraphQL API error: ${response.status} ${response.statusText}`);
    }

    const json = await response.json();
    if (json.errors?.length && !json.data?.products) throw new Error(`Shopify GraphQL error: ${json.errors[0].message}`);

    // Check for GraphQL rate limit cost throttling
    const cost = json.extensions?.cost;
    if (cost && cost.throttleStatus) {
      const { currentlyAvailable, restoreRate } = cost.throttleStatus;
      if (currentlyAvailable < 100) {
        // Sleep to let bucket replenish
        const sleepMs = Math.ceil(((100 - currentlyAvailable) / restoreRate) * 1000);
        await new Promise((resolve) => setTimeout(resolve, sleepMs));
      }
    }

    const productEdges = json.data?.products?.edges || [];
    for (const edge of productEdges) {
      const node = edge.node;

      const images: ProductImage[] = (node.images?.edges || []).map((imgEdge: any, idx: number) => ({
        id: imgEdge.node.id,
        url: imgEdge.node.url,
        altText: imgEdge.node.altText || "",
        width: imgEdge.node.width || undefined,
        height: imgEdge.node.height || undefined,
        position: idx + 1,
      }));

      const variants: ProductVariant[] = (node.variants?.edges || []).map((varEdge: any) => {
        const v = varEdge.node;
        const options: Record<string, string> = {};
        (v.selectedOptions || []).forEach((opt: any) => {
          options[opt.name] = opt.value;
        });

        return {
          id: v.id,
          product_id: node.id,
          shopify_variant_id: v.id,
          title: v.title,
          sku: v.sku || "",
          barcode: v.barcode,
          price: parseFloat(v.price) || 0,
          compare_at_price: v.compareAtPrice ? parseFloat(v.compareAtPrice) : undefined,
          inventory_quantity: v.inventoryQuantity ?? 0,
          options,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
      });

      const metafields: Record<string, string> = {};
      (node.metafields?.edges || []).forEach((mEdge: any) => {
        metafields[`${mEdge.node.namespace}.${mEdge.node.key}`] = mEdge.node.value;
      });

      allProducts.push({
        id: `prod_${node.id.replace(/\D/g, "")}`,
        store_id: "store_current",
        shopify_product_id: node.id,
        title: node.title,
        description_html: node.descriptionHtml || "",
        vendor: node.vendor || "",
        product_type: node.productType || "",
        tags: node.tags || [],
        images,
        variants,
        metafields,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    const pageInfo = json.data?.products?.pageInfo;
    hasNextPage = pageInfo?.hasNextPage || false;
    cursor = pageInfo?.endCursor || null;
  }

  return allProducts;
}
