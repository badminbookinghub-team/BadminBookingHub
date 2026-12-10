# Project Engineering Constitution (SDD Mode)

## 1. Source of Truth Hierarchy
All implementation MUST strictly adhere to the Waterfall documentation located in `./docs/` (adjust path if needed):
1. System Architecture & Tech Stack Specs
2. Database Schema & Data Models
3. API Contracts (OpenAPI/Swagger/GraphQL)
4. Software Requirements Specification (SRS) & Business Logic
5. UI/UX Wireframes & Component Specs

*Rule:* Never invent business logic, endpoints, or schema fields not defined in `./docs/`. If an ambiguity exists, document the assumption in `docs/sdd/DECISIONS.md` before coding.

## 2. Spec-Driven Development (SDD) Rules
- **No Code Without a Micro-Spec:** Before implementing any module, distill the relevant Waterfall docs into an atomic, verifiable spec file at `docs/sdd/specs/<module-name>.md`.
- **Verification-First:** Write automated tests (unit/integration) derived directly from the Micro-Spec acceptance criteria before or alongside implementation.
- **Zero-Stub Policy:** Never leave `// TODO`, `pass`, `throw new Error("Not implemented")`, or mock placeholders in production code.

## 3. Autonomous Quality Gate (Must Pass Before Moving On)
Every module must pass all local checks before marking it complete:
- Type-checking (e.g., `tsc --noEmit` / `mypy` / `cargo check`)
- Linting & formatting
- All unit and integration tests for current and previous modules (zero regressions)

## 4. State Persistence
Maintain `docs/sdd/PROGRESS.md` as the external state tracker. Update it after every completed module and create an atomic `git commit`.