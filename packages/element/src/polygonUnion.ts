import { pointFrom, pointsEqual, type GlobalPoint } from "@excalidraw/math";

const EPSILON = 1e-7;
const KEY_PRECISION = 1e6;

export type PolygonUnionInput = {
  points: readonly GlobalPoint[];
  pointRoundness: readonly boolean[];
};

export type PolygonUnionResult = {
  points: GlobalPoint[];
  pointRoundness: boolean[];
};

type Vertex = { point: GlobalPoint; curved: boolean };
type Edge = {
  polygonIndex: number;
  from: Vertex;
  to: Vertex;
  splits: number[];
};
type BoundarySegment = { from: Vertex; to: Vertex };

const pointKey = (point: GlobalPoint) =>
  `${Math.round(point[0] * KEY_PRECISION)},${Math.round(
    point[1] * KEY_PRECISION,
  )}`;

const cross = (ax: number, ay: number, bx: number, by: number) =>
  ax * by - ay * bx;

const interpolate = (a: GlobalPoint, b: GlobalPoint, t: number) =>
  pointFrom<GlobalPoint>(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);

const signedArea = (vertices: readonly Vertex[]) =>
  vertices.reduce((area, vertex, index) => {
    const next = vertices[(index + 1) % vertices.length];
    return (
      area + vertex.point[0] * next.point[1] - next.point[0] * vertex.point[1]
    );
  }, 0) / 2;

const normalizePolygon = ({ points, pointRoundness }: PolygonUnionInput) => {
  const withoutClosure =
    points.length > 2 && pointsEqual(points[0], points[points.length - 1])
      ? points.slice(0, -1)
      : points;
  const vertices = withoutClosure.map((point, index) => ({
    point,
    curved: pointRoundness[index] ?? false,
  }));
  return signedArea(vertices) < 0 ? [...vertices].reverse() : vertices;
};

const pointOnSegment = (point: GlobalPoint, a: GlobalPoint, b: GlobalPoint) => {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const apx = point[0] - a[0];
  const apy = point[1] - a[1];
  return (
    Math.abs(cross(abx, aby, apx, apy)) <= EPSILON &&
    point[0] >= Math.min(a[0], b[0]) - EPSILON &&
    point[0] <= Math.max(a[0], b[0]) + EPSILON &&
    point[1] >= Math.min(a[1], b[1]) - EPSILON &&
    point[1] <= Math.max(a[1], b[1]) + EPSILON
  );
};

const pointInPolygonStrict = (
  point: GlobalPoint,
  polygon: readonly Vertex[],
) => {
  let inside = false;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index].point;
    const b = polygon[(index + 1) % polygon.length].point;
    if (pointOnSegment(point, a, b)) {
      return false;
    }
    const aIsAbove = a[1] > point[1];
    const bIsAbove = b[1] > point[1];
    if (
      aIsAbove !== bIsAbove &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      inside = !inside;
    }
  }
  return inside;
};

const parameterOnSegment = (
  point: GlobalPoint,
  a: GlobalPoint,
  b: GlobalPoint,
) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return Math.abs(dx) >= Math.abs(dy)
    ? dx === 0
      ? 0
      : (point[0] - a[0]) / dx
    : dy === 0
    ? 0
    : (point[1] - a[1]) / dy;
};

const addIntersections = (first: Edge, second: Edge) => {
  const p = first.from.point;
  const q = second.from.point;
  const rx = first.to.point[0] - p[0];
  const ry = first.to.point[1] - p[1];
  const sx = second.to.point[0] - q[0];
  const sy = second.to.point[1] - q[1];
  const denominator = cross(rx, ry, sx, sy);
  const qpx = q[0] - p[0];
  const qpy = q[1] - p[1];

  if (Math.abs(denominator) > EPSILON) {
    const t = cross(qpx, qpy, sx, sy) / denominator;
    const u = cross(qpx, qpy, rx, ry) / denominator;
    if (
      t >= -EPSILON &&
      t <= 1 + EPSILON &&
      u >= -EPSILON &&
      u <= 1 + EPSILON
    ) {
      first.splits.push(Math.max(0, Math.min(1, t)));
      second.splits.push(Math.max(0, Math.min(1, u)));
    }
    return;
  }

  if (Math.abs(cross(qpx, qpy, rx, ry)) > EPSILON) {
    return;
  }
  for (const point of [first.from.point, first.to.point]) {
    if (pointOnSegment(point, second.from.point, second.to.point)) {
      second.splits.push(
        parameterOnSegment(point, second.from.point, second.to.point),
      );
    }
  }
  for (const point of [second.from.point, second.to.point]) {
    if (pointOnSegment(point, first.from.point, first.to.point)) {
      first.splits.push(
        parameterOnSegment(point, first.from.point, first.to.point),
      );
    }
  }
};

