# Phase 0 Security and Performance Review

## Verified security posture

- PHP backend uses bearer JWT authentication, RS256 validation, request IDs, validation, employee-access middleware, and employee-scoped Oracle operations.
- Flutter stores access-token material through `flutter_secure_storage` and clears local session state on expiry/401.
- No credentials or PHP secret configuration were copied into the new project.

## Critical findings

1. Active logout is client-side only; issued access JWTs remain valid until expiry.
2. Active backend has no refresh endpoint. The retained Phase 4C token-table implementation is explicitly inactive.
3. No verified token reuse detection, rotation, revocation, remember-me, or concurrent-device policy exists in the active flow.
4. Flutter source contains local mock-data fallback and development API URL variants; production teamSFM must use sanitized build configuration and fail clearly when the API is unavailable.
5. Firebase configuration, Android signing, notification permissions, and location permissions/background behavior need release review.

## Required recommendations before production

- Add a backend-owned refresh-token architecture with rotation, revocation, replay detection, device/session policy, and server-side logout.
- Keep access and refresh tokens out of logs, analytics, URLs, and crash reports.
- Use SecureStore for tokens; use AsyncStorage only for non-sensitive preferences.
- Add Axios request/response interceptors with single-flight refresh behavior after the backend contract is approved.
- Enforce TLS, certificate/hostname validation through platform defaults, bounded timeouts, retry only for safe/idempotent requests, and redacted error telemetry.
- Add API contract and authorization tests for all write endpoints.

## Performance recommendations

- Use TanStack Query caching and invalidation for read-heavy dashboard, route, price-list, and report data.
- Paginate or virtualize long customer/product/order lists.
- Avoid loading all report/order data on dashboard startup.
- Keep expensive PDF generation and location work out of render paths.
- Measure tablet landscape layout at common widths and test phone portrait separately.

## Audit limitations

No production API calls, Oracle queries against live data, PHP execution, secret files, private keys, or external upload services were used during this review.
