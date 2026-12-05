# Society Ledger – interface update

This update is applied to the original Next.js + Sanity application. It is not a standalone prototype.

## What changed

- Simplified the desktop navigation into five primary destinations for administrators: Home, Flats, Payments, Expenses and Reports.
- Moved less-frequent administrator tools into a clearly named More menu: Maintenance bills, Cash & Bank, Activity history, Users & access, and Rates & settings.
- Simplified staff navigation while keeping Receive payment, Flats, Receipts and Cash & deposit accessible.
- Renamed visible invoice navigation and page labels to **Maintenance bills** without changing internal route names, Sanity document types, or invoice identifiers.
- Improved spacing, typography, contrast, touch target sizes, card styling, and small-screen layouts.
- Widened the desktop workspace while retaining compact mobile layouts.
- Kept the existing server actions, Sanity schemas, authentication, role checks, ledger calculations, individual flat rates, receipts, PDF/Urdu receipt generation, audit history, invoices, reports, PWA files, and tests.

## Important

- Existing routes and stored data structures are intentionally preserved. Existing deployments should not need a data migration for these interface changes.
- The ZIP contains the complete project source, including `package.json`, `package-lock.json`, `sanity/`, `app/`, `components/`, `lib/`, `tests/`, `scripts/`, `public/`, and `.env.example`.
- No production credentials are included. Configure environment variables from `.env.example` before running or deploying.
- The project could not be built or tested in this execution environment because npm dependency installation could not reach `registry.npmjs.org` (network DNS returned `EAI_AGAIN`). Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` in your development environment before deployment.
