import { describe, expect, it } from "vitest";
import {
  buildModelIqSnapshot,
  mergeModelIqSummaries,
  parseModelIqSnapshot,
  parseModelIqSummary,
  parseModelIqTrends,
  parseRadarEfficiency
} from "./model-iq";

describe("Model IQ snapshot normalization", () => {
  it("normalizes Radar points and keeps model metrics", () => {
    const summary = parseRadarEfficiency({
      source_updated_at: "2026-09-21T08:17:05Z",
      points: [
        { model: "gpt-6-astra", effort: "high", iq: 109.6, passed: 120, total: 150, average_price_usd: 0.12, runs_total: 220 }
      ]
    });
    expect(summary?.rows[0]).toMatchObject({ label: "GPT-6-Astra", model: "gpt-6-astra", score: 109.6, passRate: 0.8, source: "radar" });
  });

  it("prefers Radar when the legacy feed has the same model and effort", () => {
    const radar = parseRadarEfficiency({ source_updated_at: "2026-09-21T00:00:00Z", points: [{ model: "gpt-5.6-sol", effort: "max", iq: 111, passed: 9, total: 10 }] });
    const current = parseModelIqSummary({ model_iq: { updated_at: "2026-09-20T00:00:00Z", comparisons: { sol: { label: "Sol", model: "gpt-5.6-sol", reasoning_effort: "max", latest: { date: "2026-09-20T00:00:00Z", score: 101, passed: 8, tasks: 10 } } } } });
    const merged = mergeModelIqSummaries(radar, current);
    expect(merged?.rows).toHaveLength(1);
    expect(merged?.rows[0]).toMatchObject({ score: 111, source: "radar" });
  });

  it("keeps an unavailable snapshot valid when both sources fail", () => {
    const snapshot = buildModelIqSnapshot(null, null, [
      { name: "Radar", url: "https://example.test/radar", status: "timeout" },
      { name: "Current", url: "https://example.test/current", status: "error" }
    ], "2026-09-21T09:00:00Z");
    expect(snapshot.status).toBe("unavailable");
    expect(parseModelIqSnapshot(snapshot)).toMatchObject({ status: "unavailable", rows: [] });
  });

  it("reads valid_tasks from the published historical data file", () => {
    expect(parseRadarEfficiency({ points: [{ model: "gpt-6-astra", effort: "high", iq: 100, passed: 80, valid_tasks: 120 }] })?.rows[0].tasks).toBe(120);
  });

  it("includes latest when comparisons omit its model configuration", () => {
    const latest = { date: "2026-09-13T00:00:00Z", score: 110.3, model: "gpt-5.6-sol", reasoning_effort: "max", passed: 82, tasks: 112 };
    const summary = parseModelIqSummary({ model_iq: { latest, comparisons: { high: { label: "GPT-5.6 Sol high", model: "gpt-5.6-sol", reasoning_effort: "high", latest: { ...latest, reasoning_effort: "high", score: 98.2 } } } } });
    expect(summary?.rows).toHaveLength(2);
    expect(summary?.rows[0]).toMatchObject({ label: "GPT-5.6 Sol", reasoningEffort: "max", score: 110.3 });
  });

  it("uses one latest four-task batch without mixing task sets or older missing configs", () => {
    const summary = parseModelIqTrends({ schema: "intelligence-trends/1", batches: [
      { id: "old", protocol: "codex-four-weighted-150-v2", score_max: 150, completed_at: "2026-11-10T00:00:00Z", points: [{ model: "gpt-6-astra", effort: "max", score: 140 }] },
      { id: "new", protocol: "codex-four-weighted-150-v2", score_max: 150, completed_at: "2026-11-12T00:00:00Z", points: [{ model: "gpt-6.1-sol", effort: "high", score: 135 }, { model: "broken", effort: "high", score: 151 }] },
      { id: "other", protocol: "unrelated", score_max: 150, completed_at: "2026-11-13T00:00:00Z", points: [{ model: "other", effort: "max", score: 150 }] }
    ] });
    expect(summary?.rows).toHaveLength(1);
    expect(summary?.rows[0]).toMatchObject({ model: "gpt-6.1-sol", score: 135, benchmark: "four-task-150", roundId: "new" });
    const legacy = parseModelIqSummary({ model_iq: { latest: { model: "gpt-6.1-sol", date: "2026-09-01", score: 90, reasoning_effort: "high", passed: 9, tasks: 10 } } });
    const snapshot = buildModelIqSnapshot(null, legacy, [], "2026-11-12T01:00:00Z", summary);
    expect(snapshot.rows).toHaveLength(2);
    expect(parseModelIqSnapshot(snapshot)?.rows.map((row) => row.benchmark)).toEqual(["four-task-150", "legacy-iq"]);
    expect(parseModelIqTrends({ schema: "unknown", batches: [] })).toBeNull();
  });
});
