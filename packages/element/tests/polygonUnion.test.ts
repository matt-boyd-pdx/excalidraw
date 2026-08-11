import { pointFrom, type GlobalPoint } from "@excalidraw/math";

import { unionPolygons } from "../src/polygonUnion";

const point = (x: number, y: number) => pointFrom<GlobalPoint>(x, y);
const key = ([x, y]: GlobalPoint) => `${x},${y}`;

describe("unionPolygons", () => {
  it("merges overlapping outlines and preserves surviving point states", () => {
    const result = unionPolygons([
      {
        points: [
          point(0, 0),
          point(100, 0),
          point(100, 100),
          point(0, 100),
          point(0, 0),
        ],
        pointRoundness: [true, false, true, false, true],
      },
      {
        points: [
          point(50, 50),
          point(150, 50),
          point(150, 150),
          point(50, 150),
          point(50, 50),
        ],
        pointRoundness: [false, true, false, true, false],
      },
    ]);

    expect(result).not.toBeNull();
    const stateByPoint = new Map(
      result!.points
        .slice(0, -1)
        .map((outlinePoint, index) => [
          key(outlinePoint),
          result!.pointRoundness[index],
        ]),
    );
    expect([...stateByPoint.keys()].sort()).toEqual(
      [
        "0,0",
        "0,100",
        "100,0",
        "100,50",
        "150,150",
        "150,50",
        "50,100",
        "50,150",
      ].sort(),
    );
    expect(stateByPoint.get("0,0")).toBe(true);
    expect(stateByPoint.get("150,50")).toBe(true);
    expect(stateByPoint.get("50,150")).toBe(true);
    expect(stateByPoint.get("100,50")).toBe(false);
    expect(stateByPoint.get("50,100")).toBe(false);
    expect(stateByPoint.has("100,100")).toBe(false);
    expect(stateByPoint.has("50,50")).toBe(false);
  });

  it("removes a polygon contained entirely inside another polygon", () => {
    const result = unionPolygons([
      {
        points: [
          point(0, 0),
          point(100, 0),
          point(100, 100),
          point(0, 100),
          point(0, 0),
        ],
        pointRoundness: [true, false, true, false, true],
      },
      {
        points: [
          point(25, 25),
          point(75, 25),
          point(75, 75),
          point(25, 75),
          point(25, 25),
        ],
        pointRoundness: [false, true, false, true, false],
      },
    ]);

    expect(result?.points).toEqual([
      point(0, 0),
      point(100, 0),
      point(100, 100),
      point(0, 100),
      point(0, 0),
    ]);
    expect(result?.pointRoundness).toEqual([true, false, true, false, true]);
  });

  it("removes a shared internal side from adjacent polygons", () => {
    const result = unionPolygons([
      {
        points: [
          point(0, 0),
          point(100, 0),
          point(100, 100),
          point(0, 100),
          point(0, 0),
        ],
        pointRoundness: [false, true, false, true, false],
      },
      {
        points: [
          point(100, 0),
          point(200, 0),
          point(200, 100),
          point(100, 100),
          point(100, 0),
        ],
        pointRoundness: [true, false, true, false, true],
      },
    ]);

    expect(result).not.toBeNull();
    expect(result!.points.map(key)).toEqual([
      "0,0",
      "100,0",
      "200,0",
      "200,100",
      "100,100",
      "0,100",
      "0,0",
    ]);
  });

  it.each([
    {
      name: "a vertex on the other polygon's edge",
      first: [point(0, 0), point(100, 0), point(100, 100), point(0, 100)],
      second: [point(50, 0), point(150, 50), point(50, 100)],
    },
    {
      name: "rotated outlines",
      first: [point(0, 50), point(50, 0), point(100, 50), point(50, 100)],
      second: [point(40, 50), point(90, 0), point(140, 50), point(90, 100)],
    },
    {
      name: "partially overlapping collinear sides",
      first: [point(0, 0), point(100, 0), point(100, 100), point(0, 100)],
      second: [point(50, 0), point(150, 0), point(150, 100), point(50, 100)],
    },
  ])("merges $name", ({ first, second }) => {
    const result = unionPolygons([
      {
        points: [...first, first[0]],
        pointRoundness: first.map(() => false),
      },
      {
        points: [...second, second[0]],
        pointRoundness: second.map(() => false),
      },
    ]);

    expect(result).not.toBeNull();
  });

  it("does not merge disconnected polygons", () => {
    expect(
      unionPolygons([
        {
          points: [point(0, 0), point(10, 0), point(0, 10), point(0, 0)],
          pointRoundness: [false, false, false, false],
        },
        {
          points: [point(20, 20), point(30, 20), point(20, 30), point(20, 20)],
          pointRoundness: [false, false, false, false],
        },
      ]),
    ).toBeNull();
  });
});
