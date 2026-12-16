/**
 * Vietnamese user-facing messages of the domain (NFR-10). Quoted PA2/PA3 strings are canonical
 * (DECISIONS D-15); strings marked D-19 are assumed because the documents give no text.
 */
export const MSG = {
  // Value objects
  emailRequired: 'Vui lòng nhập email', // PA3 SCR-01
  emailInvalid: 'Email không đúng định dạng', // PA3 SCR-01
  phoneInvalid: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0', // PA2 AC-01.10
  fullNameRequired: 'Vui lòng nhập họ và tên', // PA3 SCR-01 (reused for walk-in, D-19)
  passwordRequired: 'Vui lòng nhập mật khẩu', // PA3 SCR-01/SCR-02 (proposed there)
  passwordPolicy: 'Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ và số', // AC-01.3, AC-01.4
  playerConsentRequired: 'Bạn cần đồng ý với chính sách dữ liệu cá nhân', // AC-01.2
  emailTaken: 'Email này đã được đăng ký', // AC-01.5
  numberRequired: 'Vui lòng nhập một số', // D-21 (proposed)
  advanceWindowInvalid: 'Khoảng đặt trước phải là số ngày nguyên, ít nhất 1 ngày', // D-21 (proposed)
  quotaInvalid: 'Hạn mức phải từ 60 phút trở lên và là bội số của 30 phút', // D-21 (proposed)
  cancellationDeadlineInvalid: 'Thời hạn hủy phải là số phút nguyên, không âm', // D-21 (proposed)
  courtNameRequired: 'Vui lòng nhập tên sân', // D-22 (proposed)
  courtNameTooLong: 'Tên sân tối đa 100 ký tự', // D-22 (proposed)
  courtNameTaken: 'Tên sân đã tồn tại', // D-22 (proposed)
  courtLocationRequired: 'Vui lòng nhập vị trí', // D-22 (proposed)
  courtLocationTooLong: 'Vị trí tối đa 150 ký tự', // D-22 (proposed)
  courtCapacityInvalid: 'Sức chứa phải là số nguyên lớn hơn 0', // D-22 (proposed)
  courtSurfaceRequired: 'Vui lòng nhập mặt sân', // D-22 (proposed)
  courtSurfaceTooLong: 'Mặt sân tối đa 80 ký tự', // D-22 (proposed)
  timeInvalid: 'Giờ không hợp lệ', // D-22 (proposed)
  closeBeforeOpen: 'Giờ đóng cửa phải sau giờ mở cửa', // UC-18 A1 (text proposed, D-22)
  courtHasActiveBookings: 'Không thể ngừng hoạt động sân còn lịch đặt', // AC-06.4
  rateInvalid: 'Giá phải là số nguyên dương, chẵn (VND)', // D-23 (proposed; UC-20 A1, PA3 §8)
  holidayDateInvalid: 'Ngày phải hợp lệ theo định dạng DD/MM/YYYY', // D-23 (proposed; UC-21 A2)
  holidayDuplicate: 'Ngày này đã có trong danh sách', // D-23 (proposed; UC-21 A3)
  holidayNameTooLong: 'Tên ngày lễ tối đa 120 ký tự', // D-23 (proposed; §5.2 VARCHAR(120))
  dateInvalid: 'Ngày không hợp lệ', // D-24 (proposed)
  outsideOpeningHours: 'Thời gian đặt nằm ngoài giờ mở cửa của sân', // AC-05.1
  startNotOnGrid: 'Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi', // AC-05.1
  durationInvalid: 'Thời lượng tối thiểu 60 phút, theo bước 30 phút', // AC-05.1
  leadTimeTooShort: 'Phải đặt trước giờ chơi ít nhất 30 phút', // AC-05.4
  beyondAdvanceWindow: (days: number) => `Chỉ được đặt sân trước tối đa ${String(days)} ngày`, // AC-05.2b, AC-06.10
  quotaRemaining: (hours: string) => `Bạn chỉ có thể đặt thêm ${hours} giờ`, // AC-05.5, AC-06.10
  quotaReached: (hours: string) => `Bạn đã đạt giới hạn ${hours} giờ đặt sân`, // AC-05.7
  totalTooLarge: 'Tổng tiền vượt quá giới hạn cho phép', // D-25 (proposed)
  lastAdmin: 'Hệ thống phải còn ít nhất một tài khoản Admin', // AC-06.14
  roleRequired: 'Vui lòng chọn vai trò', // D-28 (proposed)
  accountConsentRequired: 'Cần xác nhận người dùng đã đồng ý với chính sách dữ liệu cá nhân', // D-28 (proposed; UC-22 A5)
  deletionRequestRefused: 'Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản', // D-28 (proposed; SCR-07)
  deletionApprovalRefused: 'Người chơi vẫn còn lịch đặt chưa hoàn thành, không thể xóa tài khoản', // D-28 (proposed; UC-22 A6)
  adminExists: 'Hệ thống đã có tài khoản Admin', // D-28 (operator CLI)
  walkInTodayOnly: 'Chỉ được tạo đặt sân tại quầy cho ngày hôm nay', // AC-07.6b
  startBeforeNow: 'Giờ bắt đầu không được sớm hơn thời điểm hiện tại', // AC-07.14
  cancellationReasonRequired: 'Vui lòng chọn lý do hủy', // D-27 (proposed; UC-16 A1)
  walkInConsentRequired: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân', // AC-07.6a

  // Booking lifecycle
  bookingFinished: 'Đặt sân đã kết thúc, không thể thay đổi trạng thái', // AC-07.10b
  transitionNotAllowed: 'Trạng thái đặt sân hiện tại không cho phép thao tác này', // D-19
  checkInNotOpen: (opensAt: string, minutesBefore: number) =>
    `Check-in chỉ mở từ ${opensAt} (trước ${String(minutesBefore)} phút)`, // AC-07.2
  checkInClosed: 'Đã hết thời gian check-in', // AC-07.2
  noShowTooEarly: (after: string) => `Chỉ có thể đánh dấu vắng mặt sau ${after}`, // AC-07.13
  bookingStarted: 'Đặt sân đã bắt đầu, không thể hủy', // D-19 (BR-10)
  cancellationDeadlinePassed: 'Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân', // AC-05.9
  notYetEnded: 'Chưa đến giờ kết thúc đặt sân', // D-19 (internal guard, BR-27)

  // Errors
  slotTaken: 'Khung giờ này không còn trống', // AC-07.7
  priceChanged: 'Giá đã thay đổi, vui lòng xác nhận lại', // PA3 SCR-05
  notFound: 'Không tìm thấy dữ liệu yêu cầu', // D-19
  invalidCredentials: 'Email hoặc mật khẩu không đúng', // AC-01.7
  loginLocked: 'Tài khoản tạm khóa đăng nhập 15 phút', // PA3 SCR-02
} as const;
