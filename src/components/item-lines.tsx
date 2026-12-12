import { fmtQty } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Item } from "@/lib/store";
import { cn } from "@/lib/utils";

const SIZES = {
  // Godown: read at arm's length in sunlight.
  xl: { name: "text-xl leading-tight font-bold", qty: "text-[28px] leading-none font-black", row: "py-3" },
  md: { name: "text-[16px] leading-snug font-semibold", qty: "text-[16px] leading-snug font-extrabold", row: "py-1.5" },
  sm: { name: "text-[14px] leading-snug", qty: "text-[14px] leading-snug font-bold", row: "py-1" },
} as const;

/**
 * Every approved line under one slip, stacked with its exact quantity and unit.
 * Same layout for one item or many: name on the left, bold quantity on the right.
 */
export function ItemLines({
  items,
  size = "md",
  muted = false,
  className,
}: {
  items: Item[];
  size?: keyof typeof SIZES;
  muted?: boolean;
  className?: string;
}) {
  const { material, unit } = useI18n();
  const z = SIZES[size];
  return (
    <ol className={cn("divide-y divide-border", muted && "line-through opacity-70", className)} data-testid="item-lines">
      {items.map((it, i) => (
        // Lines have no id: order and content are immutable once approved.
        // biome-ignore lint/suspicious/noArrayIndexKey: static list
        <li key={i} className={cn("flex items-baseline gap-3", z.row)}>
          <span className={cn("min-w-0 flex-1 break-words", z.name)}>{material(it.material)}</span>
          <span className={cn("tnum shrink-0 text-right tracking-[-0.02em]", z.qty)}>
            {fmtQty(it.qty)} <span className="font-bold">{unit(it.unit, it.qty)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** One-line summary for compact rows: "50 Bags Cement OPC 53 +2 more". */
export function ItemSummary({ items }: { items: Item[] }) {
  const { t, material, unit } = useI18n();
  const [first, ...rest] = items;
  if (!first) return null;
  return (
    <>
      {fmtQty(first.qty)} {unit(first.unit, first.qty)} {material(first.material)}
      {rest.length > 0 && <span className="font-semibold"> {t("g.moreItems", { n: rest.length })}</span>}
    </>
  );
}
