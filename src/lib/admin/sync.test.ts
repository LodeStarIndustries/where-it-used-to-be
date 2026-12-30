import { describe, expect, it } from "vitest";
import { checkCsv, CSV_COLUMNS } from "./csv";
import type { PlaceInput } from "./place-schema";
import { PIN_KEPT, planImport, type ExistingPlace } from "./sync";

const header = CSV_COLUMNS.join(",");
const blank: PlaceInput = {
  name: "",
  category: "bar",
  addressText: null,
  lat: null,
  lng: null,
  currentUse: null,
  neighbourhood: null,
  yearOpened: null,
  yearClosed: null,
  era: null,
  fact: null,
  difficulty: null,
  sources: [],
  notes: null,
};
const existing = (id: string, p: Partial<PlaceInput>, siblings: string[] = []): ExistingPlace => ({
  id,
  siteId: `site-${id}`,
  siteSiblings: siblings,
  place: { ...blank, ...p },
});
const rows = (...lines: string[]) => checkCsv([header, ...lines].join("\n"), { allowTestNames: true }).rows;

describe("planImport", () => {
  it("sorts rows into new, changed and unchanged, matching names without case", () => {
    const plan = planImport(
      rows(
        "Brand New,bar,,,,,,,,,,,,,,,,,",
        "old tavern,bar,,,,,,,,,A new fact.,,,,,,,,",
        "Same Diner,restaurant,,,,,,,,,,,,,,,,,",
      ),
      [
        existing("a", { name: "Old Tavern", category: "bar", fact: "Old fact." }),
        existing("b", { name: "Same Diner", category: "restaurant" }),
      ],
    );
    expect(plan.map((p) => p.kind)).toEqual(["new", "update", "same"]);
    const update = plan[1];
    if (update.kind !== "update") throw new Error();
    expect(update.id).toBe("a");
    expect(update.changes).toEqual(["name", "fact"]);
    expect(update.place.fact).toBe("A new fact.");
  });

  it("keeps the admin's pin and other values when the sheet's cells are blank", () => {
    const plan = planImport(rows("Pinned,bar,,,,,,1990,,,,,,,,,,,"), [
      existing("a", { name: "Pinned", lat: 45.27, lng: -66.06, fact: "Kept.", sources: [{ label: "S", url: "https://a.ca" }] }),
    ]);
    const p = plan[0];
    if (p.kind !== "update") throw new Error(p.kind);
    expect(p.changes).toEqual(["years"]);
    expect(p.place).toMatchObject({ lat: 45.27, lng: -66.06, fact: "Kept.", yearOpened: 1990 });
    expect(p.place.sources).toHaveLength(1);
    expect(p.warnings.some((w) => w.startsWith("Needs a pin"))).toBe(false);
  });

  it("never moves an existing pin, and says so when the sheet's coordinates differ", () => {
    const plan = planImport(rows("Moved,bar,,45.28,-66.05,,,,,,,,,,,,,,", "Matching,bar,,45.27,-66.06,,,,,,,,,,,,,,"), [
      existing("a", { name: "Moved", lat: 45.27, lng: -66.06 }),
      existing("b", { name: "Matching", lat: 45.27, lng: -66.06 }),
    ]);
    const [moved, matching] = plan;
    if (moved.kind !== "same" || matching.kind !== "same") throw new Error(`${moved.kind} ${matching.kind}`);
    expect(moved.warnings.some((w) => w.startsWith(PIN_KEPT))).toBe(true);
    expect(matching.warnings).toEqual([]);
  });

  it("keeps the admin's pin while still applying the row's other changes", () => {
    const plan = planImport(rows("Moved,bar,,45.28,-66.05,,,1990,,,,,,,,,,,"), [
      existing("a", { name: "Moved", lat: 45.27, lng: -66.06 }),
    ]);
    const p = plan[0];
    if (p.kind !== "update") throw new Error(p.kind);
    expect(p.changes).toEqual(["years"]);
    expect(p.place).toMatchObject({ lat: 45.27, lng: -66.06, yearOpened: 1990 });
  });

  it("pins a place that has no pin from the sheet, and warns about shared sites", () => {
    const plan = planImport(rows("Unpinned,bar,,45.28,-66.05,,,,,,,,,,,,,,"), [
      existing("a", { name: "Unpinned" }, ["Next Door Cafe"]),
    ]);
    const p = plan[0];
    if (p.kind !== "update") throw new Error(p.kind);
    expect(p.changes).toEqual(["pin"]);
    expect(p.place).toMatchObject({ lat: 45.28, lng: -66.05 });
    expect(p.warnings.join(" ")).toContain("Next Door Cafe");
    expect(p.warnings.some((w) => w.startsWith(PIN_KEPT))).toBe(false);
  });

  it("refuses a name two database places share, and passes row errors through", () => {
    const plan = planImport(rows("Twin,bar,,,,,,,,,,,,,,,,,", "Bad,spaceship,,,,,,,,,,,,,,,,,"), [
      existing("a", { name: "Twin" }),
      existing("b", { name: "twin" }),
    ]);
    expect(plan[0].kind).toBe("error");
    expect(plan[1].kind).toBe("error");
  });

  it("treats sources stored with their keys in another order as unchanged", () => {
    const stored = { url: "https://a.ca", label: "A" } as unknown as { label: string; url: string };
    const plan = planImport(rows("Kept,bar,,,,,,,,,,,A,https://a.ca,,,,,"), [
      existing("a", { name: "Kept", sources: [stored] }),
    ]);
    expect(plan[0].kind).toBe("same");
  });
});
