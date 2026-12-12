import { PaperPlaneTiltIcon, TrayIcon, XIcon } from "@phosphor-icons/react";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { OfficeOrderCard } from "@/components/order-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, inputClass, Select } from "@/components/ui/field";
import { type ModeChoice, ModeChips } from "@/components/pay";
import { useBooks } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { defaultRate, fmtMoney, itemTotal, moneyInput, parseMoney } from "@/lib/money";
import { partyKey } from "@/lib/party";
import {
  MATERIAL_KEYS,
  MAX_ITEMS,
  type MaterialKey,
  normalizeVehicle,
  type Order,
  parseQty,
  type PayMode,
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
  /** Rupees per unit, as typed. Follows the price list until the office edits it. */
  rate: string;
}

const priceOf = (material: MaterialKey, unit: Unit) => moneyInput(defaultRate(material, unit));

const newRow = (material: MaterialKey = "cement_opc53", qty = "", unit: Unit = unitOf(material)): Row => ({
  key: uid(),
  material,
  qty,
  unit,
  rate: priceOf(material, unit),
});

const EXAMPLES: {
  party: string;
  vehicle: string;
  items: [MaterialKey, string, Unit][];
  mode: ModeChoice;
  /** Rupees received now; blank means the full bill. */
  received?: string;
}[] = [
  {
    party: "Deshmukh Developers",
    vehicle: "MH-14-GH-8812",
    mode: "upi",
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
    mode: "credit",
    items: [
      ["bricks_red", "2000", "piece"],
      ["cement_ppc", "30", "bag"],
    ],
  },
  {
    party: "Gaikwad Constructions",
    vehicle: "MH-13-DE-6074",
    mode: "cash",
    received: "50000",
    items: [
      ["metal_20", "3", "brass"],
      ["sand_crush", "1.5", "brass"],
      ["steel_tmt8", "1.2", "ton"],
    ],
  },
];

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
  const rate = parseMoney(row.rate);
  const units = unitsOf(row.material);
  const invalid = showErrors && qtyNum === null;
  const rateBad = showErrors && rate === null;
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
              onChange({ material: m, unit: unitOf(m), rate: priceOf(m, unitOf(m)) });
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
              onChange={(e) => onChange({ unit: e.target.value as Unit, rate: priceOf(row.material, e.target.value as Unit) })}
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
      <div className="flex items-center gap-2 pr-11 pl-0.5 text-[13.5px] text-muted-foreground">
        <span>{t("form.rate")}</span>
        <span className="relative">
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 font-bold">₹</span>
          <input
            aria-label={`${t("form.rate")} ${n}`}
            value={row.rate}
            onChange={(e) => onChange({ rate: e.target.value })}
            aria-invalid={rateBad}
            inputMode="decimal"
            autoComplete="off"
            maxLength={10}
            className="tnum h-9 w-24 rounded-lg border border-input bg-card pr-2 pl-6 text-[14px] font-bold text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive"
          />
        </span>
        <span>{t("form.rateUnit", { unit: unit(row.unit, 1) })}</span>
        <span className="tnum ml-auto text-[15px] font-bold text-foreground" data-testid="line-total">
          {qtyNum !== null && rate !== null ? fmtMoney(itemTotal({ qty: qtyNum, rate })) : "–"}
        </span>
      </div>
      {rateBad && (
        <p role="alert" className="text-sm font-medium text-danger-strong">
          {t("err.rate")}
        </p>
      )}
    </div>
  );
}

