import { KEYS } from "@excalidraw/common";

import { BlockArrowIcon } from "./icons";
import { SHAPES } from "./shapes";

describe("smart shape tools", () => {
  it("replaces the removed block arrow with the long arrow", () => {
    const toolTypes = SHAPES.map((shape) => shape.value);
    const longArrow = SHAPES.find((shape) => shape.value === "pathArrow");

    expect(toolTypes).not.toContain("blockArrow");
    expect(toolTypes).not.toContain("elbowArrow");
    expect(toolTypes).not.toContain("uturnArrow");
    expect(longArrow).toMatchObject({
      icon: BlockArrowIcon,
      key: KEYS.B,
      toolbar: true,
    });
  });
});
