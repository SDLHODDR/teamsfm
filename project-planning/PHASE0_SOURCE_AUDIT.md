# Phase 0 Source Audit

Audit date: 2026-11-27

## Scope and safety

Audited read-only source locations:

- `D:\projects\teamsdl\mobapp` — legacy PHP WebView/mobile ERP reference.
- `D:\projects\mobieapp_psr` — PHP MVC REST API and Oracle integration.
- `D:\projects\psr-mobiapp` — Flutter mobile application.
- `D:\projects\teamsfm_mobapp` — empty destination workspace at audit start.

`.env`, `.env.*`, private keys, credentials, and secret-bearing configuration were excluded. The Oracle configuration file named by the requester was not opened. No PHP scripts were executed and no database changes were made.

## Verified Flutter findings

Evidence includes `lib/main.dart`, `lib/app.dart`, `lib/views/pages/main_shell.dart`, `lib/views/pages/home_page.dart`, `lib/core/api/api_client.dart`, `lib/core/api/auth_service.dart`, `lib/services/*.dart`, and `lib/test` files.

- Package is `sdl_psr_field_app`, version `1.0.0+1`, Dart `>=3.3.0 <4.0.0`.
- Architecture is split into API/core, models, services, providers, views, assets, and tests.
- Implemented screens include login, home/dashboard, route/customer work, price list, POB/SOB, tour plans, field work/day plans, non-field activity, expenses, reports, leave, delayed/non-reporting flows, and ASP campaign.
- `MainShell` uses bottom navigation for phones and a persistent `NavigationRail` for landscape tablets. This is a strong responsive reference for the new app.
- `AuthService` restores a stored access token and calls `/api/v1/auth/me`; `ApiClient` sends bearer tokens and expires the local session on 401.
- `main.dart` initializes Firebase Core and Firebase Messaging when not running on web.
- Existing Flutter tests cover several service and widget flows, but release/integration coverage remains incomplete.
- Mock JSON assets remain in the project. `HomePage` can fall back to dashboard mock data when the API fails; this must not become production behavior in teamSFM.

## Verified PHP MVC findings

Evidence includes `app/Routes/api_v1.php`, controllers, models, middleware, services, framework classes, and `docs/*.md`.

- Active API route file covers health, authentication, dashboard, expenses, leaves, reports, POB/SOB, ASP campaign, tour plans, day plans, routes/customers, price list, and non-field activities.
- Business routes use authentication plus employee-access middleware.
- `DayPlanModel` contains substantial validation and transaction-backed business rules: date restrictions, employee/division ownership, route/customer validation, activity constraints, remarks limits, and submit workflow.
- Authentication uses RS256 access JWTs with a short lifetime documented as up to 30 minutes.
- Active initial-release flow has login, `/auth/me`, and logout endpoints, but logout is client-side and issued JWTs remain valid until expiry. Refresh-token issuance, rotation, revocation, and token reuse detection are not active.
- Legacy refresh/logout implementation remains documented and retained in inactive code; it must not be assumed to be production-compatible without a deliberate backend change.
- Structured response/error handling, request IDs, validation, database abstraction, and employee authorization are present.

## Verified legacy WebView findings

The legacy directory contains at least these modules: login, dashboard, tour plans, day plans, route/customer selection, listed and unlisted customers, POB/SOB, ASP campaign, price list, daily expenses, non-field activity, reports/downloads, onboarding, and work-with flows.

Important reference files include `login.php`, `dashboard.php`, `tour-plans.php`, `dayplan.php`, `dayplan-details.php`, `pob-sob.php`, `pob-sob-add.php`, `price-list.php`, `daily-expenses.php`, `non-field-activity.php`, `route.php`, and `inc/header.php`.

The legacy UI directly embeds Oracle-oriented PHP query/business logic and session state. It is a functional reference, not a suitable React Native implementation source. Existing links and forms should be reconciled with the API contract before migration.

## Major risks and gaps

1. teamSFM must not reproduce the active JWT logout limitation without an approved security decision.
2. The Flutter app and backend use older SDL branding; approved SFM logo assets are not yet verified.
3. Firebase release configuration, Android signing, notification permission behavior, and background location feasibility require validation.
4. Legacy and Flutter workflows may differ; day-plan, route/customer, expense, and order rules need scenario-level parity tests.
5. The new app must be online-first and must not carry over mock fallback, offline queues, or sync UI.

## Phase 1 recommendation

Create a JavaScript Expo Development Build with Expo Router, Redux Toolkit, TanStack Query, Axios, SecureStore, AsyncStorage, Firebase Messaging, and location/task support only after compatibility checks. Keep the backend unchanged until the refresh-token and logout requirements are approved. Proposed Android package identifier: `com.sdlindia.teamsfm`; this requires owner approval before finalizing.
