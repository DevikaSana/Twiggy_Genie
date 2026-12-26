import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Plus, Users } from "lucide-react";
import { GroupOrder, http, qc, Restaurant, useToast } from "../api";

type GroupPreview = {
  invite_code: string;
  restaurant_name: string;
  total: number;
  eta_minutes: number;
  confirmation_id: string;
  requires_high_value_confirmation: boolean;
  allergen_disclaimer: string;
};

export default function Groups() {
  const [title, setTitle] = useState("Team Lunch");
  const [joinCode, setJoinCode] = useState("");
  const [selectedCode, setSelectedCode] = useState("");
  const [participant, setParticipant] = useState("");
  const [preview, setPreview] = useState<GroupPreview>();
  const [confirmHV, setConfirmHV] = useState(false);
  const showToast = useToast((s) => s.show);
  const go = useNavigate();

  const groups = useQuery({
    queryKey: ["groups"],
    queryFn: async () => (await http.get<GroupOrder[]>("/groups")).data,
  });

  const active = groups.data?.find((g) => g.invite_code === selectedCode) ?? groups.data?.[0];

  const restaurants = useQuery({
    queryKey: ["group-restaurants"],
    enabled: !!active && active.status === "OPEN",
    queryFn: async () => (await http.get<Restaurant[]>("/restaurants", { params: { limit: 12 } })).data,
  });

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    try {
      const g = (await http.post<GroupOrder>("/groups", { title })).data;
      setSelectedCode(g.invite_code);
      await qc.invalidateQueries({ queryKey: ["groups"] });
      showToast(`Created group ${g.invite_code}`);
    } catch (x) {
      showToast((x as Error).message, "error");
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    try {
      const g = (await http.post<GroupOrder>(`/groups/${joinCode.trim().toUpperCase()}/join`)).data;
      setSelectedCode(g.invite_code);
      setJoinCode("");
      await qc.invalidateQueries({ queryKey: ["groups"] });
      showToast(`Joined group ${g.invite_code}`);
    } catch (x) {
      showToast((x as Error).message, "error");
    }
  }

  async function addItem(dishId: string, name: string) {
    if (!active) return;
    try {
      await http.post(`/groups/${active.invite_code}/items`, {
        dish_id: dishId,
        quantity: 1,
        participant_name: participant.trim() || undefined,
      });
      setPreview(undefined);
      await qc.invalidateQueries({ queryKey: ["groups"] });
      showToast(`Added ${name} to group`);
    } catch (x) {
      showToast((x as Error).message, "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl">
            <Users size={28} className="text-plum" /> Group Orders
          </h1>
          <p className="text-sm text-stone-500">
            Share an invite code, add dishes per participant with strict safety checks, and confirm together.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={createGroup} className="panel flex flex-wrap gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Group order name"
            className="field flex-1"
            required
          />
          <button className="btn">Create group</button>
        </form>
        <form onSubmit={join} className="panel flex flex-wrap gap-2">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Invite code (e.g. A1B2C3)"
            className="field flex-1 uppercase"
            required
          />
          <button className="btn-plum">Join group</button>
        </form>
      </div>

      {groups.data && groups.data.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {groups.data.map((g) => (
            <button
              key={g.group_id}
              onClick={() => {
                setSelectedCode(g.invite_code);
                setPreview(undefined);
              }}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold ${
                active?.group_id === g.group_id
                  ? "border-plum bg-plum text-white"
                  : "border-stone-200 bg-white text-stone-700"
              }`}
            >
              {g.title} ({g.invite_code}) • {g.status}
            </button>
          ))}
        </div>
      )}

      {!active ? (
        <div className="panel py-12 text-center text-sm text-stone-500">
          Create or join a group order to start adding dishes together.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <section className="panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl">{active.title}</h2>
                <p className="text-xs text-stone-500">
                  Invite code: <code className="rounded bg-cream px-1.5 py-0.5 font-bold text-plum">{active.invite_code}</code> •{" "}
                  Participants: {active.participants.join(", ")}
                </p>
              </div>
              <input
                value={participant}
                onChange={(e) => setParticipant(e.target.value)}
                placeholder="Ordering as (name)"
                className="field max-w-48"
              />
            </div>

            {active.status !== "OPEN" ? (
              <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                Group order placed!{" "}
                {active.order_id && (
                  <Link className="font-bold underline" to={`/orders/${active.order_id}`}>
                    Track order live
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {restaurants.data
                  ?.filter((r) => !active.restaurant_id || r.id === active.restaurant_id)
                  .map((r) => (
                    <div key={r.id} className="rounded-xl border border-stone-200 p-3">
                      <p className="font-display font-bold">{r.name}</p>
                      <p className="mb-2 text-xs text-stone-500">{r.cuisine}</p>
                      {r.dishes.slice(0, 2).map((d) => (
                        <div key={d.dish_id ?? d.id} className="flex items-center justify-between gap-2 border-t border-stone-100 py-1.5 text-xs">
                          <span className="truncate">
                            {d.name} <strong className="text-stone-700">₹{d.price}</strong>
                          </span>
                          <button
                            type="button"
                            className="cursor-pointer rounded-lg bg-mango px-2 py-1 font-semibold text-plum"
                            onClick={() => addItem(d.dish_id ?? d.id!, d.name)}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            )}
          </section>

          <aside className="panel space-y-3">
            <h3 className="text-lg">Shared cart</h3>
            {active.items.length === 0 ? (
              <p className="text-sm text-stone-500">No items added yet.</p>
            ) : (
              active.items.map((it, i) => (
                <div key={`${it.dish_id}-${i}`} className="flex justify-between gap-2 border-t border-stone-100 pt-2 text-sm">
                  <div>
                    <p className="font-semibold">{it.quantity} × {it.name}</p>
                    <p className="text-xs text-stone-500">by {it.participant ?? "Member"}</p>
                  </div>
                  <span className="font-semibold">₹{it.price * it.quantity}</span>
                </div>
              ))
            )}
            <p className="border-t border-stone-200 pt-2 text-lg font-extrabold">
              Total ₹{active.total}
            </p>

            {preview && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
                <p>Consolidated preview ready • ETA ~{preview.eta_minutes} min</p>
                {preview.requires_high_value_confirmation && (
                  <label className="flex cursor-pointer items-start gap-2 font-semibold text-red-700">
                    <input
                      type="checkbox"
                      checked={confirmHV}
                      onChange={(e) => setConfirmHV(e.target.checked)}
                      className="mt-0.5 accent-red-600"
                    />
                    <span>
                      <AlertTriangle size={12} className="mr-1 inline" />
                      Above ₹2,000: explicitly reconfirm ₹{preview.total}
                    </span>
                  </label>
                )}
              </div>
            )}

            {active.status === "OPEN" && active.items.length > 0 && (
              <button
                className="btn w-full"
                onClick={async () => {
                  try {
                    if (!preview) {
                      const p = (await http.post<GroupPreview>(`/groups/${active.invite_code}/preview`)).data;
                      setPreview(p);
                      setConfirmHV(false);
                    } else {
                      const placed = (
                        await http.post<GroupOrder>(`/groups/${active.invite_code}/place`, {
                          confirmation_id: preview.confirmation_id,
                          confirm_high_value: preview.requires_high_value_confirmation ? confirmHV : false,
                        })
                      ).data;
                      await qc.invalidateQueries();
                      showToast("Group order placed!");
                      if (placed.order_id) go(`/orders/${placed.order_id}`);
                    }
                  } catch (x) {
                    showToast((x as Error).message, "error");
                  }
                }}
              >
                {preview ? "Confirm & place group order" : "Preview group order"}
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
