import { PaperPlaneTiltIcon, PlusIcon, SparkleIcon, TrashIcon, TrayIcon } from "@phosphor-icons/react";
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
    party: "Shinde & Sons",
    vehicle: "MH-12-RT-3305",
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
  const unitLabel = unit(row.unit, qtyNum ?? 2);
  return (
    <fieldset
      data-testid="item-row"
      className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-3.5"
    >
      <legend className="sr-only">{t("form.item", { n: index + 1 })}</legend>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-bold text-body">
          <span className="tnum grid size-6 place-items-center rounded-full bg-ink text-xs text-white">{index + 1}</span>
          {t("form.item", { n: index + 1 })}
        </span>
        {total > 1 && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("form.removeItem", { n: index + 1 })}
            className="grid size-10 place-items-center rounded-xl text-danger-strong hover:bg-danger-soft"
          >
            <TrashIcon weight="bold" className="size-5" />
          </button>
        )}
      </div>
      <Field label={t("form.material")}>
        {(id) => (
          <Select
            id={id}
            value={row.material}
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
        )}
      </Field>
      <Field label={t("form.qty")} error={showErrors && qtyNum === null ? t("err.qty") : undefined}>
        {(id, invalid) => (
          <div className="relative">
            <input
              id={id}
              value={row.qty}
              onChange={(e) => onChange({ qty: e.target.value })}
              placeholder={t("form.qtyPh")}
              aria-invalid={invalid}
              inputMode="decimal"
              autoComplete="off"
              maxLength={9}
              className={cn(inputClass, "tnum text-lg font-bold", units.length > 1 ? "pr-28" : "pr-24")}
            />
            {units.length > 1 ? (
              <select
                aria-label={t("form.unit")}
                value={row.unit}
                onChange={(e) => onChange({ unit: e.target.value as Unit })}
                className="absolute top-1/2 right-1.5 h-9 -translate-y-1/2 rounded-lg bg-muted px-2 text-sm font-bold text-body outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {units.map((u) => (
                  <option key={u} value={u}>
                    {unit(u, 2)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 rounded-lg bg-muted px-2.5 py-1 text-sm font-bold text-body">
                {unitLabel}
              </span>
            )}
          </div>
        )}
      </Field>
    </fieldset>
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
  const normVehicle = normalizeVehicle(vehicle);
  const errors = {
    party: party.trim() ? undefined : t("err.party"),
    vehicle: normVehicle ? undefined : t("err.vehicle"),
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : undefined);
  const patchRow = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    const items = rows.map((r) => ({ material: r.material, qty: parseQty(r.qty), unit: r.unit }));
    if (errors.party || errors.vehicle || !normVehicle || items.some((i) => i.qty === null)) return;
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
      <CardHeader>
        <CardTitle>{t("form.title")}</CardTitle>
        <Button variant="ghost" size="sm" className="-mr-2 text-primary-strong hover:bg-primary-soft" onClick={fill}>
          <SparkleIcon weight="fill" />
          {t("form.fill")}
        </Button>
      </CardHeader>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 border-t border-border p-5">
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
              className={cn(inputClass, "font-mono tracking-wide")}
            />
          )}
        </Field>

        <div className="flex flex-col gap-3">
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
              className="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 text-[15px] font-bold text-primary-strong hover:bg-primary-soft"
            >
              <PlusIcon weight="bold" className="size-4" />
              {t("form.addItem")}
            </button>
          )}
        </div>

        <Button type="submit" variant="success" size="xl" className="w-full text-[17px]">
          <PaperPlaneTiltIcon weight="fill" className="size-5" />
          {t("form.approve")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">{t("form.hint")}</p>
      </form>
    </Card>
  );
}

export function OfficeOrders({ orders }: { orders: Order[] }) {
  const { t } = useI18n();
  const live = orders;
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(320px,400px)_1fr] md:gap-6">
      <OrderForm orders={orders} />
      <section aria-labelledby="live-title" className="min-w-0">
        <h2 id="live-title" className="mb-3 flex items-center gap-2 text-lg font-bold tracking-[-0.01em]">
          <span className="size-2.5 animate-pulse-dot rounded-full bg-success" />
          {t("live.title")}
        </h2>
        {live.length === 0 ? (
          <Card className="grid place-items-center gap-2 px-6 py-14 text-center">
            <TrayIcon weight="duotone" className="size-10 text-muted-foreground" />
            <p className="text-lg font-bold">{t("live.empty")}</p>
            <p className="max-w-xs text-[15px] text-muted-foreground">{t("live.emptySub")}</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {live.map((o) => (
              <OfficeOrderCard key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
