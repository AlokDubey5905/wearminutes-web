# WearMinutes Web

WearMinutes is a responsive React application for discovering nearby shops in Kanpur, browsing products, placing orders, and following delivery progress. The frontend also provides separate workspaces for vendors, delivery partners, and administrators.

## Screenshots

The screenshots below use fictional demo content and do not contain real account credentials or API keys. The live-map canvas is not captured because it depends on an environment-specific Google Maps key and live map service.

<table>
  <tr>
    <td><strong>Sign in</strong><br><img src="docs/screenshots/sign-in.png" alt="WearMinutes sign-in screen" width="100%"></td>
    <td><strong>Create account</strong><br><img src="docs/screenshots/create-account.png" alt="WearMinutes account registration screen" width="100%"></td>
  </tr>
  <tr>
    <td><strong>Shop discovery</strong><br><img src="docs/screenshots/customer-shops.png" alt="Customer shop discovery page" width="100%"></td>
    <td><strong>Shop and product details</strong><br><img src="docs/screenshots/shop-details.png" alt="Shop detail page with products and cart" width="100%"></td>
  </tr>
  <tr>
    <td><strong>Checkout cart</strong><br><img src="docs/screenshots/checkout-cart.png" alt="Customer cart with order total and delivery address" width="100%"></td>
    <td><strong>Order history</strong><br><img src="docs/screenshots/order-history.png" alt="Customer order history page" width="100%"></td>
  </tr>
  <tr>
    <td><strong>Order details</strong><br><img src="docs/screenshots/order-details.png" alt="Order details with line items, payment, delivery status, and address" width="100%"></td>
    <td><strong>Vendor studio</strong><br><img src="docs/screenshots/vendor-dashboard.png" alt="Vendor dashboard for shop and inventory management" width="100%"></td>
  </tr>
  <tr>
    <td><strong>Delivery partner workspace</strong><br><img src="docs/screenshots/delivery-dashboard.png" alt="Delivery partner tasks and delivery controls" width="100%"></td>
    <td><strong>Admin operations</strong><br><img src="docs/screenshots/admin-dashboard.png" alt="Admin operations dashboard" width="100%"></td>
  </tr>
</table>

## Features

### Customers

- Discover shops near the current location; Kanpur coordinates are used if location permission is unavailable.
- Open each shop on its own page and navigate with the browser Back button.
- Browse products using server-side pagination (12 products per page).
- Add products from a shop to the cart and place a cash-on-delivery order.
- Visit the **Orders** navigation page to see order history.
- Open an order to view line items, amount breakdown, payment mode and status, delivery status, and delivery address.
- View delivery tracking on a Google Map when a courier's location and a valid Maps API key are available.

### Vendors

- Register and manage shops.
- Add products to a selected shop and browse inventory with pagination.
- Review orders and handle orders that need a delivery decision.

### Delivery partners

- View, claim, and progress assigned delivery tasks.
- Share the device location while the delivery workspace is active.
- Confirm delivery using the customer OTP.

### Administrators

- Review recent orders and delivery escalations.
- Mark admin-arranged deliveries as picked up or delivered.
- Review platform wallet credits.

## High-level design

```mermaid
flowchart LR
    Browser["Browser"]
    App["React App shell<br/>session, navigation, wallet, notices"]
    Auth["AuthPage<br/>sign in / registration"]
    Customer["Customer workspace<br/>shops, products, cart,<br/>orders, tracking"]
    Vendor["Vendor workspace<br/>shops, inventory, orders"]
    Delivery["Delivery workspace<br/>tasks, location, OTP"]
    Admin["Admin workspace<br/>orders, escalations, wallet"]
    Api["src/api.ts<br/>typed fetch client + bearer token"]
    Service["WearMinutes REST service"]
    Database[("PostgreSQL")]
    Events[["Kafka events"]]
    Maps["Google Maps JavaScript API"]

    Browser --> App
    App --> Auth
    App --> Customer
    App --> Vendor
    App --> Delivery
    App --> Admin
    Customer --> Api
    Vendor --> Api
    Delivery --> Api
    Admin --> Api
    Api -->|"HTTP / JSON + JWT"| Service
    Service --> Database
    Service <--> Events
    Customer -->|"Maps key + courier coordinates"| Maps
```

### Frontend structure

```text
src/
├── App.tsx             App shell, auth, role dashboards, and customer pages
├── LiveTrackingMap.tsx Google Maps loader, courier/destination markers, movement animation
├── api.ts              API client, request/response types, login helpers, currency formatting
├── main.tsx            React application entry point
└── style.css           Shared layout, components, responsive styles
```

The application is a React SPA. `App.tsx` owns the authenticated session and selects a dashboard by role. The customer workspace contains shop discovery, product browsing, cart/checkout, order history, order details, and tracking. Vendor, delivery, and admin workspaces are separate role-specific views.

