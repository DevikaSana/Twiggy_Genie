import axios from "axios";
import { create } from "zustand";
import { QueryClient } from "@tanstack/react-query";

export type Line = {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total?: number;
  veg_type?: string;
  jain_friendly?: boolean;
  allergens?: string[] | null;
  allergen_data_known?: boolean;
  eta_minutes?: number;
  participant?: string;
};

export type Cart = {
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  items: Line[];
  subtotal?: number;
  delivery_fee?: number;
  total: number;
  eta_minutes?: number | null;
  requires_high_value_confirmation?: boolean;
  has_unknown_allergen_data?: boolean;
};

export type Preview = Cart & {
  confirmation_id: string;
  delivery_address?: string;
  expires_in_seconds?: number;
  expires_at?: string;
  requires_high_value_confirmation: boolean;
  allergen_disclaimer?: string;
};

export type StatusEvent = { status: string; at: string };

export type Order = Cart & {
  order_id: string;
  status: string;
  status_history?: StatusEvent[];
  delivery_address?: string;
  created_at?: string;
  cancelled_at?: string | null;
};

export type Dish = {
  id?: string;
  dish_id?: string;
  name: string;
  price: number;
  spice_level: number;
  eta_minutes?: number;
  prep_minutes?: number;
  rating?: number | null;
  allergens?: string[] | null;
  allergen_data_known?: boolean;
  allergen_warning?: string;
  veg_type?: string;
  jain_friendly?: boolean;
  is_available?: boolean;
};

export type Restaurant = {
  id: string;
  name: string;
  city?: string;
  cuisine: string;
  rating: number;
  is_open?: boolean;
  open_hours?: string | null;
  price_band?: number | null;
  orderable?: boolean;
  dishes: Dish[];
};

export type MenuResponse = {
  restaurant_id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  is_open: boolean;
  open_hours?: string | null;
  orderable: boolean;
  dishes: Dish[];
  excluded_for_safety_count?: number;
  exclusion_summary?: Record<string, number>;
  allergen_disclaimer?: string;
};

export type Profile = {
  email?: string;
  name?: string | null;
  diet: string;
  allergens: string[];
  city: string;
  budget: number;
  address?: string | null;
};

export type SuggestionsResponse = {
  city: string;
  local_time_ist: string;
  meal_period: string;
  weather_available: boolean;
  weather: { temperature_c?: number; precipitation_mm?: number; source?: string } | null;
  weather_note: string | null;
  reason: string;
  suggestions: Restaurant[];
};

export type GroupOrder = {
  group_id: string;
  invite_code: string;
  title: string;
  city: string;
  host_user_id: string;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  participants: string[];
  items: Line[];
  total: number;
  status: string;
  requires_high_value_confirmation: boolean;
  order_id?: string | null;
  created_at: string;
};

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export const ALLERGEN_OPTIONS = ["peanut", "dairy", "gluten", "soy", "egg", "shellfish", "tree_nut"] as const;
export const CUISINES = [
  "Biryani",
  "South Indian",
  "North Indian",
  "Chinese",
  "Street Food",
  "Desserts",
  "Healthy",
  "Seafood",
] as const;

export const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export const qc = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 10_000 } },
});

function readStoredToken(): string {
  try {
    return window.sessionStorage.getItem("token") ?? "";
  } catch {
    return "";
  }
}

function writeStoredToken(token: string) {
  try {
    if (token) window.sessionStorage.setItem("token", token);
    else window.sessionStorage.removeItem("token");
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}

export const useAuth = create<{
  token: string;
  user: Profile | null;
  set: (t: string, user?: Profile | null) => void;
  setUser: (user: Profile | null) => void;
}>((set) => ({
  token: readStoredToken(),
  user: null,
  set: (token, user = null) => {
    writeStoredToken(token);
    qc.clear();
    set({ token, user: token ? user : null });
  },
  setUser: (user) => set({ user }),
}));

export const useToast = create<{
  message: string;
  tone: "ok" | "error";
  show: (message: string, tone?: "ok" | "error") => void;
  clear: () => void;
}>((set) => ({
  message: "",
  tone: "ok",
  show: (message, tone = "ok") => {
    set({ message, tone });
    window.setTimeout(() => {
      set((s) => (s.message === message ? { message: "", tone: "ok" } : s));
    }, 3500);
  },
  clear: () => set({ message: "", tone: "ok" }),
}));

export const http = axios.create({ baseURL: "/api" });
http.interceptors.request.use((c) => {
  const t = useAuth.getState().token;
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
function formatApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const obj = data as { error?: unknown; detail?: unknown };
  if (typeof obj.error === "string" && obj.error.trim()) return obj.error;
  if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail;
  if (Array.isArray(obj.detail) && obj.detail.length > 0) {
    const first = obj.detail[0] as { loc?: unknown[]; msg?: string };
    const fieldRaw = Array.isArray(first?.loc) ? first.loc[first.loc.length - 1] : "";
    const field = typeof fieldRaw === "string" && fieldRaw !== "body"
      ? fieldRaw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : "";
    if (first?.msg) {
      return field ? `${field}: ${first.msg}` : first.msg;
    }
  }
  return fallback;
}

http.interceptors.response.use(
  (r) => r,
  (e) => {
    const url = String(e.config?.url ?? "");
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register");
    if (e.response?.status === 401 && useAuth.getState().token && !isAuthAttempt) {
      useAuth.getState().set("");
      useToast.getState().show("Your session expired. Please sign in again.", "error");
    }
    const msg = formatApiError(
      e.response?.data,
      e.message === "Network Error"
        ? "Cannot reach the Twiggy server. Please check that the backend is running."
        : "Something went wrong. Please check your input and retry."
    );
    return Promise.reject(new Error(msg));
  }
);

export const setQty = async (dish_id: string, quantity: number, dishName?: string) => {
  try {
    await http.post("/cart", { dish_id, quantity });
    await qc.invalidateQueries({ queryKey: ["cart"] });
    if (quantity === 0) useToast.getState().show(`Removed ${dishName ?? "item"} from cart`);
    else if (dishName) useToast.getState().show(`Updated ${dishName} (×${quantity})`);
  } catch (e) {
    useToast.getState().show((e as Error).message, "error");
    throw e;
  }
};

export const formatStep = (s: string) =>
  s.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export const formatTime = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};
