import { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { motion, MotionConfig } from "motion/react";
import {
  LogOut,
  Package,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  Users,
} from "lucide-react";
import { Cart, http, Profile, qc, useAuth, useToast } from "./api";
import { Auth, ProfilePage } from "./pages/Auth";
import Home from "./pages/Home";
import Restaurants, { RestaurantDetail } from "./pages/Restaurants";
import { CartPage, OrderDetail, Orders } from "./pages/Cart";
import Genie from "./pages/Genie";
import Groups from "./pages/Groups";
import "./index.css";

const NAV_LINKS = [
  ["/restaurants", "Restaurants", Store],
  ["/genie", "Genie AI", Sparkles],
  ["/groups", "Groups", Users],
  ["/cart", "Cart", ShoppingBag],
  ["/orders", "Orders", Package],
  ["/profile", "Profile", User],
] as const;

function ToastBanner() {
  const { message, tone, clear } = useToast();
  if (!message) return null;
  return (
    <div
      role="status"
      onClick={clear}
      className={`fixed bottom-4 right-4 z-50 cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${
        tone === "error" ? "bg-red-700 text-white" : "bg-plum text-mango"
      }`}
    >
      {message}
    </div>
  );
}

function AuthenticatedShell() {
  const set = useAuth((s) => s.set);
  const setUser = useAuth((s) => s.setUser);
  const storedUser = useAuth((s) => s.user);
  const showToast = useToast((s) => s.show);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  // Verify the stored session token against /api/me on mount so stale/revoked
  // sessions redirect cleanly instead of rendering empty broken views.
  const me = useQuery({
    queryKey: ["me"],
    staleTime: 60_000,
    queryFn: async () => (await http.get<Profile>("/me")).data,
  });

  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  const activeUser = me.data ?? storedUser;
  const cart = useQuery({
    queryKey: ["cart"],
    enabled: Boolean(me.data || storedUser),
    queryFn: async () => (await http.get<Cart>("/cart")).data,
  });
  const count = (cart.data?.items ?? []).reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className={`min-h-screen ${isHome ? "bg-obsidian" : "bg-paper"}`}>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-obsidian/90 text-white shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-display text-xl font-extrabold">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-mango text-plum">
              <Sparkles size={16} />
            </span>
            twiggy <span className="text-mango">genie</span>
          </Link>

          <nav className="flex items-center gap-1">
            {NAV_LINKS.map(([to, label, Icon]) => (
              <NavLink
                key={to}
                to={to}
                aria-label={label}
                className={({ isActive }) =>
                  `relative flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium transition ${
                    isActive ? "bg-white/15 text-mango" : "text-white/85 hover:bg-white/10"
                  }`
                }
              >
                <Icon size={17} />
                <span className="hidden md:inline">{label}</span>
                {to === "/cart" && count > 0 && (
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-mango px-1 text-[11px] font-extrabold text-plum">
                    {count}
                  </span>
                )}
              </NavLink>
            ))}
            {activeUser && (
              <Link
                to="/profile"
                title={`${activeUser.email ?? activeUser.name ?? "Profile"} • ${activeUser.city}`}
                className="ml-1 hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90 transition hover:border-mango lg:inline-flex"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-mango text-[10px] font-extrabold text-plum uppercase">
                  {(activeUser.name || activeUser.email || "U")[0]}
                </span>
                <span className="max-w-24 truncate">
                  {activeUser.name || activeUser.city}
                </span>
              </Link>
            )}
            <button
              aria-label="Log out"
              title="Log out"
              className="ml-1 cursor-pointer rounded-xl px-2.5 py-2 text-white/80 hover:bg-white/10 hover:text-white"
              onClick={() =>
                http.post("/auth/logout").finally(() => {
                  set("");
                  showToast("Signed out");
                  navigate("/login", { replace: true });
                })
              }
            >
              <LogOut size={17} />
            </button>
          </nav>
        </div>
      </header>

      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={isHome ? "w-full" : "mx-auto max-w-6xl px-4 py-6"}
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/restaurants" element={<Restaurants />} />
          <Route path="/restaurants/:restaurantId" element={<RestaurantDetail />} />
          <Route path="/genie" element={<Genie />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CartPage />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:orderId" element={<OrderDetail />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/register" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </motion.main>
      <ToastBanner />
    </div>
  );
}

function RedirectToLogin() {
  const location = useLocation();
  return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
}

function App() {
  const token = useAuth((s) => s.token);
  if (!token) {
    return (
      <>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<Auth register />} />
          <Route path="/login" element={<Auth />} />
          <Route path="*" element={<RedirectToLogin />} />
        </Routes>
        <ToastBanner />
      </>
    );
  }
  return <AuthenticatedShell />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={qc}>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </BrowserRouter>
  </QueryClientProvider>
);
