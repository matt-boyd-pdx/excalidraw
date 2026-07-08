import {
  bumpVersion,
  getSmartShapePoints,
  isElbowArrow,
  isLinearElement,
  isLineElement,
  LinearElementEditor,
  newLinearElement,
  unionPolygons,
} from "@excalidraw/element";
import { arrayToMap, invariant, ROUNDNESS } from "@excalidraw/common";
import {
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";

import {
  toggleLinePolygonState,
  CaptureUpdateAction,
} from "@excalidraw/element";

import type {
  ElementsMap,
  ExcalidrawElement,
  ExcalidrawLinearElement,
  ExcalidrawLineElement,
  ExcalidrawPolygonElement,
} from "@excalidraw/element/types";

import { DEFAULT_CATEGORIES } from "../components/CommandPalette/CommandPalette";
import { ToolButton } from "../components/ToolButton";
import {
  lineEditorIcon,
  mergePolygonsIcon,
  polygonIcon,
} from "../components/icons";
import { t } from "../i18n";

import { ButtonIcon } from "../components/ButtonIcon";

import { newElementWith } from "../../element/src/mutateElement";

import { register } from "./register";

export const actionToggleLinearEditor = register({
  name: "toggleLinearEditor",
  category: DEFAULT_CATEGORIES.elements,
  label: (elements, appState, app) => {
    const selectedElement = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
    })[0] as ExcalidrawLinearElement | undefined;

    return selectedElement?.type === "arrow"
      ? "labels.lineEditor.editArrow"
      : "labels.lineEditor.edit";
  },
  keywords: ["line"],
  trackEvent: {
    category: "element",
  },
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    if (
      !appState.selectedLinearElement?.isEditing &&
      selectedElements.length === 1 &&
      isLinearElement(selectedElements[0]) &&
      !isElbowArrow(selectedElements[0])
    ) {
      return true;
    }
    return false;
  },
  perform(elements, appState, _, app) {
    const selectedElement = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
      includeBoundTextElement: true,
    })[0] as ExcalidrawLinearElement;

    invariant(selectedElement, "No selected element found");
    invariant(
      appState.selectedLinearElement,
      "No selected linear element found",
    );
    invariant(
      selectedElement.id === appState.selectedLinearElement.elementId,
      "Selected element ID and linear editor elementId does not match",
    );

    const selectedLinearElement = {
      ...appState.selectedLinearElement,
      isEditing: !appState.selectedLinearElement.isEditing,
    };

    return {
      appState: {
        ...appState,
        selectedLinearElement,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
  PanelComponent: ({ appState, updateData, app }) => {
    const selectedElement = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
    })[0] as ExcalidrawLinearElement;

    if (!selectedElement) {
      return null;
    }

    const label = t(
      selectedElement.type === "arrow"
        ? "labels.lineEditor.editArrow"
        : "labels.lineEditor.edit",
    );
    return (
      <ToolButton
        type="button"
        icon={lineEditorIcon}
        title={label}
        aria-label={label}
        onClick={() => updateData(null)}
      />
    );
  },
});

export const actionTogglePolygon = register({
  name: "togglePolygon",
  category: DEFAULT_CATEGORIES.elements,
  icon: polygonIcon,
  keywords: ["loop"],
  label: (elements, appState, app) => {
    const selectedElements = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
    });

    const allPolygons = !selectedElements.some(
      (element) => !isLineElement(element) || !element.polygon,
    );

    return allPolygons
      ? "labels.polygon.breakPolygon"
      : "labels.polygon.convertToPolygon";
  },
  trackEvent: {
    category: "element",
  },
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
    });

    return (
      selectedElements.length > 0 &&
      selectedElements.every(
        (element) => isLineElement(element) && element.points.length >= 4,
      )
    );
  },
  perform(elements, appState, _, app) {
    const selectedElements = app.scene.getSelectedElements(appState);

    if (selectedElements.some((element) => !isLineElement(element))) {
      return false;
    }

    const targetElements = selectedElements as ExcalidrawLineElement[];

    // if one element not a polygon, convert all to polygon
    const nextPolygonState = targetElements.some((element) => !element.polygon);

    const targetElementsMap = arrayToMap(targetElements);

    return {
      elements: elements.map((element) => {
        if (!targetElementsMap.has(element.id) || !isLineElement(element)) {
          return element;
        }

        return newElementWith(element, {
          backgroundColor: nextPolygonState
            ? element.backgroundColor
            : "transparent",
          ...toggleLinePolygonState(element, nextPolygonState),
        });
      }),
      appState,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
  PanelComponent: ({ appState, updateData, app }) => {
    const selectedElements = app.scene.getSelectedElements({
      selectedElementIds: appState.selectedElementIds,
    });

    if (
      selectedElements.length === 0 ||
      selectedElements.some(
        (element) =>
          !isLineElement(element) ||
          // only show polygon button if every selected element is already
          // a polygon, effectively showing this button only to allow for
          // disabling the polygon state
          !element.polygon ||
          element.points.length < 3,
      )
    ) {
      return null;
    }

    const allPolygon = selectedElements.every(
      (element) => isLineElement(element) && element.polygon,
    );

    const label = t(
      allPolygon
        ? "labels.polygon.breakPolygon"
        : "labels.polygon.convertToPolygon",
    );

    return (
      <ButtonIcon
        icon={polygonIcon}
        title={label}
        aria-label={label}
        active={allPolygon}
        onClick={() => updateData(null)}
        style={{ marginLeft: "auto" }}
      />
    );
  },
});

