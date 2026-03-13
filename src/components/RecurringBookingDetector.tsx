import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { RefreshCw, ArrowRight, Users, CalendarIcon, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface RecurringGroup {
  customerName: string;
  whatsappNumber: string;
  serviceId: string;
  serviceName: string;
  serviceDurationHours: number;
  bookingIds: string[];
  dates: string[];
  count: number;
  firstDate: string;
  lastDate: string;
}

interface Props {
  bookings: any[];
  services: any[];
  language: string;
}

// Service mapping: daily → subscription
const SERVICE_MAP: Record<string, { subId: string; subName: string }> = {
  "6e3c076f-9832-45c9-8c27-af2fa25ec318": { subId: "59bfca70-0cfa-4066-ad48-e51c61086a6a", subName: "الاشتراك الشهري الحصري" },
  "188e4a6d-c99c-4e60-866b-41869088e287": { subId: "e3c1b654-258b-4916-9f09-b0393ad65e0a", subName: "الاشتراك الشهري المميز" },
};

export default function RecurringBookingDetector({ bookings, services, language }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [converting, setConverting] = useState(false);
  const [confirmGroup, setConfirmGroup] = useState<RecurringGroup | null>(null);

  const recurringGroups = useMemo(() => {
    // Only check daily bookings
    const dailyBookings = bookings.filter((b: any) => b.services?.service_type === "daily");
    
    // Group by customer_name + whatsapp_number + service_id
    const groups = new Map<string, any[]>();
    for (const b of dailyBookings) {
      const key = `${b.customer_name}||${b.whatsapp_number}||${b.service_id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(b);
    }

    const result: RecurringGroup[] = [];
    for (const [, group] of groups) {
      if (group.length < 4) continue;
      
      // Sort by date
      group.sort((a: any, b: any) => a.booking_date.localeCompare(b.booking_date));
      
      const firstDate = group[0].booking_date;
      const lastDate = group[group.length - 1].booking_date;
      const daysDiff = (new Date(lastDate).getTime() - new Date(firstDate).getTime()) / (1000 * 60 * 60 * 24);
      
      if (daysDiff > 62) continue; // More than ~2 months apart
      
      // Must have a subscription mapping
      if (!SERVICE_MAP[group[0].service_id]) continue;

      result.push({
        customerName: group[0].customer_name,
        whatsappNumber: group[0].whatsapp_number,
        serviceId: group[0].service_id,
        serviceName: group[0].services?.name || "",
        serviceDurationHours: 0,
        bookingIds: group.map((b: any) => b.id),
        dates: group.map((b: any) => b.booking_date),
        count: group.length,
        firstDate,
        lastDate,
      });
    }

    return result.sort((a, b) => b.count - a.count);
  }, [bookings]);

  const handleConvert = async (group: RecurringGroup) => {
    setConverting(true);
    try {
      const mapping = SERVICE_MAP[group.serviceId];
      if (!mapping) throw new Error("No subscription mapping found");

      const mainBookingId = group.bookingIds[0];

      // 1. Update main booking's service_id to subscription
      const { error: updateErr } = await supabase
        .from("bookings")
        .update({ service_id: mapping.subId })
        .eq("id", mainBookingId);
      if (updateErr) throw updateErr;

      // 2. Create booking_visits for all dates
      for (const bid of group.bookingIds) {
        const booking = bookings.find((b: any) => b.id === bid);
        if (!booking) continue;
        await supabase.from("booking_visits").insert({
          booking_id: mainBookingId,
          visit_date: booking.booking_date,
          visit_time: booking.booking_time,
          status: booking.status === "completed" ? "completed" : booking.status,
        });
      }

      // 3. Move reviews from extra bookings to main
      for (let i = 1; i < group.bookingIds.length; i++) {
        await supabase
          .from("reviews")
          .update({ booking_id: mainBookingId })
          .eq("booking_id", group.bookingIds[i]);
      }

      // 4. Copy unique workers to main booking
      const { data: existingWorkers } = await supabase
        .from("booking_workers")
        .select("cleaner_id")
        .eq("booking_id", mainBookingId);
      const existingCleanerIds = new Set((existingWorkers || []).map((w: any) => w.cleaner_id));

      for (let i = 1; i < group.bookingIds.length; i++) {
        const { data: extraWorkers } = await supabase
          .from("booking_workers")
          .select("cleaner_id")
          .eq("booking_id", group.bookingIds[i]);
        
        for (const w of extraWorkers || []) {
          if (!existingCleanerIds.has(w.cleaner_id)) {
            await supabase.from("booking_workers").insert({
              booking_id: mainBookingId,
              cleaner_id: w.cleaner_id,
            });
            existingCleanerIds.add(w.cleaner_id);
          }
        }
      }

      // 5. Delete extra bookings' workers, visits, then bookings
      for (let i = 1; i < group.bookingIds.length; i++) {
        await supabase.from("booking_workers").delete().eq("booking_id", group.bookingIds[i]);
        await supabase.from("booking_visits").delete().eq("booking_id", group.bookingIds[i]);
        await supabase.from("bookings").delete().eq("id", group.bookingIds[i]);
      }

      toast({
        title: language === "ar" ? "تم التحويل بنجاح" : "Converted successfully",
        description: language === "ar"
          ? `تم دمج ${group.count} حجز في اشتراك شهري واحد`
          : `Merged ${group.count} bookings into one subscription`,
      });

      qc.invalidateQueries({ queryKey: ["admin-bookings"] });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setConverting(false);
      setConfirmGroup(null);
    }
  };

  if (recurringGroups.length === 0) return null;

  return (
    <>
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <RefreshCw className="w-5 h-5 text-amber-600" />
            <h3 className="font-semibold text-foreground">
              {language === "ar" ? "عملاء متكررون - يُنصح بتحويلهم لاشتراك شهري" : "Recurring Customers - Consider Converting to Subscription"}
            </h3>
            <Badge variant="secondary" className="text-xs">{recurringGroups.length}</Badge>
          </div>
          <div className="space-y-2">
            {recurringGroups.map((g, i) => (
              <div key={i} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-background border border-border">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{g.customerName}</span>
                    <Badge className="bg-amber-500 text-white text-[10px]">
                      {g.count} {language === "ar" ? "حجز" : "bookings"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {g.serviceName} · {g.whatsappNumber}
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <CalendarIcon className="w-3 h-3" />
                    {g.firstDate.split("-").reverse().join("/")} → {g.lastDate.split("-").reverse().join("/")}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="rounded-full gap-1.5 text-xs shrink-0"
                  onClick={() => setConfirmGroup(g)}
                  disabled={converting}
                >
                  {converting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  {language === "ar" ? "تحويل لاشتراك" : "Convert"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!confirmGroup} onOpenChange={(open) => !open && setConfirmGroup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "ar" ? "تحويل إلى اشتراك شهري" : "Convert to Monthly Subscription"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmGroup && (language === "ar"
                ? `سيتم دمج ${confirmGroup.count} حجز للعميل "${confirmGroup.customerName}" في اشتراك شهري واحد (${SERVICE_MAP[confirmGroup.serviceId]?.subName}). سيتم الاحتفاظ بالحجز الأول كحجز رئيسي وإضافة باقي المواعيد كزيارات.`
                : `This will merge ${confirmGroup.count} bookings for "${confirmGroup.customerName}" into one subscription (${SERVICE_MAP[confirmGroup.serviceId]?.subName}). The first booking will be kept as the main booking with visits added.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{language === "ar" ? "إلغاء" : "Cancel"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmGroup && handleConvert(confirmGroup)}
              disabled={converting}
            >
              {converting ? <Loader2 className="w-4 h-4 animate-spin me-2" /> : null}
              {language === "ar" ? "تأكيد التحويل" : "Confirm Conversion"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
