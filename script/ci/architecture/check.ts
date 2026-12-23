import {
  type Dirent,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { isBuiltin } from "node:module";
import { join, relative, sep } from "node:path";
import ts from "typescript";

export interface ArchitectureViolation {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

const SOURCE_EXTENSION = /\.[cm]?[jt]sx?$/;
const CHECKED_SOURCE_AREAS = ["src", "script", "modules"] as const;
const TOOLING_AREAS = [
  "script/build",
  "script/data",
  "script/ci",
  "script/development",
] as const;
const DATA_PREPARATION_PEERS = [
  "script/build",
  "script/ci",
  "script/development",
] as const;
const PRIMITIVE_CONSUMERS = [
  "src/app",
  "src/components/composites",
  "src/features",
  "src/contexts",
] as const;
const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".expo",
  ".gradle",
  ".cxx",
  ".cache",
]);

/** Discover maintained source while pruning dependencies, generated builds, and task-local scripts. */
function sourceFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap(
    collectSourceEntry,
  );

  /** Descend through maintained folders and keep non-source inputs out of the scan. */
  function collectSourceEntry(entry: Dirent): string[] {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "local" && directory.endsWith(`${sep}script`))
        return [];
      const nativeBuild =
        entry.name === "build" && directory.endsWith(`${sep}android`);
      return IGNORED_DIRECTORIES.has(entry.name) || nativeBuild
        ? []
        : sourceFiles(file);
    }
    return SOURCE_EXTENSION.test(entry.name) ? [file] : [];
  }
}

/** Match a complete directory boundary so similarly prefixed paths remain distinct. */
function isWithin(file: string, directory: string): boolean {
  return file.startsWith(`${directory}/`);
}

/** Apply the same complete path boundary to a maintained group of directories. */
function isWithinAny(file: string, directories: readonly string[]): boolean {
  for (const directory of directories) {
    if (isWithin(file, directory)) return true;
  }
  return false;
}

/** Identify fixtures and tests that have deliberately broader dependency access. */
function isTest(file: string): boolean {
  return (
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(file) ||
    /(^|\/)(__tests__|__mocks__)\//.test(file) ||
    isWithin(file, "src/tests")
  );
}

interface Dependency {
  readonly file: string;
  readonly target: string | undefined;
  readonly specifier: string;
}

/** Apply shared safeguards before checking the importing file's ownership boundaries. */
function dependencyViolation(dependency: Dependency): string | undefined {
  const { file, target, specifier } = dependency;
  if (target !== undefined && isWithin(target, "script/local")) {
    return "Maintained code and tests cannot import task-local scripts; promote reusable tooling first.";
  }
  if (specifier === "@shared" || specifier.startsWith("@shared/")) {
    return "Import railway domain and reference modules from @arow/contract.";
  }
  if (isTest(file)) return;

  return (
    toolingViolation(dependency) ??
    componentViolation(dependency) ??
    hookViolation(dependency)
  );
}

/** Keep repository tooling behind its own entry points and out of application bundles. */
function toolingViolation({
  file,
  target,
  specifier,
}: Dependency): string | undefined {
  if (isWithin(file, "script/build")) {
    const localBuildTool =
      target !== undefined && isWithin(target, "script/build");
    if (
      !isBuiltin(specifier) &&
      !localBuildTool &&
      specifier !== "@arow/contract/node/snapshot/asset-validation"
    ) {
      return "Build tooling must stay inside its uploaded Node-only dependency boundary.";
    }
  }

  const appSource = isWithin(file, "src") || isWithin(file, "modules");
  const nodeContract =
    specifier.startsWith("@arow/contract/node/") ||
    target?.startsWith("node_modules/@arow/contract/dist/preparation/");
  if (appSource && nodeContract) {
    return "Application code cannot import Node-only railway preparation or validation.";
  }
  if (
    target !== undefined &&
    isWithin(file, "script/data") &&
    isWithinAny(target, DATA_PREPARATION_PEERS)
  ) {
    return "Data preparation must import contract tooling directly and stay independent of build, CI, and development entry points.";
  }
  if (
    target !== undefined &&
    isWithin(file, "src") &&
    isWithin(target, "script")
  ) {
    return "Application code cannot depend on repository tooling.";
  }
}

