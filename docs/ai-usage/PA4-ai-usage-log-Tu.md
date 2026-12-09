# PA4 AI Usage Log – BadminBookingHub

**Project:** BadminBookingHub – Badminton Court Booking and Management System  
**Course:** Introduction to Software Engineering  
**Phase:** PA4 – Test Plan & Test Cases  
**AI tool used:** ChatGPT (OpenAI)  
**Member recorded:** Huỳnh Mạnh Tú – Business Analyst  
**Date information:** The conversation record does not preserve a reliable date for every individual AI interaction. No per-entry dates have therefore been invented. Add the actual dates from the team's work history if the instructor requires them.

> This file documents the significant PA4-related assistance provided by ChatGPT. It is a detailed companion to the AI Usage Log table at the end of the PA4 report. The descriptions below summarize the work; they are not verbatim copies of every prompt.

---

## 1. §2.1 – Objectives and Scope

**Purpose of AI use**

ChatGPT helped draft and review the testing objectives and scope for PA4, including the distinction between Must-have features and optional features. The work addressed:

- The testing objective of verifying the approved PA1 scope, PA2 requirements/business rules/acceptance criteria, and PA3 design specifications.
- The inclusion of F01–F07 in the baseline test scope.
- The exclusion of FR-04, F08–F10 (Should-have) and F11–F12 (Could-have) where they were not enabled in the PA4 baseline.
- The treatment of F08 Deposit Payment as disabled, so Pending payment flows should not be presented as baseline test scenarios.
- The booking-rule boundaries and non-functional areas relevant to the test plan, including performance, live calendar updates, security, privacy, browser compatibility, responsive behaviour and accessibility.

**How the output was checked**

The proposed scope and requirement references were compared with the PA2 F01–F07 requirements and the documented feature priorities. Accessibility content was aligned with the PA3 §6.3 checklist. Wording was refined to distinguish default policy values from values that an Admin can configure.

**Human review / changes**

The member reviewed the draft and used the approved project scope as the controlling source. AI-generated wording was treated as a draft, not as authority to change the requirements. Optional Pending payment branches remained excluded from the baseline.

---

## 2. §2.4 – Test Design Techniques

**Purpose of AI use**

ChatGPT reviewed the feature-to-technique mapping and helped clarify how the techniques apply across F01–F07:

- Requirements/use-case-based testing for the Must-have functional requirements.
- Equivalence Partitioning (EP) and Boundary Value Analysis (BVA) for input classes and limits.
- Decision Table testing for combinations of booking, cancellation, pricing and court-status conditions.
- State Transition testing for applicable booking-status changes.
- Statement/decision coverage for white-box service-layer tests.

Specific review attention was given to avoiding unsupported email-length boundaries when the requirements did not define a precise maximum, and to keeping the F08 Pending payment paths outside the current baseline.

**How the output was checked**

The mapping was compared with the PA2 functional requirements, business rules and acceptance criteria, and with the techniques represented in PA4 §3.1 and §3.2. The section was adjusted so that each feature's selected techniques were connected to the input or workflow behaviour being tested.

**Human review / changes**

The member reviewed the mapping and retained only techniques relevant to the specified requirements. Any final implementation-specific validation remains the responsibility of the project team.

---

## 3. §2.7 – Defect Management

**Purpose of AI use**

ChatGPT helped prepare a structured defect-management section covering:

- Severity levels: Critical, High, Medium and Low.
- Priority levels: P1 – Urgent, P2 – High, P3 – Normal and P4 – Low.
- Defect-report information, including title, description, environment/build, preconditions, test data, reproduction steps, expected/actual results, evidence, severity, priority, requirement/test-case traceability, assignee and status.
- A defect life cycle from New, Triaged, In Progress, Fixed/Ready for Retest, Retest, Closed and Reopened.
- Retesting, regression testing, responsibilities and handling of open Medium/Low defects.

**How the output was checked**

The content was checked for consistency with PA4 §2.6 Entry and Exit Criteria and §2.8 Schedule, Responsibilities and Tools, including the use of GitHub Issues/GitHub Projects and the stated tester/developer responsibilities.

**Human review / changes**

The wording was revised to distinguish severity (impact) from priority (urgency), and to distinguish confirmation retesting from regression testing. The team should confirm that the proposed statuses and exit rules match its actual defect-tracking workflow before execution in PA5.

---

## 4. §3.1 – Equivalence Partitions and Boundary Values

**Purpose of AI use**

ChatGPT helped develop and review the EP/BVA table with input groups EP-01 through EP-29. The table covers registration information, consent and roles; login restrictions and session expiry; court data and opening-hour settings; online booking date, lead time, start-time grid and duration; overlap and concurrent booking; quota and cancellation deadline; check-in and No-show timing; walk-in booking; pricing; public holidays; hourly rates; and Admin booking-policy settings.

Important review topics included:

- Using time examples that isolate the intended rule instead of accidentally violating the 30-minute time grid at the same time.
- Keeping booking durations consistent with the 60-minute minimum and 30-minute increment rule when testing the upcoming quota.
- Distinguishing the default configuration (N = 14 days, quota = 10 hours, M = 6 hours) from the updated configuration in AC-06.10 (N = 7 days, quota = 8 hours, M = 12 hours).
- Treating the No-show threshold as strictly more than 25 minutes, rather than 25 minutes or more.
- Distinguishing valid input partitions from incorrect system output in the pricing tests.
- Avoiding unsupported constraints when the requirements or PA3 data design do not establish them.

**How the output was checked**

