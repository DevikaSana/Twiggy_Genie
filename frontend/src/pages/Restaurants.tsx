import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  Plus,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { CUISINES, Dish, http, MenuResponse, Restaurant, setQty } from "../api";
import { CuisineBanner, FoodImage } from "../components/CuisineBanner";

function DishBadgeRow({ d }: { d: Dish }) {
  const isVeg = d.veg_type === "veg";
  const isEgg = d.veg_type === "egg";
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      {d.veg_type && (
        <span
          className={`rounded-full px-2 py-0.5 ${
            isVeg
              ? "bg-emerald-50 text-emerald-700"
              : isEgg
              ? "bg-amber-50 text-amber-800"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {isVeg ? "VEG" : isEgg ? "EGG" : "NON-VEG"}
        </span>
      )}
      {d.jain_friendly && (
        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-teal-700">Jain</span>
      )}
      {d.spice_level >= 3 && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 text-orange-700">
          <Flame size={11} /> Spice {d.spice_level}/5
        </span>
      )}
      {d.allergen_data_known === false && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-2 py-0.5 text-red-700">
          <AlertTriangle size={11} /> Allergen info missing
        </span>
      )}
    </div>
  );
}

export function DishRow({ d, cuisine, disabled }: { d: Dish; cuisine?: string; disabled?: boolean }) {
  const dishId = d.id ?? d.dish_id!;
  return (
    <div className="flex items-start justify-between gap-3 border-t border-stone-100 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <FoodImage
          dishName={d.name}
          cuisine={cuisine}
          className="mt-0.5 h-16 w-16 rounded-xl shadow-2xs"
        />
        <div className="min-w-0">
          <p className="font-semibold text-stone-900">{d.name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
            <span className="font-semibold text-stone-800">₹{d.price}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} />
              {d.eta_minutes ? `${d.eta_minutes} min ETA` : `${d.prep_minutes} min prep`}
            </span>
            {d.rating != null && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-0.5">
                  <Star size={11} className="fill-mango text-mango" /> {d.rating}
                </span>
              </>
            )}
          </p>
          <DishBadgeRow d={d} />
          {d.allergens != null && (
            <p className="mt-1 text-[11px] text-stone-400">
              Listed allergens: {d.allergens.length ? d.allergens.join(", ") : "none"}
            </p>
          )}
          {d.allergen_warning && (
            <p className="mt-1 text-[11px] font-medium text-red-700">{d.allergen_warning}</p>
          )}
        </div>
      </div>
      <button
        className="btn shrink-0 px-3 py-2"
        disabled={disabled}
        aria-label={`Add ${d.name}`}
        onClick={() => setQty(dishId, 1, d.name)}
      >
        <Plus size={15} /> Add
      </button>
    </div>
  );
}

export default function Restaurants() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("query") ?? "");
  const [cuisine, setCuisine] = useState(searchParams.get("cuisine") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("max_price") ?? "");
  const [maxEta, setMaxEta] = useState(searchParams.get("max_eta") ?? "");
  const [minSpice, setMinSpice] = useState(searchParams.get("min_spice") ?? "");
  const [includeClosed, setIncludeClosed] = useState(false);

  const params: Record<string, string | number | boolean> = { limit: 30 };
  if (query.trim()) params.query = query.trim();
  if (cuisine) params.cuisine = cuisine;
  if (maxPrice) params.max_price = maxPrice;
  if (maxEta) params.max_eta = maxEta;
  if (minSpice) params.min_spice = minSpice;
  if (includeClosed) params.include_closed = true;

  const list = useQuery({
    queryKey: ["restaurants", params],
    queryFn: async () => (await http.get<Restaurant[]>("/restaurants", { params })).data,
  });

  function apply(e: React.FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams();
    if (query.trim()) next.set("query", query.trim());
    if (cuisine) next.set("cuisine", cuisine);
    if (maxPrice) next.set("max_price", maxPrice);
    if (maxEta) next.set("max_eta", maxEta);
    if (minSpice) next.set("min_spice", minSpice);
    setSearchParams(next);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl">Discover restaurants</h1>
          <p className="text-sm text-stone-500">
            Automatically filtered to your city, diet, listed allergens, and budget.
          </p>
        </div>
        <Link to="/genie" className="btn-plum">
          Ask Genie instead
        </Link>
      </div>

      <form onSubmit={apply} className="panel grid gap-3 sm:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search size={16} className="pointer-events-none absolute left-3 top-3 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search dish or restaurant"
            placeholder="Search dish, restaurant, Hinglish…"
            className="field pl-9"
          />
        </div>
        <input
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          type="number"
          min="1"
          aria-label="Maximum price"
          placeholder="Max ₹"
          className="field"
        />
        <input
          value={maxEta}
          onChange={(e) => setMaxEta(e.target.value)}
          type="number"
          min="5"
          aria-label="Maximum ETA"
          placeholder="Max min"
          className="field"
        />
        <select
          value={minSpice}
          onChange={(e) => setMinSpice(e.target.value)}
          aria-label="Spice level"
          className="field"
        >
          <option value="">Any spice</option>
          <option value="2">Medium (2+)</option>
          <option value="3">Spicy (3+)</option>
          <option value="4">Extra spicy (4+)</option>
        </select>
        <button className="btn">Filter</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCuisine("")}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              !cuisine ? "bg-plum text-white" : "border border-stone-200 bg-white text-stone-600"
            }`}
          >
            All cuisines
          </button>
          {CUISINES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCuisine(c === cuisine ? "" : c)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                cuisine === c ? "bg-plum text-white" : "border border-stone-200 bg-white text-stone-600 hover:border-mango"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-600">
          <input
            type="checkbox"
            checked={includeClosed}
            onChange={(e) => setIncludeClosed(e.target.checked)}
            className="accent-plum"
          />
          Show closed restaurants
        </label>
      </div>

      {list.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      )}

      {list.error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {list.error.message}
        </p>
      )}

      {list.data?.length === 0 && (
        <div className="panel py-12 text-center">
          <p className="font-display text-xl font-bold">No safe matches found</p>
          <p className="mt-1 text-sm text-stone-500">
            Try raising your max price/ETA, changing cuisine, or asking Genie why a dish was filtered out.
          </p>
          <button
            type="button"
            className="btn-ghost mt-4"
            onClick={() => {
              setQuery("");
              setCuisine("");
              setMaxPrice("");
              setMaxEta("");
              setMinSpice("");
              setSearchParams({});
            }}
          >
            Reset filters
          </button>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.data?.map((r) => (
          <motion.article
            key={r.id}
            whileHover={{ y: -3 }}
            className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xs transition hover:shadow-md"
          >
            <CuisineBanner cuisine={r.cuisine} dishName={r.dishes[0]?.name} className="h-40">
              <div>
                <span className="rounded-full bg-mango px-2 py-0.5 text-[11px] font-bold text-plum">
                  {r.cuisine}
                </span>
                {r.is_open === false && (
                  <span className="ml-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    CLOSED
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold">
                <Star size={12} className="fill-mango text-mango" /> {r.rating}
              </span>
            </CuisineBanner>

            <div className="flex flex-1 flex-col p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Link to={`/restaurants/${r.id}`} className="font-display text-lg font-extrabold hover:text-plum hover:underline">
                  {r.name}
                </Link>
                {r.open_hours && <span className="text-[11px] text-stone-400">{r.open_hours}</span>}
              </div>
              <div className="flex-1">
                {r.dishes.map((d) => (
                  <DishRow key={d.dish_id ?? d.id} d={d} cuisine={r.cuisine} disabled={r.is_open === false} />
                ))}
              </div>
              <Link
                to={`/restaurants/${r.id}`}
                className="mt-3 block rounded-xl bg-cream py-2 text-center text-sm font-semibold text-plum transition hover:bg-mango-soft"
              >
                View full menu
              </Link>
            </div>
          </motion.article>
        ))}
      </div>
    </div>
  );
}

export function RestaurantDetail() {
  const { restaurantId = "" } = useParams();
  const [filter, setFilter] = useState("");
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => (await http.get<MenuResponse>(`/restaurants/${restaurantId}/menu`)).data,
  });

  if (menu.isLoading) return <div className="h-72 animate-pulse rounded-2xl bg-stone-200" />;
  if (menu.error || !menu.data)
    return <p className="text-red-700">{menu.error?.message ?? "Restaurant not found."}</p>;

  const m = menu.data;
  const shown = m.dishes.filter((d) =>
    d.name.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div className="space-y-5">
      <Link to="/restaurants" className="inline-flex items-center gap-1.5 text-sm font-semibold text-plum hover:underline">
        <ArrowLeft size={16} /> Back to restaurants
      </Link>

      <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white">
        <CuisineBanner cuisine={m.cuisine} className="h-44">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mango">
              {m.cuisine} • {m.city}
            </p>
            <h1 className="text-3xl lg:text-4xl">{m.name}</h1>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-sm font-bold">
              <Star size={14} className="fill-mango text-mango" /> {m.rating}
            </span>
            <p className="mt-1 text-xs">{m.open_hours}</p>
          </div>
        </CuisineBanner>

        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span
              className={`rounded-full px-3 py-1 ${
                m.is_open ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
              }`}
            >
              {m.is_open ? "Open for ordering" : "Currently closed — ordering disabled"}
            </span>
            {(m.excluded_for_safety_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-amber-800">
                <ShieldCheck size={14} /> {m.excluded_for_safety_count} dish(es) hidden for your diet/allergens
              </span>
            )}
          </div>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search this menu…"
            className="field max-w-xs"
          />
        </div>
      </div>

      <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
        <ShieldCheck size={16} className="shrink-0" />
        {m.allergen_disclaimer ?? "Listed allergen data cannot rule out kitchen cross-contact."}
      </p>

      <div className="panel">
        <h2 className="mb-2 text-xl">Safe dishes ({shown.length})</h2>
        {shown.length === 0 ? (
          <p className="py-6 text-sm text-stone-500">No safe dishes match your filter.</p>
        ) : (
          shown.map((d) => <DishRow key={d.id ?? d.dish_id} d={d} cuisine={m.cuisine} disabled={!m.orderable} />)
        )}
      </div>
    </div>
  );
}
