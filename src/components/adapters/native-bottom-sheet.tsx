import {
  BottomSheet,
  BottomSheetView,
  type BottomSheetMethods,
} from "@expo/ui/community/bottom-sheet";
import {
  type PropsWithChildren,
  type ReactElement,
  useEffect,
  useRef,
} from "react";
import { type ColorValue } from "react-native";

const CLOSED_SHEET_INDEX = -1;
const CONTENT_SHEET_INDEX = 0;
const EXPANDED_FORM_INDEX = 1;
const FORM_SNAP_POINTS = ["50%", "100%"] as const;

export interface NativeBottomSheetProps extends PropsWithChildren {
  readonly backgroundColor: ColorValue;
  readonly isOpen: boolean;
  readonly onDismiss: () => void;
  readonly presentation?: "content" | "form";
}

/** Keep platform-specific sheet behavior behind the app's overlay interface. */
export default function NativeBottomSheet({
  backgroundColor,
  children,
  isOpen,
  onDismiss,
  presentation = "content",
}: NativeBottomSheetProps): ReactElement {
  const sheetRef = useRef<BottomSheetMethods>(null);

  const formSheet = presentation === "form";
  const openIndex = formSheet ? EXPANDED_FORM_INDEX : CONTENT_SHEET_INDEX;
  const sheetIndex = isOpen ? openIndex : CLOSED_SHEET_INDEX;

  useEffect(
    /** Expand an open form once the native sheet has mounted. */
    function expandMountedForm(): (() => void) | undefined {
      if (!isOpen || !formSheet) return;

      const animationFrame = requestAnimationFrame(expandNativeSheet);
      return cancelExpansion;

      /** Wait for the native sheet ref to become available on the next frame. */
      function expandNativeSheet(): void {
        sheetRef.current?.expand();
      }

      /** A closing or unmounted sheet must not receive the pending expansion. */
      function cancelExpansion(): void {
        cancelAnimationFrame(animationFrame);
      }
    },
    [isOpen, formSheet],
  );

  return (
    <BottomSheet
      backgroundStyle={{ backgroundColor }}
      enableDynamicSizing={!formSheet}
      enablePanDownToClose
      handleComponent={null}
      index={sheetIndex}
      key={isOpen ? "open" : "closed"}
      onClose={onDismiss}
      ref={sheetRef}
      snapPoints={formSheet ? [...FORM_SNAP_POINTS] : undefined}
    >
      <BottomSheetView style={formSheet ? { flex: 1 } : undefined}>
        {children}
      </BottomSheetView>
    </BottomSheet>
  );
}
