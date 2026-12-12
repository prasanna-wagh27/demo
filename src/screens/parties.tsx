import { DownloadSimpleIcon, MagnifyingGlassIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { ConfirmModal } from "@/components/confirm";
import { PartyModal } from "@/components/party-modal";
import { PaymentModal } from "@/components/payment-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/segmented";
import { type LedgerRow, type PartyBook, ledgerRows } from "@/lib/books";
import { downloadCsv, statementCsv } from "@/lib/csv";
import { daysBetween, fmtDate, fmtTime, slipNo } from "@/lib/format";
import { useBooks } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/money";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Filter = "all" | "dues" | "clear" | "over";
const FILTERS: { id: Filter; key: "par.fAll" | "par.fDues" | "par.fClear" | "par.fOver" }[] = [
  { id: "all", key: "par.fAll" },
  { id: "dues", key: "par.fDues" },
  { id: "clear", key: "par.fClear" },
  { id: "over", key: "par.fOver" },
];
const MATCH: Record<Filter, (b: PartyBook) => boolean> = {
  all: () => true,
  dues: (b) => b.outstanding > 0,
  clear: (b) => b.outstanding <= 0,
  over: (b) => b.overLimit,
};

/** What the party owes: a plain amount (red when over the limit), an advance in blue, or a quiet "Clear". */
function Balance({ book }: { book: PartyBook }) {
  const { t } = useI18n();
  if (book.outstanding > 0) return <span className={cn("tnum font-semibold", book.overLimit && "text-danger-strong")}>{fmtMoney(book.outstanding)}</span>;
  if (book.outstanding < 0) return <span className="tnum font-medium text-info-strong">{t("par.advance", { amt: fmtMoney(-book.outstanding) })}</span>;
  return <span className="text-muted-foreground">{t("par.clear")}</span>;
}

function PartyRow({ book, now, onOpen }: { book: PartyBook; now: number; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const days = book.oldestDueAt !== undefined && book.outstanding > 0 ? daysBetween(book.oldestDueAt, now) : null;
  const oldest = days === null ? "" : days === 0 ? t("par.today") : t("par.days", { n: days });
  const late = days !== null && days >= 15;
  const last = book.lastPaymentAt ? fmtDate(book.lastPaymentAt, lang) : t("par.neverPaid");
  return (
    <li>
      <button
        type="button"
        data-testid={`party-${book.party.key}`}
        onClick={onOpen}
        className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 text-left hover:bg-surface focus-visible:bg-surface focus-visible:outline-none md:grid-cols-[1fr_8rem_9rem_8rem]"
      >
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{book.party.name}</span>
          <span className="tnum block truncate text-[13px] text-muted-foreground">
            {book.party.phone || t("par.noPhone")}
            <span className="md:hidden"> · {last}</span>
          </span>
        </span>
        <span className="hidden text-sm text-muted-foreground md:block">{last}</span>
        <span className={cn("hidden text-sm md:block", late ? "font-medium text-danger-strong" : "text-muted-foreground")}>{oldest}</span>
        <span className="text-right text-[15px]">
          <Balance book={book} />
          {/* Phones: a hint line only when something needs attention. Desktop has its own columns. */}
          {(book.overLimit || late) && (
            <span className="block text-xs font-medium text-danger-strong md:hidden">{book.overLimit ? t("par.over") : t("par.late", { n: days ?? 0 })}</span>
          )}
          {book.overLimit && <span className="hidden text-xs font-medium text-danger-strong md:block">{t("par.over")}</span>}
        </span>
      </button>
    </li>
  );
}

/** Statement for one party: three numbers, three actions, then the ledger newest first. */
function PartyDetail({ partyKey, onClose }: { partyKey: string | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const books = useBooks();
  const book = partyKey ? books.byParty.get(partyKey) : undefined;
  const [pay, setPay] = useState(false);
  const [edit, setEdit] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  const rows = useMemo(() => (book ? ledgerRows(book, books).reverse() : []), [book, books]);
  const removing = book?.payments.find((p) => p.id === remove);
  const slipOf = (id: string | undefined) => (id ? book?.orders.find((o) => o.id === id)?.no : undefined);
  const used = book && book.party.limit > 0 ? Math.max(0, book.outstanding) / book.party.limit : null;

  const detail = (r: LedgerRow) => {
    if (r.kind === "opening") return <span className="font-medium">{t("par.opening")}</span>;
    if (r.kind === "order") {
      return (
        <>
          <span className="font-medium">{t("par.slip", { no: slipNo(r.order.no) })}</span>
          <span className={cn("block text-xs", r.book.due > 0 ? "text-danger-strong" : "text-muted-foreground")}>
            {r.book.due > 0 ? t("o.dueLeft", { amt: fmtMoney(r.book.due) }) : t("par.paid")}
          </span>
        </>
      );
    }
    const no = slipOf(r.payment.orderId);
    return (
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="font-medium">{t(`pay.${r.payment.mode}`)}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[no ? slipNo(no) : "", r.payment.ref].filter(Boolean).join(" · ")}
          </span>
        </span>
        <button
          type="button"
          aria-label={t("par.undo")}
          title={t("par.undo")}
          onClick={() => setRemove(r.payment.id)}
          className="-my-1 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground/70 hover:bg-danger-soft hover:text-danger-strong"
        >
          <TrashIcon className="size-4" />
        </button>
      </span>
    );
  };

  return (
    <>
      <Modal open={!!book} onOpenChange={(o) => !o && onClose()} title={book?.party.name ?? ""} description={book?.party.phone || undefined} closeLabel={t("par.close")} className="max-w-2xl">
        {book && (
          <div className="flex flex-col gap-4 pt-1 pb-2">
            <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border">
              {[
                { k: "pd-billed", label: t("par.billed"), v: fmtMoney(book.billed + book.party.opening), tone: "" },
                { k: "pd-received", label: t("par.received"), v: fmtMoney(book.received), tone: "" },
                { k: "pd-balance", label: t("par.toCollect"), v: fmtMoney(book.outstanding), tone: book.overLimit ? "text-danger-strong" : "" },
              ].map((x) => (
                <div key={x.k} className="min-w-0 px-3 py-2.5">
                  <p className="truncate text-xs text-muted-foreground">{x.label}</p>
                  <p data-testid={x.k} className={cn("tnum mt-0.5 truncate text-[17px] font-semibold", x.tone)}>
                    {x.v}
                  </p>
                </div>
              ))}
            </div>
            {used !== null && (
              <div>
                <div className="h-1 rounded-full bg-muted" role="img" aria-label={`${Math.round(used * 100)}%`}>
                  <div className={cn("h-full rounded-full", used > 1 ? "bg-destructive" : used > 0.8 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, used * 100)}%` }} />
                </div>
                <p className={cn("mt-1 text-xs", book.overLimit ? "font-medium text-danger-strong" : "text-muted-foreground")}>
                  {t("par.limit", { amt: fmtMoney(book.party.limit) })} · {t("par.usedPct", { pct: Math.round((used as number) * 100) })}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => setPay(true)} data-testid="record-payment">
                {t("par.record")}
              </Button>
              <Button variant="outline" onClick={() => setEdit(true)}>
                <PencilSimpleIcon className="size-4" />
                {t("par.edit")}
              </Button>
              <Button
                variant="ghost"
                className="text-body"
                onClick={() => {
                  downloadCsv(`statement-${book.party.key.replace(/[^a-z0-9]+/g, "-")}.csv`, statementCsv(book, books));
                  toast(t("par.csv"));
                }}
              >
                <DownloadSimpleIcon className="size-4" />
                <span className="hidden sm:inline">{t("par.csv")}</span>
                <span className="sr-only sm:hidden">{t("par.csv")}</span>
              </Button>
            </div>

            <div>
              <h3 className="mb-1 text-sm font-semibold text-muted-foreground">{t("par.statement")}</h3>
              <div className="hidden grid-cols-[4.5rem_1fr_6.5rem_6.5rem] gap-3 border-b border-border px-1 pb-1.5 text-xs text-muted-foreground sm:grid">
                <span>{t("par.colDate")}</span>
                <span>{t("par.colDetail")}</span>
                <span className="text-right">{t("par.colDebit")} / {t("par.colCredit")}</span>
                <span className="text-right">{t("par.colBalance")}</span>
              </div>
              <ul className="divide-y divide-border" data-testid="statement">
                {rows.map((r) => (
                  <li key={r.kind === "order" ? r.order.id : r.kind === "payment" ? r.payment.id : "opening"} className="grid grid-cols-[3.25rem_1fr_auto] items-start gap-x-3 px-1 py-2.5 text-sm sm:grid-cols-[4.5rem_1fr_6.5rem_6.5rem]">
                    <span className="tnum text-muted-foreground" title={r.kind === "opening" ? undefined : fmtTime(r.at)}>
                      {r.kind === "opening" ? "" : fmtDate(r.at, lang)}
                    </span>
                    <span className="min-w-0">{detail(r)}</span>
                    <span className={cn("tnum text-right", r.credit ? "font-medium text-info-strong" : "font-medium")}>
                      {r.credit ? `− ${fmtMoney(r.credit)}` : fmtMoney(r.debit)}
                      <span className="block text-xs font-normal text-muted-foreground sm:hidden">{fmtMoney(r.balance)}</span>
                    </span>
                    <span className="tnum hidden text-right text-muted-foreground sm:block">{fmtMoney(r.balance)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
      <PaymentModal book={book} open={pay} onOpenChange={setPay} />
      {book && <PartyModal party={book.party} open={edit} onOpenChange={setEdit} />}
      <ConfirmModal
        open={!!removing}
        onOpenChange={(o) => !o && setRemove(null)}
        title={t("par.undoYes")}
        body={t("par.undoConfirm", { amt: fmtMoney(removing?.amount ?? 0) })}
        yes={t("par.undoYes")}
        no={t("o.keep")}
        onYes={() => {
          if (removing) sync.dispatch({ type: "unpay", id: removing.id, at: Date.now() });
          toast(t("toast.payRemoved"));
        }}
      />
    </>
  );
}

export function PartiesScreen({ now, open, onOpen }: { now: number; open: string | null; onOpen: (key: string | null) => void }) {
  const { t } = useI18n();
  const books = useBooks();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = books.parties.filter(
    (b) => MATCH[filter](b) && (!q || b.party.key.includes(q) || (digits !== "" && b.party.phone.replace(/\D/g, "").includes(digits))),
  );

  return (
    <div className="flex flex-col gap-3">
      <p data-testid="pt-summary" className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
        {books.partiesWithDues === 0 ? (
          t("par.allClear")
        ) : (
          <>
            <span>{t("par.toCollect")}</span>
            <b data-testid="pt-outstanding" className="tnum text-lg font-semibold text-foreground">
              {fmtMoney(books.outstanding)}
            </b>
            <span>· {t("dash.fromParties", { n: books.partiesWithDues })}</span>
          </>
        )}
      </p>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" data-testid="party-search" aria-label={t("par.search")} placeholder={t("par.search")} value={query} onChange={(e) => setQuery(e.target.value)} className={cn(inputClass, "pl-9")} />
        </div>
        <Button onClick={() => setAdding(true)} data-testid="add-party" className="shrink-0">
          <PlusIcon weight="bold" className="size-4" />
          <span className="hidden sm:inline">{t("par.add")}</span>
          <span className="sr-only sm:hidden">{t("par.add")}</span>
        </Button>
      </div>

      <Segmented
        value={filter}
        onChange={setFilter}
        label={t("par.title")}
        testPrefix="pfilter"
        items={FILTERS.map((f) => ({ id: f.id, label: t(f.key), count: books.parties.filter(MATCH[f.id]).length }))}
      />

      {shown.length === 0 ? (
        <Card className="px-6 py-10 text-center text-[15px] text-muted-foreground">{t("par.empty")}</Card>
      ) : (
        <Card>
          <div className="hidden grid-cols-[1fr_8rem_9rem_8rem] gap-x-4 border-b border-border bg-surface px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
            <span>{t("par.colParty")}</span>
            <span>{t("par.colLast")}</span>
            <span>{t("par.colOldest")}</span>
            <span className="text-right">{t("par.colBal")}</span>
          </div>
          <ul className="divide-y divide-border">
            {shown.map((b) => (
              <PartyRow key={b.party.key} book={b} now={now} onOpen={() => onOpen(b.party.key)} />
            ))}
          </ul>
        </Card>
      )}

      <PartyDetail partyKey={open} onClose={() => onOpen(null)} />
      <PartyModal open={adding} onOpenChange={setAdding} />
    </div>
  );
}
