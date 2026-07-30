import {
  getElementAbsoluteCoords,
  getManyToManyEdges,
  getManyToManyPoints,
  MANY_TO_MANY_POINT_HANDLE_SIZE,
} from "@excalidraw/element";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

describe("many-to-many smart shape interactions", () => {
  it("drags a graph node and all of its incident lines together", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const graph = API.createElement({
      type: "manyToMany",
      x: 100,
      y: 100,
      width: 300,
      height: 200,
      groupCounts: [2, 3],
    });
    API.setElements([graph]);
    API.setSelectedElements([graph]);

    const originalPoint = getManyToManyPoints(graph)[0];
    const target = {
      x: graph.x + graph.width + 80,
      y: graph.y + originalPoint[1] + 20,
    };
    const pointer = new Pointer("mouse");
    pointer.downAt(graph.x + originalPoint[0], graph.y + originalPoint[1]);
    pointer.moveTo(target.x, target.y);
    pointer.upAt();

    const updated = API.getElement(graph);
    const movedPoint = getManyToManyPoints(updated)[0];
    expect(updated.x + movedPoint[0]).toBeCloseTo(target.x);
    expect(updated.y + movedPoint[1]).toBeCloseTo(target.y);
    const [x1, y1, x2, y2] = getElementAbsoluteCoords(
      updated,
      new Map([[updated.id, updated]]),
    );
    const globalPoints = getManyToManyPoints(updated).map(
      ([x, y]) => [updated.x + x, updated.y + y] as const,
    );
    const halfHandle = MANY_TO_MANY_POINT_HANDLE_SIZE / 2;
    expect(x1).toBeCloseTo(
      Math.min(...globalPoints.map(([x]) => x)) - halfHandle,
    );
    expect(y1).toBeCloseTo(
      Math.min(...globalPoints.map(([, y]) => y)) - halfHandle,
    );
    expect(x2).toBeCloseTo(
      Math.max(...globalPoints.map(([x]) => x)) + halfHandle,
    );
    expect(y2).toBeCloseTo(
      Math.max(...globalPoints.map(([, y]) => y)) + halfHandle,
    );
    expect(getManyToManyEdges(updated)).toHaveLength(6);
    expect(
      getManyToManyEdges(updated).filter(
        ([start, end]) =>
          (start[0] === movedPoint[0] && start[1] === movedPoint[1]) ||
          (end[0] === movedPoint[0] && end[1] === movedPoint[1]),
      ),
    ).toHaveLength(3);
  });

  it("binds a graph node to a shape and follows it when dragged", async () => {
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    const graph = API.createElement({
      type: "manyToMany",
      x: 50,
      y: 50,
      width: 240,
      height: 160,
      groupCounts: [2, 3],
    });
    const rectangle = API.createElement({
      type: "rectangle",
      x: 350,
      y: 100,
      width: 100,
      height: 100,
    });
    API.setElements([graph, rectangle]);
    API.setSelectedElements([graph]);

    const node = getManyToManyPoints(graph)[0];
    const pointer = new Pointer("mouse");
    pointer.downAt(graph.x + node[0], graph.y + node[1]);
    pointer.moveTo(460, 150);
    pointer.upAt();

    const boundGraph = API.getElement(graph);
    expect(boundGraph.pointBindings?.[0]?.elementId).toBe(rectangle.id);
    expect(API.getElement(rectangle).boundElements).toContainEqual({
      id: graph.id,
      type: "manyToMany",
    });
    const boundPoint = getManyToManyPoints(boundGraph)[0];
    const boundPointBeforeMove = {
      x: boundGraph.x + boundPoint[0],
      y: boundGraph.y + boundPoint[1],
    };

    API.setSelectedElements([API.getElement(rectangle)]);
    pointer.downAt(400, 150);
    pointer.moveTo(450, 150);
    pointer.upAt();

    const followedGraph = API.getElement(graph);
    const followedPoint = getManyToManyPoints(followedGraph)[0];
    expect(followedGraph.x + followedPoint[0]).toBeCloseTo(
      boundPointBeforeMove.x + 50,
      1,
    );
    expect(followedGraph.y + followedPoint[1]).toBeCloseTo(
      boundPointBeforeMove.y,
      1,
    );
  });
});
