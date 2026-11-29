import { ImageCheckResult, MarketplaceId, ProductImage } from "@/types";
import { MARKETPLACE_RULES } from "@/lib/marketplaces/rules";

/** What the server measured for one image (see measure.ts). */
export interface ImageMeasurement {
  width: number | null;
  height: number | null;
  /** true / false when the edges were sampled; null when the image could not be downloaded */
  whiteBackground: boolean | null;
}

/**
 * Marketplace image rules, applied only to things that were actually measured: size (from Shopify or
 * the image file) and background (edge pixels sampled on the server). Text/watermarks can't be
 * detected reliably, so they are listed as a manual check rather than reported as passed.
 */
export async function checkMarketplaceImages(
  images: ProductImage[],
  marketplaceId: MarketplaceId,
  measured: Record<string, ImageMeasurement> = {}
): Promise<ImageCheckResult[]> {
  const rules = MARKETPLACE_RULES[marketplaceId];
  const minWidth = rules?.mainImageRequirements?.minWidth || 1000;
  const minHeight = rules?.mainImageRequirements?.minHeight || 1000;

  return images.map((img, i) => {
    const isMainImage = i === 0 || img.position === 1;
    const m = measured[img.url];
    const width = m?.width ?? img.width ?? null;
    const height = m?.height ?? img.height ?? null;
    const issues: string[] = [];

    const sizeKnown = width !== null && height !== null;
    const isResolutionValid = sizeKnown && width! >= minWidth && height! >= minHeight;
    if (!sizeKnown) issues.push(`Image size unknown. ${rules.name} needs at least ${minWidth}x${minHeight}px.`);
    else if (!isResolutionValid) issues.push(`Resolution is ${width}x${height}px. ${rules.name} needs at least ${minWidth}x${minHeight}px.`);

    const whiteBackground = m ? m.whiteBackground : null;
    const needsWhite = isMainImage && rules?.mainImageRequirements?.pureWhiteBackground;
    if (needsWhite && whiteBackground === false) issues.push(`Main image background is not pure white. Required by ${rules.name}.`);
    if (needsWhite && whiteBackground === null) issues.push(`Check that the main image has a pure white background (required by ${rules.name}).`);
    if (rules?.mainImageRequirements?.noWatermarksOrText) issues.push("Check by eye: no watermarks, logos, price or promo text on the image.");

    let status: ImageCheckResult["status"] = "compliant";
    if (isMainImage && ((sizeKnown && !isResolutionValid) || (needsWhite && whiteBackground === false))) status = "rejected";
    else if (issues.some((x) => !x.startsWith("Check by eye"))) status = "warning";

    return {
      imageUrl: img.url,
      isMainImage,
      resolution: { width: width ?? 0, height: height ?? 0 },
      isResolutionValid,
      hasWhiteBackground: whiteBackground ?? false,
      hasWatermarkOrText: false,
      issues,
      status,
    };
  });
}
