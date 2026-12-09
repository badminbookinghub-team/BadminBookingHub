# NHẬT KÝ SỬ DỤNG AI (AI USAGE LOG) - PA4

- **Thành viên thực hiện:** Nguyễn Đại Phúc (Developer)
- **Nhiệm vụ liên quan:** soạn bản PA4 đầy đủ từ PA1 – PA3 (Test Plan, Test Design, Test Cases, Traceability); review §2.3 Test Types của Khang (#152); viết 10 Test Case Specification cho F01 (§4.2.1 – §4.2.10)
- **Dự án:** BadminBookingHub (PA4 - 08 - Nhập môn Công nghệ Phần mềm)
- **Công cụ AI:** Claude Code (Anthropic), kết nối Google Drive / Google Docs (đọc, ghi) và GitHub CLI
- **Thời gian:** 30/11/2026 – 07/12/2026

---

## TÓM TẮT (dùng cho bảng AI Usage Log trong PA4)

| # | Member | Tool | Task / purpose | How the output was verified and changed |
|---|---|---|---|---|
| 1 | Phuc | Claude Code (Google Drive and Google Docs connectors) | Read PA1, PA2, PA3 and the PA4 template, then drafted a complete PA4 as a new Google Doc with the same fonts and format as the original: Member Contribution, §2.2 Test Levels, §2.4 – §2.7, §3.2 decision tables and state transition table, §4 test case list and specifications, §5 traceability | Checked the traceability with a script (no FR, NFR or BR left without a test case) and exported a PDF to look at the layout. I have not yet opened the imported Google Doc to compare its format with the original. Open points for the team: Contribution (20% each is a placeholder), the table of contents is outdated, one extra copy on Drive to delete, and each decision-table rule violates only one condition because PA2 does not define messages for several violations at once. |
| 2 | Phuc | Claude Code (Google Docs connector, read-only; GitHub CLI) | Reviewed Khang's §2.3 Test Types against the NFR-01 – NFR-16 in PA2 and posted the review on issue #152, then rewrote it in my own voice | Compared each row of Table 2.3-B with NFR-01 – NFR-16 in PA2. The first comment sounded AI-generated, so I asked for it to be rewritten in my own voice; the points stayed the same. I chose issue #152 because no PR contains §2.3. |
| 3 | Phuc | Claude Code (Google Docs connector; GitHub CLI) | Wrote the 10 Test Case Specifications of F01 (TC-F01-01 – TC-F01-10, §4.2.1 – §4.2.10) in the team's PA4 Google Doc, consistent with PA1 – PA3 and the existing specifications | Re-read the doc after the edit: §4.2 has 20 headings in the right order and no empty cell. Checked that the format is the same as TC-F02-01. Renumbered the 10 existing specs to §4.2.11 – §4.2.20 without changing their content. Still to be confirmed by the team: the HTTP code of the 10th failed login (401 or 429), and the messages marked "(proposed)", which come from PA3 only. |

---

## PHIÊN 1 (30/11/2026): Soạn bản PA4 đầy đủ từ PA1 – PA3

### MỤC ĐÍCH
- Có một bản PA4 hoàn chỉnh để nhóm đối chiếu, nhất quán với PA1, PA2, PA3 và giữ nguyên font, format của file PA4 gốc.

### KẾT QUẢ ĐẠT ĐƯỢC
- AI đọc PA1, PA2, PA3 và file PA4 gốc, rồi tạo một Google Doc mới dựa trên bản gốc (giữ font, màu bảng, đầu trang, chân trang). Các phần nhóm đã viết (§2.1, §2.3, §2.8, §2.9, §3.1) được giữ nguyên.
- Phần AI viết thêm: Member Contribution, §2.2, §2.4 – §2.7, §3.2 (7 decision table và 1 bảng chuyển trạng thái booking), §4 (91 test case, đặc tả chi tiết 20 test case quan trọng nhất, lấy dữ liệu và thông báo lỗi từ AC của PA2), §5 truy vết FR-01 – FR-31 (trừ FR-04), NFR-01 – NFR-16 và accessibility.
- AI dùng script để xác nhận không còn yêu cầu nào chưa có test case, kể cả các quy tắc nghiệp vụ (BR).
- AI xuất PDF để xem bố cục, nhưng **chưa mở lại bản Google Docs sau khi import** để so với bản gốc.
- **Cần người kiểm tra / hạn chế:**
  - Contribution (%) để 20% mỗi người và link bằng chứng dùng Week 6 – 7, cần xác nhận với nhóm.
  - Mục lục là bản cũ, cần cập nhật trong Google Docs.
  - PA2 không quy định thông báo khi vi phạm nhiều quy tắc cùng lúc, nên mỗi rule trong decision table chỉ vi phạm một điều kiện (đã ghi rõ trong §3.2).
  - Trên Drive còn một bản sao thừa "PA4 - 08 (hoàn chỉnh)" từ lần thử đầu, cần xoá.
  - Bảng AI Usage Log AI chỉ điền 2 dòng cho phần việc của tôi; các thành viên khác tự khai báo.

---

## PHIÊN 2 (30/11/2026): Review §2.3 Test Types của Khang (#152)

### MỤC ĐÍCH
- Review §2.3 Test Types do Khang viết, đối chiếu với PA2.

### KẾT QUẢ ĐẠT ĐƯỢC
- AI đối chiếu từng dòng Table 2.3-B với NFR-01 – NFR-16 trong PA2: các ngưỡng đạt (p95 < 2 s / < 3 s, 20 VU, 5.000 bản ghi, bcrypt cost ≥ 10, 70% coverage) đều khớp.
- Góp ý gồm 3 điểm cần sửa (NFR-10 nhắc "emails" trong khi email ngoài phạm vi; cột "How it is applied" mâu thuẫn với Table 2.3-B; dòng Functional dùng "Only if implemented" trái với §2.1) và 5 điểm nên cải thiện (bảng có 5 dòng nhưng ghi "four types", NFR-13 xuất hiện hai nơi, smoke test, người thực hiện accessibility, mã UC/SCR chưa xác minh).
- Repo không có PR nào chứa §2.3, nên review được đăng lên issue #152 theo yêu cầu của tôi.
- **Tôi yêu cầu sửa:** bản đầu mang giọng văn do AI viết; tôi yêu cầu AI viết lại theo giọng Phúc nói với Khang. Nội dung góp ý giữ nguyên, chỉ đổi cách xưng hô và văn phong.

---

## PHIÊN 3 (02/12/2026): Yêu cầu review và sửa hai task đang được review (không có kết quả)

### MỤC ĐÍCH
- Nhờ AI xem bản PA4 hiện tại, sửa hai task đang được review trên GitHub và thông báo trên issue.

### KẾT QUẢ ĐẠT ĐƯỢC
- **Phiên này không tạo ra kết quả:** phiên kết thúc mà AI chưa trả lời, không có chỉnh sửa tài liệu và không có bình luận nào được đăng. Vì vậy phiên này không nằm trong bảng tóm tắt. Phần việc sửa theo review (nếu có) tôi làm hoặc yêu cầu lại ở phiên khác.

---

## PHIÊN 4 (07/12/2026): Viết 10 Test Case Specification cho F01

### MỤC ĐÍCH
- Viết đủ 10 Test Case Specification cho F01 (đăng ký, đăng nhập, phân quyền) trong PA4, nhất quán với PA1 – PA3.

### KẾT QUẢ ĐẠT ĐƯỢC
- AI thêm TC-F01-01 – TC-F01-10 vào mục §4.2.1 – §4.2.10 của Google Doc nhóm, theo đúng tiêu đề và priority trong Table 4.1-A. Mỗi spec là một bảng 11 hàng, định dạng giống TC-F02-01 (hàng đầu nền xanh chữ trắng, cỡ chữ 10 pt).
- Vì spec F01 nằm trước F02, 10 spec cũ của nhóm được đánh số lại thành §4.2.11 – §4.2.20; chỉ đổi số trên heading, nội dung giữ nguyên.
- Nội dung lấy từ PA2 (UC-01/02/03, AC-01.1 – AC-01.11, BR-32/33/36 – 38, NFR-04/06/16, thông báo tiếng Việt chép nguyên văn), PA3 (SCR-01/02/07, bảng `users`, `sessions`, `login_attempts`, bcrypt cost 12, session phía server theo ADR-003), PA4 (EP-01 – EP-07, tài khoản test ở Table 2.5-B, đồng hồ test Mon 02/11/2026 10:00).
- AI đọc lại doc sau khi sửa: §4.2 có 20 heading đúng thứ tự, không ô nào trống.
- **Cần nhóm xác nhận:**
  - Mã trả về của lần đăng nhập sai thứ 10 (TC-F01-09): NFR-04 không nói rõ 401 hay 429, spec ghi "to be confirmed".
  - Các thông báo ghi "(proposed)" (ví dụ "Vui lòng nhập email", "Email không đúng định dạng") là đề xuất từ PA3, PA2 chưa có AC.
  - Mục lục cần cập nhật; bảng Traceability (§5) và AI Usage Log chưa được sửa trong phiên này.

---

## CÁCH TÔI KIỂM CHỨNG VÀ SỬ DỤNG KẾT QUẢ CỦA AI

- Nội dung có nguồn (PA1, PA2, PA3, AC, BR, NFR) được đối chiếu lại; AI chạy script kiểm tra truy vết (phiên 1) và đọc lại tài liệu sau khi sửa (phiên 4).
- Chỗ AI tự suy ra hoặc PA2 chưa quy định (thông báo nhiều lỗi cùng lúc, mã 401/429, message "proposed", Contribution %) được đánh dấu để nhóm xác nhận, không coi là quyết định cuối.
- Review đăng lên GitHub được tôi chỉnh lại giọng văn trước khi giữ lại; các quyết định về phạm vi và nội dung test là của nhóm.
- Không đưa token, thông tin cá nhân hay bí mật vào repo, commit hay prompt.

## HẠN CHẾ VÀ ĐIỀU CẦN LƯU Ý

- Bản PA4 do AI soạn (phiên 1) chưa được mở lại trên Google Docs để so format với bản gốc, và còn một file thừa trên Drive.
- Phiên 02/12 không có kết quả nên không được tính vào log.
- Một số nội dung ở F01 (mã trả về khi khoá đăng nhập, message đề xuất) còn chờ nhóm xác nhận.
