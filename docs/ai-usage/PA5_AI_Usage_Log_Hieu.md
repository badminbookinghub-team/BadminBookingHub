# PA5 – AI Usage Log Hieu


---

## 1. How I used AI in this phase (so far)

- Rows 1–2: planning only. Row 3 (18/12): the tool also drafted two sections of the PA5 report (2 and 5) and short guidance notes for sections 3, 4 and 6; code and tests are covered in row 7.
- Decisions on scope, owners, dates and reviewers stay with me and the team. The plan is a **proposal** that the team reviews at the Wednesday 16/12 meeting.
- Inputs given: PA1–PA4 (submitted versions), the PA5 template, the project rubric, and read-only access to the GitHub repository.

## 2. Detailed log

### Row 1 – PA5 implementation plan (14/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai project "NMCNPM", GitHub connector, read-only use) |
| WBS task | PM – PA5 planning (PA1 WBS 5.x, 5.6.2) |
| What I asked | A detailed plan to code and finish the web app with all features of PA1–PA4, tracing each feature to FR/UC/test case, with sprints, owners, reviewers, deadlines and the PR workflow. Trọng has been inactive since PA4: still list him, share the load fairly, with the developer as backup. Also: does the main developer lead the coding phase? |
| What the AI gave | `PA5_Implementation_Plan.md`: current repo state, traceability table, PR/review workflow for 17 stacked branches, 4 sprints, 26 tasks with owner/reviewer/deadline, test-case split, workload table, risks, decisions needed. |
| What I need to check / decide | (to be completed after the 16/12 meeting) repo facts (the tool reports that 17 `feat/*` branches already exist and `main` is unprotected), hour estimates, the split of reviews and Trọng's load, and the 5 open decisions in §10 of the plan. |
| How it will be verified | Compare each statement about the repo with GitHub; compare dates with PA4 §2.8 and the course calendar; the team reviews the plan at the weekly meeting. |
| Evidence | `PA5/PA5_Implementation_Plan.md` |

### Row 2 – Revised plan and PA1–PA4 summary document (14/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai project "NMCNPM") |
| WBS task | PM – PA5 planning; preparation for 5.x |
| What I asked | (1) Read the teacher's original templates, including the blue instructions, and check them against the plan and the 20 test cases. (2) Revise the plan so tasks are assigned from the start of PA5 by the PA1 owners, with existing code branches shown only as references; the work of an absent member is assigned to the member who really does it, marked with a dagger. (3) Write one easy-to-read document that summarises the features, specifications and system-design decisions of PA1–PA4. |
| What the AI gave | `PA5_Implementation_Plan.md` (version 2), `PA5_Tong_hop_dac_ta_va_thiet_ke_PA1-PA4.docx`; finding that 4 Must FRs (FR-19, 20, 23, 25) have no test case, with 4 proposed extra test cases. |
| How it will be verified | FR, UC, BR, NFR texts were extracted by script from the submitted PA2 and compared with the PA4 traceability matrix; design decisions compared with PA3 ADRs. To be checked by the team at the weekly meeting. |
| Evidence | Files in `PA5/` |

