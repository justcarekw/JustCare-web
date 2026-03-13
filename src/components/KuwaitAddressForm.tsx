import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { kuwaitGovernorates, getGovernorateAreas } from "@/data/kuwait-areas";

export interface StructuredAddress {
  governorate: string;
  area: string;
  block: string;
  street: string;
  house: string;
  apartment: string;
  addressNotes: string;
}

interface Props {
  value: StructuredAddress;
  onChange: (addr: StructuredAddress) => void;
  language: "ar" | "en";
}

const KuwaitAddressForm = ({ value, onChange, language }: Props) => {
  const [govOpen, setGovOpen] = useState(false);
  const [areaOpen, setAreaOpen] = useState(false);
  const isRTL = language === "ar";

  const selectedGov = kuwaitGovernorates.find((g) => g.id === value.governorate);
  const areas = useMemo(() => getGovernorateAreas(value.governorate), [value.governorate]);
  const selectedArea = areas.find(
    (a) => a.name_en === value.area || a.name_ar === value.area
  );

  const update = (partial: Partial<StructuredAddress>) => {
    onChange({ ...value, ...partial });
  };

  const govLabel = selectedGov
    ? language === "ar" ? selectedGov.name_ar : selectedGov.name_en
    : language === "ar" ? "اختر المحافظة" : "Select governorate";

  const areaLabel = selectedArea
    ? language === "ar" ? selectedArea.name_ar : selectedArea.name_en
    : language === "ar" ? "اختر المنطقة" : "Select area";

  const formatPreview = () => {
    const parts: string[] = [];
    if (selectedGov) parts.push(language === "ar" ? selectedGov.name_ar : selectedGov.name_en);
    if (selectedArea) parts.push(language === "ar" ? selectedArea.name_ar : selectedArea.name_en);
    if (value.block) parts.push(`${language === "ar" ? "قطعة" : "Block"} ${value.block}`);
    if (value.street) parts.push(`${language === "ar" ? "شارع" : "St."} ${value.street}`);
    if (value.house) parts.push(`${language === "ar" ? "منزل" : "House"} ${value.house}`);
    if (value.apartment) parts.push(`${language === "ar" ? "شقة" : "Apt."} ${value.apartment}`);
    return parts.join(" – ");
  };

  const preview = formatPreview();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <MapPin className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">
          {language === "ar" ? "العنوان *" : "Address *"}
        </span>
      </div>

      {/* Governorate */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">
          {language === "ar" ? "المحافظة *" : "Governorate *"}
        </label>
        <Popover open={govOpen} onOpenChange={setGovOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={govOpen}
              className="w-full justify-between rounded-xl h-12 font-normal"
            >
              {govLabel}
              <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder={language === "ar" ? "ابحث عن المحافظة..." : "Search governorate..."} />
              <CommandList>
                <CommandEmpty>{language === "ar" ? "لا توجد نتائج" : "No results"}</CommandEmpty>
                <CommandGroup>
                  {kuwaitGovernorates.map((g) => (
                    <CommandItem
                      key={g.id}
                      value={`${g.name_ar} ${g.name_en}`}
                      onSelect={() => {
                        update({ governorate: g.id, area: "" });
                        setGovOpen(false);
                      }}
                    >
                      <Check className={cn("me-2 h-4 w-4", value.governorate === g.id ? "opacity-100" : "opacity-0")} />
                      {language === "ar" ? g.name_ar : g.name_en}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Area */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">
          {language === "ar" ? "المنطقة *" : "Area *"}
        </label>
        <Popover open={areaOpen} onOpenChange={setAreaOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={areaOpen}
              className="w-full justify-between rounded-xl h-12 font-normal"
              disabled={!value.governorate}
            >
              {areaLabel}
              <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder={language === "ar" ? "ابحث عن المنطقة..." : "Search area..."} />
              <CommandList>
                <CommandEmpty>{language === "ar" ? "لا توجد نتائج" : "No results"}</CommandEmpty>
                <CommandGroup>
                  {areas.map((a) => {
                    const areaKey = a.name_en;
                    const isSelected = value.area === areaKey;
                    return (
                      <CommandItem
                        key={areaKey}
                        value={`${a.name_ar} ${a.name_en}`}
                        onSelect={() => {
                          update({ area: areaKey });
                          setAreaOpen(false);
                        }}
                      >
                        <Check className={cn("me-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                        {language === "ar" ? a.name_ar : a.name_en}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Block & Street row */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            {language === "ar" ? "القطعة *" : "Block *"}
          </label>
          <Input
            value={value.block}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              update({ block: v });
            }}
            placeholder={language === "ar" ? "رقم القطعة" : "Block number"}
            inputMode="numeric"
            className="rounded-xl h-12"
            dir="ltr"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            {language === "ar" ? "الشارع *" : "Street *"}
          </label>
          <Input
            value={value.street}
            onChange={(e) => update({ street: e.target.value })}
            placeholder={language === "ar" ? "اسم أو رقم الشارع" : "Street name/number"}
            className="rounded-xl h-12"
          />
        </div>
      </div>

      {/* House & Apartment row */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            {language === "ar" ? "المنزل / المبنى *" : "House / Building *"}
          </label>
          <Input
            value={value.house}
            onChange={(e) => update({ house: e.target.value })}
            placeholder={language === "ar" ? "رقم المنزل" : "House number"}
            className="rounded-xl h-12"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            {language === "ar" ? "الشقة / الدور" : "Apt. / Floor"}
          </label>
          <Input
            value={value.apartment}
            onChange={(e) => update({ apartment: e.target.value })}
            placeholder={language === "ar" ? "اختياري" : "Optional"}
            className="rounded-xl h-12"
          />
        </div>
      </div>

      {/* Address notes */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">
          {language === "ar" ? "ملاحظات العنوان" : "Address Notes"}
        </label>
        <Textarea
          value={value.addressNotes}
          onChange={(e) => update({ addressNotes: e.target.value })}
          placeholder={language === "ar" ? "تفاصيل إضافية للوصول..." : "Additional directions..."}
          rows={2}
          maxLength={300}
          className="rounded-xl"
        />
      </div>

      {/* Live preview */}
      {preview && selectedGov && selectedArea && (
        <div className="p-3 rounded-xl bg-primary/5 border border-primary/20">
          <p className="text-xs font-medium text-muted-foreground mb-1">
            {language === "ar" ? "العنوان الكامل:" : "Full Address:"}
          </p>
          <p className="text-sm font-semibold text-foreground">{preview}</p>
        </div>
      )}
    </div>
  );
};

export default KuwaitAddressForm;

export const formatStructuredAddress = (addr: StructuredAddress, language: "ar" | "en"): string => {
  const gov = kuwaitGovernorates.find((g) => g.id === addr.governorate);
  const areas = gov ? getGovernorateAreas(gov.id) : [];
  const area = areas.find((a) => a.name_en === addr.area);

  const parts: string[] = [];
  if (gov) parts.push(language === "ar" ? gov.name_ar : gov.name_en);
  if (area) parts.push(language === "ar" ? area.name_ar : area.name_en);
  if (addr.block) parts.push(`${language === "ar" ? "قطعة" : "Block"} ${addr.block}`);
  if (addr.street) parts.push(`${language === "ar" ? "شارع" : "St."} ${addr.street}`);
  if (addr.house) parts.push(`${language === "ar" ? "منزل" : "House"} ${addr.house}`);
  if (addr.apartment) parts.push(`${language === "ar" ? "شقة" : "Apt."} ${addr.apartment}`);
  return parts.join(" – ");
};

export const isAddressValid = (addr: StructuredAddress): boolean => {
  return !!(
    addr.governorate &&
    addr.area &&
    addr.block.trim() &&
    addr.street.trim() &&
    addr.house.trim()
  );
};
