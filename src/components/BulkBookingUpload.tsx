import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Upload, AlertTriangle, Check, Users, Trash2, Loader2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { notifyTelegramNewBooking } from "@/lib/telegram";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import BulkUploadProgress, { UploadJob } from "@/components/BulkUploadProgress";

interface ParsedOrder {
  id: string;
  customerName: string;
  whatsappNumber: string;
  address: string;
  service: string;
  serviceId: string;
  workerCount: number;
  staffNames: string[];
  cleanerIds: string[];
  price: string;
  bookingDate: string;
  bookingTime: string;
  notes: string;
  bookingType: "one-time" | "subscription";
  errors: string[];
  orderSource: string; // track source per order
}

interface BulkBookingUploadProps {
  services: any[];
  cleaners: any[];
  bookingSources: any[];
  teams: any[];
  source: string;
  onDone: () => void;
}

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

function parseTextFile(
  text: string,
  services: any[],
  cleaners: any[]
): Omit<ParsedOrder, 'orderSource'>[] {
  const orders: Omit<ParsedOrder, 'orderSource'>[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim());

  const orderStarts: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^customer$/i.test(lines[i])) {
      orderStarts.push(i);
    }
  }

  if (orderStarts.length === 0) return [];

  for (let idx = 0; idx < orderStarts.length; idx++) {
    const start = orderStarts[idx];
    const end = idx + 1 < orderStarts.length ? orderStarts[idx + 1] : lines.length;
    const block = lines.slice(start, end);

    const order: Omit<ParsedOrder, 'orderSource'> = {
      id: generateId(),
      customerName: "",
      whatsappNumber: "",
      address: "",
      service: "",
      serviceId: "",
      workerCount: 1,
      staffNames: [],
      cleanerIds: [],
      price: "",
      bookingDate: "",
      bookingTime: "",
      notes: "",
      bookingType: "one-time",
      errors: [],
    };

    for (let i = 0; i < block.length; i++) {
      const line = block[i];
      const nextLine = i + 1 < block.length ? block[i + 1] : "";

      if (/^customer$/i.test(line)) {
        order.customerName = nextLine;
        i++;
      } else if (/^phone$/i.test(line)) {
        let phone = nextLine.replace(/\s+/g, "");
        if (phone && !phone.startsWith("+")) {
          if (phone.startsWith("965")) phone = "+" + phone;
          else phone = "+965" + phone;
        }
        order.whatsappNumber = phone;
        i++;
      } else if (/^address$/i.test(line)) {
        order.address = nextLine;
        i++;
      } else if (/^area$/i.test(line)) {
        if (nextLine) {
          order.address = order.address
            ? `${order.address}, ${nextLine}`
            : nextLine;
        }
        i++;
      } else if (/^service$/i.test(line)) {
        order.service = nextLine;
        const hoursMatch = nextLine.match(/(\d+)\s*h/i);
        if (hoursMatch) {
          const hours = parseInt(hoursMatch[1]);
          const matched = services.find(
            (s: any) => s.show_in_manual !== false && Number(s.duration_hours) === hours
          );
          if (matched) {
            order.serviceId = matched.id;
          } else {
            order.errors.push(`No active service found for "${nextLine}"`);
          }
        } else {
          const matched = services.find(
            (s: any) =>
              s.show_in_manual !== false &&
              s.name.toLowerCase().includes(nextLine.toLowerCase())
          );
          if (matched) order.serviceId = matched.id;
          else order.errors.push(`Could not match service "${nextLine}"`);
        }
        i++;
      } else if (/^workers$/i.test(line)) {
        const countMatch = nextLine.match(/x?(\d+)/i);
        if (countMatch) order.workerCount = parseInt(countMatch[1]);
        i++;
      } else if (/^staff\s*\d*$/i.test(line)) {
        const staffName = nextLine.trim();
        if (staffName) {
          order.staffNames.push(staffName);
          const matched = cleaners.find(
            (c: any) =>
              c.is_active &&
              (c.name.toLowerCase() === staffName.toLowerCase() ||
                c.name.toLowerCase().includes(staffName.toLowerCase().replace(/\s*hc\s*/i, "").trim()) ||
                staffName.toLowerCase().includes(c.name.toLowerCase().split(" ")[0].toLowerCase()))
          );
          if (matched) {
            order.cleanerIds.push(matched.id);
          } else {
            order.errors.push(`Worker "${staffName}" not found`);
          }
        }
        i++;
      } else if (/^total$/i.test(line)) {
        const priceMatch = nextLine.match(/([\d.]+)/);
        if (priceMatch) order.price = priceMatch[1];
        i++;
      } else if (/^date$/i.test(line)) {
        order.bookingDate = parseDateString(nextLine);
        i++;
      } else if (/^time$/i.test(line)) {
        order.bookingTime = parseTimeString(nextLine);
        i++;
      } else if (/^bookingtype$/i.test(line) || /^booking\s*type$/i.test(line)) {
        const val = nextLine.trim().toLowerCase();
        if (val === "session" || val === "subscription" || val === "monthly") {
          order.bookingType = "subscription";
        }
        i++;
      }
    }

    if (order.bookingType === "subscription" && order.service) {
      const subService = services.find(
        (s: any) =>
          s.show_in_manual !== false &&
          s.service_type === "subscription" &&
          (s.name.toLowerCase().includes(order.service.toLowerCase()) ||
            (order.service.match(/(\d+)\s*h/i) && Number(s.duration_per_visit || s.duration_hours) === parseInt(order.service.match(/(\d+)\s*h/i)![1])))
      );
      if (subService) {
        order.serviceId = subService.id;
      } else {
        const anySub = services.find((s: any) => s.show_in_manual !== false && s.service_type === "subscription");
        if (anySub) order.serviceId = anySub.id;
      }
    }

    if (!order.price && order.serviceId) {
      const svc = services.find((s: any) => s.id === order.serviceId);
      if (svc) order.price = Number(svc.price).toString();
    }

    if (!order.customerName) order.errors.push("Missing customer name");
    if (!order.whatsappNumber) order.errors.push("Missing phone number");
    if (!order.serviceId) {
      if (!order.errors.some((e) => e.includes("service")))
        order.errors.push("Service not matched");
    }

    orders.push(order);
  }

  return orders;
}

