import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { ROUNDNESS } from "@excalidraw/common";
import {
  lineSegment,
  pointDistance,
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";

import {
  elementCenterPoint,
  getElementAbsoluteCoords,
  getElementBounds,
  getSmartArrowHeadControls,
  getSmartShapePoints,
  normalizePolygonSides,
  normalizePathArrowRadius,
  normalizeStarPointSize,
  normalizeStarPoints,
} from "../src/bounds";
import {
  hitElementItself,
  intersectElementWithLineSegment,
  isPointInElement,
} from "../src/collision";
import { canChangeRoundness } from "../src/comparisons";
import { LinearElementEditor } from "../src/linearElementEditor";
import { deconstructSmartShapeElement } from "../src/utils";

describe("smart shapes", () => {
  it("keeps path arrow edit midpoints separate from its cached outline", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(200, 100),
        pointFrom<LocalPoint>(400, 0),
      ],
    });
    const elementsMap = new Map([[arrow.id, arrow]]);

    // Hit testing caches the closed arrow outline before point-edit mode is
    // entered. Editing must still calculate midpoints from the centerline.
    deconstructSmartShapeElement(arrow);

    expect(
      LinearElementEditor.getSegmentMidPoint(arrow, 1, elementsMap),
    ).toEqual(pointFrom<GlobalPoint>(200, 250));
    expect(
      LinearElementEditor.getSegmentMidPoint(arrow, 2, elementsMap),
    ).toEqual(pointFrom<GlobalPoint>(400, 250));
  });

  it("generates closed outlines for each smart shape", () => {
    const elements = [
      API.createElement({
        type: "pathArrow",
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 50)],
      }),
      API.createElement({ type: "star" }),
      API.createElement({ type: "polygon" }),
    ];

    for (const element of elements) {
      expect(getSmartShapePoints(element)).toEqual(
        expect.arrayContaining([expect.any(Array)]),
      );
      expect(getSmartShapePoints(element).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("builds a configurable arrow outline along a line path", () => {
    const narrow = getSmartShapePoints(
      API.createElement({
        type: "pathArrow",
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
        ],
        bodyWidth: 0.2,
        headSize: 0.2,
      }),
    );
    const wide = getSmartShapePoints(
      API.createElement({
        type: "pathArrow",
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
        ],
        bodyWidth: 0.9,
        headSize: 0.5,
      }),
    );

    const outlineHeight = (points: readonly LocalPoint[]) => {
      const ys = points.map((point) => point[1]);
      return Math.max(...ys) - Math.min(...ys);
    };

    expect(outlineHeight(wide)).toBeGreaterThan(outlineHeight(narrow));
    expect(narrow).toContainEqual(pointFrom<LocalPoint>(100, 100));
    expect(wide).toContainEqual(pointFrom<LocalPoint>(100, 100));
  });

  it("sizes a path arrow head from its body width instead of path length", () => {
    const createStraightPathArrow = (length: number) =>
      getSmartShapePoints(
        API.createElement({
          type: "pathArrow",
          points: [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(length, 0),
          ],
          width: length,
          height: 0,
          strokeWidth: 2,
          bodyWidth: 0.5,
          headSize: 0.35,
        }),
      );

    const shortArrow = createStraightPathArrow(300);
    const longArrow = createStraightPathArrow(3000);
    const shortHeadLength = 300 - shortArrow[2][0];
    const longHeadLength = 3000 - longArrow[2][0];

    expect(longHeadLength).toBeCloseTo(shortHeadLength);
  });

  it("keeps path arrow body geometry independent from stroke width", () => {
    const create = (strokeWidth: number) =>
      getSmartShapePoints(
        API.createElement({
          type: "pathArrow",
          points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
          width: 300,
          height: 0,
          strokeWidth,
          bodyWidth: 0.5,
          headSize: 0.35,
        }),
      );

    expect(create(8)).toEqual(create(1));
  });

  it("keeps default long-arrow heads independent from body width", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(600, 0)],
      startArrowhead: "arrow",
      endArrowhead: "arrow",
    });
    const before = getSmartArrowHeadControls(arrow);
    const after = getSmartArrowHeadControls({
      ...arrow,
      pathBodyWidth: 24,
    });

    expect(after[0].bodyWidthValue).not.toBe(before[0].bodyWidthValue);
    expect(after[0].headLengthValue).toBeCloseTo(before[0].headLengthValue);
    expect(after[0].headWidthValue).toBeCloseTo(before[0].headWidthValue);
    expect(after[1].headLengthValue).toBeCloseTo(before[1].headLengthValue);
    expect(after[1].headWidthValue).toBeCloseTo(before[1].headWidthValue);
  });

  it.each(["pathArrow"] as const)(
    "exposes three direct manipulation handles for each %s arrowhead",
    (type) => {
      const element = API.createElement({
        type,
        width: 300,
        height: type === "pathArrow" ? 0 : 180,
        points:
          type === "pathArrow"
            ? [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)]
            : undefined,
        startArrowhead: "arrow",
        endArrowhead: "arrow",
      } as Parameters<typeof API.createElement>[0]);
      const controls = getSmartArrowHeadControls(element as never);

      expect(controls).toHaveLength(2);
      for (const control of controls) {
        expect(control.tip).not.toEqual(control.baseCenter);
        expect(control.headWidth).not.toEqual(control.bodyWidth);
        expect(control.headWidthValue).toBeGreaterThanOrEqual(
          control.bodyWidthValue,
        );
      }
    },
  );

  it("changes a path arrow head width independently of its length and body", () => {
    const create = (headWidth: number) =>
      API.createElement({
        type: "pathArrow",
        width: 300,
        height: 0,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
        bodyWidth: 0.5,
        headSize: 0.35,
        headWidth,
      } as Parameters<typeof API.createElement>[0]);
    const narrow = getSmartArrowHeadControls(create(40) as never)[0];
    const wide = getSmartArrowHeadControls(create(100) as never)[0];

    expect(wide.headWidthValue).toBe(100);
    expect(narrow.headWidthValue).toBe(40);
    expect(wide.headLengthValue).toBeCloseTo(narrow.headLengthValue);
    expect(wide.bodyWidthValue).toBeCloseTo(narrow.bodyWidthValue);
  });

  it("configures each long-arrow head independently without fixed ratio limits", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      width: 1000,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(1000, 0)],
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      startHeadLength: 120,
      endHeadLength: 280,
      startHeadWidth: 350,
      endHeadWidth: 600,
      pathBodyWidth: 200,
    });
    const [start, end] = getSmartArrowHeadControls(arrow);

    expect(start.headLengthValue).toBe(120);
    expect(end.headLengthValue).toBe(280);
    expect(start.headWidthValue).toBe(350);
    expect(end.headWidthValue).toBe(600);
    expect(start.bodyWidthValue).toBe(200);
    expect(end.bodyWidthValue).toBe(200);
  });

  it("selects a path arrow by clicking inside its rendered body", () => {
    const pathArrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 100,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
      width: 300,
      height: 0,
      backgroundColor: "transparent",
    });
    const elementsMap = new Map([[pathArrow.id, pathArrow]]);
    const insideBody = pointFrom<GlobalPoint>(200, 100);

    expect(isPointInElement(insideBody, pathArrow, elementsMap)).toBe(true);
    expect(
      hitElementItself({
        point: insideBody,
        element: pathArrow,
        threshold: 1,
        elementsMap,
      }),
    ).toBe(true);
  });

  it("expands path arrow bounds to contain its body and head", () => {
    const pathArrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 100,
      width: 300,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
      bodyWidth: 0.5,
      headSize: 0.5,
    });
    const elementsMap = new Map([[pathArrow.id, pathArrow]]);
    const [x1, y1, x2, y2, cx, cy] = getElementAbsoluteCoords(
      pathArrow,
      elementsMap,
    );

    expect(x1).toBeLessThanOrEqual(100);
    expect(x2).toBeGreaterThanOrEqual(400);
    expect(y1).toBeLessThan(100);
    expect(y2).toBeGreaterThan(100);
    expect(y2 - y1).toBeGreaterThan(20);
    expect([cx, cy]).toEqual([250, 100]);
  });

  it("keeps every path arrow line point inside its rotated bounds", () => {
    const pathArrow = API.createElement({
      type: "pathArrow",
      x: 50,
      y: 175,
      width: 200,
      height: 100,
      angle: (Math.PI / 4) as Radians,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, -100),
        pointFrom<LocalPoint>(200, 0),
      ],
      pathBodyWidth: 10,
      pathArrowRadius: 0.45,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
    });
    const elementsMap = new Map([[pathArrow.id, pathArrow]]);
    const [x1, y1, x2, y2] = getElementBounds(pathArrow, elementsMap);
    const [, , , , cx, cy] = getElementAbsoluteCoords(pathArrow, elementsMap);

    for (const [x, y] of pathArrow.points) {
      const [rotatedX, rotatedY] = pointRotateRads(
        pointFrom<GlobalPoint>(pathArrow.x + x, pathArrow.y + y),
        pointFrom<GlobalPoint>(cx, cy),
        pathArrow.angle,
      );
      expect(rotatedX).toBeGreaterThanOrEqual(x1 - 0.001);
      expect(rotatedX).toBeLessThanOrEqual(x2 + 0.001);
      expect(rotatedY).toBeGreaterThanOrEqual(y1 - 0.001);
      expect(rotatedY).toBeLessThanOrEqual(y2 + 0.001);
    }
  });

  it("uses curve radius instead of the Edges setting for path arrows", () => {
    const base = {
      type: "pathArrow" as const,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
      ],
      width: 100,
      height: 100,
    };
    const sharp = getSmartShapePoints(
      API.createElement({ ...base, pathArrowRadius: 0, roundness: null }),
    );
    const rounded = getSmartShapePoints(
      API.createElement({
        ...base,
        pathArrowRadius: 0.25,
        roundness: null,
      }),
    );

    expect(canChangeRoundness("pathArrow")).toBe(false);
    expect(rounded.length).toBeGreaterThan(sharp.length);
    expect(rounded).toContainEqual(pointFrom<LocalPoint>(100, 100));
  });

  it("defaults path arrow curve radius to 25% and applies its full range", () => {
    const base = {
      type: "pathArrow" as const,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
      ],
      width: 100,
      height: 100,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
    };
    const defaultRadius = API.createElement(base);
    const explicitDefault = API.createElement({
      ...base,
      pathArrowRadius: 0.25,
    });
    const sharpRadius = API.createElement({ ...base, pathArrowRadius: 0 });
    const fullRadius = API.createElement({ ...base, pathArrowRadius: 0.45 });

    expect(defaultRadius.pathArrowRadius).toBe(0.25);
    expect(getSmartShapePoints(defaultRadius)).toEqual(
      getSmartShapePoints(explicitDefault),
    );
    expect(getSmartShapePoints(sharpRadius)).not.toEqual(
      getSmartShapePoints(defaultRadius),
    );
    expect(getSmartShapePoints(fullRadius)).not.toEqual(
      getSmartShapePoints(defaultRadius),
    );
    expect(normalizePathArrowRadius(-1)).toBe(0);
    expect(normalizePathArrowRadius(2)).toBe(0.45);
  });

  it.each(["pathArrow"] as const)(
    "supports independently configured arrowheads on a %s",
    (type) => {
      const create = (
        startArrowhead: "arrow" | null,
        endArrowhead: "arrow" | null,
      ) =>
        API.createElement({
          type,
          width: 300,
          height: 180,
          points:
            type === "pathArrow"
              ? [
                  pointFrom<LocalPoint>(0, 150),
                  pointFrom<LocalPoint>(150, 20),
                  pointFrom<LocalPoint>(300, 150),
                ]
              : undefined,
          startArrowhead,
          endArrowhead,
        } as Parameters<typeof API.createElement>[0]);

      const noHeads = getSmartShapePoints(create(null, null) as never);
      const startOnly = getSmartShapePoints(create("arrow", null) as never);
      const endOnly = getSmartShapePoints(create(null, "arrow") as never);
      const bothHeads = getSmartShapePoints(create("arrow", "arrow") as never);

      expect(startOnly).not.toEqual(noHeads);
      expect(endOnly).not.toEqual(noHeads);
      expect(bothHeads).not.toEqual(startOnly);
      expect(bothHeads).not.toEqual(endOnly);
    },
  );

  it("uses the requested star point count and polygon side count", () => {
    const star = API.createElement({ type: "star", pointCount: 8 });
    const polygon = API.createElement({ type: "polygon", sides: 9 });

    expect(getSmartShapePoints(star)).toHaveLength(16);
    expect(getSmartShapePoints(polygon)).toHaveLength(9);
  });

  it.each([
    ["star", "pointCount", [3, 4, 5, 8, 20]],
    ["polygon", "sides", [3, 4, 5, 8, 20]],
  ] as const)(
    "keeps %s absolute coordinates on its nominal bounding box",
    (type, countProperty, counts) => {
      for (const count of counts) {
        const element = API.createElement({
          type,
          x: 100,
          y: 200,
          width: 300,
          height: 180,
          [countProperty]: count,
        });
        const elementsMap = new Map([[element.id, element]]);

        expect(getElementAbsoluteCoords(element, elementsMap)).toEqual([
          100, 200, 400, 380, 250, 290,
        ]);
      }
    },
  );

  it("normalizes invalid and out-of-range parameters", () => {
    expect(normalizeStarPoints(99)).toBe(20);
    expect(normalizeStarPoints(Number.NaN)).toBe(5);
    expect(normalizeStarPointSize(-1)).toBe(0.1);
    expect(normalizePolygonSides(2)).toBe(3);
    expect(normalizePolygonSides(99)).toBe(20);
  });

  it("uses the rendered rotation center for hit testing and intersections", () => {
    const angle = (Math.PI / 3) as Radians;
    const star = API.createElement({
      type: "star",
      x: 100,
      y: 80,
      width: 200,
      height: 120,
      angle,
      backgroundColor: "#ffc9c9",
    });
    const elementsMap = new Map([[star.id, star]]);
    const center = pointFrom<GlobalPoint>(200, 140);
    const rotatedInsidePoint = pointRotateRads(
      pointFrom<GlobalPoint>(200, 95),
      center,
      angle,
    );

    expect(elementCenterPoint(star, elementsMap)).toEqual(center);
    expect(isPointInElement(rotatedInsidePoint, star, elementsMap)).toBe(true);
    expect(
      hitElementItself({
        point: rotatedInsidePoint,
        element: star,
        threshold: 0,
        elementsMap,
      }),
    ).toBe(true);

    const renderedTop = pointRotateRads(
      pointFrom<GlobalPoint>(200, 80),
      center,
      angle,
    );
    const farPastTop = pointRotateRads(
      pointFrom<GlobalPoint>(200, 0),
      center,
      angle,
    );
    const intersections = intersectElementWithLineSegment(
      star,
      elementsMap,
      lineSegment(center, farPastTop),
    );

    expect(
      Math.min(
        ...intersections.map((point) => pointDistance(point, renderedTop)),
      ),
    ).toBeLessThan(0.001);
  });
});
