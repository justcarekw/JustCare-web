import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocation } from "react-router-dom";

export interface VisualOverride {
  text?: string;
  fontSize?: string;
  fontWeight?: string;
  color?: string;
  backgroundColor?: string;
  padding?: string;
  margin?: string;
  textAlign?: string;
  hidden?: boolean;
  // Service card specific
  titleFontSize?: string;
  priceFontSize?: string;
  descFontSize?: string;
  titleTextAlign?: string;
  descTextAlign?: string;
  priceTextAlign?: string;
  // Worker labels
  worker_label_singular?: string;
  worker_label_plural?: string;
  // Featured badge
  badgeText?: string;
  badgeBgColor?: string;
  badgeTextColor?: string;
  badgeFontSize?: string;
  badgeIcon?: string;
}

// Elements whose text content must NEVER be overridden by Visual Editor
// (they are driven by database translations)
const TEXT_PROTECTED_VE_TYPES = new Set(["service-card"]);

export type VisualOverrides = Record<string, VisualOverride>;

const getSettingsKey = (path: string) => `visual_overrides:${path}`;

export const useVisualOverrides = (overridePath?: string) => {
  const location = useLocation();
  const path = overridePath || location.pathname;
  const settingsKey = getSettingsKey(path);

  const { data: overrides, isLoading } = useQuery({
    queryKey: ["visual-overrides", path],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_settings")
        .select("value")
        .eq("key", settingsKey)
        .maybeSingle();
      if (error) throw error;
      if (!data?.value) return {} as VisualOverrides;
      try {
        return JSON.parse(data.value) as VisualOverrides;
      } catch {
        return {} as VisualOverrides;
      }
    },
    staleTime: 1000 * 60 * 5,
  });

  const getOverrideText = (veId: string, defaultText: string): string => {
    return overrides?.[veId]?.text || defaultText;
  };

  const getOverrideStyle = (veId: string): React.CSSProperties => {
    const o = overrides?.[veId];
    if (!o) return {};
    const style: React.CSSProperties = {};
    if (o.fontSize) style.fontSize = o.fontSize;
    if (o.fontWeight) style.fontWeight = o.fontWeight;
    if (o.color) style.color = o.color;
    if (o.backgroundColor) style.backgroundColor = o.backgroundColor;
    if (o.padding) style.padding = o.padding;
    if (o.margin) style.margin = o.margin;
    if (o.textAlign) style.textAlign = o.textAlign as any;
    return style;
  };

  /** Get style for a service-card sub-element (title/desc/price) */
  const getServiceSubStyle = (subKey: "title" | "desc" | "price"): React.CSSProperties => {
    const o = overrides?.["service-card"];
    if (!o) return {};
    const style: React.CSSProperties = {};
    if (subKey === "title") {
      if (o.titleFontSize) style.fontSize = o.titleFontSize;
      if (o.titleTextAlign) style.textAlign = o.titleTextAlign as any;
    } else if (subKey === "desc") {
      if (o.descFontSize) style.fontSize = o.descFontSize;
      if (o.descTextAlign) style.textAlign = o.descTextAlign as any;
    } else if (subKey === "price") {
      if (o.priceFontSize) style.fontSize = o.priceFontSize;
      if (o.priceTextAlign) style.textAlign = o.priceTextAlign as any;
    }
    return style;
  };

  const getWorkerLabel = (count: number): string => {
    const cardOverride = overrides?.["service-card"];
    if (cardOverride) {
      if (count === 1 && cardOverride.worker_label_singular) return cardOverride.worker_label_singular;
      if (count > 1 && cardOverride.worker_label_plural) return cardOverride.worker_label_plural;
    }
    return "";
  };

  const getFeaturedBadge = () => {
    const badge = overrides?.["featured-badge"];
    return {
      text: badge?.badgeText || "",
      bgColor: badge?.badgeBgColor || "",
      textColor: badge?.badgeTextColor || "",
      fontSize: badge?.badgeFontSize || "",
      icon: badge?.badgeIcon || "",
    };
  };

  const isHidden = (veId: string): boolean => {
    return overrides?.[veId]?.hidden === true;
  };

  return { overrides: overrides || {}, isLoading, getOverrideText, getOverrideStyle, getServiceSubStyle, getWorkerLabel, getFeaturedBadge, isHidden, TEXT_PROTECTED_VE_TYPES };
};

export { TEXT_PROTECTED_VE_TYPES };

// Helper to load/save overrides for a specific path (used by VisualEditor)
export const loadOverridesForPath = async (path: string): Promise<VisualOverrides> => {
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", getSettingsKey(path))
    .maybeSingle();
  if (error) throw error;
  if (!data?.value) return {};
  try {
    return JSON.parse(data.value);
  } catch {
    return {};
  }
};

export const saveOverridesForPath = async (path: string, overrides: VisualOverrides) => {
  const key = getSettingsKey(path);
  const jsonValue = JSON.stringify(overrides);

  const { data: existing } = await supabase
    .from("site_settings")
    .select("key")
    .eq("key", key)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("site_settings")
      .update({ value: jsonValue } as any)
      .eq("key", key);
  } else {
    await supabase
      .from("site_settings")
      .insert({ key, value: jsonValue } as any);
  }
};
