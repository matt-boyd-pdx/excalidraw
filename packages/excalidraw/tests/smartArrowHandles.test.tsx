import {
  getElementAbsoluteCoords,
  getPolygonTextMoveHandle,
  getSmartArrowHeadControls,
  getSmartShapePoints,
  hasBoundingBox,
  LinearElementEditor,
  ShapeCache,
} from "@excalidraw/element";
import {
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";
import { ROUNDNESS } from "@excalidraw/common";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { act, fireEvent, GlobalTestState, render } from "./test-utils";

const { h } = window;

describe("smart arrow handles", () => {
  it("moves polygon-bound text independently with its handle", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const textId = "polygon-text";
    const polygon = API.createElement({
      type: "line",
      x: 100,
      y: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(200, 0),
        pointFrom<LocalPoint>(200, 120),
        pointFrom<LocalPoint>(0, 120),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
      boundElements: [{ type: "text", id: textId }],
    });
    const text = API.createElement({
      type: "text",
      id: textId,
      x: 155,
      y: 145,
      text: "Move me",
      width: 90,
      height: 24,
      containerId: polygon.id,
    });
    API.setElements([polygon, text]);
    API.setSelectedElements([polygon]);

    const originalTextPosition = { x: text.x, y: text.y };
    const { handle } = getPolygonTextMoveHandle(text, h.state.zoom.value);
    const pointer = new Pointer("mouse");
    pointer.downAt(handle[0], handle[1]);
    pointer.moveTo(handle[0] + 35, handle[1] + 20);
    pointer.upAt();

    const updatedPolygon = h.elements[0];
    const updatedText = h.elements[1];
    expect(updatedPolygon).toMatchObject({
      x: polygon.x,
      y: polygon.y,
      points: polygon.points,
    });
    expect(updatedText).toMatchObject({
      x: originalTextPosition.x + 35,
      y: originalTextPosition.y + 20,
      containerId: polygon.id,
    });
  });

  it("only shows bounding-box mode after a long arrow bends", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
    });
    const line = API.createElement({
      type: "line",
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)],
    });
    const bentArrow = API.createElement({
      type: "pathArrow",
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(150, 100),
        pointFrom<LocalPoint>(300, 0),
      ],
    });

    expect(hasBoundingBox([arrow], h.state, h.app.editorInterface)).toBe(false);
    expect(hasBoundingBox([line], h.state, h.app.editorInterface)).toBe(false);
    expect(hasBoundingBox([bentArrow], h.state, h.app.editorInterface)).toBe(
      true,
    );
  });

  it("uses the rendered outline center when rotating long-arrow controls", () => {
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(80, 180),
        pointFrom<LocalPoint>(400, 100),
      ],
      endHeadLength: 90,
      endHeadWidth: 160,
      pathBodyWidth: 30,
      angle: (Math.PI / 3) as Radians,
    });
    const elementsMap = new Map([[arrow.id, arrow]]);
    const [x1, y1, x2, y2, cx, cy] = getElementAbsoluteCoords(
      arrow,
      elementsMap,
    );
    const allPoints = LinearElementEditor.getPointsGlobalCoordinates(
      arrow,
      elementsMap,
    );

    expect(pointFrom<GlobalPoint>(cx, cy)).toEqual(
      pointFrom<GlobalPoint>((x1 + x2) / 2, (y1 + y2) / 2),
    );
    expect(
      LinearElementEditor.getPointAtIndexGlobalCoordinates(
        arrow,
        -1,
        elementsMap,
      ),
    ).toEqual(allPoints.at(-1));
  });

  it.each(["pathArrow"] as const)(
    "updates a rotated %s when its head-width handle is dragged",
    async (type) => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      const arrow = API.createElement({
        type,
        x: 100,
        y: 100,
        width: 300,
        height: type === "pathArrow" ? 0 : 200,
        points:
          type === "pathArrow"
            ? [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(300, 0)]
            : undefined,
        angle: (Math.PI / 6) as Radians,
        headWidth: type === "pathArrow" ? 80 : 0.3,
      });
      API.setElements([arrow]);
      API.setSelectedElements([arrow]);
      const control = getSmartArrowHeadControls(arrow)[0];
      const pointer = new Pointer("mouse");
      const initialHeadWidth = control.headWidthValue;
      const initialOutline = getSmartShapePoints(arrow);
      const initialRenderedShape = ShapeCache.generateElementShape(arrow, null);
      const elementsMap = new Map([[arrow.id, arrow]]);
      const [, , , , cx, cy] = getElementAbsoluteCoords(arrow, elementsMap);
      const handle = pointRotateRads(
        pointFrom<GlobalPoint>(
          arrow.x + control.headWidth[0],
          arrow.y + control.headWidth[1],
        ),
        pointFrom<GlobalPoint>(cx, cy),
        arrow.angle,
      );
      const widthDx = control.headWidth[0] - control.baseCenter[0];
      const widthDy = control.headWidth[1] - control.baseCenter[1];
      const widthLength = Math.hypot(widthDx, widthDy);
      const outward = pointRotateRads(
        pointFrom<GlobalPoint>(
          arrow.x + control.headWidth[0] + (widthDx / widthLength) * 30,
          arrow.y + control.headWidth[1] + (widthDy / widthLength) * 30,
        ),
        pointFrom<GlobalPoint>(cx, cy),
        arrow.angle,
      );

      pointer.downAt(handle[0], handle[1]);
      pointer.moveTo(outward[0], outward[1]);
      pointer.upAt();

      expect(h.elements[0].type).toBe(type);
      expect(
        getSmartArrowHeadControls(h.elements[0] as typeof arrow)[0]
          .headWidthValue,
      ).toBeGreaterThan(initialHeadWidth);
      expect(getSmartShapePoints(h.elements[0] as typeof arrow)).not.toEqual(
        initialOutline,
      );
      expect(
        ShapeCache.generateElementShape(h.elements[0] as typeof arrow, null),
      ).not.toBe(initialRenderedShape);
    },
  );

  it("adjusts long-arrow heads independently and shares body width", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      width: 600,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(600, 0)],
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      startHeadLength: 80,
      endHeadLength: 140,
      startHeadWidth: 100,
      endHeadWidth: 180,
      pathBodyWidth: 40,
    });
    API.setElements([arrow]);
    API.setSelectedElements([arrow]);
    const pointer = new Pointer("mouse");
    const [startBefore, endBefore] = getSmartArrowHeadControls(arrow);

    pointer.downAt(
      arrow.x + startBefore.headWidth[0],
      arrow.y + startBefore.headWidth[1],
    );
    pointer.moveTo(
      arrow.x + startBefore.headWidth[0] + 20,
      arrow.y + startBefore.headWidth[1] + 30,
    );
    pointer.upAt();

    const afterStart = h.elements[0] as typeof arrow;
    expect(afterStart.startHeadWidth).toBeGreaterThan(100);
    const [startChanged, endUnchanged] = getSmartArrowHeadControls(afterStart);
    expect(startChanged.headLengthValue).toBeGreaterThan(
      startBefore.headLengthValue,
    );
    expect(startChanged.headWidthValue).toBeGreaterThan(
      startBefore.headWidthValue,
    );
    expect(endUnchanged.headLengthValue).toBeCloseTo(endBefore.headLengthValue);
    expect(endUnchanged.headWidthValue).toBeCloseTo(endBefore.headWidthValue);

    pointer.downAt(
      afterStart.x + endUnchanged.bodyWidth[0],
      afterStart.y + endUnchanged.bodyWidth[1],
    );
    pointer.moveTo(
      afterStart.x + endUnchanged.bodyWidth[0] - 100,
      afterStart.y + endUnchanged.bodyWidth[1] + 150,
    );
    pointer.upAt();

    const [startAfterBody, endAfterBody] = getSmartArrowHeadControls(
      h.elements[0] as typeof arrow,
    );
    expect(endAfterBody.headLengthValue).toBeGreaterThan(180);
    expect(startAfterBody.headLengthValue).toBeCloseTo(
      startChanged.headLengthValue,
    );
    expect(startAfterBody.bodyWidthValue).toBeGreaterThan(300);
    expect(startAfterBody.bodyWidthValue).toBeCloseTo(
      endAfterBody.bodyWidthValue,
    );
  });

  it("snaps both long-arrow heads to the same size when Option is held", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(600, 0)],
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      startHeadLength: 80,
      endHeadLength: 140,
      startHeadWidth: 100,
      endHeadWidth: 180,
      pathBodyWidth: 40,
    });
    API.setElements([arrow]);
    API.setSelectedElements([arrow]);
    const pointer = new Pointer("mouse");
    const [startBefore] = getSmartArrowHeadControls(arrow);

    pointer.downAt(
      arrow.x + startBefore.headWidth[0],
      arrow.y + startBefore.headWidth[1],
    );
    Keyboard.withModifierKeys({ alt: true }, () => {
      pointer.moveTo(
        arrow.x + startBefore.headWidth[0] + 20,
        arrow.y + startBefore.headWidth[1] + 30,
      );
    });
    pointer.upAt();

    const [startAfter, endAfter] = getSmartArrowHeadControls(
      h.elements[0] as typeof arrow,
    );
    expect(startAfter.headLengthValue).not.toBe(startBefore.headLengthValue);
    expect(startAfter.headWidthValue).not.toBe(startBefore.headWidthValue);
    expect(startAfter.headLengthValue).toBeCloseTo(endAfter.headLengthValue);
    expect(startAfter.headWidthValue).toBeCloseTo(endAfter.headWidthValue);
  });

  it("only snaps head length from the body-width point with Option", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(600, 0)],
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      startHeadLength: 80,
      endHeadLength: 140,
      startHeadWidth: 100,
      endHeadWidth: 180,
      pathBodyWidth: 40,
    });
    API.setElements([arrow]);
    API.setSelectedElements([arrow]);
    const pointer = new Pointer("mouse");
    const [startBefore] = getSmartArrowHeadControls(arrow);

    pointer.downAt(
      arrow.x + startBefore.bodyWidth[0],
      arrow.y + startBefore.bodyWidth[1],
    );
    Keyboard.withModifierKeys({ alt: true }, () => {
      pointer.moveTo(
        arrow.x + startBefore.bodyWidth[0] + 20,
        arrow.y + startBefore.bodyWidth[1] - 10,
      );
    });
    pointer.upAt();

    const [startAfter, endAfter] = getSmartArrowHeadControls(
      h.elements[0] as typeof arrow,
    );
    expect(startAfter.headLengthValue).toBeCloseTo(endAfter.headLengthValue);
    expect(startAfter.headWidthValue).toBeCloseTo(100);
    expect(endAfter.headWidthValue).toBeCloseTo(180);
    expect(startAfter.bodyWidthValue).toBeGreaterThan(40);
    expect(startAfter.bodyWidthValue).toBeCloseTo(endAfter.bodyWidthValue);
  });

  it("moves long-arrow path endpoints instead of treating them as tip controls", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      width: 500,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(500, 0)],
      endHeadLength: 100,
      endHeadWidth: 120,
      pathBodyWidth: 30,
    });
    API.setElements([arrow]);
    const pointer = new Pointer("mouse");

    pointer.clickAt(350, 200);
    expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

    pointer.downAt(600, 200);
    pointer.moveTo(680, 250);
    pointer.upAt();

    const updated = h.elements[0];
    expect(updated.type).toBe("pathArrow");
    if (updated.type !== "pathArrow") {
      throw new Error("Expected a long arrow");
    }
    expect(updated.points.at(-1)).toEqual(pointFrom<LocalPoint>(580, 50));
    expect(updated.endHeadLength).toBe(100);
  });

  it("enters point-edit mode for a long arrow on double click", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const arrow = API.createElement({
      type: "pathArrow",
      x: 100,
      y: 200,
      width: 400,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(200, 100),
        pointFrom<LocalPoint>(400, 0),
      ],
      endHeadLength: 80,
      endHeadWidth: 100,
      pathBodyWidth: 24,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
    });
    API.setElements([arrow]);
    API.setSelectedElements([arrow]);
    act(() => {
      h.setState({
        selectedLinearElement: new LinearElementEditor(
          arrow,
          h.app.scene.getNonDeletedElementsMap(),
        ),
      });
    });

    fireEvent.doubleClick(GlobalTestState.interactiveCanvas, {
      clientX: 300,
      clientY: 300,
      pointerType: "mouse",
    });

    expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);
    expect(h.state.selectedLinearElement?.isEditing).toBe(true);

    const pointer = new Pointer("mouse");
    pointer.moveTo(200, 250);
    pointer.downAt(200, 250);
    pointer.moveTo(220, 220);
    pointer.upAt();

    const updated = h.elements[0];
    expect(updated.type).toBe("pathArrow");
    if (updated.type !== "pathArrow") {
      throw new Error("Expected a long arrow");
    }
    expect(updated.points).toHaveLength(4);
    expect(updated.points.flat().every(Number.isFinite)).toBe(true);
    expect(() => getSmartShapePoints(updated)).not.toThrow();
    expect(getSmartShapePoints(updated).flat().every(Number.isFinite)).toBe(
      true,
    );
  });
});
