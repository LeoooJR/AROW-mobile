import { execFileSync } from "node:child_process";
import { type Dirent, existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";

// Keep the parser boundary unknown: malformed YAML must fail validation.
const yaml = createRequire(resolve("package.json"))("js-yaml") as {
  loadAll(source: string): unknown[];
};
const categories = ["journeys", "features", "subflows", "setup"] as const;
type FlowCategory = (typeof categories)[number];
type YamlObject = Record<string, unknown>;

/** Read optional YAML fields safely while leaving invalid required values to the caller. */
function readYamlObject(value: unknown): YamlObject {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as YamlObject)
    : {};
}

/** Discover project validation inputs while pruning local and generated artifact directories. */
function files(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap(readEntry);

  /** Descend only into directories shared with the validation suite. */
  function readEntry(entry: Dirent): string[] {
    if (entry.name === "artifacts" || entry.name === "local") return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  }
}

/** Collect Maestro commands only after confirming YAML aliases form a finite tree of references. */
function collectFlowObjects(
  documents: readonly unknown[],
): readonly YamlObject[] | undefined {
  const commands: YamlObject[] = [];
  return visit(documents, new Set()) ? commands : undefined;

  /** Detect a cycle on this branch while allowing an alias reused in a separate branch. */
  function visit(value: unknown, ancestors: ReadonlySet<object>): boolean {
    if (value === null || typeof value !== "object") return true;
    if (ancestors.has(value)) return false;

    const branch = new Set(ancestors).add(value);
    const children: readonly unknown[] = Array.isArray(value)
      ? value
      : Object.values(readYamlObject(value));
    if (!Array.isArray(value)) commands.push(readYamlObject(value));
    for (const child of children) {
      if (!visit(child, branch)) return false;
    }
    return true;
  }
}

