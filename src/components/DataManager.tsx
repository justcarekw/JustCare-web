import { useState, useMemo } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
const ITEMS_PER_PAGE = 50;

const formatTime12 = (time: string) => {
  if (!time) return "-";
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
};
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Trash2, Search, AlertTriangle, Loader2, Filter, X, Star, MessageSquare, Database, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface DataManagerProps {
  bookings: any[];
  reviews?: any[];
  services?: any[];
  cleaners?: any[];
  bookingSources?: any[];
  isAdmin?: boolean;
  userPermissions?: string[];
}

const STATUS_OPTIONS = ["pending", "confirmed", "completed", "cancelled"];

const DataManager = ({ bookings, reviews = [], services = [], cleaners = [], bookingSources = [], isAdmin = false, userPermissions = [] }: DataManagerProps) => {
  const { language } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAr = language === "ar";
  const hasPermission = (perm: string) => isAdmin || userPermissions.includes(perm);
  const canDelete = hasPermission("delete_records");
  const canEdit = hasPermission("edit_bookings");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Reviews state
  const [selectedReviewIds, setSelectedReviewIds] = useState<Set<string>>(new Set());
  const [reviewSearch, setReviewSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [bookingsPage, setBookingsPage] = useState(1);
  const [reviewsPage, setReviewsPage] = useState(1);

  // Delete flow
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState<"confirm" | "type" | "password" | "loading">("confirm");
  const [typeConfirm, setTypeConfirm] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<"bookings" | "reviews">("bookings");

  // Edit flow
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editBooking, setEditBooking] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (dateFrom && b.booking_date < dateFrom) return false;
      if (dateTo && b.booking_date > dateTo) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          b.customer_name?.toLowerCase().includes(q) ||
          b.reference_number?.toLowerCase().includes(q) ||
          b.whatsapp_number?.includes(q) ||
          b.address?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bookings, statusFilter, dateFrom, dateTo, searchQuery]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (ratingFilter !== "all" && String(r.rating) !== ratingFilter) return false;
      if (reviewSearch) {
        const q = reviewSearch.toLowerCase();
        return (
          r.customer_name?.toLowerCase().includes(q) ||
          r.cleaner_name?.toLowerCase().includes(q) ||
          r.service_name?.toLowerCase().includes(q) ||
          r.comment?.toLowerCase().includes(q) ||
          r.reference_number?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reviews, ratingFilter, reviewSearch]);

  const allSelected = filtered.length > 0 && filtered.every((b) => selectedIds.has(b.id));
  const allReviewsSelected = filteredReviews.length > 0 && filteredReviews.every((r) => selectedReviewIds.has(r.id));

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map((b) => b.id)));
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedIds(next);
  };

  const toggleAllReviews = () => {
    if (allReviewsSelected) setSelectedReviewIds(new Set());
    else setSelectedReviewIds(new Set(filteredReviews.map((r) => r.id)));
  };

  const toggleOneReview = (id: string) => {
    const next = new Set(selectedReviewIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedReviewIds(next);
  };

  const openDeleteFlow = (target: "bookings" | "reviews") => {
    const count = target === "bookings" ? selectedIds.size : selectedReviewIds.size;
    if (count === 0) {
      toast({ title: isAr ? "لم يتم تحديد أي سجل" : "No records selected", variant: "destructive" });
      return;
    }
    setDeleteTarget(target);
    setDeleteStep("confirm");
    setTypeConfirm("");
    setPasswordConfirm("");
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    setDeleteStep("loading");
    setDeleting(true);
    try {
      const { data: verifyResult } = await supabase.functions.invoke("manage-users", {
        body: { action: "verify_password", password: passwordConfirm },
      });
      if (!verifyResult?.valid) {
        toast({ title: isAr ? "كلمة المرور غير صحيحة" : "Incorrect password", variant: "destructive" });
        setDeleteStep("password");
        setDeleting(false);
        return;
      }

      if (deleteTarget === "bookings") {
        const ids = Array.from(selectedIds);
        const chunkSize = 100;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          const { data, error } = await supabase.functions.invoke("manage-users", {
            body: { action: "delete_bookings", booking_ids: chunk },
          });
          if (data?.error) throw new Error(data.error);
          if (error) throw error;
        }
        toast({ title: isAr ? "تم الحذف بنجاح" : "Deleted successfully", description: `${ids.length} ${isAr ? "سجل" : "records"}` });
        setSelectedIds(new Set());
        await qc.invalidateQueries({ queryKey: ["admin-bookings"] });
      } else {
        const ids = Array.from(selectedReviewIds);
        const chunkSize = 200;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          const { error } = await supabase.from("reviews").delete().in("id", chunk);
          if (error) throw error;
        }
        toast({ title: isAr ? "تم حذف التعليقات" : "Reviews deleted", description: `${ids.length} ${isAr ? "تعليق" : "reviews"}` });
        setSelectedReviewIds(new Set());
        await qc.invalidateQueries({ queryKey: ["admin-reviews"] });
      }

      setDeleteDialogOpen(false);
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
      setDeleteStep("password");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAllReviews = () => {
    setSelectedReviewIds(new Set(reviews.map((r) => r.id)));
    setTimeout(() => {
      setDeleteTarget("reviews");
      setDeleteStep("confirm");
      setTypeConfirm("");
      setPasswordConfirm("");
      setDeleteDialogOpen(true);
    }, 0);
  };

  // Edit booking
  const openEditDialog = (booking: any) => {
    setEditBooking(booking);
    setEditForm({
      customer_name: booking.customer_name || "",
      whatsapp_number: booking.whatsapp_number || "",
      booking_date: booking.booking_date || "",
      booking_time: booking.booking_time || "",
      status: booking.status || "pending",
      price: booking.price ?? "",
      address: booking.address || "",
      notes: booking.notes || "",
      service_id: booking.service_id || "",
      cleaner_id: booking.cleaner_id || "",
      booking_source: booking.booking_source || "online",
      worker_count: booking.worker_count || 1,
      reference_number: booking.reference_number || "",
    });
    setEditDialogOpen(true);
  };

  const handleEditSave = async () => {
    if (!editBooking) return;
    setSaving(true);
    try {
      const newCleanerId = editForm.cleaner_id || null;

      const { error } = await supabase
        .from("bookings")
        .update({
          customer_name: editForm.customer_name,
          whatsapp_number: editForm.whatsapp_number,
          booking_date: editForm.booking_date,
          booking_time: editForm.booking_time,
          status: editForm.status,
          price: Number(editForm.price),
          address: editForm.address || null,
          notes: editForm.notes || null,
          service_id: editForm.service_id,
          cleaner_id: newCleanerId,
          booking_source: editForm.booking_source,
          worker_count: Number(editForm.worker_count) || 1,
          reference_number: editForm.reference_number,
        })
        .eq("id", editBooking.id);

      if (error) throw error;

      // Sync booking_workers table
      if (!newCleanerId) {
        // Unassigned: remove all workers
        await supabase.from("booking_workers").delete().eq("booking_id", editBooking.id);
      } else if (newCleanerId !== editBooking.cleaner_id) {
        // Cleaner changed: replace workers with the new one
        await supabase.from("booking_workers").delete().eq("booking_id", editBooking.id);
        await supabase.from("booking_workers").insert({ booking_id: editBooking.id, cleaner_id: newCleanerId });
      }

      toast({ title: isAr ? "تم التحديث بنجاح" : "Updated successfully" });
      setEditDialogOpen(false);
      await qc.invalidateQueries({ queryKey: ["admin-bookings"] });
      await qc.invalidateQueries({ queryKey: ["direct-expanded-visits"] });
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const updateEditField = (field: string, value: any) => {
    setEditForm((prev: any) => ({ ...prev, [field]: value }));
  };

  const statusColor = (s: string) => {
    if (s === "pending") return "bg-orange-500 text-white";
    if (s === "confirmed") return "bg-emerald-400 text-white";
    if (s === "completed") return "bg-emerald-600 text-white";
    if (s === "cancelled") return "bg-red-500 text-white";
    return "";
  };

  const clearFilters = () => { setSearchQuery(""); setStatusFilter("all"); setDateFrom(""); setDateTo(""); };
  const clearReviewFilters = () => { setReviewSearch(""); setRatingFilter("all"); };

  const hasFilters = searchQuery || statusFilter !== "all" || dateFrom || dateTo;
  const hasReviewFilters = reviewSearch || ratingFilter !== "all";

  const renderStars = (rating: number) => (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`w-3.5 h-3.5 ${i <= rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/30"}`} />
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-bold text-foreground">
        {isAr ? "إدارة البيانات" : "Data Manager"}
      </h2>

      <Tabs defaultValue="bookings" className="space-y-4">
        <TabsList>
          <TabsTrigger value="bookings" className="gap-1.5">
            <Database className="w-4 h-4" />
            {isAr ? "الحجوزات" : "Bookings"} ({bookings.length})
          </TabsTrigger>
          <TabsTrigger value="reviews" className="gap-1.5">
            <MessageSquare className="w-4 h-4" />
            {isAr ? "التعليقات" : "Reviews"} ({reviews.length})
          </TabsTrigger>
        </TabsList>

        {/* BOOKINGS TAB */}
        <TabsContent value="bookings" className="space-y-4">
          <div className="flex items-center justify-end gap-2">
            {canDelete && selectedIds.size > 0 && (
              <Badge variant="outline" className="text-sm">{selectedIds.size} {isAr ? "محدد" : "selected"}</Badge>
            )}
            {canDelete && (
            <Button variant="destructive" size="sm" className="rounded-full gap-1.5" onClick={() => openDeleteFlow("bookings")} disabled={selectedIds.size === 0}>
              <Trash2 className="w-4 h-4" /> {isAr ? "حذف المحدد" : "Delete Selected"}
            </Button>
            )}
          </div>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder={isAr ? "بحث بالاسم، المرجع، الرقم..." : "Search name, ref, phone..."} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="ps-9" />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-36"><Filter className="w-3.5 h-3.5 me-1.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{isAr ? "جميع الحالات" : "All Status"}</SelectItem>
                    {STATUS_OPTIONS.map((s) => (<SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>))}
                  </SelectContent>
                </Select>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1"><X className="w-3.5 h-3.5" /> {isAr ? "مسح" : "Clear"}</Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canDelete && <TableHead className="w-10"><Checkbox checked={allSelected} onCheckedChange={toggleAll} /></TableHead>}
                    <TableHead>{isAr ? "المرجع" : "Ref"}</TableHead>
                    <TableHead>{isAr ? "العميل" : "Customer"}</TableHead>
                    <TableHead>{isAr ? "الخدمة" : "Service"}</TableHead>
                    <TableHead>{isAr ? "التاريخ" : "Date"}</TableHead>
                    <TableHead>{isAr ? "الوقت" : "Time"}</TableHead>
                    <TableHead>{isAr ? "الحالة" : "Status"}</TableHead>
                    <TableHead>{isAr ? "السعر" : "Price"}</TableHead>
                    <TableHead>{isAr ? "الواتساب" : "WhatsApp"}</TableHead>
                    {canEdit && <TableHead className="w-10"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">{isAr ? "لا توجد نتائج" : "No results found"}</TableCell></TableRow>
                  ) : (
                    filtered.slice((bookingsPage - 1) * ITEMS_PER_PAGE, bookingsPage * ITEMS_PER_PAGE).map((b) => (
                      <TableRow key={b.id} className={selectedIds.has(b.id) ? "bg-primary/5" : ""}>
                        {canDelete && <TableCell><Checkbox checked={selectedIds.has(b.id)} onCheckedChange={() => toggleOne(b.id)} /></TableCell>}
                        <TableCell className="font-mono text-xs">{b.reference_number}</TableCell>
                        <TableCell className="font-medium">{b.customer_name}</TableCell>
                        <TableCell className="text-sm">{b.services?.name || "-"}</TableCell>
                        <TableCell className="text-sm">{b.booking_date}</TableCell>
                        <TableCell className="text-sm">{formatTime12(b.booking_time)}</TableCell>
                        <TableCell><Badge className={statusColor(b.status)}>{b.status}</Badge></TableCell>
                        <TableCell className="text-sm font-medium">KWD {Number(b.price).toFixed(3)}</TableCell>
                        <TableCell className="text-sm">{b.whatsapp_number}</TableCell>
                        {canEdit && (
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(b)}>
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {isAr 
                ? `عرض ${Math.min((bookingsPage - 1) * ITEMS_PER_PAGE + 1, filtered.length)}-${Math.min(bookingsPage * ITEMS_PER_PAGE, filtered.length)} من ${filtered.length} سجل`
                : `Showing ${Math.min((bookingsPage - 1) * ITEMS_PER_PAGE + 1, filtered.length)}-${Math.min(bookingsPage * ITEMS_PER_PAGE, filtered.length)} of ${filtered.length} records`}
            </p>
            {Math.ceil(filtered.length / ITEMS_PER_PAGE) > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={bookingsPage <= 1} onClick={() => setBookingsPage(1)}>
                  {isAr ? "الأولى" : "First"}
                </Button>
                <Button variant="outline" size="sm" disabled={bookingsPage <= 1} onClick={() => setBookingsPage(p => p - 1)}>
                  {isAr ? "السابق" : "Prev"}
                </Button>
                <span className="text-sm text-muted-foreground px-2">
                  {bookingsPage} / {Math.ceil(filtered.length / ITEMS_PER_PAGE)}
                </span>
                <Button variant="outline" size="sm" disabled={bookingsPage >= Math.ceil(filtered.length / ITEMS_PER_PAGE)} onClick={() => setBookingsPage(p => p + 1)}>
                  {isAr ? "التالي" : "Next"}
                </Button>
                <Button variant="outline" size="sm" disabled={bookingsPage >= Math.ceil(filtered.length / ITEMS_PER_PAGE)} onClick={() => setBookingsPage(Math.ceil(filtered.length / ITEMS_PER_PAGE))}>
                  {isAr ? "الأخيرة" : "Last"}
                </Button>
              </div>
            )}
          </div>
        </TabsContent>

        {/* REVIEWS TAB */}
        <TabsContent value="reviews" className="space-y-4">
          {canDelete && (
          <div className="flex items-center justify-end gap-2 flex-wrap">
            {selectedReviewIds.size > 0 && (
              <Badge variant="outline" className="text-sm">{selectedReviewIds.size} {isAr ? "محدد" : "selected"}</Badge>
            )}
            <Button variant="destructive" size="sm" className="rounded-full gap-1.5" onClick={() => openDeleteFlow("reviews")} disabled={selectedReviewIds.size === 0}>
              <Trash2 className="w-4 h-4" /> {isAr ? "حذف المحدد" : "Delete Selected"}
            </Button>
            <Button variant="destructive" size="sm" className="rounded-full gap-1.5" onClick={handleDeleteAllReviews} disabled={reviews.length === 0}>
              <Trash2 className="w-4 h-4" /> {isAr ? "تصفير الكل" : "Delete All Reviews"}
            </Button>
          </div>
          )}

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder={isAr ? "بحث بالاسم، العامل، الخدمة..." : "Search customer, worker, service..."} value={reviewSearch} onChange={(e) => setReviewSearch(e.target.value)} className="ps-9" />
                </div>
                <Select value={ratingFilter} onValueChange={setRatingFilter}>
                  <SelectTrigger className="w-36"><Star className="w-3.5 h-3.5 me-1.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{isAr ? "جميع التقييمات" : "All Ratings"}</SelectItem>
                    {[5, 4, 3, 2, 1].map((r) => (<SelectItem key={r} value={String(r)}>{r} ⭐</SelectItem>))}
                  </SelectContent>
                </Select>
                {hasReviewFilters && (
                  <Button variant="ghost" size="sm" onClick={clearReviewFilters} className="gap-1"><X className="w-3.5 h-3.5" /> {isAr ? "مسح" : "Clear"}</Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canDelete && <TableHead className="w-10"><Checkbox checked={allReviewsSelected} onCheckedChange={toggleAllReviews} /></TableHead>}
                    <TableHead>{isAr ? "المرجع" : "Ref"}</TableHead>
                    <TableHead>{isAr ? "العميل" : "Customer"}</TableHead>
                    <TableHead>{isAr ? "العامل" : "Worker"}</TableHead>
                    <TableHead>{isAr ? "الخدمة" : "Service"}</TableHead>
                    <TableHead>{isAr ? "التقييم" : "Rating"}</TableHead>
                    <TableHead>{isAr ? "التعليق" : "Comment"}</TableHead>
                    <TableHead>{isAr ? "التاريخ" : "Date"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReviews.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">{isAr ? "لا توجد تعليقات" : "No reviews found"}</TableCell></TableRow>
                  ) : (
                    filteredReviews.slice((reviewsPage - 1) * ITEMS_PER_PAGE, reviewsPage * ITEMS_PER_PAGE).map((r) => (
                      <TableRow key={r.id} className={selectedReviewIds.has(r.id) ? "bg-primary/5" : ""}>
                        {canDelete && <TableCell><Checkbox checked={selectedReviewIds.has(r.id)} onCheckedChange={() => toggleOneReview(r.id)} /></TableCell>}
                        <TableCell className="font-mono text-xs">{r.reference_number}</TableCell>
                        <TableCell className="font-medium">{r.customer_name}</TableCell>
                        <TableCell className="text-sm">{r.cleaner_name}</TableCell>
                        <TableCell className="text-sm">{r.service_name}</TableCell>
                        <TableCell>{renderStars(r.rating)}</TableCell>
                        <TableCell className="text-sm max-w-[300px] whitespace-pre-wrap break-words">{r.comment || "-"}</TableCell>
                        <TableCell className="text-sm">{format(new Date(r.created_at), "dd/MM/yyyy")}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {isAr 
                ? `عرض ${Math.min((reviewsPage - 1) * ITEMS_PER_PAGE + 1, filteredReviews.length)}-${Math.min(reviewsPage * ITEMS_PER_PAGE, filteredReviews.length)} من ${filteredReviews.length} تعليق`
                : `Showing ${Math.min((reviewsPage - 1) * ITEMS_PER_PAGE + 1, filteredReviews.length)}-${Math.min(reviewsPage * ITEMS_PER_PAGE, filteredReviews.length)} of ${filteredReviews.length} reviews`}
            </p>
            {Math.ceil(filteredReviews.length / ITEMS_PER_PAGE) > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={reviewsPage <= 1} onClick={() => setReviewsPage(1)}>
                  {isAr ? "الأولى" : "First"}
                </Button>
                <Button variant="outline" size="sm" disabled={reviewsPage <= 1} onClick={() => setReviewsPage(p => p - 1)}>
                  {isAr ? "السابق" : "Prev"}
                </Button>
                <span className="text-sm text-muted-foreground px-2">
                  {reviewsPage} / {Math.ceil(filteredReviews.length / ITEMS_PER_PAGE)}
                </span>
                <Button variant="outline" size="sm" disabled={reviewsPage >= Math.ceil(filteredReviews.length / ITEMS_PER_PAGE)} onClick={() => setReviewsPage(p => p + 1)}>
                  {isAr ? "التالي" : "Next"}
                </Button>
                <Button variant="outline" size="sm" disabled={reviewsPage >= Math.ceil(filteredReviews.length / ITEMS_PER_PAGE)} onClick={() => setReviewsPage(Math.ceil(filteredReviews.length / ITEMS_PER_PAGE))}>
                  {isAr ? "الأخيرة" : "Last"}
                </Button>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Booking Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={(v) => { if (!saving) setEditDialogOpen(v); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="w-5 h-5" />
              {isAr ? "تعديل الحجز" : "Edit Booking"} — {editForm.reference_number}
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{isAr ? "اسم العميل" : "Customer Name"}</Label>
              <Input value={editForm.customer_name} onChange={(e) => updateEditField("customer_name", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "رقم الواتساب" : "WhatsApp Number"}</Label>
              <Input value={editForm.whatsapp_number} onChange={(e) => updateEditField("whatsapp_number", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "رقم المرجع" : "Reference Number"}</Label>
              <Input value={editForm.reference_number} onChange={(e) => updateEditField("reference_number", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "الخدمة" : "Service"}</Label>
              <Select value={editForm.service_id} onValueChange={(v) => updateEditField("service_id", v)}>
                <SelectTrigger><SelectValue placeholder={isAr ? "اختر الخدمة" : "Select service"} /></SelectTrigger>
                <SelectContent>
                  {services.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "العاملة" : "Worker"}</Label>
              <Select value={editForm.cleaner_id || "none"} onValueChange={(v) => updateEditField("cleaner_id", v === "none" ? null : v)}>
                <SelectTrigger><SelectValue placeholder={isAr ? "اختر العاملة" : "Select worker"} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{isAr ? "بدون تعيين" : "Unassigned"}</SelectItem>
                  {cleaners.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "عدد العمال" : "Worker Count"}</Label>
              <Input type="number" min={1} value={editForm.worker_count} onChange={(e) => updateEditField("worker_count", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "تاريخ الحجز" : "Booking Date"}</Label>
              <Input type="date" value={editForm.booking_date} onChange={(e) => updateEditField("booking_date", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "وقت الحجز" : "Booking Time"}</Label>
              <Input type="time" value={editForm.booking_time} onChange={(e) => updateEditField("booking_time", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "الحالة" : "Status"}</Label>
              <Select value={editForm.status} onValueChange={(v) => updateEditField("status", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "السعر" : "Price"} (KWD)</Label>
              <Input type="number" step="0.001" min={0} value={editForm.price} onChange={(e) => updateEditField("price", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{isAr ? "مصدر الحجز" : "Booking Source"}</Label>
              <Select value={editForm.booking_source} onValueChange={(v) => updateEditField("booking_source", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {bookingSources.length > 0 ? (
                    bookingSources.map((bs: any) => (
                      <SelectItem key={bs.id} value={bs.name}>{bs.name}</SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="Direct">Direct</SelectItem>
                      <SelectItem value="JC">JC</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{isAr ? "العنوان" : "Address"}</Label>
              <Input value={editForm.address} onChange={(e) => updateEditField("address", e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{isAr ? "ملاحظات" : "Notes"}</Label>
              <Textarea value={editForm.notes} onChange={(e) => updateEditField("notes", e.target.value)} rows={3} />
            </div>
          </div>

          <div className="flex gap-2 justify-end pt-4">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={saving}>
              {isAr ? "إلغاء" : "Cancel"}
            </Button>
            <Button onClick={handleEditSave} disabled={saving || !editForm.customer_name || !editForm.service_id}>
              {saving && <Loader2 className="w-4 h-4 animate-spin me-1.5" />}
              {isAr ? "حفظ التغييرات" : "Save Changes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={(v) => { if (!deleting) setDeleteDialogOpen(v); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              {isAr ? "تأكيد الحذف" : "Confirm Deletion"}
            </DialogTitle>
          </DialogHeader>

          {deleteStep === "confirm" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {deleteTarget === "bookings"
                  ? (isAr ? `أنت على وشك حذف ${selectedIds.size} سجل. هذا الإجراء لا يمكن التراجع عنه.` : `You are about to delete ${selectedIds.size} record(s). This action cannot be undone.`)
                  : (isAr ? `أنت على وشك حذف ${selectedReviewIds.size} تعليق. هذا الإجراء لا يمكن التراجع عنه.` : `You are about to delete ${selectedReviewIds.size} review(s). This action cannot be undone.`)}
              </p>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>{isAr ? "إلغاء" : "Cancel"}</Button>
                <Button variant="destructive" onClick={() => setDeleteStep("type")}>{isAr ? "متابعة" : "Continue"}</Button>
              </div>
            </div>
          )}

          {deleteStep === "type" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {isAr ? "اكتب" : "Type"} <span className="font-mono font-bold text-destructive">DELETE SELECTED</span> {isAr ? "للمتابعة" : "to continue"}
              </p>
              <Input value={typeConfirm} onChange={(e) => setTypeConfirm(e.target.value)} placeholder="DELETE SELECTED" className="font-mono" />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setDeleteStep("confirm")}>{isAr ? "رجوع" : "Back"}</Button>
                <Button variant="destructive" disabled={typeConfirm !== "DELETE SELECTED"} onClick={() => setDeleteStep("password")}>{isAr ? "متابعة" : "Continue"}</Button>
              </div>
            </div>
          )}

          {deleteStep === "password" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{isAr ? "أدخل كلمة مرور الأدمن للتأكيد" : "Enter admin password to confirm"}</p>
              <Input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} placeholder="••••••••" />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setDeleteStep("type")}>{isAr ? "رجوع" : "Back"}</Button>
                <Button variant="destructive" disabled={!passwordConfirm} onClick={handleDelete}>{isAr ? "حذف نهائي" : "Delete Permanently"}</Button>
              </div>
            </div>
          )}

          {deleteStep === "loading" && (
            <div className="flex flex-col items-center gap-4 py-8">
              <Loader2 className="w-8 h-8 animate-spin text-destructive" />
              <p className="text-sm text-muted-foreground">{isAr ? "جاري الحذف..." : "Deleting records..."}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DataManager;