const vertexAt = (edge: Edge, t: number): Vertex => ({
  point: interpolate(edge.from.point, edge.to.point, t),
  curved:
    t <= EPSILON ? edge.from.curved : t >= 1 - EPSILON ? edge.to.curved : false,
});

const traceLoops = (segments: readonly BoundarySegment[]) => {
  const outgoing = new Map<string, number[]>();
  segments.forEach((segment, index) => {
    const key = pointKey(segment.from.point);
    outgoing.set(key, [...(outgoing.get(key) ?? []), index]);
  });
  const unused = new Set(segments.map((_, index) => index));
  const loops: Vertex[][] = [];

  while (unused.size) {
    const firstIndex = unused.values().next().value as number;
    const first = segments[firstIndex];
    const loop: Vertex[] = [first.from];
    let segmentIndex = firstIndex;
    const startKey = pointKey(first.from.point);

    while (unused.has(segmentIndex)) {
      unused.delete(segmentIndex);
      const segment = segments[segmentIndex];
      const endKey = pointKey(segment.to.point);
      if (endKey === startKey) {
        break;
      }
      loop.push(segment.to);
      const next = (outgoing.get(endKey) ?? []).find((index) =>
        unused.has(index),
      );
      if (next === undefined) {
        return [];
      }
      segmentIndex = next;
    }
    loops.push(loop);
  }
  return loops;
};

export const unionPolygons = (
  inputs: readonly PolygonUnionInput[],
): PolygonUnionResult | null => {
  if (inputs.length < 2) {
    return null;
  }
  const polygons = inputs.map(normalizePolygon);
  if (polygons.some((polygon) => polygon.length < 3)) {
    return null;
  }
  const edges: Edge[] = polygons.flatMap((polygon, polygonIndex) =>
    polygon.map((from, index) => ({
      polygonIndex,
      from,
      to: polygon[(index + 1) % polygon.length],
      splits: [0, 1],
    })),
  );

  for (let first = 0; first < edges.length; first++) {
    for (let second = first + 1; second < edges.length; second++) {
      if (edges[first].polygonIndex !== edges[second].polygonIndex) {
        addIntersections(edges[first], edges[second]);
      }
    }
  }

  const candidates: BoundarySegment[] = [];
  for (const edge of edges) {
    const splits = edge.splits
      .map((t) => Math.max(0, Math.min(1, t)))
      .sort((a, b) => a - b)
      .filter(
        (split, index, values) =>
          index === 0 || Math.abs(split - values[index - 1]) > EPSILON,
      );
    for (let index = 0; index < splits.length - 1; index++) {
      const fromT = splits[index];
      const toT = splits[index + 1];
      if (toT - fromT <= EPSILON) {
        continue;
      }
      const midpoint = interpolate(
        edge.from.point,
        edge.to.point,
        (fromT + toT) / 2,
      );
      if (
        polygons.some(
          (polygon, polygonIndex) =>
            polygonIndex !== edge.polygonIndex &&
            pointInPolygonStrict(midpoint, polygon),
        )
      ) {
        continue;
      }
      candidates.push({ from: vertexAt(edge, fromT), to: vertexAt(edge, toT) });
    }
  }

  const grouped = new Map<string, BoundarySegment[]>();
  for (const segment of candidates) {
    const fromKey = pointKey(segment.from.point);
    const toKey = pointKey(segment.to.point);
    const key = fromKey < toKey ? `${fromKey}|${toKey}` : `${toKey}|${fromKey}`;
    grouped.set(key, [...(grouped.get(key) ?? []), segment]);
  }
  const boundary: BoundarySegment[] = [];
  for (const segments of grouped.values()) {
    if (segments.length === 1) {
      boundary.push(segments[0]);
      continue;
    }
    const first = segments[0];
    const hasOpposite = segments.some(
      (segment) =>
        pointKey(segment.from.point) === pointKey(first.to.point) &&
        pointKey(segment.to.point) === pointKey(first.from.point),
    );
    if (!hasOpposite) {
      boundary.push(first);
    }
  }

  const loops = traceLoops(boundary);
  if (loops.length !== 1 || loops[0].length < 3) {
    return null;
  }
  const loop = loops[0];
  const curvedByPoint = new Map<string, boolean>();
  for (const segment of boundary) {
    for (const vertex of [segment.from, segment.to]) {
      const key = pointKey(vertex.point);
      curvedByPoint.set(
        key,
        (curvedByPoint.get(key) ?? false) || vertex.curved,
      );
    }
  }
  const points = loop.map((vertex) => vertex.point);
  const pointRoundness = points.map(
    (point) => curvedByPoint.get(pointKey(point)) ?? false,
  );
  points.push(pointFrom<GlobalPoint>(points[0][0], points[0][1]));
  pointRoundness.push(pointRoundness[0]);
  return { points, pointRoundness };
};
