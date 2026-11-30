# Phase 0 Migration Matrix

Status values are based on inspected source, not assumptions.

| Module | Legacy PHP | Flutter | PHP API | React Native action | Priority |
|---|---|---|---|---|---|
| Login/session | Implemented in `login.php` and session includes | Implemented with secure access-token storage and restore | Login, logout, `/auth/me` active; refresh absent | Rebuild UI; implement SecureStore; resolve refresh design | Critical |
| Dashboard | Implemented with employee/status/metric cards | API-backed with mock fallback | `/dashboard` active | Rebuild online-first dashboard; remove mock fallback | Critical |
| Tour Plan | `tour-plans.php` and related route logic | Listing, draft, submit, routes | Tour-plan endpoints active | Rebuild and add parity tests | Critical |
| Day Plan/Field Work | Day-plan pages, listed/unlisted customer and activity flows | Broad implementation in `field_work_page.dart` and `day_plan_service.dart` | Day-plan endpoints active | Rebuild; preserve validation and approval rules | Critical |
| POB/SOB | `pob-sob.php`, `pob-sob-add.php`, reports | Listing, form, details, confirm, invoice PDF | POB/SOB endpoints active | Rebuild; verify calculations and confirmation rules | Critical |
| Price List | `price-list.php` | Implemented | `/price-list` active | Rebuild with query caching | High |
| Expenses | `daily-expenses.php` | Implemented monthly flow | `/expenses` active | Rebuild; verify submit/status rules | High |
| Routes/customers | `route.php`, customer and consent flows | Implemented | Routes/customer/OTP endpoints active | Rebuild; preserve consent validation | High |
| Non-field activity | `non-field-activity.php` | Implemented | Endpoints active | Rebuild | High |
| Reports | `report.php`, `dayplan-history.php`, downloads | Monthly/daily reports implemented | Report endpoints active | Rebuild; retain PDF/download behavior where approved | High |
| Notifications | No verified legacy push implementation | Firebase configured; UI notification placeholder remains | No notification API verified | Implement FCM after release configuration audit | High |
| GPS | No complete implementation verified in inspected WebView files | No verified location service in inspected Flutter inventory | No GPS endpoint verified | Further clarification and native feasibility check | Critical |
| Leave | Legacy dashboard links to external e-portal | Leave page/service present | Leave endpoints active | Reconcile external legacy behavior with API flow | Medium |
| Offline/sync | Legacy/approved material may contain old sync concepts | Mock data exists but no approved sync architecture | Online API | Retire sync queues/buttons/cards; use cache only | Critical |

## Classification

- Reuse existing API: dashboard, tour plans, day plans, POB/SOB, price list, expenses, reports, routes, non-field activity, leaves.
- Modify existing API: authentication refresh/revocation; possibly GPS and notification registration.
- Rebuild mobile UI: all approved teamSFM screens.
- Retire obsolete functionality: offline synchronization UI and mock fallback in production.
- Requires clarification: Android package owner, final logo/font assets, GPS capture policy, notification payload contract, leave integration policy.
