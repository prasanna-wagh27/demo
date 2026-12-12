import { CheckCircleIcon, CircleHalfIcon, HourglassMediumIcon } from "@phosphor-icons/react";
import type { OrderBook, PayState } from "@/lib/books";
import { useI18n } from "@/lib/i18n";
import { PAY_MODES, type PayMode } from "@/lib/store";
import { cn } from "@/lib/utils";

const STYLE: Record<PayState, { badge: string; Icon: typeof CheckCircleIcon }> = {
  paid: { badge: "bg-success-soft text-success-strong ring-success/40", Icon: CheckCircleIcon },
  partial: { badge: "bg-warning-soft text-warning-strong ring-warning/50", Icon: CircleHalfIcon },
  unpaid: { badge: "bg-danger-soft text-danger-strong ring-destructive/30", Icon: HourglassMediumIcon },
};

/** Paid / Part paid / On credit, with the payment mode when the bill was settled at the counter. */
export function PayBadge({ book, className }: { book: Pick<OrderBook, "state" | "modes">; className?: string }) {
  const { t } = useI18n();
  const { badge, Icon } = STYLE[book.state];
  const modes = book.modes.map((m) => t(`pay.${m}`)).join(" + ");
  return (
    <span
      data-testid="pay-badge"
      data-state={book.state}
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] leading-tight font-bold whitespace-nowrap ring-1 ring-inset",
        badge,
        className,
      )}
    >
      <Icon weight="fill" className="size-4" />
      {t(`ps.${book.state}`)}
      {book.state === "paid" && modes ? ` · ${modes}` : ""}
    </span>
  );
}

export type ModeChoice = PayMode | "credit";

/** One-tap payment mode. `credit` (nothing received now) is offered on new orders only. */
export function ModeChips({
  value,
  onChange,
  withCredit = false,
  label,
}: {
  value: ModeChoice;
  onChange: (m: ModeChoice) => void;
  withCredit?: boolean;
  label: string;
}) {
  const { t } = useI18n();
  const choices: ModeChoice[] = withCredit ? ["credit", ...PAY_MODES] : [...PAY_MODES];
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {choices.map((m) => {
        const on = m === value;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            data-testid={`mode-${m}`}
            onClick={() => onChange(m)}
            className={cn(
              "inline-flex h-11 items-center rounded-xl border px-3.5 text-[15px] font-bold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              on ? "border-ink bg-ink text-white" : "border-input bg-card text-body hover:bg-surface",
            )}
          >
            {t(`pay.${m}`)}
          </button>
        );
      })}
    </div>
  );
}