function OrderForm() {
  const { t } = useI18n();
  const toast = useToast();
  const books = useBooks();
  const [party, setParty] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [mode, setMode] = useState<ModeChoice>("credit");
  const [received, setReceived] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const partyRef = useRef<HTMLInputElement>(null);
  const exampleIdx = useRef(0);

  const parties = useMemo(() => books.parties.map((b) => b.party.name).slice(0, 40), [books]);
  // Vehicle is optional: blank is fine, but if something is typed it must be a real plate.
  const normVehicle = vehicle.trim() ? normalizeVehicle(vehicle) : "";

  // Lines whose quantity and rate are both valid add up to the bill; the form shows it live.
  const lines = rows.map((r) => ({ material: r.material, unit: r.unit, qty: parseQty(r.qty), rate: parseMoney(r.rate) }));
  const total = lines.reduce((n, l) => n + (l.qty !== null && l.rate !== null ? itemTotal({ qty: l.qty, rate: l.rate }) : 0), 0);
  const billOk = lines.every((l) => l.qty !== null && l.rate !== null);

  // "Received now" follows the bill until the office types a different amount.
  const receivedText = received ?? (total > 0 ? moneyInput(total) : "");
  const receivedPaise = parseMoney(receivedText);
  const takesMoney = mode !== "credit";
  const receivedBad = takesMoney && billOk && (receivedPaise === null || receivedPaise > total);
  const known = books.byParty.get(partyKey(party));
  const owed = known && known.outstanding > 0 ? known.outstanding : 0;
  const onCredit = total - (takesMoney ? Math.min(receivedPaise ?? 0, total) : 0);
  const overLimit = !!known && known.party.limit > 0 && billOk && known.outstanding + onCredit > known.party.limit;

  const errors = {
    party: party.trim() ? undefined : t("err.party"),
    vehicle: normVehicle === null ? t("err.vehicle") : undefined,
    received: receivedBad ? t("err.received", { max: fmtMoney(total) }) : undefined,
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : undefined);
  const patchRow = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errors.party || errors.vehicle || errors.received || normVehicle === null || !billOk) return;
    const before = sync.getState().seq;
    const pay = takesMoney && receivedPaise !== null ? { mode: mode as PayMode, amount: receivedPaise } : undefined;
    sync.dispatch({
      type: "approve",
      id: uid(),
      at: Date.now(),
      party,
      vehicle: normVehicle,
      items: lines.map((l) => ({ material: l.material, unit: l.unit, qty: l.qty as number, rate: l.rate as number })),
      pay,
    });
    toast(t("toast.sent", { no: before + 1 }));
    setParty("");
    setVehicle("");
    setRows([newRow(rows[0]?.material)]);
    setMode("credit");
    setReceived(null);
    setTried(false);
    partyRef.current?.focus();
  }

  function fill() {
    const ex = EXAMPLES[exampleIdx.current++ % EXAMPLES.length]!;
    setParty(ex.party);
    setVehicle(ex.vehicle);
    setRows(ex.items.map(([m, q, u]) => newRow(m, q, u)));
    setMode(ex.mode);
    setReceived(ex.received ?? null);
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
        {owed > 0 && (
          <p data-testid="party-owes" className={cn("-mt-2 text-sm font-semibold", overLimit ? "text-danger-strong" : "text-muted-foreground")}>
            {t("form.partyDue", { amt: fmtMoney(owed) })}
          </p>
        )}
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

        <div className="flex flex-col gap-3 rounded-xl bg-surface p-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-body">{t("form.total")}</p>
            <p data-testid="order-total" className="tnum text-2xl font-extrabold tracking-[-0.02em]">
              {billOk ? fmtMoney(total) : "–"}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-[15px] font-semibold text-body">{t("form.payment")}</p>
            <ModeChips value={mode} onChange={setMode} withCredit label={t("form.payment")} />
          </div>
          {takesMoney ? (
            <Field label={t("form.received")} error={show("received")}>
              {(id, invalid) => (
                <input
                  id={id}
                  data-testid="received"
                  value={receivedText}
                  onChange={(e) => setReceived(e.target.value)}
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={12}
                  aria-invalid={invalid}
                  className={cn(inputClass, "tnum font-bold")}
                />
              )}
            </Field>
          ) : (
            <p className="text-sm text-muted-foreground">{t("form.creditNote")}</p>
          )}
          {takesMoney && billOk && !receivedBad && onCredit > 0 && (
            <p className="text-sm font-semibold text-warning-strong">{t("o.dueLeft", { amt: fmtMoney(onCredit) })}</p>
          )}
          {overLimit && known && (
            <p role="status" className="text-sm font-semibold text-danger-strong">
              {t("form.partyOver", { amt: fmtMoney(known.party.limit) })}
            </p>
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
      <OrderForm />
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
