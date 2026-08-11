import type { Mutable } from "@excalidraw/common/utility-types";

import {
  getGridCells,
  gridDimensionsToAttribute,
  normalizeGridDimensions,
  normalizeGridSpacing,
} from "../src/grid";
import { newElement } from "../src/newElement";
import { mutateElement } from "../src/mutateElement";
import { ShapeCache } from "../src/shape";

import type { ExcalidrawGridElement } from "../src/types";

describe("grid smart shape", () => {
  it("lays out rows and columns with zero spacing", () => {
    const grid = newElement({
      type: "grid",
      x: 0,
      y: 0,
      width: 300,
      height: 100,
      gridDimensions: [2, 3],
      gridSpacing: 0,
    }) as ExcalidrawGridElement;

    expect(getGridCells(grid)).toEqual([
      { row: 0, column: 0, x: 0, y: 0, width: 100, height: 50 },
      { row: 0, column: 1, x: 100, y: 0, width: 100, height: 50 },
      { row: 0, column: 2, x: 200, y: 0, width: 100, height: 50 },
      { row: 1, column: 0, x: 0, y: 50, width: 100, height: 50 },
      { row: 1, column: 1, x: 100, y: 50, width: 100, height: 50 },
      { row: 1, column: 2, x: 200, y: 50, width: 100, height: 50 },
    ]);
  });

  it("subtracts spacing from the available cell area", () => {
    const grid = newElement({
      type: "grid",
      x: 0,
      y: 0,
      width: 320,
      height: 110,
      gridDimensions: [2, 3],
      gridSpacing: 10,
    }) as ExcalidrawGridElement;

    expect(getGridCells(grid)).toEqual([
      { row: 0, column: 0, x: 0, y: 0, width: 100, height: 50 },
      { row: 0, column: 1, x: 110, y: 0, width: 100, height: 50 },
      { row: 0, column: 2, x: 220, y: 0, width: 100, height: 50 },
      { row: 1, column: 0, x: 0, y: 60, width: 100, height: 50 },
      { row: 1, column: 1, x: 110, y: 60, width: 100, height: 50 },
      { row: 1, column: 2, x: 220, y: 60, width: 100, height: 50 },
    ]);
  });

  it("normalizes its attributes", () => {
    expect(normalizeGridDimensions("3,4")).toEqual([3, 4]);
    expect(normalizeGridDimensions("0,99")).toEqual([1, 20]);
    expect(normalizeGridDimensions("invalid")).toEqual([2, 2]);
    expect(gridDimensionsToAttribute([3, 4])).toBe("3,4");
    expect(normalizeGridSpacing(-10)).toBe(0);
  });

  it("renders and invalidates one rectangle per cell", () => {
    const grid = newElement({
      type: "grid",
      x: 0,
      y: 0,
      width: 300,
      height: 100,
      gridDimensions: [2, 3],
      gridSpacing: 0,
    }) as ExcalidrawGridElement;
    const before = ShapeCache.generateElementShape(grid, null);
    expect(before).toHaveLength(6);

    mutateElement(grid as Mutable<typeof grid>, new Map([[grid.id, grid]]), {
      gridDimensions: [3, 3],
    });

    const after = ShapeCache.generateElementShape(grid, null);
    expect(after).not.toBe(before);
    expect(after).toHaveLength(9);
  });
});