The partitions and examples were compared with PA2 BR/FR/AC and relevant PA3 design details. The fixed test clock and configured policy values were cross-checked against PA4 §2.5 Test Environment and Test Data.

**Human review / changes**

The member reviewed feedback from a peer and adjusted invalid boundary examples. Examples that could be rejected for a different rule were replaced with values that isolate the intended boundary. The team must still verify the selected test data against the final application and configuration model.

---

## 5. §3.2 – Decision Tables

**Purpose of AI use**

ChatGPT reviewed DT-1 through DT-5 and identified logic and scope concerns, including:

- DT-1 grouping multiple independent constraints into single conditions, making it difficult to identify which rule caused a rejection.
- DT-2 including a Pending payment path even though F08 is disabled in the baseline, and using a hard-coded six-hour cancellation deadline rather than the configurable value M.
- DT-3 boundary wording for the check-in and No-show thresholds.
- DT-4 needing explicit inclusive/exclusive notation for the Peak interval `[17:00, 21:00)`.
- DT-5 needing to keep disabled Pending payment cases out of the baseline court-deactivation condition.

**How the output was checked**

Recommendations were compared with PA2 business rules and acceptance criteria, and with the PA4 scope statement that F08 is disabled. The review also considered the rule-to-test-case requirement in the PA4 §3.2 template.

**Human review / changes**

ChatGPT supplied review findings and suggested revised conditions/rules. These findings should not be read as proof that every suggested change has already been applied. The main PA4 file should be checked after the group updates DT-1–DT-5 and then reconciles their rule references with §4.1, §4.2 and §5.

---

## 6. §4.1 and §4.2 – F03 and F05 Test Cases

**Purpose of AI use**

ChatGPT helped review the F03 and F05 test-case list and draft detailed specifications for important booking and booking-rule scenarios.

The F03 draft covered:

- Successful online booking and price calculation.
- Price preview across Normal, Peak and Weekend blocks.
- Partial, full and identical overlap rejection.
- Adjacent half-open intervals and released slots after cancellation.
- Concurrent booking requests.
- Retention of the original booking price after a price-list update.
- Viewing only the Player's own bookings.
- Preventing access to another Player's booking.
- Successful online cancellation and release of the court slots.

The F05 draft covered:

- Opening-hour, 30-minute grid and duration validation.
- The configured advance-booking window.
- The 30-minute online lead time.
- The upcoming booking quota, including completed, cancelled and already-started bookings.
- Concurrent quota enforcement.
- The online cancellation deadline and cancellation after a booking has started.

The specifications use the PA4 fields: Test case ID, Title, Related requirement/use case, Technique, Level/test type, Priority, Pre-conditions, Test data, Test steps, Expected result and Post-conditions.

**How the output was checked**

The proposed case IDs and scenarios were mapped to PA2 AC-03 and AC-05, the related FR/BR, and the EP/BVA entries in PA4 §3.1. Time, quota and cancellation test data were compared with the PA4 test environment/configuration assumptions.

**Human review / changes**

The member reviewed the proposed content and requested that the specifications follow the original two-column test-case table form in the PA4 document. A separate DOCX draft was prepared using the PA4 sample table as the layout reference. The separate F03/F05 document is a draft component; it must be integrated into the main PA4 by the group, with the total number of detailed specifications kept within the template's 15–20 recommendation. §4.1, §4.2 and §5 IDs/mappings must be reconciled after that selection.

---

## 7. Document Formatting and Consistency Review

**Purpose of AI use**

ChatGPT helped review the format of the F03/F05 specification tables against the original PA4 sample (`TC-F01-01`), including the two-column label/content layout, blue label/header styling, borders, spacing and text placement.

**How the output was checked**

The generated DOCX was rendered to page images and visually inspected. User feedback was used to identify differences from the original PA4 table appearance, leading to further formatting iterations.

**Human review / changes**

The user should inspect the final tables after importing them into Google Docs because Google Docs may repaginate or substitute fonts. The group should preserve the original document's headers, footers, page numbering and heading structure when integrating the tables.

---

## 8. Limitations and Required Human Verification

- ChatGPT assisted with drafting, reviewing, structuring and formatting the test-plan material. It did **not** execute BadminBookingHub, run Playwright/Supertest/k6 against the application, inspect a live PostgreSQL database or confirm that the implementation passes any test.
- Expected results and error messages were derived from the supplied PA2/PA3/PA4 documents. Any wording that is explicitly marked as proposed, implementation-dependent or requiring confirmation must be approved by the team before PA5 execution.
- The peer-review recommendations for §3.2 must be applied and reconciled in the main PA4 document if the team accepts them.
- The separate F03/F05 specification draft is not automatically part of the main PA4. The group must choose the final 15–20 specifications, merge them, update the Table of Contents and complete the Requirements–Test Traceability section.
- Each member must record their own AI use. This log records the ChatGPT use attributable to the member identified above; it does not claim that other group members used ChatGPT.

---

## 9. Files Associated with This Work

- `T08 - PA4(2).docx` – main PA4 document reviewed for the AI Usage Log update.
- `T08 - PA2(3).docx` – source requirements and acceptance criteria used for cross-checking F03/F05 scenarios.
- `T08 - PA3(8).docx` – design specifications and constraints referenced during test-plan review.
- `PA4_F03_F05_Original_PA4_Form_v2.docx` – separate draft of F03/F05 test-case specifications in the PA4 table form; requires group integration and final selection.

**Record status:** Prepared as a detailed usage record for the PA4 report and repository. Update this file if the group accepts further AI-assisted changes or if additional members need to document their own AI use.
