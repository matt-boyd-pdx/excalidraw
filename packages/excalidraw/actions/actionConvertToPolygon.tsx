import {
  bumpVersion,
  CaptureUpdateAction,
  computeBoundTextPosition,
  getBoundTextElement,
  getSmartShapePoints,
  isSmartShapeElement,
  LinearElementEditor,
  newElementWith,
  newLinearElement,
  newElement,
  getGridCells,
  syncInvalidIndices,
} from "@excalidraw/element";

import { randomId } from "@excalidraw/common";

import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ButtonIcon } from "../components/ButtonIcon";
import { polygonIcon } from "../components/icons";
import { t } from "../i18n";

import { register } from "./register";

const getOutlineSize = (points: readonly LocalPoint[]) => {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
};

const isConvertibleToPolygon = (element: ExcalidrawElement) =>
  (isSmartShapeElement(element) && element.type !== "manyToMany") ||
  element.type === "rectangle" ||
  element.type === "diamond" ||
  element.type === "ellipse";

const getElementOutline = (element: ExcalidrawElement): LocalPoint[] => {
  if (isSmartShapeElement(element)) {
    return [...getSmartShapePoints(element)];
  }

  if (element.type === "diamond") {
    return [
      pointFrom<LocalPoint>(element.width / 2, 0),
      pointFrom<LocalPoint>(element.width, element.height / 2),
      pointFrom<LocalPoint>(element.width / 2, element.height),
      pointFrom<LocalPoint>(0, element.height / 2),
    ];
  }

  if (element.type === "ellipse") {
    const pointCount = 16;
    return Array.from({ length: pointCount }, (_, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / pointCount;
      return pointFrom<LocalPoint>(
        element.width / 2 + Math.cos(angle) * (element.width / 2),
        element.height / 2 + Math.sin(angle) * (element.height / 2),
      );
    });
  }

  return [
    pointFrom<LocalPoint>(0, 0),
    pointFrom<LocalPoint>(element.width, 0),
    pointFrom<LocalPoint>(element.width, element.height),
    pointFrom<LocalPoint>(0, element.height),
  ];
};

export const actionConvertToPolygon = register({
  name: "convertToPolygon",
  label: "labels.polygon.convertToPolygon",
  icon: polygonIcon,
  keywords: ["convert", "outline", "polygon", "line"],
  trackEvent: {
    category: "element",
  },
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    return (
      selectedElements.length > 0 &&
      selectedElements.every(isConvertibleToPolygon)
    );
  },
  perform(elements, appState, _, app) {
    const elementsMap = app.scene.getNonDeletedElementsMap();
    const boundTextPositions = new Map<
      ExcalidrawElement["id"],
      { x: number; y: number; angle?: ExcalidrawElement["angle"] }
    >();
    for (const element of app.scene.getSelectedElements(appState)) {
      if (!isConvertibleToPolygon(element)) {
        continue;
      }
      const boundText = getBoundTextElement(element, elementsMap);
      if (boundText) {
        boundTextPositions.set(boundText.id, {
          ...computeBoundTextPosition(element, boundText, elementsMap),
          ...(element.type === "pathArrow" ? { angle: element.angle } : {}),
        });
      }
    }

    const selectedElementIds = {
      ...appState.selectedElementIds,
    };
    const selectedGroupIds = {
      ...appState.selectedGroupIds,
    };
    const convertedElements = (
      elements as readonly ExcalidrawElement[]
    ).flatMap((element) => {
      const boundTextPosition = boundTextPositions.get(element.id);
      if (boundTextPosition) {
        return [newElementWith(element, boundTextPosition)];
      }
      if (
        !appState.selectedElementIds[element.id] ||
        !isConvertibleToPolygon(element)
      ) {
        return [element];
      }

      if (element.type === "grid") {
        const gridGroupId = randomId();
        const centerX = element.x + element.width / 2;
        const centerY = element.y + element.height / 2;
        const cos = Math.cos(element.angle);
        const sin = Math.sin(element.angle);
        const cells = getGridCells(element).map((cell, index) => {
          const localCenterX = cell.x + cell.width / 2;
          const localCenterY = cell.y + cell.height / 2;
          const deltaX = localCenterX - element.width / 2;
          const deltaY = localCenterY - element.height / 2;
          const cellElement = newElement({
            type: "rectangle",
            x: centerX + deltaX * cos - deltaY * sin - cell.width / 2,
            y: centerY + deltaX * sin + deltaY * cos - cell.height / 2,
            width: cell.width,
            height: cell.height,
            angle: element.angle,
            strokeColor: element.strokeColor,
            backgroundColor: element.backgroundColor,
            fillStyle: element.fillStyle,
            strokeWidth: element.strokeWidth,
            strokeStyle: element.strokeStyle,
            roughness: element.roughness,
            opacity: element.opacity,
            roundness: element.roundness,
            groupIds: [gridGroupId, ...element.groupIds],
            frameId: element.frameId,
            boundElements: index === 0 ? element.boundElements : null,
            link: element.link,
            locked: element.locked,
            customData: element.customData,
          });
          return index === 0 ? { ...cellElement, id: element.id } : cellElement;
        });
        delete selectedElementIds[element.id];
        cells.forEach((cell) => {
          selectedElementIds[cell.id] = true;
        });
        selectedGroupIds[gridGroupId] = true;
        return cells;
      }

      const outline = getElementOutline(element);
      const pointRoundness = element.type === "ellipse";
      const lineElement = newLinearElement({
        ...element,
        type: "line",
        ...getOutlineSize(outline),
        points: [...outline, outline[0]],
        polygon: true,
        pointRoundness: [...outline.map(() => pointRoundness), pointRoundness],
        roundness: null,
        startArrowhead: null,
        endArrowhead: null,
      });
      const convertedElement = bumpVersion(
        newLinearElement({
          ...lineElement,
          ...LinearElementEditor.getNormalizeElementPointsAndCoords(
            lineElement,
          ),
        }),
      );
      return [convertedElement];
    });

    return {
      elements: syncInvalidIndices(convertedElements),
      appState: {
        ...appState,
        selectedElementIds,
        selectedGroupIds,
        selectedLinearElement: null,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
  PanelComponent: ({ appState, updateData, app }) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    if (
      selectedElements.length === 0 ||
      selectedElements.some((element) => !isConvertibleToPolygon(element))
    ) {
      return null;
    }

    return (
      <ButtonIcon
        icon={polygonIcon}
        title={t("labels.polygon.convertToPolygon")}
        aria-label={t("labels.polygon.convertToPolygon")}
        standalone
        onClick={() => updateData(null)}
      />
    );
  },
});
