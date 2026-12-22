# NHẬT KÝ SỬ DỤNG AI (AI USAGE LOG) - PA5

- **Thành viên thực hiện:** Trần Duy Khang (Designer)
- **Nhiệm vụ liên quan:** báo cáo PA5 §3 Testing, §4 Deployment, §6 Project Presentation; test tự động UC-02 và UC-06 (#211); code của các PR #237, #245, #248, #251
- **Dự án:** BadminBookingHub (PA5 - 08 - Nhập môn Công nghệ Phần mềm)
- **Công cụ AI:** Claude Code (Anthropic)
- **Thời gian:** các PR code mở ngày 16/12/2026; báo cáo từ 17/12 đến 22/12/2026
- **Ghi chú:** các file kết quả `PA5/…` và `Review/…` nằm trên máy cá nhân, không có trong repo.

---

## TÓM TẮT (giống bảng AI Usage Log ở §7 của PA5)

| # | Member | Tool | Task / purpose | How the output was verified and changed |
|---|---|---|---|---|
| 1 | Trần Duy Khang | Claude Code | Drafted §3 Testing and §4 Deployment from the PA5 template, PA4 and the repository, and compared them with §2 and §5. | Test numbers were read from the CI log of v1.0.0 and run again on a local machine. I placed the figures, watched the demo video and decided how the defects and the coverage are shown. |
| 2 |  |  | Wrote and ran Playwright scripts for the 24 test cases, the NFR checks and UC-02/UC-06 (#211, PR #271). | 22 of 24 test cases passed. I decided to accept the four defects found (N1–N4) for this release. The PM reviewed PR #271 and CI passed before the merge. |
| 3 |  |  | Built the 18 slides of §6 with speaker notes from the report. | I approved the outline and the design plan first, then asked for changes after viewing the slides. A wrong sentence on slide 4 was corrected against the GitHub data. |
| 4 |  |  | Checked the whole PA5 document for errors and contradictions, then updated §3.1 and §3.5. | Each point was compared with the repository, PA2 and PA4. Points in §2 and §5 were listed for their owner and not changed. |
| 5 |  |  | Helped write the code and tests of my four pull requests: court catalogue (#237), calendar and booking screens (#245), court and price admin screens (#248), landing page (#251). | Lint, type check and tests passed in CI. Another member reviewed and approved each PR. |

---

## VIỆC 1 (17/12 đến 22/12/2026): Soạn §3 Testing và §4 Deployment

- **Mục đích:** có nội dung đúng số liệu thật cho hai mục Khang phụ trách.
- **Kết quả đạt được:** soạn nháp từ mẫu PA5, PA4 và repo, đối chiếu với §2 và §5, rồi đưa lên Google Doc. Thử các bước cài đặt và hướng dẫn sử dụng trên bản clone mới của `v1.0.0`.
- **Kiểm tra và chỉnh sửa:** số test và coverage lấy từ log CI, chạy lại trên máy cá nhân cho cùng kết quả. Khang chèn hình, xem video demo, yêu cầu tách hình lỗi N1 đến N4 và trình bày coverage bằng Excel.
- **File kết quả:** Google Doc "T08 - PA5" §3, §4; `PA5/PA5-3.4-coverage.xlsx`.

---

## VIỆC 2 (21/12 và 22/12/2026): Viết và chạy test trên trình duyệt

- **Mục đích:** có kết quả thật cho 24 test case và test tự động cho UC-02, UC-06.
- **Kết quả đạt được:** AI viết script Playwright, chạy bản `v1.0.0` trên máy cá nhân với Chromium, Firefox và WebKit: 22 đạt, 2 lỗi; tìm ra 4 lỗi sản phẩm N1 đến N4; đo NFR-03, 07, 08, 10 và 12. NFR-01, 02 và 11 chưa đo.
- **Kiểm tra và chỉnh sửa:** Khang quyết định chấp nhận N1 đến N4 trong bản này, AI soạn lý do. Bộ test UC-02, UC-06 đạt 12/12, được Hiếu duyệt và merge.
- **File kết quả:** `e2e/` (PR #271); `PA5/test-21-12/`.

---

## VIỆC 3 (22/12/2026): Dựng slide §6

- **Mục đích:** có slide thuyết trình tiếng Anh cho 15 phút.
- **Kết quả đạt được:** 18 slide PowerPoint có ghi chú lời nói, số liệu lấy từ báo cáo.
- **Kiểm tra và chỉnh sửa:** Khang duyệt dàn ý và hướng thiết kế trước khi dựng, sau đó yêu cầu in đậm tiêu đề, đổi thanh thời gian thành thanh tiến độ, thêm thành viên và giảng viên vào slide 1. Một câu sai của AI ở slide 4 (về việc merge PR) được sửa theo dữ liệu GitHub.
- **File kết quả:** `PA5/slide/BBH-PA5-presentation.pptx` (link trong §6 của báo cáo).

---

## VIỆC 4 (22/12/2026): Kiểm toàn bộ báo cáo PA5

- **Mục đích:** tìm chỗ sai và mâu thuẫn trước khi nộp.
- **Kết quả đạt được:** cập nhật §3.1 và §3.5 sau khi PR #271 được merge; lập bảng các điểm cần sửa ở §2 và §5 kèm bằng chứng.
- **Kiểm tra và chỉnh sửa:** từng điểm được đối chiếu với repo, PA2 và PA4. Phần của người khác chỉ đề xuất, không tự sửa.
- **File kết quả:** Google Doc "T08 - PA5" §3; `Review/PA5-review-toan-bo-22-12.md`.

---

## VIỆC 5 (PR mở ngày 16/12/2026): Hỗ trợ viết code

- **Mục đích:** làm các phần code được giao theo micro-spec của nhóm.
- **Kết quả đạt được:** Claude Code hỗ trợ viết code và test cho danh mục sân ở API (#237), màn hình lịch trống và đặt sân (#245), màn hình Admin quản lý sân và giá (#248), trang landing (#251).
- **Kiểm tra và chỉnh sửa:** lint, kiểm tra kiểu và test đều đạt trên CI. Phúc duyệt #237, #248 và #251, Tú duyệt #245.
- **File kết quả:** các PR #237, #245, #248, #251.
