import { useState } from "react";

export interface ControlFocus {
  readonly focused: boolean;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}

/** Track the focus events used by AROW controls to draw their keyboard feedback. */
export function useControlFocus(): ControlFocus {
  const [focused, setFocused] = useState(false);
  return { focused, onFocus: showFocus, onBlur: hideFocus };

  /** Show the feedback while this control owns focus. */
  function showFocus(): void {
    setFocused(true);
  }

  /** Remove the feedback when focus moves to another control. */
  function hideFocus(): void {
    setFocused(false);
  }
}
