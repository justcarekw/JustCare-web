import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { LogIn, Sun, Moon, Globe, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import logoImage from "@/assets/logo.svg";

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const isAr = language === "ar";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const loginEmail = email.includes("@")
        ? email
        : `${email.toLowerCase().replace(/[^a-z0-9]/g, "")}@housecarekw.local`;

      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });
      if (error) throw error;

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Auth error");

      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (!roleData) {
        const { data: managedUser } = await supabase
          .from("managed_users")
          .select("is_active")
          .eq("user_id", user.id)
          .maybeSingle();

        if (!managedUser) {
          await supabase.auth.signOut();
          throw new Error(isAr ? "الحساب غير موجود" : "Account not found");
        }
        if (!managedUser.is_active) {
          await supabase.auth.signOut();
          throw new Error(isAr ? "الحساب معطل. تواصل مع المشرف." : "Account disabled. Contact admin.");
        }

        const accessToken = authData.session?.access_token;
        if (accessToken) {
          await supabase.functions.invoke("manage-users", {
            body: { action: "update_last_seen", user_id: user.id },
            headers: { Authorization: `Bearer ${accessToken}` },
          });
        }
      }

      navigate("/admin");
    } catch (e: any) {
      toast({
        title: isAr ? "فشل تسجيل الدخول" : "Login failed",
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-accent/5 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-primary/[0.02] blur-3xl" />
      </div>

      {/* Header */}
      <header className="border-b border-border bg-card/60 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto flex items-center justify-between py-3 px-4">
          <img src={logoImage} alt="House Care" className="h-12 w-auto object-contain" />
          <div className="flex items-center gap-1.5">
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

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-4 relative z-10">
        <div className="w-full max-w-sm space-y-6">
          {/* Welcome Section */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 mx-auto mb-2">
              <img src={logoImage} alt="House Care" className="h-12 w-auto object-contain" />
            </div>
            <h1 className="font-display text-3xl font-bold text-foreground tracking-tight">
              {isAr ? "مرحباً بعودتك" : "Welcome Back"}
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed max-w-xs mx-auto">
              {isAr
                ? "سجّل دخولك للوصول إلى لوحة التحكم وإدارة الحجوزات والخدمات"
                : "Sign in to access the dashboard and manage bookings & services"}
            </p>
          </div>

          {/* Login Card */}
          <Card className="border-border/50 shadow-xl shadow-primary/[0.03] bg-card/80 backdrop-blur-sm">
            <CardContent className="p-6">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground block">
                    {isAr ? "البريد الإلكتروني أو اسم المستخدم" : "Email or Username"}
                  </label>
                  <Input
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 bg-background/50"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground block">
                    {isAr ? "كلمة المرور" : "Password"}
                  </label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 bg-background/50"
                    required
                  />
                </div>
                <Button type="submit" className="w-full rounded-full h-11 text-sm font-semibold gap-2 mt-2" disabled={loading}>
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  {loading
                    ? (isAr ? "جاري الدخول..." : "Signing in...")
                    : (isAr ? "تسجيل الدخول" : "Sign In")}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Footer hint */}
          <p className="text-center text-xs text-muted-foreground/60">
            {isAr ? "House Care — نظام إدارة الحجوزات" : "House Care — Booking Management System"}
          </p>

          <p className="text-center text-xs text-muted-foreground/40 mt-4" data-ve-id="powered-by-login" data-ve-type="text">
            {isAr ? "بواسطة" : "Powered By"}{" "}
            <span className="font-semibold text-muted-foreground/60">@JustBook</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
