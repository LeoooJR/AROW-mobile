import type {
  BottomSheet,
  BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import type {
  ComponentProps,
  PropsWithChildren,
  ReactElement,
  Ref,
} from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { Text, View } from "react-native";

import NativeBottomSheet from "./native-bottom-sheet";

const mockExpand = jest.fn();

type ExpansionHandle = Pick<BottomSheetMethods, "expand">;
type MockSheetProps = Omit<ComponentProps<typeof BottomSheet>, "ref"> & {
  readonly ref?: Ref<ExpansionHandle>;
};

jest.mock(
  "@expo/ui/community/bottom-sheet",
  /** Observe native sheet properties and expansion without creating a real Android overlay. */
  function mockBottomSheetModule(): {
    readonly BottomSheet: (props: MockSheetProps) => ReactElement;
    readonly BottomSheetView: (props: PropsWithChildren) => ReactElement;
  } {
    const { useImperativeHandle: mockUseImperativeHandle } =
      jest.requireActual<typeof import("react")>("react");
    const { View: MockView } =
      jest.requireActual<typeof import("react-native")>("react-native");
    return {
      BottomSheet: observeNativeSheet,
      BottomSheetView: renderSheetContent,
    };

    /** Forward the adapter's positioning and dismissal props so tests can inspect them. */
    function observeNativeSheet({
      children,
      ref,
      ...props
    }: MockSheetProps): ReactElement {
      mockUseImperativeHandle(ref, exposeExpansion);
      return (
        <MockView {...props} testID="mock-expo-bottom-sheet">
          {children}
        </MockView>
      );
    }

    /** Make the native expansion request separately observable from the sheet's props. */
    function exposeExpansion(): ExpansionHandle {
      return { expand: mockExpand };
    }

    /** Keep the sheet body mounted for assertions on its rendered children. */
    function renderSheetContent({ children }: PropsWithChildren): ReactElement {
      return <MockView>{children}</MockView>;
    }
  },
);

describe("NativeBottomSheet", registerNativeBottomSheetTests);

/** Verify sheet behavior at the boundary with the platform implementation. */
function registerNativeBottomSheetTests(): void {
  beforeEach(clearSheetExpansionHistory);

  /** Observe only the native expansion requested by the current sheet case. */
  function clearSheetExpansionHistory(): void {
    mockExpand.mockClear();
  }

  test(
    "maps the controlled application API to the dismissible Expo sheet",
    mapsControlledApplicationAPIToDismissibleExpoSheet,
  );

  /** Maps the controlled application API to the dismissible Expo sheet. */
  async function mapsControlledApplicationAPIToDismissibleExpoSheet(): Promise<void> {
    const onDismiss = jest.fn();
    await render(
      <NativeBottomSheet backgroundColor="#10100F" isOpen onDismiss={onDismiss}>
        <View>
          <Text>Sheet content</Text>
        </View>
      </NativeBottomSheet>,
    );

    const sheet = screen.getByTestId("mock-expo-bottom-sheet");
    expect(sheet).toHaveProp("index", 0);
    expect(sheet).toHaveProp("enableDynamicSizing", true);
    expect(sheet).toHaveProp("enablePanDownToClose", true);
    expect(sheet).toHaveProp("handleComponent", null);
    expect(sheet).toHaveProp("backgroundStyle", {
      backgroundColor: "#10100F",
    });

    await fireEvent(sheet, "close");
    expect(onDismiss).toHaveBeenCalledTimes(1);
  }

  test(
    "maps the closed state to index minus one",
    mapsClosedStateToIndexMinusOne,
  );

  /** Maps the closed state to index minus one. */
  async function mapsClosedStateToIndexMinusOne(): Promise<void> {
    await render(
      <NativeBottomSheet
        backgroundColor="#FFFFFF"
        isOpen={false}
        onDismiss={jest.fn()}
      >
        <Text>Closed content</Text>
      </NativeBottomSheet>,
    );

    expect(screen.getByTestId("mock-expo-bottom-sheet")).toHaveProp(
      "index",
      -1,
    );
  }

  test(
    "uses native partial and full snap states for form sheets",
    usesNativePartialAndFullSnapStatesForFormSheets,
  );

  /** Uses native partial and full snap states for form sheets. */
  async function usesNativePartialAndFullSnapStatesForFormSheets(): Promise<void> {
    await render(
      <NativeBottomSheet
        backgroundColor="#FFFFFF"
        isOpen
        onDismiss={jest.fn()}
        presentation="form"
      >
        <Text>Form content</Text>
      </NativeBottomSheet>,
    );

    const sheet = screen.getByTestId("mock-expo-bottom-sheet");
    expect(sheet).toHaveProp("index", 1);
    expect(sheet).toHaveProp("enableDynamicSizing", false);
    expect(sheet).toHaveProp("snapPoints", ["50%", "100%"]);
    await waitForMockCalls(mockExpand, 1);
  }
}
