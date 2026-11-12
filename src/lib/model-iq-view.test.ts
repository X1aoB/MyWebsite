import { describe, expect, it } from "vitest";
import type { ModelIqRow } from "./model-iq";
import { modelIqFamilies, modelIqFamily, modelIqPassRate, selectModelIqRows } from "./model-iq-view";

const row = (key: string, label: string, score: number, passed: number, tasks = 10): ModelIqRow => ({
  key, label, model: label.toLowerCase(), score, passed, tasks, date: "2026-09-09", status: "ok", reasoningEffort: "high"
});

describe("Model IQ filtering and sorting", () => {
  const rows = [row("a", "Sol A", 110, 5), row("b", "Astra B", 100, 9), row("c", "Luna C", 100, 8)];

  it("sorts on the selected metric and preserves the original snapshot", () => {
    expect(selectModelIqRows(rows, "all", "score", "en").map(({ key }) => key)).toEqual(["a", "b", "c"]);
    expect(selectModelIqRows(rows, "all", "pass-rate", "en").map(({ key }) => key)).toEqual(["b", "c", "a"]);
    expect(selectModelIqRows(rows, "all", "name", "en").map(({ key }) => key)).toEqual(["b", "c", "a"]);
    expect(rows.map(({ key }) => key)).toEqual(["a", "b", "c"]);
  });

  it("recognizes GPT groups, filters by family, and keeps unknown models in Other", () => {
    expect(modelIqFamily(rows[1])).toBe("gpt-6");
    expect(selectModelIqRows(rows, "gpt-5.6", "score", "en")).toEqual([rows[0], rows[2]]);
    expect(modelIqFamily(row("unknown", "Future model", 0, 0))).toBe("other");
  });

  it("handles missing tasks and resolves metric ties deterministically", () => {
    expect(modelIqPassRate(row("zero", "Zero", 90, 0, 0))).toBe(0);
    const tied = [row("b", "Same", 100, 8), row("a", "Same", 100, 8)];
    expect(selectModelIqRows(tied, "all", "score", "en").map(({ key }) => key)).toEqual(["a", "b"]);
  });

  it("filters by reasoning effort after applying the model group", () => {
    expect(selectModelIqRows(rows, "gpt-5.6", "score", "en", "high").map(({ key }) => key)).toEqual(["a", "c"]);
  });

  it("keeps GPT-6.1, GPT-6 and future versions in their own groups", () => {
    const versions = [row("new", "GPT-6.1 Sol", 120, 0), row("six", "GPT-6 Luna", 110, 0), row("old", "GPT-5.6 Terra", 100, 0), row("future", "GPT-7 Sol", 125, 0)];
    expect(modelIqFamilies(versions)).toEqual(["gpt-7", "gpt-6.1", "gpt-6", "gpt-5.6"]);
    expect(selectModelIqRows(versions, "gpt-6.1", "score", "en").map(({ key }) => key)).toEqual(["new"]);
    expect(modelIqFamily(row("encoded", "gpt_6_1_terra", 100, 0))).toBe("gpt-6.1");
    expect(modelIqFamily(row("compact", "gpt-56-sol", 100, 0))).toBe("gpt-5.6");
  });
});
