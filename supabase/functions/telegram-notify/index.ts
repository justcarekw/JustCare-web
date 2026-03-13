import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function sendTelegramMessage(botToken: string, chatId: string, text: string, parseMode = "HTML") {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: parseMode }),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.description || "Telegram API error");
  }
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const { action } = body;

    // Helper: get telegram settings from site_settings
    const getSettings = async () => {
      const { data } = await adminClient
        .from("site_settings")
        .select("key, value")
        .in("key", ["telegram_enabled", "telegram_bot_token", "telegram_chat_id"]);

      const settings: Record<string, string> = {};
      (data || []).forEach((row: any) => {
        settings[row.key] = row.value;
      });
      return settings;
    };

    // === TEST CONNECTION ===
    if (action === "test") {
      // Verify caller is admin
      const authHeader = req.headers.get("Authorization")!;
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
      const callerClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: caller } } = await callerClient.auth.getUser();
      if (!caller) throw new Error("Unauthorized");

      const { data: roleCheck } = await adminClient
        .from("user_roles")
        .select("role")
        .eq("user_id", caller.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!roleCheck) throw new Error("Admin access required");

      const { bot_token, chat_id } = body;
      if (!bot_token || !chat_id) throw new Error("Bot token and chat ID required");

      await sendTelegramMessage(
        bot_token,
        chat_id,
        "✅ <b>House Care</b> - Telegram notifications connected successfully!"
      );

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === SEND NEW BOOKING NOTIFICATION ===
    if (action === "notify_new_booking") {
      const { booking_id } = body;
      if (!booking_id) throw new Error("booking_id required");

      // Check if telegram is enabled
      const settings = await getSettings();
      if (settings.telegram_enabled !== "true") {
        return new Response(JSON.stringify({ skipped: true, reason: "disabled" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const botToken = settings.telegram_bot_token;
      const chatId = settings.telegram_chat_id;
      if (!botToken || !chatId) {
        return new Response(JSON.stringify({ skipped: true, reason: "not_configured" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check dedupe - only send if not already notified
      const { data: booking, error: bErr } = await adminClient
        .from("bookings")
        .select("*, services(name, name_en), cleaners(name), booking_workers(cleaner_id, cleaners(name))")
        .eq("id", booking_id)
        .maybeSingle();

      if (bErr || !booking) {
        throw new Error("Booking not found");
      }

      // Only notify for online bookings
      if (booking.booking_source !== "online") {
        return new Response(JSON.stringify({ skipped: true, reason: "not_online_booking" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (booking.telegram_notified_at) {
        return new Response(JSON.stringify({ skipped: true, reason: "already_notified" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Build message
      const adminUrl = `https://housecarekw.com/admin`;
      const serviceName = booking.services?.name || "N/A";
      
      // Build worker names from booking_workers, fallback to legacy cleaner_id
      const workerEntries = (booking.booking_workers || [])
        .map((bw: any) => bw.cleaners?.name)
        .filter(Boolean);
      const workerNames = workerEntries.length > 0
        ? workerEntries.join("، ")
        : (booking.cleaners?.name || "بدون تفضيل");
      const workerCount = booking.worker_count || 1;

      const message = [
        `🔔 <b>طلب جديد (Online)!</b>`,
        ``,
        `📋 <b>رقم الطلب:</b> ${booking.reference_number}`,
        `👤 <b>العميل:</b> ${booking.customer_name}`,
        `📞 <b>الرقم:</b> ${booking.whatsapp_number}`,
        `🧹 <b>الخدمة:</b> ${serviceName}`,
        `👷 <b>عدد العمال:</b> x${workerCount}`,
        `👷 <b>العمال:</b> ${workerNames}`,
        `📅 <b>التاريخ:</b> ${booking.booking_date}`,
        `⏰ <b>الوقت:</b> ${booking.booking_time}`,
        booking.address ? `📍 <b>المنطقة:</b> ${booking.address}` : null,
        `💰 <b>السعر:</b> ${Number(booking.price).toFixed(3)} KWD`,
        ``,
        `🔗 <a href="${adminUrl}">فتح لوحة التحكم</a>`,
      ].filter(Boolean).join("\n");

      try {
        await sendTelegramMessage(botToken, chatId, message);
        // Mark as notified
        await adminClient
          .from("bookings")
          .update({ telegram_notified_at: new Date().toISOString() })
          .eq("id", booking_id);
      } catch (telegramErr: any) {
        console.error("Telegram send failed:", telegramErr.message);
        return new Response(JSON.stringify({ success: false, error: telegramErr.message }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Unknown action");
  } catch (err: any) {
    console.error("telegram-notify error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
