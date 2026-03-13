import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ArrowLeft, ArrowRight, Check, CalendarIcon, User, Clock, MessageCircle, Globe, Sun, Moon, Users, Minus, Plus, Copy, Star, X, AlertCircle } from "lucide-react";
import logoImage from "@/assets/logo.svg";
import { cn } from "@/lib/utils";
import { format, addDays, isBefore, startOfDay, isSameDay } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useVisualOverrides } from "@/hooks/useVisualOverrides";
import { getServiceName, getServiceDescription, formatPrice } from "@/lib/service-utils";
import { notifyTelegramNewBooking } from "@/lib/telegram";
import { Badge } from "@/components/ui/badge";
import KuwaitAddressForm, { StructuredAddress, isAddressValid, formatStructuredAddress } from "@/components/KuwaitAddressForm";

import { getDay } from "date-fns";

const Book = () => {
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { getOverrideText: ve, getOverrideStyle: veStyle, getServiceSubStyle, getWorkerLabel, getFeaturedBadge } = useVisualOverrides();
  const [step, setStep] = useState(0);
  const [selectedService, setSelectedService] = useState<any>(null);
  const [workerCount, setWorkerCount] = useState(1);
  const [selectedCleaners, setSelectedCleaners] = useState<any[]>([]);
  const [noPreference, setNoPreference] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedTime, setSelectedTime] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [address, setAddress] = useState<StructuredAddress>({
    governorate: "", area: "", block: "", street: "", house: "", apartment: "", addressNotes: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingRef, setBookingRef] = useState("");
  const { toast } = useToast();

  // Subscription multi-date state
  const [subscriptionDates, setSubscriptionDates] = useState<Date[]>([]);
  const [subscriptionCalendarOpen, setSubscriptionCalendarOpen] = useState(false);

  const isSubscription = selectedService?.service_type === "subscription";
  const requiredVisits = selectedService?.visits_count || 1;

  const steps = [t("book.step.service"), language === "ar" ? "الموعد والطاقم" : "Date & Staff", t("book.step.details"), t("book.step.review")];
  const BackArrow = isRTL ? ArrowRight : ArrowLeft;
  const NextArrow = isRTL ? ArrowLeft : ArrowRight;

  const { data: services = [] } = useQuery({
    queryKey: ["services"],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").eq("is_active", true).order("display_order" as any);
      if (error) throw error;
      return data;
    }
  });

  const { data: cleaners = [] } = useQuery({
    queryKey: ["cleaners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cleaners").select("*").eq("is_active", true);
      if (error) throw error;
      return data;
    }
  });

  const { data: cleanerRatings = {} } = useQuery({
    queryKey: ["cleaner-ratings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reviews").select("cleaner_id, rating");
      if (error) throw error;
      const ratings: Record<string, { total: number; count: number }> = {};
      (data || []).forEach((r: any) => {
        if (!r.cleaner_id) return;
        if (!ratings[r.cleaner_id]) ratings[r.cleaner_id] = { total: 0, count: 0 };
        ratings[r.cleaner_id].total += r.rating;
        ratings[r.cleaner_id].count += 1;
      });
      const result: Record<string, { avg: number; count: number }> = {};
      Object.entries(ratings).forEach(([id, v]) => {
        result[id] = { avg: Math.round((v.total / v.count) * 10) / 10, count: v.count };
      });
      return result;
    }
  });

  const { data: teams = [] } = useQuery({
    queryKey: ["teams"],
    queryFn: async () => {
      const { data, error } = await supabase.from("teams").select("*");
      if (error) throw error;
      return data;
    }
  });

  const { data: workerPricing = [] } = useQuery({
    queryKey: ["worker-pricing"],
    queryFn: async () => {
      const { data, error } = await supabase.from("service_worker_pricing").select("*").eq("is_enabled", true);
      if (error) throw error;
      return data;
    }
  });

  const { data: businessHours = [] } = useQuery({
    queryKey: ["business-hours"],
    queryFn: async () => {
      const { data, error } = await supabase.from("business_hours").select("*").order("day_of_week");
      if (error) throw error;
      return data;
    }
  });

  // Dates to check for availability
  const datesToCheck = useMemo(() => {
    if (isSubscription) return subscriptionDates;
    return selectedDate ? [selectedDate] : [];
  }, [isSubscription, subscriptionDates, selectedDate]);

  // Fetch busy slots for selected date(s) - live updates every 30s
  const { data: busySlots = [] } = useQuery({
    queryKey: ["busy-slots", ...datesToCheck.map(d => format(d, "yyyy-MM-dd"))],
    queryFn: async () => {
      const allSlots: Array<{ cleaner_id: string; start_hour: number; end_hour: number; date: string }> = [];
      for (const date of datesToCheck) {
        const { data, error } = await supabase.rpc("get_busy_slots" as any, { p_date: format(date, "yyyy-MM-dd") });
        if (!error && data) {
          allSlots.push(...(data as any[]).map((s: any) => ({ cleaner_id: s.cleaner_id, start_hour: s.start_hour, end_hour: s.end_hour, date: format(date, "yyyy-MM-dd") })));
        }
      }
      return allSlots;
    },
    enabled: datesToCheck.length > 0,
    refetchInterval: 30000,
  });

  const tomorrow = addDays(startOfDay(new Date()), 1);

  const isWorkingDay = (date: Date) => {
    const dow = getDay(date);
    const hours = businessHours.find((h: any) => h.day_of_week === dow);
    return hours?.is_enabled ?? false;
  };

  const firstAvailableDate = useMemo(() => {
    let d = new Date(tomorrow);
    for (let i = 0; i < 90; i++) {
      if (isWorkingDay(d)) return d;
      d = addDays(d, 1);
    }
    return tomorrow;
  }, [tomorrow, businessHours]);

  const timeSlots = useMemo(() => {
    const dateToUse = isSubscription ? (subscriptionDates[0] || selectedDate) : selectedDate;
    if (!dateToUse) return [];
    const dow = getDay(dateToUse);
    const hours = businessHours.find((h: any) => h.day_of_week === dow);
    if (!hours || !hours.is_enabled) return [];
    const startHour = parseInt(hours.start_time.split(":")[0], 10);
    const endHour = parseInt(hours.end_time.split(":")[0], 10);
    const rawExclusions = Array.isArray(hours.excluded_times) ? hours.excluded_times : [];
    const exclusions: {from: number;to: number;}[] = rawExclusions.map((ex: any) => ({
      from: parseInt(ex.from.split(":")[0], 10),
      to: parseInt(ex.to.split(":")[0], 10)
    }));
    const slots: string[] = [];
    for (let h = startHour; h <= endHour; h++) {
      const isExcluded = exclusions.some((ex) => h >= ex.from && h < ex.to);
      if (!isExcluded) {
        slots.push(`${h.toString().padStart(2, "0")}:00`);
      }
    }
    return slots;
  }, [selectedDate, subscriptionDates, businessHours, isSubscription]);

  // Check if a time slot is blocked by existing bookings
  const isTimeSlotBlocked = useMemo(() => {
    if (!selectedService || busySlots.length === 0) return (_: string) => false;
    const serviceDuration = Math.ceil(Number(selectedService.duration_per_visit || selectedService.duration_hours) || 1);

    return (timeSlot: string) => {
      const hour = parseInt(timeSlot.split(":")[0], 10);
      const newEnd = hour + serviceDuration;

      // Always check if ALL cleaners are busy — if so, block the slot entirely
      const allCleanerIds = cleaners.map((c: any) => c.id);
      const availableCount = allCleanerIds.filter((cid: string) => {
        return datesToCheck.every(date => {
          const dateStr = format(date, "yyyy-MM-dd");
          const slots = busySlots.filter(s => s.date === dateStr && s.cleaner_id === cid);
          return !slots.some(s => hour < s.end_hour && s.start_hour < newEnd);
        });
      }).length;

      // If not enough cleaners available for the required worker count, block it
      if (availableCount < workerCount) {
        return true;
      }

      // If specific cleaners selected, also block if any of them are busy
      if (!noPreference && selectedCleaners.length > 0) {
        return selectedCleaners.some((c: any) => {
          return datesToCheck.some(date => {
            const dateStr = format(date, "yyyy-MM-dd");
            const slots = busySlots.filter(s => s.date === dateStr && s.cleaner_id === c.id);
            return slots.some(s => hour < s.end_hour && s.start_hour < newEnd);
          });
        });
      }

      return false;
    };
  }, [selectedService, busySlots, noPreference, selectedCleaners, cleaners, datesToCheck, workerCount]);

  // Check if a cleaner is busy at the selected time (for step 1 indicators when going back)
  const isCleanerBusyAtSelectedTime = useMemo(() => {
    if (datesToCheck.length === 0 || !selectedService) return (_: string) => false;
    const serviceDuration = Math.ceil(Number(selectedService.duration_per_visit || selectedService.duration_hours) || 1);

    return (cleanerId: string) => {
      if (!selectedTime) {
        return datesToCheck.some(date => {
          const dateStr = format(date, "yyyy-MM-dd");
          return busySlots.some(s => s.date === dateStr && s.cleaner_id === cleanerId);
        });
      }
      const hour = parseInt(selectedTime.split(":")[0], 10);
      const newEnd = hour + serviceDuration;
      return datesToCheck.some(date => {
        const dateStr = format(date, "yyyy-MM-dd");
        const slots = busySlots.filter(s => s.date === dateStr && s.cleaner_id === cleanerId);
        return slots.some(s => hour < s.end_hour && s.start_hour < newEnd);
      });
    };
  }, [datesToCheck, busySlots, selectedTime, selectedService]);

  // Clear selectedTime if it becomes blocked
  useEffect(() => {
    if (selectedTime && isTimeSlotBlocked(selectedTime)) {
      setSelectedTime("");
    }
  }, [isTimeSlotBlocked, selectedTime]);

  const maxWorkers = useMemo(() => {
    if (!selectedService) return 1;
    const available = workerPricing.filter((p: any) => p.service_id === selectedService.id).map((p: any) => p.worker_count);
    return Math.max(1, ...available);
  }, [selectedService, workerPricing]);

  const totalPrice = useMemo(() => {
    if (!selectedService) return 0;
    const basePrice = Number(selectedService.price);
    if (workerCount === 1) return basePrice;
    const pricingEntry = workerPricing.find(
      (p: any) => p.service_id === selectedService.id && p.worker_count === workerCount
    );
    if (pricingEntry) return Number(pricingEntry.price_per_worker) * workerCount;
    return basePrice * workerCount;
  }, [selectedService, workerCount, workerPricing]);

  const pricePerWorker = useMemo(() => {
    if (!selectedService) return 0;
    if (workerCount === 1) return Number(selectedService.price);
    const pricingEntry = workerPricing.find(
      (p: any) => p.service_id === selectedService.id && p.worker_count === workerCount
    );
    return pricingEntry ? Number(pricingEntry.price_per_worker) : Number(selectedService.price);
  }, [selectedService, workerCount, workerPricing]);

  const availableTeams = useMemo(() => {
    if (workerCount <= 1) return [];
    return teams.filter((team: any) => {
      const teamWorkers = cleaners.filter((c: any) => c.team_id === team.id);
      return teamWorkers.length >= workerCount;
    });
  }, [teams, cleaners, workerCount]);

  const isCleanerSelectable = (cleaner: any) => {
    if (workerCount <= 1) return true;
    const validTeamIds = availableTeams.map((t: any) => t.id);
    if (!cleaner.team_id || !validTeamIds.includes(cleaner.team_id)) return false;
    if (selectedCleaners.find((sc: any) => sc.id === cleaner.id)) return true;
    if (selectedCleaners.length > 0) {
      return cleaner.team_id === selectedCleaners[0].team_id;
    }
    return true;
  };

  const canNext = () => {
    switch (step) {
      case 0: return !!selectedService;
      case 1: {
        const dateValid = isSubscription
          ? subscriptionDates.length === requiredVisits && !!selectedTime
          : !!selectedDate && !!selectedTime;
        const staffValid = noPreference || selectedCleaners.length === workerCount;
        // Also block if any selected cleaner is busy at the chosen time
        const staffBusy = !noPreference && selectedCleaners.some((c: any) => isCleanerBusyAtSelectedTime(c.id));
        return dateValid && staffValid && !staffBusy;
      }
      case 2: return name.trim().length > 0 && phone.trim().length >= 8 && isAddressValid(address);
      default: return true;
    }
  };

  const handleSelectService = (s: any) => {
    setSelectedService(s);
    setWorkerCount(1);
    setSelectedCleaners([]);
    setNoPreference(false);
    setSubscriptionDates([]);
    setSelectedDate(undefined);
    setSelectedTime("");
  };

  const handleWorkerCountChange = (delta: number) => {
    const newCount = Math.max(1, Math.min(maxWorkers, workerCount + delta));
    setWorkerCount(newCount);
    setSelectedCleaners([]);
    setNoPreference(false);
  };

  const handleToggleCleaner = (cleaner: any) => {
    const isSelected = selectedCleaners.find((c: any) => c.id === cleaner.id);
    if (isSelected) {
      setSelectedCleaners(selectedCleaners.filter((c: any) => c.id !== cleaner.id));
    } else if (selectedCleaners.length < workerCount) {
      setSelectedCleaners([...selectedCleaners, cleaner]);
      setNoPreference(false);
    }
  };

  const handleNoPreference = () => {
    setNoPreference(true);
    setSelectedCleaners([]);
  };

  // Subscription date toggle
  const handleSubscriptionDateToggle = (date: Date | undefined) => {
    if (!date) return;
    const alreadySelected = subscriptionDates.find(d => isSameDay(d, date));
    if (alreadySelected) {
      setSubscriptionDates(subscriptionDates.filter(d => !isSameDay(d, date)));
    } else if (subscriptionDates.length < requiredVisits) {
      setSubscriptionDates([...subscriptionDates, date].sort((a, b) => a.getTime() - b.getTime()));
    }
  };

  const removeSubscriptionDate = (date: Date) => {
    setSubscriptionDates(subscriptionDates.filter(d => !isSameDay(d, date)));
  };

  const { data: bookingWhatsApp } = useQuery({
    queryKey: ["booking-whatsapp"],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_settings").select("value").eq("key", "booking_whatsapp_number").single();
      if (error) return "+96551502510";
      return data.value;
    }
  });

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const bookingDate = isSubscription ? format(subscriptionDates[0], "yyyy-MM-dd") : format(selectedDate!, "yyyy-MM-dd");
      const { data, error } = await supabase.rpc("create_public_booking", {
        p_customer_name: name.trim(),
        p_whatsapp_number: phone.trim(),
        p_service_id: selectedService.id,
        p_cleaner_id: selectedCleaners.length === 1 ? selectedCleaners[0].id : noPreference ? null : selectedCleaners[0]?.id || null,
        p_booking_date: bookingDate,
        p_booking_time: selectedTime,
        p_price: totalPrice,
        p_worker_count: workerCount,
        p_notes: notes.trim() || null,
        p_address: formatStructuredAddress(address, language) || null,
        p_cleaner_ids: selectedCleaners.map((c: any) => c.id)
      });
      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;
      setBookingRef(result.reference_number);

      // For subscription, create visit records
      if (isSubscription && result.booking_id) {
        const visits = subscriptionDates.map(d => ({
          booking_id: result.booking_id,
          visit_date: format(d, "yyyy-MM-dd"),
          visit_time: selectedTime,
          status: "pending",
        }));
        await supabase.from("booking_visits" as any).insert(visits);
      }

      setStep(4);
      if (result.booking_id) notifyTelegramNewBooking(result.booking_id);
    } catch (e: any) {
      toast({ title: "Booking failed", description: e.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRef = () => {
    navigator.clipboard.writeText(bookingRef);
    toast({ title: language === "ar" ? "تم النسخ" : "Copied!", description: bookingRef });
  };

  const handleWhatsAppConfirm = () => {
    const num = (bookingWhatsApp || "+96551502510").replace(/[^0-9]/g, "");
    const msg = encodeURIComponent(
      language === "ar" ?
      `مرحباً، أود تأكيد حجزي ودفع المبلغ.\nرقم الحجز: ${bookingRef}` :
      `Hello, I would like to confirm my booking and pay.\nBooking Reference: ${bookingRef}`
    );
    window.open(`https://wa.me/${num}?text=${msg}`, "_blank");
  };

  // Format time for display
  const formatTimeDisplay = (t_slot: string) => {
    const hour24 = parseInt(t_slot.split(":")[0], 10);
    const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
    const ampm = hour24 >= 12 ? language === "ar" ? "مساءً" : "PM" : language === "ar" ? "صباحاً" : "AM";
    return `${hour12}:00 ${ampm}`;
  };

  // Confirmation screen
  if (step === 4) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center border-0 shadow-2xl">
          <CardContent className="pt-10 pb-8 px-8">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
              <Check className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-2xl font-extrabold text-foreground mb-2">{t("book.confirmed.title")}</h2>
            <p className="text-muted-foreground mb-6">{t("book.confirmed.desc")}</p>
            <div className="bg-secondary/50 rounded-2xl p-5 mb-6">
              <p className="text-sm text-muted-foreground">{t("book.ref")}</p>
              <div className="flex items-center justify-center gap-2 mt-1">
                <p className="text-2xl font-extrabold text-primary">{bookingRef}</p>
                <Button variant="ghost" size="icon" className="rounded-full h-8 w-8" onClick={handleCopyRef}>
                  <Copy className="w-4 h-4 text-muted-foreground" />
                </Button>
              </div>
            </div>
            <div className="space-y-3">
              <Button className="rounded-full w-full gap-2" onClick={handleWhatsAppConfirm}>
                <MessageCircle className="w-5 h-5" />
                {language === "ar" ? "تأكيد والدفع عبر واتساب" : "Confirm & Pay via WhatsApp"}
              </Button>
              <Link to="/">
                <Button variant="outline" className="rounded-full w-full">{t("book.back.home")}</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-50" data-ve-id="book-header">
        <div className="container mx-auto flex items-center justify-between py-3 px-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
              <BackArrow className="w-5 h-5" />
              <span className="text-sm font-medium">{t("book.back.home")}</span>
            </Link>
            <div className="mx-2 h-5 w-px bg-border" />
            <p className="text-xs text-muted-foreground">{t("book.step")} {step + 1} {t("book.of")} {steps.length}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="rounded-full text-xs gap-1.5 px-3">
              <Globe className="w-4 h-4" />
              {language === "ar" ? "EN" : "عربي"}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full">
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </header>

      {/* Progress */}
      <div className="container mx-auto px-4 pt-6">
        <div className="flex gap-1.5 max-w-md mx-auto">
          {steps.map((_, i) =>
          <div key={i} className={cn("h-2 rounded-full flex-1 transition-all duration-300", i <= step ? "bg-primary shadow-sm shadow-primary/30" : "bg-border")} />
          )}
        </div>
      </div>

      {/* Content */}
      <div className={cn("container mx-auto px-4 py-8", step === 0 ? "max-w-2xl" : "max-w-lg")}>
        {/* Step 0: Service + Worker Count */}
        {step === 0 && (() => {
          const dailyServices = services.filter((s: any) => s.service_type !== "subscription");
          const subscriptionServices = services.filter((s: any) => s.service_type === "subscription");

          const renderServiceCard = (s: any) => {
            const isSelected = selectedService?.id === s.id;
            const servicePricing = workerPricing.filter((p: any) => p.service_id === s.id);
            const hasMultiWorker = servicePricing.length > 0;
            const isSub = s.service_type === "subscription";
            return (
              <div key={s.id} className="space-y-3">
                <Card
                  data-ve-id="service-card"
                  data-ve-type="service-card"
                  className={cn(
                    "cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-primary/10 relative",
                    isSelected && "ring-2 ring-primary border-primary shadow-lg shadow-primary/10"
                  )}
                  style={veStyle("service-card")}
                  onClick={() => handleSelectService(s)}>

                  {s.is_featured && (() => {
                    const fb = getFeaturedBadge();
                    return (
                      <span
                        className="absolute top-2.5 end-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary/10 text-primary"
                        style={{
                          ...(fb.bgColor ? { backgroundColor: fb.bgColor } : {}),
                          ...(fb.textColor ? { color: fb.textColor } : {}),
                          ...(fb.fontSize ? { fontSize: fb.fontSize } : {})
                        }}>
                        {fb.icon ? <span>{fb.icon}</span> : <Star className="w-3 h-3" />}
                        {fb.text || (language === "ar" ? "الأكثر طلباً" : "Most Popular")}
                      </span>);
                  })()}

                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 data-ve-sub="title" className="text-foreground font-sans font-semibold" style={getServiceSubStyle("title")}>{getServiceName(s, language)}</h4>
                        </div>
                        <p data-ve-sub="desc" className="text-sm text-muted-foreground" style={getServiceSubStyle("desc")}>{getServiceDescription(s, language)}</p>
                        {isSub ? (
                          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                            <CalendarIcon className="w-3 h-3" />
                            {s.visits_count} {language === "ar" ? "زيارات" : "visits"} · {s.duration_per_visit || s.duration_hours}{language === "ar" ? "س" : "h"}/{language === "ar" ? "زيارة" : "visit"}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="w-3 h-3" />{s.duration_hours} {t("services.hours")}</p>
                        )}
                      </div>
                      <span data-ve-sub="price" className="text-lg font-extrabold text-primary whitespace-nowrap" style={getServiceSubStyle("price")}>{formatPrice(Number(s.price), language)}</span>
                    </div>
                  </CardContent>
                </Card>

                {/* Worker Count Selector */}
                {isSelected && maxWorkers > 1 &&
                  <Card className="border-primary/20 bg-primary/5 animate-fade-in">
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Users className="w-5 h-5 text-primary" />
                          <span className="font-bold text-foreground">{getWorkerLabel(2) || t("book.workers.count")}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={(e) => {e.stopPropagation();handleWorkerCountChange(-1);}} disabled={workerCount <= 1}>
                            <Minus className="w-4 h-4" />
                          </Button>
                          <span className="text-xl font-extrabold text-primary w-8 text-center">{workerCount}</span>
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={(e) => {e.stopPropagation();handleWorkerCountChange(1);}} disabled={workerCount >= maxWorkers}>
                            <Plus className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      {isSub && (
                        <div className="space-y-1 text-sm mb-2 pb-2 border-b border-border">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">{language === "ar" ? "عدد الزيارات" : "Visits"}</span>
                            <span className="font-semibold text-foreground">{s.visits_count}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">{language === "ar" ? "مدة كل زيارة" : "Duration/visit"}</span>
                            <span className="font-semibold text-foreground">{s.duration_per_visit || s.duration_hours} {language === "ar" ? "ساعات" : "hours"}</span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        {workerCount > 1 &&
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">{getWorkerLabel(1) ? language === "ar" ? `السعر لكل ${getWorkerLabel(1)}` : `Price per ${getWorkerLabel(1)}` : t("book.price.per.worker")}</span>
                            <div className="flex items-center gap-2">
                              {pricePerWorker < Number(s.price) &&
                                <span className="line-through text-muted-foreground">{formatPrice(Number(s.price), language)}</span>
                              }
                              <span className="font-semibold text-primary">{formatPrice(pricePerWorker, language)}</span>
                            </div>
                          </div>
                        }
                        {workerCount > 1 &&
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">{workerCount} × {formatPrice(pricePerWorker, language)}</span>
                            {pricePerWorker < Number(s.price) &&
                              <span className="line-through text-muted-foreground text-xs">{formatPrice(Number(s.price) * workerCount, language)}</span>
                            }
                          </div>
                        }
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-foreground">{t("book.total")}</span>
                          <span className="text-xl font-extrabold text-primary">{formatPrice(totalPrice, language)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                }

                {isSelected && maxWorkers <= 1 &&
                  <div className="text-center py-2">
                    <span className="text-lg font-extrabold text-primary">{formatPrice(totalPrice, language)}</span>
                  </div>
                }
              </div>
            );
          };

          return (
            <div className="space-y-4 animate-fade-in">
              <h2 className="text-2xl font-extrabold text-foreground" data-ve-id="book-choose-service" data-ve-type="text" style={veStyle("book-choose-service")}>{ve("book-choose-service", t("book.choose.service"))}</h2>
              <p className="text-sm text-muted-foreground bg-muted/50 rounded-lg px-4 py-3 leading-relaxed">
                {t("book.services.note")}
              </p>

              {services.length === 0 && <p className="text-muted-foreground text-center py-8">{t("book.no.services")}</p>}

              {services.length > 0 && (
                <div className={cn(
                  "grid gap-6",
                  subscriptionServices.length > 0 && dailyServices.length > 0 ? "md:grid-cols-2" : "grid-cols-1"
                )}>
                  {/* Daily / Hourly Services */}
                  {dailyServices.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10">
                          <Clock className="w-4 h-4 text-primary" />
                        </div>
                        <h3 className="text-base font-bold text-foreground">
                          {language === "ar" ? "خدمات بالساعة" : "Hourly Services"}
                        </h3>
                      </div>
                      <div className="space-y-3">
                        {dailyServices.map(renderServiceCard)}
                      </div>
                    </div>
                  )}

                  {/* Subscription Services */}
                  {subscriptionServices.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-accent/80">
                          <CalendarIcon className="w-4 h-4 text-primary" />
                        </div>
                        <h3 className="text-base font-bold text-foreground">
                          {language === "ar" ? "اشتراكات شهرية" : "Monthly Subscriptions"}
                        </h3>
                      </div>
                      <div className="space-y-3">
                        {subscriptionServices.map(renderServiceCard)}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()
        }

        {/* Step 1: Date & Time + Staff Selection (merged) */}
        {step === 1 &&
        <div className="space-y-6 animate-fade-in">
            <h2 className="text-2xl font-extrabold text-foreground">{language === "ar" ? "اختر الموعد والطاقم" : "Choose Date & Staff"}</h2>

            {/* DATE & TIME SECTION */}
            {isSubscription ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/20">
                  <span className="font-semibold text-foreground">
                    {language === "ar" ? "الزيارات المحددة" : "Visits selected"}
                  </span>
                  <Badge variant={subscriptionDates.length === requiredVisits ? "default" : "secondary"} className="text-sm px-3">
                    {subscriptionDates.length} / {requiredVisits}
                  </Badge>
                </div>

                <div>
                  <label className="text-sm font-semibold text-foreground mb-2 block">
                    {language === "ar" ? `اختر ${requiredVisits} تواريخ للزيارات` : `Select ${requiredVisits} visit dates`}
                  </label>
                  <div className="border border-border rounded-xl overflow-hidden">
                    <Calendar
                      mode="single"
                      selected={undefined}
                      defaultMonth={firstAvailableDate}
                      onSelect={handleSubscriptionDateToggle}
                      disabled={(date) => isBefore(date, tomorrow) || !isWorkingDay(date)}
                      modifiers={{
                        subscriptionSelected: subscriptionDates,
                      }}
                      modifiersClassNames={{
                        subscriptionSelected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                      }}
                      className="p-3 pointer-events-auto"
                    />
                  </div>
                </div>

                {subscriptionDates.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-foreground block">
                      {language === "ar" ? "التواريخ المختارة" : "Selected dates"}
                    </label>
                    {subscriptionDates.map((d, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl border border-border bg-card">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                            {idx + 1}
                          </div>
                          <span className="text-sm font-medium text-foreground">
                            {format(d, "EEEE, d MMMM", { locale: language === "ar" ? ar : enUS })}
                          </span>
                        </div>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeSubscriptionDate(d)}>
                          <X className="w-4 h-4 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {subscriptionDates.length > 0 && subscriptionDates.length < requiredVisits && (
                  <div className="flex items-start gap-3 p-3 rounded-xl bg-accent/10 border border-accent/20">
                    <CalendarIcon className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                    <p className="text-sm text-foreground">
                      {language === "ar"
                        ? `يرجى تحديد ${requiredVisits - subscriptionDates.length} ${requiredVisits - subscriptionDates.length === 1 ? "تاريخ إضافي" : "تواريخ إضافية"} لإكمال مواعيد الزيارات`
                        : `Please select ${requiredVisits - subscriptionDates.length} more date${requiredVisits - subscriptionDates.length > 1 ? "s" : ""} to complete your visit schedule`
                      }
                    </p>
                  </div>
                )}

                {subscriptionDates.length > 0 && (
                  <div>
                    <label className="text-sm font-semibold text-foreground mb-2 block">
                      {language === "ar" ? "وقت الزيارات" : "Visit time"} 
                      <span className="text-xs text-muted-foreground font-normal ms-1">
                        ({language === "ar" ? "يطبق على جميع الزيارات" : "applied to all visits"})
                      </span>
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {timeSlots.map((t_slot) => {
                        const blocked = isTimeSlotBlocked(t_slot);
                        return (
                          <Button
                            key={t_slot}
                            variant={selectedTime === t_slot ? "default" : "outline"}
                            size="sm"
                            onClick={() => !blocked && setSelectedTime(t_slot)}
                            disabled={blocked}
                            className={cn("rounded-full relative", blocked && "opacity-40 cursor-not-allowed")}
                          >
                            {formatTimeDisplay(t_slot)}
                            {blocked && <span className="absolute -top-1 -end-1 w-2 h-2 rounded-full bg-destructive" />}
                          </Button>
                        );
                      })}
                    </div>
                    {timeSlots.some(t_slot => isTimeSlotBlocked(t_slot)) && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-2">
                        <AlertCircle className="w-3 h-3 text-destructive" />
                        {language === "ar" ? "بعض الأوقات غير متاحة لأن الطاقم مشغول بحجوزات أخرى" : "Some times are unavailable as staff are busy with other bookings"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div>
                  <label className="text-sm font-semibold text-foreground mb-2 block">{t("book.date")}</label>
                  <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full justify-start text-left font-normal rounded-xl h-12", !selectedDate && "text-muted-foreground")}>
                        <CalendarIcon className="me-2 h-4 w-4" />
                        {selectedDate ? format(selectedDate, "dd/MM/yyyy") : t("book.select.date")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        defaultMonth={firstAvailableDate}
                        onSelect={(d) => {setSelectedDate(d);setSelectedTime("");setCalendarOpen(false);}}
                        disabled={(date) => isBefore(date, tomorrow) || !isWorkingDay(date)}
                        initialFocus
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <label className="text-sm font-semibold text-foreground mb-2 block">{t("book.time")}</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {timeSlots.map((t_slot) => {
                      const blocked = isTimeSlotBlocked(t_slot);
                      return (
                        <Button
                          key={t_slot}
                          variant={selectedTime === t_slot ? "default" : "outline"}
                          size="sm"
                          onClick={() => !blocked && setSelectedTime(t_slot)}
                          disabled={blocked}
                          className={cn("rounded-full relative", blocked && "opacity-40 cursor-not-allowed")}
                        >
                          {formatTimeDisplay(t_slot)}
                          {blocked && <span className="absolute -top-1 -end-1 w-2 h-2 rounded-full bg-destructive" />}
                        </Button>
                      );
                    })}
                  </div>
                  {timeSlots.some(t_slot => isTimeSlotBlocked(t_slot)) && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-2">
                      <AlertCircle className="w-3 h-3 text-destructive" />
                      {language === "ar" ? "بعض الأوقات غير متاحة لأن الطاقم مشغول بحجوزات أخرى" : "Some times are unavailable as staff are busy with other bookings"}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* DIVIDER between date/time and staff */}
            {(selectedDate || subscriptionDates.length > 0) && (
              <div className="border-t border-border pt-6">
                <h3 className="text-lg font-bold text-foreground mb-3">{t("book.choose.cleaner")}</h3>
                {workerCount > 1 &&
                  <p className="text-sm text-muted-foreground mb-3">
                    {t("book.select.workers.hint").replace("{count}", workerCount.toString())}
                  </p>
                }

                {/* No Preference */}
                <Card
                  className={cn("cursor-pointer transition-all duration-200 hover:shadow-lg mb-3", noPreference && "ring-2 ring-primary border-primary")}
                  onClick={handleNoPreference}>
                  <CardContent className="p-5 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center">
                      <User className="w-7 h-7 text-muted-foreground" />
                    </div>
                    <div>
                      <h4 className="font-bold text-foreground">{t("book.no.preference")}</h4>
                      <p className="text-sm text-muted-foreground">
                        {workerCount > 1 ? t("book.any.workers") : t("book.any.cleaner")}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {workerCount > 1 && !noPreference &&
                  <p className="text-sm font-medium text-primary mb-3">
                    {t("book.selected")} {selectedCleaners.length} / {workerCount}
                  </p>
                }

                <div className="space-y-3">
                  {[...cleaners].sort((a: any, b: any) => {
                    const teamA = teams.find((t: any) => t.id === a.team_id);
                    const teamB = teams.find((t: any) => t.id === b.team_id);
                    const nameA = teamA?.name || "zzz";
                    const nameB = teamB?.name || "zzz";
                    return nameA.localeCompare(nameB);
                  }).map((c: any) => {
                    const isSelected = !!selectedCleaners.find((sc: any) => sc.id === c.id);
                    const team = teams.find((t: any) => t.id === c.team_id);
                    const selectable = isCleanerSelectable(c);
                    const canSelect = selectable && (workerCount === 1 || selectedCleaners.length < workerCount || isSelected);
                    const isBusy = selectedTime ? isCleanerBusyAtSelectedTime(c.id) : false;

                    // Calculate available hours for busy cleaners
                    const getAvailableHours = () => {
                      if (!isBusy || !selectedService) return [];
                      const serviceDuration = Math.ceil(Number(selectedService.duration_per_visit || selectedService.duration_hours) || 1);
                      return timeSlots.filter(t_slot => {
                        const hour = parseInt(t_slot.split(":")[0], 10);
                        const newEnd = hour + serviceDuration;
                        return !datesToCheck.some(date => {
                          const dateStr = format(date, "yyyy-MM-dd");
                          const slots = busySlots.filter(s => s.date === dateStr && s.cleaner_id === c.id);
                          return slots.some(s => hour < s.end_hour && s.start_hour < newEnd);
                        });
                      });
                    };

                    const availableHours = isBusy ? getAvailableHours() : [];

                    return (
                      <Card
                        key={c.id}
                        className={cn(
                          "transition-all duration-200",
                          isBusy && !isSelected ? "border-destructive/30 opacity-60 cursor-not-allowed" :
                          isSelected && !noPreference ? "ring-2 ring-primary border-primary shadow-lg shadow-primary/10 bg-primary/5 cursor-pointer" :
                          canSelect && !noPreference ? "border-border cursor-pointer hover:shadow-lg" :
                          "border-border opacity-40 grayscale cursor-not-allowed"
                        )}
                        onClick={() => {
                          if (isBusy && !isSelected) return;
                          if (!canSelect && !isSelected) return;
                          if (noPreference) setNoPreference(false);
                          if (workerCount === 1) { setSelectedCleaners([c]); } else { handleToggleCleaner(c); }
                        }}>
                        <CardContent className="p-5">
                          <div className="flex items-center gap-4">
                            {c.photo_url ?
                              <img src={c.photo_url} alt={c.name} className={cn("w-14 h-14 rounded-2xl object-cover", isSelected && !noPreference && "ring-2 ring-primary")} /> :
                              <div className={cn("w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg", isSelected && !noPreference && "ring-2 ring-primary bg-primary/20")}>
                                {c.name.substring(0, 2).toUpperCase()}
                              </div>
                            }
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className={cn("font-bold", isSelected && !noPreference ? "text-primary" : "text-foreground")}>{c.name}</h4>
                                {team && workerCount > 1 && <span className="text-xs bg-secondary px-2 py-0.5 rounded-full text-muted-foreground">{team.name}</span>}
                                {isBusy && (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-destructive/10 text-destructive flex items-center gap-0.5">
                                    <AlertCircle className="w-3 h-3" />
                                    {language === "ar" ? "مشغول في هذا الوقت" : "Busy at this time"}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground">{c.specialty || t("book.general")}</p>
                              {(cleanerRatings as any)[c.id] && (
                                <div className="flex items-center gap-1 mt-0.5">
                                  <Star className="w-3.5 h-3.5 fill-accent text-accent" />
                                  <span className="text-xs font-semibold text-foreground">{(cleanerRatings as any)[c.id].avg}</span>
                                  <span className="text-xs text-muted-foreground">({(cleanerRatings as any)[c.id].count})</span>
                                </div>
                              )}
                            </div>
                            {isSelected && !noPreference &&
                              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                                <Check className="w-4 h-4 text-primary-foreground" />
                              </div>
                            }
                          </div>
                          {/* Show available hours for busy cleaners */}
                          {isBusy && availableHours.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-border">
                              <p className="text-xs text-muted-foreground mb-1.5">
                                {language === "ar" ? "متاحة في:" : "Available at:"}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {availableHours.slice(0, 6).map(h => (
                                  <span key={h} className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                                    {formatTimeDisplay(h)}
                                  </span>
                                ))}
                                {availableHours.length > 6 && (
                                  <span className="text-[10px] text-muted-foreground">+{availableHours.length - 6}</span>
                                )}
                              </div>
                            </div>
                          )}
                          {isBusy && availableHours.length === 0 && (
                            <div className="mt-3 pt-3 border-t border-border">
                              <p className="text-xs text-destructive">
                                {language === "ar" ? "غير متاحة طوال اليوم" : "Unavailable all day"}
                              </p>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {workerCount > 1 && cleaners.length === 0 && !noPreference && selectedCleaners.length === 0 &&
                  <p className="text-sm text-muted-foreground text-center py-4">
                    {t("book.no.teams.available")}
                  </p>
                }
              </div>
            )}
          </div>
        }

        {/* Step 2: Details */}
        {step === 2 &&
        <div className="space-y-5 animate-fade-in">
            <h2 className="text-2xl font-extrabold text-foreground">{t("book.your.details")}</h2>
            <div>
              <label className="text-sm font-semibold text-foreground mb-1.5 block">{t("book.fullname")}</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("book.fullname.placeholder")} maxLength={100} className="rounded-xl h-12" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground mb-1.5 block flex items-center gap-1">
                <MessageCircle className="w-4 h-4 text-primary" /> {t("book.whatsapp")}
              </label>
              <Input value={phone} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 8); setPhone(v); }} placeholder={t("book.whatsapp.placeholder")} maxLength={8} inputMode="numeric" pattern="[0-9]*" className="rounded-xl h-12" dir="ltr" />
              <p className="text-xs text-muted-foreground mt-1">{t("book.whatsapp.hint")}</p>
            </div>
            <KuwaitAddressForm value={address} onChange={setAddress} language={language} />
            <div>
              <label className="text-sm font-semibold text-foreground mb-1.5 block">{t("book.notes")}</label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("book.notes.placeholder")} maxLength={500} rows={3} className="rounded-xl" />
            </div>
          </div>
        }

        {/* Step 3: Review */}
        {step === 3 &&
        <div className="space-y-5 animate-fade-in">
            <h2 className="text-2xl font-extrabold text-foreground">{t("book.review.title")}</h2>
            <Card className="border-0 shadow-xl">
              <CardContent className="p-6 space-y-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("book.service")}</span>
                  <div className="text-end">
                    <span className="font-semibold text-foreground">{selectedService ? getServiceName(selectedService, language) : ""}</span>
                    {isSubscription && (
                      <Badge variant="secondary" className="ms-2 text-[10px]">{language === "ar" ? "اشتراك" : "Subscription"}</Badge>
                    )}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("book.workers")}</span>
                  <span className="font-semibold text-foreground">×{workerCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("book.cleaner")}</span>
                  <span className="font-semibold text-foreground">
                    {noPreference ? t("book.no.preference") : selectedCleaners.map((c: any) => c.name).join(", ")}
                  </span>
                </div>

                {isSubscription ? (
                  <>
                    <div>
                      <span className="text-muted-foreground block mb-2">{language === "ar" ? "مواعيد الزيارات" : "Visit Dates"}</span>
                      <div className="space-y-1.5">
                        {subscriptionDates.map((d, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-sm">
                            <span className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">{idx + 1}</span>
                            <span className="font-semibold text-foreground">{format(d, "EEEE, d MMM", { locale: language === "ar" ? ar : enUS })}</span>
                            <span className="text-muted-foreground">· {formatTimeDisplay(selectedTime)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("book.date")}</span>
                      <span className="font-semibold text-foreground">{selectedDate ? format(selectedDate, "dd/MM/yyyy") : ""}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("book.time")}</span>
                      <span className="font-semibold text-foreground">{selectedTime ? formatTimeDisplay(selectedTime) : ""}</span>
                    </div>
                  </>
                )}

                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("book.customer")}</span>
                  <span className="font-semibold text-foreground">{name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("book.whatsapp")}</span>
                  <span className="font-semibold text-foreground" dir="ltr">{phone}</span>
                </div>
                {isAddressValid(address) &&
              <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("book.address")}</span>
                    <span className="font-semibold text-foreground text-end max-w-[60%]">{formatStructuredAddress(address, language)}</span>
                  </div>
              }
                <div className="border-t border-border pt-4 flex justify-between">
                  <span className="text-lg font-extrabold text-foreground">{t("book.total")}</span>
                  <span className="text-lg font-extrabold text-primary">{formatPrice(totalPrice, language)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        }

        {/* Navigation */}
        <div className="flex justify-between mt-8">
          <Button variant="outline" className="rounded-full gap-1" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            <BackArrow className="w-4 h-4" /> {t("book.back")}
          </Button>
          {step < 3 ?
          <Button className="rounded-full gap-1" onClick={() => setStep(step + 1)} disabled={!canNext()}>
              {t("book.next")} <NextArrow className="w-4 h-4" />
            </Button> :
          <Button className="rounded-full gap-1" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? t("book.booking") : t("book.confirm")} <Check className="w-4 h-4" />
            </Button>
          }
        </div>
      </div>
    </div>);
};

export default Book;
