import { useEffect, useState, useRef } from "react";
import BulkBookingUpload from "@/components/BulkBookingUpload";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import AdminOverview from "@/components/AdminOverview";
import DataManager from "@/components/DataManager";
import UsersManager from "@/components/UsersManager";
import TelegramSettings from "@/components/TelegramSettings";
import RecurringBookingDetector from "@/components/RecurringBookingDetector";
import { notifyTelegramNewBooking } from "@/lib/telegram";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LogOut, Plus, Pencil, Trash2, MessageCircle, CalendarIcon, Clock, Star, Link as LinkIcon, Copy, Upload, Image, Sun, Moon, Globe, Check, Users, MapPin, Phone, Filter, X, Settings, PaintBucket, GripVertical, Database, UserCog, Eye, EyeOff, Bell, Settings2, ArrowUpDown } from "lucide-react";
import VisualEditor from "@/components/VisualEditor";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import logoImage from "@/assets/logo.svg";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const Admin = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [session, setSession] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("");
  const [displayName, setDisplayName] = useState<string>("");
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  // Check if user is admin or sub-user and load permissions
  useEffect(() => {
    if (!session) return;
    const checkRole = async () => {
      const userId = session.user.id;
      // Check admin role
      const { data: roleData } = await supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
      if (roleData) {
        setIsAdmin(true);
        setUserPermissions([]); // admin has all access
        // Extract admin display name from email
        const email = session.user.email || "";
        setDisplayName(email.split("@")[0] || "Admin");
        setPermissionsLoaded(true);
        return;
      }
      // Sub-user: load permissions + username
      const { data: perms } = await supabase.from("user_permissions").select("permission").eq("user_id", userId);
      setUserPermissions(perms?.map((p: any) => p.permission) || []);
      setIsAdmin(false);

      const { data: managedUser } = await supabase.from("managed_users").select("username").eq("user_id", userId).maybeSingle();
      setDisplayName(managedUser?.username || session.user.email?.split("@")[0] || "User");

      setPermissionsLoaded(true);
    };
    checkRole();
  }, [session]);

  // Heartbeat: update last_seen_at for managed (sub) users
  useEffect(() => {
    if (!session || !permissionsLoaded || isAdmin) return;

    const updateLastSeen = async () => {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const accessToken = currentSession?.access_token;
      const userId = currentSession?.user?.id;
      if (!accessToken || !userId) return;

      const { error } = await supabase.functions.invoke("manage-users", {
        body: { action: "update_last_seen", user_id: userId },
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (error) {
        console.error("update_last_seen heartbeat failed", error);
      }
    };

    updateLastSeen();
    const interval = setInterval(updateLastSeen, 30 * 1000); // every 30s for live presence
    return () => clearInterval(interval);
  }, [session, permissionsLoaded, isAdmin]);

  // Set active tab once permissions are loaded
  useEffect(() => {
    if (!permissionsLoaded || activeTab) return;
    const hp = (p: string) => isAdmin || userPermissions.includes(p);
    if (hp("view_overview")) setActiveTab("overview");
    else if (hp("view_bookings")) setActiveTab("bookings");
    else if (hp("manage_services")) setActiveTab("services");
    else if (hp("manage_workers")) setActiveTab("cleaners");
    else if (hp("manage_teams")) setActiveTab("teams");
    else if (hp("manage_availability")) setActiveTab("availability");
    else if (hp("access_data_manager")) setActiveTab("data-manager");
    else if (hp("manage_users")) setActiveTab("users");
    else setActiveTab("overview");
  }, [permissionsLoaded, isAdmin, userPermissions]);

  const hasPermission = (perm: string) => isAdmin || userPermissions.includes(perm);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) navigate("/admin-login");
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (!session) navigate("/admin-login");
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  // ---- DATA QUERIES ----
  const { data: services = [] } = useQuery({
    queryKey: ["admin-services"],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").order("display_order" as any);
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const { data: cleaners = [] } = useQuery({
    queryKey: ["admin-cleaners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cleaners").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const { data: teams = [] } = useQuery({
    queryKey: ["admin-teams"],
    queryFn: async () => {
      const { data, error } = await supabase.from("teams").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const { data: workerPricing = [] } = useQuery({
    queryKey: ["admin-worker-pricing"],
    queryFn: async () => {
      const { data, error } = await supabase.from("service_worker_pricing").select("*").order("worker_count");
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const { data: bookings = [] } = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: async () => {
      const pageSize = 1000;
      let allData: any[] = [];
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("bookings")
          .select("*, services(name, service_type, visits_count), cleaners(name), booking_workers(cleaner_id, cleaners(name))")
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        allData = allData.concat(data || []);
        if (!data || data.length < pageSize) break;
        from += pageSize;
      }
      return allData;
    },
    enabled: !!session,
  });

  // Realtime subscription for live booking updates (debounced to avoid request storms)
  useEffect(() => {
    if (!session) return;

    let invalidateTimer: number | null = null;

    const channel = supabase
      .channel('admin-bookings-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          if (invalidateTimer) return;
          invalidateTimer = window.setTimeout(() => {
            queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
            queryClient.invalidateQueries({ queryKey: ["direct-expanded-visits"] });
            invalidateTimer = null;
          }, 1200);
        }
      )
      .subscribe();

    return () => {
      if (invalidateTimer) window.clearTimeout(invalidateTimer);
      supabase.removeChannel(channel);
    };
  }, [session, queryClient]);

  const { data: bookingSources = [] } = useQuery({
    queryKey: ["admin-booking-sources"],
    queryFn: async () => {
      const { data, error } = await supabase.from("booking_sources").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  // Query to get expanded Direct visits (each visit as separate row)
  const { data: directExpandedVisits = [] } = useQuery({
    queryKey: ["direct-expanded-visits"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_direct_expanded_visits" as any);
      if (error) return [];
      return data as any[];
    },
    enabled: !!session,
  });

  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [unseenFilter, setUnseenFilter] = useState<string>("all");
  const [sourceManagerOpen, setSourceManagerOpen] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);
  const [bookingsPage, setBookingsPage] = useState(1);
  const BOOKINGS_PER_PAGE = 50;

  // Advanced search filters
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDateRange, setSearchDateRange] = useState<{ from?: Date; to?: Date }>({});
  const searchDateFrom = searchDateRange.from;
  const searchDateTo = searchDateRange.to;
  const [searchStatus, setSearchStatus] = useState<string>("all");
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [searchCleaner, setSearchCleaner] = useState<string>("all");
  const [searchBookingType, setSearchBookingType] = useState<string>("all");
  const [searchText, setSearchText] = useState("");
  const [sortOption, setSortOption] = useState<string>("newest");

  const unseenCount = bookings.filter((b: any) => !b.is_seen && b.status === "pending").length;

  const markAsSeen = async (bookingId: string) => {
    await supabase.from("bookings").update({ is_seen: true }).eq("id", bookingId);
    queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
  };

  const markAllAsSeen = async () => {
    const unseenIds = bookings.filter((b: any) => !b.is_seen && b.status === "pending").map((b: any) => b.id);
    if (unseenIds.length === 0) return;
    await supabase.from("bookings").update({ is_seen: true }).in("id", unseenIds);
    queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
    toast({ title: language === "ar" ? "تم تحديد الكل كمقروء" : "All marked as seen" });
  };

  const bulkToggle = (id: string) => {
    const next = new Set(bulkSelectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setBulkSelectedIds(next);
  };

  const [completedConfirmOpen, setCompletedConfirmOpen] = useState(false);
  const [pendingBulkStatus, setPendingBulkStatus] = useState<string | null>(null);

  const executeBulkChangeStatus = async (newStatus: string) => {
    const ids = Array.from(bulkSelectedIds);
    if (ids.length === 0) return;
    const chunkSize = 200;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const { error } = await supabase.from("bookings").update({ status: newStatus }).in("id", chunk);
      if (error) {
        toast({ title: language === "ar" ? "خطأ" : "Error", description: error.message, variant: "destructive" });
        return;
      }
      // Also update all associated booking_visits for these bookings
      await supabase.from("booking_visits").update({ status: newStatus } as any).in("booking_id", chunk);
    }
    toast({ title: language === "ar" ? "تم التحديث" : "Updated", description: `${ids.length} ${language === "ar" ? "طلب" : "booking(s)"} → ${newStatus}` });
    setBulkSelectedIds(new Set());
    setBulkMode(false);
    await queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
    await queryClient.invalidateQueries({ queryKey: ["direct-expanded-visits"] });
  };

  const bulkChangeStatus = (newStatus: string) => {
    if (newStatus === "completed") {
      setPendingBulkStatus("completed");
      setCompletedConfirmOpen(true);
    } else {
      executeBulkChangeStatus(newStatus);
    }
  };

  const { data: onlineSourceColor = "#3B82F6" } = useQuery({
    queryKey: ["online-source-color"],
    queryFn: async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "online_source_color").maybeSingle();
      return data?.value || "#3B82F6";
    },
    enabled: !!session,
  });

  const { data: businessHours = [] } = useQuery({
    queryKey: ["admin-business-hours"],
    queryFn: async () => {
      const { data, error } = await supabase.from("business_hours").select("*").order("day_of_week");
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reviews").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/admin-login");
  };

  if (!session || !permissionsLoaded) return null;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto flex items-center justify-between py-3 px-4">
          <div className="flex items-center gap-3">
            <img src={logoImage} alt="House Care" className="h-14 w-auto object-contain" />
            <div>
              <h1 className="font-display text-lg font-bold text-foreground">{language === "ar" ? "لوحة التحكم" : "Admin Panel"}</h1>
              <p className="text-xs text-muted-foreground">{session.user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="rounded-full text-xs gap-1.5 px-3">
              <Globe className="w-4 h-4" />
              {language === "ar" ? "EN" : "عربي"}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full">
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={handleLogout}>
              <LogOut className="w-4 h-4 me-1" /> {language === "ar" ? "خروج" : "Logout"}
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        {/* Welcome message */}
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold text-foreground">
            {language === "ar" ? `مرحباً، ${displayName} 👋` : `Welcome, ${displayName} 👋`}
          </h2>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 flex-wrap">
            {(isAdmin || hasPermission("view_overview")) && <TabsTrigger value="overview">Overview</TabsTrigger>}
            {(isAdmin || hasPermission("view_bookings")) && (
              <TabsTrigger value="bookings" className="relative gap-1.5">
                Bookings
                {unseenCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-destructive text-destructive-foreground">
                    {unseenCount}
                  </span>
                )}
              </TabsTrigger>
            )}
            {(isAdmin || hasPermission("manage_services")) && <TabsTrigger value="services">Services</TabsTrigger>}
            {(isAdmin || hasPermission("manage_workers")) && <TabsTrigger value="cleaners">Workers</TabsTrigger>}
            {(isAdmin || hasPermission("manage_teams")) && <TabsTrigger value="teams">Teams</TabsTrigger>}
            {(isAdmin || hasPermission("manage_availability")) && <TabsTrigger value="availability">Availability</TabsTrigger>}
            {isAdmin && <TabsTrigger value="visual-editor" className="gap-1.5"><PaintBucket className="w-3.5 h-3.5" /> Visual Editor</TabsTrigger>}
            {(isAdmin || hasPermission("access_data_manager")) && <TabsTrigger value="data-manager" className="gap-1.5"><Database className="w-3.5 h-3.5" /> Data Manager</TabsTrigger>}
            {(isAdmin || hasPermission("manage_users")) && <TabsTrigger value="users" className="gap-1.5"><UserCog className="w-3.5 h-3.5" /> Users</TabsTrigger>}
            {isAdmin && <TabsTrigger value="settings" className="gap-1.5"><Settings2 className="w-3.5 h-3.5" /> {language === "ar" ? "إعدادات" : "Settings"}</TabsTrigger>}
          </TabsList>

          {/* OVERVIEW TAB */}
          {(isAdmin || hasPermission("view_overview")) && (
            <TabsContent value="overview">
              <AdminOverview
                bookings={bookings}
                services={services}
                cleaners={cleaners}
                reviews={reviews}
                bookingSources={bookingSources}
                onlineSourceColor={onlineSourceColor}
                directVisitsCount={directExpandedVisits.length}
              />
            </TabsContent>
          )}

          {/* BOOKINGS TAB */}
          {(isAdmin || hasPermission("view_bookings")) && (
          <TabsContent value="bookings">
            <div className="space-y-4">
              {isAdmin && <RecurringBookingDetector bookings={bookings} services={services} language={language} />}
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="font-display text-2xl font-bold text-foreground">Bookings</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Advanced Search Toggle */}
                  <Button
                    variant={searchOpen ? "default" : "outline"}
                    size="sm"
                    className="rounded-full gap-1.5 text-xs"
                    onClick={() => setSearchOpen(!searchOpen)}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    {language === "ar" ? "بحث متقدم" : "Advanced Search"}
                  </Button>
                  {/* Sort option */}
                  <Select value={sortOption} onValueChange={setSortOption}>
                    <SelectTrigger className="w-44 rounded-full h-9 text-xs">
                      <ArrowUpDown className="w-3.5 h-3.5 me-1.5 text-muted-foreground" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">{language === "ar" ? "الأحدث أولاً" : "Newest First"}</SelectItem>
                      <SelectItem value="oldest">{language === "ar" ? "الأقدم أولاً" : "Oldest First"}</SelectItem>
                      <SelectItem value="price">{language === "ar" ? "السعر (الأعلى أولاً)" : "Price (High to Low)"}</SelectItem>
                    </SelectContent>
                  </Select>
                  {/* Unseen filter */}
                  <div className="flex items-center rounded-full border border-input bg-background h-9 overflow-hidden text-sm">
                    <button
                      onClick={() => setUnseenFilter("all")}
                      className={cn("px-3 h-full transition-colors", unseenFilter === "all" ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
                    >
                      {language === "ar" ? "الكل" : "All"}
                    </button>
                    <button
                      onClick={() => setUnseenFilter("unseen")}
                      className={cn("px-3 h-full transition-colors flex items-center gap-1.5", unseenFilter === "unseen" ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {language === "ar" ? "جديد" : "Unseen"}
                      {unseenCount > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[10px] font-bold rounded-full bg-destructive text-destructive-foreground">
                          {unseenCount}
                        </span>
                      )}
                    </button>
                  </div>
                  {unseenCount > 0 && (
                    <Button variant="ghost" size="sm" className="rounded-full text-xs gap-1" onClick={markAllAsSeen}>
                      <Eye className="w-3.5 h-3.5" />
                      {language === "ar" ? "قراءة الكل" : "Mark all seen"}
                    </Button>
                  )}
                  {/* Source filter */}
                  <Select value={sourceFilter} onValueChange={setSourceFilter}>
                    <SelectTrigger className="w-40 rounded-full h-9">
                      <Filter className="w-3.5 h-3.5 me-1.5 text-muted-foreground" />
                      <SelectValue placeholder="All sources" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Sources</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                      {bookingSources.map((s: any) => (
                        <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {/* Source manager button */}
                  {(isAdmin || hasPermission("edit_bookings")) && (
                    <>
                      <SourceManagerDialog
                        bookingSources={bookingSources}
                        open={sourceManagerOpen}
                        onOpenChange={setSourceManagerOpen}
                      />
                      <AddBookingDialog services={services} cleaners={cleaners} bookingSources={bookingSources} teams={teams} />
                      <BookingWhatsAppSetting />
                    </>
                  )}
                  {(isAdmin || hasPermission("change_status")) && (
                    <Button
                      variant={bulkMode ? "default" : "outline"}
                      size="sm"
                      className="rounded-full gap-1.5 text-xs"
                      onClick={() => { setBulkMode(!bulkMode); setBulkSelectedIds(new Set()); }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {language === "ar" ? "تحديد متعدد" : "Bulk Select"}
                    </Button>
                  )}
                </div>
              </div>

              {/* Advanced Search Panel */}
              {searchOpen && (
                <Card className="border-primary/20 bg-primary/[0.02]">
                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {/* Text search */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          {language === "ar" ? "بحث (اسم / رقم حجز / هاتف)" : "Search (name / ref / phone)"}
                        </label>
                        <Input
                          placeholder={language === "ar" ? "ابحث..." : "Search..."}
                          value={searchText}
                          onChange={(e) => { setSearchText(e.target.value); setBookingsPage(1); }}
                          className="h-9"
                        />
                      </div>
                      {/* Date Range */}
                      <div className="space-y-1.5 col-span-2 sm:col-span-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          {language === "ar" ? "نطاق التاريخ" : "Date Range"}
                        </label>
                        <Popover open={dateRangeOpen} onOpenChange={setDateRangeOpen}>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-9", !searchDateFrom && "text-muted-foreground")}>
                              <CalendarIcon className="w-3.5 h-3.5 me-2" />
                              {searchDateFrom && searchDateTo
                                ? `${format(searchDateFrom, "dd/MM/yyyy")} - ${format(searchDateTo, "dd/MM/yyyy")}`
                                : searchDateFrom
                                  ? `${format(searchDateFrom, "dd/MM/yyyy")} ...`
                                  : (language === "ar" ? "اختر الفترة" : "Select range")}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="range"
                              selected={searchDateFrom ? { from: searchDateFrom, to: searchDateTo } : undefined}
                              onSelect={(range: any) => {
                                setSearchDateRange({ from: range?.from, to: range?.to });
                                setBookingsPage(1);
                                if (range?.from && range?.to) {
                                  setDateRangeOpen(false);
                                }
                              }}
                              numberOfMonths={1}
                              className="p-3 pointer-events-auto"
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      {/* Status filter */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          {language === "ar" ? "الحالة" : "Status"}
                        </label>
                        <Select value={searchStatus} onValueChange={(v) => { setSearchStatus(v); setBookingsPage(1); }}>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">{language === "ar" ? "جميع الحالات" : "All Statuses"}</SelectItem>
                            <SelectItem value="pending">{language === "ar" ? "قيد الانتظار" : "Pending"}</SelectItem>
                            <SelectItem value="confirmed">{language === "ar" ? "مؤكد" : "Confirmed"}</SelectItem>
                            <SelectItem value="completed">{language === "ar" ? "مكتمل" : "Completed"}</SelectItem>
                            <SelectItem value="cancelled">{language === "ar" ? "ملغي" : "Cancelled"}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {/* Cleaner filter */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          {language === "ar" ? "العاملة" : "Worker"}
                        </label>
                        <Select value={searchCleaner} onValueChange={(v) => { setSearchCleaner(v); setBookingsPage(1); }}>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">{language === "ar" ? "جميع العاملات" : "All Workers"}</SelectItem>
                            {cleaners.map((c: any) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {/* Booking Type filter */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          {language === "ar" ? "نوع الطلب" : "Booking Type"}
                        </label>
                        <Select value={searchBookingType} onValueChange={(v) => { setSearchBookingType(v); setBookingsPage(1); }}>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">{language === "ar" ? "الكل" : "All Types"}</SelectItem>
                            <SelectItem value="daily">{language === "ar" ? "طلب يومي" : "Daily"}</SelectItem>
                            <SelectItem value="subscription">{language === "ar" ? "اشتراك شهري" : "Subscription"}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-xs gap-1"
                        onClick={() => {
                          setSearchText("");
                          setSearchDateRange({});
                          setSearchStatus("all");
                          setSearchCleaner("all");
                          setSearchBookingType("all");
                          setBookingsPage(1);
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                        {language === "ar" ? "مسح الفلاتر" : "Clear Filters"}
                      </Button>
                      {(searchText || searchDateFrom || searchDateTo || searchStatus !== "all" || searchCleaner !== "all" || searchBookingType !== "all") && (
                        <span className="text-xs text-muted-foreground">
                          {language === "ar" ? "الفلاتر مفعّلة" : "Filters active"}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Bulk action bar */}
              {bulkMode && (
                <div className="flex items-center gap-3 flex-wrap p-3 rounded-lg border border-primary/20 bg-primary/5">
                  <Checkbox
                    checked={(() => {
                      let filtered = sourceFilter === "all" ? bookings : bookings.filter((b: any) => b.booking_source === sourceFilter);
                      if (unseenFilter === "unseen") filtered = filtered.filter((b: any) => !b.is_seen && b.status === "pending");
                      // Advanced filters
                      if (searchStatus !== "all") filtered = filtered.filter((b: any) => b.status === searchStatus);
                      if (searchCleaner !== "all") filtered = filtered.filter((b: any) => b.cleaner_id === searchCleaner);
                      if (searchBookingType !== "all") filtered = filtered.filter((b: any) => b.services?.service_type === searchBookingType);
                      if (searchDateFrom) filtered = filtered.filter((b: any) => b.booking_date >= format(searchDateFrom, "yyyy-MM-dd"));
                      if (searchDateTo) filtered = filtered.filter((b: any) => b.booking_date <= format(searchDateTo, "yyyy-MM-dd"));
                      if (searchText.trim()) {
                        const q = searchText.trim().toLowerCase();
                        filtered = filtered.filter((b: any) => b.customer_name?.toLowerCase().includes(q) || b.reference_number?.toLowerCase().includes(q) || b.whatsapp_number?.includes(q) || b.address?.toLowerCase().includes(q) || b.notes?.toLowerCase().includes(q));
                      }
                      return filtered.length > 0 && filtered.every((b: any) => bulkSelectedIds.has(b.id));
                    })()}
                    onCheckedChange={(checked) => {
                      let filtered = sourceFilter === "all" ? bookings : bookings.filter((b: any) => b.booking_source === sourceFilter);
                      if (unseenFilter === "unseen") filtered = filtered.filter((b: any) => !b.is_seen && b.status === "pending");
                      if (searchStatus !== "all") filtered = filtered.filter((b: any) => b.status === searchStatus);
                      if (searchCleaner !== "all") filtered = filtered.filter((b: any) => b.cleaner_id === searchCleaner);
                      if (searchBookingType !== "all") filtered = filtered.filter((b: any) => b.services?.service_type === searchBookingType);
                      if (searchDateFrom) filtered = filtered.filter((b: any) => b.booking_date >= format(searchDateFrom, "yyyy-MM-dd"));
                      if (searchDateTo) filtered = filtered.filter((b: any) => b.booking_date <= format(searchDateTo, "yyyy-MM-dd"));
                      if (searchText.trim()) {
                        const q = searchText.trim().toLowerCase();
                        filtered = filtered.filter((b: any) => b.customer_name?.toLowerCase().includes(q) || b.reference_number?.toLowerCase().includes(q) || b.whatsapp_number?.includes(q) || b.address?.toLowerCase().includes(q) || b.notes?.toLowerCase().includes(q));
                      }
                      setBulkSelectedIds(checked ? new Set(filtered.map((b: any) => b.id)) : new Set());
                    }}
                  />
                  <span className="text-sm font-medium">
                    {bulkSelectedIds.size > 0
                      ? (language === "ar" ? `${bulkSelectedIds.size} محدد` : `${bulkSelectedIds.size} selected`)
                      : (language === "ar" ? "تحديد الكل" : "Select all")}
                  </span>
                  {bulkSelectedIds.size > 0 && (
                    <div className="flex items-center gap-2 ms-auto flex-wrap">
                      <span className="text-xs text-muted-foreground">{language === "ar" ? "تغيير الحالة إلى:" : "Change status to:"}</span>
                      {["pending", "confirmed", "completed", "cancelled"].map((s) => (
                        <Button
                          key={s}
                          size="sm"
                          variant="outline"
                          className={cn("rounded-full text-xs capitalize h-7",
                            s === "pending" && "border-orange-400 text-orange-600 hover:bg-orange-50",
                            s === "confirmed" && "border-emerald-400 text-emerald-600 hover:bg-emerald-50",
                            s === "completed" && "border-emerald-600 text-emerald-700 hover:bg-emerald-50",
                            s === "cancelled" && "border-red-400 text-red-600 hover:bg-red-50",
                          )}
                          onClick={() => bulkChangeStatus(s)}
                        >
                          {s}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {(() => {
                // For Direct source, use expanded visits instead of bookings
                const isDirectFilter = sourceFilter === "Direct";
                let filtered: any[] = isDirectFilter 
                  ? directExpandedVisits.map((v: any) => ({
                      ...v,
                      id: v.id,
                      _booking_id: v.booking_id,
                      status: v.visit_status,
                      services: { name: v.service_name, service_type: v.service_type },
                      cleaners: { name: v.cleaner_name },
                      booking_date: v.visit_date || v.booking_date,
                      booking_time: v.visit_time || v.booking_time,
                      _is_visit: v.is_visit,
                    }))
                  : sourceFilter === "all" ? bookings : bookings.filter((b: any) => b.booking_source === sourceFilter);
                if (unseenFilter === "unseen") filtered = filtered.filter((b: any) => !b.is_seen && b.status === "pending");
                // Advanced filters
                if (searchStatus !== "all") filtered = filtered.filter((b: any) => b.status === searchStatus);
                if (searchCleaner !== "all") filtered = filtered.filter((b: any) => b.cleaner_id === searchCleaner);
                if (searchBookingType !== "all") filtered = filtered.filter((b: any) => (b.services?.service_type || b.service_type) === searchBookingType);
                if (searchDateFrom) filtered = filtered.filter((b: any) => b.booking_date >= format(searchDateFrom, "yyyy-MM-dd"));
                if (searchDateTo) filtered = filtered.filter((b: any) => b.booking_date <= format(searchDateTo, "yyyy-MM-dd"));
                if (searchText.trim()) {
                  const q = searchText.trim().toLowerCase();
                  filtered = filtered.filter((b: any) => b.customer_name?.toLowerCase().includes(q) || b.reference_number?.toLowerCase().includes(q) || b.whatsapp_number?.includes(q) || b.address?.toLowerCase().includes(q) || b.notes?.toLowerCase().includes(q));
                }
                // Apply sorting
                const getRefNum = (ref: string) => parseInt(ref?.replace(/\D/g, "") || "0", 10);

                filtered = [...filtered].sort((a: any, b: any) => {
                  const createdA = new Date(a.created_at).getTime();
                  const createdB = new Date(b.created_at).getTime();
                  const createdDiff = createdA - createdB;
                  const refDiff = getRefNum(a.reference_number) - getRefNum(b.reference_number);

                  switch (sortOption) {
                    case "oldest":
                      if (createdDiff !== 0) return createdDiff;
                      return refDiff;
                    case "price":
                      return (b.price || 0) - (a.price || 0);
                    case "newest":
                    default:
                      if (createdDiff !== 0) return -createdDiff;
                      return -refDiff;
                  }
                });
                if (filtered.length === 0) return <p className="text-muted-foreground">{language === "ar" ? "لا توجد نتائج." : "No bookings found."}</p>;
                const totalPages = Math.ceil(filtered.length / BOOKINGS_PER_PAGE);
                const paginated = filtered.slice((bookingsPage - 1) * BOOKINGS_PER_PAGE, bookingsPage * BOOKINGS_PER_PAGE);
                return (
                  <>
                    <p className="text-xs text-muted-foreground mb-2">
                      {language === "ar" 
                        ? `عرض ${(bookingsPage - 1) * BOOKINGS_PER_PAGE + 1}-${Math.min(bookingsPage * BOOKINGS_PER_PAGE, filtered.length)} من ${filtered.length} ${isDirectFilter ? "زيارة" : "طلب"}`
                        : `Showing ${(bookingsPage - 1) * BOOKINGS_PER_PAGE + 1}-${Math.min(bookingsPage * BOOKINGS_PER_PAGE, filtered.length)} of ${filtered.length} ${isDirectFilter ? "visits" : "bookings"}`}
                    </p>
                    {paginated.map((b: any) => (
                  <Card key={b.id} className={cn(
                    !b.is_seen && b.status === "pending" && "ring-2 ring-primary/30 bg-primary/[0.03]",
                    bulkMode && bulkSelectedIds.has(b.id) && "ring-2 ring-primary bg-primary/5"
                  )}>
                    <CardContent className="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex gap-3">
                          {bulkMode && (
                            <Checkbox
                              checked={bulkSelectedIds.has(b.id)}
                              onCheckedChange={() => bulkToggle(b.id)}
                              className="mt-1"
                            />
                          )}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {!b.is_seen && b.status === "pending" && (
                              <Badge className="bg-primary text-primary-foreground text-[10px] px-1.5 py-0 font-bold animate-pulse">
                                NEW
                              </Badge>
                            )}
                            <span className="font-display font-semibold text-foreground">{b.customer_name}</span>
                            <Badge className={
                              b.status === "pending" ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600" :
                              b.status === "confirmed" ? "bg-emerald-400 text-white border-emerald-400 hover:bg-emerald-500" :
                              b.status === "completed" ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700" :
                              b.status === "cancelled" ? "bg-red-500 text-white border-red-500 hover:bg-red-600" :
                              ""
                            }>
                              {b.status}
                            </Badge>
                            {b.worker_count > 1 && (
                              <Badge variant="outline" className="gap-1">
                                <Users className="w-3 h-3" /> ×{b.worker_count}
                              </Badge>
                            )}
                            {(() => {
                              const srcName = b.booking_source || "online";
                              const srcObj = bookingSources.find((s: any) => s.name === srcName);
                              const srcColor = srcObj?.color || (srcName === "online" ? onlineSourceColor : "#6B7280");
                              return (
                                <span
                                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize"
                                  style={{
                                    backgroundColor: `${srcColor}18`,
                                    borderColor: `${srcColor}30`,
                                    color: srcColor,
                                  }}
                                >
                                  {srcName}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {b.services?.name} · {(() => {
                              const bwNames = (b.booking_workers || []).map((w: any) => w.cleaners?.name).filter(Boolean);
                              return bwNames.length > 0 ? bwNames.join(" & ") : b.cleaners?.name || "No preference";
                            })()}
                            {b.services?.service_type === "subscription" && (
                              <Badge variant="secondary" className="ms-2 text-[10px] px-1.5 py-0">Subscription · {b.services?.visits_count || 0} visits</Badge>
                            )}
                          </p>
                          <p className="text-sm font-medium">
                            <Clock className="w-3.5 h-3.5 inline me-1" />
                            {language === "ar" ? "موعد الخدمة:" : "Scheduled:"} {(() => {
                              const d = new Date(`${b.booking_date}T${b.booking_time || "00:00:00"}`);
                              return `${format(d, "dd/MM/yyyy")} ${d.toLocaleTimeString(language === "ar" ? "ar-KW" : "en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
                            })()}
                          </p>
                          <div className="flex items-center gap-3 flex-wrap text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" /> {b.whatsapp_number}
                            </span>
                            {b.address && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5" /> {b.address}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium text-primary">KWD {Number(b.price).toFixed(3)}</p>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span>Ref: {b.reference_number}</span>
                            <span className="flex items-center gap-1 font-medium">{language === "ar" ? "تم الطلب:" : "Placed at"} {(() => {
                              if (b.booking_source === 'online') {
                                const d = new Date(b.created_at);
                                return `${format(d, "dd/MM/yyyy")} ${d.toLocaleTimeString(language === "ar" ? "ar-KW" : "en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
                              }
                              const d = new Date(`${b.booking_date}T${b.booking_time || "00:00:00"}`);
                              return `${format(d, "dd/MM/yyyy")} ${d.toLocaleTimeString(language === "ar" ? "ar-KW" : "en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
                            })()}</span>
                          </div>
                          {b.notes && <p className="text-xs text-muted-foreground italic mt-1">Notes: {b.notes}</p>}
                          {b.services?.service_type === "subscription" && (
                            <SubscriptionVisitsPanel bookingId={b.id} />
                          )}
                        </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {!b.is_seen && b.status === "pending" && (
                            <Button variant="outline" size="sm" className="rounded-full gap-1 text-xs" onClick={() => markAsSeen(b.id)}>
                              <Eye className="w-3.5 h-3.5" /> {language === "ar" ? "مقروء" : "Mark seen"}
                            </Button>
                          )}
                          {(isAdmin || hasPermission("contact_customers")) && (
                            <a href={`https://wa.me/${b.whatsapp_number.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer">
                              <Button variant="outline" size="sm" className="rounded-full gap-1">
                                <MessageCircle className="w-4 h-4" /> WhatsApp
                              </Button>
                            </a>
                          )}
                          {b.status === "completed" && (
                            <ReviewLinkButton booking={b} />
                          )}
                          {(isAdmin || hasPermission("change_status")) && (
                            <StatusChanger bookingId={b.id} currentStatus={b.status} />
                          )}
                          {(isAdmin || hasPermission("edit_bookings")) && (
                            <AssignWorkersDialog booking={b} cleaners={cleaners} />
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-4">
                        <Button variant="outline" size="sm" disabled={bookingsPage <= 1} onClick={() => setBookingsPage(1)}>
                          {language === "ar" ? "الأولى" : "First"}
                        </Button>
                        <Button variant="outline" size="sm" disabled={bookingsPage <= 1} onClick={() => setBookingsPage(p => p - 1)}>
                          {language === "ar" ? "السابق" : "Prev"}
                        </Button>
                        <span className="text-sm text-muted-foreground px-3">
                          {language === "ar" ? `${bookingsPage} من ${totalPages}` : `${bookingsPage} / ${totalPages}`}
                        </span>
                        <Button variant="outline" size="sm" disabled={bookingsPage >= totalPages} onClick={() => setBookingsPage(p => p + 1)}>
                          {language === "ar" ? "التالي" : "Next"}
                        </Button>
                        <Button variant="outline" size="sm" disabled={bookingsPage >= totalPages} onClick={() => setBookingsPage(totalPages)}>
                          {language === "ar" ? "الأخيرة" : "Last"}
                        </Button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          {/* Bulk Completed Confirmation */}
          <AlertDialog open={completedConfirmOpen} onOpenChange={setCompletedConfirmOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{language === "ar" ? "هل أنت متأكد؟" : "Are you sure?"}</AlertDialogTitle>
                <AlertDialogDescription>
                  {language === "ar"
                    ? `سيتم تغيير حالة ${bulkSelectedIds.size} طلب إلى "مكتمل". هل تريد المتابعة؟`
                    : `${bulkSelectedIds.size} booking(s) will be marked as completed. Continue?`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{language === "ar" ? "لا" : "No"}</AlertDialogCancel>
                <AlertDialogAction onClick={() => { setCompletedConfirmOpen(false); executeBulkChangeStatus("completed"); }}>
                  {language === "ar" ? "نعم" : "Yes"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          </TabsContent>
          )}

          {/* SERVICES TAB */}
          {(isAdmin || hasPermission("manage_services")) && (
          <TabsContent value="services">
            <ServicesTab services={services} workerPricing={workerPricing} queryClient={queryClient} toast={toast} />
          </TabsContent>
          )}

          {/* WORKERS TAB */}
          {(isAdmin || hasPermission("manage_workers")) && (
          <TabsContent value="cleaners">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-foreground">Workers</h2>
                <CleanerDialog teams={teams} />
              </div>
              {cleaners.map((c: any) => {
                const cleanerReviews = reviews.filter((r: any) => r.cleaner_id === c.id);
                const avgRating = cleanerReviews.length > 0
                  ? (cleanerReviews.reduce((sum: number, r: any) => sum + r.rating, 0) / cleanerReviews.length).toFixed(1)
                  : null;
                const team = teams.find((t: any) => t.id === c.team_id);
                return (
                  <Card key={c.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          {c.photo_url ? (
                            <img src={c.photo_url} alt={c.name} className="w-12 h-12 rounded-full object-cover" />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-display font-bold text-sm">
                              {c.name.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-display font-semibold text-foreground">{c.name}</h4>
                              {!c.is_active && <Badge variant="outline">Inactive</Badge>}
                              {team && <Badge variant="secondary">{team.name}</Badge>}
                              {avgRating && (
                                <span className="flex items-center gap-1 text-sm text-accent">
                                  <Star className="w-3.5 h-3.5 fill-accent" /> {avgRating}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">{c.specialty || "General"}</p>
                          </div>
                        </div>
                        <div className="flex gap-2 items-center">
                          <CleanerDialog cleaner={c} teams={teams} />
                          <ToggleActive table="cleaners" id={c.id} isActive={c.is_active} queryKey="admin-cleaners" />
                        </div>
                      </div>
                      {cleanerReviews.length > 0 && (
                        <div className="mt-4 border-t border-border pt-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Reviews ({cleanerReviews.length})</p>
                            <button
                              onClick={() => {
                                const el = document.getElementById(`reviews-${c.id}`);
                                if (el) el.classList.toggle("hidden");
                              }}
                              className="text-xs text-primary hover:underline font-medium"
                            >
                              View
                            </button>
                          </div>
                          <div id={`reviews-${c.id}`} className="hidden space-y-2">
                          {cleanerReviews.map((r: any) => (
                            <div key={r.id} className="bg-secondary/30 rounded-xl p-3">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-sm font-semibold text-foreground">{r.customer_name}</span>
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star key={s} className={cn("w-3 h-3", s <= r.rating ? "fill-accent text-accent" : "text-border")} />
                                  ))}
                                </div>
                              </div>
                              {r.comment && <p className="text-sm text-muted-foreground">{r.comment}</p>}
                              <p className="text-xs text-muted-foreground mt-1">Ref: {r.reference_number} · {format(new Date(r.created_at), "dd/MM/yyyy")}</p>
                            </div>
                          ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
          )}

          {/* TEAMS TAB */}
          {(isAdmin || hasPermission("manage_teams")) && (
          <TabsContent value="teams">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-foreground">Teams</h2>
                <TeamDialog />
              </div>
              <p className="text-sm text-muted-foreground">Group workers into teams. When a customer books multiple workers, they can only select workers from the same team.</p>
              {teams.length === 0 && <p className="text-muted-foreground">No teams yet. Create one to start grouping workers.</p>}
              {teams.map((t: any) => {
                const teamMembers = cleaners.filter((c: any) => c.team_id === t.id);
                return (
                  <Card key={t.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-display font-semibold text-foreground">{t.name}</h4>
                          <p className="text-sm text-muted-foreground">
                            {teamMembers.length} worker{teamMembers.length !== 1 ? "s" : ""}
                            {teamMembers.length > 0 && ": "}
                            {teamMembers.map((m: any) => m.name).join(", ")}
                          </p>
                        </div>
                        <div className="flex gap-2 items-center">
                          <TeamDialog team={t} />
                          {hasPermission("delete_records") && <DeleteButton table="teams" id={t.id} queryKey="admin-teams" />}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
          )}

          {/* AVAILABILITY TAB */}
          {(isAdmin || hasPermission("manage_availability")) && (
          <TabsContent value="availability">
            <BusinessHoursEditor businessHours={businessHours} />
          </TabsContent>
          )}

          {/* VISUAL EDITOR TAB */}
          {isAdmin && (
          <TabsContent value="visual-editor">
            <VisualEditor />
          </TabsContent>
          )}

          {/* DATA MANAGER TAB */}
          {(isAdmin || hasPermission("access_data_manager")) && (
          <TabsContent value="data-manager">
            <DataManager bookings={bookings} reviews={reviews} services={services} cleaners={cleaners} bookingSources={bookingSources} isAdmin={isAdmin} userPermissions={userPermissions} />
          </TabsContent>
          )}

          {/* USERS MANAGEMENT TAB */}
          {(isAdmin || hasPermission("manage_users")) && (
          <TabsContent value="users">
            <UsersManager />
          </TabsContent>
          )}

          {/* SETTINGS TAB */}
          {isAdmin && (
          <TabsContent value="settings">
            <TelegramSettings />
          </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
};

// ---- SUB-COMPONENTS ----

function SourceManagerDialog({ bookingSources, open, onOpenChange }: { bookingSources: any[]; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [customSource, setCustomSource] = useState("");
  const [addingSource, setAddingSource] = useState(false);
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [editingSourceName, setEditingSourceName] = useState("");
  const [editingSourceColor, setEditingSourceColor] = useState("");
  const [deleteSourceId, setDeleteSourceId] = useState<string | null>(null);
  const [deleteSourceName, setDeleteSourceName] = useState("");
  const [onlineColor, setOnlineColor] = useState("#3B82F6");
  const [editingOnlineColor, setEditingOnlineColor] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  const PRESET_COLORS = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#06B6D4", "#6B7280"];

  const { data: onlineColorSetting } = useQuery({
    queryKey: ["online-source-color"],
    queryFn: async () => {
      const { data } = await supabase.from("site_settings").select("value").eq("key", "online_source_color").maybeSingle();
      return data?.value || "#3B82F6";
    },
  });

  useEffect(() => {
    if (onlineColorSetting) setOnlineColor(onlineColorSetting);
  }, [onlineColorSetting]);

  const saveOnlineColor = async (color: string) => {
    setOnlineColor(color);
    await supabase.from("site_settings").upsert({ key: "online_source_color", value: color, updated_at: new Date().toISOString() }, { onConflict: "key" });
    qc.invalidateQueries({ queryKey: ["online-source-color"] });
  };

  const addNewSource = async () => {
    const trimmed = customSource.trim();
    if (!trimmed) return;
    const { error } = await supabase.from("booking_sources").insert({ name: trimmed });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-booking-sources"] });
    setCustomSource("");
    setAddingSource(false);
    toast({ title: "Source added", description: `"${trimmed}" is now available` });
  };

  const removeSource = async (sourceId: string) => {
    const { error } = await supabase.from("booking_sources").delete().eq("id", sourceId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-booking-sources"] });
    setDeleteSourceId(null);
    toast({ title: "Source removed" });
  };

  const updateSource = async () => {
    if (!editingSourceId || !editingSourceName.trim()) return;
    const { error } = await supabase.from("booking_sources").update({ name: editingSourceName.trim(), color: editingSourceColor }).eq("id", editingSourceId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-booking-sources"] });
    setEditingSourceId(null);
    toast({ title: "Source updated" });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="rounded-full gap-1 h-9">
            <Settings className="w-3.5 h-3.5" /> Sources
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-display">Manage Booking Sources</DialogTitle></DialogHeader>
          <div className="space-y-3 pt-2">
            {/* Online source (fixed, color only) */}
            <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                  style={{ backgroundColor: `${onlineColor}18`, borderColor: `${onlineColor}30`, color: onlineColor }}
                >
                  online
                </span>
                <span className="text-xs text-muted-foreground">(fixed)</span>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs gap-1"
                onClick={() => setEditingOnlineColor(!editingOnlineColor)}
              >
                <div className="w-4 h-4 rounded-full border" style={{ backgroundColor: onlineColor }} />
                Color
              </Button>
            </div>
            {editingOnlineColor && (
              <div className="flex gap-1.5 flex-wrap ps-3">
                {PRESET_COLORS.map((c) => (
                  <button key={c} type="button"
                    className={cn("w-6 h-6 rounded-full border-2 transition-all", onlineColor === c ? "border-foreground scale-110" : "border-transparent")}
                    style={{ backgroundColor: c }}
                    onClick={() => { saveOnlineColor(c); setEditingOnlineColor(false); }}
                  />
                ))}
              </div>
            )}

            {/* Custom sources */}
            {bookingSources.map((s: any) => (
              <div key={s.id} className="flex items-center justify-between p-3 rounded-xl border border-border">
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize"
                  style={{ backgroundColor: `${s.color || '#6B7280'}18`, borderColor: `${s.color || '#6B7280'}30`, color: s.color || '#6B7280' }}
                >
                  {s.name}
                </span>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7"
                    onClick={() => { setEditingSourceId(s.id); setEditingSourceName(s.name); setEditingSourceColor(s.color || '#3B82F6'); }}
                  >
                    <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7"
                    onClick={() => { setDeleteSourceId(s.id); setDeleteSourceName(s.name); }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}

            {/* Edit inline */}
            {editingSourceId && (
              <div className="border border-border rounded-lg p-3 space-y-2 bg-muted/30">
                <label className="text-xs font-medium block">Edit Source</label>
                <Input value={editingSourceName} onChange={(e) => setEditingSourceName(e.target.value)} className="h-8 text-sm" placeholder="Source name" />
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Color</label>
                  <div className="flex gap-1.5 flex-wrap">
                    {PRESET_COLORS.map((c) => (
                      <button key={c} type="button"
                        className={cn("w-6 h-6 rounded-full border-2 transition-all", editingSourceColor === c ? "border-foreground scale-110" : "border-transparent")}
                        style={{ backgroundColor: c }}
                        onClick={() => setEditingSourceColor(c)}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-7 text-xs rounded-full" onClick={updateSource}>Save</Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingSourceId(null)}>Cancel</Button>
                </div>
              </div>
            )}

            {/* Add new source */}
            {addingSource ? (
              <div className="flex items-center gap-2">
                <Input value={customSource} onChange={(e) => setCustomSource(e.target.value)} placeholder="e.g. JC" className="h-8 text-sm flex-1" onKeyDown={(e) => e.key === "Enter" && addNewSource()} />
                <Button type="button" size="sm" className="h-7 text-xs rounded-full" onClick={addNewSource}>Add</Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAddingSource(false)}>Cancel</Button>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" className="w-full rounded-full text-xs h-8 gap-1" onClick={() => setAddingSource(true)}>
                <Plus className="w-3.5 h-3.5" /> Add New Source
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteSourceId} onOpenChange={(v) => { if (!v) setDeleteSourceId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Source</AlertDialogTitle>
            <AlertDialogDescription>Are you sure you want to delete "{deleteSourceName}"? This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteSourceId && removeSource(deleteSourceId)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AddBookingDialog({ services, cleaners, bookingSources, teams }: { services: any[]; cleaners: any[]; bookingSources: any[]; teams: any[] }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [customerName, setCustomerName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [selectedCleanerIds, setSelectedCleanerIds] = useState<string[]>([]);
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTime, setBookingTime] = useState("");
  const [price, setPrice] = useState("");
  const [workerCount, setWorkerCount] = useState("1");
  const [notes, setNotes] = useState("");
  const [address, setAddress] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("pending");
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  // Default to first custom source when opening
  useEffect(() => {
    if (open && !source && bookingSources.length > 0) {
      setSource(bookingSources[0].name);
    }
  }, [open, bookingSources]);

  // Auto-fill price when service changes
  useEffect(() => {
    if (serviceId) {
      const svc = services.find((s: any) => s.id === serviceId);
      if (svc) setPrice(Number(svc.price).toString());
    }
  }, [serviceId, services]);

  const save = async () => {
    if (!customerName.trim() || !whatsappNumber.trim() || !serviceId || !bookingDate || !bookingTime) {
      toast({ title: "Missing fields", description: "Please fill all required fields", variant: "destructive" });
      return;
    }
    if (!source) {
      toast({ title: "Missing source", description: "Please select a booking source", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("create_public_booking", {
        p_customer_name: customerName.trim(),
        p_whatsapp_number: whatsappNumber.trim(),
        p_service_id: serviceId,
        p_cleaner_id: selectedCleanerIds.length > 0 ? selectedCleanerIds[0] : null as any,
        p_cleaner_ids: selectedCleanerIds.length > 0 ? selectedCleanerIds : null as any,
        p_booking_date: bookingDate,
        p_booking_time: bookingTime,
        p_price: parseFloat(price) || 0,
        p_worker_count: parseInt(workerCount) || 1,
        p_notes: notes.trim() || null,
        p_address: address.trim() || null,
        p_booking_source: source,
      });
      if (error) throw error;
      if (data && data[0]?.booking_id) {
        const updates: any = {};
        if (source !== "online") updates.booking_source = source;
        if (status !== "pending") updates.status = status;
        if (Object.keys(updates).length > 0) {
          await supabase.from("bookings").update(updates).eq("id", data[0].booking_id);
        }
      }
      // Send telegram notification (fire-and-forget)
      if (data && data[0]?.booking_id) notifyTelegramNewBooking(data[0].booking_id);
      qc.invalidateQueries({ queryKey: ["admin-bookings"] });
      qc.invalidateQueries({ queryKey: ["direct-expanded-visits"] });
      toast({ title: "Booking created!" });
      setOpen(false);
      setCustomerName(""); setWhatsappNumber(""); setServiceId(""); setSelectedCleanerIds([]);
      setBookingDate(""); setBookingTime(""); setPrice(""); setWorkerCount("1");
      setNotes(""); setAddress(""); setSource(""); setStatus("pending");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setMode("single"); }}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-full gap-1">
          <Plus className="w-4 h-4" /> Add Booking
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-2xl">
        <DialogHeader><DialogTitle className="font-display">Add Booking</DialogTitle></DialogHeader>

        {/* Single / Bulk toggle */}
        <div className="flex gap-2 border border-border rounded-full p-1 w-fit">
          <Button
            type="button"
            variant={mode === "single" ? "default" : "ghost"}
            size="sm"
            className="rounded-full text-xs h-7 px-4"
            onClick={() => setMode("single")}
          >
            Single
          </Button>
          <Button
            type="button"
            variant={mode === "bulk" ? "default" : "ghost"}
            size="sm"
            className="rounded-full text-xs h-7 px-4 gap-1"
            onClick={() => setMode("bulk")}
          >
            <Upload className="w-3.5 h-3.5" /> Bulk
          </Button>
        </div>

        {/* Source selection - shared for both modes */}
        <div>
          <label className="text-sm font-medium mb-1.5 block">Order Source</label>
          <div className="flex flex-wrap gap-2">
            {bookingSources.map((s: any) => (
              <Button
                key={s.id}
                type="button"
                variant={source === s.name ? "default" : "outline"}
                size="sm"
                className="rounded-full capitalize text-xs h-7"
                style={source !== s.name ? { backgroundColor: `${s.color || '#6B7280'}18`, borderColor: `${s.color || '#6B7280'}30`, color: s.color || '#6B7280' } : {}}
                onClick={() => setSource(s.name)}
              >
                {s.name}
              </Button>
            ))}
            {bookingSources.length === 0 && (
              <p className="text-xs text-muted-foreground">No sources yet. Add sources via the Sources button.</p>
            )}
          </div>
        </div>

        {mode === "bulk" ? (
          <BulkBookingUpload
            services={services}
            cleaners={cleaners}
            bookingSources={bookingSources}
            teams={teams}
            source={source}
            onDone={() => setOpen(false)}
          />
        ) : (
        <div className="space-y-3">
          <Input placeholder="Customer Name *" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          <Input placeholder="WhatsApp Number * (e.g. +96555131000)" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} />
          <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />

          <div>
            <label className="text-sm font-medium mb-1 block">Service *</label>
            <Select value={serviceId} onValueChange={setServiceId}>
              <SelectTrigger><SelectValue placeholder="Select service" /></SelectTrigger>
              <SelectContent>
                {services.filter((s: any) => (s as any).show_in_manual !== false).map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>{s.name} - KWD {Number(s.price).toFixed(3)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Workers ({selectedCleanerIds.length}/{workerCount} selected)</label>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              <div
                className={cn(
                  "flex items-center gap-3 p-2 rounded-xl border cursor-pointer transition-all",
                  selectedCleanerIds.length === 0 ? "ring-2 ring-primary border-primary bg-primary/5" : "border-border hover:shadow-md"
                )}
                onClick={() => setSelectedCleanerIds([])}
              >
                <div className={cn("w-10 h-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-bold text-sm", selectedCleanerIds.length === 0 && "ring-2 ring-primary bg-primary/20 text-primary")}>
                  <Users className="w-5 h-5" />
                </div>
                <span className="text-sm font-medium">No preference</span>
                {selectedCleanerIds.length === 0 && (
                  <div className="ml-auto w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                    <Check className="w-3 h-3 text-primary-foreground" />
                  </div>
                )}
              </div>
              {cleaners.filter((c: any) => c.is_active).map((c: any) => {
                const isSelected = selectedCleanerIds.includes(c.id);
                const isFull = !isSelected && selectedCleanerIds.length >= parseInt(workerCount);
                const team = teams.find((t: any) => t.id === c.team_id);
                return (
                  <div key={c.id}
                    className={cn("flex items-center gap-3 p-2 rounded-xl border transition-all",
                      isSelected ? "ring-2 ring-primary border-primary bg-primary/5 cursor-pointer"
                        : isFull ? "border-border opacity-40 grayscale cursor-not-allowed"
                        : "border-border cursor-pointer hover:shadow-md"
                    )}
                    onClick={() => {
                      if (isFull) return;
                      if (isSelected) setSelectedCleanerIds(prev => prev.filter(id => id !== c.id));
                      else setSelectedCleanerIds(prev => [...prev, c.id]);
                    }}
                  >
                    {c.photo_url ? (
                      <img src={c.photo_url} alt={c.name} className={cn("w-10 h-10 rounded-full object-cover", isSelected && "ring-2 ring-primary")} />
                    ) : (
                      <div className={cn("w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm", isSelected && "ring-2 ring-primary bg-primary/20")}>
                        {c.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={cn("text-sm font-semibold truncate", isSelected ? "text-primary" : "text-foreground")}>{c.name}</span>
                        {team && <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded-full text-muted-foreground whitespace-nowrap">{team.name}</span>}
                      </div>
                      {c.specialty && <p className="text-xs text-muted-foreground truncate">{c.specialty}</p>}
                    </div>
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-primary-foreground" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">Date *</label>
              <Input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Time *</label>
              <Input type="time" value={bookingTime} onChange={(e) => setBookingTime(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">Price (KWD)</label>
              <Input type="number" step="0.001" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Workers</label>
              <Select value={workerCount} onValueChange={setWorkerCount}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4].map((n) => (
                    <SelectItem key={n} value={String(n)}>{n} Worker{n > 1 ? "s" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Status</label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Textarea placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button className="w-full rounded-full" onClick={save} disabled={saving}>
            {saving ? "Creating..." : "Create Booking"}
          </Button>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
function BookingWhatsAppSetting() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState("");

  const { data: setting } = useQuery({
    queryKey: ["booking-whatsapp-setting"],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_settings").select("value").eq("key", "booking_whatsapp_number").single();
      if (error) return "+96551502510";
      return data.value;
    },
  });

  useEffect(() => {
    if (setting) setNumber(setting);
  }, [setting]);

  const save = async () => {
    const { error } = await supabase.from("site_settings").update({ value: number.trim(), updated_at: new Date().toISOString() }).eq("key", "booking_whatsapp_number");
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Saved", description: "Booking WhatsApp number updated" });
      queryClient.invalidateQueries({ queryKey: ["booking-whatsapp-setting"] });
      setEditing(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {editing ? (
        <>
          <Input value={number} onChange={(e) => setNumber(e.target.value)} className="w-48 h-9 text-sm" placeholder="+96551502510" />
          <Button size="sm" className="rounded-full" onClick={save}>Save</Button>
          <Button size="sm" variant="ghost" className="rounded-full" onClick={() => { setNumber(setting || ""); setEditing(false); }}>Cancel</Button>
        </>
      ) : (
        <Button variant="outline" size="sm" className="rounded-full gap-1.5" onClick={() => setEditing(true)}>
          <MessageCircle className="w-4 h-4" /> {setting || "Set WhatsApp"}
        </Button>
      )}
    </div>
  );
}

function ReviewLinkButton({ booking }: { booking: any }) {
  const { toast } = useToast();
  const [reviewed, setReviewed] = useState(false);
  const [checking, setChecking] = useState(true);
  const reviewUrl = `${window.location.origin}/review/${booking.id}`;

  useEffect(() => {
    supabase
      .from("reviews")
      .select("id")
      .eq("booking_id", booking.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setReviewed(true);
        setChecking(false);
      });
  }, [booking.id]);

  const copyLink = () => {
    navigator.clipboard.writeText(reviewUrl);
    toast({ title: "Link copied!", description: "Review link copied to clipboard" });
  };

  const sendViaWhatsApp = (msgLang: "ar" | "en") => {
    const bwNames = (booking.booking_workers || []).map((w: any) => w.cleaners?.name).filter(Boolean);
    const names = bwNames.length > 0 ? bwNames.join(" & ") : booking.cleaners?.name || "";
    const url = `${reviewUrl}?lang=${msgLang}`;
    const message = msgLang === "ar"
      ? `مرحباً ${booking.customer_name}! شكراً لاختياركم House Care 🏠✨\n${names ? `نتمنى أن خدمة ${names} نالت رضاكم.\n` : ""}نود سماع رأيك حول الخدمة:\n${url}`
      : `Hi ${booking.customer_name}! Thank you for choosing House Care 🏠✨\n${names ? `We hope you enjoyed the service by ${names}.\n` : ""}We'd love to hear your feedback:\n${url}`;
    const phone = booking.whatsapp_number.replace(/[^0-9]/g, "");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank");
  };

  if (checking) return null;

  if (reviewed) {
    return (
      <Button variant="outline" size="sm" className="rounded-full gap-1 opacity-60 cursor-default" disabled>
        <Check className="w-4 h-4 text-primary" /> Reviewed
      </Button>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-full gap-1">
          <Star className="w-4 h-4" /> Review
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3 space-y-2">
        <p className="text-sm font-semibold text-foreground">Send Review Link</p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1 gap-1 rounded-full" onClick={copyLink}>
            <Copy className="w-3.5 h-3.5" /> Copy
          </Button>
          <Button size="sm" className="flex-1 gap-1 rounded-full" onClick={() => sendViaWhatsApp("ar")}>
            <MessageCircle className="w-3.5 h-3.5" /> عربي
          </Button>
          <Button size="sm" variant="outline" className="flex-1 gap-1 rounded-full" onClick={() => sendViaWhatsApp("en")}>
            <MessageCircle className="w-3.5 h-3.5" /> EN
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function StatusChanger({ bookingId, currentStatus }: { bookingId: string; currentStatus: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [confirmCompleted, setConfirmCompleted] = useState(false);
  const update = async (status: string) => {
    const { error } = await supabase.from("bookings").update({ status }).eq("id", bookingId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    // Also update all associated booking_visits
    await supabase.from("booking_visits").update({ status } as any).eq("booking_id", bookingId);
    qc.invalidateQueries({ queryKey: ["admin-bookings"] });
    qc.invalidateQueries({ queryKey: ["direct-expanded-visits"] });
    qc.invalidateQueries({ queryKey: ["booking-visits", bookingId] });
  };
  const handleChange = (status: string) => {
    if (status === "completed") {
      setConfirmCompleted(true);
    } else {
      update(status);
    }
  };
  return (
    <>
      <Select value={currentStatus} onValueChange={handleChange}>
        <SelectTrigger className="w-32 rounded-full h-9"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="confirmed">Confirmed</SelectItem>
          <SelectItem value="completed">Completed</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </SelectContent>
      </Select>
      <AlertDialog open={confirmCompleted} onOpenChange={setConfirmCompleted}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>هل أنت متأكد؟ / Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>سيتم تغيير حالة الطلب إلى "مكتمل". هل تريد المتابعة؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>لا / No</AlertDialogCancel>
            <AlertDialogAction onClick={() => { update("completed"); setConfirmCompleted(false); }}>نعم / Yes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AssignWorkersDialog({ booking, cleaners }: { booking: any; cleaners: any[] }) {
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { language } = useLanguage();

  const workerCount = booking.worker_count || 1;
  const bookingDate = booking.booking_date;
  const bookingHour = parseInt((booking.booking_time || "0").split(":")[0], 10);

  const { data: busySlots = [] } = useQuery({
    queryKey: ["busy-slots-assign", bookingDate],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_busy_slots", { p_date: bookingDate });
      if (error) throw error;
      return data || [];
    },
    enabled: open,
  });

  const { data: svcData } = useQuery({
    queryKey: ["svc-duration", booking.service_id],
    queryFn: async () => {
      const { data } = await supabase.from("services").select("duration_hours, duration_per_visit").eq("id", booking.service_id).maybeSingle();
      return data;
    },
    enabled: open,
  });

  const duration = svcData?.duration_per_visit || svcData?.duration_hours || 2;
  const endHour = bookingHour + Math.ceil(duration);

  // Exclude workers already assigned to THIS booking from busy check
  const currentWorkerIds = (booking.booking_workers || []).map((w: any) => w.cleaner_id).filter(Boolean);

  const isCleanerBusy = (cleanerId: string) => {
    // If worker is already assigned to this booking, they're not "busy" for it
    if (currentWorkerIds.includes(cleanerId)) return false;
    return busySlots.some((s: any) =>
      s.cleaner_id === cleanerId &&
      bookingHour < s.end_hour && s.start_hour < endHour
    );
  };

  const toggleCleaner = (id: string) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= workerCount) {
        // Allow swapping: remove first selected and add new one
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await supabase.from("booking_workers").delete().eq("booking_id", booking.id);
      if (selectedIds.length > 0) {
        const rows = selectedIds.map(cid => ({ booking_id: booking.id, cleaner_id: cid }));
        const { error } = await supabase.from("booking_workers").insert(rows);
        if (error) throw error;
        await supabase.from("bookings").update({ cleaner_id: selectedIds[0] }).eq("id", booking.id);
      } else {
        await supabase.from("bookings").update({ cleaner_id: null }).eq("id", booking.id);
      }
      toast({ title: language === "ar" ? (selectedIds.length > 0 ? "تم التعيين" : "تم إلغاء التعيين") : (selectedIds.length > 0 ? "Workers assigned" : "Workers unassigned") });
      qc.invalidateQueries({ queryKey: ["admin-bookings"] });
      setOpen(false);
      setSelectedIds([]);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const activCleaners = cleaners.filter((c: any) => c.is_active);

  // Pre-select already assigned workers when opening
  const handleOpen = (v: boolean) => {
    setOpen(v);
    if (v) {
      const existing = (booking.booking_workers || []).map((w: any) => w.cleaner_id).filter(Boolean);
      setSelectedIds(existing);
    } else {
      setSelectedIds([]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        {(() => {
          const hasWorkers = (booking.booking_workers || []).length > 0 || booking.cleaner_id;
          return (
            <Button
              variant="outline"
              size="sm"
              className={`rounded-full gap-1 text-xs ${hasWorkers ? "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900" : ""}`}
            >
              <Users className="w-3.5 h-3.5" />
              {hasWorkers
                ? (language === "ar" ? "تم التعيين" : "Assigned")
                : (language === "ar" ? "تعيين" : "Assign")}
            </Button>
          );
        })()}
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{language === "ar" ? "تعيين عاملات" : "Assign Workers"}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground mb-3">
          {language === "ar"
            ? `اختر ${workerCount} عاملة للحجز ${booking.reference_number}`
            : `Select ${workerCount} worker(s) for booking ${booking.reference_number}`}
        </p>
        <div className="space-y-2 max-h-[300px] overflow-y-auto">
          {/* Unassign option */}
          <div
            onClick={() => setSelectedIds([])}
            className={cn(
              "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
              selectedIds.length === 0 ? "border-destructive bg-destructive/5" : "hover:bg-accent/50"
            )}
          >
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
              <X className="w-4 h-4" />
            </div>
            <span className="font-medium text-sm">{language === "ar" ? "بدون تعيين" : "Unassigned"}</span>
            {selectedIds.length === 0 && <Check className="w-4 h-4 text-destructive ml-auto" />}
          </div>
          {activCleaners.map((c: any) => {
            const busy = isCleanerBusy(c.id);
            const selected = selectedIds.includes(c.id);
            return (
              <div
                key={c.id}
                onClick={() => !busy && toggleCleaner(c.id)}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  busy && "opacity-50 cursor-not-allowed bg-muted",
                  selected && !busy && "border-primary bg-primary/5",
                  !busy && !selected && "hover:bg-accent/50"
                )}
              >
                {c.photo_url ? (
                  <img src={c.photo_url} alt={c.name} className="w-9 h-9 rounded-full object-cover" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                    {c.name.substring(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="flex-1">
                  <span className="font-medium text-sm">{c.name}</span>
                  {busy && (
                    <p className="text-xs text-destructive">
                      {language === "ar" ? "مشغولة في هذا الوقت" : "Busy at this time"}
                    </p>
                  )}
                </div>
                {selected && <Check className="w-4 h-4 text-primary" />}
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={() => setOpen(false)}>
            {language === "ar" ? "إلغاء" : "Cancel"}
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving
              ? (language === "ar" ? "جاري التعيين..." : "Assigning...")
              : (language === "ar" ? `تعيين (${selectedIds.length}/${workerCount})` : `Assign (${selectedIds.length}/${workerCount})`)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SubscriptionVisitsPanel({ bookingId }: { bookingId: string }) {
  const [expanded, setExpanded] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: visits = [], isLoading } = useQuery({
    queryKey: ["booking-visits", bookingId],
    queryFn: async () => {
      const { data, error } = await supabase.from("booking_visits" as any).select("*").eq("booking_id", bookingId).order("visit_date");
      if (error) throw error;
      return data as any[];
    },
    enabled: expanded,
  });

  const updateVisit = async (visitId: string, updates: any) => {
    const { error } = await supabase.from("booking_visits" as any).update(updates).eq("id", visitId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["booking-visits", bookingId] });
    toast({ title: "Visit updated" });
  };

  const statusColor = (s: string) => {
    if (s === "pending") return "bg-orange-500 text-white";
    if (s === "completed") return "bg-emerald-600 text-white";
    if (s === "cancelled") return "bg-red-500 text-white";
    return "bg-muted text-muted-foreground";
  };

  return (
    <div className="mt-3">
      <Button
        variant="outline"
        size="sm"
        className="rounded-full text-xs gap-1.5"
        onClick={() => setExpanded(!expanded)}
      >
        <CalendarIcon className="w-3.5 h-3.5" />
        {expanded ? "Hide Visits" : "Show Visits"}
      </Button>
      {expanded && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Loading visits...</p>
          ) : visits.length === 0 ? (
            <p className="text-xs text-muted-foreground">No visits recorded</p>
          ) : (
            visits.map((v: any, idx: number) => (
              <div key={v.id} className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/30 gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-[11px]">{idx + 1}</span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{v.visit_date ? v.visit_date.split("-").reverse().join("/") : ""}</p>
                    <p className="text-xs text-muted-foreground">{v.visit_time}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={cn("text-[10px]", statusColor(v.status))}>{v.status}</Badge>
                  <Select value={v.status} onValueChange={(s) => updateVisit(v.id, { status: s })}>
                    <SelectTrigger className="w-28 h-7 text-xs rounded-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function ToggleActive({ table, id, isActive, queryKey }: { table: string; id: string; isActive: boolean; queryKey: string }) {
  const qc = useQueryClient();
  const toggle = async () => {
    await supabase.from(table as any).update({ is_active: !isActive } as any).eq("id", id);
    qc.invalidateQueries({ queryKey: [queryKey] });
  };
  return <Switch checked={isActive} onCheckedChange={toggle} />;
}

function DeleteButton({ table, id, queryKey }: { table: string; id: string; queryKey: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const del = async () => {
    const { error } = await supabase.from(table as any).delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    qc.invalidateQueries({ queryKey: [queryKey] });
    toast({ title: "Deleted" });
  };
  return <Button variant="ghost" size="icon" onClick={del}><Trash2 className="w-4 h-4 text-destructive" /></Button>;
}

function ServiceDeleteButton({ id }: { id: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [checking, setChecking] = useState(false);
  const del = async () => {
    setChecking(true);
    // Check if any bookings reference this service
    const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("service_id", id);
    if (count && count > 0) {
      toast({ title: "Cannot delete", description: `This service has ${count} booking(s) linked to it. Unpublish it instead.`, variant: "destructive" });
      setChecking(false);
      return;
    }
    const { error } = await supabase.from("services").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      setChecking(false);
      return;
    }
    // Also delete related worker pricing
    await supabase.from("service_worker_pricing").delete().eq("service_id", id);
    qc.invalidateQueries({ queryKey: ["admin-services"] });
    qc.invalidateQueries({ queryKey: ["admin-worker-pricing"] });
    toast({ title: "Deleted" });
    setChecking(false);
  };
  return <Button variant="ghost" size="icon" onClick={del} disabled={checking}><Trash2 className="w-4 h-4 text-destructive" /></Button>;
}

function TeamDialog({ team }: { team?: any }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(team?.name || "");
  const qc = useQueryClient();
  const { toast } = useToast();

  const save = async () => {
    const { error } = team
      ? await supabase.from("teams").update({ name }).eq("id", team.id)
      : await supabase.from("teams").insert({ name });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-teams"] });
    setOpen(false);
    if (!team) setName("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={team ? "ghost" : "default"} size={team ? "icon" : "sm"} className={team ? "" : "rounded-full gap-1"}>
          {team ? <Pencil className="w-4 h-4" /> : <><Plus className="w-4 h-4" /> Add Team</>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-display">{team ? "Edit" : "Add"} Team</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2">
          <Input placeholder="Team name (e.g. Team A)" value={name} onChange={(e) => setName(e.target.value)} />
          <Button className="w-full rounded-full" onClick={save}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SortableServiceCard({ s, pricing, queryClient }: { s: any; pricing: any[]; queryClient: any }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 50 : undefined, opacity: isDragging ? 0.8 : 1 };

  return (
    <div ref={setNodeRef} style={style}>
      <Card className={cn(!s.is_active && !(s as any).show_in_manual && "opacity-60")}>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-4">
            <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground hover:text-foreground touch-none">
              <GripVertical className="w-5 h-5" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="font-display font-semibold text-foreground">{s.name}</h4>
                {s.name_en && <span className="text-sm text-muted-foreground">/ {s.name_en}</span>}
                {s.is_featured && <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20">Featured</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{s.description}{s.description_en ? ` / ${s.description_en}` : ""}</p>
              <p className="text-sm text-primary font-medium">
                KWD {Number(s.price).toFixed(3)}
                {s.service_type === "subscription"
                  ? ` · ${s.visits_count || 1} visits · ${s.duration_per_visit || s.duration_hours}h/visit · ${s.default_worker_count || 1} worker${(s.default_worker_count || 1) > 1 ? "s" : ""}`
                  : ` · ${s.duration_hours}h · KWD ${(Number(s.price) / Number(s.duration_hours)).toFixed(3)}/hr · 1 worker`
                }
              </p>
              {s.service_type === "subscription" && (
                <Badge variant="secondary" className="mt-1 text-[10px]">Monthly Subscription</Badge>
              )}
              {pricing.filter((p: any) => p.is_enabled).map((p: any) => {
                const hourly = Number(p.price_per_worker) / Number(s.duration_hours);
                return (
                  <p key={p.id} className="text-xs text-muted-foreground">
                    ×{p.worker_count} workers: KWD {hourly.toFixed(3)}/hr · KWD {Number(p.price_per_worker).toFixed(3)}/worker · KWD {(Number(p.price_per_worker) * p.worker_count).toFixed(3)} total
                  </p>
                );
              })}
              <div className="flex items-center gap-4 mt-3">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={s.is_active}
                    onCheckedChange={async (v) => {
                      await supabase.from("services").update({ is_active: v } as any).eq("id", s.id);
                      queryClient.invalidateQueries({ queryKey: ["admin-services"] });
                    }}
                  />
                  <span className={cn("text-xs font-medium", s.is_active ? "text-primary" : "text-muted-foreground")}>
                    {s.is_active ? "Website" : "Off website"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={(s as any).show_in_manual !== false}
                    onCheckedChange={async (v) => {
                      await supabase.from("services").update({ show_in_manual: v } as any).eq("id", s.id);
                      queryClient.invalidateQueries({ queryKey: ["admin-services"] });
                    }}
                  />
                  <span className={cn("text-xs font-medium", (s as any).show_in_manual !== false ? "text-primary" : "text-muted-foreground")}>
                    {(s as any).show_in_manual !== false ? "Manual" : "Off manual"}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex gap-1 items-center">
              <ServiceDialog service={s} existingPricing={pricing} />
              <ServiceDeleteButton id={s.id} />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ServicesTab({ services, workerPricing, queryClient, toast }: { services: any[]; workerPricing: any[]; queryClient: any; toast: any }) {
  const [orderedServices, setOrderedServices] = useState<any[]>([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setOrderedServices(services);
    setHasChanges(false);
  }, [services]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedServices.findIndex((s: any) => s.id === active.id);
    const newIndex = orderedServices.findIndex((s: any) => s.id === over.id);
    setOrderedServices(arrayMove(orderedServices, oldIndex, newIndex));
    setHasChanges(true);
  };

  const handleSaveOrder = async () => {
    setSaving(true);
    try {
      const updates = orderedServices.map((s: any, i: number) =>
        supabase.from("services").update({ display_order: i + 1 } as any).eq("id", s.id)
      );
      await Promise.all(updates);
      queryClient.invalidateQueries({ queryKey: ["admin-services"] });
      setHasChanges(false);
      toast({ title: "Order saved" });
    } catch {
      toast({ title: "Failed to save order", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="font-display text-2xl font-bold text-foreground">Services</h2>
        <div className="flex items-center gap-2">
          {hasChanges && (
            <Button size="sm" className="rounded-full gap-1.5" onClick={handleSaveOrder} disabled={saving}>
              <Check className="w-4 h-4" /> {saving ? "Saving..." : "Save Order"}
            </Button>
          )}
          <ServiceDialog />
        </div>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={orderedServices.map((s: any) => s.id)} strategy={verticalListSortingStrategy}>
          {orderedServices.map((s: any) => {
            const pricing = workerPricing.filter((p: any) => p.service_id === s.id);
            return <SortableServiceCard key={s.id} s={s} pricing={pricing} queryClient={queryClient} />;
          })}
        </SortableContext>
      </DndContext>
    </div>
  );
}

function ServiceDialog({ service, existingPricing }: { service?: any; existingPricing?: any[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(service?.name || "");
  const [nameEn, setNameEn] = useState(service?.name_en || "");
  const [duration, setDuration] = useState(service?.duration_hours?.toString() || "");
  const [price, setPrice] = useState(service?.price?.toString() || "");
  const [desc, setDesc] = useState(service?.description || "");
  const [descEn, setDescEn] = useState(service?.description_en || "");
  const [isFeatured, setIsFeatured] = useState(service?.is_featured || false);
  const [serviceType, setServiceType] = useState(service?.service_type || "daily");
  const [visitsCount, setVisitsCount] = useState(service?.visits_count?.toString() || "4");
  const [durationPerVisit, setDurationPerVisit] = useState(service?.duration_per_visit?.toString() || "");
  const [defaultWorkerCount, setDefaultWorkerCount] = useState(service?.default_worker_count?.toString() || "1");
  const [pricing, setPricing] = useState<{ count: number; hourlyRate: string; discount: string; enabled: boolean }[]>([
    { count: 2, hourlyRate: "", discount: "", enabled: false },
    { count: 3, hourlyRate: "", discount: "", enabled: false },
    { count: 4, hourlyRate: "", discount: "", enabled: false },
  ]);
  const qc = useQueryClient();
  const { toast } = useToast();

  const baseHourlyRate = price && duration ? (parseFloat(price) / parseFloat(duration)) : 0;

  useEffect(() => {
    if (existingPricing && existingPricing.length > 0) {
      const dur = parseFloat(duration) || 1;
      const baseTotal = parseFloat(price) || 0;
      const baseHr = baseTotal / dur;
      setPricing(prev => prev.map(p => {
        const existing = existingPricing.find((ep: any) => ep.worker_count === p.count);
        if (existing) {
          const existingHourly = Number(existing.price_per_worker) / dur;
          const discountPct = baseHr > 0 ? Math.round((1 - existingHourly / baseHr) * 100) : 0;
          return { ...p, hourlyRate: existingHourly.toFixed(3), discount: discountPct > 0 ? discountPct.toString() : "", enabled: existing.is_enabled };
        }
        return p;
      }));
    }
  }, [existingPricing, duration, price]);

  const save = async () => {
    const effDuration = serviceType === "subscription" ? (parseFloat(durationPerVisit) || 1) : (parseFloat(duration) || 0);
    const payload: any = {
      name,
      name_en: nameEn || null,
      duration_hours: effDuration,
      price: parseFloat(price) || 0,
      description: desc,
      description_en: descEn || null,
      is_featured: isFeatured,
      service_type: serviceType,
      visits_count: serviceType === "subscription" ? (parseInt(visitsCount) || 4) : 1,
      duration_per_visit: serviceType === "subscription" ? (parseFloat(durationPerVisit) || null) : null,
      default_worker_count: serviceType === "subscription" ? (parseInt(defaultWorkerCount) || 1) : 1,
    };
    let serviceId = service?.id;

    if (service) {
      const { error } = await supabase.from("services").update(payload).eq("id", service.id);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    } else {
      const { data, error } = await supabase.from("services").insert(payload).select("id").single();
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      serviceId = data.id;
    }

    if (serviceType === "daily") {
      const dur = parseFloat(duration) || 1;
      for (const p of pricing) {
        const hourly = parseFloat(p.hourlyRate) || 0;
        const pricingPayload = {
          service_id: serviceId,
          worker_count: p.count,
          price_per_worker: hourly * dur,
          is_enabled: p.enabled,
        };
        await supabase.from("service_worker_pricing").upsert(pricingPayload, { onConflict: "service_id,worker_count" });
      }
    }

    qc.invalidateQueries({ queryKey: ["admin-services"] });
    qc.invalidateQueries({ queryKey: ["admin-worker-pricing"] });
    setOpen(false);
  };

  const updatePricingField = (index: number, field: "hourlyRate" | "discount" | "enabled", value: any) => {
    setPricing(prev => prev.map((p, i) => {
      if (i !== index) return p;
      if (field === "enabled") return { ...p, enabled: value };
      if (field === "hourlyRate") {
        const newHourly = parseFloat(value) || 0;
        const discountPct = baseHourlyRate > 0 ? Math.round((1 - newHourly / baseHourlyRate) * 100) : 0;
        return { ...p, hourlyRate: value, discount: discountPct > 0 ? discountPct.toString() : "0" };
      }
      if (field === "discount") {
        const pct = parseFloat(value) || 0;
        const newHourly = baseHourlyRate * (1 - pct / 100);
        return { ...p, discount: value, hourlyRate: newHourly.toFixed(3) };
      }
      return p;
    }));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={service ? "ghost" : "default"} size={service ? "icon" : "sm"} className={service ? "" : "rounded-full gap-1"}>
          {service ? <Pencil className="w-4 h-4" /> : <><Plus className="w-4 h-4" /> Add Service</>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">{service ? "Edit" : "Add"} Service</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-2">
          {/* Service Type Selector */}
          <div>
            <label className="text-sm font-semibold text-foreground mb-2 block">Service Type</label>
            <div className="flex gap-2">
              <Button type="button" variant={serviceType === "daily" ? "default" : "outline"} size="sm" className="rounded-full flex-1" onClick={() => setServiceType("daily")}>
                <Clock className="w-4 h-4 me-1.5" /> Daily / Hours
              </Button>
              <Button type="button" variant={serviceType === "subscription" ? "default" : "outline"} size="sm" className="rounded-full flex-1" onClick={() => setServiceType("subscription")}>
                <CalendarIcon className="w-4 h-4 me-1.5" /> Monthly Subscription
              </Button>
            </div>
          </div>

          <div className="border border-border rounded-xl p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">🇰🇼 Arabic</p>
            <Input placeholder="اسم الخدمة (عربي) *" value={name} onChange={(e) => setName(e.target.value)} dir="rtl" />
            <Textarea placeholder="وصف الخدمة (عربي)" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} dir="rtl" />
          </div>
          <div className="border border-border rounded-xl p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">🇬🇧 English</p>
            <Input placeholder="Service name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" />
            <Textarea placeholder="Description (English)" value={descEn} onChange={(e) => setDescEn(e.target.value)} rows={2} dir="ltr" />
          </div>

          {serviceType === "daily" ? (
            <>
              <Input placeholder="Duration (hours)" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} />
              <Input placeholder="Base price per 1 worker (KWD)" type="number" step="0.001" value={price} onChange={(e) => setPrice(e.target.value)} />
            </>
          ) : (
            <>
              <Input placeholder="Subscription Price (KWD)" type="number" step="0.001" value={price} onChange={(e) => setPrice(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Number of Visits</label>
                  <Input placeholder="4" type="number" min="1" value={visitsCount} onChange={(e) => setVisitsCount(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Duration per Visit (hours)</label>
                  <Input placeholder="2" type="number" step="0.5" value={durationPerVisit} onChange={(e) => setDurationPerVisit(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Default Number of Workers</label>
                <Select value={defaultWorkerCount} onValueChange={setDefaultWorkerCount}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4].map((n) => (
                      <SelectItem key={n} value={String(n)}>{n} Worker{n > 1 ? "s" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div className="flex items-center gap-3 p-3 rounded-xl bg-secondary/30">
            <Checkbox checked={isFeatured} onCheckedChange={(v) => setIsFeatured(!!v)} id="is-featured" />
            <label htmlFor="is-featured" className="text-sm font-medium text-foreground cursor-pointer select-none">
              Mark as Featured <span className="text-muted-foreground font-normal">— shows "الأكثر طلباً" badge</span>
            </label>
          </div>

          {serviceType === "daily" && (
          <div className="border-t border-border pt-4">
            <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <Users className="w-4 h-4" /> Multi-Worker Pricing
            </p>
            {baseHourlyRate > 0 && (
              <p className="text-xs text-muted-foreground mb-1">
                Current base rate: <span className="font-semibold text-foreground">KWD {baseHourlyRate.toFixed(3)}/hr</span> ({duration}h × KWD {baseHourlyRate.toFixed(3)} = KWD {price})
              </p>
            )}
            <p className="text-xs text-muted-foreground mb-3">Set discounted hourly rate or % discount for multi-worker bookings.</p>
            {pricing.map((p, idx) => (
              <div key={p.count} className="space-y-2 mb-4 p-3 rounded-xl bg-secondary/30">
                <div className="flex items-center gap-3">
                  <Switch checked={p.enabled} onCheckedChange={(v) => updatePricingField(idx, "enabled", v)} />
                  <span className="text-sm font-semibold text-foreground">×{p.count} workers</span>
                </div>
                {p.enabled && (
                  <div className="flex items-center gap-2 ps-11">
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground mb-1 block">Price/hour (KWD)</label>
                      <Input placeholder={baseHourlyRate.toFixed(3)} type="number" step="0.001" value={p.hourlyRate} onChange={(e) => updatePricingField(idx, "hourlyRate", e.target.value)} className="h-9" />
                    </div>
                    <span className="text-muted-foreground text-sm mt-4">or</span>
                    <div className="w-24">
                      <label className="text-xs text-muted-foreground mb-1 block">Discount %</label>
                      <Input placeholder="0" type="number" step="1" min="0" max="99" value={p.discount} onChange={(e) => updatePricingField(idx, "discount", e.target.value)} className="h-9" />
                    </div>
                  </div>
                )}
                {p.enabled && p.hourlyRate && (
                  <p className="text-xs text-muted-foreground ps-11">
                    Per worker: KWD {(parseFloat(p.hourlyRate) * parseFloat(duration || "1")).toFixed(3)} · Total: KWD {(parseFloat(p.hourlyRate) * parseFloat(duration || "1") * p.count).toFixed(3)}
                  </p>
                )}
              </div>
            ))}
          </div>
          )}

          <Button className="w-full rounded-full" onClick={save}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CleanerDialog({ cleaner, teams }: { cleaner?: any; teams: any[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(cleaner?.name || "");
  const [specialty, setSpecialty] = useState(cleaner?.specialty || "");
  const [teamId, setTeamId] = useState(cleaner?.team_id || "none");
  const [uploading, setUploading] = useState(false);
  const [photoUrl, setPhotoUrl] = useState(cleaner?.photo_url || "");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const { toast } = useToast();

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const fileName = `${cleaner?.id || Date.now()}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("cleaner-photos")
        .upload(fileName, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("cleaner-photos").getPublicUrl(fileName);
      setPhotoUrl(urlData.publicUrl);
      toast({ title: "Photo uploaded!" });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const payload: any = { name, specialty, photo_url: photoUrl || null, team_id: teamId === "none" ? null : teamId };
    const { error } = cleaner
      ? await supabase.from("cleaners").update(payload).eq("id", cleaner.id)
      : await supabase.from("cleaners").insert(payload);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-cleaners"] });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={cleaner ? "ghost" : "default"} size={cleaner ? "icon" : "sm"} className={cleaner ? "" : "rounded-full gap-1"}>
          {cleaner ? <Pencil className="w-4 h-4" /> : <><Plus className="w-4 h-4" /> Add Worker</>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-display">{cleaner ? "Edit" : "Add"} Worker</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2">
          {/* Photo Upload */}
          <div className="flex flex-col items-center gap-3">
            {photoUrl ? (
              <img src={photoUrl} alt="Preview" className="w-20 h-20 rounded-full object-cover border-2 border-primary/20" />
            ) : (
              <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center">
                <Image className="w-8 h-8 text-muted-foreground" />
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoUpload}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full gap-1"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              <Upload className="w-4 h-4" /> {uploading ? "Uploading..." : "Upload Photo"}
            </Button>
          </div>
          <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
          <div>
            <label className="text-sm font-medium mb-1 block">Team</label>
            <Select value={teamId} onValueChange={setTeamId}>
              <SelectTrigger><SelectValue placeholder="Select team" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No Team</SelectItem>
                {teams.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button className="w-full rounded-full" onClick={save}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function BusinessHoursEditor({ businessHours }: { businessHours: any[] }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [localHours, setLocalHours] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (businessHours.length > 0) {
      setLocalHours(businessHours.map((h: any) => ({ ...h })));
    }
  }, [businessHours]);

  const updateDay = (dayOfWeek: number, field: string, value: any) => {
    setLocalHours((prev) =>
      prev.map((h) => (h.day_of_week === dayOfWeek ? { ...h, [field]: value } : h))
    );
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const h of localHours) {
        const { error } = await supabase
          .from("business_hours")
          .update({
            start_time: h.start_time,
            end_time: h.end_time,
            is_enabled: h.is_enabled,
            excluded_times: h.excluded_times || [],
          })
          .eq("id", h.id);
        if (error) throw error;
      }
      qc.invalidateQueries({ queryKey: ["admin-business-hours"] });
      toast({ title: "Business hours saved!" });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const addExclusion = (dayOfWeek: number) => {
    setLocalHours((prev) =>
      prev.map((h) =>
        h.day_of_week === dayOfWeek
          ? { ...h, excluded_times: [...(h.excluded_times || []), { from: "11:00", to: "13:00" }] }
          : h
      )
    );
  };

  const removeExclusion = (dayOfWeek: number, index: number) => {
    setLocalHours((prev) =>
      prev.map((h) =>
        h.day_of_week === dayOfWeek
          ? { ...h, excluded_times: (h.excluded_times || []).filter((_: any, i: number) => i !== index) }
          : h
      )
    );
  };

  const updateExclusion = (dayOfWeek: number, index: number, field: string, value: string) => {
    setLocalHours((prev) =>
      prev.map((h) =>
        h.day_of_week === dayOfWeek
          ? {
              ...h,
              excluded_times: (h.excluded_times || []).map((ex: any, i: number) =>
                i === index ? { ...ex, [field]: value } : ex
              ),
            }
          : h
      )
    );
  };

  if (localHours.length === 0) return <p className="text-muted-foreground">Loading business hours...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Business Hours</h2>
          <p className="text-sm text-muted-foreground">Control when customers can book. Disabled days won't appear in the booking calendar.</p>
        </div>
        <Button className="rounded-full gap-1" onClick={saveAll} disabled={saving}>
          <Check className="w-4 h-4" /> {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <div className="space-y-2">
        {localHours
          .sort((a: any, b: any) => a.day_of_week - b.day_of_week)
          .map((h: any) => (
            <Card key={h.day_of_week} className={cn("transition-all", !h.is_enabled && "opacity-50")}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-3 min-w-[160px]">
                    <Switch
                      checked={h.is_enabled}
                      onCheckedChange={(v) => updateDay(h.day_of_week, "is_enabled", v)}
                    />
                    <span className={cn("font-display font-semibold text-sm", h.is_enabled ? "text-foreground" : "text-muted-foreground")}>
                      {DAY_NAMES[h.day_of_week]}
                    </span>
                  </div>
                  {h.is_enabled && (
                    <div className="flex items-center gap-2 flex-1">
                      <Input
                        type="time"
                        value={h.start_time}
                        onChange={(e) => updateDay(h.day_of_week, "start_time", e.target.value)}
                        className="w-32 h-9"
                      />
                      <span className="text-muted-foreground text-sm">to</span>
                      <Input
                        type="time"
                        value={h.end_time}
                        onChange={(e) => updateDay(h.day_of_week, "end_time", e.target.value)}
                        className="w-32 h-9"
                      />
                    </div>
                  )}
                  {!h.is_enabled && (
                    <span className="text-sm text-muted-foreground italic">Closed</span>
                  )}
                </div>
                {/* Excluded time ranges */}
                {h.is_enabled && (
                  <div className="mt-3 space-y-2">
                    {(h.excluded_times || []).map((ex: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 ms-[172px]">
                        <span className="text-xs text-destructive font-medium whitespace-nowrap">Exclude:</span>
                        <Input
                          type="time"
                          value={ex.from}
                          onChange={(e) => updateExclusion(h.day_of_week, idx, "from", e.target.value)}
                          className="w-28 h-8 text-sm"
                        />
                        <span className="text-muted-foreground text-xs">to</span>
                        <Input
                          type="time"
                          value={ex.to}
                          onChange={(e) => updateExclusion(h.day_of_week, idx, "to", e.target.value)}
                          className="w-28 h-8 text-sm"
                        />
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeExclusion(h.day_of_week, idx)}>
                          <Trash2 className="w-3.5 h-3.5 text-destructive" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ms-[172px] text-xs gap-1 text-muted-foreground hover:text-foreground"
                      onClick={() => addExclusion(h.day_of_week)}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add break / exclusion
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
      </div>
    </div>
  );
}

export default Admin;
