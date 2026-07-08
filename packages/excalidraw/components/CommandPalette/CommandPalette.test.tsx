import { fireEvent, screen } from "@testing-library/react";

import { Excalidraw } from "../../index";
import { render } from "../../tests/test-utils";

import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("opens from the command shortcut", async () => {
    await render(
      <Excalidraw>
        <CommandPalette />
      </Excalidraw>,
    );

    fireEvent.keyDown(window, {
      key: "/",
      ctrlKey: true,
      metaKey: true,
    });

    expect(
      await screen.findByPlaceholderText(
        "Search menus, commands, and discover hidden gems",
      ),
    ).toBeInTheDocument();
  });
});
