import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Shield, UserCog, Loader2, Trash2, Pencil, KeyRound, Circle, Eye, Settings, Database, Users, CalendarDays, FileText, MessageCircle, Download, CheckCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

// ── Permission Groups ──
const PERMISSION_GROUPS = [
  {
    groupKey: "bookings",
    labelAr: "الحجوزات",
    labelEn: "Bookings",
    icon: FileText,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    permissions: [
      { key: "view_overview", labelAr: "عرض النظرة العامة", labelEn: "View Overview", descAr: "الوصول لصفحة الإحصائيات والرسوم البيانية", descEn: "Access dashboard stats & charts" },
      { key: "view_bookings", labelAr: "عرض الحجوزات", labelEn: "View Bookings", descAr: "عرض قائمة جميع الحجوزات", descEn: "View all bookings list" },
      { key: "edit_bookings", labelAr: "تعديل الحجوزات", labelEn: "Edit Bookings", descAr: "تعديل بيانات الحجوزات وتعيين العمال", descEn: "Edit booking details & assign workers" },
      { key: "change_status", labelAr: "تغيير حالة الحجز", labelEn: "Change Booking Status", descAr: "تغيير حالة الحجز (مؤكد، مكتمل، ملغي)", descEn: "Change status (confirmed, completed, cancelled)" },
      { key: "contact_customers", labelAr: "التواصل مع العملاء", labelEn: "Contact Customers", descAr: "عرض أرقام الواتساب والتواصل المباشر", descEn: "View WhatsApp numbers & contact directly" },
    ],
  },
  {
    groupKey: "management",
    labelAr: "الإدارة",
    labelEn: "Management",
    icon: Settings,
    color: "text-emerald-500",
    bgColor: "bg-emerald-500/10",
    permissions: [
      { key: "manage_services", labelAr: "إدارة الخدمات", labelEn: "Manage Services", descAr: "إضافة وتعديل وحذف الخدمات والأسعار", descEn: "Add, edit, delete services & pricing" },
      { key: "manage_workers", labelAr: "إدارة العمال", labelEn: "Manage Workers", descAr: "إضافة وتعديل بيانات العمال", descEn: "Add, edit worker profiles" },
      { key: "manage_teams", labelAr: "إدارة الفرق", labelEn: "Manage Teams", descAr: "إنشاء وإدارة فرق العمل", descEn: "Create & manage work teams" },
      { key: "manage_availability", labelAr: "جدولة المواعيد", labelEn: "Manage Availability", descAr: "التحكم بأوقات العمل والأيام المتاحة", descEn: "Control working hours & available days" },
    ],
  },
  {
    groupKey: "advanced",
    labelAr: "متقدم",
    labelEn: "Advanced",
    icon: Database,
    color: "text-amber-500",
    bgColor: "bg-amber-500/10",
    permissions: [
      { key: "access_data_manager", labelAr: "إدارة البيانات", labelEn: "Data Manager", descAr: "الوصول لأدوات إدارة البيانات والتصدير", descEn: "Access data management tools & export" },
      { key: "export_data", labelAr: "تصدير البيانات", labelEn: "Export Data", descAr: "تصدير الحجوزات والتقارير كملفات", descEn: "Export bookings & reports as files" },
      { key: "delete_records", labelAr: "حذف السجلات", labelEn: "Delete Records", descAr: "حذف الحجوزات والبيانات نهائياً", descEn: "Permanently delete bookings & data" },
      { key: "manage_users", labelAr: "إدارة المستخدمين", labelEn: "Manage Users", descAr: "إنشاء وتعديل وحذف المستخدمين الفرعيين", descEn: "Create, edit & delete sub-users" },
    ],
  },
];

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions);

