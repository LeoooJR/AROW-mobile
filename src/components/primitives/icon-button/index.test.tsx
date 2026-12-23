import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import IconButton from "@/components/primitives/icon-button";

describe("IconButton", registerIconButtonTests);

/** Cover the inherited button behavior and the restricted icon-control sizes. */
function registerIconButtonTests(): void {
  test.each([
    [undefined, "h-12", "w-12"],
    ["toolbar", "h-14", "w-14"],
  ] as const)("uses the expected square size", keepsIconButtonFootprint);

  /** Icon-only controls must keep the agreed square interaction area. */ async function keepsIconButtonFootprint(
    size: "toolbar" | undefined,
    height: "h-12" | "h-14",
    width: "w-12" | "w-14",
  ): Promise<void> {
    await render(
      <IconButton aria-label="Icon action" role="button" size={size}>
        <Text>×</Text>
      </IconButton>,
    );

    const button = screen.getByRole("button", { name: "Icon action" });
    expect(button).toHaveProp("className", expect.stringContaining(height));
    expect(button).toHaveProp("className", expect.stringContaining(width));
  }

  test(
    "preserves the caller variant and class override",
    preservesCallerVariantAndClassOverride,
  );

  /** Preserves the caller variant and class override. */
  async function preservesCallerVariantAndClassOverride(): Promise<void> {
    await render(
      <IconButton
        aria-label="Surface icon"
        className="-mt-1"
        role="button"
        variant="surface"
      >
        <Text>×</Text>
      </IconButton>,
    );

    const button = screen.getByRole("button", { name: "Surface icon" });
    expect(button).toHaveProp(
      "className",
      expect.stringContaining("border-border-subtle bg-canvas"),
    );
    expect(button).toHaveProp("className", expect.stringContaining("-mt-1"));
  }
}
