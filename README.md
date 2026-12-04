# Order & Stock Management Application

Fullstack Wholesale Order & Stock Management system built with **Django 5.2 + Django REST Framework** (backend API), **MySQL 8.0** (primary database with InnoDB row-level locking), and **React 18 + TypeScript + Tailwind CSS + TanStack Query** (frontend SPA).

> [!NOTE]
> Both the Django REST API (`backend-django/`, 39/39 `pytest` tests passing on MySQL 8.0) and the React + TypeScript frontend (`frontend-react/`, Vite + Tailwind CSS + Vitest tests) are complete and verified.

---

## Repository Structure

```text
Order & Stock Management Application/
├── backend-django/
│   ├── config/                  # Django settings, MySQL/PyMySQL init, URLs, Swagger/OpenAPI
│   ├── apps/
│   │   ├── core/                # Shared RBAC permissions, custom error handler, pagination, seed_data
│   │   ├── accounts/            # JWT login, token refresh, /api/auth/me/
│   │   ├── catalog/             # Product catalogue & append-only StockAdjustments
│   │   ├── customers/           # Customer CRUD & soft-deactivation
│   │   └── orders/              # Orders, OrderItems, OrderSequence, & append-only OrderHistory
│   ├── tests/                   # Pytest + Django TransactionTestCase concurrency test suite
│   ├── .env.example             # Environment variables template
│   ├── pytest.ini               # Pytest configuration
│   ├── requirements.txt         # Pinned Python dependencies
│   └── schema.yml               # Exported OpenAPI 3.0 schema
├── frontend-react/              # React 18 + TypeScript + Tailwind CSS + TanStack Query SPA
│   ├── src/
│   │   ├── api/                 # Axios JWT client (with refresh interceptor) & typed endpoints
│   │   ├── components/          # AppLayout, OrderBuilderModal, StatusBadge, Skeletons
│   │   ├── context/             # AuthContext (role helpers) & ToastContext (insufficient_stock alerts)
│   │   ├── pages/               # LoginPage, ProductsPage, CustomersPage, OrdersPage, OrderDetailPage
│   │   └── test/                # Vitest + React Testing Library component/integration tests
│   ├── package.json
│   └── vite.config.ts           # Vite dev proxy (/api -> http://127.0.0.1:8000) & Vitest config
└── README.md
```

---

## Tech Stack

- **Backend**: Python 3.14, Django 5.2, Django REST Framework, `djangorestframework-simplejwt` (JWT), `django-filter`, `drf-spectacular` (OpenAPI 3 + Swagger UI + ReDoc), `django-cors-headers`, `PyMySQL` + `cryptography`, `pytest` + `pytest-django`
- **Frontend**: React 18, TypeScript, Vite, React Router, TanStack Query, Axios, Tailwind CSS, Lucide React, Vitest + React Testing Library
- **Primary Database**: MySQL 8.0 (InnoDB, `utf8mb4`, `STRICT_TRANS_TABLES`, `READ COMMITTED`)
- **Offline Fallback Database**: SQLite (`DB_ENGINE=sqlite`)

---

## Backend Setup & Running

### 1. Create Virtual Environment & Install Dependencies
```powershell
cd "E:\Order & Stock Management Application\backend-django"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Configure Environment (`.env`)
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```

For **MySQL 8.0** (recommended):
```env
DJANGO_SECRET_KEY=change-me-in-production
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

DB_ENGINE=mysql
DB_NAME=order_stock_db
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_HOST=127.0.0.1
DB_PORT=3306

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Create the MySQL database once:
```sql
CREATE DATABASE IF NOT EXISTS order_stock_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
```

*(For a quick zero-config SQLite run without MySQL, set `DB_ENGINE=sqlite` in `.env`.)*

### 3. Run Migrations, Seed Sample Data & Start Server
```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_data
.\.venv\Scripts\python.exe manage.py runserver
```

### 4. Sample User Logins (Created by `seed_data`)

---

## Frontend Setup & Running (`frontend-react/`)

1. Install dependencies and start the Vite development server (make sure the Django backend is running on `http://127.0.0.1:8000`):
   ```powershell
   cd "E:\Order & Stock Management Application\frontend-react"
   npm install
   npm run dev
   ```