### Row 3 – PA5 report sections 2 and 5, notes for 3, 4, 6, decision on task #217 (18/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai project "NMCNPM", cloud session with read access to the repository and GitHub) |
| WBS task | 5.5.1 (2.2, 2.5 draft), 5.5.1b (2.3, 2.4 draft), 5.5.2 (5 Project Retrospective); decision on 5.3.4 |
| What I asked | Build the PA5 .docx from what the team really did. Write sections 2 and 5 in full; for sections 3, 4, 6 (Khang) only short notes so the text stays consistent. Use the lecture 09 slides (coding principles, refactoring, secure coding, software evolution). Check whether task #217 "Đo NFR còn lại: NFR-03" is needed and drop it if not. Link to earlier PAs and state what changed from PA4. |
| What the AI gave | `PA5/Report/T08-PA5_draft_sections_2_5.docx` (20 pages): links and "what changed from PA4" table, 2.1 structure map, 2.2 feature status for all 30 use cases, 2.3 coding standards mapped to lecture 09 with PR/review statistics and two review examples, 2.4 static analysis, 2.5 thirteen deviations, section 5 (plan vs actual with PA1 numbers, risks, went well / not well, waterfall vs Scrum, maintenance types, AI), notes for Khang and for me. |
| What it found / checked | Cloned `main` (commit 28ec0ed) and ran `npm ci`, `lint` (0 warnings), `format:check`, `typecheck`, API unit tests with coverage (333 pass; 98.38 % statements, 92.05 % branches on the service layer) and web tests (82 pass). Read PRs, reviews, CI runs and defect issues through the GitHub API (30 merged PRs, 30 approvals, 70 CI runs). Read PROGRESS.md and DECISIONS.md D-01–D-44. |
| What I rejected or corrected | Sentences that had no evidence were removed after my review of the draft (for example a claim that strict typing "found real defects", the statement that all 30 PRs had green CI – #232 and #233 were merged before the CI workflow existed – and the time span of the merges, 3 hours and not 4.5). The plan said "no k6" and "lighter deployment", but the repository has k6 scripts and the AWS deployment of PA3; the report follows the repository. |
| Decision on #217 | Dropped (closed as not planned, comment on the issue, plan change C7): the PA5 template has no NFR section, PA4 §2.6 accepts a measured result or a stated reason, and NFR-03 is shown by the 2-second polling design plus one ≤ 5 s assertion in the UC-06 system test. I can reopen it. |
| How it will be verified | Team review at the meeting before submission; Khang checks notes for 3, 4, 6 against the board; numbers are re-run before 23/12 because later merges change them; the retrospective wording (especially "late and uneven delivery" and "workload concentrated") is confirmed or softened by the team. |
| Evidence | `PA5/Report/T08-PA5_draft_sections_2_5.docx`; updated `PA5/PA5_Implementation_Plan.md`; issue #217 |

### Row 4 – Demo script and list of implemented functions (16/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude |
| What I asked | A demo script for the website and a specification of the functions already built, for testing. |
| What the AI gave | `PA5/Demo/PA5_Demo_Script.md`, `PA5/Demo/PA5_Dac_ta_chuc_nang_da_lam.md`. |
| How it was verified | Based on the PA2 use cases, the PA4 test cases and the code; the demo accounts were tried on the deployed website. |

### Row 5 – Week 11 status report and meeting notes (18/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude |
| What I asked | The W11 status report and the notes of the meetings on 10/12 and 16/12. |
| What the AI gave | The three files in `W11/`, added to the repository in PR #266. |
| How it was verified | Commit and pull request counts were taken from GitHub; the meeting decisions came from the team. |

### Row 6 – Consistency check of the PA5 report (22/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (new model version, started from a handover file) |
| What I asked | Check the PA5 report against the template, the rubric, the repository, PA1 and PA4 and list the differences before editing; then edit my sections and leave comments for Khang in his. |
| What the AI gave | A list of 9 errors and 8 smaller points in sections 2 and 5, points for sections 3 and 4, and drafts of sections 1 and 7. |
| Main corrections | The statement that PA4 §2.6 accepts "a stated reason" for an NFR was wrong (also used in Row 3 and in the closing comment of #217): PA4 asks for a measured result. "Weekly quota" became the 10-hour quota of PA2. CI run counts were corrected. "Risk R8" is not in the PA1 risk table. |
| Decision | I approved all changes to sections 2 and 5. |
| Evidence | Google Doc "T08 - PA5" sections 1, 2, 5, 7 and six comments in sections 3 and 4 |

### Row 7 – Code and tests of my pull requests (merged 16–17/12/2026)

| Item | Detail |
|---|---|
| Tool | AI coding assistant (Hiếu to confirm the exact tool) |
| Task | Help with the code and tests of booking policy (#236, #243), prices and holidays (#238), user accounts (#241, #249), web shell and login screens (#242) and the fix of two flaky tests (#261), following the micro-specs. |
| How it was verified | Format check, lint, type check, unit and integration tests on each branch (recorded in the pull requests). Phúc approved #236, #238, #241 and #243, Khang approved #242 and #249, Tú approved #261. |
| Evidence | Pull requests #236, #238, #241, #242, #243, #249, #261 |

**Rows in the report (section 7):** report row 6 = rows 1 and 2 here; 7 = row 3; 8 = row 4; 9 = row 5; 10 = row 6; 11 = row 7.

## 3. Link to other PAs

- PA1 WBS 5.x (owners) → changed in the plan (Trọng's tasks redistributed); PA1 estimates, risks R1–R8 and schedule → compared in report section 5.1; PA2/PA3 → traceability in plan §3; PA4 → test-case split (plan §5.2) and exit criteria (plan §5.3).

## 4. What changed from the PA4 log

- Row 3 adds report writing from repository evidence (numbers re-computed, not copied). PA4 log covered documents and the board; this PA5 log starts with planning of work that includes code, so verification will rely on repository facts and CI results.