function parseDateString(str: string): string {
  if (!str) return "";
  const cleaned = str.replace(/\s+/g, " ").trim();
  
  // 1. ISO format: 2022-03-15
  const isoMatch = cleaned.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
  }

  const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const monthShort = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const lower = cleaned.toLowerCase();

  // Strip day names (Monday, Tuesday, etc.) — they're informational only
  const withoutDayName = lower.replace(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday),?\s*/gi, "").trim();

  // Remove ordinal suffixes: 1st, 2nd, 3rd, 4th, 21st, etc.
  const withoutOrdinals = withoutDayName.replace(/(\d+)\s*(?:st|nd|rd|th)\b/gi, "$1");

  // 2. Try "Month Day, Year" or "Month Day Year" — e.g. "March 3, 2022"
  for (let m = 0; m < monthNames.length; m++) {
    const mFull = monthNames[m];
    const mShort = monthShort[m];
    // Match: March 3, 2022 OR Mar 3 2022
    const patternMDY = new RegExp(`(?:${mFull}|${mShort})\\.?\\s+(\\d{1,2})[,\\s]+(\\d{4})`, "i");
    const matchMDY = withoutOrdinals.match(patternMDY);
    if (matchMDY) {
      const day = parseInt(matchMDY[1]);
      const year = parseInt(matchMDY[2]);
      if (day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
        return `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }

  // 3. Try "Day Month Year" — e.g. "3 March 2022" or "3 Mar, 2022"
  for (let m = 0; m < monthNames.length; m++) {
    const mFull = monthNames[m];
    const mShort = monthShort[m];
    const patternDMY = new RegExp(`(\\d{1,2})\\s+(?:${mFull}|${mShort})\\.?[,\\s]+(\\d{4})`, "i");
    const matchDMY = withoutOrdinals.match(patternDMY);
    if (matchDMY) {
      const day = parseInt(matchDMY[1]);
      const year = parseInt(matchDMY[2]);
      if (day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
        return `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }

  // 4. Try "Month Day" without year (assume current year) — e.g. "March 3"
  for (let m = 0; m < monthNames.length; m++) {
    const mFull = monthNames[m];
    const mShort = monthShort[m];
    const patternMD = new RegExp(`(?:${mFull}|${mShort})\\.?\\s+(\\d{1,2})\\b`, "i");
    const matchMD = withoutOrdinals.match(patternMD);
    if (matchMD) {
      const day = parseInt(matchMD[1]);
      if (day >= 1 && day <= 31) {
        const year = new Date().getFullYear();
        return `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
    // Also "Day Month" without year
    const patternDM = new RegExp(`(\\d{1,2})\\s+(?:${mFull}|${mShort})\\.?\\b`, "i");
    const matchDM = withoutOrdinals.match(patternDM);
    if (matchDM) {
      const day = parseInt(matchDM[1]);
      if (day >= 1 && day <= 31) {
        const year = new Date().getFullYear();
        return `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }

  // 5. Numeric formats: DD/MM/YYYY or DD-MM-YYYY (Kuwait standard = day first)
  const numericMatch = cleaned.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (numericMatch) {
    let d = parseInt(numericMatch[1]);
    let m = parseInt(numericMatch[2]);
    const y = parseInt(numericMatch[3]);
    // Intelligent swap: if first number > 12, it must be a day
    // If second number > 12, it must be a day (so first is month — MM/DD/YYYY)
    if (d > 12 && m <= 12) {
      // Already DD/MM/YYYY — correct
    } else if (m > 12 && d <= 12) {
      // Actually MM/DD/YYYY — swap
      [d, m] = [m, d];
    }
    // else both <= 12: assume DD/MM/YYYY (Kuwait default)
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1900 && y <= 2100) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // 6. Numeric short: DD/MM/YY
  const shortYearMatch = cleaned.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2})\b/);
  if (shortYearMatch) {
    let d = parseInt(shortYearMatch[1]);
    let m = parseInt(shortYearMatch[2]);
    let y = parseInt(shortYearMatch[3]);
    y = y < 50 ? 2000 + y : 1900 + y;
    if (d > 12 && m <= 12) { /* DD/MM */ }
    else if (m > 12 && d <= 12) { [d, m] = [m, d]; }
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  return "";
}

function parseTimeString(str: string): string {
  if (!str) return "";
  const timeMatch = str.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1]);
    const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
    const ampm = timeMatch[3]?.toLowerCase();
    if (ampm === "pm" && hours < 12) hours += 12;
    if (ampm === "am" && hours === 12) hours = 0;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }
  return "";
}

