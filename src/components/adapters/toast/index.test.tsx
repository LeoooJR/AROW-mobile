import { render, screen } from "@testing-library/react-native";

import { Toast, ToastDescription, ToastTitle } from "./index";

jest.mock("@gluestack-ui/core/toast/creator", () => ({
  createToastHook: () => jest.fn(),
}));

describe("Toast", registerToastTests);

/** Keep feedback presentation and actions stable across toast intents. */
function registerToastTests(): void {
  test(
    "renders the default solid presentation",
    rendersDefaultSolidPresentation,
  );

  /** Renders the default solid presentation. */
  async function rendersDefaultSolidPresentation(): Promise<void> {
    await render(
      <Toast testID="toast">
        <ToastTitle>Connexion</ToastTitle>
        <ToastDescription>Position disponible</ToastDescription>
      </Toast>,
    );

    expect(screen.getByTestId("toast")).toHaveProp(
      "className",
      "gap-[10px] rounded-[8px] p-[12px] border border-[#0A0A0A] dark:border-white bg-[#0A0A0A] dark:bg-white",
    );
    expect(screen.getByText("Connexion")).toHaveProp(
      "className",
      "mb-[2px] text-[11px] font-bold leading-[16.5px] text-white dark:text-[#0A0A0A]",
    );
    expect(screen.getByText("Position disponible")).toHaveProp(
      "className",
      "text-[13px] leading-[19.5px] text-white dark:text-[#0A0A0A]",
    );
  }

  test(
    "honors variants, class overrides, native props, and refs",
    honorsVariantsClassOverridesNativePropsAndRefs,
  );

  /** Honors variants, class overrides, native props, and refs. */
  async function honorsVariantsClassOverridesNativePropsAndRefs(): Promise<void> {
    const toastRef = { current: null };

    await render(
      <Toast
        action="success"
        className="custom-toast"
        ref={toastRef}
        testID="toast"
        variant="outline"
      >
        <ToastTitle className="custom-title">Titre</ToastTitle>
        <ToastDescription className="custom-description">
          Description
        </ToastDescription>
      </Toast>,
    );

    expect(screen.getByTestId("toast")).toHaveProp("className", "custom-toast");
    expect(screen.getByText("Titre")).toHaveProp("className", "custom-title");
    expect(screen.getByText("Description")).toHaveProp(
      "className",
      "custom-description",
    );
    expect(toastRef.current).not.toBeNull();
  }

  test.each([
    ["error", "outline"],
    ["info", "solid"],
    ["warning", "outline"],
  ] as const)(
    "supports the %s action with the %s variant",
    keepsToastIntentAcrossActions,
  );

  /** Feedback intent remains available for both dismissal and recovery actions. */ async function keepsToastIntentAcrossActions(
    action: "error" | "info" | "warning",
    variant: "outline" | "solid",
  ): Promise<void> {
    await render(<Toast action={action} testID="toast" variant={variant} />);

    expect(screen.getByTestId("toast")).toHaveProp(
      "className",
      expect.stringContaining("bg-[#0A0A0A] dark:bg-white"),
    );
  }
}
