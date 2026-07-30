import type { Mutable } from "@excalidraw/common/utility-types";

import {
  getManyToManyEdges,
  getManyToManyNormalizedPoints,
  getManyToManyPointGroups,
  manyToManyCountsToAttribute,
  normalizeManyToManyCounts,
} from "../src/manyToMany";
import { newElement } from "../src/newElement";
import { mutateElement } from "../src/mutateElement";
import { ShapeCache } from "../src/shape";

import type { ExcalidrawManyToManyElement } from "../src/types";

const createGraph = (groupCounts: readonly number[]) =>
  newElement({
    type: "manyToMany",
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    groupCounts,
  }) as ExcalidrawManyToManyElement;

describe("many-to-many smart shape", () => {
  it("defaults to two points connected to three points", () => {
    const graph = createGraph([2, 3]);

    expect(
      getManyToManyPointGroups(graph).map((group) => group.length),
    ).toEqual([2, 3]);
    expect(getManyToManyEdges(graph)).toHaveLength(6);
  });

  it("connects a single group all-to-all", () => {
    expect(getManyToManyEdges(createGraph([4]))).toHaveLength(6);
  });

  it("creates a complete multipartite graph for additional colors", () => {
    // 2×3 + 2×4 + 3×4
    expect(getManyToManyEdges(createGraph([2, 3, 4]))).toHaveLength(26);
  });

  it("generates only edges in the cached shape", () => {
    const graph = createGraph([2, 3]);
    expect(ShapeCache.generateElementShape(graph, null)).toHaveLength(6);
  });

  it("invalidates the rendered shape when a point moves", () => {
    const graph = createGraph([2, 3]);
    const before = ShapeCache.generateElementShape(graph, null);
    const positions = [...getManyToManyNormalizedPoints(graph)];
    positions[0] = [1.25, 0.5];

    mutateElement(
      graph as Mutable<typeof graph>,
      new Map([[graph.id, graph]]),
      { pointPositions: positions },
    );

    expect(ShapeCache.generateElementShape(graph, null)).not.toBe(before);
  });

  it("normalizes comma-separated attributes", () => {
    expect(normalizeManyToManyCounts("2, 3,4")).toEqual([2, 3, 4]);
    expect(normalizeManyToManyCounts("0,nope,-2")).toEqual([2, 3]);
    expect(manyToManyCountsToAttribute([2, 3, 4])).toBe("2,3,4");
  });

  it("stores dragged points as normalized positions", () => {
    const graph = newElement({
      ...createGraph([2, 3]),
      type: "manyToMany",
      pointPositions: [[0.25, 0.75]],
    }) as ExcalidrawManyToManyElement;

    expect(getManyToManyNormalizedPoints(graph)[0]).toEqual([0.25, 0.75]);
  });
});
