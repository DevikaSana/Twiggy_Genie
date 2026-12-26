import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRain,
  Flame,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import {
  CITIES,
  CUISINES,
  http,
  Order,
  Restaurant,
  SuggestionsResponse,
  useAuth,
} from "../api";
import { CuisineBanner } from "../components/CuisineBanner";
import { HERO_BACKDROPS } from "../lib/foodMedia";

export default function Home() {
  const token = useAuth((s) => s.token);
  if (!token) return <Landing />;
  return <Dashboard />;
}

function HeroSearch({
  onSubmit,
  dark = true,
}: {
  onSubmit: (q: string) => void;
  dark?: boolean;
}) {
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(q.trim());
      }}
      className={`flex w-full max-w-2xl items-center gap-2 rounded-2xl p-2 shadow-2xl ${
        dark
          ? "border border-white/20 bg-black/55 backdrop-blur-md"
          : "border border-stone-200 bg-white"
      }`}
    >
      <Search size={20} className={`ml-3 shrink-0 ${dark ? "text-mango" : "text-stone-400"}`} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search biryani, dosa, spicy paneer, or ask Genie…"
        aria-label="Search restaurants or dishes"
        className={`w-full bg-transparent px-2 py-2.5 text-sm outline-none sm:text-base ${
          dark ? "text-white placeholder:text-white/60" : "text-stone-900 placeholder:text-stone-400"
        }`}
      />
      <button type="submit" className="btn shrink-0 px-5 py-2.5 text-sm sm:text-base">
        Explore
      </button>
    </form>
  );
}