function parseCSVFile(
  text: string,
  services: any[],
  cleaners: any[]
): Omit<ParsedOrder, 'orderSource'>[] {
  const orders: Omit<ParsedOrder, 'orderSource'>[] = [];
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) return orders; // need header + at least 1 row

  // Parse CSV respecting quoted fields
  const parseCSVLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ""));

  // Map common header names to our fields
  const findCol = (keywords: string[]) => headers.findIndex(h => keywords.some(k => h.includes(k)));
  const colCustomer = findCol(["customer", "name", "clientname", "customername"]);
  const colPhone = findCol(["phone", "whatsapp", "mobile", "number"]);
  const colAddress = findCol(["address", "location"]);
  const colArea = findCol(["area", "zone", "block"]);
  const colService = findCol(["service", "servicename", "package"]);
  const colWorkers = findCol(["workers", "workercount", "staff", "maids"]);
  const colStaff = findCol(["staffname", "staffnames", "cleanername", "workername"]);
  const colPrice = findCol(["price", "total", "amount", "cost"]);
  const colDate = findCol(["date", "bookingdate", "servicedate"]);
  const colTime = findCol(["time", "bookingtime", "servicetime"]);
  const colType = findCol(["type", "bookingtype", "servicetype"]);
  const colNotes = findCol(["notes", "note", "comment", "remarks"]);

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.every(c => !c)) continue; // skip empty rows

    const order: Omit<ParsedOrder, 'orderSource'> = {
      id: generateId(),
      customerName: colCustomer >= 0 ? (cols[colCustomer] || "") : "",
      whatsappNumber: "",
      address: "",
      service: "",
      serviceId: "",
      workerCount: 1,
      staffNames: [],
      cleanerIds: [],
      price: "",
      bookingDate: "",
      bookingTime: "",
      notes: colNotes >= 0 ? (cols[colNotes] || "") : "",
      bookingType: "one-time",
      errors: [],
    };

    // Phone
    if (colPhone >= 0 && cols[colPhone]) {
      let phone = cols[colPhone].replace(/\s+/g, "");
      if (phone && !phone.startsWith("+")) {
        if (phone.startsWith("965")) phone = "+" + phone;
        else phone = "+965" + phone;
      }
      order.whatsappNumber = phone;
    }

    // Address + Area
    if (colAddress >= 0) order.address = cols[colAddress] || "";
    if (colArea >= 0 && cols[colArea]) {
      order.address = order.address ? `${order.address}, ${cols[colArea]}` : cols[colArea];
    }

    // Service
    if (colService >= 0 && cols[colService]) {
      order.service = cols[colService];
      const svcText = cols[colService];
      const hoursMatch = svcText.match(/(\d+)\s*h/i);
      if (hoursMatch) {
        const hours = parseInt(hoursMatch[1]);
        const matched = services.find((s: any) => s.show_in_manual !== false && Number(s.duration_hours) === hours);
        if (matched) order.serviceId = matched.id;
        else order.errors.push(`No active service found for "${svcText}"`);
      } else {
        const matched = services.find((s: any) => s.show_in_manual !== false && s.name.toLowerCase().includes(svcText.toLowerCase()));
        if (matched) order.serviceId = matched.id;
        else order.errors.push(`Could not match service "${svcText}"`);
      }
    }

    // Workers
    if (colWorkers >= 0 && cols[colWorkers]) {
      const countMatch = cols[colWorkers].match(/(\d+)/);
      if (countMatch) order.workerCount = parseInt(countMatch[1]);
    }

    // Staff names (comma-separated in one cell)
    if (colStaff >= 0 && cols[colStaff]) {
      const names = cols[colStaff].split(/[,;]/).map(n => n.trim()).filter(Boolean);
      for (const staffName of names) {
        order.staffNames.push(staffName);
        const matched = cleaners.find((c: any) =>
          c.is_active &&
          (c.name.toLowerCase() === staffName.toLowerCase() ||
            c.name.toLowerCase().includes(staffName.toLowerCase().replace(/\s*hc\s*/i, "").trim()) ||
            staffName.toLowerCase().includes(c.name.toLowerCase().split(" ")[0].toLowerCase()))
        );
        if (matched) order.cleanerIds.push(matched.id);
        else order.errors.push(`Worker "${staffName}" not found`);
      }
    }

    // Price
    if (colPrice >= 0 && cols[colPrice]) {
      const priceMatch = cols[colPrice].match(/([\d.]+)/);
      if (priceMatch) order.price = priceMatch[1];
    }

    // Date & Time
    if (colDate >= 0 && cols[colDate]) order.bookingDate = parseDateString(cols[colDate]);
    if (colTime >= 0 && cols[colTime]) order.bookingTime = parseTimeString(cols[colTime]);

    // Booking type
    if (colType >= 0 && cols[colType]) {
      const val = cols[colType].toLowerCase();
      if (val === "session" || val === "subscription" || val === "monthly") {
        order.bookingType = "subscription";
      }
    }

    // Subscription service matching (same as text parser)
    if (order.bookingType === "subscription" && order.service) {
      const subService = services.find((s: any) =>
        s.show_in_manual !== false && s.service_type === "subscription" &&
        (s.name.toLowerCase().includes(order.service.toLowerCase()) ||
          (order.service.match(/(\d+)\s*h/i) && Number(s.duration_per_visit || s.duration_hours) === parseInt(order.service.match(/(\d+)\s*h/i)![1])))
      );
      if (subService) order.serviceId = subService.id;
      else {
        const anySub = services.find((s: any) => s.show_in_manual !== false && s.service_type === "subscription");
        if (anySub) order.serviceId = anySub.id;
      }
    }

    // Default price from service
    if (!order.price && order.serviceId) {
      const svc = services.find((s: any) => s.id === order.serviceId);
      if (svc) order.price = Number(svc.price).toString();
    }

    // Validation
    if (!order.customerName) order.errors.push("Missing customer name");
    if (!order.whatsappNumber) order.errors.push("Missing phone number");
    if (!order.serviceId && !order.errors.some(e => e.includes("service"))) order.errors.push("Service not matched");

    orders.push(order);
  }

  return orders;
}

