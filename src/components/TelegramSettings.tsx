import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, Save, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const TelegramSettings = () => {
  const { toast } = useToast();
  const { language } = useLanguage();
  const isAr = language === "ar";

  const [enabled, setEnabled] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [savedToken, setSavedToken] = useState("");

  // Load settings
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", ["telegram_enabled", "telegram_bot_token", "telegram_chat_id"]);

      const settings: Record<string, string> = {};
      (data || []).forEach((row: any) => {
        settings[row.key] = row.value;
      });

      setEnabled(settings.telegram_enabled === "true");
      setSavedToken(settings.telegram_bot_token || "");
      setBotToken(settings.telegram_bot_token || "");
      setChatId(settings.telegram_chat_id || "");
      setLoaded(true);
    };
    load();
  }, []);

  const maskToken = (token: string) => {
    if (!token || token.length < 10) return "••••••••••";
    return token.substring(0, 4) + "•".repeat(Math.max(token.length - 8, 6)) + token.substring(token.length - 4);
  };

  const saveSetting = async (key: string, value: string) => {
    const { data: existing } = await supabase
      .from("site_settings")
      .select("key")
      .eq("key", key)
      .maybeSingle();

    if (existing) {
      await supabase.from("site_settings").update({ value, updated_at: new Date().toISOString() }).eq("key", key);
    } else {
      await supabase.from("site_settings").insert({ key, value });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSetting("telegram_enabled", enabled ? "true" : "false");
      await saveSetting("telegram_bot_token", botToken);
      await saveSetting("telegram_chat_id", chatId);
      setSavedToken(botToken);
      toast({ title: isAr ? "تم الحفظ" : "Settings saved" });
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!botToken || !chatId) {
      toast({ title: isAr ? "أدخل Bot Token و Chat ID" : "Enter Bot Token and Chat ID", variant: "destructive" });
      return;
    }
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("telegram-notify", {
        body: { action: "test", bot_token: botToken, chat_id: chatId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: isAr ? "تم إرسال رسالة اختبار بنجاح! ✅" : "Test message sent successfully! ✅" });
    } catch (e: any) {
      toast({ title: isAr ? "فشل الاختبار" : "Test failed", description: e.message, variant: "destructive" });
    } finally {
      setTesting(false);
    }
  };

  if (!loaded) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground">
          {isAr ? "إعدادات الإشعارات" : "Notification Settings"}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {isAr ? "إدارة إشعارات Telegram للطلبات الجديدة" : "Manage Telegram notifications for new bookings"}
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="text-xl">📨</span>
                Telegram
                {enabled ? (
                  <Badge className="bg-emerald-500 text-white border-emerald-500">
                    {isAr ? "مفعّل" : "Enabled"}
                  </Badge>
                ) : (
                  <Badge variant="secondary">{isAr ? "معطّل" : "Disabled"}</Badge>
                )}
              </CardTitle>
              <CardDescription className="mt-1">
                {isAr
                  ? "إرسال إشعار تلقائي عند وصول طلب جديد"
                  : "Send automatic notification when a new booking arrives"}
              </CardDescription>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Bot Token */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">Bot Token</label>
            <div className="relative">
              <Input
                type={showToken ? "text" : "password"}
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                className="pe-10"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {isAr
                ? "احصل عليه من @BotFather على Telegram"
                : "Get it from @BotFather on Telegram"}
            </p>
          </div>

          {/* Chat ID */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">Chat ID</label>
            <Input
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder="-1001234567890 or @channelname"
            />
            <p className="text-xs text-muted-foreground mt-1">
              {isAr
                ? "معرّف المحادثة أو القروب أو القناة"
                : "Private chat ID, group ID (-100...), or @channel username"}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <Button onClick={handleSave} disabled={saving} className="rounded-full gap-1.5">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isAr ? "حفظ" : "Save"}
            </Button>
            <Button variant="outline" onClick={handleTest} disabled={testing} className="rounded-full gap-1.5">
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isAr ? "اختبار الاتصال" : "Test Connection"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default TelegramSettings;
