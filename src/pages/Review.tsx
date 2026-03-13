import { useState, useEffect } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Star, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import logoImage from "@/assets/logo.svg";

const Review = () => {
  const { bookingId } = useParams();
  const [searchParams] = useSearchParams();
  const lang = searchParams.get("lang") === "en" ? "en" : "ar";
  const isAr = lang === "ar";
  const { toast } = useToast();
  const [booking, setBooking] = useState<any>(null);
  const [workerNames, setWorkerNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  useEffect(() => {
    const fetchBooking = async () => {
      if (!bookingId) return;
      const { data, error } = await supabase
        .from("bookings")
        .select("*, services(name), cleaners(name)")
        .eq("id", bookingId)
        .maybeSingle();
      if (error || !data) {
        setLoading(false);
        return;
      }
      const { data: workers } = await supabase
        .from("booking_workers")
        .select("cleaner_id, cleaners(name)")
        .eq("booking_id", bookingId);
      const names = (workers || [])
        .map((w: any) => w.cleaners?.name)
        .filter(Boolean);
      setWorkerNames(names.length > 0 ? names : data.cleaners?.name ? [data.cleaners.name] : []);
      setBooking(data);
      const { data: existingReview } = await supabase
        .from("reviews")
        .select("id")
        .eq("booking_id", bookingId)
        .maybeSingle();
      if (existingReview) setAlreadyReviewed(true);
      setLoading(false);
    };
    fetchBooking();
  }, [bookingId]);

  const handleSubmit = async () => {
    if (!booking || rating === 0 || submitting) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from("reviews").insert({
        booking_id: booking.id,
        cleaner_id: booking.cleaner_id,
        customer_name: booking.customer_name,
        reference_number: booking.reference_number,
        cleaner_name: workerNames.length > 0 ? workerNames.join(" & ") : "Team",
        service_name: booking.services?.name || "",
        rating,
        comment: comment.trim() || null,
      });
      if (error) throw error;
      setSubmitted(true);
    } catch (e: any) {
      toast({ title: isAr ? "خطأ" : "Error", description: e.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center" dir={isAr ? "rtl" : "ltr"}>
        <p className="text-muted-foreground">{isAr ? "جاري التحميل..." : "Loading..."}</p>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" dir={isAr ? "rtl" : "ltr"}>
        <Card className="max-w-md w-full text-center border-0 shadow-2xl">
          <CardContent className="pt-10 pb-8 px-8">
            <p className="text-xl font-bold text-foreground mb-4">
              {isAr ? "الحجز غير موجود" : "Booking not found"}
            </p>
            <Link to="/"><Button variant="outline" className="rounded-full">
              {isAr ? "العودة للرئيسية" : "Back to Home"}
            </Button></Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (alreadyReviewed || submitted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" dir={isAr ? "rtl" : "ltr"}>
        <Card className="max-w-md w-full text-center border-0 shadow-2xl">
          <CardContent className="pt-10 pb-8 px-8">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
              <Check className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-2xl font-extrabold text-foreground mb-2">
              {submitted
                ? (isAr ? "شكراً لك!" : "Thank You!")
                : (isAr ? "تم التقييم مسبقاً" : "Already Reviewed")}
            </h2>
            <p className="text-muted-foreground mb-6">
              {submitted
                ? (isAr ? "ملاحظاتك تساعدنا على تحسين خدماتنا. نقدّر ذلك!" : "Your feedback helps us improve our service. We appreciate it!")
                : (isAr ? "تم تقييم هذا الحجز مسبقاً. شكراً لك!" : "This booking has already been reviewed. Thank you!")}
            </p>
            <Link to="/"><Button variant="outline" className="rounded-full">
              {isAr ? "العودة للرئيسية" : "Back to Home"}
            </Button></Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" dir={isAr ? "rtl" : "ltr"}>
      <Card className="max-w-md w-full border-0 shadow-2xl">
        <CardContent className="pt-8 pb-8 px-8">
          <div className="flex justify-center mb-6">
            <img src={logoImage} alt="HouseCare" className="h-14 w-auto" />
          </div>

          <div className="text-center mb-6">
            <p className="text-sm text-muted-foreground mb-1">
              {isAr ? `حجز #${booking.reference_number}` : `Booking #${booking.reference_number}`}
            </p>
            <h2 className="text-xl font-extrabold text-foreground mb-2">
              {isAr ? `مرحباً ${booking.customer_name}! 👋` : `Hi ${booking.customer_name}! 👋`}
            </h2>
            <p className="text-muted-foreground">
              {isAr ? "نود سماع رأيك حول الخدمة المقدمة." : "We'd love to hear your thoughts on the service."}
            </p>
          </div>

          {workerNames.length > 0 && (
            <div className="bg-secondary/50 rounded-2xl p-4 mb-6 text-center">
              <p className="text-sm text-muted-foreground">
                {isAr ? "كيف كانت الخدمة المقدمة من" : "How was the service by"}
              </p>
              <p className="text-lg font-bold text-foreground">
                {workerNames.join(" & ")}{isAr ? "؟" : "?"}
              </p>
            </div>
          )}

          {/* Star Rating */}
          <div className="flex justify-center gap-2 mb-6">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoveredRating(star)}
                onMouseLeave={() => setHoveredRating(0)}
                className="transition-transform hover:scale-110"
              >
                <Star
                  className={`w-10 h-10 transition-colors ${
                    star <= (hoveredRating || rating)
                      ? "fill-accent text-accent"
                      : "text-border"
                  }`}
                />
              </button>
            ))}
          </div>

          <Textarea
            placeholder={isAr ? "شاركنا تجربتك (اختياري)..." : "Share your experience (optional)..."}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={500}
            className="rounded-xl mb-6"
          />

          <Button
            className="w-full rounded-full"
            onClick={handleSubmit}
            disabled={rating === 0 || submitting}
          >
            {submitting
              ? (isAr ? "جاري الإرسال..." : "Submitting...")
              : (isAr ? "إرسال التقييم" : "Submit Review")}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default Review;