function sortOrdersByDate(orders: ParsedOrder[]): ParsedOrder[] {
  return [...orders].sort((a, b) => {
    const dateA = a.bookingDate || "9999-12-31";
    const dateB = b.bookingDate || "9999-12-31";
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const timeA = a.bookingTime || "00:00";
    const timeB = b.bookingTime || "00:00";
    return timeA.localeCompare(timeB);
  });
}

export default function BulkBookingUpload({
  services,
  cleaners,
  bookingSources,
  teams,
  source,
  onDone,
}: BulkBookingUploadProps) {
  const [orders, setOrders] = useState<ParsedOrder[]>([]);
  const [globalStatus, setGlobalStatus] = useState("confirmed");
  const [saving, setSaving] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [showProgress, setShowProgress] = useState(false);
  const [addMoreSource, setAddMoreSource] = useState(source);
  const [showAddMore, setShowAddMore] = useState(false);
  const cancelledRef = useRef(false);
  const savingRef = useRef(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  // Get unique sources from current orders
  const usedSources = [...new Set(orders.map(o => o.orderSource))];

  // Get source color from bookingSources
  const getSourceColor = (sourceName: string) => {
    const bs = bookingSources.find(b => b.name === sourceName);
    return bs?.color || "#3B82F6";
  };

  // Count orders per source
  const sourceCounts = usedSources.map(s => ({
    name: s,
    count: orders.filter(o => o.orderSource === s).length,
    color: getSourceColor(s),
  }));

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, uploadSource?: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const theSource = uploadSource || source;
    const isCSV = file.name.toLowerCase().endsWith(".csv");
    setParsing(true);
    setParseProgress(10);
    const reader = new FileReader();
    reader.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setParseProgress(Math.round((ev.loaded / ev.total) * 60));
      }
    };
    reader.onload = (ev) => {
      setParseProgress(70);
      const text = ev.target?.result as string;
      setTimeout(() => {
        setParseProgress(85);
        const parsed = isCSV
          ? parseCSVFile(text, services, cleaners)
          : parseTextFile(text, services, cleaners);
        // Add source to each order
        const withSource: ParsedOrder[] = parsed.map(o => ({ ...o, orderSource: theSource }));
        
        // Merge with existing orders and re-sort
        setOrders(prev => {
          const merged = [...prev, ...withSource];
          return sortOrdersByDate(merged);
        });
        
        setParseProgress(100);
        setUploaded(true);
        setParsing(false);
        setShowAddMore(false);
      }, 100);
    };
    reader.readAsText(file);
    // Reset the input so the same file can be re-uploaded
    e.target.value = "";
  };

  const updateOrder = (id: string, field: keyof ParsedOrder, value: any) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const updated = { ...o, [field]: value };
        const errors: string[] = [];
        if (!updated.customerName) errors.push("Missing customer name");
        if (!updated.whatsappNumber) errors.push("Missing phone number");
        if (!updated.serviceId) errors.push("Service not matched");
        updated.errors = errors;
        return updated;
      })
    );
  };

  const removeOrder = (id: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== id));
  };

  const hasAnyErrors = orders.some((o) => o.errors.length > 0);

  const processOneOrder = async (order: ParsedOrder, preAssignedRef?: string): Promise<void> => {
    if (preAssignedRef) {
      const bookingDate = order.bookingDate || new Date().toISOString().split("T")[0];
      const bookingTime = order.bookingTime || "09:00";
      
      const { data: insertData, error: insertError } = await supabase
        .from("bookings")
        .insert({
          customer_name: order.customerName.trim(),
          whatsapp_number: order.whatsappNumber.trim(),
          service_id: order.serviceId,
          cleaner_id: order.cleanerIds.length > 0 ? order.cleanerIds[0] : null,
          booking_date: bookingDate,
          booking_time: bookingTime,
          price: parseFloat(order.price) || 0,
          worker_count: order.workerCount,
          notes: order.notes.trim() || null,
          address: order.address.trim() || null,
          booking_source: order.orderSource !== "online" ? order.orderSource : "online",
          reference_number: preAssignedRef,
          status: globalStatus || "pending",
        })
        .select("id")
        .single();
      
      if (insertError) throw insertError;
      const bookingId = insertData.id;

      if (order.cleanerIds.length > 0) {
        const workerRows = order.cleanerIds.map(cid => ({ booking_id: bookingId, cleaner_id: cid }));
        await supabase.from("booking_workers").insert(workerRows);
      }

      const matchedSvc = services.find((s: any) => s.id === order.serviceId);
      if (order.bookingType === "subscription" && matchedSvc?.service_type === "subscription" && matchedSvc?.visits_count > 1) {
        const visits = Array.from({ length: matchedSvc.visits_count }, (_, i) => {
          const d = new Date(bookingDate);
          d.setDate(d.getDate() + i * 7);
          return { booking_id: bookingId, visit_date: d.toISOString().split("T")[0], visit_time: bookingTime, status: "pending" };
        });
        await supabase.from("booking_visits" as any).insert(visits);
      }

      notifyTelegramNewBooking(bookingId);
      return;
    }

    const { data, error } = await supabase.rpc("create_public_booking", {
      p_customer_name: order.customerName.trim(),
      p_whatsapp_number: order.whatsappNumber.trim(),
      p_service_id: order.serviceId,
      p_cleaner_id: order.cleanerIds.length > 0 ? order.cleanerIds[0] : (null as any),
      p_cleaner_ids: order.cleanerIds.length > 0 ? order.cleanerIds : (null as any),
      p_booking_date: order.bookingDate || new Date().toISOString().split("T")[0],
      p_booking_time: order.bookingTime || "09:00",
      p_price: parseFloat(order.price) || 0,
      p_worker_count: order.workerCount,
      p_notes: order.notes.trim() || null,
      p_address: order.address.trim() || null,
      p_booking_source: order.orderSource,
    });
    if (error) throw error;
    if (data && data[0]?.booking_id) {
      const updates: any = {};
      if (order.orderSource !== "online") updates.booking_source = order.orderSource;
      if (globalStatus !== "pending") updates.status = globalStatus;
      if (Object.keys(updates).length > 0) {
        await supabase.from("bookings").update(updates).eq("id", data[0].booking_id);
      }
      const matchedSvc = services.find((s: any) => s.id === order.serviceId);
      if (order.bookingType === "subscription" && matchedSvc?.service_type === "subscription" && matchedSvc?.visits_count > 1) {
        const bookingDate = order.bookingDate || new Date().toISOString().split("T")[0];
        const bookingTime = order.bookingTime || "09:00";
        const visits = Array.from({ length: matchedSvc.visits_count }, (_, i) => {
          const d = new Date(bookingDate);
          d.setDate(d.getDate() + i * 7);
          return { booking_id: data[0].booking_id, visit_date: d.toISOString().split("T")[0], visit_time: bookingTime, status: "pending" };
        });
        await supabase.from("booking_visits" as any).insert(visits);
      }
      notifyTelegramNewBooking(data[0].booking_id);
    }
  };

  const runBulkUpload = useCallback(async (ordersToProcess: ParsedOrder[]) => {
    cancelledRef.current = false;
    savingRef.current = true;
    setSaving(true);
    setShowProgress(true);

    const sortedOrders = sortOrdersByDate(ordersToProcess);
    const validOrders = sortedOrders.filter(o => o.errors.length === 0);

    let currentMax = 0;
    try {
      const { data: maxData } = await supabase
        .from("bookings")
        .select("reference_number")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (maxData) {
        for (const row of maxData) {
          const ref = row.reference_number ?? "";
          const num = parseInt(ref.replace("HC-#", "").replace("HC-", ""));
          if (!isNaN(num) && num > currentMax) currentMax = num;
        }
      }
    } catch {}

    const orderRefs = new Map<string, string>();
    validOrders.forEach((order, idx) => {
      orderRefs.set(order.id, `HC-#${currentMax + idx + 1}`);
    });

    const initialJobs: UploadJob[] = sortedOrders.map((o) => ({
      id: o.id,
      label: o.customerName || `Order ${o.id}`,
      status: o.errors.length > 0 ? "failed" as const : "pending" as const,
      error: o.errors.length > 0 ? o.errors.join(", ") : undefined,
    }));
    setUploadJobs(initialJobs);

    const jobsCopy = [...initialJobs];

    for (const order of validOrders) {
      const jobIdx = jobsCopy.findIndex(j => j.id === order.id);
      if (jobIdx !== -1) jobsCopy[jobIdx] = { ...jobsCopy[jobIdx], status: "uploading" };
    }
    setUploadJobs([...jobsCopy]);

    const BATCH_SIZE = 25;
    for (let batchStart = 0; batchStart < validOrders.length; batchStart += BATCH_SIZE) {
      if (cancelledRef.current) break;

      const batch = validOrders.slice(batchStart, batchStart + BATCH_SIZE);
      const batchRows = batch.map((order) => ({
        customer_name: order.customerName.trim(),
        whatsapp_number: order.whatsappNumber.trim(),
        service_id: order.serviceId,
        cleaner_id: order.cleanerIds.length > 0 ? order.cleanerIds[0] : null,
        booking_date: order.bookingDate || new Date().toISOString().split("T")[0],
        booking_time: order.bookingTime || "09:00",
        price: parseFloat(order.price) || 0,
        worker_count: order.workerCount,
        notes: order.notes.trim() || null,
        address: order.address.trim() || null,
        booking_source: order.orderSource !== "online" ? order.orderSource : "online",
        reference_number: orderRefs.get(order.id),
        status: globalStatus || "pending",
      }));

      const { data: insertedBookings, error: batchInsertError } = await supabase
        .from("bookings")
        .insert(batchRows)
        .select("id, reference_number");

      if (batchInsertError || !insertedBookings) {
        const results = await Promise.allSettled(
          batch.map((order) => processOneOrder(order, orderRefs.get(order.id)))
        );

        results.forEach((result, i) => {
          const order = batch[i];
          const jobIdx = jobsCopy.findIndex((j) => j.id === order.id);
          if (jobIdx === -1) return;
          if (result.status === "fulfilled") {
            jobsCopy[jobIdx] = { ...jobsCopy[jobIdx], status: "success" };
          } else {
            jobsCopy[jobIdx] = {
              ...jobsCopy[jobIdx],
              status: "failed",
              error: (result.reason as any)?.message || "Unknown error",
            };
          }
        });

        setUploadJobs([...jobsCopy]);
        continue;
      }

      const bookingIdByRef = new Map<string, string>();
      for (const row of insertedBookings) {
        if (row.reference_number && row.id) {
          bookingIdByRef.set(row.reference_number, row.id);
        }
      }

      const workerRows = batch.flatMap((order) => {
        const ref = orderRefs.get(order.id);
        const bookingId = ref ? bookingIdByRef.get(ref) : undefined;
        if (!bookingId || order.cleanerIds.length === 0) return [];
        return order.cleanerIds.map((cleanerId) => ({ booking_id: bookingId, cleaner_id: cleanerId }));
      });

      if (workerRows.length > 0) {
        const { error: workerError } = await supabase.from("booking_workers").insert(workerRows);
        if (workerError) {
          console.error("Bulk worker insert failed:", workerError);
        }
      }

      const visitRows = batch.flatMap((order) => {
        const ref = orderRefs.get(order.id);
        const bookingId = ref ? bookingIdByRef.get(ref) : undefined;
        if (!bookingId || order.bookingType !== "subscription") return [];

        const matchedSvc = services.find((s: any) => s.id === order.serviceId);
        if (!matchedSvc || matchedSvc.service_type !== "subscription" || matchedSvc.visits_count <= 1) return [];

        const bookingDate = order.bookingDate || new Date().toISOString().split("T")[0];
        const bookingTime = order.bookingTime || "09:00";

        return Array.from({ length: matchedSvc.visits_count }, (_, i) => {
          const d = new Date(bookingDate);
          d.setDate(d.getDate() + i * 7);
          return {
            booking_id: bookingId,
            visit_date: d.toISOString().split("T")[0],
            visit_time: bookingTime,
            status: "pending",
          };
        });
      });

      if (visitRows.length > 0) {
        const { error: visitError } = await supabase.from("booking_visits" as any).insert(visitRows as any);
        if (visitError) {
          console.error("Bulk visit insert failed:", visitError);
        }
      }

      for (const row of insertedBookings) {
        if (row.id) void notifyTelegramNewBooking(row.id);
      }

      for (const order of batch) {
        const jobIdx = jobsCopy.findIndex((j) => j.id === order.id);
        if (jobIdx !== -1) {
          jobsCopy[jobIdx] = { ...jobsCopy[jobIdx], status: "success" };
        }
      }

      setUploadJobs([...jobsCopy]);
    }

    if (cancelledRef.current) {
      for (let i = 0; i < jobsCopy.length; i++) {
        if (jobsCopy[i].status === "uploading" || jobsCopy[i].status === "pending") {
          jobsCopy[i] = { ...jobsCopy[i], status: "failed", error: "Cancelled" };
        }
      }
      setUploadJobs([...jobsCopy]);
    }

    savingRef.current = false;
    setSaving(false);
    qc.invalidateQueries({ queryKey: ["admin-bookings"] });

    const successCount = jobsCopy.filter(j => j.status === "success").length;
    const failCount = jobsCopy.filter(j => j.status === "failed").length;
    toast({
      title: "Bulk Import Complete",
      description: `${successCount} created${failCount > 0 ? `, ${failCount} failed` : ""}`,
    });
  }, [globalStatus, services, qc, toast]);

  const submitAll = () => {
    if (orders.length === 0 || savingRef.current) return;
    runBulkUpload(orders);
  };

  const handleCancel = () => {
    cancelledRef.current = true;
  };

  const handleRetryFailed = () => {
    const failedOrders = orders.filter((o) => {
      const job = uploadJobs.find(j => j.id === o.id);
      return job?.status === "failed" && o.errors.length === 0;
    });
    if (failedOrders.length > 0) {
      runBulkUpload(failedOrders);
    }
  };

  const handleProgressClose = () => {
    setShowProgress(false);
    const allSuccess = uploadJobs.every(j => j.status === "success" || (j.status === "failed" && orders.find(o => o.id === j.id)?.errors.length));
    if (allSuccess) onDone();
  };

  if (!uploaded) {
    return (
      <div className="space-y-4 pt-2">
        <div className="border-2 border-dashed border-border rounded-xl p-8 text-center space-y-3">
          {parsing ? (
            <>
              <Loader2 className="w-10 h-10 mx-auto text-primary animate-spin" />
              <p className="text-sm font-medium text-foreground">
                {parseProgress < 70 ? "Reading file..." : parseProgress < 100 ? "Parsing bookings..." : "Done!"}
              </p>
              <Progress value={parseProgress} className="h-2 max-w-[200px] mx-auto" />
              <p className="text-xs text-muted-foreground">{parseProgress}%</p>
            </>
          ) : (
            <>
              <Upload className="w-10 h-10 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Upload a .txt or .csv file with booking data
              </p>
              <label className="inline-block">
                <input
                  type="file"
                  accept=".txt,.text,.csv"
                  onChange={(e) => handleFileUpload(e)}
                  className="hidden"
                />
                <Button type="button" variant="outline" size="sm" className="rounded-full gap-1" asChild>
                  <span>
                    <Upload className="w-4 h-4" /> Choose File
                  </span>
                </Button>
              </label>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-2">
      {/* Header controls */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm font-medium text-foreground">
          {orders.length} order{orders.length !== 1 ? "s" : ""} found
          {orders.filter((o) => o.errors.length > 0).length > 0 && (
            <span className="text-destructive ms-2">
              ({orders.filter((o) => o.errors.length > 0).length} need attention)
            </span>
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full text-xs gap-1"
          onClick={() => setShowAddMore(!showAddMore)}
          disabled={saving}
        >
          <Plus className="w-3.5 h-3.5" /> Add Another Bulk
        </Button>
      </div>

      {/* Source summary badges */}
      {sourceCounts.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {sourceCounts.map(sc => (
            <Badge
              key={sc.name}
              variant="outline"
              className="text-xs gap-1"
              style={{ borderColor: sc.color, color: sc.color }}
            >
              {sc.name}: {sc.count}
            </Badge>
          ))}
          <Badge variant="secondary" className="text-xs">
            Total: {orders.length}
          </Badge>
        </div>
      )}

      {/* Add another bulk section */}
      {showAddMore && (
        <div className="border-2 border-dashed border-primary/30 rounded-xl p-4 space-y-3 bg-primary/5">
          <p className="text-sm font-medium text-foreground">Add more orders from another source</p>
          <div className="flex items-center gap-3">
            <Select value={addMoreSource} onValueChange={setAddMoreSource}>
              <SelectTrigger className="w-40 h-8 text-sm rounded-full">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                {bookingSources.map((bs: any) => (
                  <SelectItem key={bs.id} value={bs.name}>
                    {bs.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="inline-block">
              <input
                type="file"
                accept=".txt,.text,.csv"
                onChange={(e) => handleFileUpload(e, addMoreSource)}
                className="hidden"
              />
              <Button type="button" variant="outline" size="sm" className="rounded-full gap-1" asChild>
                <span>
                  <Upload className="w-3.5 h-3.5" /> Upload File
                </span>
              </Button>
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => setShowAddMore(false)}
            >
              Cancel
            </Button>
          </div>
          {parsing && (
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
              <Progress value={parseProgress} className="h-2 flex-1" />
              <span className="text-xs text-muted-foreground">{parseProgress}%</span>
            </div>
          )}
        </div>
      )}

      {/* Global status */}
      <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border">
        <label className="text-sm font-medium whitespace-nowrap">Status for all:</label>
        <Select value={globalStatus} onValueChange={setGlobalStatus}>
          <SelectTrigger className="w-36 h-8 text-sm rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Order cards */}
      <div className="space-y-3 max-h-[50vh] overflow-y-auto pe-1">
        {orders.map((order, idx) => (
          <Card
            key={order.id}
            className={cn(
              "transition-all",
              order.errors.length > 0 && "border-destructive ring-1 ring-destructive/30"
            )}
          >
            <CardContent className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-muted-foreground">#{idx + 1}</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] h-5"
                    style={{
                      borderColor: getSourceColor(order.orderSource),
                      color: getSourceColor(order.orderSource),
                    }}
                  >
                    {order.orderSource}
                  </Badge>
                  {order.errors.length > 0 && (
                    <Badge variant="destructive" className="text-[10px] gap-1 h-5">
                      <AlertTriangle className="w-3 h-3" />
                      {order.errors.length} issue{order.errors.length > 1 ? "s" : ""}
                    </Badge>
                  )}
                  {order.errors.length === 0 && (
                    <Badge variant="outline" className="text-[10px] gap-1 h-5 text-primary border-primary/30">
                      <Check className="w-3 h-3" /> Ready
                    </Badge>
                  )}
                  {order.bookingType === "subscription" && (
                    <Badge variant="secondary" className="text-[10px] h-5">Subscription</Badge>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => removeOrder(order.id)}
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </Button>
              </div>

              {order.errors.length > 0 && (
                <div className="text-xs text-destructive space-y-0.5">
                  {order.errors.map((e, i) => (
                    <p key={i}>⚠ {e}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Customer Name *"
                  value={order.customerName}
                  onChange={(e) => updateOrder(order.id, "customerName", e.target.value)}
                  className={cn("h-8 text-sm", !order.customerName && "border-destructive")}
                />
                <Input
                  placeholder="Phone +965..."
                  value={order.whatsappNumber}
                  onChange={(e) => updateOrder(order.id, "whatsappNumber", e.target.value)}
                  className={cn("h-8 text-sm", !order.whatsappNumber && "border-destructive")}
                />
              </div>
              <Input
                placeholder="Address"
                value={order.address}
                onChange={(e) => updateOrder(order.id, "address", e.target.value)}
                className="h-8 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={order.serviceId}
                  onValueChange={(v) => {
                    const svc = services.find((s: any) => s.id === v);
                    updateOrder(order.id, "serviceId", v);
                    if (svc && !order.price) {
                      updateOrder(order.id, "price", Number(svc.price).toString());
                    }
                  }}
                >
                  <SelectTrigger className={cn("h-8 text-sm", !order.serviceId && "border-destructive")}>
                    <SelectValue placeholder="Service" />
                  </SelectTrigger>
                  <SelectContent>
                    {services.filter((s: any) => s.show_in_manual !== false).map((s: any) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <Select
                    value={String(order.workerCount)}
                    onValueChange={(v) => updateOrder(order.id, "workerCount", parseInt(v))}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          x{n}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  type="date"
                  value={order.bookingDate}
                  onChange={(e) => updateOrder(order.id, "bookingDate", e.target.value)}
                  className="h-8 text-sm"
                />
                <Input
                  type="time"
                  value={order.bookingTime}
                  onChange={(e) => updateOrder(order.id, "bookingTime", e.target.value)}
                  className="h-8 text-sm"
                />
                <Input
                  placeholder="Price"
                  type="number"
                  step="0.001"
                  value={order.price}
                  onChange={(e) => updateOrder(order.id, "price", e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              {order.staffNames.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-muted-foreground">Staff:</span>
                  {order.staffNames.map((name, i) => {
                    const matched = order.cleanerIds[i];
                    return (
                      <Badge
                        key={i}
                        variant={matched ? "secondary" : "destructive"}
                        className="text-[10px]"
                      >
                        {name}
                        {matched && <Check className="w-2.5 h-2.5 ms-0.5" />}
                      </Badge>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Submit */}
      <Button
        className="w-full rounded-full"
        onClick={submitAll}
        disabled={saving || orders.length === 0}
      >
        {`Create ${orders.filter((o) => o.errors.length === 0).length} Booking${orders.filter((o) => o.errors.length === 0).length !== 1 ? "s" : ""}${hasAnyErrors ? ` (${orders.filter((o) => o.errors.length > 0).length} skipped)` : ""}`}
      </Button>

      {/* Upload Progress Overlay */}
      {showProgress && (
        <BulkUploadProgress
          jobs={uploadJobs}
          isRunning={saving}
          onCancel={handleCancel}
          onRetryFailed={handleRetryFailed}
          onClose={handleProgressClose}
        />
      )}
    </div>
  );
}
