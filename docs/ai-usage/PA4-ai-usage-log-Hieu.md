# PA4 – AI Usage Log (detailed)

---

## 1. How I used AI in this phase

- I used AI for four kinds of work: **planning** (putting the Week 9 and Week 10 tasks on the GitHub Project board), **a reference draft** to compare with the members' sections, **second opinions on reviews** (my reviews of teammates and a teammate's review of my part), and **formatting** (status report, this log).
- Decisions on scope, dates, owners and reviewers were **never** taken from the tool. They came from my plan table, the W09 status report and the team. When the tool went beyond what I asked, I had it reverted (row 2).
- AI output was **never pasted into a teammate's section**. When I found a problem in someone's part, I posted a review comment on their GitHub task and they fixed it themselves.
- Every review comment I posted on GitHub was checked by me first, and I changed the content when my own information was different (e.g. real deadlines in row 4).
- Inputs given to the tool: the PA4 template, lecture 08 (Verification & Validation), the rubric, our submitted PA1, PA2 and PA3, the PA4 Google Doc and my task plan. No personal data of anyone outside the team was given to the tool.

---

## 2. Detailed log

### Row 1 – Review of PA4, test specifications and the requirements–test matrix

| Item | Detail |
|---|---|
| Tool | ChatGPT (Codex) |
| WBS task | 4.2.2 Test Case Specifications (review); 4.3.1 Requirements–Test Traceability (§5) |
| What I asked | Review PA4, help complete the test case specifications and the requirements–test matrix. |
| How I verified | The assistant cross-checked case IDs against §4.1, F07 outcomes against PA2 and scheduler behaviour against PA3. Team review of §4–§5 is pending at the time of writing (08/12). |
| Evidence | PA4 §4.1, §4.2, §5; issue #169 |

