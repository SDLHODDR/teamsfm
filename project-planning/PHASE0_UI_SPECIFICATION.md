# Phase 0 UI Specification

## Evidence

Verified references are `D:\projects\psr-mobiapp\lib\views\pages\main_shell.dart`, `home_page.dart`, `core/theme/app_theme.dart`, `assets/images/sdl_logo.png`, Flutter screenshots, and legacy `D:\projects\teamsdl\mobapp\inc\header.php` plus `assets/css/custom.css`.

## Confirmed layout direction

- Phone: compact bottom navigation.
- Tablet landscape: persistent left navigation rail/sidebar.
- Tablet portrait: responsive content layout; exact approved behavior should be confirmed from the mockups.
- Dashboard uses employee context, summary cards, module cards, quick actions, reports, and conditional division-specific items.
- Legacy header uses a branded top bar and compact Bootstrap cards. Flutter provides the stronger tablet/phone behavior reference.

## Branding and visual tokens

- Existing assets use SDL branding and must not be treated as final teamSFM branding.
- Corporate palette is represented in Flutter theme code and legacy CSS, but exact final teamSFM logo/font assets are not yet verified.
- Use approved corporate blue, leaf green, white, light-blue, and light-green surfaces after extracting exact theme constants from approved assets/mockups.
- Do not invent a replacement font. Mark missing logo/font assets as placeholders.

## Screen inventory

Login, splash/session restore, dashboard, employee context, tour plans, day plan/field work, route/customer list and detail, POB/SOB list/form/detail, ASP campaign, price list, expenses, non-field activity, leave, reports, notifications, profile, and approval/status detail.

## Remove from final UI

No sync buttons, pending-sync cards, offline order queues, offline submission screens, or legacy SDL labels. API caching is allowed; offline business submission is not.

## Reusable components

App shell, responsive sidebar/bottom navigation, header, employee card, metric card, module card, status badge, searchable list, date/month selector, form field, validation/error state, loading/empty state, confirmation dialog, and notification row.
