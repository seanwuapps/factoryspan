# Product direction

**Accepted direction · 2026-12-29**

Spinning Cogs is an open-source software factory management tool built around the Open Factory Spec. Teams can bring their own factory definitions and connect the services they already use to manage their software delivery workflow from a single graphical interface.

## Product capabilities

- **Import.** Bring an existing Open Factory Spec YAML file into Spinning Cogs.
- **Visualize.** Present the factory's stages, paths, relationships and connected services in a clear graphical view.
- **Edit.** Create and update factory definitions through a graphical user interface while retaining the interoperable YAML definition.
- **Integrate.** Connect the factory's components through adapters, including AI coding harnesses, GitHub and GitLab repository providers, and other services used throughout the software delivery lifecycle.
- **Open source.** Make the software factory management tool open source and provide an extensible connector architecture so the ecosystem can grow with additional providers.

## Reusable factory presets and templates

**Accepted direction · 2026-12-29**

Spinning Cogs will publish a versioned, open-source library of reusable factory presets. Each preset packages a distinct factory capability so teams can add it to a new or existing Open Factory Spec factory. Users building factories in Spinning Cogs or another compatible tool should be able to consume the templates, select the components they need, and extend or adapt them to their own projects and providers.

The first example is a benchmarking and evaluation preset. It will provide a starting point for defining test cases, prompts, success criteria, model and harness comparison configurations, and scoring rubrics. A team can adopt the preset, supply its own real-world tasks and provider choices, and compare the resulting factory performance.

Use the Open Factory Spec's Git-backed shared component imports, bundles and inheritance where supported. Examples of reusable components include workers, blueprints, scorers, skills, runners, automations and settings. Users should be able to pin versions and customize the imported components while retaining a portable factory definition.

The vendored 0.2.0 [import schema](../packages/factory/schemas/import.schema.json) and [benchmark suite schema](../packages/factory/schemas/benchmark-suite.schema.json) currently define benchmark suites and tasks as local factory files. A benchmarking preset can share its workers and scorers through native imports and supply suite and task YAML as editable template files. The exact packaging and installation workflow remains to be designed.

## Relationship to the existing product

The [connector architecture decision](connector-strategy.md) defines the existing capability-based approach to provider integrations, with support expanding incrementally. The current pilot [generates Open Factory Spec 0.2.0 definitions](../README.md#code-and-versioning) for intake and triage. Importing external factory definitions, general graphical editing and broader integration coverage are future product capabilities.

The precise specification compatibility, import and export behavior, visual editor scope, connector coverage and open-source licensing details will be defined during implementation.