2. Open the app at **http://localhost:5173** (Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`).
3. Run the frontend automated tests and production build check:
   ```powershell
   npm test
   npm run build
   ```

---

### Sample User Logins (Created by `seed_data`)

| Username | Password | Role (Django Group) | Capabilities |
|---|---|---|---|
| `admin` | `AdminPass123!` | `Admin` | Full access to products, stock, customers, all orders, and all status transitions (`confirm`, `ship`, `deliver`, `cancel`) |
| `sales1` | `SalesPass123!` | `Sales User` | View active products only; manage customers; view/create/edit/confirm/cancel **own** orders |
| `sales2` | `SalesPass123!` | `Sales User` | Same as `sales1` (used to verify own-order isolation) |
| `inventory1` | `InventoryPass123!` | `Inventory Manager` | View all products & orders; adjust stock; mark `CONFIRMED` orders as `SHIPPED` (`deliver` returns `403`) |

---

## Running Automated Tests

All backend tests (validation, snapshot pricing, order lifecycle, RBAC permissions, N+1 query checks, Swagger schema, and multi-threaded concurrency tests) run with a single command:

```powershell
cd "E:\Order & Stock Management Application\backend-django"
.\.venv\Scripts\python.exe -m pytest
```

To run against SQLite without a MySQL server:
```powershell
$env:DB_ENGINE="sqlite"; .\.venv\Scripts\python.exe -m pytest
```

### Test Coverage Summary (`tests/`)
- `tests/test_catalog_and_customers.py`: Case-insensitive SKU & email uniqueness, whitespace trimming, invalid price/stock/blank field rejection, product deactivation (`DELETE` returns `405`), manual stock adjustment audit & negative/blank-reason rejection.
- `tests/test_orders_and_lifecycle.py`: Unit price snapshot isolation, server-computed totals (ignoring client-supplied totals/status/order_number), inactive customer/product rejection, idempotent confirm/cancel, multi-item `insufficient_stock` reporting with zero partial deduction, non-draft edit lock (`409`), parametrised invalid transitions across all states, and audit trail verification.
- `tests/test_permissions_and_filtering.py`: `401` unauthenticated checks, complete 3-role RBAC matrix (`403` enforcement including `Inventory Manager` `deliver` denial and `Sales User` own-order/active-product scoping), combined order filters, `django_assert_num_queries` N+1 prevention, Swagger UI/schema, and idempotent `seed_data`.
- `tests/test_concurrency.py`: `TransactionTestCase` multi-threaded barrier tests verifying competing order confirmations on limited stock, simultaneous confirmations of the same order, and parallel negative stock adjustments.

---

## API Documentation (Swagger & OpenAPI)

Once the server is running:
- **Swagger UI**: http://127.0.0.1:8000/api/docs/
- **ReDoc**: http://127.0.0.1:8000/api/redoc/
- **OpenAPI Schema**: http://127.0.0.1:8000/api/schema/ (static export at `backend-django/schema.yml`)

### Key Endpoints