### Row 2 – Put the PA4 tasks on the GitHub Project board (28/11 and 06/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai with the built-in browser; GitHub connector for Week 10) |
| WBS task | PM – PA4 planning (Week 9: 4.1.1.1 – 4.2.1.2; Week 10: 4.2.2.1 – 4.4.2) |
| What I asked | From my Week 9 plan table: create the missing tasks on the board, move them into Week 9, start date 27/11. Then: spread the deadlines so the earliest task is due Sunday afternoon and everything is reviewed before Wed 02/12. Then: check that owners and reviewers fit each member's role and their work in PA2/PA3, and propose changes before editing. |
| What the AI gave | 11 issues (#150 – #160) with owner, reviewer and finish times in the body; a day-by-day schedule (Sun 29/11 → Wed 02/12); a reviewer proposal with a reason for each task (e.g. Trọng reviews 2.9 Test Risks because he wrote the PA1 risk register; Tú reviews 3.2 Decision Tables because she drew the PA3 sequence and state machine diagrams). |
| What I rejected | – The tool moved #56 (AI Usage Log) and #58 (Test Cases) into Week 9 although they were not in my plan → both reverted.<br>– It renamed my tasks and made them sub-issues of #59/#60 → reverted; task names exactly as in my plan table.<br>– It numbered the titles by guess (3.x, then 4.x) → corrected to the section numbers of the PA4 file (2.1 – 2.9, 3.1 – 3.2). |
| What I decided | Kept all owners; accepted the reviewer change for 8 of 11 tasks after reading the proposal. The deadline structure (owner by Sun/Mon/Tue, review by Wed noon, Wed afternoon kept for merging) was approved by me. |
| Week 10 | On 06/12 the tool created issues #163 – #171 from the Week 10 plan in the W09 status report, in the same format. It could not reach the org board, so I added them to the board and set Week / WBS ID / Status myself. |
| How I verified | Opened the board and compared every issue with my plan table (owner, reviewer, dates). |
| Evidence | Issues #150 – #160, #163 – #171; GitHub Project board (Week 9, Week 10) |

### Row 3 – Reference draft of §2.1 – §3.2 (28/11/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai) |
| WBS task | PM – preparing the reviews of Week 9 |
| What I asked | A draft of the 11 Week 9 sections in a copy of the PA4 template, following lecture 08 and the template, so I have something to compare the members' work with. |
| What the AI gave | `T08 - PA4 (draft 2.1-3.2).docx`, with objectives/scope, test levels, test types, techniques per feature, environment and data, entry/exit criteria, defect management, schedule, risks, 15 EP/BVA fields and 5 decision tables. |
| How it was used | Only as a comparison baseline in my reviews (e.g. the "Features to be tested / Features not to be tested" layout from the teacher's template, used in row 4). It was not pasted into the submitted PA4; each section was written by its owner. |
| Values not from PA1–PA3 | The draft introduced test accounts `@bbh.test`, a test public holiday 04/11/2026, P1–P3 defect priorities and the PM acting as court owner in acceptance tests. These were marked as team decisions, not facts. |
| Evidence | Draft file (kept locally); reviews on #150 and #157 |

### Row 4 – Reviews of Tú's §2.1 and Khang's §2.8 (29/11 – 01/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai) |
| WBS task | Review of 4.1.1.1 (§2.1 Objectives and Scope, owner Tú) and 4.1.1.8 (§2.8 Schedule, Responsibilities and Tools, owner Khang) |
| What I asked | Check each section against our submitted PA1, PA2, PA3 and the PA4 template; write an English review comment in my own style to post on GitHub. |
| What the AI found – §2.1 | Headings not as in the template ("features to be tested / not to be tested", with reasons); BR-09 in scope although it only applies to Pending payment (F08); pricing boundaries (17:00, 21:00, weekends, holidays) missing; accessibility checks from PA3 §6.3 missing. Second round: "PA4 build" (PA4 has no build) and a forward reference to the traceability matrix. |
| What the AI found – §2.8 | TBC cells; no "Changes from PA1"; AI usage log and member contribution missing from the plan; environment set-up not matching PA1 §4.4; two PA5 targets from PA1 §4.1 missing (≥ 70 % coverage, 2 use cases × 2 scenarios automated); nobody listed for integration testing. |
| What I changed | – Gave the real deadlines: PA4 Wed 09/12, PA5 Wed 23/12, schedule slipped from PA2.<br>– Told it that coding starts only after 09/12 → its milestone "all Must-have done 14/12" was moved to Fri 18/12, test closure Mon 21/12.<br>– Decided myself on the two "proposed" points in §2.8 (UI checks by the Designer; the person who ran a failed test re-tests it).<br>– Did not ask members to rewrite: only the listed fixes. |
| Result | Both owners fixed their sections themselves (the fixes are in the final §2.1 and §2.8); §2.8 was approved on 01/12. The late start of PA5 is recorded as TR-01 in §2.9 Test Risks. |
| Evidence | Review comments on #150 and #157 |

### Row 5 – Assess Tú's review of §2.4 Test Design Techniques (02/12/2026)

| Item | Detail |
|---|---|
| Tool | Claude (claude.ai, Google Docs connector – read only) |
| WBS task | 4.1.1.4 – §2.4 Test Design Techniques (my part), review by Tú |
| What I asked | Check whether each point in Tú's review is right, and propose text I can paste. I told it to only read the Google Doc and not edit it. |
| What the AI found | Tú was right on F01 (no email length limit in PA2, so EP not BVA for email, matching §3.1 EP-02), F06 (price lists FR-22, holidays FR-23, policy settings FR-25 missing) and F07 (state transitions needed invalid cases and walk-in starting as Checked-in). For F03, it kept BR-25/BR-26 instead of FR-31, which belongs to F07. Extra points: F05 did not cover FR-15; NFR-13 has a threshold only for statement coverage. |
| What I rejected | Tú's version referred forward to DT-1…DT-5 and "Section 3.1/3.2". §2.4 comes before §3, so I kept the techniques described by business rule and let §3 and the test case list point back to them. |
| Final text | The revised F01, F03, F05, F06 and F07 bullets are now in §2.4; F02, F04 and the unit-test line are unchanged. |
| How I verified | Compared with PA2 (BR-25 – BR-27, BR-36 – BR-38, FR-15, FR-21 – FR-25), PA3, and §3.1 / §3.2 of this document. |
| Evidence | Review thread on #153; PA4 §2.4 |

---

## 3. Link to other PAs

- **From PA1:** PA1 §4.1 and §4.4 (test targets, phase gates, schedule) were the baseline for §2.6 and §2.8. The deadline changes are stated in §2.8 "Changes from PA1": PA4 09/12 (PA1: 25/11), PA5 23/12 (PA1: 09/12).
- **From PA2:** FR, BR, NFR and AC of the 11/11 baseline are the test basis. Every review in rows 4 – 5 was checked against PA2, and no requirement was changed in PA4.
- **From PA3:** the data design (§5), accessibility checklist (§6.3) and the even hourly rate refinement (§8) are used in §2.1, §3.1 and the test cases.
- **To PA5:** the test plan (§2), test cases (§4) and traceability (§5) are the input for test execution in PA5. AI use in PA5 will be logged in the same format.

## 4. What changed from the PA3 AI usage log

- **More planning, less drafting.** In PA3 I used AI to redraw the ERD and rewrite §5 myself. In PA4 I wrote my parts (§2.4, §2.6, §3.2) and used AI mostly for planning on the board and for checking reviews.
- **The tool now works on GitHub directly** (creating and editing issues). This needed a new check: compare the board with my plan after every change, because the tool changed things I did not ask for (row 2).
- **Reviews in both directions.** In PA3 I only used AI to review others. In PA4 I also used it to judge a review of my own section (row 5), and kept the points I disagreed with.

## 5. Lessons for PA5

- Give the tool the exact plan and tell it **not to rename, regroup or add tasks**. Most of the corrections in row 2 came from it "improving" the plan.
- Give it the **real dates and constraints first** (e.g. coding starts after 09/12). Without them it filled in its own schedule (row 4).
- Ask for **read-only** access when it only needs to check a document (row 5), and apply changes myself.
