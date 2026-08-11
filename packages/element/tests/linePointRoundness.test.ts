import { pointFrom, type LocalPoint } from "@excalidraw/math";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { RoughGenerator } from "roughjs/bin/generator";

import { applyLinePointRoundnessToCurveOps } from "../src/shape";

describe("line point roundness", () => {
  const getCurveOps = (
    line: Extract<ReturnType<typeof API.createElement>, { type: "line" }>,
    roughness = 0,
  ) => {
    const curve = new RoughGenerator().curve(
      line.points as unknown as [number, number][],
      {
        seed: 123,
        roughness,
        disableMultiStroke: roughness === 0,
        preserveVertices: true,
      },
    );
    return applyLinePointRoundnessToCurveOps(curve.sets[0].ops, line);
  };

  it("does not change a curved vertex when another vertex becomes sharp", () => {
    const curvedLine = API.createElement({
      type: "line",
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(200, 100),
      ],
      pointRoundness: [true, true, true, true],
    });
    if (curvedLine.type !== "line") {
      throw new Error("Expected a line");
    }
    const mixedLine = {
      ...curvedLine,
      pointRoundness: [true, true, false, true],
    };

    const curvedOps = getCurveOps(curvedLine);
    const mixedOps = getCurveOps(mixedLine);

    // Incoming and outgoing controls at point 1 stay on the original spline.
    expect(mixedOps[1].data.slice(2, 4)).toEqual(curvedOps[1].data.slice(2, 4));
    expect(mixedOps[2].data.slice(0, 2)).toEqual(curvedOps[2].data.slice(0, 2));
    // Only the tangents at point 2 become angular.
    expect(mixedOps[2].data.slice(2, 4)).not.toEqual(
      curvedOps[2].data.slice(2, 4),
    );
    expect(mixedOps[3].data.slice(0, 2)).not.toEqual(
      curvedOps[3].data.slice(0, 2),
    );
  });

  it("preserves curved controls in both rough strokes", () => {
    const curvedLine = API.createElement({
      type: "line",
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(200, 100),
      ],
      pointRoundness: [true, true, true, true],
    });
    if (curvedLine.type !== "line") {
      throw new Error("Expected a line");
    }
    const mixedLine = {
      ...curvedLine,
      pointRoundness: [true, true, false, true],
    };

    const getStrokes = (ops: ReturnType<typeof getCurveOps>) =>
      ops.reduce<typeof ops[]>((strokes, op) => {
        if (op.op === "move") {
          strokes.push([op]);
        } else {
          strokes[strokes.length - 1].push(op);
        }
        return strokes;
      }, []);
    const curvedStrokes = getStrokes(getCurveOps(curvedLine, 1));
    const mixedStrokes = getStrokes(getCurveOps(mixedLine, 1));

    expect(mixedStrokes).toHaveLength(2);
    for (let index = 0; index < mixedStrokes.length; index++) {
      expect(mixedStrokes[index][1].data.slice(2, 4)).toEqual(
        curvedStrokes[index][1].data.slice(2, 4),
      );
      expect(mixedStrokes[index][2].data.slice(0, 2)).toEqual(
        curvedStrokes[index][2].data.slice(0, 2),
      );
    }
  });

  it("joins a curved polygon start and end with one continuous tangent", () => {
    const line = API.createElement({
      type: "line",
      polygon: true,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      pointRoundness: [true, true, true, true],
    });
    if (line.type !== "line") {
      throw new Error("Expected a line");
    }

    const ops = getCurveOps(line);
    const start = ops[0].data;
    const outgoing = ops[1].data;
    const incoming = ops[3].data;
    const incomingTangent = [
      incoming[4] - incoming[2],
      incoming[5] - incoming[3],
    ];
    const outgoingTangent = [outgoing[0] - start[0], outgoing[1] - start[1]];

    expect(incoming.slice(4, 6)).toEqual(start);
    expect(incomingTangent[0]).toBeCloseTo(outgoingTangent[0]);
    expect(incomingTangent[1]).toBeCloseTo(outgoingTangent[1]);
  });
});
