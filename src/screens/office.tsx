import { PaperPlaneTiltIcon, TrayIcon, XIcon } from "@phosphor-icons/react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { OfficeOrderCard } from "@/components/order-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, inputClass, Select } from "@/components/ui/field";
import { useI18n } from "@/lib/i18n";
import {
  MATERIAL_KEYS,
  MAX_ITEMS,
  type MaterialKey,
  normalizeVehicle,
  type Order,
  parseQty,
  type Unit,
  unitOf,
  unitsOf,
} from "@/lib/store";
import { sync, uid } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface Row {
  key: string;
  material: MaterialKey;
  qty: string;
  unit: Unit;
}

const newRow = (material: MaterialKey = "cement_opc53", qty = "", unit: Unit = unitOf(material)): Row => ({
  key: uid(),
  material,
  qty,
  unit,
});

const EXAMPLES: { party: string; vehicle: string; items: [MaterialKey, string, Unit][] }[] = [
  {
    party: "Deshmukh Developers",
    vehicle: "MH-14-GH-8812",
    items: [
      ["cement_opc53", "50", "bag"],
      ["sand_river", "2", "brass"],
      ["steel_tmt12", "500", "kg"],
    ],
  },
  {
    // No truck yet: the godown adds the number when it arrives at the gate.
    party: "Shinde & Sons",
    vehicle: "",
    items: [
      ["bricks_red", "2000", "piece"],
      ["cement_ppc", "30", "bag"],
    ],
  },
  {
    party: "Gaikwad Constructions",
    vehicle: "MH-13-DE-6074",
    items: [
      ["metal_20", "3", "brass"],
      ["sand_crush", "1.5", "brass"],
      ["steel_tmt8", "1.2", "ton"],
    ],
  },
];
const KNOWN_PARTIES = ["Patil Builders", "Jadhav Constructions", "Kale Infra", "Deshmukh Developers", "Shinde & Sons"];