// ── Permissions Picker Component ──
function PermissionsPicker({
  selectedPerms,
  onToggle,
  onSelectAll,
  onDeselectAll,
}: {
  selectedPerms: string[];
  onToggle: (key: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
}) {
  const { language } = useLanguage();
  const isAr = language === "ar";
  const allKeys = ALL_PERMISSIONS.map((p) => p.key);
  const allSelected = allKeys.every((k) => selectedPerms.includes(k));
  const noneSelected = selectedPerms.length === 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-foreground">{isAr ? "الصلاحيات" : "Permissions"}</label>
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs h-7 px-2 gap-1"
            onClick={onSelectAll}
            disabled={allSelected}
          >
            <CheckCheck className="w-3 h-3" />
            {isAr ? "تحديد الكل" : "Select All"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs h-7 px-2"
            onClick={onDeselectAll}
            disabled={noneSelected}
          >
            {isAr ? "إلغاء الكل" : "Clear"}
          </Button>
        </div>
      </div>

      {PERMISSION_GROUPS.map((group) => {
        const Icon = group.icon;
        const groupPerms = group.permissions.map((p) => p.key);
        const groupAllSelected = groupPerms.every((k) => selectedPerms.includes(k));
        const groupPartial = groupPerms.some((k) => selectedPerms.includes(k)) && !groupAllSelected;

        const toggleGroup = () => {
          if (groupAllSelected) {
            groupPerms.forEach((k) => {
              if (selectedPerms.includes(k)) onToggle(k);
            });
          } else {
            groupPerms.forEach((k) => {
              if (!selectedPerms.includes(k)) onToggle(k);
            });
          }
        };

        return (
          <div key={group.groupKey} className="border border-border rounded-lg overflow-hidden">
            {/* Group Header */}
            <button
              type="button"
              onClick={toggleGroup}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 bg-muted/50 hover:bg-muted transition-colors"
            >
              <div className={`w-7 h-7 rounded-md ${group.bgColor} flex items-center justify-center`}>
                <Icon className={`w-3.5 h-3.5 ${group.color}`} />
              </div>
              <span className="text-sm font-medium text-foreground flex-1 text-start">
                {isAr ? group.labelAr : group.labelEn}
              </span>
              <Badge variant={groupAllSelected ? "default" : groupPartial ? "secondary" : "outline"} className="text-[10px] h-5">
                {selectedPerms.filter((k) => groupPerms.includes(k)).length}/{groupPerms.length}
              </Badge>
            </button>
            {/* Permission Items */}
            <div className="divide-y divide-border">
              {group.permissions.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-accent/30 transition-colors"
                >
                  <Checkbox
                    checked={selectedPerms.includes(perm.key)}
                    onCheckedChange={() => onToggle(perm.key)}
                    className="mt-0.5"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-foreground block leading-tight">
                      {isAr ? perm.labelAr : perm.labelEn}
                    </span>
                    <span className="text-xs text-muted-foreground leading-tight">
                      {isAr ? perm.descAr : perm.descEn}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Admin Password Card ──
function AdminPasswordCard() {
  const { language } = useLanguage();
  const { toast } = useToast();
  const isAr = language === "ar";
  const [open, setOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = async () => {
    if (!currentPw.trim()) {
      toast({ title: isAr ? "أدخل كلمة المرور الحالية" : "Enter current password", variant: "destructive" });
      return;
    }
    if (newPw.length < 6) {
      toast({ title: isAr ? "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" : "New password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data: verifyData } = await supabase.functions.invoke("manage-users", {
        body: { action: "verify_password", password: currentPw },
      });
      if (!verifyData?.valid) {
        toast({ title: isAr ? "كلمة المرور الحالية غير صحيحة" : "Current password is incorrect", variant: "destructive" });
        setSaving(false);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;
      toast({ title: isAr ? "تم تغيير كلمة المرور بنجاح" : "Password changed successfully" });
      setOpen(false);
      setCurrentPw("");
      setNewPw("");
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-primary/20">
      <CardContent className="p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <span className="font-semibold text-foreground">admin@housecarekw.com</span>
              <p className="text-xs text-muted-foreground">{isAr ? "الحساب الرئيسي" : "Primary admin account"}</p>
            </div>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="rounded-full gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> {isAr ? "تغيير كلمة المرور" : "Change Password"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isAr ? "تغيير كلمة مرور المسؤول" : "Change Admin Password"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium mb-1.5 block">{isAr ? "كلمة المرور الحالية" : "Current Password"}</label>
                  <Input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} placeholder="••••••••" />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1.5 block">{isAr ? "كلمة المرور الجديدة" : "New Password"}</label>
                  <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="••••••••" />
                </div>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setOpen(false)}>{isAr ? "إلغاء" : "Cancel"}</Button>
                  <Button onClick={handleChange} disabled={saving}>
                    {saving && <Loader2 className="w-4 h-4 me-1 animate-spin" />}
                    {isAr ? "تغيير" : "Change"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Component ──
const UsersManager = () => {
  const { language } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAr = language === "ar";

  const { data: managedUsers = [], isLoading } = useQuery({
    queryKey: ["managed-users"],
    queryFn: async () => {
      const { data, error } = await supabase.from("managed_users").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
    refetchInterval: 10000,
  });

  const { data: allUserPermissions = [] } = useQuery({
    queryKey: ["user-permissions"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_permissions").select("*");
      if (error) throw error;
      return data;
    },
  });

  const getUserPermissions = (userId: string) =>
    allUserPermissions.filter((p: any) => p.user_id === userId).map((p: any) => p.permission);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="font-display text-2xl font-bold text-foreground">
          {isAr ? "إدارة المستخدمين" : "Users Management"}
        </h2>
        <CreateUserDialog />
      </div>

      <AdminPasswordCard />

      <p className="text-sm text-muted-foreground">
        {isAr
          ? "إنشاء وإدارة المستخدمين الفرعيين مع صلاحيات محددة."
          : "Create and manage sub-users with specific permissions."}
      </p>

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : managedUsers.length === 0 ? (
        <p className="text-muted-foreground text-center py-8">
          {isAr ? "لا يوجد مستخدمين بعد." : "No users yet."}
        </p>
      ) : (
        managedUsers.map((user: any) => (
          <UserCard
            key={user.id}
            user={user}
            permissions={getUserPermissions(user.user_id)}
          />
        ))
      )}
    </div>
  );
};

// ── User Card ──
function UserCard({ user, permissions }: { user: any; permissions: string[] }) {
  const { language } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAr = language === "ar";
  const [toggling, setToggling] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editUsername, setEditUsername] = useState(user.username);
  const [editPassword, setEditPassword] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<string[]>(permissions);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  const isOnline = useMemo(() => {
    if (!user.last_seen_at) return false;
    const diff = now - new Date(user.last_seen_at).getTime();
    return diff < 70 * 1000;
  }, [user.last_seen_at, now]);

  const formatLastSeen = (dateStr: string | null) => {
    if (!dateStr) return isAr ? "لم يسجل دخول بعد" : "Never logged in";
    const date = new Date(dateStr);
    const diffMs = now - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMin < 1) return isAr ? "متصل الآن" : "Online now";
    if (diffMin < 60) return isAr ? `آخر ظهور قبل ${diffMin} دقيقة` : `Last seen ${diffMin}m ago`;
    if (diffHr < 24) return isAr ? `آخر ظهور قبل ${diffHr} ساعة` : `Last seen ${diffHr}h ago`;
    if (diffDays < 7) return isAr ? `آخر ظهور قبل ${diffDays} يوم` : `Last seen ${diffDays}d ago`;
    return isAr ? `آخر ظهور ${date.toLocaleDateString("ar").split("/").map(p => p.padStart(2,"0")).join("/")}` : `Last seen ${date.getDate().toString().padStart(2,"0")}/${(date.getMonth()+1).toString().padStart(2,"0")}/${date.getFullYear()}`;
  };

  const toggleActive = async () => {
    setToggling(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-users", {
        body: { action: "toggle_active", user_id: user.user_id, is_active: !user.is_active },
      });
      if (data?.error) throw new Error(data.error);
      qc.invalidateQueries({ queryKey: ["managed-users"] });
      toast({ title: isAr ? "تم التحديث" : "Updated" });
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setToggling(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const hasUsernameChange = editUsername.trim() && editUsername.trim() !== user.username;
      const hasPasswordChange = editPassword.trim().length > 0;

      if (hasPasswordChange && editPassword.length < 6) {
        toast({ title: isAr ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters", variant: "destructive" });
        setSaving(false);
        return;
      }

      if (hasUsernameChange || hasPasswordChange) {
        const { data } = await supabase.functions.invoke("manage-users", {
          body: {
            action: "update_user",
            user_id: user.user_id,
            ...(hasUsernameChange && { username: editUsername.trim() }),
            ...(hasPasswordChange && { password: editPassword }),
          },
        });
        if (data?.error) throw new Error(data.error);
      }

      const { data: permData } = await supabase.functions.invoke("manage-users", {
        body: { action: "update_permissions", user_id: user.user_id, permissions: selectedPerms },
      });
      if (permData?.error) throw new Error(permData.error);

      qc.invalidateQueries({ queryKey: ["managed-users"] });
      qc.invalidateQueries({ queryKey: ["user-permissions"] });
      toast({ title: isAr ? "تم الحفظ" : "Saved" });
      setEditOpen(false);
      setEditPassword("");
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const togglePerm = (key: string) => {
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const deleteUser = async () => {
    try {
      const { data } = await supabase.functions.invoke("manage-users", {
        body: { action: "delete_user", user_id: user.user_id },
      });
      if (data?.error) throw new Error(data.error);
      qc.invalidateQueries({ queryKey: ["managed-users"] });
      qc.invalidateQueries({ queryKey: ["user-permissions"] });
      toast({ title: isAr ? "تم حذف المستخدم" : "User deleted" });
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    }
  };

  const openEdit = () => {
    setEditUsername(user.username);
    setEditPassword("");
    setSelectedPerms(permissions);
    setEditOpen(true);
  };

  // Group permission badges for display
  const permBadges = useMemo(() => {
    if (permissions.length === 0) return null;
    if (permissions.length === ALL_PERMISSIONS.length) {
      return (
        <Badge variant="default" className="text-xs gap-1">
          <Shield className="w-3 h-3" />
          {isAr ? "كل الصلاحيات" : "Full Access"}
        </Badge>
      );
    }
    // Show group-level badges
    return PERMISSION_GROUPS.map((group) => {
      const groupPerms = group.permissions.map((p) => p.key);
      const count = permissions.filter((p) => groupPerms.includes(p)).length;
      if (count === 0) return null;
      const Icon = group.icon;
      return (
        <Badge key={group.groupKey} variant="outline" className="text-xs gap-1">
          <Icon className={`w-3 h-3 ${group.color}`} />
          {isAr ? group.labelAr : group.labelEn} ({count}/{groupPerms.length})
        </Badge>
      );
    });
  }, [permissions, isAr]);

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
              {user.username.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-foreground">{user.username}</span>
                <Badge variant={user.is_active ? "default" : "secondary"}>
                  {user.is_active ? (isAr ? "نشط" : "Active") : (isAr ? "معطل" : "Inactive")}
                </Badge>
                <span className="flex items-center gap-1">
                  <Circle className={`w-2.5 h-2.5 fill-current ${isOnline ? "text-green-500" : "text-muted-foreground/40"}`} />
                  <span className="text-xs text-muted-foreground">{isOnline ? (isAr ? "متصل" : "Online") : (isAr ? "غير متصل" : "Offline")}</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{formatLastSeen(user.last_seen_at)}</p>
              <div className="flex items-center gap-1 flex-wrap mt-1.5">
                {permissions.length === 0 ? (
                  <span className="text-xs text-destructive/70">{isAr ? "⚠ بدون صلاحيات" : "⚠ No permissions"}</span>
                ) : permBadges}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Switch checked={user.is_active} onCheckedChange={toggleActive} disabled={toggling} />
            <Button variant="outline" size="sm" className="gap-1 rounded-full" onClick={openEdit}>
              <Pencil className="w-3.5 h-3.5" /> {isAr ? "تعديل" : "Edit"}
            </Button>
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
              <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <UserCog className="w-5 h-5" />
                    {isAr ? `تعديل ${user.username}` : `Edit ${user.username}`}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-5">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">{isAr ? "اسم المستخدم" : "Username"}</label>
                    <Input value={editUsername} onChange={(e) => setEditUsername(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">
                      {isAr ? "كلمة المرور الجديدة (اتركه فارغ للإبقاء)" : "New Password (leave empty to keep)"}
                    </label>
                    <Input type="password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="••••••••" />
                  </div>
                  <PermissionsPicker
                    selectedPerms={selectedPerms}
                    onToggle={togglePerm}
                    onSelectAll={() => setSelectedPerms(ALL_PERMISSIONS.map((p) => p.key))}
                    onDeselectAll={() => setSelectedPerms([])}
                  />
                </div>
                <div className="flex gap-2 justify-end mt-4 sticky bottom-0 bg-background pt-3 border-t border-border">
                  <Button variant="outline" onClick={() => setEditOpen(false)}>
                    {isAr ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button onClick={handleSave} disabled={saving}>
                    {saving && <Loader2 className="w-4 h-4 me-1 animate-spin" />}
                    {isAr ? "حفظ التغييرات" : "Save Changes"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="text-destructive">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{isAr ? "حذف المستخدم" : "Delete User"}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {isAr
                      ? `هل أنت متأكد من حذف "${user.username}"؟ لا يمكن التراجع عن هذا الإجراء.`
                      : `Are you sure you want to delete "${user.username}"? This action cannot be undone.`}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{isAr ? "إلغاء" : "Cancel"}</AlertDialogCancel>
                  <AlertDialogAction onClick={deleteUser} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    {isAr ? "حذف" : "Delete"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Create User Dialog ──
function CreateUserDialog() {
  const { language } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAr = language === "ar";

  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const togglePerm = (key: string) => {
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleCreate = async () => {
    if (!username.trim() || !password.trim()) {
      toast({ title: isAr ? "أدخل اسم المستخدم وكلمة المرور" : "Enter username and password", variant: "destructive" });
      return;
    }
    if (password.length < 6) {
      toast({ title: isAr ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    if (selectedPerms.length === 0) {
      toast({ title: isAr ? "اختر صلاحية واحدة على الأقل" : "Select at least one permission", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-users", {
        body: { action: "create_user", username: username.trim(), password, permissions: selectedPerms },
      });
      if (data?.error) throw new Error(data.error);
      qc.invalidateQueries({ queryKey: ["managed-users"] });
      qc.invalidateQueries({ queryKey: ["user-permissions"] });
      toast({ title: isAr ? "تم إنشاء المستخدم" : "User created" });
      setOpen(false);
      setUsername("");
      setPassword("");
      setSelectedPerms([]);
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-full gap-1.5">
          <Plus className="w-4 h-4" /> {isAr ? "مستخدم جديد" : "New User"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCog className="w-5 h-5" />
            {isAr ? "إنشاء مستخدم جديد" : "Create New User"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div>
            <label className="text-sm font-medium mb-1.5 block">{isAr ? "اسم المستخدم" : "Username"}</label>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={isAr ? "أدخل اسم المستخدم" : "Enter username"} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">{isAr ? "كلمة المرور" : "Password"}</label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <PermissionsPicker
            selectedPerms={selectedPerms}
            onToggle={togglePerm}
            onSelectAll={() => setSelectedPerms(ALL_PERMISSIONS.map((p) => p.key))}
            onDeselectAll={() => setSelectedPerms([])}
          />
        </div>
        <div className="flex gap-2 justify-end mt-4 sticky bottom-0 bg-background pt-3 border-t border-border">
          <Button variant="outline" onClick={() => setOpen(false)}>
            {isAr ? "إلغاء" : "Cancel"}
          </Button>
          <Button onClick={handleCreate} disabled={creating}>
            {creating && <Loader2 className="w-4 h-4 me-1 animate-spin" />}
            {isAr ? "إنشاء" : "Create"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default UsersManager;
