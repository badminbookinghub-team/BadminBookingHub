# NHẬT KÝ SỬ DỤNG AI (AI USAGE LOG) - PA5

- **Thành viên thực hiện:** Nguyễn Đại Phúc (Developer)
- **Nhiệm vụ liên quan:** dựng khung monorepo, schema PostgreSQL 16, domain core, HTTP platform và CI GitHub Actions (#195, #196; PR #232, #233, #234); phát triển F01-BE xác thực & phân quyền (#197, PR #235) và F03-BE lịch trống, đặt sân online & hủy sân (#200, PR #239); triển khai Docker/NGINX/AWS EC2, Terraform bật/tắt trial, k6 load test và CLI `trial:config` (#212; PR #244, #247); hiện thực giao diện toàn hệ thống từ Penpot qua Penpot MCP (PR #252); tích hợp 22 nhánh vào `main` (#209), review 9 PR, hoàn thiện bộ tài liệu cấu trúc repository (#215; PR #253, #258, #262) và phát hành bản `v1.0.0` (#212, PR #264)
- **Dự án:** BadminBookingHub (PA5 - 08 - Nhập môn Công nghệ Phần mềm)
- **Công cụ AI:** Claude Code (Anthropic), kết nối Penpot MCP, Playwright và GitHub CLI
- **Thời gian:** 10/12/2026 – 17/12/2026

---

## TÓM TẮT (giống bảng AI Usage Log ở §7 của PA5)

| # | Member | Tool | Task / purpose | How the output was verified and changed |
|---|---|---|---|---|
| 1 | Nguyễn Đại Phúc | Claude Code | Distilled PA1–PA4 into micro-specs and built the monorepo scaffold, PostgreSQL 16 schema with the `btree_gist` no-overlap constraint, domain core, HTTP platform and GitHub Actions CI (#195, #196; PRs #232, #233, #234). | Checked every PA2/PA3 requirement against the blueprint and recorded ambiguities in `DECISIONS.md` before coding (including Node 22 LTS and TypeScript 6.0). ESLint boundary rules, 134 unit tests, 74 PostgreSQL integration tests and CI all passed; Hiếu and Khang reviewed and approved the PRs. |
| 2 |  |  | Helped write the code and tests for authentication and RBAC (#197, PR #235) and for the availability grid, online booking engine and player cancellation (#200, PR #239). | Concurrency tests against PostgreSQL 16 caught two issues that I had fixed: same-timestamp failed logins collapsing under the PA3 primary key (D-20) and a GiST exclusion deadlock under 20 simultaneous bookings, solved by locking the court row in `player → court` order (D-16). CI passed, and Tú and Hiếu approved the PRs. |
| 3 |  |  | Built the Docker/NGINX stack, GitHub OIDC-to-ECR/SSM deployment workflow, Terraform trial stacks, k6 load scripts and the `trial:config` CLI (#212; PRs #244, #247). | Checked workflows and scripts with `actionlint`, `shellcheck` and local TLS tests, then deployed to AWS EC2. Switched from `t3.medium` to Free-Tier `c7i-flex.large`, moved trial resources into on/off Terraform stacks after ECR was reset, verified `trial:config --dry-run` (35 steps, 0 left on re-run), and Hiếu approved both PRs. |
| 4 |  |  | Connected Penpot MCP to implement the Penpot UI frames across all screens and the landing page, including custom SVG icons, brand favicons and the Open Graph share card (PR #252). | Measured screens at 1440 px and 390 px with Playwright against the seeded dev stack and ran 82 web unit tests. After reviewing the live trial with the team, I had the auth forms centred, routed Staff/Admin slot selections to the front desk, restored the 520 px rounded-square landing photo without text overlap, and synced the Penpot frames. Khang approved PR #252. |
| 5 |  |  | Integrated 22 task branches into `main` (#209), helped check edge cases while reviewing teammates' PRs, drafted the repository documentation and templates (#215, PR #253), and prepared the `v1.0.0` release (#212, PR #264). | Resolved merge conflicts in dependency order, ran the full gate (333 API unit, 82 web unit and 192 integration tests; 98.38% statement and 92.05% branch coverage on `application/`) and tested register → book → check-in manually. After checking `git shortlog` and Dependabot CI, I fixed `.mailmap` (#258), held TypeScript at v6 (#262) and updated `CHANGELOG.md` (#264) before publishing `v1.0.0`. |

---

## VIỆC 1 (10/12 – 11/12/2026): Khung monorepo, schema PostgreSQL 16, domain core, HTTP platform và CI

### MỤC ĐÍCH
- Chuyển các tài liệu Waterfall PA1–PA4 thành bộ micro-spec có thể kiểm chứng, dựng nền tảng Clean Architecture cho toàn nhóm làm việc song song và thiết lập cổng kiểm tra CI tự động trên GitHub Actions (#195, #196).

### KẾT QUẢ ĐẠT ĐƯỢC
- Dùng script `docs/engineering/tools/docx2md.py` trích xuất bản sao Markdown chỉ đọc của PA1–PA4 vào `docs/engineering/source/`, lập `00-SYSTEM-BLUEPRINT.md`, `DECISIONS.md` (D-01 – D-19), `PROGRESS.md` và các micro-spec `01-db-schema.md`, `02-domain-core.md`, `03-platform.md`.
- Dựng monorepo npm workspaces (`@bbh/api` Express 5, `@bbh/web` React 19 + Vite), cấu hình ESLint khoá cứng Dependency Rule (`domain` không import tầng ngoài, `application` chỉ import `domain` và `ports`), Docker Compose cho PostgreSQL 16 dev + test (`tmpfs`).
- Viết migration runner dùng PostgreSQL advisory lock và `001_initial.sql` (đủ 9 bảng, các `CHECK` nghiệp vụ, ràng buộc chống đặt trùng `excl_bookings_no_overlap` với `btree_gist` theo khoảng nửa mở `[)`, 7 index).
- Viết tầng `domain/` (`Booking`, value objects, bảng thông báo tiếng Việt chuẩn theo PA2/PA3, 7 `DomainError`) và tầng `platform` (`PgUnitOfWork` qua `AsyncLocalStorage`, `BcryptPasswordHasher` cost ≥ 10 / mặc định 12, `ErrorMapper`, CSRF guard kiểm `Origin`/`Referer` + `Content-Type`).
- Thiết lập `.github/workflows/ci.yml` kiểm tra format, lint, typecheck, unit test kèm ngưỡng coverage ≥ 70% (NFR-13), integration test trên PostgreSQL 16 thật và build production.

### KIỂM TRA VÀ CHỈNH SỬA
- Dùng script kiểm tra truy vết để đảm bảo mọi mã `FR-01`–`42`, `NFR-01`–`16`, `BR-01`–`39`, `UC-01`–`30` đều được ánh xạ hoặc ghi rõ lý do hoãn (F08–F12 tắt theo quyết định phạm vi D-09, còn `FR-04` đưa vào phạm vi theo D-12).
- Ghi nhận và chốt trước các xung đột kỹ thuật: ghim `typescript@~6.0.3` vì `typescript-eslint` chưa hỗ trợ TypeScript 7 (D-17), dùng Node 22 LTS trên CI/Docker thay cho Node 20 đã EOL (D-11).
- Thử cố tình import ngược tầng để kiểm chứng ESLint báo lỗi; chạy xanh 134 unit test và 74 integration test trên PostgreSQL 16. Hiếu duyệt PR #232, #233; Khang duyệt PR #234.
- **Bằng chứng:** PR #232, #233, #234; Issue #195, #196.

---

## VIỆC 2 (12/12 – 14/12/2026): Xác thực & phân quyền (F01-BE) và Booking Engine (F03-BE)

### MỤC ĐÍCH
- Hoàn thiện hai cụm nghiệp vụ cốt lõi ở backend: đăng ký/đăng nhập/phiên & RBAC (#197) và lưới lịch trống, báo giá, đặt sân online chống trùng lịch, xem & hủy lịch đặt của người chơi (#200).

### KẾT QUẢ ĐẠT ĐƯỢC
- **F01-BE (`04-auth.md`, PR #235):** `UserAccount`, `Session` 24 giờ lưu trong PostgreSQL qua cookie `HttpOnly` (`bbh_sid`, ADR-003), khoá 15 phút sau 10 lần sai liên tiếp (NFR-04), middleware `requireAuth`/`requireRole` đọc lại vai trò mới nhất mỗi request (NFR-16, AC-06.9), và lệnh `db:seed` tạo tài khoản test PA4 (tự từ chối khi `NODE_ENV=production`).
- **F03-BE (`08-availability.md`, `09-booking.md`, `10-my-bookings.md`, PR #239):** `AvailabilityService` hợp nhất khung lưới 30 phút không lộ PII (NFR-15); `BookingService` kiểm chuỗi quy tắc UC-08, đối chiếu `expectedPriceVnd` (`409 PRICE_CHANGED`), khoá dòng người chơi để tuần tự hoá hạn mức và ánh xạ lỗi `23P01` thành `409 Khung giờ này không còn trống`; `BookingQueryService` và API hủy đặt sân theo hạn `M` (DT-2).

### KIỂM TRA VÀ CHỈNH SỬA
- **Lỗi phát hiện qua test đồng thời ở F01-BE:** khoá chính `(user_id, attempted_at)` trong thiết kế PA3 làm hai lần đăng nhập sai cùng một thời điểm gộp thành một dòng, đếm thiếu số lần thất bại. Đã sửa bằng cách khoá dòng tài khoản (`FOR UPDATE`) và lưu mốc thời gian `max(now, last + 1 µs)`, đồng thời chạy một lượt so khớp bcrypt giả cho email không tồn tại để chống dò tài khoản qua thời gian phản hồi (D-20).
- **Lỗi phát hiện qua test 20 người đặt đồng thời ở F03-BE (`S09-10`):** hai lệnh `INSERT` chồng lấp trên chỉ mục GiST chờ nhau và gây `40P01 deadlock detected` (HTTP 500). Đã sửa bằng cách khoá thêm dòng sân (`FOR UPDATE`) theo đúng thứ tự `player → court` trước khi chèn, vẫn giữ `excl_bookings_no_overlap` làm chốt chặn cuối ở tầng CSDL (D-16 addendum).
- Toàn bộ 26 + 51 unit test và 21 + 40 integration test của hai nhánh đều xanh trên CI. Tú duyệt PR #235, Hiếu duyệt PR #239.
- **Bằng chứng:** PR #235, #239; Issue #197, #200.

---

## VIỆC 3 (14/12 – 15/12/2026): Triển khai Docker/NGINX/AWS EC2, Terraform trial, k6 và CLI `trial:config`

### MỤC ĐÍCH
- Đóng gói hệ thống, dựng pipeline phát hành tự động không lưu khoá AWS trong repo, đưa môi trường dùng thử HTTPS lên tên miền công khai và nạp bộ dữ liệu chuẩn PA4 qua API (#212).

### KẾT QUẢ ĐẠT ĐƯỢC
- **Hạ tầng & CI/CD (`18-deployment.md`, PR #244):** Dockerfile đa tầng cho `api` và `web`, `deploy/docker-compose.prod.yml`, `deploy/nginx.conf` trên host (HTTP trang web → `301` sang HTTPS; HTTP `/api` trả `403` ngay tại NGINX theo NFR-05), script cập nhật DuckDNS (`https://badminbookinghub.duckdns.org`), Let's Encrypt Certbot, sao lưu `pg_dump` hằng đêm và `.github/workflows/deploy.yml` xác thực qua GitHub OIDC để đẩy image lên Amazon ECR và phát hành xuống EC2 bằng AWS Systems Manager. Viết bộ script k6 cùng seed 5.100 bản ghi quá khứ cho NFR-01, NFR-02, NFR-12 (`load/`).
- **CLI nạp dữ liệu trial (`21-trial-config.md`, PR #247):** công cụ `npm run trial:config` (`plan` / `--dry-run` và `apply` chỉ thêm mới qua Admin API) nạp 4 sân PA4, 26 tài khoản kiểm thử và các ngày lễ dương lịch năm 2027 mà không cần bật `db:seed` trên môi trường production.

### KIỂM TRA VÀ CHỈNH SỬA
- Kiểm tra tĩnh workflow và shell script bằng `actionlint`, `shellcheck` và chạy thử TLS tự ký cục bộ trước khi đưa lên AWS (`ap-southeast-1`).
- Khi triển khai thật lên tài khoản AWS Free plan: `t3.medium` trong PA3 bị từ chối nên tôi đổi sang `c7i-flex.large` (cùng 2 vCPU, 4 GiB RAM, thuộc diện Free Tier), điều chỉnh script cho Ubuntu 24.04 / NGINX 1.24 và bổ sung định dạng OIDC immutable subject của GitHub (D-34).
- Ngày 15/12 khi ECR của bản dùng thử bị mất, tôi yêu cầu chuyển toàn bộ hạ tầng AWS sang mã Terraform trong `deploy/terraform/` gồm 2 stack `base` (giữ cố định ECR, OIDC, IAM) và `trial` (bật/tắt EC2 + Elastic IP bằng `trial-up.sh` / `trial-down.sh`; khi tắt thì xoá biến `EC2_INSTANCE_ID` để CI tự bỏ qua bước deploy thay vì báo đỏ, D-37).
- Chạy `trial:config --dry-run` trên bản live liệt kê đúng 35 bước và 0 xung đột; sau khi áp dụng, chạy lại `--dry-run` còn 0 bước và kiểm tra đăng nhập, báo giá khung thường/cao điểm/cuối tuần trực tiếp trên trang dùng thử. Hiếu duyệt cả hai PR #244 và #247.
- **Bằng chứng:** PR #244, #247; Issue #212.

---

## VIỆC 4 (14/12 – 16/12/2026): Hiện thực giao diện từ Penpot qua Penpot MCP và sửa theo review nhóm

### MỤC ĐÍCH
- Chuyển toàn bộ màn hình ứng dụng và trang landing về đúng thiết kế trên file Penpot "UI/UX" của nhóm, đồng thời xử lý các bất cập thị giác phát hiện khi nhóm duyệt thử trên môi trường trial.

### KẾT QUẢ ĐẠT ĐƯỢC
- Kết nối Claude Code với Penpot MCP (`spec 22`, D-38 – D-43) để đọc thông số các frame trên Penpot và hiện thực bộ token màu thể thao, lưới trang trí 48 px, font JetBrains Mono, bộ icon SVG xuất từ đường nét thiết kế (`icon-paths.ts`), khung đăng nhập/đăng ký (`AuthFrame`), menu tài khoản trên trang landing khi đã đăng nhập, dải giờ cao điểm trên SCR-04 (`peakStart`/`peakEnd` từ `/booking-policy`), trạng thái skeleton/empty/403/404, cùng bộ `favicon.svg`/`.ico`, `apple-touch-icon.png` và ảnh chia sẻ Open Graph `share.jpg` (`1200×630`).

### KIỂM TRA VÀ CHỈNH SỬA
- Dùng Playwright chụp và đo toạ độ từng khối ở kích thước `1440 px`, `1280–1024 px` và `390 px` trên bản build thật kết nối CSDL dev (sai lệch trong phạm vi ≤ 2 px so với frame), kết hợp 82 unit test giao diện.
- Phát hiện và sửa nhiều lỗi bố cục mà AI không tự nhận ra khi chỉ viết CSS: ở bản thử đầu, `backdrop-filter` trên header làm thanh điều hướng dưới ở `390 px` đè lên logo; ở form đăng nhập, `margin: auto` trong flex làm khung co còn `257 px` không khớp trang đăng ký `480 px` nên phải thêm `width: 100%` dưới trần `480 px` (D-40).
- Sau khi nhóm review trực tiếp trên bản trial ngày 16/12, tôi quyết định 3 thay đổi và đồng bộ ngược lại lên Penpot qua Penpot MCP: (1) căn giữa form đăng nhập/đăng ký theo cả hai chiều trong cột phải; (2) bỏ luồng đẩy nhầm Staff/Admin về `/login` trên SCR-04, thay bằng nút chuyển thẳng lựa chọn sang quầy lễ tân (hôm nay mở SCR-09 điền sẵn sân/giờ/thời lượng, ngày khác mở SCR-08 đúng ngày đó, D-41); (3) khôi phục khung ảnh vuông bo góc `520×520` ở phần hướng dẫn trên landing nhưng bỏ mức sàn `448 px` từng làm ảnh đè lên chữ ở khoảng `1024–1148 px`, và ẩn trọn câu "Cần tài khoản để đặt sân…" khi người dùng đã đăng nhập (D-43). Khang duyệt PR #252.
- **Bằng chứng:** PR #252; `docs/engineering/specs/22-penpot-ui.md`; D-38 – D-43.

---

## VIỆC 5 (16/12 – 17/12/2026): Tích hợp 22 nhánh vào `main`, review PR, hoàn thiện tài liệu repo và phát hành `v1.0.0`

### MỤC ĐÍCH
- Tích hợp toàn bộ các nhánh tính năng vào `main` theo mô hình một nhánh chính duy nhất (D-44), rà soát chất lượng các PR của thành viên, hoàn thiện bộ tài liệu chuẩn cho repository công khai (#215) và cắt bản phát hành `v1.0.0` (#212).

### KẾT QUẢ ĐẠT ĐƯỢC
- **Tích hợp nhánh (#209) & review code:** bỏ nhánh trung gian `dev` để mọi thay đổi đi thẳng vào `main` qua PR có review và giữ nguyên lịch sử commit từng thành viên bằng merge commit (D-44). Tích hợp 22 nhánh (#232–#253) theo đúng thứ tự phụ thuộc trong `PROGRESS.md`. Tham gia review và duyệt 9 PR (#236, #237, #238, #240, #241, #243, #248, #251 và Dependabot #255), yêu cầu bổ sung kiểm tra biên và an toàn dữ liệu trên từng PR trước khi approve (như chặn hạ quyền Admin cuối cùng trong transaction ở #241, cờ chống chồng lượt chạy scheduler ở #240, phép chiếu trường tường minh cho API công khai ở #243, giữ giá mặc định tĩnh trên landing khi API lỗi ở #251).
- **Tài liệu cấu trúc repo (#215, PR #253):** viết lại `README.md` (ánh xạ cây thư mục với kiến trúc PA3, hướng dẫn cài đặt/chạy/kiểm thử/triển khai), `CONTRIBUTING.md` (thay `workflow.md`), `docs/ARCHITECTURE.md` kèm 6 sơ đồ SVG xuất từ Penpot và ảnh chụp màn hình thật trong `docs/assets/`, `docs/README.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/CODEOWNERS`, mẫu PR, 4 biểu mẫu issue, `dependabot.yml` và `.mailmap`.

### KIỂM TRA VÀ CHỈNH SỬA
- Khi gộp các nhánh song song đụng chung tầng lắp ráp (`composition-root.ts`, `messages.ts`, `styles.css`, `fakes.ts`, `PROGRESS.md`, `DECISIONS.md`), giải xung đột theo đúng trạng thái luỹ tiến của từng module để không ghi đè code của thành viên khác; chạy lại toàn bộ cổng chất lượng trên `main` (`333` unit test API, `82` unit test web, `192` integration test PostgreSQL 16; độ phủ tầng `application/` đạt `98.38%` statement và `92.05%` branch) và tự chạy tay luồng đăng ký → xem lịch → đặt sân → check-in tại quầy.
- **Ba chỉnh sửa sau khi kiểm chứng thực tế trên GitHub trước lúc gắn tag `v1.0.0`:**
  1. Kiểm tra `git shortlog` sau đợt merge thấy `.mailmap` ở #253 đoán địa chỉ `noreply`, trong khi merge commit của GitHub ghi email công khai của tài khoản làm thống kê tách thành 6 danh tính → sửa lại trong PR #258 để gom đúng về 4 thành viên.
  2. Kiểm tra PR tự động #257 của Dependabot bị đỏ `npm ci` (`ERESOLVE` do nâng TypeScript lên bản 7 khi `typescript-eslint` chưa hỗ trợ) → cấu hình `dependabot.yml` chặn riêng bản major của `typescript` trong PR #262, giúp PR #263 xanh trở lại.
  3. Đối chiếu `CHANGELOG.md` với lịch sử merge cuối cùng trước khi gắn tag → cập nhật số nhánh thực tế (22 nhánh), hai bản sửa flaky test (#259, #260 / PR #261) và các bản cập nhật dependency trong PR #264, sau đó tạo tag và GitHub Release `v1.0.0` tại commit `28ec0ed` (CI phát hành lên EC2 và health check HTTPS xanh).
- **Bằng chứng:** PR #253, #258, #262, #264; Release `v1.0.0`; Issue #209, #212, #214, #215.

---

## CÁCH TÔI KIỂM CHỨNG VÀ SỬ DỤNG KẾT QUẢ CỦA AI

- **Micro-spec và kiểm thử đi trước:** mọi module đều bắt đầu bằng file đặc tả trong `docs/engineering/specs/` đối chiếu trực tiếp với PA1–PA4; các điểm tài liệu cũ xung đột hoặc bỏ ngỏ đều được ghi vào `docs/engineering/DECISIONS.md` (44 quyết định D-01 – D-44) trước khi viết code.
- **Kiểm chứng bằng PostgreSQL 16 thật, trình duyệt thật và môi trường AWS thật:** không dùng fake trong bộ nhớ để kết luận về ràng buộc đồng thời (nhờ chạy trên PostgreSQL 16 thật mới phát hiện lỗi gộp `login_attempts` cùng mốc thời gian và deadlock `40P01` khi 20 người đặt cùng lúc); mọi thay đổi giao diện đều chụp và đo kích thước bằng Playwright ở 1440 px và 390 px rồi duyệt lại cùng nhóm trên bản trial.
- **Review chéo bắt buộc:** không commit nào đẩy thẳng lên `main`; cả 12 PR tôi mở đều chạy qua cổng CI và được một thành viên khác trong nhóm review, approve trước khi merge.
- **Bảo mật thông tin:** không đưa khóa AWS, mật khẩu CSDL, DuckDNS token hay Penpot token vào repo, prompt hoặc commit (xác thực triển khai dùng GitHub OIDC; biến bí mật và Terraform state nằm ngoài Git theo `.gitignore`).

## HẠN CHẾ VÀ ĐIỀU CẦN LƯU Ý

- Script k6 cho `NFR-02` đạt ngưỡng thời gian khi chạy thử cục bộ nhưng bước `quote 200` bị lỗi ở các vòng lặp tiếp theo của cùng một VU do giới hạn dữ liệu mẫu; các phép đo tải trên môi trường đích (`NFR-01`, `NFR-02`, `NFR-05`) và thử nghiệm người dùng thật (`NFR-11`) được nhóm thống nhất ghi nhận trạng thái kèm lý do trong báo cáo PA5 thay vì báo đạt khi chưa đo đủ.
- Việc nạp 26 tài khoản mẫu của PA4 (gồm cả `admin@example.com` / `abc12345`) lên trang dùng thử công khai qua `trial:config` là rủi ro được nhóm chấp nhận chỉ để phục vụ chấm thử và chạy test case PA4 (D-36); môi trường này không chứa dữ liệu cá nhân thật và được tắt bằng `trial-down.sh` khi không sử dụng (giới hạn bật lại khoảng 5 lần/tuần theo hạn mức chứng chỉ Let's Encrypt, D-37).
- AI thường sinh CSS lệch bố cục ở các trường hợp giao nhau giữa responsive breakpoint, `flex` auto-margin và `backdrop-filter`, nên không thể chỉ dựa vào unit test giao diện mà luôn phải mở trình duyệt thật hoặc chụp Playwright nhiều kích thước màn hình để kiểm tra.
