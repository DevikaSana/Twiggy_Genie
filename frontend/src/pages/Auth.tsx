import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, LogOut, MapPin, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import { ALLERGEN_OPTIONS, CITIES, http, Profile, qc, useAuth, useToast } from "../api";

function parseAllergens(raw: string): string[] {
  return [...new Set(raw.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))];
}

function readProfile(f: FormData, selectedAllergens: string[]): Profile {
  const custom = parseAllergens(String(f.get("allergens_custom") ?? ""));
  return {
    name: String(f.get("name") ?? "").trim() || undefined,
    city: String(f.get("city")),
    diet: String(f.get("diet")),
    budget: Number(f.get("budget")) || 500,
    address: String(f.get("address") ?? "").trim() || undefined,
    allergens: [...new Set([...selectedAllergens, ...custom])],
  };
}

function ProfileFields({
  p,
  allergens,
  setAllergens,
}: {
  p?: Profile;
  allergens: string[];
  setAllergens: (v: string[]) => void;
}) {
  const toggle = (a: string) =>
    setAllergens(allergens.includes(a) ? allergens.filter((x) => x !== a) : [...allergens, a]);
  const extra = (p?.allergens ?? []).filter((a) => !ALLERGEN_OPTIONS.includes(a as (typeof ALLERGEN_OPTIONS)[number]));
  return (
    <>
      <label className="grid gap-1 text-sm font-medium text-stone-700">
        Full name
        <input name="name" defaultValue={p?.name ?? ""} placeholder="Aarav Sharma" className="field" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-stone-700">
          City
          <select name="city" defaultValue={p?.city ?? "Bengaluru"} className="field">
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium text-stone-700">
          Diet preference
          <select name="diet" defaultValue={p?.diet ?? "veg"} className="field">
            <option value="veg">Vegetarian</option>
            <option value="jain">Jain</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="nonveg">Non-vegetarian</option>
          </select>
        </label>
      </div>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium text-stone-700">Allergens to strictly block</span>
        <div className="flex flex-wrap gap-1.5">
          {ALLERGEN_OPTIONS.map((a) => {
            const active = allergens.includes(a);
            return (
              <button
                key={a}
                type="button"
                onClick={() => toggle(a)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold capitalize transition ${
                  active
                    ? "border-red-600 bg-red-50 text-red-700"
                    : "border-stone-200 bg-white text-stone-600 hover:border-stone-400"
                }`}
              >
                {active ? `✕ ${a.replace("_", " ")}` : a.replace("_", " ")}
              </button>
            );
          })}
        </div>
        <input
          name="allergens_custom"
          defaultValue={extra.join(", ")}
          placeholder="Other allergens (comma separated)"
          className="field mt-1"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-stone-700">
          Order budget cap (₹)
          <input name="budget" type="number" min="50" required defaultValue={p?.budget ?? 1000} className="field" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-stone-700">
          Delivery address
          <input
            name="address"
            defaultValue={p?.address ?? ""}
            placeholder="Flat 402, Indiranagar"
            className="field"
          />
        </label>
      </div>
    </>
  );
}

export function Auth({ register = false }: { register?: boolean }) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [allergens, setAllergens] = useState<string[]>([]);
  const set = useAuth((s) => s.set);
  const go = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const targetPath = from && from.startsWith("/") && !from.startsWith("/login") && !from.startsWith("/register")
    ? from
    : "/";

  useEffect(() => {
    setError("");
    setBusy(false);
    setShow(false);
    if (!register) setAllergens([]);
  }, [register]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim().toLowerCase();
    const password = String(f.get("password") ?? "");

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (register) {
      const confirmPassword = String(f.get("confirm_password") ?? "");
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (!password) {
      setError("Please enter your password.");
      return;
    }

    setBusy(true);
    const body = { email, password };
    try {
      const r = await http.post<{ token: string; user: Profile }>(
        register ? "/auth/register" : "/auth/login",
        register ? { ...body, profile: readProfile(f, allergens) } : body
      );
      set(r.data.token, r.data.user);
      go(targetPath, { replace: true });
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.2fr_1fr]">
      <section className="relative flex flex-col justify-between gap-8 overflow-hidden bg-plum p-8 text-white lg:p-16">
        <Link to="/" className="flex items-center gap-2 font-display text-2xl font-extrabold">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-mango text-plum">
            <Sparkles size={18} />
          </span>
          twiggy <span className="text-mango">genie</span>
        </Link>
        <div className="max-w-xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-mango">
            <MapPin size={14} /> 6 Indian cities • Live MCP server
          </span>
          <h1 className="text-4xl leading-[1.05] lg:text-6xl">
            Say what you’re craving. <span className="text-mango">Genie</span> finds it safely.
          </h1>
          <p className="text-base text-white/80 lg:text-lg">
            Order from real Twiggy menus over chat, voice, or any MCP-enabled AI assistant.
            Strict code-level diet, allergen, budget, and confirmation guardrails protect every order.
          </p>
          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            {[
              ["1. Tell Genie", "English or Hinglish"],
              ["2. Review preview", "Real ETA & ₹ total"],
              ["3. Confirm & track", "6-step live status"],
            ].map(([title, sub]) => (
              <div key={title} className="rounded-xl border border-white/15 bg-white/5 p-3">
                <p className="font-display text-sm font-bold text-mango">{title}</p>
                <p className="text-xs text-white/75">{sub}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-white/70">
          <ShieldCheck size={16} className="shrink-0 text-mango" />
          Listed allergen data cannot rule out kitchen cross-contact. Missing allergen data is treated as unsafe.
        </p>
      </section>

      <div className="flex items-center justify-center bg-paper p-6 lg:p-12">
        <form onSubmit={submit} className="panel grid w-full max-w-md gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl">{register ? "Create your food profile" : "Welcome back"}</h2>
            <p className="text-sm text-stone-500">
              {register
                ? "Your preferences are enforced deterministically across REST, Genie AI, and MCP."
                : "Sign in to access your saved diet profile, cart, and order tracking."}
            </p>
          </div>

          <label className="grid gap-1 text-sm font-medium text-stone-700">
            Email
            <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="field" />
          </label>
          <label className="grid gap-1 text-sm font-medium text-stone-700">
            Password
            <span className="relative block">
              <input
                name="password"
                type={show ? "text" : "password"}
                minLength={register ? 8 : undefined}
                maxLength={72}
                required
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={register ? "At least 8 characters" : "Enter your password"}
                className="field pr-10"
              />
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => setShow(!show)}
                className="absolute right-3 top-2.5 cursor-pointer text-stone-500"
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>

          {register && (
            <label className="grid gap-1 text-sm font-medium text-stone-700">
              Confirm password
              <input
                name="confirm_password"
                type={show ? "text" : "password"}
                minLength={8}
                maxLength={72}
                required
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className="field"
              />
            </label>
          )}

          {register && <ProfileFields allergens={allergens} setAllergens={setAllergens} />}

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button className="btn w-full py-3" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Log in"}
          </button>
          <p className="text-center text-sm text-stone-600">
            {register ? "Already have an account? " : "New to Twiggy Genie? "}
            <Link className="font-semibold text-plum underline" state={location.state} to={register ? "/login" : "/register"}>
              {register ? "Log in" : "Create an account"}
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}

export function ProfilePage() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await http.get<Profile>("/me")).data,
  });
  const [allergens, setAllergens] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const setAuth = useAuth((s) => s.set);
  const setUser = useAuth((s) => s.setUser);
  const go = useNavigate();
  const showToast = useToast((s) => s.show);

  if (me.isLoading) return <div className="panel mx-auto h-80 max-w-xl animate-pulse bg-stone-100" />;
  if (!me.data) return <p className="text-red-700">{me.error?.message ?? "Unable to load profile."}</p>;

  const activeAllergens = allergens ?? me.data.allergens ?? [];

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-plum text-mango">
            <UtensilsCrossed size={22} />
          </div>
          <div>
            <h1 className="text-2xl">Food & Safety Profile</h1>
            <p className="text-sm text-stone-500">{me.data.email}</p>
          </div>
        </div>
        <button
          type="button"
          className="btn-ghost text-xs"
          onClick={() => {
            http.post("/auth/logout").finally(() => {
              setAuth("");
              showToast("Signed out");
              go("/login", { replace: true });
            });
          }}
        >
          <LogOut size={14} /> Sign out
        </button>
      </div>

      <form
        className="panel grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const payload = readProfile(new FormData(e.currentTarget), activeAllergens);
            const updated = (await http.put<Profile>("/me", payload)).data;
            setUser(updated);
            await qc.invalidateQueries();
            setAllergens(null);
            showToast("Profile saved. Your cart was cleared for safety.");
          } catch (x) {
            showToast((x as Error).message, "error");
          }
          setBusy(false);
        }}
      >
        <ProfileFields p={me.data} allergens={activeAllergens} setAllergens={setAllergens} />
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Saving profile changes clears your current cart and invalidates any pending order previews so updated diet and allergen rules always apply.
        </p>
        <button className="btn w-full" disabled={busy}>
          {busy ? "Saving…" : "Save preferences"}
        </button>
      </form>
    </div>
  );
}
