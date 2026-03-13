import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Eye, EyeOff, Pencil, Save, X, RotateCcw, Type, Palette, Move, Maximize, Navigation, Bold, RefreshCw, Sparkles, Star, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import type { VisualOverrides, VisualOverride } from "@/hooks/useVisualOverrides";
import { loadOverridesForPath, saveOverridesForPath, TEXT_PROTECTED_VE_TYPES } from "@/hooks/useVisualOverrides";

interface SelectedElement {
  veId: string;
  veType: string;
  tagName: string;
  currentText: string;
  rect: DOMRect;
}

interface ComputedDefaults {
  fontSize: string;
  fontWeight: string;
  color: string;
  backgroundColor: string;
  padding: string;
  margin: string;
  // service card sub-elements
  titleFontSize?: string;
  priceFontSize?: string;
  descFontSize?: string;
}

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "28px", "32px"];
const FONT_WEIGHTS = ["300", "400", "500", "600", "700"];

const rgbToHex = (rgb: string): string => {
  if (rgb.startsWith("#")) return rgb;
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return "#000000";
  const r = parseInt(match[1]).toString(16).padStart(2, "0");
  const g = parseInt(match[2]).toString(16).padStart(2, "0");
  const b = parseInt(match[3]).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`;
};

const roundFontSize = (px: string): string => {
  const num = parseFloat(px);
  if (isNaN(num)) return "16px";
  // Find closest from FONT_SIZES
  let closest = FONT_SIZES[0];
  let minDiff = Infinity;
  for (const s of FONT_SIZES) {
    const diff = Math.abs(parseFloat(s) - num);
    if (diff < minDiff) { minDiff = diff; closest = s; }
  }
  return closest;
};

const roundFontWeight = (fw: string): string => {
  const num = parseInt(fw);
  if (isNaN(num)) return "400";
  let closest = FONT_WEIGHTS[0];
  let minDiff = Infinity;
  for (const w of FONT_WEIGHTS) {
    const diff = Math.abs(parseInt(w) - num);
    if (diff < minDiff) { minDiff = diff; closest = w; }
  }
  return closest;
};

const VisualEditor = () => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [editMode, setEditMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [changes, setChanges] = useState<VisualOverrides>({});
  const [saving, setSaving] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [currentPath, setCurrentPath] = useState("/");
  const [existingOverrides, setExistingOverrides] = useState<VisualOverrides>({});
  const [computedDefaults, setComputedDefaults] = useState<ComputedDefaults | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    loadOverridesForPath(currentPath).then(setExistingOverrides).catch(() => setExistingOverrides({}));
  }, [currentPath]);

  const hasChanges = Object.keys(changes).length > 0;
  const mergedOverrides = { ...existingOverrides, ...changes };

  // Read computed styles from iframe element
  const readComputedStyles = useCallback((veId: string, veType: string) => {
    const iframeDoc = iframeRef.current?.contentDocument;
    if (!iframeDoc) return;
    const el = iframeDoc.querySelector(`[data-ve-id="${veId}"]`) as HTMLElement;
    if (!el) return;

    const iframeWin = iframeRef.current?.contentWindow;
    if (!iframeWin) return;

    const cs = iframeWin.getComputedStyle(el);
    const defaults: ComputedDefaults = {
      fontSize: roundFontSize(cs.fontSize),
      fontWeight: roundFontWeight(cs.fontWeight),
      color: rgbToHex(cs.color),
      backgroundColor: rgbToHex(cs.backgroundColor),
      padding: cs.padding,
      margin: cs.margin,
    };

    if (veType === "service-card") {
      const titleEl = el.querySelector("[data-ve-sub='title']") as HTMLElement;
      const priceEl = el.querySelector("[data-ve-sub='price']") as HTMLElement;
      const descEl = el.querySelector("[data-ve-sub='desc']") as HTMLElement;
      if (titleEl) defaults.titleFontSize = roundFontSize(iframeWin.getComputedStyle(titleEl).fontSize);
      if (priceEl) defaults.priceFontSize = roundFontSize(iframeWin.getComputedStyle(priceEl).fontSize);
      if (descEl) defaults.descFontSize = roundFontSize(iframeWin.getComputedStyle(descEl).fontSize);
    }

    setComputedDefaults(defaults);
  }, []);

  const detectIframePath = useCallback(() => {
    try {
      const iframeWin = iframeRef.current?.contentWindow;
      if (!iframeWin) return;
      const path = iframeWin.location.pathname;
      setCurrentPath((prev) => {
        if (prev !== path) {
          setSelectedElement(null);
          setChanges({});
          setComputedDefaults(null);
          return path;
        }
        return prev;
      });
    } catch { }
  }, []);

  const applyOverridesToIframe = useCallback(() => {
    const iframeDoc = iframeRef.current?.contentDocument;
    if (!iframeDoc) return;

    const allEditable = iframeDoc.querySelectorAll("[data-ve-id]");
    allEditable.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const veId = htmlEl.getAttribute("data-ve-id") || "";
      const veType = htmlEl.getAttribute("data-ve-type");
      const override = mergedOverrides[veId];
      const isProtected = TEXT_PROTECTED_VE_TYPES.has(veType || "");
      // NEVER override text content on protected elements (service cards)
      // Handle visibility
      if (override?.hidden) {
        htmlEl.style.display = "none";
      } else {
        htmlEl.style.removeProperty("display");
      }

      if (override?.text && veType === "text" && !isProtected) htmlEl.textContent = override.text;

      if (override?.fontSize) htmlEl.style.fontSize = override.fontSize;
      else htmlEl.style.removeProperty("font-size");
      if (override?.fontWeight) htmlEl.style.fontWeight = override.fontWeight;
      else htmlEl.style.removeProperty("font-weight");
      if (override?.color) htmlEl.style.color = override.color;
      else htmlEl.style.removeProperty("color");
      if (override?.backgroundColor) htmlEl.style.backgroundColor = override.backgroundColor;
      else htmlEl.style.removeProperty("background-color");
      if (override?.padding) htmlEl.style.padding = override.padding;
      else htmlEl.style.removeProperty("padding");
      if (override?.margin) htmlEl.style.margin = override.margin;
      else htmlEl.style.removeProperty("margin");
      if (override?.textAlign) htmlEl.style.textAlign = override.textAlign;
      else htmlEl.style.removeProperty("text-align");

      if (veType === "service-card" && override) {
        const titleEl = htmlEl.querySelector("[data-ve-sub='title']") as HTMLElement;
        const priceEl = htmlEl.querySelector("[data-ve-sub='price']") as HTMLElement;
        const descEl = htmlEl.querySelector("[data-ve-sub='desc']") as HTMLElement;
        if (titleEl) {
          if (override.titleFontSize) titleEl.style.fontSize = override.titleFontSize;
          if (override.titleTextAlign) titleEl.style.textAlign = override.titleTextAlign;
        }
        if (priceEl) {
          if (override.priceFontSize) priceEl.style.fontSize = override.priceFontSize;
          if (override.priceTextAlign) priceEl.style.textAlign = override.priceTextAlign;
        }
        if (descEl) {
          if (override.descFontSize) descEl.style.fontSize = override.descFontSize;
          if (override.descTextAlign) descEl.style.textAlign = override.descTextAlign;
        }
      }
    });
  }, [mergedOverrides]);

  const setupIframeHandlers = useCallback(() => {
    const iframeDoc = iframeRef.current?.contentDocument;
    if (!iframeDoc) return;

    const styleId = "ve-edit-styles";
    let styleEl = iframeDoc.getElementById(styleId) as HTMLStyleElement;
    if (!styleEl) {
      styleEl = iframeDoc.createElement("style");
      styleEl.id = styleId;
      iframeDoc.head.appendChild(styleEl);
    }

    if (editMode) {
      styleEl.textContent = `
        [data-ve-id] { cursor: pointer !important; transition: outline 0.15s ease, outline-offset 0.15s ease; }
        [data-ve-id]:hover { outline: 2px dashed hsl(var(--primary, 210 100% 50%)) !important; outline-offset: 2px !important; }
        [data-ve-id].ve-selected { outline: 3px solid hsl(var(--primary, 210 100% 50%)) !important; outline-offset: 2px !important; }
        [data-ve-id][contenteditable="true"] { outline: 3px solid hsl(142 76% 36%) !important; outline-offset: 2px !important; min-width: 20px; }
      `;

      const clickHandler = (e: Event) => {
        const target = (e.target as HTMLElement).closest("[data-ve-id]");
        if (!target) return;
        e.preventDefault();
        e.stopPropagation();

        iframeDoc.querySelectorAll(".ve-selected").forEach((el) => el.classList.remove("ve-selected"));
        iframeDoc.querySelectorAll("[contenteditable]").forEach((el) => el.removeAttribute("contenteditable"));

        target.classList.add("ve-selected");
        const veId = target.getAttribute("data-ve-id") || "";
        const veType = target.getAttribute("data-ve-type") || "";
        const isText = veType === "text";
        const isProtected = TEXT_PROTECTED_VE_TYPES.has(veType);

        // Only allow inline text editing for non-protected text elements
        if (isText && !isProtected) {
          (target as HTMLElement).contentEditable = "true";
          (target as HTMLElement).focus();
        }

        const sel: SelectedElement = {
          veId,
          veType,
          tagName: target.tagName.toLowerCase(),
          currentText: target.textContent || "",
          rect: target.getBoundingClientRect(),
        };
        setSelectedElement(sel);
        readComputedStyles(veId, veType);
      };

      const blurHandler = (e: Event) => {
        const target = e.target as HTMLElement;
        if (!target.getAttribute("data-ve-id")) return;
        const veId = target.getAttribute("data-ve-id") || "";
        const veType = target.getAttribute("data-ve-type") || "";
        const isText = veType === "text";
        const isProtected = TEXT_PROTECTED_VE_TYPES.has(veType);
        // Never save text overrides for protected elements (service cards etc.)
        if (isText && !isProtected && target.textContent) {
          setChanges((prev) => ({ ...prev, [veId]: { ...prev[veId], text: target.textContent || "" } }));
          setSelectedElement((prev) => prev ? { ...prev, currentText: target.textContent || "" } : null);
        }
      };

      iframeDoc.body.addEventListener("click", clickHandler, true);
      iframeDoc.body.addEventListener("blur", blurHandler, true);
      return () => {
        iframeDoc.body.removeEventListener("click", clickHandler, true);
        iframeDoc.body.removeEventListener("blur", blurHandler, true);
      };
    } else {
      styleEl.textContent = "";
      iframeDoc.querySelectorAll(".ve-selected").forEach((el) => el.classList.remove("ve-selected"));
      iframeDoc.querySelectorAll("[contenteditable]").forEach((el) => el.removeAttribute("contenteditable"));
      setSelectedElement(null);
      setComputedDefaults(null);
    }
  }, [editMode, readComputedStyles]);

  const handleIframeLoad = useCallback(() => {
    setIframeLoaded(true);
    detectIframePath();
  }, [detectIframePath]);

  useEffect(() => {
    if (iframeLoaded) {
      const cleanup = setupIframeHandlers();
      applyOverridesToIframe();
      return cleanup;
    }
  }, [iframeLoaded, editMode, setupIframeHandlers, applyOverridesToIframe]);

  useEffect(() => {
    if (iframeLoaded) applyOverridesToIframe();
  }, [changes, existingOverrides, iframeLoaded, applyOverridesToIframe]);

  useEffect(() => {
    if (!iframeLoaded) return;
    const interval = setInterval(detectIframePath, 500);
    return () => clearInterval(interval);
  }, [iframeLoaded, detectIframePath]);

  useEffect(() => {
    if (iframeLoaded) {
      const timeout = setTimeout(() => {
        setupIframeHandlers();
        applyOverridesToIframe();
      }, 300);
      return () => clearTimeout(timeout);
    }
  }, [currentPath, iframeLoaded]);

  const updateChange = (veId: string, prop: keyof VisualOverride, value: string | boolean) => {
    setChanges((prev) => ({ ...prev, [veId]: { ...prev[veId], [prop]: value || undefined } }));

    const iframeDoc = iframeRef.current?.contentDocument;
    if (!iframeDoc) return;
    const el = iframeDoc.querySelector(`[data-ve-id="${veId}"]`) as HTMLElement;
    if (!el) return;

    const isProtected = TEXT_PROTECTED_VE_TYPES.has(el.getAttribute("data-ve-type") || "");
    const strVal = String(value || "");

    if (prop === "hidden") {
      el.style.display = value ? "none" : "";
    } else if (prop === "text" && el.getAttribute("data-ve-type") === "text" && !isProtected) {
      el.textContent = strVal;
    } else if (prop === "fontSize") {
      el.style.fontSize = strVal;
    } else if (prop === "fontWeight") {
      el.style.fontWeight = strVal;
    } else if (prop === "color") {
      el.style.color = strVal;
    } else if (prop === "backgroundColor") {
      el.style.backgroundColor = strVal;
    } else if (prop === "padding") {
      el.style.padding = strVal;
    } else if (prop === "margin") {
      el.style.margin = strVal;
    } else if (prop === "textAlign") {
      el.style.textAlign = strVal;
    } else if (prop === "titleFontSize") {
      const sub = el.querySelector("[data-ve-sub='title']") as HTMLElement;
      if (sub) sub.style.fontSize = strVal;
    } else if (prop === "priceFontSize") {
      const sub = el.querySelector("[data-ve-sub='price']") as HTMLElement;
      if (sub) sub.style.fontSize = strVal;
    } else if (prop === "descFontSize") {
      const sub = el.querySelector("[data-ve-sub='desc']") as HTMLElement;
      if (sub) sub.style.fontSize = strVal;
    } else if (prop === "titleTextAlign") {
      const sub = el.querySelector("[data-ve-sub='title']") as HTMLElement;
      if (sub) sub.style.textAlign = strVal;
    } else if (prop === "descTextAlign") {
      const sub = el.querySelector("[data-ve-sub='desc']") as HTMLElement;
      if (sub) sub.style.textAlign = strVal;
    } else if (prop === "priceTextAlign") {
      const sub = el.querySelector("[data-ve-sub='price']") as HTMLElement;
      if (sub) sub.style.textAlign = strVal;
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const finalOverrides = { ...existingOverrides, ...changes };
      Object.keys(finalOverrides).forEach((key) => {
        const o = finalOverrides[key];
        if (!o.text && !o.fontSize && !o.fontWeight && !o.color && !o.backgroundColor && !o.padding && !o.margin && !o.textAlign && !o.hidden && !o.titleFontSize && !o.priceFontSize && !o.descFontSize && !o.titleTextAlign && !o.descTextAlign && !o.priceTextAlign && !o.worker_label_singular && !o.worker_label_plural && !o.badgeText && !o.badgeBgColor && !o.badgeTextColor && !o.badgeFontSize && !o.badgeIcon) {
          delete finalOverrides[key];
        }
      });
      await saveOverridesForPath(currentPath, finalOverrides);
      setChanges({});
      setExistingOverrides(finalOverrides);
      queryClient.invalidateQueries({ queryKey: ["visual-overrides", currentPath] });
      toast({ title: "✅ Changes saved!", description: `Overrides for "${currentPath}" saved successfully.` });
    } catch {
      toast({ title: "Error saving", description: "Failed to save changes.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setChanges({});
    setSelectedElement(null);
    setComputedDefaults(null);
    if (iframeRef.current) {
      setIframeLoaded(false);
      iframeRef.current.src = iframeRef.current.src;
    }
    toast({ title: "Changes discarded" });
  };

  const handleResetElement = () => {
    if (!selectedElement) return;
    const veId = selectedElement.veId;
    // Remove from changes and existing
    setChanges((prev) => {
      const next = { ...prev };
      delete next[veId];
      return next;
    });
    setExistingOverrides((prev) => {
      const next = { ...prev };
      delete next[veId];
      return next;
    });
    // Remove inline styles from iframe
    const iframeDoc = iframeRef.current?.contentDocument;
    if (iframeDoc) {
      const el = iframeDoc.querySelector(`[data-ve-id="${veId}"]`) as HTMLElement;
      if (el) {
        el.style.removeProperty("font-size");
        el.style.removeProperty("font-weight");
        el.style.removeProperty("color");
        el.style.removeProperty("background-color");
        el.style.removeProperty("padding");
        el.style.removeProperty("margin");
        // Sub elements
        el.querySelectorAll("[data-ve-sub]").forEach((sub) => {
          (sub as HTMLElement).style.removeProperty("font-size");
        });
      }
    }
    // Re-read computed defaults
    setTimeout(() => readComputedStyles(veId, selectedElement.veType), 50);
    toast({ title: "Element reset to default" });
  };

  const getVal = (prop: keyof VisualOverride): string => {
    if (!selectedElement) return "";
    const val = changes[selectedElement.veId]?.[prop] || existingOverrides[selectedElement.veId]?.[prop] || "";
    return String(val);
  };

  const getEffective = (prop: keyof VisualOverride, computedKey: keyof ComputedDefaults): string => {
    const override = getVal(prop);
    if (override) return override;
    return computedDefaults?.[computedKey] || "";
  };

  // Dropdown for font size
  const FontSizeSelect = ({ label, prop, computedKey }: { label: string; prop: keyof VisualOverride; computedKey: keyof ComputedDefaults }) => {
    const effective = getEffective(prop, computedKey);
    const hasOverride = !!getVal(prop);
    return (
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5" /> {label}
        </Label>
        <Select value={effective} onValueChange={(v) => updateChange(selectedElement!.veId, prop, v)}>
          <SelectTrigger className={`text-sm h-9 ${hasOverride ? "border-primary" : ""}`}>
            <SelectValue placeholder="Select size" />
          </SelectTrigger>
          <SelectContent>
            {FONT_SIZES.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  };

  // Dropdown for font weight
  const FontWeightSelect = ({ label, prop, computedKey }: { label: string; prop: keyof VisualOverride; computedKey: keyof ComputedDefaults }) => {
    const effective = getEffective(prop, computedKey);
    const hasOverride = !!getVal(prop);
    const weightLabels: Record<string, string> = { "300": "300 - Light", "400": "400 - Regular", "500": "500 - Medium", "600": "600 - Semi Bold", "700": "700 - Bold" };
    return (
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <Bold className="w-3.5 h-3.5" /> {label}
        </Label>
        <Select value={effective} onValueChange={(v) => updateChange(selectedElement!.veId, prop, v)}>
          <SelectTrigger className={`text-sm h-9 ${hasOverride ? "border-primary" : ""}`}>
            <SelectValue placeholder="Select weight" />
          </SelectTrigger>
          <SelectContent>
            {FONT_WEIGHTS.map((w) => (
              <SelectItem key={w} value={w}>{weightLabels[w] || w}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  };

  // Color picker
  const ColorPicker = ({ label, prop, computedKey, icon }: { label: string; prop: keyof VisualOverride; computedKey: keyof ComputedDefaults; icon?: React.ReactNode }) => {
    const effective = getEffective(prop, computedKey);
    const hasOverride = !!getVal(prop);
    return (
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          {icon || <Palette className="w-3.5 h-3.5" />} {label}
        </Label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={effective || "#000000"}
            onChange={(e) => updateChange(selectedElement!.veId, prop, e.target.value)}
            className="w-10 h-9 rounded-lg border border-input cursor-pointer p-0.5"
          />
          <span className={`text-xs font-mono px-2 py-1 rounded bg-muted ${hasOverride ? "text-primary font-semibold" : "text-muted-foreground"}`}>
            {effective || "—"}
          </span>
        </div>
      </div>
    );
  };

  // Text Align selector
  const TEXT_ALIGNS = [
    { value: "left", icon: <AlignLeft className="w-4 h-4" /> },
    { value: "center", icon: <AlignCenter className="w-4 h-4" /> },
    { value: "right", icon: <AlignRight className="w-4 h-4" /> },
  ];
  const TextAlignSelect = ({ label, prop }: { label: string; prop: keyof VisualOverride }) => {
    const current = getVal(prop) || "";
    return (
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <AlignLeft className="w-3.5 h-3.5" /> {label}
        </Label>
        <div className="flex gap-1">
          {TEXT_ALIGNS.map((a) => (
            <Button
              key={a.value}
              type="button"
              variant={current === a.value ? "default" : "outline"}
              size="icon"
              className="h-8 w-8"
              onClick={() => updateChange(selectedElement!.veId, prop, current === a.value ? "" : a.value)}
            >
              {a.icon}
            </Button>
          ))}
        </div>
      </div>
    );
  };

  const closeSelection = () => {
    setSelectedElement(null);
    setComputedDefaults(null);
    const iframeDoc = iframeRef.current?.contentDocument;
    iframeDoc?.querySelectorAll(".ve-selected").forEach((el) => el.classList.remove("ve-selected"));
    iframeDoc?.querySelectorAll("[contenteditable]").forEach((el) => el.removeAttribute("contenteditable"));
  };

  return (
    <div className="flex flex-col h-[calc(100vh-180px)]">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch checked={editMode} onCheckedChange={setEditMode} />
            <span className="text-sm font-medium flex items-center gap-1.5">
              {editMode ? <><Pencil className="w-4 h-4 text-primary" /> Edit Mode</> : <><Eye className="w-4 h-4 text-muted-foreground" /> Preview Mode</>}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 bg-secondary rounded-full text-xs text-muted-foreground">
            <Navigation className="w-3.5 h-3.5" />
            <span className="font-mono">{currentPath}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasChanges && (
            <>
              <Button variant="outline" size="sm" className="rounded-full gap-1.5" onClick={handleDiscard}>
                <RotateCcw className="w-4 h-4" /> Discard
              </Button>
              <Button size="sm" className="rounded-full gap-1.5" onClick={handleSave} disabled={saving}>
                <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Changes"}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-1 gap-4 min-h-0">
        {/* iframe preview */}
        <div className="flex-1 border rounded-xl overflow-hidden bg-background shadow-inner">
          <iframe
            ref={iframeRef}
            src="/"
            className="w-full h-full border-0"
            title="Site Preview"
            onLoad={handleIframeLoad}
          />
        </div>

        {/* Side Panel */}
        {editMode && (
          <div className="w-80 shrink-0 overflow-y-auto space-y-4">
            {/* Featured Badge Panel - always visible on /book */}
            {currentPath === "/book" && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-primary" /> Featured Service Badge
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Applies to all featured services</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5" /> Badge Text
                    </Label>
                    <Input
                      value={mergedOverrides["featured-badge"]?.badgeText || ""}
                      onChange={(e) => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeText: e.target.value || undefined } }))}
                      placeholder="الأكثر طلباً"
                      className="text-sm h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5" /> Background Color
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={mergedOverrides["featured-badge"]?.badgeBgColor || "#e0f2fe"}
                        onChange={(e) => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeBgColor: e.target.value } }))}
                        className="w-10 h-9 rounded-lg border border-input cursor-pointer p-0.5"
                      />
                      <span className="text-xs font-mono px-2 py-1 rounded bg-muted text-muted-foreground">
                        {mergedOverrides["featured-badge"]?.badgeBgColor || "default"}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5" /> Text Color
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={mergedOverrides["featured-badge"]?.badgeTextColor || "#0369a1"}
                        onChange={(e) => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeTextColor: e.target.value } }))}
                        className="w-10 h-9 rounded-lg border border-input cursor-pointer p-0.5"
                      />
                      <span className="text-xs font-mono px-2 py-1 rounded bg-muted text-muted-foreground">
                        {mergedOverrides["featured-badge"]?.badgeTextColor || "default"}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5" /> Font Size
                    </Label>
                    <Select
                      value={mergedOverrides["featured-badge"]?.badgeFontSize || "12px"}
                      onValueChange={(v) => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeFontSize: v } }))}
                    >
                      <SelectTrigger className="text-sm h-9">
                        <SelectValue placeholder="Select size" />
                      </SelectTrigger>
                      <SelectContent>
                        {FONT_SIZES.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Badge Icon / Emoji
                    </Label>
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-secondary/40 border border-border">
                      {["⭐", "🔥", "✨", "💎", "🏆", "👑", "❤️", "💯", "🎯", "⚡", "🌟", "🥇"].map((emoji) => {
                        const isSelected = (mergedOverrides["featured-badge"]?.badgeIcon || "") === emoji;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-all hover:scale-110 ${isSelected ? "bg-primary/20 ring-2 ring-primary shadow-sm" : "bg-background hover:bg-muted"}`}
                            onClick={() => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeIcon: emoji } }))}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className={`w-9 h-9 rounded-lg text-xs flex items-center justify-center transition-all hover:scale-110 ${!(mergedOverrides["featured-badge"]?.badgeIcon) ? "bg-primary/20 ring-2 ring-primary shadow-sm" : "bg-background hover:bg-muted"}`}
                        onClick={() => setChanges((prev) => ({ ...prev, "featured-badge": { ...prev["featured-badge"], ...existingOverrides["featured-badge"], badgeIcon: undefined } }))}
                        title="Default star icon"
                      >
                        <Star className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">Click to select. Last button = default icon.</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-1.5 text-destructive hover:text-destructive"
                    onClick={() => {
                      setChanges((prev) => { const next = { ...prev }; delete next["featured-badge"]; return next; });
                      setExistingOverrides((prev) => { const next = { ...prev }; delete next["featured-badge"]; return next; });
                      toast({ title: "Featured badge reset" });
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset Badge
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Element Editor Panel */}
            {selectedElement && computedDefaults && (
              <Card className="sticky top-0">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">Edit Element</CardTitle>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={closeSelection}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground font-mono">
                    {selectedElement.veId} &lt;{selectedElement.tagName}&gt;
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Visibility Toggle */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-secondary/50">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      {(mergedOverrides[selectedElement.veId]?.hidden) ? <EyeOff className="w-3.5 h-3.5 text-destructive" /> : <Eye className="w-3.5 h-3.5 text-green-600" />}
                      Visibility
                    </Label>
                    <Switch
                      checked={!(mergedOverrides[selectedElement.veId]?.hidden)}
                      onCheckedChange={(checked) => updateChange(selectedElement.veId, "hidden" as any, (!checked) as any)}
                    />
                  </div>

                  {/* Reset Button */}
                  <Button variant="outline" size="sm" className="w-full gap-1.5 text-destructive hover:text-destructive" onClick={handleResetElement}>
                    <RefreshCw className="w-3.5 h-3.5" /> Reset to Default
                  </Button>

                  <Separator />

                  {selectedElement.veType === "service-card" ? (
                    <>
                      <p className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-400 rounded-lg p-2">
                        ⚠️ Service names &amp; descriptions are managed by the translation system. Only visual styling can be changed here.
                      </p>
                      <FontSizeSelect label="Title Font Size" prop="titleFontSize" computedKey="titleFontSize" />
                      <TextAlignSelect label="Title Alignment" prop="titleTextAlign" />
                      <FontSizeSelect label="Price Font Size" prop="priceFontSize" computedKey="priceFontSize" />
                      <TextAlignSelect label="Price Alignment" prop="priceTextAlign" />
                      <FontSizeSelect label="Desc Font Size" prop="descFontSize" computedKey="descFontSize" />
                      <TextAlignSelect label="Desc Alignment" prop="descTextAlign" />
                      <Separator />
                      <FontWeightSelect label="Font Weight" prop="fontWeight" computedKey="fontWeight" />
                      <ColorPicker label="Text Color" prop="color" computedKey="color" />
                      <ColorPicker label="Card Background" prop="backgroundColor" computedKey="backgroundColor" />
                      <Separator />
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Worker Label (Singular)</Label>
                        <Input
                          value={getVal("worker_label_singular")}
                          onChange={(e) => updateChange(selectedElement.veId, "worker_label_singular", e.target.value)}
                          placeholder="عاملة / Worker"
                          className="text-sm h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Worker Label (Plural)</Label>
                        <Input
                          value={getVal("worker_label_plural")}
                          onChange={(e) => updateChange(selectedElement.veId, "worker_label_plural", e.target.value)}
                          placeholder="عاملات / Workers"
                          className="text-sm h-9"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Text */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Type className="w-3.5 h-3.5" /> Text Content
                        </Label>
                        <Input
                          value={getVal("text") || selectedElement.currentText}
                          onChange={(e) => updateChange(selectedElement.veId, "text", e.target.value)}
                          placeholder="Original text"
                          className="text-sm h-9"
                        />
                      </div>
                      <Separator />
                      <FontSizeSelect label="Font Size" prop="fontSize" computedKey="fontSize" />
                      <FontWeightSelect label="Font Weight" prop="fontWeight" computedKey="fontWeight" />
                      <ColorPicker label="Text Color" prop="color" computedKey="color" />
                      <Separator />
                      <ColorPicker label="Background" prop="backgroundColor" computedKey="backgroundColor" />
                      <Separator />
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Maximize className="w-3.5 h-3.5" /> Padding
                        </Label>
                        <Input value={getEffective("padding", "padding")} onChange={(e) => updateChange(selectedElement.veId, "padding", e.target.value)} className="text-sm h-9" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Move className="w-3.5 h-3.5" /> Margin
                        </Label>
                        <Input value={getEffective("margin", "margin")} onChange={(e) => updateChange(selectedElement.veId, "margin", e.target.value)} className="text-sm h-9" />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default VisualEditor;
