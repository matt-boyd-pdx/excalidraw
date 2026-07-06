import { API } from "@excalidraw/excalidraw/tests/helpers/api";

import {
  hasBoundTextElement,
  isBindableElement,
  isBindingElementType,
  isExcalidrawElement,
  isFlowchartNodeElement,
} from "../src/typeChecks";

describe("Test TypeChecks", () => {
  describe("Test hasBoundTextElement", () => {
    it("should return true for text bindable containers with bound text", () => {
      expect(
        hasBoundTextElement(
          API.createElement({
            type: "rectangle",
            boundElements: [{ type: "text", id: "text-id" }],
          }),
        ),
      ).toBeTruthy();

      expect(
        hasBoundTextElement(
          API.createElement({
            type: "ellipse",
            boundElements: [{ type: "text", id: "text-id" }],
          }),
        ),
      ).toBeTruthy();

      expect(
        hasBoundTextElement(
          API.createElement({
            type: "arrow",
            boundElements: [{ type: "text", id: "text-id" }],
          }),
        ),
      ).toBeTruthy();
    });

    it("should return false for text bindable containers without bound text", () => {
      expect(
        hasBoundTextElement(
          API.createElement({
            type: "freedraw",
            boundElements: [{ type: "arrow", id: "arrow-id" }],
          }),
        ),
      ).toBeFalsy();
    });

    it("should return false for non text bindable containers", () => {
      expect(
        hasBoundTextElement(
          API.createElement({
            type: "freedraw",
            boundElements: [{ type: "text", id: "text-id" }],
          }),
        ),
      ).toBeFalsy();
    });

    expect(
      hasBoundTextElement(
        API.createElement({
          type: "image",
          boundElements: [{ type: "text", id: "text-id" }],
        }),
      ),
    ).toBeFalsy();
  });

  describe("Test block arrow classification", () => {
    it("should be a generic shape without connector or flowchart binding behavior", () => {
      const blockArrow = API.createElement({
        type: "blockArrow",
      });

      expect(isExcalidrawElement(blockArrow)).toBe(true);
      expect(isBindingElementType(blockArrow.type)).toBe(false);
      expect(isBindableElement(blockArrow)).toBe(false);
      expect(isFlowchartNodeElement(blockArrow)).toBe(false);
    });
  });
});