| Method & Path | Purpose |
|---|---|
| `POST /api/auth/login/` | Obtain JWT `access` & `refresh` tokens + user role |
| `POST /api/auth/refresh/` | Refresh JWT access token |
| `GET /api/auth/me/` | Current user profile & role |
| `GET, POST /api/products/` | List (search/filter/paginated) or create products |
| `GET, PUT, PATCH /api/products/{id}/` | Retrieve or update a product (hard delete disabled) |
| `POST /api/products/{id}/deactivate/` | Deactivate a product (`Admin` only) |
| `POST /api/products/{id}/adjust-stock/` | Manual concurrency-safe stock adjustment with reason |
| `GET /api/products/{id}/adjustments/` | Paginated stock adjustment history for a product |
| `GET, POST, PUT, PATCH, DELETE /api/customers/` | Customer CRUD (`DELETE` soft-deactivates via `is_active=False`) |
| `GET, POST /api/orders/` | List (combined search/filters/pagination) or create `DRAFT` order |
| `GET, PUT, PATCH /api/orders/{id}/` | Retrieve or edit `DRAFT` order (frozen after confirmation) |
| `POST /api/orders/{id}/confirm/` | Reserve stock & transition `DRAFT -> CONFIRMED` (idempotent) |
| `POST /api/orders/{id}/ship/` | Transition `CONFIRMED -> SHIPPED` |
| `POST /api/orders/{id}/deliver/` | Transition `SHIPPED -> DELIVERED` (`Admin` only) |
| `POST /api/orders/{id}/cancel/` | Cancel `DRAFT` or `CONFIRMED` (restores stock once if `CONFIRMED`) |
| `GET /api/orders/{id}/history/` | Append-only `OrderHistory` audit trail |

---

## Concurrency, Locking Strategy & Design Decisions

### Locking Strategy (`select_for_update` + `transaction.atomic`)
1. **Atomic Unit of Work**: Every state-changing operation (`confirm_order`, `cancel_order`, `ship_order`, `deliver_order`, `adjust_product_stock`) runs inside `transaction.atomic()`. If any validation or stock check fails, the entire transaction rolls back cleanly.
2. **Order Row Lock & Status Re-Read**: On lifecycle actions, we acquire an exclusive row lock on the `Order` (`Order.objects.select_for_update().get(pk=order_id)`) and **re-read `order.status` after acquiring the lock**. If two threads send `POST /confirm/` on the same order simultaneously, Thread B blocks until Thread A commits, then reads `status == CONFIRMED` and returns idempotently without double-deducting stock or writing a duplicate `OrderHistory` row.
3. **Deterministic PK-Ordered Product Locking**: Before checking or modifying inventory on multi-item orders, we sort involved product IDs in ascending order and run `Product.objects.select_for_update().filter(id__in=sorted_ids).order_by("id")`. Locking rows in a global consistent order eliminates circular wait deadlocks when two concurrent orders share overlapping products in opposite line orders.
4. **Database Isolation & Safety Net**: MySQL sessions are initialized with `READ COMMITTED` + `STRICT_TRANS_TABLES`, ensuring locking reads always inspect the latest committed state without unnecessary gap locks, while DB `CheckConstraint`s (`stock_quantity >= 0`) provide a final database-level invariant.

### Trade-offs
- **Pessimistic (`select_for_update`) vs Optimistic (Version Column / Conditional Update)**: Pessimistic row locking blocks competing transactions on the exact same product rows for the duration of the short transaction (a few milliseconds), guaranteeing linearizable stock checks and multi-item shortage reporting without retry loops. The trade-off is lock wait latency under extreme hot-SKU contention, which is minimal for internal wholesale staff workflows.
- **MySQL 8.0 vs SQLite**: On MySQL 8.0 InnoDB, `select_for_update()` acquires true row-level locks; on SQLite (used only when `DB_ENGINE=sqlite`), `select_for_update()` is a no-op and SQLite serializes writes at the database-file level (`BEGIN IMMEDIATE`).

### Walkthrough Design Notes
- **What happens if the server crashes mid-confirmation?** Because all stock deductions, the `Order.status` update, and the `OrderHistory` insert execute inside a single `transaction.atomic()` block, the database automatically rolls back any partial work upon connection drop/crash — stock is never deducted without the order moving to `CONFIRMED`.
- **How to extend for partial shipments?** Replace the single order-level `SHIPPED`/`DELIVERED` flags with a `Shipment` + `ShipmentItem(order_item, quantity_shipped)` model, track `quantity_fulfilled` on `OrderItem`, derive `PARTIALLY_SHIPPED` vs `SHIPPED` from `sum(quantity_shipped) < quantity`, and ensure stock continues to be reserved at `CONFIRMED` while cancellation of unshipped remainder only restores `quantity - quantity_shipped`.