/** Reject flow layouts and references that would make validation nonportable. */
export function checkValidation(root: string): string[] {
  const errors: string[] = [];
  const maestro = join(root, ".maestro");
  const names = new Map<string, string>();
  const edges = new Map<string, string[]>();
  const configPath = join(maestro, "config.yaml");
  for (const file of files(maestro)) {
    if (file !== configPath && /\.ya?ml$/.test(file)) checkFlow(file);
  }
  checkFlowDependencies();
  checkSuiteConfig();
  checkValidationLinks();
  return errors;

  /** Record each failure with a repository-relative path for command-line diagnostics. */
  function report(file: string, message: string): void {
    errors.push(`${relative(root, file)}: ${message}`);
  }

  /** Keep checking other files when one validation input cannot be parsed. */
  function parse(file: string): unknown[] {
    try {
      return yaml.loadAll(readFileSync(file, "utf8"));
    } catch (error) {
      report(file, `Invalid YAML: ${String(error)}`);
      return [];
    }
  }

  /** Record each flow’s declared name and outgoing references for suite checks. */
  function checkFlow(file: string): void {
    const category = relative(maestro, file).split("/")[0];
    if (!isFlowCategory(category))
      report(file, "Use journeys, features, subflows, or setup.");
    const docs = parse(file);
    const header = readYamlObject(docs[0]);
    if (
      docs.length !== 2 ||
      !Array.isArray(docs[1]) ||
      typeof header.appId !== "string"
    )
      report(file, "Expected an appId header and a command-list document.");
    if (category !== "subflows") {
      let tag = "setup";
      if (category === "journeys") tag = "journey";
      if (category === "features") tag = "feature";
      if (
        typeof header.name !== "string" ||
        !Array.isArray(header.tags) ||
        !header.tags.includes(tag)
      )
        report(file, `Executable flows need a name and the ${tag} tag.`);
      if (typeof header.name === "string") {
        if (names.has(header.name))
          report(file, `Duplicate flow name: ${header.name}`);
        names.set(header.name, category);
      }
    }
    const commands = collectFlowObjects(docs);
    if (commands === undefined) {
      report(file, "Cyclic YAML alias in Maestro flow.");
      return;
    }
    const targets: string[] = [];
    for (const command of commands) checkCommand(command);
    edges.set(file, targets);

    /** Record referenced flows and keep shared preparation free of retries. */
    function checkCommand(node: YamlObject): void {
      const flow = node.runFlow;
      const target =
        typeof flow === "string" ? flow : readYamlObject(flow).file;
      if (typeof target === "string") {
        const path = resolve(dirname(file), target);
        if (!path.startsWith(`${maestro}/`) || !existsSync(path))
          report(file, `Missing or external runFlow: ${target}`);
        else targets.push(path);
      }
      // Shared preparation must fail on startup errors, not repair the app.
      if (
        category === "subflows" &&
        ("retry" in node ||
          JSON.stringify(node.tapOn ?? "").includes("Réessayer"))
      )
        report(
          file,
          "Subflows must not retry startup or press Réessayer; test recovery explicitly.",
        );
    }
  }

  /** Recognize declared validation directories without accepting arbitrary path segments. */
  function isFlowCategory(category: string): category is FlowCategory {
    for (const supported of categories) {
      if (supported === category) return true;
    }
    return false;
  }

  /** Identify flows that would run themselves through a chain of runFlow commands. */
  function checkFlowDependencies(): void {
    for (const file of edges.keys()) visit(file, new Set());

    /** Report a repeated flow on the active dependency path. */
    function visit(file: string, ancestors: ReadonlySet<string>): void {
      if (ancestors.has(file)) {
        report(file, "Cyclic runFlow dependency.");
        return;
      }
      for (const target of edges.get(file) ?? [])
        visit(target, new Set([...ancestors, file]));
    }
  }

  /** Keep suite discovery and execution order tied to executable flows. */
  function checkSuiteConfig(): void {
    const config = readYamlObject(parse(configPath)[0]);
    if (
      !Array.isArray(config.flows) ||
      !config.flows.includes("journeys/*") ||
      !config.flows.includes("features/*")
    )
      report(configPath, "Discover journeys/* and features/* explicitly.");
    for (const pattern of Array.isArray(config.flows) ? config.flows : []) {
      if (
        pattern !== "journeys/*" &&
        pattern !== "features/*" &&
        !isExplicitSetupFlow(pattern)
      )
        report(
          configPath,
          "Only explicit setup files may supplement journeys/features; never discover subflows.",
        );
    }
    const order = readYamlObject(config.executionOrder).flowsOrder;
    if (!Array.isArray(order) || new Set(order).size !== order.length)
      report(configPath, "Provide a unique flowsOrder.");
    for (const name of Array.isArray(order) ? order : []) {
      if (typeof name !== "string" || !names.has(name))
        report(configPath, `Unknown ordered flow: ${String(name)}`);
    }
  }

  /** Allow suite setup entries only when they name a file directly. */
  function isExplicitSetupFlow(pattern: unknown): boolean {
    return (
      typeof pattern === "string" &&
      /^setup\/[^/*]+\.yaml$/.test(pattern) &&
      existsSync(join(maestro, pattern))
    );
  }

  /** Keep task-local files out of shared guidance and test entry points. */
  function checkValidationLinks(): void {
    const tracked = execFileSync(
      "git",
      ["-C", root, "ls-files", "-z", "--", "script/local"],
      { encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean);
    for (const file of tracked)
      if (file !== "script/local/.gitkeep")
        report(
          join(root, file),
          "Task-local scripts must not be tracked, even with git add -f.",
        );
    for (const file of [
      join(root, "README.md"),
      ...files(join(root, "docs")),
      ...files(join(root, "src")),
      ...files(maestro),
    ].filter(isSharedMarkdown)) {
      for (const [, target] of readFileSync(file, "utf8").matchAll(
        /\]\(([^)#]+)(?:#[^)]*)?\)/g,
      )) {
        const isValidationLink =
          target.includes(".maestro/") ||
          file.startsWith(maestro) ||
          target.includes("script/local/");
        if (isValidationLink && !/^(https?:|#)/.test(target)) {
          const path = resolve(dirname(file), target);
          if (path.includes("/script/local/") || !existsSync(path)) {
            report(file, `Non-portable or broken validation link: ${target}`);
          }
        }
      }
    }

    /** Ignore missing and non-documentation inputs when checking shared links. */
    function isSharedMarkdown(path: string): boolean {
      return path.endsWith(".md") && existsSync(path);
    }
  }
}