const isMergeablePolygon = <T extends ExcalidrawElement>(
  element: T,
): element is T & (ExcalidrawLineElement | ExcalidrawPolygonElement) =>
  (isLineElement(element) && element.polygon) || element.type === "polygon";

const getPolygonUnionInput = (
  element: ExcalidrawLineElement | ExcalidrawPolygonElement,
  elementsMap: ElementsMap,
) => {
  if (isLineElement(element)) {
    return {
      points: LinearElementEditor.getPointsGlobalCoordinates(
        element,
        elementsMap,
      ),
      pointRoundness: element.points.map(
        (_, index) => element.pointRoundness?.[index] ?? !!element.roundness,
      ),
    };
  }

  const center = pointFrom<GlobalPoint>(
    element.x + element.width / 2,
    element.y + element.height / 2,
  );
  const points = getSmartShapePoints(element).map((point) =>
    pointRotateRads(
      pointFrom<GlobalPoint>(element.x + point[0], element.y + point[1]),
      center,
      element.angle,
    ),
  );

  return {
    points,
    pointRoundness: points.map(() => false),
  };
};

export const actionMergePolygons = register({
  name: "mergePolygons",
  category: DEFAULT_CATEGORIES.elements,
  icon: mergePolygonsIcon,
  keywords: ["union", "combine", "polygon"],
  label: "labels.polygon.mergePolygons",
  trackEvent: {
    category: "element",
  },
  predicate: (elements, appState, _, app) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    return (
      selectedElements.length > 1 && selectedElements.every(isMergeablePolygon)
    );
  },
  perform(elements, appState, _, app) {
    const selection = app.scene.getSelectedElements(appState);
    if (
      selection.length < 2 ||
      selection.some((element) => !isMergeablePolygon(element))
    ) {
      return false;
    }
    const selectedElements = selection.filter(isMergeablePolygon);
    const elementsMap = app.scene.getNonDeletedElementsMap();
    const union = unionPolygons(
      selectedElements.map((element) =>
        getPolygonUnionInput(element, elementsMap),
      ),
    );
    if (!union) {
      return false;
    }

    const minX = Math.min(...union.points.map((point) => point[0]));
    const minY = Math.min(...union.points.map((point) => point[1]));
    const maxX = Math.max(...union.points.map((point) => point[0]));
    const maxY = Math.max(...union.points.map((point) => point[1]));
    const points = union.points.map((point) =>
      pointFrom<LocalPoint>(point[0] - minX, point[1] - minY),
    );
    const primary = selectedElements[0];
    const selectedIds = new Set(selectedElements.map((element) => element.id));

    return {
      elements: elements.map((element) => {
        if (element.id === primary.id && isLineElement(element)) {
          return newElementWith(element, {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
            angle: 0 as Radians,
            points,
            polygon: true,
            startBinding: null,
            endBinding: null,
            startArrowhead: null,
            endArrowhead: null,
            pointRoundness: union.pointRoundness,
            roundness: union.pointRoundness.some(Boolean)
              ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
              : null,
          });
        }
        if (element.id === primary.id && element.type === "polygon") {
          return bumpVersion(
            newLinearElement({
              ...element,
              type: "line",
              x: minX,
              y: minY,
              width: maxX - minX,
              height: maxY - minY,
              angle: 0 as Radians,
              points,
              polygon: true,
              pointRoundness: union.pointRoundness,
              roundness: union.pointRoundness.some(Boolean)
                ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
                : null,
            }),
          );
        }
        if (selectedIds.has(element.id)) {
          return newElementWith(element, { isDeleted: true });
        }
        return element;
      }),
      appState: {
        ...appState,
        selectedElementIds: { [primary.id]: true },
        selectedLinearElement: null,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    };
  },
  PanelComponent: ({ appState, updateData, app }) => {
    const selectedElements = app.scene.getSelectedElements(appState);
    if (
      selectedElements.length < 2 ||
      selectedElements.some((element) => !isMergeablePolygon(element))
    ) {
      return null;
    }
    return (
      <ButtonIcon
        icon={mergePolygonsIcon}
        title={t("labels.polygon.mergePolygons")}
        aria-label={t("labels.polygon.mergePolygons")}
        standalone
        onClick={() => updateData(null)}
      />
    );
  },
});
