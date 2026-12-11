/** Vietnamese interface texts (NFR-10). "proposed" marks texts no PA2 criterion quotes (D-29). */
export const vi = {
  appName: 'BadminBookingHub',
  skipLink: 'Bỏ qua đến nội dung chính',
  loading: 'Đang tải…',
  nav: {
    courts: 'Danh sách sân',
    availability: 'Lịch trống',
    myBookings: 'Lịch đặt của tôi',
    account: 'Tài khoản',
    login: 'Đăng nhập',
    register: 'Đăng ký',
    schedule: 'Lịch trong ngày',
    walkIn: 'Tạo booking tại quầy',
    courtAdmin: 'Quản lý sân',
    prices: 'Bảng giá & ngày lễ',
    users: 'Tài khoản người dùng',
    policies: 'Chính sách đặt sân',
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
