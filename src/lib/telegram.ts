import { supabase } from "@/integrations/supabase/client";

export const notifyTelegramNewBooking = async (bookingId: string) => {
  try {
    await supabase.functions.invoke("telegram-notify", {
      body: { action: "notify_new_booking", booking_id: bookingId },
    });
  } catch (err) {
    console.error("Telegram notification failed:", err);
    // Silent fail - don't block the booking flow
  }
};
