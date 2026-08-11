import { COLOR_PALETTE } from "@excalidraw/common";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type { ExcalidrawManyToManyElement, FixedPoint } from "./types";

export const DEFAULT_MANY_TO_MANY_COUNTS = [2, 3] as const;
export const MAX_MANY_TO_MANY_GROUPS = 8;
export const MAX_MANY_TO_MANY_POINTS_PER_GROUP = 20;
export const MANY_TO_MANY_POINT_HANDLE_SIZE = 10;

export const MANY_TO_MANY_COLORS = [
  COLOR_PALETTE.blue[4],
  COLOR_PALETTE.red[4],
  COLOR_PALETTE.green[4],
  COLOR_PALETTE.orange[4],
  COLOR_PALETTE.violet[4],
  COLOR_PALETTE.cyan[4],
  COLOR_PALETTE.pink[4],
  COLOR_PALETTE.yellow[4],
] as const;

export const normalizeManyToManyCounts = (
  value: unknown,
): readonly number[] => {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
    ? value.split(",")
    : [];
  const counts = values
    .slice(0, MAX_MANY_TO_MANY_GROUPS)
    .map((item) => Math.round(Number(item)))
    .filter((item) => Number.isFinite(item) && item > 0)
    .map((item) => Math.min(item, MAX_MANY_TO_MANY_POINTS_PER_GROUP));
  return counts.length ? counts : DEFAULT_MANY_TO_MANY_COUNTS;
};

export const manyToManyCountsToAttribute = (counts: readonly number[]) =>
  normalizeManyToManyCounts(counts).join(",");

const getDefaultNormalizedPoints = (
  counts: readonly number[],
): readonly FixedPoint[] => {
  if (counts.length === 1) {
    const count = counts[0];
    return Array.from({ length: count }, (_, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
      return [
        0.5 + Math.cos(angle) * 0.38,
        0.5 + Math.sin(angle) * 0.38,
      ] as FixedPoint;
    });
  }

  return counts.flatMap((count, groupIndex) =>
    Array.from(
      { length: count },
      (_, pointIndex) =>
        [
          (groupIndex + 1) / (counts.length + 1),
          (pointIndex + 1) / (count + 1),
        ] as FixedPoint,
    ),
  );
};

export const getManyToManyNormalizedPoints = (
  element: ExcalidrawManyToManyElement,
): readonly FixedPoint[] => {
  const defaults = getDefaultNormalizedPoints(
    normalizeManyToManyCounts(element.groupCounts),
  );
  return defaults.map((point, index) => {
    const saved = element.pointPositions?.[index];
    return saved && Number.isFinite(saved[0]) && Number.isFinite(saved[1])
      ? saved
      : point;
  });
};

export const reconcileManyToManyPointValues = <T>(
  previousCountsValue: unknown,
  nextCountsValue: unknown,
  previousValues: readonly T[] | undefined,
  defaults: readonly T[],
): readonly T[] => {
  const previousCounts = normalizeManyToManyCounts(previousCountsValue);
  const nextCounts = normalizeManyToManyCounts(nextCountsValue);
  let previousOffset = 0;
  let nextOffset = 0;
  const values: T[] = [];

  nextCounts.forEach((nextCount, groupIndex) => {
    const previousCount = previousCounts[groupIndex] ?? 0;
    for (let pointIndex = 0; pointIndex < nextCount; pointIndex++) {
      values[nextOffset + pointIndex] =
        pointIndex < previousCount &&
        previousValues?.[previousOffset + pointIndex] !== undefined
          ? previousValues[previousOffset + pointIndex]
          : defaults[nextOffset + pointIndex];
    }
    previousOffset += previousCount;
    nextOffset += nextCount;
  });
  return values;
};

export const reconcileManyToManyPointPositions = (
  element: ExcalidrawManyToManyElement,
  nextCountsValue: unknown,
) => {
  const nextCounts = normalizeManyToManyCounts(nextCountsValue);
  const defaults = getDefaultNormalizedPoints(nextCounts);
  return reconcileManyToManyPointValues(
    element.groupCounts,
    nextCounts,
    element.pointPositions,
    defaults,
  );
};

export const getManyToManyPoints = (
  element: ExcalidrawManyToManyElement,
): readonly LocalPoint[] =>
  getManyToManyNormalizedPoints(element).map(([x, y]) =>
    pointFrom<LocalPoint>(x * element.width, y * element.height),
  );

export const getManyToManyPointGroups = (
  element: ExcalidrawManyToManyElement,
) => {
  const counts = normalizeManyToManyCounts(element.groupCounts);
  const points = getManyToManyPoints(element);
  let offset = 0;
  return counts.map((count, groupIndex) => {
    const group = points.slice(offset, offset + count).map((point, index) => ({
      point,
      pointIndex: offset + index,
      groupIndex,
    }));
    offset += count;
    return group;
  });
};

export const getManyToManyEdges = (
  element: ExcalidrawManyToManyElement,
): readonly [LocalPoint, LocalPoint][] => {
  const groups = getManyToManyPointGroups(element);
  const edges: [LocalPoint, LocalPoint][] = [];

  if (groups.length === 1) {
    for (let i = 0; i < groups[0].length; i++) {
      for (let j = i + 1; j < groups[0].length; j++) {
        edges.push([groups[0][i].point, groups[0][j].point]);
      }
    }
    return edges;
  }

  for (let first = 0; first < groups.length; first++) {
    for (let second = first + 1; second < groups.length; second++) {
      for (const start of groups[first]) {
        for (const end of groups[second]) {
          edges.push([start.point, end.point]);
        }
      }
    }
  }
  return edges;
};

export const fitManyToManyElementToPoints = (
  element: ExcalidrawManyToManyElement,
  pointPositions: readonly FixedPoint[],
) => {
  const elementWithPoints = { ...element, pointPositions };
  const points = getManyToManyPoints(elementWithPoints);
  if (!points.length) {
    return { pointPositions };
  }

  const padding = MANY_TO_MANY_POINT_HANDLE_SIZE / 2;
  const minX = Math.min(...points.map((point) => point[0])) - padding;
  const minY = Math.min(...points.map((point) => point[1])) - padding;
  const maxX = Math.max(...points.map((point) => point[0])) + padding;
  const maxY = Math.max(...points.map((point) => point[1])) + padding;
  const width = maxX - minX;
  const height = maxY - minY;

  const oldCenterX = element.width / 2;
  const oldCenterY = element.height / 2;
  const localCenterX = (minX + maxX) / 2;
  const localCenterY = (minY + maxY) / 2;
  const deltaX = localCenterX - oldCenterX;
  const deltaY = localCenterY - oldCenterY;
  const cos = Math.cos(element.angle);
  const sin = Math.sin(element.angle);
  const rotatedDeltaX = deltaX * cos - deltaY * sin;
  const rotatedDeltaY = deltaX * sin + deltaY * cos;
  const globalCenterX = element.x + oldCenterX + rotatedDeltaX;
  const globalCenterY = element.y + oldCenterY + rotatedDeltaY;

  return {
    x: globalCenterX - width / 2,
    y: globalCenterY - height / 2,
    width,
    height,
    pointPositions: points.map(
      (point) =>
        [(point[0] - minX) / width, (point[1] - minY) / height] as FixedPoint,
    ),
  };
};
