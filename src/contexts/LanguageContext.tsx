import { createContext, useContext, useState, useEffect, ReactNode } from "react";

type Language = "ar" | "en";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  isRTL: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

// Translations
const translations: Record<Language, Record<string, string>> = {
  ar: {
    // Header
    "brand.name": "هاوس كير",
    "brand.tagline": "تنظيف احترافي",
    "nav.book": "احجز الآن",

    // Hero
    "hero.badge": "الأكثر ثقة في الكويت",
    "hero.title1": "منزل نظيف",
    "hero.title2": "في كل مرة",
    "hero.desc":
      "خدمات تنظيف منازل احترافية في الكويت. اختر عامل التنظيف المفضل لديك، حدد الوقت، واستمتع بمنزل نظيف ولامع.",
    "hero.cta": "احجز موعدك",

    // Services
    "services.title": "خدماتنا",
    "services.subtitle": "اختر من بين مجموعة خدمات التنظيف الاحترافية",
    "services.hours": "ساعات",

    // Team
    "team.title": "فريقنا",
    "team.subtitle": "تعرّف على فريق التنظيف المحترف لدينا",

    // Contact
    "contact.location": "الموقع",
    "contact.location.value": "صباح السالم، الكويت",
    "contact.phone": "اتصل بنا",
    "contact.whatsapp": "واتساب",
    "contact.whatsapp.value": "راسلنا مباشرة",

    // Footer
    "footer.hours": "الأحد–الخميس ٩ص–٦:٣٠م · الجمعة ١٢م–٨م · السبت ٩ص–٨:٣٠م",
    "footer.rights": "© ٢٠٢٦ هاوس كير. جميع الحقوق محفوظة.",

    // How it works
    "how.title": "كيف يعمل",
    "how.subtitle": "احجز تنظيفك في ٣ خطوات سهلة",
    "how.step1.title": "اختر الخدمة",
    "how.step1.desc": "اختر نوع التنظيف الذي يناسبك",
    "how.step2.title": "حدد الموعد",
    "how.step2.desc": "اختر التاريخ والوقت المناسب لك",
    "how.step3.title": "استمتع بالنظافة",
    "how.step3.desc": "فريقنا سيهتم بكل شيء",

    // Booking
    "book.title": "احجز تنظيفاً",
    "book.step": "الخطوة",
    "book.of": "من",
    "book.step.service": "الخدمة",
    "book.step.cleaner": "العمال",
    "book.step.datetime": "التاريخ والوقت",
    "book.step.details": "التفاصيل",
    "book.step.review": "المراجعة",
    "book.choose.service": "اختر خدمة",
    "book.choose.cleaner": "اختر العمال",
    "book.no.preference": "بدون تفضيل",
    "book.any.cleaner": "أي عامل تنظيف متاح",
    "book.any.workers": "سيتم تعيين عمال من نفس الفريق تلقائياً",
    "book.pick.datetime": "حدد التاريخ والوقت",
    "book.date": "التاريخ",
    "book.select.date": "اختر تاريخاً",
    "book.time": "الوقت",
    "book.your.details": "بياناتك",
    "book.fullname": "الاسم الكامل *",
    "book.fullname.placeholder": "اسمك الكامل",
    "book.whatsapp": "رقم الواتساب *",
    "book.whatsapp.placeholder": "+965 XXXX XXXX",
    "book.whatsapp.hint": "يجب أن يكون متاحاً على واتساب",
    "book.address": "العنوان",
    "book.address.placeholder": "عنوانك",
    "book.notes": "ملاحظات",
    "book.notes.placeholder": "أي تعليمات خاصة...",
    "book.review.title": "راجع حجزك",
    "book.service": "الخدمة",
    "book.cleaner": "عامل التنظيف",
    "book.workers": "عدد العمال",
    "book.customer": "العميل",
    "book.total": "المجموع",
    "book.back": "رجوع",
    "book.next": "التالي",
    "book.confirm": "تأكيد الحجز",
    "book.booking": "جاري الحجز...",
    "book.confirmed.title": "تم تأكيد الحجز!",
    "book.confirmed.desc": "تم حجز التنظيف بنجاح.",
    "book.ref": "رقم المرجع",
    "book.back.home": "العودة للرئيسية",
    "book.no.services": "لا توجد خدمات متاحة حالياً.",
    "book.services.note": "✔️ جميع خدماتنا تشمل المواد والأدوات اللازمة، مع عمالة مدرّبة وفق أعلى معايير الجودة لراحة تامة.",
    "book.general": "تنظيف عام",
    "book.workers.count": "عدد العاملات",
    "book.price.per.worker": "السعر لكل عامل",
    "book.select.workers.hint": "اختر {count} عمال من نفس الفريق",
    "book.selected": "تم اختيار",
    "book.no.teams.available": "لا توجد فرق كافية لهذا العدد من العمال. اختر بدون تفضيل.",

    // Theme
    "theme.light": "فاتح",
    "theme.dark": "داكن",
  },
  en: {
    "brand.name": "HouseCare",
    "brand.tagline": "Professional Cleaning",
    "nav.book": "Book Now",

    "hero.badge": "Trusted in Kuwait",
    "hero.title1": "A Spotless Home,",
    "hero.title2": "Every Time",
    "hero.desc":
      "Professional house cleaning services in Kuwait. Book your preferred cleaner, pick a time, and enjoy a sparkling clean home.",
    "hero.cta": "Book Your Appointment",

    "services.title": "Our Services",
    "services.subtitle": "Choose from our range of professional cleaning options",
    "services.hours": "hours",

    "team.title": "Our Team",
    "team.subtitle": "Meet our professional cleaning staff",

    "contact.location": "Location",
    "contact.location.value": "Kuwait,Sabah Al-Salem",
    "contact.phone": "Contact",
    "contact.whatsapp": "WhatsApp",
    "contact.whatsapp.value": "Message us directly",

    "footer.hours": "Sun–Thu 9AM–6:30PM · Fri 12PM–8PM · Sat 9AM–8:30PM",
    "footer.rights": "© 2026 HouseCare. All rights reserved.",

    "how.title": "How It Works",
    "how.subtitle": "Book your cleaning in 3 easy steps",
    "how.step1.title": "Choose Service",
    "how.step1.desc": "Select the cleaning type that suits you",
    "how.step2.title": "Pick a Date",
    "how.step2.desc": "Choose a date and time that works for you",
    "how.step3.title": "Enjoy Clean",
    "how.step3.desc": "Our team takes care of everything",

    "book.title": "Book a Cleaning",
    "book.step": "Step",
    "book.of": "of",
    "book.step.service": "Service",
    "book.step.cleaner": "Workers",
    "book.step.datetime": "Date & Time",
    "book.step.details": "Details",
    "book.step.review": "Review",
    "book.choose.service": "Choose a Service",
    "book.choose.cleaner": "Choose Workers",
    "book.no.preference": "No Preference",
    "book.any.cleaner": "Any available cleaner",
    "book.any.workers": "Workers from the same team will be assigned automatically",
    "book.pick.datetime": "Pick Date & Time",
    "book.date": "Date",
    "book.select.date": "Select a date",
    "book.time": "Time",
    "book.your.details": "Your Details",
    "book.fullname": "Full Name *",
    "book.fullname.placeholder": "Your full name",
    "book.whatsapp": "WhatsApp Number *",
    "book.whatsapp.placeholder": "+965 XXXX XXXX",
    "book.whatsapp.hint": "Must be reachable on WhatsApp",
    "book.address": "Address",
    "book.address.placeholder": "Your address",
    "book.notes": "Notes",
    "book.notes.placeholder": "Any special instructions...",
    "book.review.title": "Review Your Booking",
    "book.service": "Service",
    "book.cleaner": "Worker(s)",
    "book.workers": "Workers",
    "book.customer": "Customer",
    "book.total": "Total",
    "book.back": "Back",
    "book.next": "Next",
    "book.confirm": "Confirm Booking",
    "book.booking": "Booking...",
    "book.confirmed.title": "Booking Confirmed!",
    "book.confirmed.desc": "Your cleaning has been booked successfully.",
    "book.ref": "Reference Number",
    "book.back.home": "Back to Home",
    "book.no.services": "No services available yet.",
    "book.services.note": "✔️ All our services include the necessary supplies and professionally trained housekeeping staff, delivered to the highest standards of quality.",
    "book.general": "General Cleaning",
    "book.workers.count": "Number of Workers",
    "book.price.per.worker": "Price per worker",
    "book.select.workers.hint": "Select {count} workers from the same team",
    "book.selected": "Selected",
    "book.no.teams.available": "No teams have enough workers for this count. Choose No Preference instead.",

    "theme.light": "Light",
    "theme.dark": "Dark",
  },
};

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem("housecare-lang");
    return (saved as Language) || "ar";
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("housecare-lang", lang);
  };

  const t = (key: string) => translations[language][key] || key;
  const isRTL = language === "ar";

  useEffect(() => {
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
    document.documentElement.lang = language;
  }, [language, isRTL]);

  return <LanguageContext.Provider value={{ language, setLanguage, t, isRTL }}>{children}</LanguageContext.Provider>;
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
};