function ContentRow({
  title,
  subtitle,
  icon,
  restaurants,
  loading,
  viewAllTo,
  accent,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  restaurants: Restaurant[];
  loading?: boolean;
  viewAllTo?: string;
  accent?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(300, el.clientWidth * 0.78), behavior: "smooth" });
  };

  if (!loading && restaurants.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3 px-4 sm:px-6 lg:px-12">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl text-white sm:text-2xl">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          {subtitle && (
            <p className="mt-0.5 truncate text-xs text-white/60 sm:text-sm">{subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {viewAllTo && (
            <Link
              to={viewAllTo}
              className="text-xs font-semibold text-mango transition hover:underline sm:text-sm"
            >
              See all
            </Link>
          )}
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scroll(-1)}
              aria-label={`Scroll ${title} left`}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:border-mango hover:bg-mango hover:text-plum"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              aria-label={`Scroll ${title} right`}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:border-mango hover:bg-mango hover:text-plum"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:px-6 lg:px-12"
      >
        {loading
          ? [1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-60 w-64 shrink-0 animate-pulse rounded-2xl bg-white/10 sm:w-72"
              />
            ))
          : restaurants.map((r) => {
              const topDish = r.dishes?.[0];
              return (
                <Link
                  key={r.id}
                  to={`/restaurants/${r.id}`}
                  className="group relative flex w-64 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#211221] shadow-lg transition duration-300 hover:-translate-y-1 hover:border-mango/50 hover:shadow-mango/15 sm:w-72"
                >
                  <CuisineBanner
                    cuisine={r.cuisine}
                    dishName={topDish?.name}
                    className="h-40"
                  >
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        accent ?? "bg-mango text-plum"
                      }`}
                    >
                      {r.cuisine}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-xs font-bold text-white backdrop-blur-xs">
                      <Star size={11} className="fill-mango text-mango" />
                      {r.rating}
                    </span>
                  </CuisineBanner>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <h3 className="truncate font-display text-base font-extrabold text-white group-hover:text-mango transition">
                        {r.name}
                      </h3>
                      {topDish ? (
                        <p className="mt-1 truncate text-xs text-white/70">
                          {topDish.name}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-white/50">{r.open_hours}</p>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-semibold text-white/80">
                      <span className="text-mango">
                        {topDish ? `From ₹${topDish.price}` : r.open_hours ?? "Open"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} className="text-white/50" />
                        {topDish?.eta_minutes != null ? `${topDish.eta_minutes} min` : r.open_hours ?? "Live"}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
      </div>
    </section>
  );
}

function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-obsidian text-white">
      {/* Transparent Overlay Header */}
      <header className="absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-10">
          <Link to="/" className="flex items-center gap-2.5 font-display text-2xl font-extrabold">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-mango text-plum shadow-lg shadow-mango/25">
              <Sparkles size={18} />
            </span>
            <span>
              twiggy <span className="text-mango">genie</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-white/90 transition hover:bg-white/10"
            >
              Sign in
            </Link>
            <Link to="/register" className="btn px-5 py-2 text-sm">
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Cinematic Full-Width Hero */}
      <section className="relative flex min-h-[86vh] items-center overflow-hidden">
        <img
          src={HERO_BACKDROPS[0]}
          alt="A rich spread of authentic Indian curries and freshly cooked breads"
          className="absolute inset-0 h-full w-full object-cover scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/80 to-obsidian/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-transparent to-black/50" />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-16 pt-28 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-3xl space-y-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-mango/40 bg-mango/15 px-3.5 py-1.5 text-xs font-bold text-mango backdrop-blur-sm">
              <Sparkles size={13} /> AI Food Ordering • Authenticated MCP Server
            </span>
            <h1 className="text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">
              Great food. <span className="text-mango">Zero guesswork.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
              Discover safe, freshly prepared meals across 120 restaurants and 3,000 dishes in{" "}
              {CITIES.length} Indian cities. Order with Twiggy Genie in English, Hinglish, or voice —
              or connect any MCP-powered AI assistant.
            </p>

            <HeroSearch
              onSubmit={() => {
                navigate("/register");
              }}
            />

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/register" className="btn px-7 py-3.5 text-base shadow-lg shadow-mango/25">
                Start ordering <ArrowRight size={18} />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 text-base font-semibold backdrop-blur-sm transition hover:bg-white/20"
              >
                Sign in
              </Link>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2 text-xs font-medium text-white/75">
              <span className="rounded-full bg-white/10 px-3 py-1 backdrop-blur-xs">Allergen & diet enforced</span>
              <span className="rounded-full bg-white/10 px-3 py-1 backdrop-blur-xs">Server-verified ₹ totals</span>
              <span className="rounded-full bg-white/10 px-3 py-1 backdrop-blur-xs">Explicit order confirmation</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Horizontal Cuisine Collection Carousel */}
      <section className="mx-auto max-w-[1440px] space-y-4 px-4 py-12 sm:px-6 lg:px-12">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl sm:text-3xl">Explore Signature Collections</h2>
            <p className="mt-1 text-sm text-white/60">
              Sign in to browse live menus filtered strictly to your city, diet, and allergens.
            </p>
          </div>
          <Link to="/register" className="text-sm font-semibold text-mango hover:underline">
            Join free →
          </Link>
        </div>
        <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
          {CUISINES.map((c) => (
            <Link
              key={c}
              to="/register"
              className="group relative w-60 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-cinema transition duration-300 hover:-translate-y-1 hover:border-mango/50 sm:w-68"
            >
              <CuisineBanner cuisine={c} className="h-44">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-mango">
                    Collection
                  </span>
                  <p className="font-display text-xl font-extrabold text-white">{c}</p>
                </div>
              </CuisineBanner>
            </Link>
          ))}
        </div>
      </section>

      {/* Capabilities Showcase */}
      <section className="mx-auto grid max-w-7xl gap-4 px-4 pb-20 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-10">
        {[
          [ShieldCheck, "Strict Guardrails", "Allergen, missing-data, Jain/veg, ₹2,000 reconfirmation, and prompt-injection defense."],
          [Sparkles, "8 Real MCP Tools", "Authenticated Streamable HTTP `/mcp` endpoint with per-user isolation and atomic safety."],
          [Mic, "Voice & Hinglish", "Order effortlessly with live streaming, Speech-to-Text, TTS, and Hinglish understanding."],
          [Users, "Group Ordering", "Share an invite code, add dishes per friend, preview once, and confirm together."],
        ].map(([Icon, title, desc]) => {
          const Comp = Icon as typeof ShieldCheck;
          return (
            <div
              key={title as string}
              className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xs transition hover:border-mango/40 hover:bg-white/[0.08]"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-mango text-plum">
                <Comp size={20} />
              </div>
              <h3 className="text-lg text-white">{title as string}</h3>
              <p className="text-sm leading-relaxed text-white/65">{desc as string}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function Dashboard() {
  const navigate = useNavigate();

  const sug = useQuery({
    queryKey: ["suggestions"],
    queryFn: async () => (await http.get<SuggestionsResponse>("/suggestions")).data,
  });

  const orders = useQuery({
    queryKey: ["orders"],
    queryFn: async () => (await http.get<Order[]>("/orders")).data,
  });

  // Single broad query powers multiple curated real-data rows (zero fabricated data!)
  const catalogQuery = useQuery({
    queryKey: ["home-catalog"],
    staleTime: 30_000,
    queryFn: async () =>
      (await http.get<Restaurant[]>("/restaurants", { params: { limit: 30, sort_by: "rating" } }))
        .data,
  });

  const quickQuery = useQuery({
    queryKey: ["home-quick"],
    staleTime: 30_000,
    queryFn: async () =>
      (await http.get<Restaurant[]>("/restaurants", { params: { limit: 12, sort_by: "eta" } }))
        .data,
  });

  const budgetQuery = useQuery({
    queryKey: ["home-budget"],
    staleTime: 30_000,
    queryFn: async () =>
      (
        await http.get<Restaurant[]>("/restaurants", {
          params: { max_price: 260, sort_by: "price", limit: 12 },
        })
      ).data,
  });

  const all = catalogQuery.data ?? [];
  const activeOrders = (orders.data ?? []).filter(
    (o) => !["DELIVERED", "CANCELLED"].includes(o.status)
  );

  const trending = all.slice(0, 10);
  const popular = [...all].sort((a, b) => b.rating - a.rating).slice(2, 14);
  const northIndian = all.filter((r) => r.cuisine === "North Indian");
  const southIndian = all.filter((r) => r.cuisine === "South Indian");
  const biryani = all.filter((r) => r.cuisine === "Biryani");
  const streetAndQuick = quickQuery.data ?? [];
  const budgetFriendly = budgetQuery.data ?? [];

  const heroSlide = sug.data?.meal_period === "Breakfast"
    ? HERO_BACKDROPS[2]
    : sug.data?.meal_period === "Lunch"
    ? HERO_BACKDROPS[1]
    : HERO_BACKDROPS[0];

  return (
    <div className="min-h-screen bg-obsidian pb-16 text-white">
      {/* Cinematic Full-Width Hero */}
      <section className="relative flex min-h-[430px] items-end overflow-hidden sm:min-h-[480px]">
        <img
          src={heroSlide}
          alt="Freshly prepared Indian food spread"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/80 to-obsidian/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/30 to-black/40" />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] space-y-5 px-4 pb-10 pt-16 sm:px-6 lg:px-12">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mango/40 bg-mango/15 px-3 py-1 text-xs font-bold text-mango backdrop-blur-xs">
            <Sparkles size={13} />
            {sug.data
              ? `${sug.data.meal_period} in ${sug.data.city} • ${sug.data.local_time_ist}`
              : "Twiggy Genie • Live Safe Menus"}
          </span>
          <h1 className="max-w-2xl text-4xl leading-[1.04] sm:text-5xl lg:text-6xl">
            What are you <span className="text-mango">craving</span> tonight?
          </h1>
          <p className="max-w-xl text-sm text-white/80 sm:text-base">
            Every restaurant and dish below is filtered live to your city, diet, listed allergens,
            and budget.
          </p>

          <HeroSearch
            onSubmit={(q) => {
              navigate(q ? `/restaurants?query=${encodeURIComponent(q)}` : "/restaurants");
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/genie" className="btn px-5 py-2.5">
              <Sparkles size={16} /> Order with Genie AI
            </Link>
            <Link
              to="/restaurants"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold backdrop-blur-xs transition hover:bg-white/20"
            >
              <Store size={16} /> Browse all menus
            </Link>
          </div>
        </div>
      </section>

      {/* Active Order Floating Banner */}
      {activeOrders.length > 0 && (
        <div className="mx-auto max-w-[1440px] px-4 pt-2 sm:px-6 lg:px-12">
          <Link
            to={`/orders/${activeOrders[0].order_id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/60 px-5 py-3.5 backdrop-blur-sm transition hover:border-emerald-300/60"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Live order • {activeOrders[0].status.replace(/_/g, " ")}
              </p>
              <p className="font-semibold text-white">
                {activeOrders[0].restaurant_name ?? "Twiggy Order"} — ₹{activeOrders[0].total}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-mango">
              Track live <ArrowRight size={16} />
            </span>
          </Link>
        </div>
      )}

      {/* Quick Cuisine Pills */}
      <div className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6 lg:px-12">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {CUISINES.map((c) => (
            <Link
              key={c}
              to={`/restaurants?cuisine=${encodeURIComponent(c)}`}
              className="shrink-0 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/90 transition hover:border-mango hover:bg-mango hover:text-plum sm:text-sm"
            >
              {c}
            </Link>
          ))}
        </div>
      </div>

      {/* Horizontal Discovery Rows (100% real backend data) */}
      <div className="mt-8 space-y-10">
        <ContentRow
          title="Recommended For You"
          subtitle={
            sug.data
              ? `${sug.data.reason}${sug.data.weather_note ? ` • ${sug.data.weather_note}` : ""}`
              : "Time- and weather-aware picks in your city"
          }
          icon={
            sug.data?.weather_available ? (
              <CloudRain size={20} className="text-mango" />
            ) : (
              <Sparkles size={20} className="text-mango" />
            )
          }
          restaurants={sug.data?.suggestions ?? []}
          loading={sug.isLoading}
          viewAllTo="/restaurants"
        />

        <ContentRow
          title="Trending Near You"
          subtitle="Highest-rated open kitchens delivering right now"
          icon={<Flame size={20} className="text-orange-400" />}
          restaurants={trending}
          loading={catalogQuery.isLoading}
          viewAllTo="/restaurants"
        />

        <ContentRow
          title="Biryani Collection"
          subtitle="Aromatic dum biryanis matched to your safety profile"
          restaurants={biryani}
          loading={catalogQuery.isLoading}
          viewAllTo="/restaurants?cuisine=Biryani"
          accent="bg-amber-400 text-stone-950"
        />

        <ContentRow
          title="Quick Bites"
          subtitle="Fastest estimated delivery times near you"
          icon={<Zap size={20} className="text-mango" />}
          restaurants={streetAndQuick}
          loading={quickQuery.isLoading}
          viewAllTo="/restaurants?max_eta=30"
          accent="bg-emerald-400 text-emerald-950"
        />

        <ContentRow
          title="South Indian Specials"
          subtitle="Crisp dosas, idlis, vadas, and coastal classics"
          restaurants={southIndian}
          loading={catalogQuery.isLoading}
          viewAllTo="/restaurants?cuisine=South%20Indian"
          accent="bg-teal-300 text-teal-950"
        />

        <ContentRow
          title="Indian Favourites"
          subtitle="Rich North Indian curries, dals, and fresh tandoor breads"
          restaurants={northIndian}
          loading={catalogQuery.isLoading}
          viewAllTo="/restaurants?cuisine=North%20Indian"
          accent="bg-orange-400 text-stone-950"
        />

        <ContentRow
          title="Budget-Friendly Meals"
          subtitle="Great-value safe dishes under ₹260"
          icon={<Wallet size={20} className="text-emerald-400" />}
          restaurants={budgetFriendly}
          loading={budgetQuery.isLoading}
          viewAllTo="/restaurants?max_price=260"
          accent="bg-lime-300 text-stone-950"
        />

        <ContentRow
          title="Popular Restaurants"
          subtitle="Community-loved kitchens across your city"
          icon={<Star size={20} className="fill-mango text-mango" />}
          restaurants={popular}
          loading={catalogQuery.isLoading}
          viewAllTo="/restaurants"
        />
      </div>
    </div>
  );
}
