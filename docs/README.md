# Documentation index

This project is built waterfall-first: every line of source answers a document in this tree.
Read top-down — the hierarchy below is also the order of precedence when two documents disagree
(see [`../CLAUDE.md`](../CLAUDE.md) §1).

## 1. Engineering (the working source of truth)

[`engineering/`](engineering/) is what the implementation is actually written against. The
documents above it describe the system; these documents decide it.

| File | What it holds |
|---|---|
| [`engineering/00-SYSTEM-BLUEPRINT.md`](engineering/00-SYSTEM-BLUEPRINT.md) | The whole system distilled into one document: scope, architecture, data model, API surface, module order |
| [`engineering/DECISIONS.md`](engineering/DECISIONS.md) | Every judgement call, `D-01`…`D-44`, with the ambiguity that forced it and the resolution chosen. A decision is recorded **before** the code that depends on it |
| [`engineering/PROGRESS.md`](engineering/PROGRESS.md) | The external state tracker: one entry per module with its requirement coverage, deliverables, tests and gate result |
| [`engineering/specs/`](engineering/specs/) | Twenty-one micro-specs, `01-db-schema` … `22-penpot-ui`, each with numbered acceptance criteria that the tests are derived from |
| [`engineering/source/`](engineering/source/) | PA1–PA4 converted to Markdown, so requirements can be grepped and cited from a commit message |
| [`engineering/tools/`](engineering/tools/) | `docx2md.py`, the converter that produces `source/` |

Start at the blueprint, then read the micro-spec for the module you are touching.

## 2. Architecture

| File | What it holds |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | The Dependency Rule as this repository applies it, the four layers, and the directory-to-layer map |
| [`assets/`](assets/) | The diagrams embedded in these documents, exported from the Penpot PA3 file as SVG, plus the product screenshots |

The diagrams in `assets/` are exports, not originals. The source of truth for each is the page of
the same subject in the Penpot **PA3** file; re-export rather than editing the SVG by hand:

| File | Penpot page |
|---|---|
| `system-context.svg` | SystemContextDiagram |
| `architecture.svg` | ContainerDiagram |
| `clean-architecture.svg` | ClassOverviewDiagram |
| `deployment.svg` | DeploymentDiagram |
| `er-diagram.svg` | DatabaseErdDiagram |
| `booking-lifecycle.svg` | BookingStateMachineDiagram |

## 3. Requirements, design and test

| Directory | What belongs there |
|---|---|
| [`requirements/`](requirements/) | SRS, use cases, user stories, mockups |
| [`design/`](design/) | C4 views, UML, database design, UI specifications, architecture decision records |
| [`test/`](test/) | Test plan, test cases, test execution report, defect log |

## 4. Project management

| Directory | What belongs there |
|---|---|
| [`management/weekly/`](management/weekly/) | Weekly status reports `W02`…`W10`, one directory per week. Merged before each weekly deadline and never edited afterwards |
| [`ai-usage/`](ai-usage/) | One AI usage log per person per PA, declaring what AI was used for and how the output was verified |
| [`../pa/`](../pa/) | The PA1–PA5 submission packages as handed in |

## 5. Process

| File | What it holds |
|---|---|
| [`../CONTRIBUTING.md`](../CONTRIBUTING.md) | Branch naming, commit convention, review rules, quality gate, definition of done |
| [`../SECURITY.md`](../SECURITY.md) | How to report a vulnerability, and what the codebase already defends against |
| [`../CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md) | Contributor Covenant 2.1, and what it means in code review |
| [`../CHANGELOG.md`](../CHANGELOG.md) | What shipped in each release |

## Conventions used throughout

| Prefix | Meaning | Defined in |
|---|---|---|
| `FR-nn` | Functional requirement | PA2 / SRS |
| `NFR-nn` | Non-functional requirement | PA2 / SRS |
| `BR-nn` | Business rule | PA2 / SRS |
| `UC-nn` | Use case | PA2 |
| `AC-nn.n` | Acceptance criterion of a micro-spec | `engineering/specs/` |
| `TC-nn-nn` | Test case | `test/` |
| `D-nn` | Engineering decision | `engineering/DECISIONS.md` |
| `ADR-nnn` | Architecture decision record | `design/` |

`PROGRESS.md` carries a requirement-to-module map, so every PA2 identifier can be traced to the
module that implements it and the tests that prove it.
