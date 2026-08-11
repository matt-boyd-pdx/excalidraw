import {
  fireEvent,
  queryByTestId,
  screen,
  within,
} from "@testing-library/react";

import {
  COLOR_PALETTE,
  DEFAULT_ELEMENT_BACKGROUND_PICKS,
  FREEDRAW_STROKE_WIDTH,
  FONT_FAMILY,
  STROKE_WIDTH,
} from "@excalidraw/common";
import {
  computeBoundTextPosition,
  getBoundTextElement,
  getSmartShapePoints,
  getManyToManyEdges,
  LinearElementEditor,
  getGridCells,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint, type Radians } from "@excalidraw/math";

import { Excalidraw } from "../index";
import { API } from "../tests/helpers/api";
import { Pointer, UI } from "../tests/helpers/ui";
import { render } from "../tests/test-utils";

const { h } = window;

describe("element locking", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  describe("properties when tool selected", () => {
    it("only offers no arrowhead and the filled triangle arrowhead", () => {
      UI.clickTool("arrow");

      fireEvent.click(screen.getByRole("button", { name: "arrowhead_end" }));
      const picker = screen.getByRole("dialog", { name: "arrowhead_end" });

      expect(within(picker).getAllByRole("button")).toHaveLength(2);
      expect(within(picker).queryByText("More options")).toBe(null);
    });

    it.each(["start", "end"] as const)(
      "copies the opposite long-arrow head when enabling the %s head",
      (position) => {
        const arrow = API.createElement({
          type: "pathArrow",
          startArrowhead: position === "start" ? null : "arrow",
          endArrowhead: position === "end" ? null : "arrow",
          startHeadLength: position === "start" ? 13 : 87,
          endHeadLength: position === "end" ? 13 : 87,
          startHeadWidth: position === "start" ? 23 : 97,
          endHeadWidth: position === "end" ? 23 : 97,
        });
        API.setElements([arrow]);
        API.setSelectedElements([arrow]);

        fireEvent.click(
          screen.getByRole("button", { name: `arrowhead_${position}` }),
        );
        const picker = screen.getByRole("dialog", {
          name: `arrowhead_${position}`,
        });
        fireEvent.click(
          within(picker).getByRole("button", { name: "Triangle" }),
        );

        const [updated] = API.getSelectedElements();
        expect(updated.type).toBe("pathArrow");
        if (updated.type !== "pathArrow") {
          throw new Error("Expected a long arrow");
        }
        expect(updated[`${position}Arrowhead`]).toBe("arrow");
        expect(updated[`${position}HeadLength`]).toBe(87);
        expect(updated[`${position}HeadWidth`]).toBe(97);
      },
    );

    it("configures the long arrow curve radius as a percentage", () => {
      const arrow = API.createElement({
        type: "pathArrow",
        pathArrowRadius: 0.25,
      });
      API.setElements([arrow]);
      API.setSelectedElements([arrow]);

      const slider = screen.getByTestId("pathArrowRadius");
      expect(slider).toHaveValue("25");
      expect(slider).toHaveAttribute("min", "0");
      expect(slider).toHaveAttribute("max", "45");
      expect(screen.queryByText("Edges")).toBe(null);
      expect(screen.queryByText("Smart shape")).toBe(null);

      fireEvent.change(slider, { target: { value: "40" } });

      const [selected] = API.getSelectedElements();
      expect(selected.type).toBe("pathArrow");
      expect(
        selected.type === "pathArrow" ? selected.pathArrowRadius : null,
      ).toBe(0.4);
    });

    it("updates many-to-many groups from a comma-separated attribute", () => {
      const graph = API.createElement({
        type: "manyToMany",
        width: 300,
        height: 200,
        groupCounts: [2, 3],
      });
      API.setElements([graph]);
      API.setSelectedElements([graph]);

      const input = screen.getByTestId("manyToManyGroups");
      expect(input).toHaveValue("2,3");
      fireEvent.change(input, { target: { value: "2,3,4" } });
      fireEvent.blur(input);

      const [selected] = API.getSelectedElements();
      expect(selected.type).toBe("manyToMany");
      if (selected.type !== "manyToMany") {
        throw new Error("Expected a many-to-many smart shape");
      }
      expect(selected.groupCounts).toEqual([2, 3, 4]);
      expect(getManyToManyEdges(selected)).toHaveLength(26);
    });

    it("reconfigures a grid and remembers the last configuration", () => {
      const grid = API.createElement({
        type: "grid",
        width: 320,
        height: 200,
        gridDimensions: [2, 3],
        gridSpacing: 0,
      });
      API.setElements([grid]);
      API.setSelectedElements([grid]);

      const dimensions = screen.getByTestId("gridDimensions");
      const spacing = screen.getByTestId("gridSpacing");
      expect(dimensions).toHaveValue("2,3");
      expect(spacing).toHaveValue(0);

      fireEvent.change(dimensions, { target: { value: "3,4" } });
      fireEvent.blur(dimensions);
      fireEvent.change(spacing, { target: { value: "12" } });
      fireEvent.blur(spacing);

      const [selected] = API.getSelectedElements();
      expect(selected.type).toBe("grid");
      if (selected.type !== "grid") {
        throw new Error("Expected a grid smart shape");
      }
      expect(selected.gridDimensions).toEqual([3, 4]);
      expect(selected.gridSpacing).toBe(12);
      expect(getGridCells(selected)).toHaveLength(12);
      expect(h.state.currentItemGridDimensions).toEqual([3, 4]);
      expect(h.state.currentItemGridSpacing).toBe(12);

      API.setSelectedElements([]);
      UI.clickTool("grid");
      const pointer = new Pointer("mouse");
      pointer.downAt(500, 100);
      pointer.moveTo(820, 300);
      pointer.upAt();

      const created = h.elements.find(
        (element) => element.type === "grid" && element.id !== grid.id,
      );
      expect(created?.type).toBe("grid");
      if (created?.type !== "grid") {
        throw new Error("Expected a newly drawn grid");
      }
      expect(created.gridDimensions).toEqual([3, 4]);
      expect(created.gridSpacing).toBe(12);
    });

    it("decomposes a grid into grouped rectangles that can be ungrouped", () => {
      const grid = API.createElement({
        type: "grid",
        x: 100,
        y: 100,
        width: 320,
        height: 110,
        gridDimensions: [2, 3],
        gridSpacing: 10,
        angle: 0.2 as Radians,
      });
      API.setElements([grid]);
      API.setSelectedElements([grid]);

      fireEvent.click(screen.getByTitle("Convert to polygon"));

      const converted = API.getSelectedElements();
      expect(converted).toHaveLength(6);
      expect(converted.every((element) => element.type === "rectangle")).toBe(
        true,
      );
      const gridGroupId = converted[0].groupIds[0];
      expect(gridGroupId).toBeTruthy();
      expect(
        converted.every((element) => element.groupIds[0] === gridGroupId),
      ).toBe(true);

      fireEvent.click(screen.getByLabelText("Ungroup selection"));
      expect(
        API.getSelectedElements().every(
          (element) => !element.groupIds.includes(gridGroupId),
        ),
      ).toBe(true);
    });

    it.each(["pathArrow", "star", "polygon"] as const)(
      "converts a %s smart shape to an editable polygon",
      (type) => {
        const shape =
          type === "pathArrow"
            ? API.createElement({
                type,
                points: [
                  pointFrom<LocalPoint>(0, 0),
                  pointFrom<LocalPoint>(160, 40),
                ],
                width: 160,
                height: 40,
                pathBodyWidth: 24,
              })
            : type === "star"
            ? API.createElement({
                type,
                width: 100,
                height: 100,
                pointCount: 7,
                pointSize: 0.5,
              })
            : API.createElement({
                type,
                width: 100,
                height: 100,
                sides: 8,
              });
        const outlineLength = getSmartShapePoints(shape).length;
        API.setElements([shape]);
        API.setSelectedElements([shape]);

        const convertButton = screen.getByTitle("Convert to polygon");
        expect(convertButton).toHaveClass("standalone");
        fireEvent.click(convertButton);

        const [converted] = API.getSelectedElements();
        expect(converted.type).toBe("line");
        if (converted.type !== "line") {
          throw new Error("Expected an editable polygon line");
        }
        expect(converted.polygon).toBe(true);
        expect(converted.points).toHaveLength(outlineLength + 1);
        expect(converted.points[0]).toEqual(converted.points.at(-1));
      },
    );

    it.each([
      ["rectangle", 4, false],
      ["diamond", 4, false],
      ["ellipse", 16, true],
    ] as const)(
      "converts a %s to an editable polygon",
      (type, outlineLength, hasCurvedPoints) => {
        const shape = API.createElement({
          type,
          width: 180,
          height: 100,
        });
        API.setElements([shape]);
        API.setSelectedElements([shape]);

        const convertButton = screen.getByTitle("Convert to polygon");
        expect(convertButton).toHaveClass("standalone");
        fireEvent.click(convertButton);

        const [converted] = API.getSelectedElements();
        expect(converted.type).toBe("line");
        if (converted.type !== "line") {
          throw new Error("Expected an editable polygon line");
        }
        expect(converted.polygon).toBe(true);
        expect(converted.points).toHaveLength(outlineLength + 1);
        expect(converted.points[0]).toEqual(converted.points.at(-1));
        expect(converted.pointRoundness?.every(Boolean)).toBe(hasCurvedPoints);
      },
    );

    it("preserves bound text position when converting a long arrow to a polygon", () => {
      const arrow = API.createElement({
        type: "pathArrow",
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(180, 60)],
        width: 180,
        height: 60,
        angle: 0.35 as Radians,
        pathBodyWidth: 24,
        boundElements: [{ type: "text", id: "converted-label" }],
      });
      const label = API.createElement({
        type: "text",
        id: "converted-label",
        text: "Label",
        width: 60,
        height: 24,
        containerId: arrow.id,
      });
      API.setElements([arrow, label]);
      API.setSelectedElements([arrow]);
      const originalBoundText = getBoundTextElement(
        arrow,
        window.h.app.scene.getNonDeletedElementsMap(),
      );
      if (!originalBoundText) {
        throw new Error("Expected bound text");
      }
      const originalTextPosition = {
        ...computeBoundTextPosition(
          arrow,
          originalBoundText,
          window.h.app.scene.getNonDeletedElementsMap(),
        ),
        angle: arrow.angle,
      };

      fireEvent.click(screen.getByTitle("Convert to polygon"));

      const polygon = window.h.elements[0];
      const boundText = window.h.elements[1];
      expect(polygon.type).toBe("line");
      expect(boundText.type).toBe("text");
      if (polygon.type !== "line" || boundText.type !== "text") {
        throw new Error("Expected a polygon with bound text");
      }
      expect(boundText).toMatchObject({
        containerId: polygon.id,
        ...originalTextPosition,
      });
    });

    it("applies Edges to all line points outside point-edit mode", () => {
      const line = API.createElement({
        type: "line",
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
          pointFrom<LocalPoint>(200, 100),
        ],
        pointRoundness: [false, true, false, true],
      });
      API.setElements([line]);
      API.setSelectedElements([line]);

      fireEvent.click(screen.getByTestId("edges-round"));

      const [updated] = API.getSelectedElements();
      expect(updated.type).toBe("line");
      expect(updated.type === "line" && updated.pointRoundness).toEqual([
        true,
        true,
        true,
        true,
      ]);
    });

    it("applies Edges only to selected line points in point-edit mode", () => {
      const line = API.createElement({
        type: "line",
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
          pointFrom<LocalPoint>(200, 100),
        ],
        pointRoundness: [false, false, false, false],
      });
      API.setElements([line]);
      API.setSelectedElements([line]);
      const editor = new LinearElementEditor(
        line,
        new Map([[line.id, line]]),
        true,
      );
      API.setAppState({
        selectedLinearElement: {
          ...editor,
          selectedPointsIndices: [1, 2],
        },
      });

      fireEvent.click(screen.getByTestId("edges-round"));

      const [updated] = API.getSelectedElements();
      expect(updated.type).toBe("line");
      expect(updated.type === "line" && updated.pointRoundness).toEqual([
        false,
        true,
        true,
        false,
      ]);
    });

    it("updates both copies of a polygon line's closing point", () => {
      const line = API.createElement({
        type: "line",
        polygon: true,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
          pointFrom<LocalPoint>(0, 0),
        ],
        pointRoundness: [false, false, false, false],
      });
      API.setElements([line]);
      API.setSelectedElements([line]);
      const editor = new LinearElementEditor(
        line,
        new Map([[line.id, line]]),
        true,
      );
      API.setAppState({
        selectedLinearElement: {
          ...editor,
          selectedPointsIndices: [0],
        },
      });

      fireEvent.click(screen.getByTestId("edges-round"));

      const [updated] = API.getSelectedElements();
      expect(updated.type === "line" && updated.pointRoundness).toEqual([
        true,
        false,
        false,
        true,
      ]);
    });

    it("merges selected overlapping polygon lines", () => {
      const first = API.createElement({
        type: "line",
        polygon: true,
        x: 0,
        y: 0,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
          pointFrom<LocalPoint>(0, 100),
          pointFrom<LocalPoint>(0, 0),
        ],
        pointRoundness: [true, false, true, false, true],
      });
      const second = API.createElement({
        type: "line",
        polygon: true,
        x: 50,
        y: 50,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(100, 0),
          pointFrom<LocalPoint>(100, 100),
          pointFrom<LocalPoint>(0, 100),
          pointFrom<LocalPoint>(0, 0),
        ],
        pointRoundness: [false, true, false, true, false],
      });
      API.setElements([first, second]);
      API.setSelectedElements([first, second]);

      const mergeButton = screen.getByTitle("Merge polygons");
      expect(mergeButton).toHaveClass("standalone");
      fireEvent.click(mergeButton);

      const [merged] = API.getSelectedElements();
      expect(merged.type).toBe("line");
      if (merged.type !== "line") {
        throw new Error("Expected a line");
      }
      expect(merged.polygon).toBe(true);
      expect(merged.points).toHaveLength(9);
      expect(merged.pointRoundness?.filter(Boolean)).toHaveLength(4);
      expect(
        window.h.elements.filter((element) => !element.isDeleted),
      ).toHaveLength(1);
    });

    it("merges selected overlapping smart polygons into a polygon line", () => {
      const first = API.createElement({
        type: "polygon",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        sides: 6,
      });
      const second = API.createElement({
        type: "polygon",
        x: 50,
        y: 25,
        width: 100,
        height: 100,
        sides: 5,
      });
      API.setElements([first, second]);
      API.setSelectedElements([first, second]);

      fireEvent.click(screen.getByTitle("Merge polygons"));

      const [merged] = API.getSelectedElements();
      expect(merged).toMatchObject({
        id: first.id,
        type: "line",
        polygon: true,
        angle: 0,
      });
      expect(
        window.h.elements.filter((element) => !element.isDeleted),
      ).toHaveLength(1);
    });

    it("should show active background top picks", () => {
      UI.clickTool("rectangle");

      const color = DEFAULT_ELEMENT_BACKGROUND_PICKS[1];

      // just in case we change it in the future
      expect(color).not.toBe(COLOR_PALETTE.transparent);

      API.setAppState({
        currentItemBackgroundColor: color,
      });
      const activeColor = queryByTestId(
        document.body,
        `color-top-pick-${color}`,
      );
      expect(activeColor).toHaveClass("active");
    });

    it("should show fill style when background non-transparent", () => {
      UI.clickTool("rectangle");

      const color = DEFAULT_ELEMENT_BACKGROUND_PICKS[1];

      // just in case we change it in the future
      expect(color).not.toBe(COLOR_PALETTE.transparent);

      API.setAppState({
        currentItemBackgroundColor: color,
        currentItemFillStyle: "hachure",
      });
      const hachureFillButton = queryByTestId(document.body, `fill-hachure`);

      expect(hachureFillButton).toHaveClass("active");
      API.setAppState({
        currentItemFillStyle: "solid",
      });
      const solidFillStyle = queryByTestId(document.body, `fill-solid`);
      expect(solidFillStyle).toHaveClass("active");
    });

    it("should not show fill style when background transparent", () => {
      UI.clickTool("rectangle");

      API.setAppState({
        currentItemBackgroundColor: COLOR_PALETTE.transparent,
        currentItemFillStyle: "hachure",
      });
      const hachureFillButton = queryByTestId(document.body, `fill-hachure`);

      expect(hachureFillButton).toBe(null);
    });

    it("should show horizontal text align for text tool", () => {
      UI.clickTool("text");

      API.setAppState({
        currentItemTextAlign: "right",
      });

      const centerTextAlign = queryByTestId(document.body, `align-right`);
      expect(centerTextAlign).toBeChecked();
    });
  });

  describe("properties when elements selected", () => {
    it("should show active styles when single element selected", () => {
      const rect = API.createElement({
        type: "rectangle",
        backgroundColor: "red",
        fillStyle: "cross-hatch",
      });
      API.setElements([rect]);
      API.setSelectedElements([rect]);

      const crossHatchButton = queryByTestId(document.body, `fill-cross-hatch`);
      expect(crossHatchButton).toHaveClass("active");
    });

    it("should not show fill style selected element's background is transparent", () => {
      const rect = API.createElement({
        type: "rectangle",
        backgroundColor: COLOR_PALETTE.transparent,
        fillStyle: "cross-hatch",
      });
      API.setElements([rect]);
      API.setSelectedElements([rect]);

      const crossHatchButton = queryByTestId(document.body, `fill-cross-hatch`);
      expect(crossHatchButton).toBe(null);
    });

    it("should highlight common stroke width of selected elements", () => {
      const rect1 = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.thin,
      });
      const rect2 = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.thin,
      });
      API.setElements([rect1, rect2]);
      API.setSelectedElements([rect1, rect2]);

      const thinStrokeWidthButton = queryByTestId(
        document.body,
        `strokeWidth-thin`,
      );
      expect(thinStrokeWidthButton).toBeChecked();
    });

    it("should highlight common stroke width key across freedraw and non-freedraw elements", () => {
      const rect = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.medium,
      });
      const freedraw = API.createElement({
        type: "freedraw",
        strokeWidth: FREEDRAW_STROKE_WIDTH.medium,
      });
      API.setElements([rect, freedraw]);
      API.setSelectedElements([rect, freedraw]);

      expect(queryByTestId(document.body, `strokeWidth-medium`)).toBeChecked();
    });

    it("should apply stroke width by element type", () => {
      const rect = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.thin,
      });
      const freedraw = API.createElement({
        type: "freedraw",
        strokeWidth: FREEDRAW_STROKE_WIDTH.thin,
      });
      API.setElements([rect, freedraw]);
      API.setSelectedElements([rect, freedraw]);

      const boldStrokeWidthButton = queryByTestId(
        document.body,
        `strokeWidth-bold`,
      );
      expect(boldStrokeWidthButton).not.toBe(null);
      fireEvent.click(boldStrokeWidthButton!);

      const selectedElements = API.getSelectedElements();
      const selectedRect = selectedElements.find(
        (element) => element.type === "rectangle",
      );
      const selectedFreedraw = selectedElements.find(
        (element) => element.type === "freedraw",
      );

      expect(selectedRect?.strokeWidth).toBe(STROKE_WIDTH.bold);
      expect(selectedFreedraw?.strokeWidth).toBe(FREEDRAW_STROKE_WIDTH.bold);
    });

    it("should create new elements with stroke width by element type", () => {
      API.setAppState({ currentItemStrokeWidthKey: "bold" });

      const rect = API.createElement({ type: "rectangle" });
      const freedraw = API.createElement({ type: "freedraw" });

      expect(rect.strokeWidth).toBe(STROKE_WIDTH.bold);
      expect(freedraw.strokeWidth).toBe(FREEDRAW_STROKE_WIDTH.bold);
    });

    it("should not highlight any stroke width button if no common style", () => {
      const rect1 = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.thin,
      });
      const rect2 = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.medium,
      });
      API.setElements([rect1, rect2]);
      API.setSelectedElements([rect1, rect2]);

      expect(queryByTestId(document.body, `strokeWidth-thin`)).not.toBe(null);
      expect(
        queryByTestId(document.body, `strokeWidth-thin`),
      ).not.toBeChecked();
      expect(
        queryByTestId(document.body, `strokeWidth-medium`),
      ).not.toBeChecked();
      expect(
        queryByTestId(document.body, `strokeWidth-bold`),
      ).not.toBeChecked();
    });

    it("should show properties of different element types when selected", () => {
      const rect = API.createElement({
        type: "rectangle",
        strokeWidth: STROKE_WIDTH.medium,
      });
      const text = API.createElement({
        type: "text",
        fontFamily: FONT_FAMILY["Comic Shanns"],
      });
      API.setElements([rect, text]);
      API.setSelectedElements([rect, text]);

      expect(queryByTestId(document.body, `strokeWidth-medium`)).toBeChecked();
      expect(queryByTestId(document.body, `font-family-code`)).toHaveClass(
        "active",
      );
    });
  });
});
