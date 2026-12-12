import { describe, expect, it } from "vitest";
import { en, mr } from "./translations";

const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("translations", () => {
  const keys = Object.keys(en) as (keyof typeof en)[];

  it("has a non-empty Marathi string for every English key, with the same {placeholders}", () => {
    for (const k of keys) {
      expect(mr[k], k).toBeTruthy();
      expect(vars(mr[k]), k).toBe(vars(en[k]));
    }
    expect(Object.keys(mr)).toHaveLength(keys.length);
  });

  it("drops the tutorial and QA copy", () => {
    const all = [...Object.values(en), ...Object.values(mr)].join("\n");
    for (const gone of [
      "Demo preview",
      "डेमो नमुना",
      "Thermal 80mm",
      "थर्मल",
      "New Approved Order",
      "नवीन मंजूर ऑर्डर",
      "Load exactly",
      "फक्त इतकाच माल भरा",
      "Gate check",
      "गेट तपासणी",
    ]) {
      expect(all, gone).not.toContain(gone);
    }
  });

  it("uses the short office, godown and dispatch-log wording", () => {
    expect([en["sum.approved"], en["sum.pending"], en["tab.orders"], en["tab.log"]]).toEqual(["Approved", "Pending", "Orders", "Dispatch Log"]);
    expect([mr["sum.approved"], mr["sum.pending"], mr["tab.orders"], mr["tab.log"]]).toEqual(["मंजूर", "बाकी", "ऑर्डर", "डिस्पॅच नोंद"]);
    expect([en["st.pending"], en["st.printed"], en["st.dispatched"]]).toEqual(["Pending", "Printed", "Dispatched"]);
    expect([mr["st.pending"], mr["st.printed"], mr["st.dispatched"]]).toEqual(["बाकी", "प्रिंट झाली", "रवाना"]);
    expect([en["f.all"], en["f.waiting"], en["f.printed"], en["f.dispatched"]]).toEqual(["All", "Pending", "Printed", "Dispatched"]);
    expect([mr["f.all"], mr["f.waiting"], mr["f.printed"], mr["f.dispatched"]]).toEqual(["सर्व", "बाकी", "प्रिंट", "रवाना"]);
    expect([en["log.colSlip"], en["log.colVehicle"], en["log.colItems"], en["log.colOut"]]).toEqual(["Slip & Party", "Vehicle & Photo", "Items", "Time"]);
    expect([mr["log.colSlip"], mr["log.colVehicle"], mr["log.colItems"], mr["log.colOut"]]).toEqual(["स्लिप आणि पार्टी", "गाडी आणि फोटो", "माल", "वेळ"]);
    expect([en["g.moreItems"], mr["g.moreItems"]]).toEqual(["+{n} more", "आणखी {n}"]);
  });

  it("keeps the thermal slip's warning stamp and fields", () => {
    expect(en["slip.only"]).toBe("ONLY APPROVED MATERIAL ALLOWED");
    expect(mr["slip.only"]).toBe("फक्त मंजूर मालच बाहेर सोडावा");
    for (const k of ["slip.no", "slip.time", "slip.party", "slip.vehicle", "slip.approvedAt", "slip.sign"] as const) {
      expect(en[k]).toBeTruthy();
      expect(mr[k]).toBeTruthy();
    }
  });
});
