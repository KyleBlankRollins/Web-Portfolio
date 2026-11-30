import { describe, expect, it } from "vitest";
import {
  bandScale,
  linearScale,
  niceDomain,
  stackSegments,
  stepDecimals,
  tickStep,
  ticks,
} from "./scales";

describe("linearScale", () => {
  it("maps the domain ends onto the range ends", () => {
    const x = linearScale([-0.2, 0.1], [100, 400]);
    expect(x(-0.2)).toBe(100);
    expect(x(0.1)).toBeCloseTo(400);
    expect(x(0)).toBeCloseTo(300);
  });

  it("maps a zero-width domain to the middle of the range", () => {
    expect(linearScale([1, 1], [0, 10])(1)).toBe(5);
  });

  it("supports a reversed range", () => {
    expect(linearScale([0, 1], [10, 0])(0.25)).toBe(7.5);
  });
});

describe("tickStep and niceDomain", () => {
  it("picks 1, 2 or 5 times a power of ten", () => {
    expect(tickStep(0, 1, 4)).toBe(0.2);
    expect(tickStep(0, 1, 2)).toBe(0.5);
    expect(tickStep(-0.202, 0.074, 5)).toBe(0.05);
    expect(tickStep(0, 1000, 5)).toBe(200);
  });

  it("widens the domain to round steps around the data", () => {
    expect(niceDomain(-0.202, 0.074, 5)).toEqual({
      domain: [-0.25, 0.1],
      step: 0.05,
    });
  });

  it("leaves a domain already on round steps unchanged", () => {
    expect(niceDomain(0, 1, 4).domain).toEqual([0, 1]);
  });

  it("counts the decimals a step needs", () => {
    expect(stepDecimals(0.05)).toBe(2);
    expect(stepDecimals(0.1)).toBe(1);
    expect(stepDecimals(5)).toBe(0);
  });
});

describe("ticks", () => {
  it("lists every multiple of the step without float noise", () => {
    expect(ticks(-0.25, 0.1, 0.05)).toEqual([
      -0.25, -0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1,
    ]);
  });

  it("never returns negative zero", () => {
    expect(Object.is(ticks(-0.1, 0.1, 0.1)[1], 0)).toBe(true);
  });
});

describe("bandScale", () => {
  it("splits the range into equal bands in key order", () => {
    const y = bandScale(["a", "b", "c", "d"], [0, 160]);
    expect(y.step).toBe(40);
    expect(y.bandwidth).toBe(40);
    expect(["a", "b", "c", "d"].map(y)).toEqual([0, 40, 80, 120]);
  });

  it("applies inner and outer padding as fractions of the step", () => {
    const y = bandScale(["a", "b"], [0, 100], {
      paddingInner: 0.5,
      paddingOuter: 0.25,
    });
    // 2 - 0.5 + 0.5 = 2 steps over 100px
    expect(y.step).toBe(50);
    expect(y.bandwidth).toBe(25);
    expect(y("a")).toBe(12.5);
    expect(y("b")).toBe(62.5);
  });

  it("throws for an unknown key", () => {
    expect(() => bandScale(["a"], [0, 1])("z")).toThrow(RangeError);
  });
});

describe("stackSegments", () => {
  it("lays values end to end in proportion", () => {
    const segments = stackSegments([1, 1, 2], 0, 400, 0);
    expect(segments).toEqual([
      { index: 0, x: 0, width: 100 },
      { index: 1, x: 100, width: 100 },
      { index: 2, x: 200, width: 200 },
    ]);
  });

  it("draws no segment for a zero value and no gap beside it", () => {
    const segments = stackSegments([96, 132, 0, 1], 0, 229, 2);
    expect(segments.map((s) => s.index)).toEqual([0, 1, 3]);
    expect(segments[0]).toEqual({ index: 0, x: 0, width: 94 });
    expect(segments[1]).toEqual({ index: 1, x: 96, width: 130 });
  });

  it("keeps a sliver's true width and takes the gap from its wide neighbour", () => {
    // 1 of 229 answers over 229px: one pixel, never inflated.
    const [, , last] = stackSegments([96, 132, 0, 1], 0, 229, 2);
    expect(last).toEqual({ index: 3, x: 228, width: 1 });
  });

  it("never draws a segment wider than its value", () => {
    const values = [161, 46, 20, 2];
    const total = values.reduce((a, b) => a + b);
    for (const segment of stackSegments(values, 50, 350, 2)) {
      expect(segment.width).toBeLessThanOrEqual(
        (values[segment.index] / total) * 300 + 1e-9
      );
      expect(segment.width).toBeGreaterThan(0);
    }
  });

  it("leaves a 2px gap at every boundary between wide segments", () => {
    const segments = stackSegments([1, 1, 1], 0, 300, 2);
    for (let i = 0; i < segments.length - 1; i++) {
      expect(
        segments[i + 1].x - (segments[i].x + segments[i].width)
      ).toBeCloseTo(2);
    }
  });

  it("returns nothing when the values add up to zero", () => {
    expect(stackSegments([0, 0], 0, 100, 2)).toEqual([]);
  });
});
