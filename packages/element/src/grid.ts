import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type { ExcalidrawGridElement } from "./types";

export const DEFAULT_SMART_GRID_DIMENSIONS = [2, 2] as const;
export const DEFAULT_SMART_GRID_SPACING = 0;
export const MAX_SMART_GRID_DIMENSION = 20;
export const MAX_SMART_GRID_SPACING = 1000;

export const normalizeGridDimensions = (
  value: unknown,
): readonly [number, number] => {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
    ? value.split(",")
    : [];
  if (values.length < 2) {
    return DEFAULT_SMART_GRID_DIMENSIONS;
  }
  const dimensions = values
    .slice(0, 2)
    .map((item) =>
      Math.min(MAX_SMART_GRID_DIMENSION, Math.max(1, Math.round(Number(item)))),
    );
  return dimensions.every(Number.isFinite)
    ? (dimensions as [number, number])
    : DEFAULT_SMART_GRID_DIMENSIONS;
};

export const gridDimensionsToAttribute = (dimensions: unknown) =>
  normalizeGridDimensions(dimensions).join(",");

export const normalizeGridSpacing = (value: unknown) => {
  const spacing = Number(value);
  return Number.isFinite(spacing)
    ? Math.min(MAX_SMART_GRID_SPACING, Math.max(0, spacing))
    : DEFAULT_SMART_GRID_SPACING;
};

export type GridCell = {
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export const getGridCells = (
  element: Pick<
    ExcalidrawGridElement,
    "width" | "height" | "gridDimensions" | "gridSpacing"
  >,
): readonly GridCell[] => {
  const [rows, columns] = normalizeGridDimensions(element.gridDimensions);
  const requestedSpacing = normalizeGridSpacing(element.gridSpacing);
  const maxHorizontalSpacing =
    columns > 1 ? Math.abs(element.width) / (columns - 1) : requestedSpacing;
  const maxVerticalSpacing =
    rows > 1 ? Math.abs(element.height) / (rows - 1) : requestedSpacing;
  const spacing = Math.min(
    requestedSpacing,
    maxHorizontalSpacing,
    maxVerticalSpacing,
  );
  const cellWidth = (element.width - spacing * (columns - 1)) / columns;
  const cellHeight = (element.height - spacing * (rows - 1)) / rows;

  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return {
      row,
      column,
      x: column * (cellWidth + spacing),
      y: row * (cellHeight + spacing),
      width: cellWidth,
      height: cellHeight,
    };
  });
};

export const getGridOutlinePoints = (
  element: Pick<ExcalidrawGridElement, "width" | "height">,
): readonly LocalPoint[] => [
  pointFrom<LocalPoint>(0, 0),
  pointFrom<LocalPoint>(element.width, 0),
  pointFrom<LocalPoint>(element.width, element.height),
  pointFrom<LocalPoint>(0, element.height),
];
