# AROW Mobile agent entry point

AROW Mobile is an Android railway map for railway research and development.
Use railway terminology and preserve controlled GPS simulation as a core
capability. Mobile is the companion to AROW Desktop. The two applications
have yet to implement their planned communication protocol.

## Load guidance for the task

Before any change, read [how to validate it](docs/agents/validation.md).
Before writing code, consult the [Expo SDK 57 documentation](https://docs.expo.dev/versions/v57.0.0/).
Use that exact version.

Before acting, read every applicable guide. For example, changing a component's
layout in TypeScript requires the code, design and component guides.

- **JavaScript, TypeScript or architecture changes** — [Code-quality boundaries](docs/agents/code-quality.md)
- **Railway models, identities or reference-data mapping** — [Mobile railway integration](docs/development.md#railway-reference-assets)
- **Desktop/mobile exchange, simulation commands, applied-state reporting, transport or compatibility** — [Shared exchange specification](https://github.com/LeoooJR/AROW-contract/blob/main/docs/protocol-v1.md)
- **UI, styling, tokens, typography, icons, motion, interaction feedback, accessibility or layout** — [Design authority](docs/agents/design.md)
- **Creating, moving or modifying components, including acquiring Gluestack components** — [Component context](src/components/CONTEXT.md)
- **Shared hooks under `src/hooks`** — [Hook context](src/hooks/CONTEXT.md)
- **Files under `src/constants`** — [Constants context](src/constants/CONTEXT.md)
- **Writing or changing React Native Testing Library tests** — Read the [installed RNTL guide](node_modules/@testing-library/react-native/docs/guides/llm-guidelines.md), then the relevant installed package docs.
- **Android device validation, ADB, Android SDK, emulator or Metro operations** — [Android workflow and authorization](docs/agents/android.md)
- **Maestro journeys or recordings** — Read both the [Android workflow](docs/agents/android.md) and [Maestro context](.maestro/CONTEXT.md).

## Always preserve

- Only the user may edit or override design prototypes.
- Never install or run the `gluestack-ui` CLI. Acquire components using the
  official **Manual** instructions described in the component context.

## Find a starting point

- For setup, builds and test selection, see the [development guide](docs/development.md).
- To regenerate or check bundled data, see [railway reference assets](docs/development.md#railway-reference-assets). For tooling and EAS upload boundaries, see [repository tooling](script/README.md).
- To trace user actions, start with [map selection](docs/map-interactivity.md) or [search and simulation](docs/search-to-simulation.md). Check [usage scenarios](docs/usage-scenarios.md) for device observations and gaps in coverage.
