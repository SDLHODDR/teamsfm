# Phase 0 API Inventory

Source: `D:\projects\mobieapp_psr\app\Routes\api_v1.php`, controller/model implementations, API docs, and Flutter `lib/core/api/api_client.dart`.

All routes below are verified declarations. Business routes use authentication and employee-access middleware unless noted.

| Module | Endpoint(s) | Method(s) | Controller | Auth/status |
|---|---|---|---|---|
| Health | `/api/v1/health`, `/api/v1/health/db` | GET | `HealthController`, `DatabaseHealthController` | public / protected health check |
| Auth | `/api/v1/auth/login` | POST | `AuthController::login` | public; active JWT issue |
| Auth | `/api/v1/auth/me` | GET | `AuthController::me` | bearer JWT; active |
| Auth | `/api/v1/auth/logout` | POST | `AuthController::logout` | bearer JWT; client-side logout limitation |
| Dashboard | `/api/v1/dashboard` | GET | `DashboardController::index` | employee access; active |
| Expenses | `/api/v1/expenses` | GET | `ExpensesController::index` | employee access; active |
| Leaves | `/api/v1/leaves`, `/api/v1/leaves/options` | GET/POST | `LeaveController` | employee access; active |
| Reports | `/api/v1/reports/monthly`, `/api/v1/reports/daily` | GET | `ReportsController` | employee access; active |
| POB/SOB | `/api/v1/pob-sob`, `/options`, `/orders/{orderId}`, `/orders`, `/orders/{orderId}/confirm` | GET/POST | `PobSobController` | employee access; active |
| ASP campaign | `/api/v1/asp-campaign`, `/options`, `/orders` | GET/POST | `AspCampaignController` | employee access; active |
| Tour plans | `/api/v1/tour-plans`, `/activities`, `/routes`, `/draft`, `/submit` | GET/POST | `TourPlanController` | employee access; active |
| Day plans | `/api/v1/day-plans`, `/options`, `/draft`, `/open-requests`, `/visits`, `/unlisted-customers`, `/activities`, `/submit` | GET/POST | `DayPlanController` | employee access; active |
| Day-plan detail | `/day-plans/{planId}/activities`, `/routes/{routeId}/customers`, `/unlisted-customers`, `/customers/{customerId}` | GET/DELETE | `DayPlanController` | employee access; active |
| Routes/customers | `/api/v1/routes`, `/routes/{routeId}/customers`, `/routes/{routeId}/customers/{customerId}` | GET/PUT | `RouteController` | employee access; active |
| Consent | `/routes/{routeId}/customers/{customerId}/consent/otp`, `/verify` | POST | `RouteController` | employee access; active |
| Price list | `/api/v1/price-list` | GET | `PriceListController::index` | employee access; active |
| Non-field activity | `/api/v1/non-field-activities`, `/options` | GET/POST | `NonFieldActivityController` | employee access; active |

## Authentication assessment

- Login and `/auth/me` are implemented and consumed by Flutter.
- Access-token expiry is checked locally and by backend JWT validation.
- Refresh endpoint is not registered in the active route file.
- Refresh rotation, revocation, reuse detection, remember-me semantics, and concurrent-device policy are not verified as active behavior.
- `/auth/logout` cannot revoke an already-issued stateless JWT in the documented initial release.

## Integration actions for teamSFM

- Define typed request/response adapters in JavaScript without exposing Oracle details to screens.
- Add contract tests for every write endpoint and authorization failure.
- Confirm response envelopes and validation errors against controller implementations before production UI work.
- Agree backend refresh-token design before implementing access-token interceptors in Axios.