/** One material line: [Material ▾] [Qty + unit] [×] on a single compact row (wraps to 2 rows on narrow phones). */
function ItemRow({
  row,
  index,
  total,
  showErrors,
  onChange,
  onRemove,
}: {
  row: Row;
  index: number;
  total: number;
  showErrors: boolean;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const { t, material, unit } = useI18n();
  const qtyNum = parseQty(row.qty);
  const units = unitsOf(row.material);
  const invalid = showErrors && qtyNum === null;
  const n = index + 1;
  return (
    <div data-testid="item-row" className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            aria-label={`${t("form.material")} ${n}`}
            value={row.material}
            className="h-11 pr-8 pl-3 text-[15px] font-semibold"
            onChange={(e) => {
              const m = e.target.value as MaterialKey;
              onChange({ material: m, unit: unitOf(m) });
            }}
          >
            {MATERIAL_KEYS.map((m) => (
              <option key={m} value={m}>
                {material(m)}
              </option>
            ))}
          </Select>
        </div>
        <div className="relative w-[7.75rem] shrink-0">
          <input
            aria-label={`${t("form.qty")} ${n}`}
            value={row.qty}
            onChange={(e) => onChange({ qty: e.target.value })}
            placeholder={t("form.qtyPh")}
            aria-invalid={invalid}
            inputMode="decimal"
            autoComplete="off"
            maxLength={9}
            className={cn(inputClass, "tnum h-11 px-3 text-[15px] font-bold", units.length > 1 ? "pr-[3.9rem]" : "pr-[3.8rem]")}
          />
          {units.length > 1 ? (
            <select
              aria-label={t("form.unit")}
              value={row.unit}
              onChange={(e) => onChange({ unit: e.target.value as Unit })}
              className="absolute top-1/2 right-1 h-8 -translate-y-1/2 rounded-md bg-muted px-1 text-[12.5px] font-bold text-body outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {units.map((u) => (
                <option key={u} value={u}>
                  {unit(u, 2)}
                </option>
              ))}
            </select>
          ) : (
            <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md bg-muted px-1.5 py-0.5 text-[12.5px] font-bold text-body">
              {unit(row.unit, qtyNum ?? 2)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={total < 2}
          aria-label={t("form.removeItem", { n })}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger-strong disabled:invisible"
        >
          <XIcon weight="bold" className="size-4" />
        </button>
      </div>
      {invalid && (
        <p role="alert" className="text-sm font-medium text-danger-strong">
          {t("err.qty")}
        </p>
      )}
    </div>
  );
}

function OrderForm({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const [party, setParty] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [tried, setTried] = useState(false);
  const partyRef = useRef<HTMLInputElement>(null);
  const exampleIdx = useRef(0);

  const parties = useMemo(
    () => [...new Set([...orders.map((o) => o.party), ...KNOWN_PARTIES])].slice(0, 12),
    [orders],
  );
  // Vehicle is optional: blank is fine, but if something is typed it must be a real plate.
  const normVehicle = vehicle.trim() ? normalizeVehicle(vehicle) : "";
  const errors = {
    party: party.trim() ? undefined : t("err.party"),
    vehicle: normVehicle === null ? t("err.vehicle") : undefined,
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : undefined);
  const patchRow = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    const items = rows.map((r) => ({ material: r.material, qty: parseQty(r.qty), unit: r.unit }));
    if (errors.party || errors.vehicle || normVehicle === null || items.some((i) => i.qty === null)) return;
    const before = sync.getState().seq;
    sync.dispatch({
      type: "approve",
      id: uid(),
      at: Date.now(),
      party,
      vehicle: normVehicle,
      items: items as { material: MaterialKey; qty: number; unit: Unit }[],
    });
    toast(t("toast.sent", { no: before + 1 }));
    setParty("");
    setVehicle("");
    setRows([newRow(rows[0]?.material)]);
    setTried(false);
    partyRef.current?.focus();
  }

  function fill() {
    const ex = EXAMPLES[exampleIdx.current++ % EXAMPLES.length]!;
    setParty(ex.party);
    setVehicle(ex.vehicle);
    setRows(ex.items.map(([m, q, u]) => newRow(m, q, u)));
    setTried(false);
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{t("form.title")}</CardTitle>
        <button
          type="button"
          onClick={fill}
          className="-mr-1 rounded-md px-1.5 py-1 text-sm font-semibold text-primary-strong underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {t("form.fill")}
        </button>
      </CardHeader>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 border-t border-border p-4 md:p-5">
        <Field label={t("form.party")} error={show("party")}>
          {(id, invalid) => (
            <>
              <input
                id={id}
                ref={partyRef}
                list="parties"
                value={party}
                onChange={(e) => setParty(e.target.value)}
                placeholder={t("form.partyPh")}
                aria-invalid={invalid}
                autoComplete="off"
                maxLength={60}
                className={inputClass}
              />
              <datalist id="parties">
                {parties.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label={t("form.vehicle")} error={show("vehicle")}>
          {(id, invalid) => (
            <input
              id={id}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value.toUpperCase())}
              placeholder={t("form.vehiclePh")}
              aria-invalid={invalid}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              className={cn(inputClass, "font-mono tracking-wide placeholder:font-sans placeholder:tracking-normal")}
            />
          )}
        </Field>

        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-semibold text-body">{t("form.material")}</p>
          {rows.map((r, i) => (
            <ItemRow
              key={r.key}
              row={r}
              index={i}
              total={rows.length}
              showErrors={tried}
              onChange={(patch) => patchRow(r.key, patch)}
              onRemove={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}
            />
          ))}
          {rows.length < MAX_ITEMS && (
            <button
              type="button"
              data-testid="add-item"
              onClick={() => setRows((rs) => [...rs, newRow()])}
              className="mt-0.5 self-start rounded-md px-1 py-1.5 text-[15px] font-bold text-primary-strong hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {t("form.addItem")}
            </button>
          )}
        </div>

        <Button type="submit" variant="success" size="xl" className="w-full text-[17px]">
          <PaperPlaneTiltIcon weight="fill" className="size-5" />
          {t("form.approve")}
        </Button>
      </form>
    </Card>
  );
}

type Filter = "all" | "waiting" | "printed" | "dispatched";
const FILTERS: { id: Filter; key: "f.all" | "f.waiting" | "f.printed" | "f.dispatched" }[] = [
  { id: "all", key: "f.all" },
  { id: "waiting", key: "f.waiting" },
  { id: "printed", key: "f.printed" },
  { id: "dispatched", key: "f.dispatched" },
];
const MATCH: Record<Filter, (o: Order) => boolean> = {
  all: () => true,
  waiting: (o) => o.status === "pending",
  printed: (o) => o.status === "printed",
  dispatched: (o) => o.status === "dispatched",
};

export function OfficeOrders({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<Filter>("all");
  const shown = orders.filter(MATCH[filter]); // already newest slip first
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(320px,400px)_1fr] md:gap-6">
      <OrderForm orders={orders} />
      <section aria-labelledby="live-title" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="live-title" className="flex items-center gap-2 text-lg font-bold tracking-[-0.01em]">
            <span className="size-2.5 animate-pulse-dot rounded-full bg-success" />
            {t("live.title")}
          </h2>
          <div role="group" aria-label={t("live.filter")} className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              const n = orders.filter(MATCH[f.id]).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`filter-${f.id}`}
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition-colors",
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-input bg-card text-body hover:bg-surface",
                  )}
                >
                  {t(f.key)}
                  <span className={cn("tnum text-xs font-semibold", active ? "text-white/70" : "text-muted-foreground")}>{n}</span>
                </button>
              );
            })}
          </div>
        </div>
        {shown.length === 0 ? (
          <Card className="grid place-items-center gap-2 px-6 py-14 text-center">
            <TrayIcon weight="duotone" className="size-10 text-muted-foreground" />
            <p className="text-lg font-bold">{orders.length === 0 ? t("live.empty") : t("live.emptyFilter")}</p>
            {orders.length === 0 && <p className="max-w-xs text-[15px] text-muted-foreground">{t("live.emptySub")}</p>}
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((o) => (
              <OfficeOrderCard key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
