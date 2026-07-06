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
    it("should be a generic bindable shape without connector or flowchart behavior", () => {
      const blockArrow = API.createElement({
        type: "blockArrow",
      });

      if (blockArrow.type !== "blockArrow") {
        throw new Error("Expected blockArrow");
      }

      expect(isExcalidrawElement(blockArrow)).toBe(true);
      expect(isBindingElementType(blockArrow.type)).toBe(false);
      expect(isBindableElement(blockArrow)).toBe(true);
      expect(isFlowchartNodeElement(blockArrow)).toBe(false);
      expect(blockArrow.headSize).toBe(0.35);
      expect(blockArrow.bodyWidth).toBe(0.5);
    });

    it("should support custom block arrow proportions", () => {
      const blockArrow = API.createElement({
        type: "blockArrow",
        headSize: 0.55,
        bodyWidth: 0.65,
      });

      if (blockArrow.type !== "blockArrow") {
        throw new Error("Expected blockArrow");
      }

      expect(blockArrow.headSize).toBe(0.55);
      expect(blockArrow.bodyWidth).toBe(0.65);
    });
  });
});
