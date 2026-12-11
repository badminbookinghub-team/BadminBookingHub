/** Interface-ring errors raised by middleware (PA3 §3.4 Auth & RBAC Middleware, D-07). */

export const HTTP_MSG = {
  unauthenticated: 'Vui lòng đăng nhập để tiếp tục', // D-19
  forbidden: 'Bạn không có quyền truy cập trang này', // PA3 SCR-02 row 9
  malformed: 'Yêu cầu không hợp lệ', // D-19
  internal: 'Hệ thống đang gặp sự cố, vui lòng thử lại sau', // D-19
} as const;

/** No valid session (NFR-16): HTTP 401. */
export class UnauthenticatedError extends Error {
  readonly code = 'UNAUTHENTICATED';

  constructor() {
    super(HTTP_MSG.unauthenticated);
    this.name = 'UnauthenticatedError';
  }
}

/** The role may not use this function, or the CSRF check failed (FR-03, D-07): HTTP 403. */
export class ForbiddenError extends Error {
  readonly code = 'FORBIDDEN';

  constructor() {
    super(HTTP_MSG.forbidden);
    this.name = 'ForbiddenError';
  }
}

/** A request body that is not JSON (D-07): HTTP 415. */
export class UnsupportedMediaTypeError extends Error {
  readonly code = 'UNSUPPORTED_MEDIA_TYPE';

  constructor() {
    super(HTTP_MSG.malformed);
    this.name = 'UnsupportedMediaTypeError';
  }
}