/** Keep renderer libraries behind adapters and primitives independent of application features. */
function componentViolation({
  file,
  target,
  specifier,
}: Dependency): string | undefined {
  const packageTarget = target?.split(/(?:^|\/)node_modules\//).at(-1);

  if (
    (specifier.startsWith("@gluestack-ui/") ||
      packageTarget?.startsWith("@gluestack-ui/")) &&
    !isWithin(file, "src/components/adapters")
  ) {
    return "Import Gluestack through an application component adapter.";
  }
  if (
    (specifier === "@maplibre/maplibre-react-native" ||
      specifier.startsWith("@maplibre/maplibre-react-native/") ||
      packageTarget?.startsWith("@maplibre/maplibre-react-native/")) &&
    !isWithin(file, "src/components/adapters/map")
  ) {
    return "Import MapLibre through the application map adapter.";
  }

  if (
    target !== undefined &&
    isWithin(file, "src/components/primitives") &&
    isWithinAny(target, PRIMITIVE_CONSUMERS)
  ) {
    return "Primitives cannot depend on routes, composites, features, feature hooks, or application contexts; pass data and callbacks through props.";
  }
}

/** Keep shared UI and platform hooks reusable across railway workflows. */
function hookViolation({
  file,
  target,
  specifier,
}: Dependency): string | undefined {
  const uiHook = isWithin(file, "src/hooks/ui");
  const platformHook = isWithin(file, "src/hooks/platform");
  if (
    (uiHook || platformHook) &&
    ((target !== undefined && isWithin(target, "src/features")) ||
      specifier.startsWith("@arow/contract/domain/") ||
      specifier.startsWith("@arow/contract/reference/") ||
      target?.startsWith("node_modules/@arow/contract/dist/domain/") ||
      target?.startsWith("node_modules/@arow/contract/dist/reference/"))
  ) {
    return "UI/platform hooks cannot depend on feature implementations, feature hooks, or railway-domain/reference modules; use a feature hook or keep the logic with its owner.";
  }
  if (
    target !== undefined &&
    (uiHook || platformHook) &&
    isWithin(target, "src/components")
  ) {
    return "UI/platform hooks cannot depend on components.";
  }
  if (
    target !== undefined &&
    platformHook &&
    isWithin(target, "src/hooks/ui")
  ) {
    return "Platform hooks cannot depend on UI hooks.";
  }
}

/** Enforce dependency and directory boundaries across all maintained source files. */
export function checkArchitecture(
  root: string,
): readonly ArchitectureViolation[] {
  const configPath = join(root, "tsconfig.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error)
    throw new Error(
      ts.flattenDiagnosticMessageText(config.error.messageText, "\n"),
    );
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  if (parsed.errors.length > 0) {
    throw new Error(parsed.errors.map(formatCompilerDiagnostic).join("\n"));
  }
  const cache = ts.createModuleResolutionCache(
    root,
    retainPathCase,
    parsed.options,
  );
  const rootPath = realpathSync(root);
  const violations: ArchitectureViolation[] = [];
  for (const directory of ["shared", "script/shared"]) {
    if (existsSync(join(root, directory))) {
      violations.push({
        file: directory,
        line: 1,
        column: 1,
        message:
          "Use the installed railway contract instead of a shared directory.",
      });
    }
  }
  for (const directory of CHECKED_SOURCE_AREAS) {
    for (const file of sourceFiles(join(root, directory)))
      checkSourceFile(file);
  }
  return violations;

  /** Retain nested compiler configuration messages for terminal diagnostics. */
  function formatCompilerDiagnostic(error: ts.Diagnostic): string {
    return ts.flattenDiagnosticMessageText(error.messageText, "\n");
  }

  /** Keep paths distinct by their original casing in the module cache. */
  function retainPathCase(file: string): string {
    return file;
  }

  /** Explain file layout and dependency violations at their source locations. */
  function checkSourceFile(file: string): void {
    const name = relative(root, file).split(sep).join("/");
    if (isWithin(name, "script/shared")) return;
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    /** Attach a violation to the import or file that caused it. */
    function report(position: number, message: string): void {
      const { line, character } =
        source.getLineAndCharacterOfPosition(position);
      violations.push({
        file: name,
        line: line + 1,
        column: character + 1,
        message,
      });
    }
    const extension = requiredSourceExtension(name);
    if (isWithin(name, "script") && !isWithinAny(name, TOOLING_AREAS)) {
      report(0, "Place maintained tooling in build, data, ci, or development.");
    }
    if (extension !== undefined && !name.endsWith(extension))
      report(
        0,
        `Use ${extension} files in this directory, including helpers and tests.`,
      );

    visit(source);

    /** Resolve dependencies using the same options as the project compiler. */
    function inspect(node: ts.Node, expression: ts.Node | undefined): void {
      if (expression === undefined || !ts.isStringLiteralLike(expression)) {
        if (isWithin(name, "script/build"))
          report(
            node.getStart(source),
            "Build module specifiers must be string literals so their dependencies can be checked.",
          );
        return;
      }
      const specifier = expression.text;
      const resolved = ts.resolveModuleName(
        specifier,
        file,
        parsed.options,
        ts.sys,
        cache,
      ).resolvedModule;
      const target =
        resolved === undefined
          ? undefined
          : relative(rootPath, realpathSync(resolved.resolvedFileName))
              .split(sep)
              .join("/");
      const message = dependencyViolation({ file: name, target, specifier });
      if (message !== undefined) report(expression.getStart(source), message);
    }

    /** Recognize import, export, and CommonJS dependency references throughout the file. */
    function visit(node: ts.Node): void {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier !== undefined
      )
        inspect(node, node.moduleSpecifier);
      else if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference)
      )
        inspect(node, node.moduleReference.expression);
      else if (ts.isImportTypeNode(node))
        inspect(
          node,
          ts.isLiteralTypeNode(node.argument)
            ? node.argument.literal
            : undefined,
        );
      else if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === "require") ||
          (ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.expression) &&
            node.expression.expression.text === "require" &&
            node.expression.name.text === "resolve"))
      )
        inspect(node, node.arguments[0]);
      ts.forEachChild(node, visit);
    }
  }
}

/** Keep primitives and utilities consistent with the syntax each layer supports. */
function requiredSourceExtension(file: string): string | undefined {
  if (isWithin(file, "src/components/primitives")) return ".tsx";
  if (isWithin(file, "src/utils")) return ".ts";
  return undefined;
}
