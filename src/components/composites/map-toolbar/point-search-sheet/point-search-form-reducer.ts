import {
  parsePastedMilestone,
  sanitizeMilestonePart,
  stepMilestoneKilometer,
  type MilestoneInput,
} from "@arow/contract/domain/milestone-input";
import type { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

export type PointSearchSelection =
  | { readonly stage: "line" }
  | {
      readonly line: Railway;
      readonly stage: "section";
    }
  | {
      readonly line: Railway;
      readonly section: RailwaySection;
      readonly stage: "milestone";
    };

export interface PointSearchFormState {
  readonly input: MilestoneInput;
  readonly query: string;
  readonly selection: PointSearchSelection;
}

export type PointSearchFormAction =
  | { readonly query: string; readonly type: "query-changed" }
  | { readonly line: Railway; readonly type: "line-selected" }
  | { readonly type: "line-reset" }
  | { readonly direction: -1 | 1; readonly type: "kilometer-stepped" }
  | {
      readonly section: RailwaySection;
      readonly type: "section-selected";
    }
  | {
      readonly field: "kilometer" | "metric";
      readonly type: "milestone-input-changed";
      readonly value: string;
    };

const EMPTY_MILESTONE_INPUT: MilestoneInput = {
  kilometer: "",
  metric: "",
};

export const INITIAL_POINT_SEARCH_FORM_STATE: PointSearchFormState = {
  input: EMPTY_MILESTONE_INPUT,
  query: "",
  selection: { stage: "line" },
};

/** Avoid asking users to choose a section when a line has exactly one. */
function selectionForLine(line: Railway): PointSearchSelection {
  const section = line.sections.length === 1 ? line.sections[0] : undefined;
  if (section === undefined) {
    return { line, stage: "section" };
  }

  return { line, section, stage: "milestone" };
}

/** Start milestone entry with the newly selected section. */
function selectSection(
  state: PointSearchFormState,
  section: RailwaySection,
): PointSearchFormState {
  if (state.selection.stage === "line") {
    return state;
  }

  return {
    ...state,
    input: EMPTY_MILESTONE_INPUT,
    selection: {
      line: state.selection.line,
      section,
      stage: "milestone",
    },
  };
}

/** Accept a whole pasted reference while keeping typed field parts valid. */
function changeMilestoneInput(
  state: PointSearchFormState,
  field: "kilometer" | "metric",
  value: string,
): PointSearchFormState {
  const pasted = parsePastedMilestone(value);
  if (pasted !== undefined) {
    return { ...state, input: pasted };
  }

  const sanitizedValue = sanitizeMilestonePart(
    value,
    field === "metric" ? 3 : undefined,
  );
  return {
    ...state,
    input: { ...state.input, [field]: sanitizedValue },
  };
}

/** Keep a line, section, and milestone input consistent across form transitions. */
export default function pointSearchFormReducer(
  state: PointSearchFormState,
  action: PointSearchFormAction,
): PointSearchFormState {
  switch (action.type) {
    case "query-changed":
      return { ...state, query: action.query };
    case "line-selected":
      return {
        ...state,
        input: EMPTY_MILESTONE_INPUT,
        selection: selectionForLine(action.line),
      };
    case "line-reset":
      return {
        ...state,
        input: EMPTY_MILESTONE_INPUT,
        selection: { stage: "line" },
      };
    case "section-selected":
      return selectSection(state, action.section);
    case "kilometer-stepped": {
      const input = stepMilestoneKilometer(
        selectedSection(state.selection)?.milestoneRange,
        state.input,
        action.direction,
      );
      return input === undefined ? state : { ...state, input };
    }
    case "milestone-input-changed":
      return changeMilestoneInput(state, action.field, action.value);
  }
}

/** Expose line context only after the user has selected one. */
export function selectedLine(
  selection: PointSearchSelection,
): Railway | undefined {
  return selection.stage === "line" ? undefined : selection.line;
}

/** Expose section context only once the search can resolve a milestone. */
export function selectedSection(
  selection: PointSearchSelection,
): RailwaySection | undefined {
  return selection.stage === "milestone" ? selection.section : undefined;
}