`api.ts` is the frontend's HTTP boundary: it sends JSON requests, attaches the stored JWT as a bearer token, and converts non-success responses into errors for the UI. Business rules, persistence, inventory checks, authorization, checkout, and delivery-task processing belong to the backend; the frontend does not connect directly to PostgreSQL or Kafka.

### Navigation and routes

Customer navigation uses the browser History API (no routing package):

| Path | View |
| --- | --- |
| `/` | Sign-in when logged out; customer shop discovery or the signed-in role's workspace |
| `/shops/:shopId` | Shop details and paginated products |
| `/orders` | Customer order history |
| `/orders/:orderId` | Customer order details |

Shop and order links update browser history so Back and Forward work. Role dashboards use `/` and are selected after authentication. Configure SPA fallback/rewrite rules on static hosting so these nested customer URLs serve `index.html`.

### Main data flow

```mermaid
sequenceDiagram
    actor Customer
    participant UI as React customer workspace
    participant Client as api.ts
    participant API as REST service
    participant DB as PostgreSQL

    Customer->>UI: Sign in
    UI->>Client: POST role login
    Client->>API: JSON credentials
    API-->>Client: JWT + user role/id
    Client-->>UI: Store session and render customer workspace
    Customer->>UI: Open a shop
    UI->>Client: GET shop products page
    Client->>API: Request with bearer JWT
    API->>DB: Read shop inventory
    DB-->>API: Paginated products
    API-->>UI: Product page
    Customer->>UI: Place order
    UI->>Client: POST checkout
    Client->>API: Cart, delivery address, payment mode
    API->>DB: Validate stock and persist order/items
    API-->>UI: Created order
```

Order detail data comes from the authenticated customer order-details endpoint. The response includes the order, item snapshots (with available product presentation fields), and delivery-task status. The server verifies ownership before returning details.

## API integration

Set `VITE_API_BASE_URL` to the backend base URL. The client calls these backend API families:

| Area | Frontend usage |
| --- | --- |
| Authentication | `/api/{customer,vendor,delivery,admin}/users/login` and role registration endpoints |
| Customer shops | `/api/customer/shops` |
| Customer products | `/api/customer/products/shop/{shopId}/page` |
| Checkout and orders | `/api/admin/orders/checkout`, `/api/customer/orders`, `/api/customer/orders/{orderId}/details`, `/api/customer/orders/{orderId}/tracking`, and `/api/customer/orders/{orderId}/cancel` |
| Vendor workspace | `/api/vendor/shops/**`, `/api/vendor/products/**`, and `/api/vendor/orders` |
| Delivery workspace | `/api/delivery/tasks/**` |
| Admin workspace | `/api/admin/orders/**` and `/api/wallet` |

All authenticated API requests include `Authorization: Bearer <token>`. Backend authorization remains the source of truth; hiding a role's UI in the browser is not access control.

## Local development

### Requirements

- Node.js 20.19+ or 22.12+ and npm (Vite 7 runtime requirement).
- The WearMinutes backend running and reachable at the configured API URL.
- PostgreSQL and other backend dependencies running as required by the service.
- A Google Maps JavaScript API key with billing and the Maps JavaScript API enabled to render live maps.

### Setup

```powershell
npm ci
Copy-Item .env.example .env.local
```

Edit `.env.local`:

```dotenv
VITE_API_BASE_URL=http://localhost:8082
VITE_GOOGLE_MAPS_API_KEY=your-google-maps-javascript-api-key
```

Keep `.env.local` private; it is ignored by Git. Restrict a real Maps key by website referrer and enable only the APIs the application needs. Never commit the real key.

Start the development server:

```powershell
npm run dev
```

The default local URL is <http://localhost:5173>.

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run TypeScript project builds and create the production bundle in `dist/` |
| `npm run preview` | Preview the production bundle locally |

## Configuration and runtime behavior

- `VITE_API_BASE_URL`: backend origin; `.env.example` points to `http://localhost:8082`.
- `VITE_GOOGLE_MAPS_API_KEY`: browser key used by `LiveTrackingMap.tsx`. Without it, the tracking panel explains how to enable maps.
- Session token and role/user metadata are stored in browser `localStorage` under `wearminutes-token` and `wearminutes-session`.
- Customer location is requested through the browser Geolocation API. If it is unavailable or denied, the app uses the Kanpur city-centre fallback.
- While a customer is viewing active tracking, the app refreshes order tracking data every five seconds. Courier marker movement is animated between received locations.
- Product and vendor inventory pagination is server-driven; the customer UI requests 12 products per page.
- Layouts adapt for narrower screens through the shared stylesheet.
