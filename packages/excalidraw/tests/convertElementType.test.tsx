import { ROUNDNESS } from "@excalidraw/common";
import {
  computeBoundTextPosition,
  getBoundTextElement,
  getSmartShapePoints,
  handleBindTextResize,
  isBindableElement,
  isNonDeletedElement,
  LinearElementEditor,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import {
  convertElementTypes,
  getConversionTypeFromElements,
  simplifyFreeDrawPoints,
} from "../components/ConvertElementTypePopup";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { act, render } from "./test-utils";

const { h } = window;

describe("convert element type", () => {
  beforeEach(async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
  });

  // #9662
  it("recalculates roundness type when switching between generic shapes", () => {
    const rectangle = API.createElement({
      type: "rectangle",
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS }, // Dooesn't matter as long as it is set
    });

    API.setElements([rectangle]);
    API.setSelectedElements([rectangle]);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "generic",
        nextType: "diamond",
      });
    });

    expect(h.elements[0].type).toBe("diamond");
    expect(h.elements[0].roundness?.type).toBe(ROUNDNESS.PROPORTIONAL_RADIUS);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "generic",
        nextType: "rectangle",
      });
    });

    expect(h.elements[0].type).toBe("rectangle");
    expect(h.elements[0].roundness?.type).toBe(ROUNDNESS.ADAPTIVE_RADIUS);
  });

  it("converts a smart shape to an editable closed line", () => {
    const star = API.createElement({
      type: "star",
      pointCount: 7,
      strokeColor: "#e03131",
      backgroundColor: "#ffc9c9",
    });

    API.setElements([star]);
    API.setSelectedElements([star]);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "smart",
        nextType: "line",
      });
    });

    const converted = h.elements[0];
    expect(converted.type).toBe("line");
    if (converted.type !== "line") {
      throw new Error("Expected a line element");
    }
    expect("polygon" in converted && converted.polygon).toBe(true);
    expect(isBindableElement(converted)).toBe(true);
    expect(converted.points).toHaveLength(15);
    expect(converted.points[0]).toEqual(converted.points.at(-1));
    expect(converted.strokeColor).toBe(star.strokeColor);
    expect(converted.backgroundColor).toBe(star.backgroundColor);
  });

  it("converts a pencil path to an editable line with fewer points", () => {
    const points = Array.from({ length: 500 }, (_, index) =>
      pointFrom<LocalPoint>(
        index,
        50 + Math.sin(index / 18) * 40 + Math.sin(index / 3) * 4,
      ),
    );
    const pencil = API.createElement({
      type: "freedraw",
      points,
      width: 499,
      height: 100,
      strokeColor: "#1971c2",
      strokeWidth: 4,
    });

    expect(getConversionTypeFromElements([pencil])).toBe("freedraw");

    const simplified = simplifyFreeDrawPoints(points);
    expect(simplified.length).toBeLessThanOrEqual(64);
    expect(simplified[0]).toEqual(points[0]);
    expect(simplified.at(-1)).toEqual(points.at(-1));

    API.setElements([pencil]);
    API.setSelectedElements([pencil]);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "freedraw",
        nextType: "line",
      });
    });

    const converted = h.elements[0];
    expect(converted.type).toBe("line");
    if (converted.type !== "line") {
      throw new Error("Expected a line element");
    }
    expect(converted.id).toBe(pencil.id);
    expect(converted.points.length).toBeLessThanOrEqual(64);
    expect(converted.points.length).toBeGreaterThan(2);
    expect(converted.points[0]).toEqual(pointFrom<LocalPoint>(0, 0));
    expect("polygon" in converted && converted.polygon).toBe(false);
    expect(converted.strokeColor).toBe(pencil.strokeColor);
    expect(converted.strokeWidth).toBe(pencil.strokeWidth);
  });

  it("converts a line to a path arrow without changing its path", () => {
    const points = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(120, 40),
      pointFrom<LocalPoint>(220, 0),
    ];
    const line = API.createElement({
      type: "line",
      points,
      width: 220,
      height: 40,
      strokeColor: "#2f9e44",
      backgroundColor: "#b2f2bb",
    });

    API.setElements([line]);
    API.setSelectedElements([line]);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "linear",
        nextType: "pathArrow",
      });
    });

    const converted = h.elements[0];
    expect(converted.type).toBe("pathArrow");
    if (converted.type !== "pathArrow") {
      throw new Error("Expected a path arrow element");
    }
    expect(converted.points).toEqual(points);
    expect(converted.strokeColor).toBe(line.strokeColor);
    expect(converted.backgroundColor).toBe(line.backgroundColor);
    expect(converted.headSize).toBeDefined();
    expect(converted.bodyWidth).toBeDefined();
    expect(getConversionTypeFromElements([converted])).toBe("linear");
  });

  it("converts a long arrow outline to an editable polygon", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(120, 40),
        pointFrom<LocalPoint>(260, 0),
      ],
      width: 260,
      height: 40,
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      startHeadLength: 45,
      endHeadLength: 80,
      startHeadWidth: 55,
      endHeadWidth: 100,
      pathBodyWidth: 24,
      backgroundColor: "#b2f2bb",
    });
    const outlineLength = getSmartShapePoints(arrow).length;
    API.setElements([arrow]);
    API.setSelectedElements([arrow]);

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "linear",
        nextType: "polygon",
      });
    });

    const converted = h.elements[0];
    expect(converted.type).toBe("line");
    if (converted.type !== "line") {
      throw new Error("Expected a polygon line element");
    }
    expect(converted.polygon).toBe(true);
    expect(converted.points).toHaveLength(outlineLength + 1);
    expect(converted.points[0]).toEqual(converted.points.at(-1));
    expect(converted.backgroundColor).toBe(arrow.backgroundColor);
  });

  it("preserves bound text position while editing a converted long-arrow polygon", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(120, 40),
        pointFrom<LocalPoint>(260, 0),
      ],
      width: 260,
      height: 40,
      angle: (Math.PI / 4) as Radians,
      pathBodyWidth: 24,
      boundElements: [{ type: "text", id: "polygon-label" }],
    });
    const label = API.createElement({
      type: "text",
      id: "polygon-label",
      text: "Polygon label",
      width: 120,
      height: 24,
      angle: 0 as Radians,
      containerId: arrow.id,
    });
    API.setElements([arrow, label]);
    API.setSelectedElements([arrow]);
    const originalBoundText = getBoundTextElement(
      arrow,
      h.app.scene.getNonDeletedElementsMap(),
    );
    if (!originalBoundText) {
      throw new Error("Expected bound text");
    }
    const originalTextPosition = {
      ...computeBoundTextPosition(
        arrow,
        originalBoundText,
        h.app.scene.getNonDeletedElementsMap(),
      ),
      angle: arrow.angle,
    };

    act(() => {
      convertElementTypes(h.app, {
        conversionType: "linear",
        nextType: "polygon",
      });
    });

    const polygon = h.elements[0];
    const boundText = h.elements[1];
    expect(polygon.type).toBe("line");
    expect(boundText.type).toBe("text");
    if (
      polygon.type !== "line" ||
      boundText.type !== "text" ||
      !isNonDeletedElement(polygon)
    ) {
      throw new Error("Expected a polygon with bound text");
    }
    expect(polygon.polygon).toBe(true);
    expect(boundText).toMatchObject(originalTextPosition);

    act(() => {
      LinearElementEditor.movePoints(
        polygon,
        h.app.scene,
        new Map([
          [
            1,
            {
              point: pointFrom<LocalPoint>(190, 110),
              isDragging: false,
            },
          ],
        ]),
      );
      handleBindTextResize(polygon, h.app.scene, false);
    });

    expect(boundText).toMatchObject(originalTextPosition);
  });

  it("draws a path arrow with the linear element interaction", () => {
    const mouse = new Pointer("mouse");
    act(() => {
      h.app.setActiveTool({ type: "pathArrow" });
    });

    mouse.downAt(100, 100);
    mouse.moveTo(300, 180);
    mouse.upAt(300, 180);

    const element = h.elements[0];
    expect(element.type).toBe("pathArrow");
    if (element.type !== "pathArrow") {
      throw new Error("Expected a path arrow element");
    }
    expect(element.points).toEqual([
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(200, 80),
    ]);
    expect(element.headSize).toBeDefined();
    expect(element.bodyWidth).toBeDefined();
    mouse.reset();
  });
});
