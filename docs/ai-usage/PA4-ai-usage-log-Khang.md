# NHẬT KÝ SỬ DỤNG AI (AI USAGE LOG) - PA4

- **Thành viên thực hiện:** Trần Duy Khang (Designer)
- **Nhiệm vụ liên quan:** viết Test Plan §2.3 Test Types (#152), §2.8 Schedule, Responsibilities and Tools (#157), §2.9 Test Risks (#158)
- **Dự án:** BadminBookingHub (PA4 - 08 - Nhập môn Công nghệ Phần mềm)
- **Công cụ AI:** Claude (Anthropic)
- **Thời gian:** bắt đầu 29/11/2026
- **Ghi chú:** các đường dẫn `Claude outputs/…` trong file này nằm trên máy cá nhân, không có trong repo.

---

## TÓM TẮT (dùng cho bảng AI Usage Log trong PA4)

| # | Member | Tool | Task / purpose |
|---|---|---|---|
| 1 | Khang | Claude (Google Drive connector, GitHub CLI) | Drafted Test Plan §2.3 Test Types, §2.8 Schedule, Responsibilities and Tools and §2.9 Test Risks as a separate Word file, based on PA1–PA3, the PA4 template, the PA4 issues, the Week 8 status report and lecture slide 08 |
| 2 | Khang | Claude (Google Drive and Google Docs connectors, read-only; GitHub CLI) | Peer review of Test Plan §2.2 Test Levels (not written yet, so only a review checklist was prepared) and §3.1 Equivalence Partitions and Boundary Values, checked against PA1–PA3, §2.1/§2.3 and lecture slide 08, with boundary values recomputed by script |
| 3 | Khang | Claude (GitHub CLI, Google Drive connector, read-only) | Checked the PM's review comments on Test Plan §2.8 (issue #157) against the PA4 document and PA1 |
| 4 | Khang | Claude | Revised Test Plan §2.8 Schedule, Responsibilities and Tools according to the PM's review (issue #157) as a separate Word file |
| 5 | Khang | Claude (GitHub CLI, Google Drive connector, read-only) | Re-checked each of the PM's review comments on Test Plan §2.8 (issue #157) against the revised Word draft, PA1 and the repository, and filled the two remaining reviewer cells (§4, §5) as "All members", pending PM confirmation |
| 6 | Khang | Claude (Google Docs connector, read-only; GitHub CLI) | Peer review of Test Plan §2.2 Test Levels against PA1–PA3, §2.3, §2.5, §2.8 and lecture slide 08 |
| 7 | Khang | Claude (Google Docs connector, read-only; GitHub CLI) | Second peer review of the revised §3.1 Equivalence Partitions and Boundary Values, with prices and weekdays recomputed by script |
| 8 | Khang | Claude (GitHub CLI, Google Drive connector, read-only) | Revised Test Plan §2.3 Test Types according to the Developer's peer review (issue #152), after checking each comment against PA2, PA3 and §2.1/§2.2/§2.6, as a separate Word file |
| 9 | Khang | Claude (GitHub CLI, Google Drive connector, read-only) | Checked the PM's second review of Test Plan §2.8 (issue #157, 01/12) against the PA4 document and applied the four requested date edits in a new Word draft |
| 10 | Khang | Claude (Google Docs connector, read-only; GitHub CLI) | Third check of §3.1 after the BA revised it (issue #159, 02/12): re-read the doc, compared against the 13 review points, recomputed prices and weekdays |
| 11 | Khang | Claude (Google Docs connector, read-only; GitHub CLI) | Re-reviewed the revised Test Plan §2.2 Test Levels together with §2.5 Test Environment and Test Data (issue #151), checking them against PA2, PA3, §2.1, §2.3 and §3.1 |
| 11 | Khang | Claude (Google Drive connector, read-only; GitHub CLI) | Consistency check of Test Plan §2.9 Test Risks against §2.1–2.8, §3, PA1–PA3 and issues #150–#160; drafted a revised §2.9 as a separate Word file |
| 12 | Khang | Claude (Google Drive and Google Docs connectors, read-only; GitHub CLI) | Drafted Test Case Specifications of F02 (Resource catalog) and F06 (Court management) for PA4 §4.2 (issue #165) as a separate Word file, from the PA4 test plan and test design (§2, §3), PA2 requirements, acceptance criteria and use cases, and PA3 data design; listed the conflicts and open points between the documents |
| 13 | Khang | Claude (Google Drive connector, read-only; GitHub CLI) | Drafted Section 4.1 List of Test Cases (issue #163, handed over to Khang) for F01 – F07 and the NFR tests: 72 test cases, built from PA2 acceptance criteria, Sections 2.3 – 2.5, 3.1, 3.2 and the F02/F06 specifications, as a separate Word file |
| 14 | Khang | Claude (Google Drive connector, read-only; GitHub CLI) | Peer review of Test Plan §2.6 Entry and Exit Criteria (issue #155) and §2.7 Defect Management (issue #156) against §2.1–§2.9, §4.1, PA1 phase gates, the repository workflow and slide 08; produced two review tables with findings for the owners and for Khang's own sections. |
| 15 | Khang | Claude (Google Drive connector, read-only; GitHub CLI) | Reviewed Section 4.2 (F03 pricing/cancellation, F04, F07) and Section 5 traceability against Section 4.1 and the PA2 acceptance criteria |
| 16 | Khang | Claude (Google Drive connector, read-only) | Revised the specifications TC-F03-06, TC-F03-09, TC-F05-06 and Section 5 traceability after the review, as a separate Word file |
| 17 | Khang | Claude (Google Drive and Google Docs connectors) | Reviewed the F04 and F07 test case specifications against the PA2 acceptance criteria, re-checked Section 5 traceability, then applied the agreed corrections in the Google Doc |
| 18 | Khang | Claude (Google Docs connector) | Checked the whole PA4 document and unified fonts, sizes and paragraph spacing; aligned test case titles and references between Sections 4.1 and 4.2 |

---

## PHIÊN 1 (29/11/2026): Soạn Test Plan §2.3, §2.8, §2.9
- Mục đích: có bản nháp ba mục Khang phụ trách, đúng template PA4 và nhất quán với PA1, PA2, PA3.
- Kết quả: §2.3 (4 loại test theo slide 08, bảng 16 NFR và accessibility), §2.8 (lịch PA4 theo issue, lịch test PA5 theo PA1, phân công, công cụ), §2.9 (9 rủi ro kiểm thử); danh sách mâu thuẫn giữa các tài liệu để đưa vào họp nhóm. Hai điểm trong §2.8 được ghi là đề xuất (proposed). Không sửa Google Doc.
- **File kết quả:** `Claude outputs/PA4-2.3-2.8-2.9-test-plan.docx`

---

## PHIÊN 2 (29/11/2026): Review chéo §2.2 (#151) và §3.1 (#159)
- Mục đích: review hai mục Khang là reviewer trên doc "T08 - PA4" (chỉ đọc).
- Kết quả: §2.2 còn là template nên chưa review, chỉ lập checklist; §3.1 đề xuất "Approve with changes" (14 điểm, trong đó ví dụ biên sai ở lead time, quota, giờ mở cửa; thiếu No-show, khung giá, trùng lịch). Chưa comment lên GitHub.
- **File kết quả:** `Review/PA4-review-2.2-test-levels.md`, `Review/PA4-review-3.1-equivalence-boundary.md`

---

## PHIÊN 3 (30/11/2026): Kiểm tra review của Hiếu cho §2.8 (#157)
- Mục đích: đối chiếu 10 góp ý của PM với doc PA4 và PA1 trước khi sửa.
- Kết quả: các góp ý đều có cơ sở; còn thiếu tên reviewer cho §4, §5 và hạn nộp mới (09/12, 23/12) chưa kiểm chứng được ngoài comment. Chưa sửa gì trên doc.
- **File kết quả:** không có (báo cáo trong phiên).

---

## PHIÊN 4 (30/11/2026): Soạn bản sửa §2.8 theo review của Hiếu
- Mục đích: sửa §2.8 theo góp ý ở issue #157.
- Kết quả: bản 2.8 mới có lịch §4, §5, AI log và contribution, ghi chú Changes from PA1, lịch PA5 theo hạn 23/12, hai mục tiêu PA5 của PA1, integration testing. Reviewer §4, §5 còn TBC; hai điểm "proposed" giữ nguyên chờ nhóm xác nhận. Không sửa Google Doc.
- **File kết quả:** `Claude outputs/PA4-2.8-test-plan-v2.docx`

---

## PHIÊN 5 (01/12/2026): Rà lại comment của Hiếu và bản §2.8 v3
- Mục đích: kiểm tra từng góp ý ở issue #157 đã được xử lý trong v2 chưa, sửa phần còn thiếu.
- Kết quả: góp ý 2–9 đã có trong v2; góp ý 1 còn hai ô reviewer TBC (§4, §5), v3 ghi "All members" (cách hiểu "final review on Tue 08/12", chờ Hiếu xác nhận); góp ý 10 chờ nhóm xác nhận hai điểm "proposed". Doc PA4 chưa có comment nào và mục 2.8 trên doc chưa cập nhật theo review. Không sửa Google Doc, không comment lên GitHub.
- **File kết quả:** `Claude outputs/PA4-2.8-test-plan-v3.docx`

---

## PHIÊN 6 (01/12/2026): Review §2.2 Test Levels (#151)
- Mục đích: review lại §2.2 sau khi Phúc đã viết (chỉ đọc doc "T08 - PA4").
- Kết quả: đề xuất "Approve with changes" (7 điểm; chính: tự động hóa Playwright cho mọi AC lệch PA1, nơi chạy test concurrency mâu thuẫn §2.5) và 3 điểm phía mục của Khang. Chưa comment lên GitHub.
- **File kết quả:** `Review/PA4-review-2.2-test-levels.md`

---

## PHIÊN 7 (01/12/2026): Review lại §3.1 (#159)
- Mục đích: review bản §3.1 mới của Tú (chỉ đọc doc "T08 - PA4").
- Kết quả: "Approve with changes" (13 điểm); đã bổ sung trùng lịch, No-show, khung giá; ba ví dụ biên sai (lead time, quota, giờ mở cửa) chưa sửa. Chưa comment lên GitHub.
- **File kết quả:** `Review/PA4-review-3.1-equivalence-boundary.md` (thay bản ngày 29/11)

---

## PHIÊN 8 (01/12/2026): Sửa §2.3 theo review của Phúc (#152)
- Mục đích: xử lý 8 góp ý ở issue #152, đối chiếu với PA2 (NFR), PA3 (§6.1, §6.3) và §2.1, §2.2, §2.6 trên doc PA4.
- Kết quả: bản §2.3 v2 (bỏ email khỏi NFR-10 trừ khi bật F10; thêm cột Level; Should/Could ghi ngoài phạm vi; giải thích 5 dòng và NFR-13; tách đoạn smoke test; bổ sung phạm vi kiểm tra accessibility theo PA3 §6.3). Mã UC/SCR đã khớp PA2/PA3. Phân công axe-core/NVDA chỉ ghi là đề xuất, chờ trao đổi với Trọng. Không sửa Google Doc, không comment lên GitHub.
- **File kết quả:** `Claude outputs/PA4-2.3-test-plan-v2.docx`

---

## PHIÊN 9 (01/12/2026): Xử lý review lần 2 của Hiếu cho §2.8
- Mục đích: kiểm tra comment mới ở issue #157 (4 sửa đổi theo việc code bắt đầu sau khi nộp PA4) và đối chiếu với doc PA4.
- Kết quả: doc đã có sửa đổi 1 (§4 hạn 05/12); v4 áp dụng cả 4 sửa đổi và bỏ "(proposed)" / "Proposed rule" cho khớp doc. Phát hiện TR-01 (§2.9) chưa khớp ngày bắt đầu code. Không sửa Google Doc, không comment lên GitHub.
- **File kết quả:** `Claude outputs/PA4-2.8-test-plan-v4.docx`

---

## PHIÊN 10 (02/12/2026): Kiểm tra §3.1 sau khi Tú sửa theo review
- Mục đích: xem §3.1 đã xử lý 13 điểm review chưa và task #159 có thể Done chưa.
- Kết quả: đọc lại doc PA4 (chỉ đọc), tính lại giá và thứ-ngày bằng chương trình; 13/13 điểm đã xử lý, còn 2 lỗi nhỏ về chữ. Không sửa Google Doc, không comment GitHub.
- **File kết quả:** `Review/PA4-review-3.1-equivalence-boundary.md`

---

## PHIÊN 11 (02/12/2026): Kiểm tra nhất quán §2.9 Test Risks
- Mục đích: xem §2.9 có mâu thuẫn với các mục còn lại, PA1–PA3 và lịch không.
- Kết quả: đọc doc PA4 (chỉ đọc) và bản local §2.3 v2, §2.8 v4; đối chiếu TR-01…TR-09 với §2.1–2.8, §3, PA1–PA3, issue #150–#160; tính lại thứ-ngày bằng chương trình. Phát hiện 1 điểm Medium (TR-01 lỗi thời so với §2.8) và 6 điểm Low; kết luận Approve with changes. Không sửa Google Doc, không comment GitHub.
- **File kết quả:** `Review/PA4-2.9-consistency-check.md`, `Claude outputs/PA4-2.9-test-plan-v2.docx`

---

## PHIÊN 11 (02/12/2026): Review lại §2.2 kèm §2.5 của Phúc
- Mục đích: kiểm tra Phúc đã sửa §2.2 theo review chưa, và đối chiếu §2.5 với §2.1, §2.3, §3.1, PA2, PA3.
- Kết quả: §2.2 xử lý đủ 7/7 điểm (Approve); §2.5 có 1 điểm trung bình về quota của bộ 20 tài khoản load/concurrency; phát hiện §2.3 của Khang còn xếp NFR-12 ở Integration (K1). Không sửa Google Doc, không comment GitHub.
- **File kết quả:** `Review/PA4-review-2.2-test-levels.md`

---

## PHIÊN 12 (06/12/2026): Soạn §4.2 Test Case Specifications cho F02 và F06 (#165)
- Mục đích: viết đặc tả test case của F02 (danh mục sân) và F06 (quản lý sân, Admin) cho PA4 §4.2, Reviewer Phúc; phải khớp §2.2, §2.3, §2.5, §3.1, §3.2 và PA2/PA3.
- Kết quả: đọc doc PA4 (chỉ đọc), PA2 (FR-05, FR-19–25, UC-04, UC-17–23, AC-02.x, AC-06.x, BR), PA3 (bảng dữ liệu, SCR-10) và issue #163–#169; viết 10 spec (TC-F02-01/02, TC-F06-01–08) và bảng 8 test case đề xuất cho §4.1; kiểm tra thứ-ngày (02/11/2026 T2, 09/11 T2, 12/11 T5, 13/11 T6, 16/11 T2, 17/11 T3) và giá (90.000, 150.000, 120.000, 80.000) bằng chương trình. Phát hiện 14 điểm lệch/chưa chốt giữa PA2, PA3 và §2.5 (đơn vị chính sách, giới hạn thông tin sân, UC-20 số chẵn, seed staff01, reset dữ liệu, NFR-08 với màn Admin…). Không sửa Google Doc, không comment GitHub, không commit.
- **File kết quả:** `Claude outputs/PA4-4.2-F02-F06-test-case-specs.docx`, `Claude outputs/PA4-4.2-F02-F06-open-points.md`

## PHIÊN 13 (06/12/2026): Soạn §4.1 List of Test Cases cho F01 – F07 (#163)
- Mục đích: #163 được bàn giao cho Khang; §4.1 trên doc PA4 còn trống và các §4.2 của Phúc, Tú, Hiếu, Trọng chưa có, nên lập danh sách từ PA2 (FR, UC, AC), §2.1, §2.3, §2.4, §2.5, §3.1 (EP-01 – EP-29), §3.2 (DT-1 – DT-5) và các spec F02/F06 của Khang.
- Kết quả: bảng 72 dòng (F01 10, F02 4, F03 10, F04 4, F05 8, F06 14, F07 11, NFR 11). Script đối chiếu: ID không trùng; đủ FR-01 – FR-31 (trừ FR-04 Should); đủ 67 mã AC-01.x – AC-07.x của PA2; đủ NFR-01 – NFR-16; 18 dòng F02/F06 khớp file spec. ID của F01, F03, F04, F05, F07 là đề xuất, các owner có thể đánh lại.
- **File kết quả:** `Claude outputs/PA4-4.1-list-of-test-cases.docx`

## PHIÊN 14 (06/12/2026): Review §2.6 Entry/Exit (#155) và §2.7 Defect Management (#156)
- Mục đích: Khang là reviewer chéo hai mục của Hiếu và Trọng; kiểm tra khớp với §2.1–§2.9, §4.1, PA1 (gate PA5), workflow.md và slide 08.
- Kết quả: cả hai **Approve with changes**. §2.6: 4 điểm cao (định nghĩa "Must-have TC" lệch Priority của §4.1, mẫu số pass rate, Exit không tính priority P1/P2 của §2.7, smoke test lệch §2.3) + 4 trung bình + 2 thấp. §2.7: 3 điểm cao (`Closes #n` tự đóng issue trước retest, thiếu hạn sửa/triage, P2 lệch Exit) + 4 trung bình + 3 thấp. Ghi riêng điểm thuộc mục của Khang (§2.3 smoke test, §2.8-B, §2.9). Không sửa Google Doc, không comment GitHub. Slide 08 đọc qua Drive (không có nội dung severity/lifecycle).
- **File kết quả:** `Review/PA4-review-2.6-entry-exit-criteria.md`, `Review/PA4-review-2.7-defect-management.md`

## PHIÊN 15 (08/12/2026): Review §4.2 (#167, #168) và §5 (#169), đối chiếu §4.1
**Mục đích:** tìm lỗi và mâu thuẫn giữa spec, danh sách test case và ma trận truy vết.

### KẾT QUẢ ĐẠT ĐƯỢC
- Chỉ đọc doc, đọc lại sau khi Hiếu chỉnh; so mã bằng script, đối chiếu giá trị với PA2 bản PDF trên máy (14/11).
- #167 và #169: Approve with changes; #168: chưa có spec F04/F07 để review. Đã đăng comment lên #167, #168, #169 theo yêu cầu của Khang.
- **File kết quả:** `Review/PA4-review-4.2-F03-F04-F07-and-5.md`

## PHIÊN 16 (08/12/2026): Soạn bản sửa #167 và #169 theo review
**Mục đích:** sửa các điểm đã nêu ở phiên 15 sau khi Khang nhận #167, #169.

### KẾT QUẢ ĐẠT ĐƯỢC
- Sửa TC-F03-06, TC-F03-09, TC-F05-06 và §5 (dòng FR-18, đoạn mở đầu khôi phục từ bản trước); đọc lại file bằng script, chưa mở bằng Word.
- Khang tự dán lên Google Doc; đọc lại để kiểm tra: 3 spec và dòng FR-18 (§4.1, §5) khớp, đoạn mở đầu §5 chưa được dán.
- **File kết quả:** `Claude outputs/PA4-4.2-F03-pricing-cancellation-and-5.docx`

## PHIÊN 17 (08/12/2026): Review spec F04, F07 (#168) và kiểm tra lại §5
**Mục đích:** kiểm tra 15 spec mới thêm và xem §5 có cần cập nhật không.

### KẾT QUẢ ĐẠT ĐƯỢC
- Approve with changes (7 điểm); §5 không cần cập nhật, đoạn mở đầu đã có. Chưa comment thêm.
- Sau đó, theo yêu cầu của Khang, sửa trực tiếp Google Doc: spec F04/F07 và 3 dòng §4.1 theo các đề xuất (không thêm mã BR/SCR); đọc lại và so trước/sau.
- **File kết quả:** `Review/PA4-review-4.2-F04-F07-specs.md`

## PHIÊN 18 (08/12/2026): Rà bố cục, font và đồng bộ §4.1 ↔ §4.2 trên Google Doc PA4
**Mục đích:** thống nhất trình bày và sửa chỗ lệch trước khi nộp (theo yêu cầu của Khang).

### KẾT QUẢ ĐẠT ĐƯỢC
- Đổi font/cỡ chữ/giãn đoạn ở §2.1, §2.7, §3.1, bảng AI Usage Log; chuyển 5 heading rỗng thành văn bản thường; đồng bộ tiêu đề/mã ở TC-F03-03, 03-07, 03-08, 05-01, 05-04, 05-05.
- Kiểm tra qua cấu trúc doc (chưa xem bản render); mục lục cần Khang cập nhật bằng tay.
- **File kết quả:** Google Doc "T08 - PA4".

---

## CÁCH KIỂM CHỨNG OUTPUT CỦA AI
- AI đã đối chiếu: ngày-thứ (tính bằng chương trình), lịch và reviewer với issue GitHub #150–#160, NFR-01 – NFR-16 với PA2, xem lại file bằng cách xuất qua Word.
- Khang cần rà và ghi lại ở đây những gì mình đã kiểm tra hoặc sửa trước khi dán vào doc nhóm.
