import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Circle,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Cart,
  formatStep,
  formatTime,
  http,
  ORDER_STEPS,
  Order,
  Preview,
  qc,
  setQty,
  useToast,
} from "../api";

export function CartPanel() {
  const cart = useQuery({
    queryKey: ["cart"],
    queryFn: async () => (await http.get<Cart>("/cart")).data,
  });
  const [preview, setPreview] = useState<Preview>();
  const [address, setAddress] = useState("");
  const [confirmHighValue, setConfirmHighValue] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  const showToast = useToast((s) => s.show);

  const fresh =
    preview && JSON.stringify(preview.items) === JSON.stringify(cart.data?.items)
      ? preview
      : undefined;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (x) {
      setError((x as Error).message);
      setPreview(undefined);
      setConfirmHighValue(false);
    }
    setBusy(false);
  }

  const review = () =>
    run(async () => {
      const p = (
        await http.post<Preview>("/orders/preview", {
          delivery_address: address.trim() || undefined,
        })
      ).data;
      setPreview(p);
      setConfirmHighValue(false);
    });

  const place = () =>
    run(async () => {
      if (!fresh) return;
      const high = fresh.requires_high_value_confirmation;
      if (high && !confirmHighValue) {
        setError("Please tick the ₹2,000+ reconfirmation box before placing this order.");
        return;
      }
      const order = (
        await http.post<Order>("/orders", {
          confirmation_id: fresh.confirmation_id,
          confirm_high_value: high ? confirmHighValue : false,
          delivery_address: address.trim() || undefined,
        })
      ).data;
      await qc.invalidateQueries();
      setPreview(undefined);
      showToast(`Order ${order.order_id.slice(0, 8)} placed!`);
      go(`/orders/${order.order_id}`);
    });

  const clear = () =>
    run(async () => {
      await http.delete("/cart");
      await qc.invalidateQueries({ queryKey: ["cart"] });
      setPreview(undefined);
      showToast("Cart cleared");
    });

  return (
    <section className="panel space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl">{fresh ? "Order preview" : "Your cart"}</h2>
          {cart.data?.restaurant_name && (
            <p className="text-xs text-stone-500">{cart.data.restaurant_name}</p>
          )}
        </div>
        {!!cart.data?.items.length && (
          <button
            type="button"
            disabled={busy}
            onClick={clear}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-stone-500 hover:text-red-700"
          >
            <Trash2 size={14} /> Clear
          </button>
        )}
      </div>

      {cart.isLoading && <div className="h-24 animate-pulse rounded-xl bg-stone-100" />}
      {(cart.error || error) && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {cart.error?.message ?? error}
        </p>
      )}
      {cart.data?.items.length === 0 && (
        <div className="py-6 text-center text-sm text-stone-500">
          Your cart is empty.{" "}
          <Link className="font-semibold text-plum underline" to="/restaurants">
            Find a dish
          </Link>
        </div>
      )}

      {cart.data?.items.map((i) => (
        <div
          key={i.dish_id}
          className="flex items-center justify-between gap-2 border-t border-stone-100 pt-2.5"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{i.name}</p>
            <p className="text-xs text-stone-500">
              ₹{i.price} × {i.quantity} = <span className="font-semibold text-stone-800">₹{i.price * i.quantity}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 px-1.5 py-1">
            <button
              aria-label="Decrease"
              className="cursor-pointer p-0.5 hover:text-plum"
              onClick={() => setQty(i.dish_id, i.quantity - 1, i.name)}
            >
              <Minus size={14} />
            </button>
            <span className="w-5 text-center text-sm font-semibold">{i.quantity}</span>
            <button
              aria-label="Increase"
              className="cursor-pointer p-0.5 hover:text-plum"
              onClick={() => setQty(i.dish_id, i.quantity + 1, i.name)}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      ))}

      {!!cart.data?.items.length && (
        <div className="space-y-3 border-t border-stone-200 pt-3">
          <div className="space-y-1 text-sm">
            {cart.data.eta_minutes != null && (
              <div className="flex items-center justify-between text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} /> Estimated delivery
                </span>
                <span>{cart.data.eta_minutes} min</span>
              </div>
            )}
            <div className="flex items-center justify-between text-stone-500">
              <span>Delivery fee</span>
              <span>₹{cart.data.delivery_fee ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-lg font-extrabold text-stone-900">
              <span>Total</span>
              <span>₹{cart.data.total}</span>
            </div>
          </div>

          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Delivery address (optional override)"
            className="field"
          />

          {fresh && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="flex items-start gap-1.5 font-medium">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />
                {fresh.allergen_disclaimer ?? "Listed allergen data cannot rule out kitchen cross-contact."}
              </p>
              <p className="text-[11px] text-amber-900/80">
                Confirmation ID: <code className="font-mono">{fresh.confirmation_id.slice(0, 12)}…</code>
                {fresh.delivery_address ? ` • Delivering to ${fresh.delivery_address}` : ""}
              </p>
              {fresh.requires_high_value_confirmation && (
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 font-semibold text-red-800">
                  <input
                    type="checkbox"
                    checked={confirmHighValue}
                    onChange={(e) => setConfirmHighValue(e.target.checked)}
                    className="mt-0.5 accent-red-600"
                  />
                  <span>
                    <AlertTriangle size={13} className="mr-1 inline" />
                    This order exceeds ₹2,000. I explicitly reconfirm placing ₹{fresh.total}.
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {fresh && (
              <button
                type="button"
                className="btn-ghost"
                disabled={busy}
                onClick={() => setPreview(undefined)}
              >
                Edit
              </button>
            )}
            <button className="btn flex-1" disabled={busy} onClick={fresh ? place : review}>
              {busy
                ? "Please wait…"
                : fresh
                ? "Confirm & place order"
                : "Preview order"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export const CartPage = () => (
  <div className="mx-auto max-w-lg space-y-4">
    <h1 className="text-3xl">Cart & Checkout</h1>
    <CartPanel />
  </div>
);

function OrderCard({ o, detailed = false }: { o: Order; detailed?: boolean }) {
  const showToast = useToast((s) => s.show);
  const currentIdx = ORDER_STEPS.indexOf(o.status as (typeof ORDER_STEPS)[number]);
  const historyMap = Object.fromEntries(
    (o.status_history ?? []).map((h) => [h.status, h.at])
  );

  return (
    <article className="panel space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            {o.restaurant_name ?? "Twiggy Order"} • ID {o.order_id.slice(0, 10)}
          </p>
          <h3 className="text-lg">
            {o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}
          </h3>
          {o.delivery_address && (
            <p className="text-xs text-stone-500">Delivering to: {o.delivery_address}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold">₹{o.total}</p>
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
              o.status === "CANCELLED"
                ? "bg-red-50 text-red-700"
                : o.status === "DELIVERED"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-mango-soft text-plum"
            }`}
          >
            {formatStep(o.status)}
          </span>
        </div>
      </div>

      {o.status === "CANCELLED" ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
          Order cancelled {o.cancelled_at ? `at ${formatTime(o.cancelled_at)}` : ""}
        </p>
      ) : (
        <ol className="grid gap-2 sm:grid-cols-2">
          {ORDER_STEPS.map((s, idx) => {
            const done = idx <= currentIdx;
            const at = historyMap[s];
            return (
              <li
                key={s}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${
                  done
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                    : "border-stone-100 text-stone-400"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {done ? <Check size={15} /> : <Circle size={15} />}
                  {formatStep(s)}
                </span>
                {at && <span className="text-[11px]">{formatTime(at)}</span>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {!detailed && (
          <Link to={`/orders/${o.order_id}`} className="text-sm font-semibold text-plum underline">
            Open live tracker
          </Link>
        )}
        {["PLACED", "ACCEPTED"].includes(o.status) && (
          <button
            className="cursor-pointer text-sm font-semibold text-red-700 underline"
            onClick={async () => {
              try {
                await http.post(`/orders/${o.order_id}/cancel`);
                await qc.invalidateQueries({ queryKey: ["orders"] });
                await qc.invalidateQueries({ queryKey: ["order", o.order_id] });
                showToast("Order cancelled");
              } catch (x) {
                showToast((x as Error).message, "error");
              }
            }}
          >
            Cancel order
          </button>
        )}
      </div>
    </article>
  );
}

export function Orders() {
  const q = useQuery({
    queryKey: ["orders"],
    refetchInterval: 5000,
    queryFn: async () => (await http.get<Order[]>("/orders")).data,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl">Your orders</h1>
        <span className="text-xs text-stone-500">Auto-refreshes every 5s</span>
      </div>
      {q.isLoading && <div className="h-44 animate-pulse rounded-2xl bg-stone-200" />}
      {q.error && <p className="text-red-700">{q.error.message}</p>}
      {q.data?.length === 0 && (
        <div className="panel py-12 text-center text-sm text-stone-500">
          No orders yet.{" "}
          <Link to="/genie" className="font-semibold text-plum underline">
            Ask Genie for dinner ideas
          </Link>
        </div>
      )}
      {q.data?.map((o) => (
        <OrderCard key={o.order_id} o={o} />
      ))}
    </div>
  );
}

export function OrderDetail() {
  const { orderId = "" } = useParams();
  const q = useQuery({
    queryKey: ["order", orderId],
    enabled: !!orderId,
    refetchInterval: 4000,
    queryFn: async () => (await http.get<Order>(`/orders/${orderId}`)).data,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-plum hover:underline">
        <ArrowLeft size={16} /> Back to order history
      </Link>
      {q.isLoading && <div className="h-56 animate-pulse rounded-2xl bg-stone-200" />}
      {q.error && <p className="text-red-700">{q.error.message}</p>}
      {q.data && <OrderCard o={q.data} detailed />}
    </div>
  );
}
