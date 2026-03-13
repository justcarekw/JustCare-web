import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  TrendingUp,
  CalendarCheck,
  Users,
  Star,
  
  Award,
  BarChart3,
  PieChart as PieChartIcon,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";

interface AdminOverviewProps {
  bookings: any[];
  services: any[];
  cleaners: any[];
  reviews: any[];
  bookingSources: any[];
  onlineSourceColor: string;
  directVisitsCount?: number;
}

const CHART_COLORS = [
  "hsl(168, 38%, 53%)",
  "hsl(40, 85%, 55%)",
  "hsl(262, 52%, 47%)",
  "hsl(0, 72%, 51%)",
  "hsl(200, 70%, 50%)",
  "hsl(330, 65%, 50%)",
  "hsl(120, 40%, 45%)",
  "hsl(30, 80%, 55%)",
];

export default function AdminOverview({
  bookings,
  services,
  cleaners,
  reviews,
  bookingSources,
  onlineSourceColor,
  directVisitsCount,
}: AdminOverviewProps) {
  const { language } = useLanguage();
  const currency = language === "ar" ? "د.ك" : "KWD";
  const [revenueFilter, setRevenueFilter] = useState("all");
  const [bookingFilter, setBookingFilter] = useState("all");

  const allSourceNames = useMemo(() => {
    const names = new Set<string>();
    names.add("online");
    bookingSources.forEach((s: any) => names.add(s.name));
    bookings.forEach((b: any) => { if (b.booking_source) names.add(b.booking_source); });
    return Array.from(names);
  }, [bookings, bookingSources]);

  const getSourceColor = (name: string) => {
    if (name === "online") return onlineSourceColor;
    const src = bookingSources.find((s: any) => s.name === name);
    return src?.color || "#6B7280";
  };

  // Revenue calculations
  const completedBookings = useMemo(() => bookings.filter((b: any) => b.status === "completed"), [bookings]);

  const totalRevenue = useMemo(() => {
    const filtered = revenueFilter === "all" ? completedBookings : completedBookings.filter((b: any) => b.booking_source === revenueFilter);
    return filtered.reduce((sum: number, b: any) => sum + Number(b.price || 0), 0);
  }, [completedBookings, revenueFilter]);

  const totalBookingsCount = useMemo(() => {
    const filtered = bookingFilter === "all" ? bookings : bookings.filter((b: any) => b.booking_source === bookingFilter);
    return filtered.length;
  }, [bookings, bookingFilter]);

  // Average rating
  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return reviews.reduce((sum: number, r: any) => sum + r.rating, 0) / reviews.length;
  }, [reviews]);

  // Status breakdown for pie chart
  const statusData = useMemo(() => {
    const counts: Record<string, number> = {};
    bookings.forEach((b: any) => { counts[b.status] = (counts[b.status] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [bookings]);

  const STATUS_COLORS: Record<string, string> = {
    pending: "hsl(40, 85%, 55%)",
    confirmed: "hsl(168, 38%, 53%)",
    completed: "hsl(200, 70%, 50%)",
    cancelled: "hsl(0, 72%, 51%)",
  };

  // Revenue by source for pie chart
  const revenueBySource = useMemo(() => {
    const map: Record<string, number> = {};
    completedBookings.forEach((b: any) => {
      const src = b.booking_source || "online";
      map[src] = (map[src] || 0) + Number(b.price || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [completedBookings]);

  // Top workers by jobs
  const workerStats = useMemo(() => {
    const map: Record<string, { name: string; jobs: number; revenue: number; photo_url?: string }> = {};
    completedBookings.forEach((b: any) => {
      if (b.cleaner_id) {
        if (!map[b.cleaner_id]) {
          const c = cleaners.find((cl: any) => cl.id === b.cleaner_id);
          map[b.cleaner_id] = { name: c?.name || "Unknown", jobs: 0, revenue: 0, photo_url: c?.photo_url };
        }
        map[b.cleaner_id].jobs++;
        map[b.cleaner_id].revenue += Number(b.price || 0);
      }
    });
    return Object.values(map).sort((a, b) => b.jobs - a.jobs);
  }, [completedBookings, cleaners]);

  // Worker ratings
  const workerRatings = useMemo(() => {
    const map: Record<string, { name: string; total: number; count: number }> = {};
    reviews.forEach((r: any) => {
      if (r.cleaner_id) {
        if (!map[r.cleaner_id]) map[r.cleaner_id] = { name: r.cleaner_name, total: 0, count: 0 };
        map[r.cleaner_id].total += r.rating;
        map[r.cleaner_id].count++;
      }
    });
    return Object.values(map)
      .map((w) => ({ ...w, avg: w.total / w.count }))
      .sort((a, b) => b.avg - a.avg);
  }, [reviews]);

  // Monthly revenue trend (last 6 months)
  const monthlyRevenue = useMemo(() => {
    const months: Record<string, number> = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months[key] = 0;
    }
    completedBookings.forEach((b: any) => {
      const key = b.booking_date?.substring(0, 7);
      if (key && months[key] !== undefined) {
        months[key] += Number(b.price || 0);
      }
    });
    return Object.entries(months).map(([month, revenue]) => ({
      month: new Date(month + "-01").toLocaleDateString("en", { month: "short", year: "2-digit" }),
      revenue,
    }));
  }, [completedBookings]);

  // Top services by bookings
  const serviceStats = useMemo(() => {
    const map: Record<string, { name: string; count: number; revenue: number }> = {};
    completedBookings.forEach((b: any) => {
      const svc = services.find((s: any) => s.id === b.service_id);
      const name = svc?.name || b.services?.name || "Unknown";
      if (!map[b.service_id]) map[b.service_id] = { name, count: 0, revenue: 0 };
      map[b.service_id].count++;
      map[b.service_id].revenue += Number(b.price || 0);
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [completedBookings, services]);

  // Bookings by source for bar chart (Direct shows visits count)
  const bookingsBySource = useMemo(() => {
    const map: Record<string, number> = {};
    bookings.forEach((b: any) => {
      const src = b.booking_source || "online";
      map[src] = (map[src] || 0) + 1;
    });
    // Override Direct with visits count
    if (directVisitsCount != null && map["Direct"] != null) {
      map["Direct"] = directVisitsCount;
    }
    return Object.entries(map).map(([name, count]) => ({ name, count, fill: getSourceColor(name) }));
  }, [bookings, bookingSources, onlineSourceColor, directVisitsCount]);

  const SourceFilter = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-7 w-28 rounded-full text-xs border-border">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All</SelectItem>
        {allSourceNames.map((s) => (
          <SelectItem key={s} value={s}>{s}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-card border border-border rounded-lg p-2.5 shadow-lg text-sm">
        <p className="font-semibold text-foreground">{label}</p>
        {payload.map((p: any, i: number) => (
          <p key={i} style={{ color: p.color }} className="text-xs">
            {p.name}: {typeof p.value === "number" && p.name?.toLowerCase().includes("revenue") ? `${currency} ${p.value.toFixed(3)}` : p.value}
          </p>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-foreground">Overview</h2>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Revenue */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full -translate-y-6 translate-x-6" />
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Revenue</span>
              <SourceFilter value={revenueFilter} onChange={setRevenueFilter} />
            </div>
            <div className="flex items-end gap-2 mt-2">
              <TrendingUp className="w-8 h-8 text-primary opacity-80" />
              <span className="font-display text-3xl font-extrabold text-foreground leading-none">
                {totalRevenue.toFixed(3)}
              </span>
              <span className="text-sm font-bold text-emerald-500 mb-0.5">{currency}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">{currency} · Completed only</p>
          </CardContent>
        </Card>

        {/* Total Bookings */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-accent/10 rounded-full -translate-y-6 translate-x-6" />
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Bookings</span>
              <SourceFilter value={bookingFilter} onChange={setBookingFilter} />
            </div>
            <div className="flex items-end gap-2 mt-2">
              <CalendarCheck className="w-8 h-8 text-accent opacity-80" />
              <span className="font-display text-3xl font-extrabold text-foreground leading-none">
                {bookingFilter === "Direct" && directVisitsCount != null ? directVisitsCount : totalBookingsCount}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {bookingFilter === "Direct" && directVisitsCount != null
                ? (language === "ar" ? `${directVisitsCount} زيارة` : `${directVisitsCount} visits`)
                : `${completedBookings.length} completed`}
            </p>
          </CardContent>
        </Card>

        {/* Active Workers */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full -translate-y-6 translate-x-6" />
          <CardContent className="p-5">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Workers</span>
            <div className="flex items-end gap-2 mt-2">
              <Users className="w-8 h-8 text-primary opacity-80" />
              <span className="font-display text-3xl font-extrabold text-foreground leading-none">
                {cleaners.filter((c: any) => c.is_active).length}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">{cleaners.length} total · {cleaners.filter((c: any) => !c.is_active).length} inactive</p>
          </CardContent>
        </Card>

        {/* Average Rating */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-accent/10 rounded-full -translate-y-6 translate-x-6" />
          <CardContent className="p-5">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Avg Rating</span>
            <div className="flex items-end gap-2 mt-2">
              <Star className="w-8 h-8 text-accent fill-accent opacity-80" />
              <span className="font-display text-3xl font-extrabold text-foreground leading-none">
                {avgRating > 0 ? avgRating.toFixed(1) : "—"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">{reviews.length} review{reviews.length !== 1 ? "s" : ""}</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 1: Revenue Trend + Booking Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Revenue Trend - Area Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <CardTitle className="text-base">Revenue Trend</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyRevenue} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(168, 38%, 53%)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="hsl(168, 38%, 53%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(150,12%,88%)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(170,10%,45%)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="hsl(170,10%,45%)" />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name={`Revenue (${currency})`}
                    stroke="hsl(168, 38%, 53%)"
                    strokeWidth={2.5}
                    fill="url(#revGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Booking Status Pie */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-accent" />
              <CardTitle className="text-base">Booking Status</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    stroke="none"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={index} fill={STATUS_COLORS[entry.name] || CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-2 justify-center mt-1">
              {statusData.map((s, i) => (
                <div key={s.name} className="flex items-center gap-1.5 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.name] || CHART_COLORS[i] }} />
                  <span className="text-muted-foreground capitalize">{s.name}</span>
                  <span className="font-semibold text-foreground">{s.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Revenue by Source + Bookings by Source */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Revenue by Source Pie */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <CardTitle className="text-base">Revenue by Source</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={revenueBySource}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    stroke="none"
                  >
                    {revenueBySource.map((entry, index) => (
                      <Cell key={index} fill={getSourceColor(entry.name)} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${currency} ${v.toFixed(3)}`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-2 justify-center">
              {revenueBySource.map((s) => (
                <div key={s.name} className="flex items-center gap-1.5 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: getSourceColor(s.name) }} />
                  <span className="text-muted-foreground capitalize">{s.name}</span>
                  <span className="font-semibold text-foreground">{currency} {s.value.toFixed(3)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Bookings by Source Bar */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-accent" />
              <CardTitle className="text-base">Bookings by Source</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bookingsBySource} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(150,12%,88%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(170,10%,45%)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="hsl(170,10%,45%)" />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Bookings" radius={[6, 6, 0, 0]}>
                    {bookingsBySource.map((entry, index) => (
                      <Cell key={index} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Top Workers + Top Services + Worker Ratings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Workers by Jobs */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-primary" />
              <CardTitle className="text-base">Top Workers</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {workerStats.length === 0 && <p className="text-sm text-muted-foreground">No data yet</p>}
            {workerStats.slice(0, 5).map((w, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="relative">
                  {w.photo_url ? (
                    <img src={w.photo_url} alt={w.name} className="w-10 h-10 rounded-full object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-display font-bold text-xs">
                      {w.name.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  {i < 3 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-[10px] font-bold">
                      {i + 1}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{w.name}</p>
                  <p className="text-xs text-muted-foreground">{w.jobs} jobs · {currency} {w.revenue.toFixed(3)}</p>
                </div>
                <div className="text-right">
                  <div className="w-full bg-secondary rounded-full h-1.5 w-16">
                    <div
                      className="bg-primary h-1.5 rounded-full"
                      style={{ width: `${Math.min((w.jobs / (workerStats[0]?.jobs || 1)) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Top Services */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" />
              <CardTitle className="text-base">Top Services</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {serviceStats.length === 0 && <p className="text-sm text-muted-foreground">No data yet</p>}
            {serviceStats.slice(0, 5).map((s, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-display font-bold text-[10px]">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{s.name}</p>
                    <p className="text-xs text-muted-foreground">{s.count} bookings</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs font-mono">
                  {currency} {s.revenue.toFixed(3)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Worker Ratings */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-accent fill-accent" />
              <CardTitle className="text-base">Worker Ratings</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {workerRatings.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet</p>}
            {workerRatings.slice(0, 5).map((w, i) => (
              <div key={i} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">{w.name}</p>
                  <p className="text-xs text-muted-foreground">{w.count} review{w.count !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-accent text-accent" />
                  <span className="font-display font-bold text-foreground text-sm">{w.avg.toFixed(1)}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
