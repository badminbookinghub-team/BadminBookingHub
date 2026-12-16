/** Vietnamese interface texts (NFR-10). "proposed" marks texts no PA2 criterion quotes (D-29). */
export const vi = {
  appName: 'BadminBookingHub',
  skipLink: 'Bỏ qua đến nội dung chính',
  loading: 'Đang tải…',
  /** Caption of the photograph beside the sign-in and registration forms (spec 22 §5). */
  authPhotoLines: ['Sân cầu lông', 'đặt online'] as const,
  /** The back link of the registration bar below 768 px (Penpot page 03). */
  authBack: 'Quay lại đăng nhập',
  /** The account chip on the landing page (spec 22 §6). */
  landingAccount: { menu: 'Tài khoản' },
  nav: {
    courts: 'Danh sách sân',
    courtsShort: 'Sân',
    availability: 'Lịch trống',
    myBookings: 'Lịch đặt của tôi',
    myBookingsShort: 'Lịch đặt',
    account: 'Tài khoản',
    login: 'Đăng nhập',
    register: 'Đăng ký',
    schedule: 'Lịch trong ngày',
    walkIn: 'Tạo booking tại quầy',
    courtAdmin: 'Quản lý sân',
    prices: 'Bảng giá & ngày lễ',
    users: 'Tài khoản người dùng',
    policies: 'Chính sách đặt sân',
    adminGroup: 'Quản trị',
    logout: 'Đăng xuất',
    openMenu: 'Mở menu',
    closeMenu: 'Đóng menu',
    mainMenu: 'Điều hướng chính',
  },
  login: {
    title: 'Đăng nhập',
    email: 'Email',
    password: 'Mật khẩu',
    showPassword: 'Hiện mật khẩu',
    hidePassword: 'Ẩn mật khẩu',
    submit: 'Đăng nhập',
    submitting: 'Đang đăng nhập…',
    emailRequired: 'Vui lòng nhập email', // SCR-02 row 2 (proposed)
    passwordRequired: 'Vui lòng nhập mật khẩu', // SCR-02 row 3 (proposed)
    invalidTitle: 'Email hoặc mật khẩu không đúng', // AC-01.7
    invalidHint: 'Kiểm tra lại rồi thử lần nữa.',
    lockedTitle: 'Tài khoản tạm khóa đăng nhập 15 phút', // SCR-02 row 6
    lockedHint: 'Bạn đã nhập sai 10 lần trong 15 phút. Vui lòng thử lại sau.',
    serviceError: 'Không thể đăng nhập lúc này, vui lòng thử lại sau', // SCR-02 row 8 (proposed)
    noAccount: 'Chưa có tài khoản?',
    registerLink: 'Đăng ký',
  },
  register: {
    title: 'Đăng ký tài khoản',
    fullName: 'Họ và tên',
    phone: 'Số điện thoại',
    email: 'Email',
    password: 'Mật khẩu',
    passwordHint: 'Ít nhất 8 ký tự, gồm cả chữ và số',
    consentBefore:
      'Tôi đồng ý cho BadminBookingHub dùng họ tên, số điện thoại, email để quản lý đặt sân, theo ',
    policyLink: 'Chính sách dữ liệu cá nhân',
    policyTitle: 'Chính sách dữ liệu cá nhân',
    policyText:
      'BadminBookingHub chỉ thu thập họ tên, số điện thoại, email và lịch sử đặt sân để quản lý việc đặt sân. Bạn có thể yêu cầu xóa tài khoản; khi đó họ tên, số điện thoại và email sẽ bị xóa, lịch sử đặt sân được giữ lại không kèm dữ liệu cá nhân.',
    close: 'Đóng',
    submit: 'Đăng ký',
    submitting: 'Đang đăng ký…',
    fullNameRequired: 'Vui lòng nhập họ và tên', // SCR-01 row 2 (proposed)
    emailRequired: 'Vui lòng nhập email', // SCR-01 row 4 (proposed)
    passwordRequired: 'Vui lòng nhập mật khẩu', // SCR-01 row 5 (proposed)
    phoneInvalid: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0', // AC-01.10
    consentRequired: 'Bạn cần đồng ý với chính sách dữ liệu cá nhân', // AC-01.2
    serviceError: 'Không thể đăng ký lúc này, vui lòng thử lại sau', // D-30 (proposed)
    haveAccount: 'Đã có tài khoản?',
    successTitle: 'Tạo tài khoản thành công',
    consentRecorded: 'Dữ liệu cá nhân: Đã ghi nhận đồng ý',
    notLoggedIn: 'Bạn chưa đăng nhập. Hãy đăng nhập để đặt sân.',
    goLogin: 'Đăng nhập',
    goCourts: 'Xem danh sách sân',
  },
  catalog: {
    title: 'Danh sách sân',
    count: (n: number) => `${String(n)} sân đang hoạt động`,
    priceNote: 'Giá tính theo từng 30 phút',
    capacity: (n: number) => `${String(n)} người`,
    capacityLabel: 'Sức chứa',
    location: 'Vị trí',
    hours: 'Giờ mở cửa',
    normal: 'Thường',
    peak: 'Cao điểm',
    weekend: 'Cuối tuần, lễ',
    perHour: '/giờ',
    priceTitle: 'Giá theo giờ',
    viewAvailability: 'Xem lịch trống',
    empty: 'Hiện chưa có sân nào hoạt động', // SCR-04 row 11
    loadError: 'Không thể tải danh sách sân lúc này', // D-30 (proposed)
    retry: 'Thử lại',
  },
  calendar: {
    title: 'Lịch trống',
    prevWeek: 'Tuần trước',
    nextWeek: 'Tuần sau',
    weekdays: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
    outsideWindow: 'Ngoài thời gian đặt',
    legend: 'Chú thích',
    available: 'Trống',
    booked: 'Đã đặt',
    closed: 'Đóng',
    selected: 'Đang chọn',
    courtTabs: 'Chọn sân',
    oneSlotHint: 'Chọn thêm ít nhất 1 ô liền kề: thời lượng tối thiểu 60 phút, theo bước 30 phút', // row 10
    rangeBlocked: 'Khung giờ đã chọn có ô không trống', // D-30 (proposed)
    slotTaken: 'Khung giờ này không còn trống', // AC-04.3
    selection: 'Lựa chọn của bạn',
    court: 'Sân',
    date: 'Ngày',
    time: 'Giờ',
    duration: 'Thời lượng',
    estimate: 'Tạm tính',
    loginForPrice: 'Đăng nhập để xem giá và đặt sân', // D-30 (proposed)
    continue: 'Tiếp tục',
    // D-41: Staff and Admin do not book online; the selection is carried to the front desk instead.
    frontDeskNote: 'Giá được tính ở màn hình tạo booking tại quầy',
    frontDeskOtherDay: 'Quầy chỉ tạo được booking cho hôm nay',
    frontDeskWalkIn: 'Tạo booking tại quầy',
    frontDeskSchedule: (date: string) => `Mở lịch ngày ${date}`,
    empty: 'Hiện chưa có sân nào hoạt động', // SCR-04 row 11
    loadError: 'Không thể tải lịch trống lúc này', // SCR-04 row 11
    nothingSelected: 'Chọn ô bắt đầu và ô kết thúc trên cùng một sân.',
    weekdaysLong: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
    today: 'Hôm nay',
    bookableUntil: 'đặt được đến',
    autoRefresh: 'Tự cập nhật, không cần tải lại trang',
    peakBand: (from: string, to: string) => `Cao điểm ${from}–${to}`,
    selStart: 'Bắt đầu',
    selEnd: (end: string) => `Kết thúc ${end}`,
    bandWord: { NORMAL: 'giờ thường', PEAK: 'giờ cao điểm', WEEKEND: 'cuối tuần, lễ' },
  },
  confirm: {
    title: 'Xác nhận đặt sân',
    back: 'Quay lại lịch',
    info: 'Thông tin đặt sân',
    price: 'Chi tiết giá',
    total: 'Tổng cộng',
    band: { NORMAL: 'Thường', PEAK: 'Cao điểm', WEEKEND: 'Cuối tuần, lễ' },
    policyTitle: 'Chính sách đặt sân',
    priceFixed: 'Giá được chốt khi đặt sân, không thay đổi khi bảng giá thay đổi.',
    cancelRule: (hours: string) => `Hủy trực tuyến khi còn ít nhất ${hours} giờ trước giờ chơi.`,
    payAtVenue: 'Thanh toán tại sân.',
    submit: 'Xác nhận đặt sân',
    submitting: 'Đang đặt sân…',
    priceChanged: 'Giá đã thay đổi, vui lòng xác nhận lại', // SCR-05 row 8
    oldTotal: 'Giá trước',
    newTotal: 'Giá mới',
    confirmNew: 'Xác nhận với giá mới',
    pickOther: 'Chọn giờ khác',
    earliest: 'Giờ bắt đầu sớm nhất',
    failed: 'Không thể hoàn tất đặt sân lúc này', // SCR-05 row 7
    successTitle: 'Đặt sân thành công',
    code: 'Mã đặt sân',
    checkInReminder: (from: string, to: string) => `Vui lòng check-in từ ${from} đến ${to}.`,
    perBlock: (blocks: number, price: string) => `${String(blocks)} × ${price} (mỗi 30 phút)`,
    goMyBookings: 'Xem lịch đặt của tôi',
    bookMore: 'Đặt thêm sân',
  },
  myBookings: {
    title: 'Lịch đặt của tôi',
    upcoming: 'Sắp tới',
    past: 'Đã qua',
    quota: 'Hạn mức đặt sân',
    quotaUsed: (used: string, total: string) => `Đã dùng ${used} / ${total} giờ`,
    lockedPrice: 'Giá đã chốt',
    cancel: 'Hủy đặt sân',
    contactVenue: 'Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân', // AC-05.9
    dialogTitle: 'Xác nhận hủy đặt sân',
    dialogText: 'Bạn có chắc muốn hủy đặt sân này?',
    confirmCancel: 'Xác nhận hủy',
    cancelled: 'Đã hủy đặt sân', // D-30 (proposed)
    empty: 'Bạn chưa có lịch đặt nào', // D-30 (proposed)
    findCourt: 'Tìm sân',
    loadError: 'Không thể tải lịch đặt lúc này',
  },
  account: {
    title: 'Tài khoản',
    info: 'Thông tin cá nhân',
    personalData: 'Dữ liệu cá nhân',
    fullName: 'Họ và tên',
    phone: 'Số điện thoại',
    email: 'Email',
    deleteRequest: 'Yêu cầu xóa tài khoản',
    dialogTitle: 'Gửi yêu cầu xóa tài khoản',
    dialogText:
      'Yêu cầu sẽ được gửi tới quản trị viên. Khi được duyệt, họ tên, số điện thoại và email của bạn sẽ bị xóa; lịch sử đặt sân được giữ lại không kèm dữ liệu cá nhân.',
    send: 'Gửi yêu cầu',
    sent: 'Đã gửi yêu cầu xóa tài khoản. Quản trị viên sẽ xử lý yêu cầu.', // D-30 (proposed)
    error: 'Không thể gửi yêu cầu lúc này, vui lòng thử lại sau',
  },
  schedule: {
    title: 'Lịch trong ngày',
    date: 'Ngày',
    courtStatus: 'Tình trạng sân hiện tại',
    inUse: 'Đang sử dụng', // AC-07.1
    free: 'Trống', // AC-07.1 (D-31)
    court: 'Sân',
    time: 'Giờ',
    customer: 'Khách hàng',
    phone: 'Số điện thoại',
    status: 'Trạng thái',
    actions: 'Thao tác',
    walkInTag: 'Tại quầy', // D-31 (proposed)
    checkIn: 'Check-in',
    noShow: 'Đánh dấu vắng mặt',
    cancel: 'Hủy đặt sân',
    checkedIn: 'Check-in thành công', // AC-07.2
    markedNoShow: 'Đã đánh dấu vắng mặt', // D-31 (proposed)
    cancelled: 'Đã hủy đặt sân', // D-31 (proposed)
    walkInCreated: 'Đã tạo booking tại quầy', // D-31 (proposed)
    newWalkIn: 'Tạo booking tại quầy',
    empty: 'Không có lịch đặt nào trong ngày này', // D-31 (proposed)
    loadError: 'Không thể tải lịch trong ngày lúc này', // D-31 (proposed)
    retry: 'Thử lại',
    cancelTitle: 'Hủy đặt sân thay khách',
    reason: 'Lý do hủy',
    reasonCustomer: 'Khách hàng yêu cầu', // AC-07.8
    reasonVenue: 'Sân đóng cửa / Sự cố sân', // AC-07.11
    reasonRequired: 'Vui lòng chọn lý do hủy', // D-27
    confirmCancel: 'Xác nhận hủy',
    price: 'Giá',
  },
  walkIn: {
    title: 'Tạo booking tại quầy',
    date: 'Ngày đặt sân',
    today: (date: string) => `Hôm nay, ${date}`,
    court: 'Sân',
    start: 'Giờ bắt đầu',
    duration: 'Thời lượng',
    choose: 'Chọn…',
    fullName: 'Họ và tên khách hàng',
    phone: 'Số điện thoại khách hàng',
    consent:
      'Khách hàng đã đồng ý cho BadminBookingHub dùng họ tên và số điện thoại để quản lý đặt sân, theo Chính sách dữ liệu cá nhân.', // D-31 (proposed)
    priceTitle: 'Thông tin giá',
    total: 'Tổng cộng',
    noDeposit: 'Booking tại quầy không cần đặt cọc.',
    preview: 'Xem giá',
    previewing: 'Đang tính giá…',
    submit: 'Tạo booking tại quầy',
    submitting: 'Đang tạo…',
    back: 'Quay lại',
    noStart: 'Không còn giờ bắt đầu nào trong hôm nay cho sân này',
  },
  date: {
    previous: 'Ngày trước',
    next: 'Ngày sau',
    today: 'Hôm nay',
    invalid: 'Ngày phải hợp lệ theo định dạng DD/MM/YYYY', // D-23 wording
  },
  admin: {
    back: 'Quay lại',
    save: 'Lưu',
    confirm: 'Xác nhận',
    actions: 'Thao tác',
    numberRequired: 'Vui lòng nhập một số', // D-21
    courts: {
      title: 'Quản lý sân',
      note: 'Sân mới hoạt động ngay với giờ mở cửa 05:00–23:00 và bảng giá mặc định. Sửa thông tin sân không thay đổi các lịch đặt đã có.',
      add: '+ Thêm sân',
      addTitle: 'Thêm sân',
      editTitle: 'Sửa thông tin sân',
      name: 'Tên sân',
      location: 'Vị trí',
      capacity: 'Sức chứa',
      surface: 'Mặt sân',
      hours: 'Giờ mở cửa',
      status: 'Trạng thái',
      active: 'Đang hoạt động',
      inactive: 'Ngừng hoạt động',
      edit: 'Sửa',
      changeHours: 'Giờ mở cửa',
      deactivate: 'Ngừng hoạt động',
      activate: 'Kích hoạt',
      saved: 'Đã lưu thông tin sân',
      hoursTitle: 'Đổi giờ mở cửa',
      open: 'Giờ mở cửa',
      close: 'Giờ đóng cửa',
      preview: 'Xem trước',
      kept: 'Các lịch đặt sau nằm ngoài giờ mới và vẫn được giữ:',
      noneAffected: 'Không có lịch đặt nào bị ảnh hưởng.',
      hoursEffect: 'Giờ mới chỉ áp dụng cho các lịch đặt tạo sau khi lưu.',
      hoursSaved: 'Đã cập nhật giờ mở cửa',
      deactivateTitle: 'Ngừng hoạt động sân',
      deactivateText: 'Sân sẽ không còn hiển thị trong danh sách sân và lịch trống.',
      deactivated: 'Đã ngừng hoạt động sân',
      activateTitle: 'Kích hoạt sân',
      activateText: 'Sân sẽ xuất hiện lại trong danh sách sân và lịch trống với thông tin đã lưu.',
      activated: 'Đã kích hoạt sân',
    },
    prices: {
      title: 'Bảng giá & ngày lễ',
      court: 'Sân',
      priceList: 'Bảng giá',
      normal: 'Thường (VND/giờ)',
      peak: 'Cao điểm (VND/giờ)',
      weekend: 'Cuối tuần, lễ (VND/giờ)',
      peakPeriod: (from: string, to: string) => `Khung cao điểm: ${from}–${to} (chỉ để tham khảo)`,
      savePrices: 'Lưu bảng giá',
      confirmTitle: 'Xác nhận bảng giá mới',
      rateChange: (band: string, from: string, to: string) => `${band}: ${from} → ${to}`,
      noChange: 'Không có mức giá nào thay đổi.',
      pricesEffect:
        'Giá mới chỉ áp dụng cho lịch đặt tạo sau khi lưu; lịch đặt đã có giữ nguyên giá.',
      pricesSaved: 'Đã cập nhật bảng giá',
      holidays: 'Danh sách ngày lễ',
      holidayDate: 'Ngày lễ',
      holidayName: 'Tên ngày lễ (không bắt buộc)',
      addHoliday: 'Thêm ngày lễ',
      addEffect:
        'Lịch đặt vào ngày này tạo sau khi lưu sẽ tính giá Cuối tuần, lễ; lịch đặt đã có giữ nguyên giá.',
      removeTitle: 'Xóa ngày lễ',
      removeEffect:
        'Lịch đặt vào ngày này tạo sau khi xóa sẽ tính theo giá ngày thường hoặc cuối tuần; lịch đặt đã có giữ nguyên giá.',
      removeShort: 'Xóa',
      remove: (date: string) => `Xóa ngày lễ ${date}`,
      added: 'Đã thêm ngày lễ',
      removed: 'Đã xóa ngày lễ',
      noHolidays: 'Chưa có ngày lễ nào.',
    },
    users: {
      title: 'Tài khoản người dùng',
      accounts: 'Tài khoản',
      requests: 'Yêu cầu xóa tài khoản',
      create: '+ Tạo tài khoản',
      createTitle: 'Tạo tài khoản',
      fullName: 'Họ và tên',
      phone: 'Số điện thoại',
      email: 'Email',
      password: 'Mật khẩu',
      role: 'Vai trò',
      roles: { PLAYER: 'Người chơi', STAFF: 'Nhân viên', ADMIN: 'Quản trị viên' },
      consent: 'Người dùng đã đồng ý với Chính sách dữ liệu cá nhân',
      created: 'Đã tạo tài khoản',
      changeRole: 'Đổi vai trò',
      changeRoleTitle: 'Đổi vai trò tài khoản',
      currentRole: 'Vai trò hiện tại',
      newRole: 'Vai trò mới',
      roleEffect: 'Vai trò mới có hiệu lực từ yêu cầu tiếp theo của người dùng.',
      roleSaved: 'Đã cập nhật vai trò',
      requestedAt: 'Thời điểm yêu cầu',
      activeBookings: 'Lịch đặt chưa hoàn thành',
      approve: 'Xóa tài khoản',
      approveTitle: 'Xóa dữ liệu cá nhân của tài khoản',
      approveText:
        'Thao tác này không thể hoàn tác. Họ tên, số điện thoại và email sẽ bị xóa; lịch sử đặt sân được giữ lại không kèm dữ liệu cá nhân.',
      approved: 'Đã xóa dữ liệu cá nhân của tài khoản',
      noRequests: 'Không có yêu cầu xóa tài khoản nào',
    },
    policies: {
      title: 'Chính sách đặt sân',
      advance: 'Khoảng đặt trước (ngày)',
      quota: 'Hạn mức đặt sân (giờ)',
      deadline: 'Thời hạn hủy trực tuyến (giờ)',
      confirmTitle: 'Xác nhận chính sách mới',
      current: 'Hiện tại',
      next: 'Mới',
      effect: 'Giá trị mới chỉ áp dụng cho các yêu cầu sau khi lưu.',
      saved: 'Đã cập nhật chính sách đặt sân',
    },
  },
  forbidden: {
    title: 'Bạn không có quyền truy cập trang này', // SCR-02 row 9 (proposed)
    home: 'Về trang chính',
  },
  notFound: {
    title: 'Không tìm thấy trang', // D-29 (proposed)
    home: 'Về trang chính',
  },
  network: 'Không thể kết nối tới máy chủ, vui lòng thử lại sau', // D-29 (proposed)
  dialog: {
    back: 'Quay lại',
    close: 'Đóng',
  },
  status: {
    PENDING_PAYMENT: 'Chờ thanh toán',
    BOOKED: 'Đã đặt',
    CHECKED_IN: 'Đã check-in',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Đã hủy',
    NO_SHOW: 'Vắng mặt',
  },
  banner: {
    error: 'Lỗi',
    warning: 'Cảnh báo',
    info: 'Thông tin',
    success: 'Thành công',
  },
} as const;

/** "<screen> – BadminBookingHub" (PA3 §6.3 row 5). */
export const pageTitle = (screen: string): string => `${screen} – ${vi.appName}`;
