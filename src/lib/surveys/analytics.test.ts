import { describe, expect, it } from "vitest";
import { countedResponses } from "./analytics";

describe("countedResponses", () => {
  const regs = [
    { id: "came", status: "attended" },
    { id: "left", status: "withdrawn" },
    { id: "denied", status: "denied" },
    { id: "coming", status: "registered" },
  ];
  const rows = ["came", "left", "denied", "coming", "unknown"].map((registration_id) => ({
    registration_id,
  }));

  it("drops answers from people who withdrew or were turned away", () => {
    expect(countedResponses(rows, regs).map((r) => r.registration_id)).toEqual([
      "came",
      "coming",
      "unknown",
    ]);
  });
});
