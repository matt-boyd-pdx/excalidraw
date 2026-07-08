import React from "react";
import { expect } from "vitest";

import { reseed } from "@excalidraw/common";
import {
  computeBoundTextPosition,
  getBoundTextElement,
  getElementAbsoluteCoords,
} from "@excalidraw/element";
import {
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
} from "@excalidraw/math";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { UI } from "./helpers/ui";
import { render, unmountComponent } from "./test-utils";

unmountComponent();

beforeEach(() => {
  localStorage.clear();
  reseed(7);
});

test("polygon-bound text rotates around the polygon center", async () => {
  await render(<Excalidraw />);
  const textId = "polygon-rotation-label";
  const polygon = API.createElement({
    type: "line",
    x: 100,
    y: 100,
    points: [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(240, 0),
      pointFrom<LocalPoint>(240, 140),
      pointFrom<LocalPoint>(0, 140),
      pointFrom<LocalPoint>(0, 0),
    ],
    polygon: true,
    boundElements: [{ type: "text", id: textId }],
  });
  const text = API.createElement({
    type: "text",
    id: textId,
    x: 135,
    y: 125,
    text: "Offset label",
    width: 110,
    height: 24,
    containerId: polygon.id,
  });
  API.setElements([polygon, text]);

  const [, , , , centerX, centerY] = getElementAbsoluteCoords(
    polygon,
    new Map([[polygon.id, polygon]]),
  );
  const originalTextCenter = pointFrom<GlobalPoint>(
    text.x + text.width / 2,
    text.y + text.height / 2,
  );

  UI.rotate(polygon, [60, 36]);

  const updatedPolygon = window.h.elements[0];
  const updatedText = window.h.elements[1];
  const expectedTextCenter = pointRotateRads(
    originalTextCenter,
    pointFrom<GlobalPoint>(centerX, centerY),
    updatedPolygon.angle,
  );
  expect(updatedText.x + updatedText.width / 2).toBeCloseTo(
    expectedTextCenter[0],
  );
  expect(updatedText.y + updatedText.height / 2).toBeCloseTo(
    expectedTextCenter[1],
  );
  expect(updatedText.angle).toBeCloseTo(updatedPolygon.angle);
});

test("long-arrow text rotates with its bounding box", async () => {
  await render(<Excalidraw />);
  const textId = "long-arrow-rotation-label";
  const arrow = API.createElement({
    type: "pathArrow",
    x: 100,
    y: 100,
    points: [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(120, 80),
      pointFrom<LocalPoint>(240, 0),
    ],
    pathBodyWidth: 30,
    boundElements: [{ type: "text", id: textId }],
  });
  const text = API.createElement({
    type: "text",
    id: textId,
    text: "Arrow label",
    width: 100,
    height: 24,
    containerId: arrow.id,
  });
  API.setElements([arrow, text]);

  const elementsMap = window.h.app.scene.getNonDeletedElementsMap();
  const boundText = getBoundTextElement(arrow, elementsMap);
  if (!boundText) {
    throw new Error("Expected bound text");
  }
  const originalTextPosition = computeBoundTextPosition(
    arrow,
    boundText,
    elementsMap,
  );
  const originalTextCenter = pointFrom<GlobalPoint>(
    originalTextPosition.x + boundText.width / 2,
    originalTextPosition.y + boundText.height / 2,
  );
  const [, , , , centerX, centerY] = getElementAbsoluteCoords(
    arrow,
    elementsMap,
  );

  UI.rotate(arrow, [60, 36]);

  const updatedArrow = window.h.elements[0];
  const updatedText = window.h.elements[1];
  const expectedTextCenter = pointRotateRads(
    originalTextCenter,
    pointFrom<GlobalPoint>(centerX, centerY),
    updatedArrow.angle,
  );
  expect(updatedText.x + updatedText.width / 2).toBeCloseTo(
    expectedTextCenter[0],
  );
  expect(updatedText.y + updatedText.height / 2).toBeCloseTo(
    expectedTextCenter[1],
  );
  expect(updatedText.angle).toBeCloseTo(updatedArrow.angle);
});

test("unselected bound arrow updates when rotating its target element", async () => {
  await render(<Excalidraw />);
  const rectangle = UI.createElement("rectangle", {
    width: 200,
    height: 100,
  });
  const arrow = UI.createElement("arrow", {
    x: -80,
    y: 50,
    width: 85,
    height: 0,
  });

  expect(arrow.endBinding?.elementId).toEqual(rectangle.id);

  UI.rotate(rectangle, [60, 36], { shift: true });

  expect(arrow.endBinding?.elementId).toEqual(rectangle.id);
  expect(arrow.x).toBeCloseTo(-80);
  expect(arrow.y).toBeCloseTo(50);
  expect(arrow.width).toBeCloseTo(132.491, 1);
  expect(arrow.height).toBeCloseTo(82.267, 1);
});

test("unselected bound arrows update when rotating their target elements", async () => {
  await render(<Excalidraw />);
  const ellipse = UI.createElement("ellipse", {
    x: 0,
    y: 80,
    width: 300,
    height: 120,
  });
  const ellipseArrow = UI.createElement("arrow", {
    x: -10,
    y: 80,
    width: 50,
    height: 60,
  });
  const text = UI.createElement("text", {
    position: 220,
  });
  await UI.editText(text, "test");
  const textArrow = UI.createElement("arrow", {
    x: 360,
    y: 300,
    width: -140,
    height: -60,
  });

  expect(ellipseArrow.endBinding?.elementId).toEqual(ellipse.id);
  expect(textArrow.endBinding?.elementId).toEqual(text.id);

  UI.rotate([ellipse, text], [-82, 23], { shift: true });

  expect(ellipseArrow.endBinding?.elementId).toEqual(ellipse.id);
  expect(ellipseArrow.x).toEqual(-10);
  expect(ellipseArrow.y).toEqual(80);
  expect(ellipseArrow.points[0]).toEqual([0, 0]);
  expect(ellipseArrow.points[1][0]).toBeCloseTo(66.317, 1);
  expect(ellipseArrow.points[1][1]).toBeCloseTo(144.38, 1);

  expect(textArrow.endBinding?.elementId).toEqual(text.id);
  expect(textArrow.x).toEqual(360);
  expect(textArrow.y).toEqual(300);
  expect(textArrow.points[0]).toEqual([0, 0]);
  expect(textArrow.points[1][0]).toBeCloseTo(-95.4635969899922, 0);
  expect(textArrow.points[1][1]).toBeCloseTo(-126.8785027399889, 0);
});
