import { describe, it, expect } from "vitest";
import { computeOrderAmounts } from "../src/lib/money";
import { canTransition, assertTransition } from "../src/lib/orderState";
describe("platform fee", () => {
  it("customer pays +20%, seller keeps full listing price", () => {
    const a = computeOrderAmounts(1000);
    expect(a).toEqual({ listingCents: 1000, surchargeCents: 200, totalCents: 1200, sellerEarningsCents: 1000, platformFeeCents: 200 });
  });
  it("scales with quantity and rounds to cents", () => {
    expect(computeOrderAmounts(333, 3).surchargeCents).toBe(200);
    expect(computeOrderAmounts(999).totalCents).toBe(1199);
  });
  it("rejects bad input", () => {
    expect(() => computeOrderAmounts(0)).toThrow(); expect(() => computeOrderAmounts(10.5)).toThrow();
    expect(() => computeOrderAmounts(100, 1, 20000)).toThrow();
  });
});
describe("order state machine", () => {
  it("allows the happy path", () => { expect(canTransition("pending_payment","paid")).toBe(true); expect(canTransition("paid","delivered")).toBe(true); expect(canTransition("delivered","completed")).toBe(true); });
  it("blocks illegal jumps and terminal exits", () => {
    expect(() => assertTransition("pending_payment","completed")).toThrow();
    expect(() => assertTransition("completed","refunded")).toThrow();
  });
});
