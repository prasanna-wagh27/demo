import { fmtQty, fmtTime, slipNo } from "@/lib/format";
import { MATERIALS, type MaterialKey, type Order } from "@/lib/store";
import { DICTIONARIES } from "@/lib/translations";

const UNIT_KEY = { bag: "unit.bag", brass: "unit.brass", ton: "unit.ton", piece: "unit.piece" } as const;
const UNIT_KEY_PLURAL = { bag: "unit.bags", brass: "unit.brass", ton: "unit.ton", piece: "unit.pieces" } as const;

function both(m: MaterialKey, qty: number) {
  const u = MATERIALS[m].unit;
  const k = qty === 1 ? UNIT_KEY[u] : UNIT_KEY_PLURAL[u];
  return {
    mrName: DICTIONARIES.mr[`mat.${m}`],
    enName: DICTIONARIES.en[`mat.${m}`],
    mrQty: `${fmtQty(qty)} ${DICTIONARIES.mr[k]}`,
    enQty: `${fmtQty(qty)} ${DICTIONARIES.en[k]}`,
  };
}

/**
 * 80mm thermal gate slip. Always bilingual (Marathi + English) whatever the UI language is,
 * so the clerk, the kamgar and the gate guard all read the same paper.
 */
export function Slip({
  order,
  store,
  printedAt,
  copyNo,
}: {
  order: Order;
  store: { en: string; mr: string };
  printedAt: number;
  copyNo: number;
}) {
  const m = both(order.material, order.qty);
  return (
    <div className="slip-paper" data-testid="slip">
      <p lang="mr" style={{ textAlign: "center", fontWeight: 700, fontSize: "1.1em", wordBreak: "break-word" }}>
        {store.en.toUpperCase()}
      </p>
      {store.mr !== store.en && (
        <p lang="mr" style={{ textAlign: "center", wordBreak: "break-word" }}>
          {store.mr}
        </p>
      )}
      <p lang="mr" style={{ textAlign: "center" }}>
        गोदाम डिस्पॅच स्लिप / DISPATCH SLIP
      </p>
      {copyNo > 1 && (
        <p style={{ textAlign: "center", fontWeight: 700, border: "1px solid #000", marginTop: "1.5mm" }}>
          <span lang="mr">प्रत क्र.</span> {copyNo} · DUPLICATE
        </p>
      )}
      <hr />
      <div className="slip-row">
        <span lang="mr">स्लिप क्र. / Slip:</span>
        <span>#{slipNo(order.no)}</span>
      </div>
      <div className="slip-row">
        <span lang="mr">वेळ / Time:</span>
        <span>{fmtTime(printedAt)}</span>
      </div>
      <div className="slip-row">
        <span lang="mr">पार्टी / Party:</span>
        <span>{order.party}</span>
      </div>
      <div className="slip-row">
        <span lang="mr">गाडी / Vehicle:</span>
        <span>{order.vehicle}</span>
      </div>
      <hr />
      <div className="slip-row" style={{ fontSize: "1.2em" }}>
        <span lang="mr" style={{ fontWeight: 700 }}>
          {m.mrName}
        </span>
        <span lang="mr">{m.mrQty}</span>
      </div>
      <div className="slip-row">
        <span>{m.enName}</span>
        <span>{m.enQty}</span>
      </div>
      <hr />
      <div className="slip-approved-box">
        <div lang="mr">फक्त मंजूर मालच बाहेर सोडावा</div>
        <div>ONLY APPROVED MATERIAL ALLOWED</div>
      </div>
      <div className="slip-row" style={{ marginTop: "3mm" }}>
        <span lang="mr">ऑफिस मंजूर ✓ {fmtTime(order.approvedAt)}</span>
      </div>
      <div className="slip-row" style={{ marginTop: "4mm" }}>
        <span lang="mr">कामगार सही:</span>
        <span style={{ flex: 1, borderBottom: "1px solid #000", minWidth: "28mm" }}>&nbsp;</span>
      </div>
    </div>
  );
}
