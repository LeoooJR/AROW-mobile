/** @jest-environment node */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkArchitecture } from "./check";

function inspect(files: Readonly<Record<string, string>>) {
  const root = mkdtempSync(join(tmpdir(), "arow-architecture-"));
  try {
    writeFileSync(
      join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          allowJs: true,
          moduleResolution: "bundler",
          module: "preserve",
          paths: {
            "@/*": ["./src/*"],
            "@leak/*": ["./src/*"],
          },
        },
        include: [
          "**/*.ts",
          "**/*.tsx",
          "**/*.js",
          "**/*.jsx",
          "**/*.mts",
          "**/*.cts",
          "**/*.mjs",
          "**/*.cjs",
        ],
      }),
    );
    for (const [file, contents] of Object.entries(files)) {
      const destination = join(root, file);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, contents);
    }
    return checkArchitecture(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("rejects local shared directories and the retired alias", () => {
  expect(
    inspect({
      "shared/domain/model.ts": "export {};",
      "script/shared/value.ts": "export {};",
      "src/features/model.ts": 'import "@shared/railway-domain/model";',
    }),
  ).toEqual([
    expect.objectContaining({ file: "shared" }),
    expect.objectContaining({ file: "script/shared" }),
    expect.objectContaining({ file: "src/features/model.ts" }),
  ]);
});

test("does not inspect experiments but rejects maintained imports of them", () => {
  expect(inspect({ "script/local/probe.ts": 'import "expo";' })).toEqual([]);
  expect(
    inspect({
      "script/local/probe.ts": "export const value = 1;",
      "script/ci/tool.test.ts": 'import { value } from "../local/probe";',
    }),
  ).toEqual([
    expect.objectContaining({
      message: expect.stringMatching(/cannot import task-local/),
    }),
  ]);
});

test("allows build validation through the installed contract", () => {
  expect(
    inspect({
      "script/build/check.ts":
        'import "@arow/contract/node/snapshot/asset-validation"; import { readFileSync } from "node:fs";',
      "src/features/model.ts": 'import "@arow/contract/domain/railway";',
    }),
  ).toEqual([]);
});

test.each([
  ["script/data/value.ts", "../data/value"],
  ["src/value.ts", "../../src/value"],
  ["", "expo"],
  ["", "@arow/contract/node/import/install"],
])("rejects an unpackaged build dependency %s %s", (target, specifier) => {
  expect(
    inspect({
      "script/build/check.ts": `import "${specifier}";`,
      ...(target === "" ? {} : { [target]: "export {};" }),
    }),
  ).toEqual([
    expect.objectContaining({
      message: expect.stringMatching(/uploaded Node-only/),
    }),
  ]);
});

test.each(["src/features/model.ts", "modules/example/src/index.ts"])(
  "keeps Node-only contract dependencies out of %s",
  (file) => {
    expect(
      inspect({ [file]: 'import "@arow/contract/node/import/install";' }),
    ).toEqual([
      expect.objectContaining({
        file,
        message: expect.stringMatching(/Node-only railway/),
      }),
    ]);
  },
);

test("requires an explicit owner for maintained tooling", () => {
  expect(
    inspect({ "script/unclassified.ts": "export const value = 1;" }),
  ).toEqual([
    expect.objectContaining({
      message: expect.stringMatching(/Place maintained tooling/),
    }),
  ]);
});

test("rejects computed imports that hide uploaded dependencies", () => {
  expect(
    inspect({
      "script/build/check.ts": 'const name = "../data/tool"; import(name);',
    }),
  ).toEqual([
    expect.objectContaining({
      message: expect.stringMatching(/must be string literals/),
    }),
  ]);
});

test.each([
  "src/utils/helper.jsx",
  "src/utils/helper.mts",
  "src/utils/helper.test.js",
  "src/components/primitives/button/styles.ts",
  "src/components/primitives/icons/props.d.ts",
])("rejects inconsistent source extension %s", (file) => {
  expect(inspect({ [file]: "export {};" })).toEqual([
    expect.objectContaining({
      file,
      message: expect.stringContaining("Use .ts"),
    }),
  ]);
});

test("allows current utility dependencies and .tsx primitive helpers/platform variants", () => {
  expect(
    inspect({
      "src/utils/platform.ts": 'import { Platform } from "react-native";',
      "src/utils/model.test.ts": 'import type { Model } from "@/types/model";',
      "src/types/model.ts": "export interface Model {}",
      "src/components/primitives/button/styles.tsx":
        'import { tv } from "tailwind-variants";',
      "src/components/primitives/button/index.web.tsx": "export {};",
      "src/components/primitives/button/index.android.tsx": "export {};",
      "src/components/primitives/button/index.test.tsx":
        'import { render } from "@testing-library/react-native";',
    }),
  ).toEqual([]);
});

test.each([
  "src/app/route.tsx",
  "src/components/composites/card.tsx",
  "src/features/model.ts",
  "src/features/use-model.ts",
  "src/contexts/model.ts",
])("prevents primitive dependencies on %s", (target) => {
  expect(
    inspect({
      "src/components/primitives/button/index.tsx": `import type { Model } from "@/${target.slice(4).replace(/\.[^.]+$/, "")}";`,
      [target]: "export interface Model {}",
    }),
  ).toHaveLength(1);
});

test("resolves a relative primitive import before applying boundaries", () => {
  expect(
    inspect({
      "src/components/primitives/button/index.tsx":
        'export { Model } from "../../composites/model";',
      "src/components/composites/model.ts": "export class Model {}",
    }),
  ).toHaveLength(1);
});

test.each(["ui", "platform"])(
  "prevents %s hooks from importing features, domain/reference, or components",
  (role) => {
    expect(
      inspect({
        [`src/hooks/${role}/use-model.ts`]:
          'import "@/features/model"; import "@arow/contract/domain/model"; import "@arow/contract/reference/model"; import "@/components/primitives/button";',
        "src/features/model.ts": "export {};",
        "src/components/primitives/button/index.tsx": "export {};",
      }),
    ).toHaveLength(4);
  },
);

describe.each(["ui", "platform"])("%s hook feature boundaries", (role) => {
  test.each([
    'import { useModel } from "@/features/use-model";',
    'import type { Model } from "../../features/use-model";',
    'export { useModel } from "@/features/use-model";',
    'const model = import("../../features/use-model");',
    'const model = require("@/features/use-model");',
    'type Model = import("@/features/use-model").Model;',
  ])("rejects a feature-hook dependency: %s", (source) => {
    const file = `src/hooks/${role}/use-model.ts`;
    expect(
      inspect({
        [file]: source,
        "src/features/use-model.ts":
          "export interface Model {} export function useModel() {}",
      }),
    ).toEqual([
      expect.objectContaining({
        file,
        message: expect.stringContaining("feature hooks"),
      }),
    ]);
  });

  test("allows feature-hook dependencies in tests", () => {
    expect(
      inspect({
        [`src/hooks/${role}/use-model.test.ts`]:
          'import { useModel } from "@/features/use-model";',
        "src/features/use-model.ts": "export function useModel() {}",
      }),
    ).toEqual([]);
  });
});

test("allows UI-to-platform dependencies but prevents the reverse direction", () => {
  expect(
    inspect({
      "src/hooks/ui/use-model.ts": 'import "../platform/use-model";',
      "src/hooks/platform/use-model.ts": 'import "../ui/use-model";',
    }),
  ).toEqual([
    expect.objectContaining({ file: "src/hooks/platform/use-model.ts" }),
  ]);
});

test("allows primitive framework, adapter, utility and generic-hook dependencies", () => {
  expect(
    inspect({
      "src/components/primitives/button/index.tsx":
        'import "react"; import "expo-image"; import "@/components/adapters/control"; import "@/utils/model"; import "@/hooks/ui/use-model"; import "@/hooks/platform/use-model";',
      "src/components/adapters/control.tsx": "export {};",
      "src/utils/model.ts": "export {};",
      "src/hooks/ui/use-model.ts": "export {};",
      "src/hooks/platform/use-model.ts": "export {};",
    }),
  ).toEqual([]);
});

test.each([
  "@gluestack-ui/core/toast/creator",
  "@gluestack-ui/utils",
  "@maplibre/maplibre-react-native",
  "@maplibre/maplibre-react-native/subpath",
])("keeps %s behind its adapter", (dependency) => {
  expect(
    inspect({
      "src/features/model.ts": `export type { Model } from "${dependency}";`,
    }),
  ).toHaveLength(1);
});

test("allows adapter packages at their boundaries and existing test mocks", () => {
  expect(
    inspect({
      "src/components/adapters/toast/index.tsx":
        'import "@gluestack-ui/core/toast/creator";',
      "src/components/adapters/map/index.tsx":
        'import "@maplibre/maplibre-react-native";',
      "src/components/composites/toast.test.tsx":
        'jest.mock("@gluestack-ui/core/toast/creator", () => ({}));',
      "src/hooks/platform/use-model.test.ts": 'import "@/features/model";',
      "src/features/model.ts": "export {};",
    }),
  ).toEqual([]);
});

test("detects adapter package imports through relative paths", () => {
  expect(
    inspect({
      "src/features/model.ts":
        'import "../../node_modules/@gluestack-ui/example/index"; export * from "../../node_modules/@maplibre/maplibre-react-native/index";',
      "node_modules/@gluestack-ui/example/index.ts": "export {};",
      "node_modules/@maplibre/maplibre-react-native/index.ts": "export {};",
    }),
  ).toHaveLength(2);
});
