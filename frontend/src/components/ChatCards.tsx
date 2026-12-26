import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
} from "lucide-react";
import {
  Cart,
  Dish,
  formatStep,
  MenuResponse,
  ORDER_STEPS,
  Order,
  Preview,
  Restaurant,
  setQty,
} from "../api";
import { CuisineBanner, FoodImage } from "./CuisineBanner";

function DietDot({ vegType }: { vegType?: string }) {
  const color =
    vegType === "veg"
      ? "border-emerald-600 bg-emerald-600"
      : vegType === "egg"
      ? "border-amber-600 bg-amber-600"
      : "border-rose-600 bg-rose-600";
  const label = vegType === "veg" ? "Veg" : vegType === "egg" ? "Egg" : "Non-veg";
  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${
        color.split(" ")[0]
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${color.split(" ")[1]}`} />
    </span>
  );
}

function RestaurantMiniCard({ r }: { r: Restaurant }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition hover:shadow-md">
      <Link to={`/restaurants/${r.id}`}>
        <CuisineBanner
          cuisine={r.cuisine}
          dishName={r.dishes?.[0]?.name}
          className="h-28"
        >
          <span className="rounded-full bg-mango px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-plum">
            {r.cuisine}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold backdrop-blur-xs">
            <Star size={11} className="fill-mango text-mango" /> {r.rating}
          </span>
        </CuisineBanner>
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/restaurants/${r.id}`}
            className="truncate font-display text-sm font-extrabold text-stone-900 hover:text-plum hover:underline"
          >
            {r.name}
          </Link>
          {r.open_hours && (
            <span className="shrink-0 text-[10px] text-stone-400">{r.open_hours}</span>
          )}
        </div>
        <div className="mt-2 space-y-1.5">
          {(r.dishes ?? []).slice(0, 3).map((d) => {
            const dishId = d.dish_id ?? d.id!;
            return (
              <div
                key={dishId}
                className="flex items-center justify-between gap-2 border-t border-stone-100 pt-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <DietDot vegType={d.veg_type} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-stone-800">
                      {d.name}
                    </p>
                    <p className="flex items-center gap-1.5 text-[10px] text-stone-500">
                      <span className="font-bold text-stone-700">₹{d.price}</span>
                      {d.eta_minutes != null && <span>• {d.eta_minutes}m</span>}
                      {d.spice_level >= 3 && (
                        <span className="inline-flex items-center text-orange-600">
                          <Flame size={10} />
                          {d.spice_level}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQty(dishId, 1, d.name)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg bg-mango px-2 py-1 text-[11px] font-bold text-plum transition hover:brightness-95"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}

function MenuCard({ m }: { m: MenuResponse }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <CuisineBanner cuisine={m.cuisine} className="h-24">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-mango">
            {m.cuisine} • {m.is_open ? "Open" : "Closed"}
          </p>
          <p className="font-display text-base font-extrabold">{m.name}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-bold">
          <Star size={11} className="fill-mango text-mango" /> {m.rating}
        </span>
      </CuisineBanner>
      <div className="divide-y divide-stone-100 p-3">
        {(m.dishes ?? []).slice(0, 6).map((d: Dish) => {
          const dishId = d.dish_id ?? d.id!;
          return (
            <div key={dishId} className="flex items-center gap-2.5 py-2">
              <FoodImage
                dishName={d.name}
                cuisine={m.cuisine}
                className="h-12 w-12 rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <DietDot vegType={d.veg_type} />
                  <p className="truncate text-xs font-semibold text-stone-900">{d.name}</p>
                  {d.jain_friendly && (
                    <span className="rounded bg-teal-50 px-1 py-0.5 text-[9px] font-bold text-teal-700">
                      Jain
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500">
                  <strong className="text-stone-800">₹{d.price}</strong>
                  {d.eta_minutes != null ? ` • ${d.eta_minutes} min` : ""}
                  {d.spice_level >= 3 ? ` • Spice ${d.spice_level}/5` : ""}
                </p>
                {d.allergen_data_known === false && (
                  <p className="flex items-center gap-1 text-[10px] font-medium text-red-700">
                    <AlertTriangle size={10} /> Allergen info missing
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={!m.orderable}
                onClick={() => setQty(dishId, 1, d.name)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg bg-mango px-2.5 py-1.5 text-[11px] font-bold text-plum disabled:opacity-40"
              >
                <Plus size={12} /> Add
              </button>
            </div>
          );
        })}
        <Link
          to={`/restaurants/${m.restaurant_id}`}
          className="mt-1 block pt-2 text-center text-xs font-semibold text-plum hover:underline"
        >
          View full menu ({m.dishes?.length ?? 0} dishes) →
        </Link>
      </div>
    </div>
  );
}

function CartSummaryCard({ cart }: { cart: Cart }) {
  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-500">
        Your cart is currently empty.
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-xs space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-plum">
          <ShoppingBag size={14} className="text-mango" />
          {cart.restaurant_name ?? "Your Cart"}
        </span>
        {cart.eta_minutes != null && (
          <span className="inline-flex items-center gap-1 text-stone-500">
            <Clock size={11} /> {cart.eta_minutes} min
          </span>
        )}
      </div>
      <div className="space-y-1 border-t border-stone-100 pt-2">
        {cart.items.map((i) => (
          <div key={i.dish_id} className="flex justify-between gap-2 text-stone-700">
            <span className="truncate">
              {i.quantity} × {i.name}
            </span>
            <span className="shrink-0 font-semibold">₹{i.line_total ?? i.price * i.quantity}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-extrabold text-stone-900">
        <span>Total</span>
        <span>₹{cart.total}</span>
      </div>
    </div>
  );
}

function PreviewSummaryCard({
  preview,
  onQuickConfirm,
  disabled,
}: {
  preview: Preview;
  onQuickConfirm?: (text: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-sm font-extrabold text-plum">
          Order Summary — {preview.restaurant_name}
        </p>
        {preview.eta_minutes != null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-semibold text-stone-700">
            <Clock size={11} /> {preview.eta_minutes} min
          </span>
        )}
      </div>
      <div className="space-y-1 rounded-xl bg-white p-2.5">
        {preview.items.map((i) => (
          <div key={i.dish_id} className="flex justify-between gap-2">
            <span className="truncate text-stone-700">
              {i.quantity} × {i.name}
            </span>
            <span className="font-semibold text-stone-900">₹{i.line_total ?? i.price * i.quantity}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-stone-100 pt-1.5 text-sm font-extrabold text-plum">
          <span>Total (Free delivery)</span>
          <span>₹{preview.total}</span>
        </div>
      </div>
      {preview.delivery_address && (
        <p className="text-[11px] text-stone-600">
          Delivering to: <strong>{preview.delivery_address}</strong>
        </p>
      )}
      <p className="flex items-start gap-1.5 text-[11px] text-stone-600">
        <ShieldCheck size={13} className="mt-0.5 shrink-0 text-emerald-700" />
        <span>
          Confirmation ID: <code className="rounded bg-white px-1 font-mono">{preview.confirmation_id.slice(0, 10)}…</code>
          {preview.allergen_disclaimer ? ` • ${preview.allergen_disclaimer}` : ""}
        </span>
      </p>
      {preview.requires_high_value_confirmation && (
        <div className="flex items-start gap-1.5 rounded-xl border border-red-200 bg-red-50 p-2 font-semibold text-red-800">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>High-value order above ₹2,000. Please explicitly reconfirm before placing.</span>
        </div>
      )}
      {onQuickConfirm && (
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onQuickConfirm(
              preview.requires_high_value_confirmation
                ? `Yes, I explicitly reconfirm placing my high-value order of ₹${preview.total}.`
                : `Yes, confirm and place the order (ID ${preview.confirmation_id}).`
            )
          }
          className="btn w-full py-2 text-xs"
        >
          <CheckCircle2 size={14} />
          {preview.requires_high_value_confirmation
            ? `Reconfirm & Place Order (₹${preview.total})`
            : `Confirm & Place Order (₹${preview.total})`}
        </button>
      )}
    </div>
  );
}

function OrderStatusCard({ order }: { order: Order }) {
  const currentIdx = ORDER_STEPS.indexOf(order.status as (typeof ORDER_STEPS)[number]);
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-display text-sm font-extrabold text-plum">
            {order.restaurant_name ?? "Twiggy Order"}
          </p>
          <p className="text-[11px] text-stone-500">
            Order #{order.order_id.slice(0, 10)} • ₹{order.total}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            order.status === "CANCELLED"
              ? "bg-red-50 text-red-700"
              : order.status === "DELIVERED"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-mango-soft text-plum"
          }`}
        >
          {formatStep(order.status)}
        </span>
      </div>
      {order.status !== "CANCELLED" && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {ORDER_STEPS.map((s, idx) => {
            const done = idx <= currentIdx;
            return (
              <div
                key={s}
                className={`flex flex-col items-center gap-0.5 rounded-lg p-1.5 text-center text-[9px] font-semibold ${
                  done
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-stone-50 text-stone-400"
                }`}
              >
                {done ? <Check size={12} /> : <Circle size={12} />}
                <span className="leading-tight">{formatStep(s)}</span>
              </div>
            );
          })}
        </div>
      )}
      <Link
        to={`/orders/${order.order_id}`}
        className="inline-block text-xs font-semibold text-plum underline"
      >
        Open live order tracker →
      </Link>
    </div>
  );
}

export function ToolResultCard({
  name,
  data,
  onQuickConfirm,
  busy,
}: {
  name: string;
  data: unknown;
  onQuickConfirm?: (text: string) => void;
  busy?: boolean;
}) {
  if (!data) return null;

  if (name === "search_restaurants" && Array.isArray(data) && data.length > 0) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {(data as Restaurant[]).slice(0, 4).map((r) => (
          <RestaurantMiniCard key={r.id} r={r} />
        ))}
      </div>
    );
  }
  if (name === "get_menu" && typeof data === "object" && "dishes" in (data as object)) {
    return <MenuCard m={data as MenuResponse} />;
  }
  if ((name === "view_cart" || name === "add_to_cart") && typeof data === "object") {
    return <CartSummaryCard cart={data as Cart} />;
  }
  if (name === "preview_order" && typeof data === "object" && "confirmation_id" in (data as object)) {
    return (
      <PreviewSummaryCard
        preview={data as Preview}
        onQuickConfirm={onQuickConfirm}
        disabled={busy}
      />
    );
  }
  if (
    (name === "place_order" || name === "track_order" || name === "cancel_order") &&
    typeof data === "object" &&
    "order_id" in (data as object)
  ) {
    return <OrderStatusCard order={data as Order} />;
  }
  return null;
}
