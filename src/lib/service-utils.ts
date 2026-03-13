/**
 * Bilingual service helpers
 */

export function getServiceName(service: any, language: "ar" | "en"): string {
  if (language === "en") {
    return service.name_en || service.name || "";
  }
  return service.name || service.name_en || "";
}

export function getServiceDescription(service: any, language: "ar" | "en"): string {
  if (language === "en") {
    return service.description_en || service.description || "";
  }
  return service.description || service.description_en || "";
}

export function formatPrice(price: number, language: "ar" | "en"): string {
  const formatted = price.toFixed(3);
  return language === "ar" ? `${formatted} د.ك` : `KWD ${formatted}`;
}
