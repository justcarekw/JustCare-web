import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, MapPin, Phone, MessageCircle, Star, ArrowRight, ArrowLeft, Sun, Moon, Globe, Sparkles, CalendarCheck, Home, Timer, RefreshCw, Shield } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import heroImage from "@/assets/hero-cleaning.png";
import cleanHomeImage from "@/assets/clean-home.png";
import logoImage from "@/assets/logo.svg";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useVisualOverrides } from "@/hooks/useVisualOverrides";

const Index = () => {
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const Arrow = isRTL ? ArrowLeft : ArrowRight;
  const { getOverrideText: ve, getOverrideStyle: veStyle, isHidden } = useVisualOverrides();

  const { data: cleaners = [] } = useQuery({
    queryKey: ["cleaners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cleaners").select("*").eq("is_active", true);
      if (error) throw error;
      return data;
    },
  });

  const { data: orderCount } = useQuery({
    queryKey: ["order-count"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_order_count");
      if (error) return null;
      return data as number;
    },
    refetchInterval: 30000,
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-50" data-ve-id="header-section">
        <div className="container mx-auto flex items-center justify-between py-3 px-4">
          <div className="flex items-center gap-3">
            <img src={logoImage} alt="House Care" className="h-16 w-auto object-contain" />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="rounded-full text-xs gap-1.5 px-3">
              <Globe className="w-4 h-4" />
              {language === "ar" ? "EN" : "عربي"}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full">
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </Button>
            <Link to="/book">
              <Button size="sm" className="rounded-full gap-2 shadow-lg shadow-primary/20">
                {t("nav.book")} <Arrow className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden" data-ve-id="hero-section" style={veStyle("hero-section")}>
        <div className="absolute inset-0 bg-gradient-to-br from-primary/8 via-transparent to-accent/8" />
        <div className="absolute top-20 -start-32 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute bottom-10 -end-32 w-80 h-80 bg-accent/10 rounded-full blur-3xl" />
        <div className="container mx-auto px-4 py-16 md:py-24 relative">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div className={`animate-slide-up ${isRTL ? "md:order-2" : ""}`}>
              <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary/10 rounded-full text-primary text-sm font-semibold mb-6" data-ve-id="hero-badge" data-ve-type="text" style={veStyle("hero-badge")}>
                <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" /> {t("hero.badge")}
                {orderCount != null && (
                  <span className="text-xs text-muted-foreground font-medium ms-1">
                    · {orderCount.toLocaleString()}+ {isRTL ? "طلب" : "orders"}
                  </span>
                )}
              </div>
              <h2 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-foreground leading-tight mb-6" data-ve-id="hero-title" data-ve-type="text" style={veStyle("hero-title")}>
                {t("hero.title1")}<br />
                <span className="text-primary" data-ve-id="hero-title2" style={veStyle("hero-title2")}>{t("hero.title2")}</span>
              </h2>
              <p className="text-lg text-muted-foreground mb-8 max-w-md leading-relaxed" data-ve-id="hero-desc" data-ve-type="text" style={veStyle("hero-desc")}>
                {t("hero.desc")}
              </p>
              <Link to="/book">
                <Button size="lg" className="rounded-full text-base px-8 py-6 gap-2 shadow-xl shadow-primary/25 hover:shadow-primary/40 transition-shadow" data-ve-id="hero-cta" data-ve-type="text" style={veStyle("hero-cta")}>
                  {t("hero.cta")} <Arrow className="w-5 h-5" />
                </Button>
              </Link>
            </div>
            <div className={`animate-fade-in ${isRTL ? "md:order-1" : ""}`}>
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-accent/20 rounded-3xl blur-2xl scale-95" />
                <img src={heroImage} alt="Professional cleaning service illustration" className="relative rounded-3xl w-full object-cover shadow-2xl" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section className="py-20 bg-secondary/30" data-ve-id="how-section" style={veStyle("how-section")}>
        <div className="container mx-auto px-4">
          <div className="text-center mb-14">
            <h3 className="text-3xl md:text-4xl font-extrabold text-foreground mb-3" data-ve-id="how-title" style={veStyle("how-title")}>{t("how.title")}</h3>
            <p className="text-muted-foreground text-lg" data-ve-id="how-subtitle" style={veStyle("how-subtitle")}>{t("how.subtitle")}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { step: "01", title: t("how.step1.title"), desc: t("how.step1.desc"), icon: "🧹" },
              { step: "02", title: t("how.step2.title"), desc: t("how.step2.desc"), icon: "📅" },
              { step: "03", title: t("how.step3.title"), desc: t("how.step3.desc"), icon: "✨" },
            ].map((item) => (
              <div key={item.step} className="text-center group">
                <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5 text-4xl group-hover:bg-primary/20 transition-colors duration-300 group-hover:scale-110 transform">
                  {item.icon}
                </div>
                <span className="text-xs font-bold text-primary tracking-widest uppercase mb-2 block">{t("book.step")} {item.step}</span>
                <h4 className="text-xl font-bold text-foreground mb-2">{item.title}</h4>
                <p className="text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Services — Two Big Cards */}
      <section className="py-20" data-ve-id="services-section" style={veStyle("services-section")}>
        <div className="container mx-auto px-4">
          <div className="text-center mb-14">
            <h3 className="text-3xl md:text-4xl font-extrabold text-foreground mb-3" data-ve-id="services-title" style={veStyle("services-title")}>{t("services.title")}</h3>
            <p className="text-muted-foreground text-lg" data-ve-id="services-subtitle" style={veStyle("services-subtitle")}>{t("services.subtitle")}</p>
          </div>
          <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {/* Card 1 — Flexible Hourly Cleaning */}
            <Card className="group hover:shadow-xl hover:shadow-primary/10 transition-all duration-300 hover:-translate-y-2 border-border/50 overflow-hidden relative">
              <div className="h-2 bg-gradient-to-r from-primary to-primary/60" />
              {/* Decorative bottom-left leaf ornament */}
              <svg className="absolute bottom-0 left-0 w-40 h-40 pointer-events-none" viewBox="0 0 200 200" fill="none">
                <path d="M0 200 C0 170 15 130 45 110 C25 100 10 75 0 50 L0 200Z" fill="hsl(var(--primary))" opacity="0.15" />
                <path d="M0 200 C5 175 30 155 60 145 C35 130 18 105 8 85 C2 120 0 160 0 200Z" fill="hsl(var(--primary))" opacity="0.1" />
                <path d="M0 200 C10 185 35 175 55 170 C30 160 15 140 5 120 L0 200Z" fill="hsl(var(--accent))" opacity="0.12" />
                <circle cx="30" cy="170" r="6" fill="hsl(var(--accent))" opacity="0.2" />
                <circle cx="15" cy="185" r="4" fill="hsl(var(--primary))" opacity="0.18" />
                <ellipse cx="48" cy="182" rx="10" ry="5" fill="hsl(var(--primary))" opacity="0.1" transform="rotate(-20 48 182)" />
                <path d="M0 200 C8 190 20 182 38 178 C18 172 8 158 2 145 L0 200Z" fill="hsl(var(--accent))" opacity="0.08" />
              </svg>
              <CardContent className="p-8 md:p-10 relative z-10">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                    <Timer className="w-8 h-8" />
                  </div>
                  <div>
                    <h4 className="text-xl md:text-2xl font-extrabold text-foreground" data-ve-id="card1-title" style={veStyle("card1-title")}>
                      {language === "ar" ? "تنظيف مرن بالساعة" : "Flexible Hourly Cleaning"}
                    </h4>
                  </div>
                </div>
                <p className="text-muted-foreground text-base leading-relaxed mb-6" data-ve-id="card1-desc" style={veStyle("card1-desc")}>
                  {language === "ar"
                    ? "احجز بالساعة حسب احتياجك — غرفة واحدة أو المنزل بالكامل. نغطي جميع أنواع التنظيف: منازل، شقق، غرف نوم، مطابخ، وغيرها. أنت تحدد الوقت، ونحن ننجز المهمة."
                    : "Book by the hour based on your needs — one room or the entire house. We cover all types of cleaning: homes, apartments, bedrooms, kitchens, and more. You set the time, we get the job done."}
                </p>
                <div className="grid grid-cols-2 gap-4 mb-8">
                  {[
                    { icon: <Home className="w-5 h-5 text-primary" />, label: language === "ar" ? "منازل وشقق" : "Homes & Apartments" },
                    { icon: <Clock className="w-5 h-5 text-primary" />, label: language === "ar" ? "حجز بالساعة" : "Book by the Hour" },
                    { icon: <Sparkles className="w-5 h-5 text-primary" />, label: language === "ar" ? "تنظيف دقيق" : "Deep Cleaning" },
                    { icon: <Shield className="w-5 h-5 text-primary" />, label: language === "ar" ? "عمالة محترفة" : "Trusted Workers" },
                  ].map((feat, i) => (
                    <div key={i} className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                        {feat.icon}
                      </div>
                      <span className="text-sm font-medium text-foreground">{feat.label}</span>
                    </div>
                  ))}
                </div>
                <Link to="/book">
                  <Button className="rounded-full gap-2 shadow-lg shadow-primary/20 w-full md:w-auto" data-ve-id="card1-cta" style={veStyle("card1-cta")}>
                    {language === "ar" ? "احجز الآن" : "Book Now"} <Arrow className="w-4 h-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>

            {/* Card 2 — Subscription Plans */}
            <Card className="group hover:shadow-xl hover:shadow-primary/10 transition-all duration-300 hover:-translate-y-2 border-border/50 overflow-hidden relative">
              <div className="h-2 bg-gradient-to-r from-primary/60 to-primary" />
              {/* Decorative bottom-left leaf ornament */}
              <svg className="absolute bottom-0 left-0 w-40 h-40 pointer-events-none" viewBox="0 0 200 200" fill="none">
                <path d="M0 200 C0 165 20 125 50 105 C28 95 12 68 0 45 L0 200Z" fill="hsl(var(--primary))" opacity="0.15" />
                <path d="M0 200 C8 178 35 158 65 148 C38 132 20 108 10 88 C3 122 0 162 0 200Z" fill="hsl(var(--accent))" opacity="0.1" />
                <path d="M0 200 C12 188 38 178 58 173 C32 162 17 142 7 122 L0 200Z" fill="hsl(var(--primary))" opacity="0.1" />
                <circle cx="35" cy="168" r="7" fill="hsl(var(--accent))" opacity="0.18" />
                <circle cx="18" cy="182" r="4" fill="hsl(var(--primary))" opacity="0.15" />
                <ellipse cx="50" cy="185" rx="9" ry="4" fill="hsl(var(--accent))" opacity="0.1" transform="rotate(-25 50 185)" />
              </svg>
              <CardContent className="p-8 md:p-10 relative z-10">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                    <CalendarCheck className="w-8 h-8" />
                  </div>
                  <div>
                    <h4 className="text-xl md:text-2xl font-extrabold text-foreground" data-ve-id="card2-title" style={veStyle("card2-title")}>
                      {language === "ar" ? "اشتراكات شهرية" : "Monthly Subscriptions"}
                    </h4>
                  </div>
                </div>
                <p className="text-muted-foreground text-base leading-relaxed mb-6" data-ve-id="card2-desc" style={veStyle("card2-desc")}>
                  {language === "ar"
                    ? "اشترك في خطة شهرية واحصل على تنظيف منتظم دون عناء الحجز كل مرة. خطط مرنة تناسب أسرتك — أسبوعية أو نصف شهرية أو شهرية. وفّر أكثر مع الالتزام."
                    : "Subscribe to a monthly plan and enjoy regular cleaning without the hassle of booking every time. Flexible plans to fit your household — weekly, bi-weekly, or monthly. Save more with commitment."}
                </p>
                <div className="grid grid-cols-2 gap-4 mb-8">
                  {[
                    { icon: <RefreshCw className="w-5 h-5 text-primary" />, label: language === "ar" ? "تنظيف دوري" : "Recurring Cleans" },
                    { icon: <CalendarCheck className="w-5 h-5 text-primary" />, label: language === "ar" ? "خطط مرنة" : "Flexible Plans" },
                    { icon: <Sparkles className="w-5 h-5 text-primary" />, label: language === "ar" ? "أسعار مخفضة" : "Discounted Rates" },
                    { icon: <Shield className="w-5 h-5 text-primary" />, label: language === "ar" ? "أولوية الحجز" : "Priority Booking" },
                  ].map((feat, i) => (
                    <div key={i} className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                        {feat.icon}
                      </div>
                      <span className="text-sm font-medium text-foreground">{feat.label}</span>
                    </div>
                  ))}
                </div>
                <a href="https://wa.me/96551502510" target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" className="rounded-full gap-2 w-full md:w-auto border-primary/30 hover:bg-primary/5">
                    <MessageCircle className="w-4 h-4" />
                    {language === "ar" ? "تواصل معنا" : "Contact Us"}
                  </Button>
                </a>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Team Section - Dynamic from DB */}
      <section className="py-16 bg-secondary/30" data-ve-id="team-section" style={veStyle("team-section")}>
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-2 gap-10 items-center max-w-5xl mx-auto">
            <div className={isRTL ? "md:order-2" : ""}>
              <img src={cleanHomeImage} alt="Clean home illustration" className="rounded-3xl w-full shadow-lg" />
            </div>
            <div className={isRTL ? "md:order-1" : ""}>
              <h3 className="text-3xl font-extrabold text-foreground mb-4" data-ve-id="team-title" style={veStyle("team-title")}>{t("team.title")}</h3>
              <p className="text-muted-foreground mb-8 text-lg" data-ve-id="team-subtitle" style={veStyle("team-subtitle")}>{t("team.subtitle")}</p>
              <div className="grid grid-cols-2 gap-4">
                {cleaners.map((person: any) => (
                  <div key={person.id} className="flex items-center gap-3 group">
                    {person.photo_url ? (
                      <img
                        src={person.photo_url}
                        alt={person.name}
                        className="w-16 h-16 rounded-2xl object-cover group-hover:scale-105 transition-transform duration-300 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300 flex-shrink-0">
                        {person.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="font-bold text-foreground text-sm truncate">{person.name}</h4>
                      <p className="text-xs text-muted-foreground truncate">{person.specialty || (language === "ar" ? "تنظيف عام" : "General Cleaning")}</p>
                    </div>
                  </div>
                ))}
                {cleaners.length === 0 && (
                  <p className="text-muted-foreground">Loading team...</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="py-16" data-ve-id="contact-section" style={veStyle("contact-section")}>
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto grid sm:grid-cols-3 gap-8 text-center">
            <a href="https://maps.app.goo.gl/wfQC4MwyPeeGjFKB7" target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <MapPin className="w-6 h-6 text-primary" />
              </div>
              <h4 className="font-bold text-foreground">{t("contact.location")}</h4>
              <p className="text-sm text-muted-foreground">{t("contact.location.value")}</p>
            </a>
            <a href="tel:+96551502510" className="flex flex-col items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Phone className="w-6 h-6 text-primary" />
              </div>
              <h4 className="font-bold text-foreground">{t("contact.phone")}</h4>
              <p className="text-sm text-muted-foreground">+965 5150 2510</p>
            </a>
            <a href="https://wa.me/96551502510" target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <MessageCircle className="w-6 h-6 text-primary" />
              </div>
              <h4 className="font-bold text-foreground">{t("contact.whatsapp")}</h4>
              <p className="text-sm text-muted-foreground">{t("contact.whatsapp.value")}</p>
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-foreground text-background py-12" data-ve-id="footer-section" style={veStyle("footer-section")}>
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-3">
              <img src={logoImage} alt="House Care" className="h-16 w-auto object-contain brightness-0 invert dark:brightness-100 dark:invert-0" />
            </div>
            <div className="flex items-center gap-2 text-sm opacity-70">
              <Clock className="w-4 h-4" />
              <span>{t("footer.hours")}</span>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-background/10 text-center text-sm opacity-50">
            {t("footer.rights")}
          </div>
          {!isHidden("powered-by-footer") && (
            <p className="mt-4 text-center text-xs opacity-30" data-ve-id="powered-by-footer" data-ve-type="text" style={veStyle("powered-by-footer")}>
              {ve("powered-by-footer", language === "ar" ? "بواسطة @JustBook" : "Powered By @JustBook")}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
};

export default Index;
