import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  api, CustomerOrderDetails, login, money, Order, PageResponse, Product, register, Role, Shop, Task, Tracking, VendorOrder, Wallet,
} from "./api";
import LiveTrackingMap from "./LiveTrackingMap";

type Session = { role: Role; userId: string; email: string };
type ShopResult = { shop: Shop; distanceKm: number; estimatedDeliveryMinutes: number };
type ShopFeed = { open: boolean; city: string; timezone: string; opensAt: string; closesAt: string; shops: ShopResult[] };
type CartLine = { product: Product; quantity: number };

const roles: Role[] = ["CUSTOMER", "VENDOR", "DELIVERY", "ADMIN"];
const kanpur = { latitude: 26.4499, longitude: 80.3319 };
const productPageSize = 12;

function routeShopId() {
  const match = window.location.pathname.match(/^\/shops\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

function routeOrderId() {
  const match = window.location.pathname.match(/^\/orders\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(() => {
    const token = localStorage.getItem("wearminutes-token");
    const raw = localStorage.getItem("wearminutes-session");
    return token && raw ? JSON.parse(raw) as Session : null;
  });
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const handlePopState = () => setCurrentPath(window.location.pathname);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function navigateCustomerPage(path: string, state: { shopId: number } | null = null) {
    window.history.pushState(state, "", path);
    setCurrentPath(path);
  }

  const refreshWallet = useCallback(async () => {
    if (!session) return;
    try { setWallet(await api<Wallet>("/api/wallet")); } catch { setWallet(null); }
  }, [session]);

  useEffect(() => { void refreshWallet(); }, [refreshWallet]);

  function signOut() {
    localStorage.removeItem("wearminutes-token");
    localStorage.removeItem("wearminutes-session");
    setSession(null);
    setWallet(null);
  }

  async function onAuth(role: Role, email: string, password: string, form: Record<string, string>, creating: boolean) {
    setBusy(true);
    setNotice("");
    try {
      if (creating) {
        await register(role, { ...form, email, password });
        setNotice("Account created. Sign in to continue.");
        return;
      }
      const result = await login(role, email, password);
      const next = { role: result.role, userId: result.userId, email };
      localStorage.setItem("wearminutes-token", result.token);
      localStorage.setItem("wearminutes-session", JSON.stringify(next));
      if (result.role === "CUSTOMER") {
        window.history.replaceState(null, "", "/");
        setCurrentPath("/");
      }
      setSession(next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not authenticate.");
    } finally { setBusy(false); }
  }

  async function run<T>(action: () => Promise<T>, success?: (value: T) => void) {
    setBusy(true);
    setNotice("");
    try {
      const result = await action();
      success?.(result);
      await refreshWallet();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The request failed.");
    } finally { setBusy(false); }
  }

  if (!session) {
    return <AuthPage busy={busy} notice={notice} onSubmit={onAuth} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}><span className="brand-mark">W</span> wearminutes</a>
        {session.role === "CUSTOMER" && <nav className="main-nav" aria-label="Customer navigation">
          <button className={!currentPath.startsWith("/orders") ? "active" : ""} aria-current={!currentPath.startsWith("/orders") ? "page" : undefined} onClick={() => navigateCustomerPage("/")}>Shops</button>
          <button className={currentPath.startsWith("/orders") ? "active" : ""} aria-current={currentPath.startsWith("/orders") ? "page" : undefined} onClick={() => navigateCustomerPage("/orders")}>Orders</button>
        </nav>}
        <div className="top-actions">
          <span className="role-pill">{session.role}</span>
          {wallet && <span className="wallet-chip">Wallet {money(wallet.balance)}</span>}
          <button className="button button-quiet" onClick={signOut}>Sign out</button>
        </div>
      </header>
      {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
      <main className="page">
        {session.role === "CUSTOMER" && <CustomerDashboard
          busy={busy}
          run={run}
          setBusy={setBusy}
          currentPath={currentPath}
          navigate={navigateCustomerPage}
        />}
        {session.role === "VENDOR" && <VendorDashboard session={session} busy={busy} run={run} />}
        {session.role === "DELIVERY" && <DeliveryDashboard busy={busy} run={run} />}
        {session.role === "ADMIN" && <AdminDashboard busy={busy} run={run} />}
      </main>
      <footer className="footer">Kanpur · Open daily 6:00 AM–6:00 PM IST · Local shops, delivered today</footer>
    </div>
  );
}

function AuthPage({ busy, notice, onSubmit }: {
  busy: boolean;
  notice: string;
  onSubmit: (role: Role, email: string, password: string, form: Record<string, string>, creating: boolean) => Promise<void>;
}) {
  const [role, setRole] = useState<Role>("CUSTOMER");
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    void onSubmit(role, email, password, { fullName, phoneNumber: phone }, creating);
  }

  return (
    <div className="auth-page">
      <div className="auth-story">
        <a className="brand brand-light" href="#"><span className="brand-mark">W</span> wearminutes</a>
        <div>
          <p className="eyebrow">YOUR NEIGHBOURHOOD, ON YOUR DOORSTEP</p>
          <h1>Good things,<br /><em>closer and faster.</em></h1>
          <p>Discover Kanpur's local shops and get what you need delivered the same day.</p>
        </div>
        <div className="story-foot">01 — Shop local &nbsp;&nbsp; 02 — Delivered today</div>
      </div>
      <section className="auth-card">
        <p className="eyebrow">WELCOME TO WEARMINUTES</p>
        <h2>{creating ? "Create your account" : "Sign in"}</h2>
        <p className="muted">Choose your account type to continue.</p>
        <div className="role-select">
          {roles.map((item) => <button key={item} className={role === item ? "selected" : ""} onClick={() => setRole(item)} type="button">{item}</button>)}
        </div>
        <form onSubmit={submit} className="form-stack">
          {creating && role !== "ADMIN" && <label>Full name<input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>}
          <label>Email address<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {creating && role !== "ADMIN" && <label>Phone number<input required value={phone} onChange={(e) => setPhone(e.target.value)} /></label>}
          <label>Password<input required type="password" autoComplete={creating ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {notice && <p className="form-error">{notice}</p>}
          <button className="button button-primary full" disabled={busy}>{busy ? "Please wait…" : creating ? "Create account" : "Sign in"} <span>→</span></button>
        </form>
        {role !== "ADMIN" && <button className="text-button" onClick={() => setCreating(!creating)}>{creating ? "Already registered? Sign in" : "New here? Create an account"}</button>}
        <p className="fine-print">By continuing, you agree to our terms and privacy policy.</p>
      </section>
    </div>
  );
}

function CustomerDashboard({ busy, run, setBusy, currentPath, navigate }: {
  busy: boolean;
  run: <T>(action: () => Promise<T>, success?: (value: T) => void) => Promise<void>;
  setBusy: (busy: boolean) => void;
  currentPath: string;
  navigate: (path: string, state?: { shopId: number } | null) => void;
}) {
  const [coords, setCoords] = useState(kanpur);
  const [feed, setFeed] = useState<ShopFeed | null>(null);
  const [selectedShopId, setSelectedShopId] = useState<number | null>(routeShopId);
  const [productPageIndex, setProductPageIndex] = useState(0);
  const [productPage, setProductPage] = useState<PageResponse<Product> | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [address, setAddress] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetails, setOrderDetails] = useState<CustomerOrderDetails | null>(null);
  const [orderDetailsLoading, setOrderDetailsLoading] = useState(false);
  const [orderDetailsError, setOrderDetailsError] = useState("");
  const [tracking, setTracking] = useState<Tracking | null>(null);
  const [error, setError] = useState("");
  const selected = feed?.shops.find(({ shop }) => shop.id === selectedShopId)?.shop ?? null;

  const loadShops = useCallback(async (point: typeof kanpur) => {
    setCoords(point);
    try {
      const result = await api<ShopFeed>(`/api/customer/shops?latitude=${point.latitude}&longitude=${point.longitude}`);
      setFeed(result);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not find shops."); }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) { void loadShops(kanpur); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => void loadShops({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => void loadShops(kanpur),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, [loadShops]);

  useEffect(() => {
    void api<Order[]>("/api/customer/orders").then(setOrders).catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    setSelectedShopId(routeShopId());
    setProductPageIndex(0);
  }, [currentPath]);

  useEffect(() => {
    const orderId = routeOrderId();
    if (orderId === null) {
      setOrderDetails(null);
      setOrderDetailsError("");
      setOrderDetailsLoading(false);
      return;
    }

    let cancelled = false;
    setOrderDetails(null);
    setOrderDetailsError("");
    setOrderDetailsLoading(true);
    void api<CustomerOrderDetails>(`/api/customer/orders/${orderId}/details`)
      .then((details) => {
        if (!cancelled) setOrderDetails(details);
      })
      .catch((reason) => {
        if (!cancelled) setOrderDetailsError(reason instanceof Error ? reason.message : "Could not load order details.");
      })
      .finally(() => {
        if (!cancelled) setOrderDetailsLoading(false);
      });
    return () => { cancelled = true; };
  }, [currentPath]);

  useEffect(() => {
    if (!selectedShopId) {
      setProductPage(null);
      return;
    }
    let cancelled = false;
    setProductPage(null);
    void api<PageResponse<Product>>(
      `/api/customer/products/shop/${selectedShopId}/page?page=${productPageIndex}&size=${productPageSize}`,
    ).then((result) => {
      if (!cancelled) {
        setProductPage(result);
        setError("");
      }
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load products.");
    });
    return () => { cancelled = true; };
  }, [selectedShopId, productPageIndex]);

  useEffect(() => {
    if (!tracking) return;
    const timer = window.setInterval(() => {
      void api<Tracking>(`/api/customer/orders/${tracking.orderId}/tracking`).then(setTracking).catch(() => undefined);
      void api<Order[]>("/api/customer/orders").then(setOrders).catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tracking?.orderId]);

  const subtotal = useMemo(() => cart.reduce((total, line) => total + line.product.price * line.quantity, 0), [cart]);
  const isOrdersRoute = currentPath.startsWith("/orders");
  const showOrders = currentPath === "/orders";
  const showOrderDetails = routeOrderId() !== null;

  function openShop(shop: Shop) {
    navigate(`/shops/${shop.id}`, { shopId: shop.id });
    setSelectedShopId(shop.id);
    setProductPageIndex(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToShops() {
    if (window.history.state?.shopId === selectedShopId) {
      window.history.back();
      return;
    }
    navigate("/");
    setSelectedShopId(null);
    setProductPageIndex(0);
  }

  function addToCart(product: Product) {
    if (product.stockQuantity <= 0) return;
    setCart((current) => {
      const otherShop = current.some((line) => line.product.shopId !== undefined && line.product.shopId !== selectedShopId);
      if (otherShop) return [{ product: { ...product, shopId: selectedShopId ?? undefined }, quantity: 1 }];
      const exists = current.find((line) => line.product.id === product.id);
      return exists
        ? current.map((line) => line.product.id === product.id ? { ...line, quantity: Math.min(line.quantity + 1, product.stockQuantity) } : line)
        : [...current, { product: { ...product, shopId: selectedShopId ?? undefined }, quantity: 1 }];
    });
  }

  async function checkout() {
    if (!cart.length || !address.trim()) { setError("Enter a delivery address and add products to your cart."); return; }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ order: Order }>("/api/admin/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map(({ product, quantity }) => ({ productId: product.id, quantity })),
          paymentMode: "COD",
          deliveryAddress: address,
          deliveryLatitude: coords.latitude,
          deliveryLongitude: coords.longitude,
        }),
      });
      setCart([]);
      const order = await api<Order>(`/api/customer/orders/${result.order.id}`);
      setOrders((all) => [order, ...all]);
      const live = await api<Tracking>(`/api/customer/orders/${order.id}/tracking`);
      setTracking(live);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!isOrdersRoute && !selected && <section className="hero-panel">
        <div><p className="eyebrow">KANPUR · SAME-DAY DELIVERY</p><h1>Your neighbourhood,<br /><em>delivered today.</em></h1>
          <p>Discover independent local shops, handpicked for your area.</p></div>
        <div className="hero-art"><div className="sun" /><div className="hero-bag">✦</div><span>Made nearby<br />for you</span></div>
      </section>}
      {!isOrdersRoute && <>
        <div className="location-strip">
          {selected ? <button className="text-button back-to-shops" onClick={backToShops}>← All nearby shops</button> : (
            <>
              <div><span className="pin">⌖</span><strong>Delivering to</strong> {feed?.city ?? "Kanpur"} <small>· {coords.latitude.toFixed(3)}, {coords.longitude.toFixed(3)}</small></div>
              <button className="text-button" onClick={() => navigator.geolocation?.getCurrentPosition(
                (position) => void loadShops({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
                () => setError("Location access was denied. Using the Kanpur city centre."),
              )}>Use current location ↗</button>
            </>
          )}
        </div>
        {error && <p className="form-error">{error}</p>}
      </>}
      {showOrderDetails ? <CustomerOrderDetailsPage
        details={orderDetails}
        loading={orderDetailsLoading}
        error={orderDetailsError}
        onBack={() => navigate("/orders")}
        onTrack={(orderId) => void api<Tracking>(`/api/customer/orders/${orderId}/tracking`).then(setTracking)}
      /> : showOrders ? <section className="orders-page">
        <div className="section-heading"><div><p className="eyebrow">YOUR ORDERS</p><h1>Order history</h1></div></div>
        {orders.map((order) => <div className="order-row" key={order.id}>
          <div><a className="order-id-link" href={`/orders/${order.id}`} onClick={(event) => {
            event.preventDefault();
            navigate(`/orders/${order.id}`);
          }}>Order #{order.id}</a><p>{new Date(order.createdAt).toLocaleString()}</p></div>
          <span className={`status status-${order.orderStatus.toLowerCase()}`}>{order.orderStatus.replaceAll("_", " ")}</span>
          {order.orderStatus !== "DELIVERED" && order.orderStatus !== "CANCELLED" && <>
            <button className="text-button" onClick={() => void api<Tracking>(`/api/customer/orders/${order.id}/tracking`).then(setTracking)}>Track order ↗</button>
            <button className="text-button danger-text" onClick={() => void run(
              () => api<Order>(`/api/customer/orders/${order.id}/cancel`, { method: "POST" }),
              (cancelled) => setOrders((all) => all.map((item) => item.id === cancelled.id ? cancelled : item)),
            )}>Cancel</button>
          </>}
        </div>)}
        {!orders.length && <p className="muted">Your placed orders will show here.</p>}
      </section> : feed && !feed.open ? <section className="closed-card"><span className="closed-icon">☾</span><p className="eyebrow">WE'RE CLOSED RIGHT NOW</p><h2>We'll be back at 6:00 AM</h2><p>WearMinutes is open daily from 6:00 AM to 6:00 PM IST. Come back tomorrow for local favourites.</p></section> : (
        <div className="customer-layout">
          <section className="content-column">
            {selected ? <>
              <section className="shop-page-heading">
                <p className="eyebrow">SHOP</p>
                <h1>{selected.shopName}</h1>
                <p>{selected.address}{selected.city ? ` · ${selected.city}` : ""}</p>
              </section>
              <section className="products-section shop-products">
                <div className="section-heading"><div><p className="eyebrow">BROWSE THE COLLECTION</p><h2>Products</h2></div>
                  {productPage && <span className="muted">{productPage.totalElements} items</span>}
                </div>
                {!productPage ? <p className="muted">Loading products…</p> : productPage.empty ? (
                  <div className="empty-state">This shop hasn’t added any products yet.</div>
                ) : <>
                  <div className="product-grid">
                    {productPage.content.map((product) => <article className="product-card" key={product.id}>
                      <div className="product-image">{product.imageUrl ? <img src={product.imageUrl} alt={product.title} /> : <span>✦</span>}</div>
                      <h3>{product.title}</h3><p className="muted">{product.fabric || product.color || "Local pick"}</p>
                      <div className="product-buy"><strong>{money(product.price)}</strong><button className="button button-small" disabled={product.stockQuantity <= 0} onClick={() => addToCart(product)}>{product.stockQuantity <= 0 ? "Sold out" : "Add +"}</button></div>
                    </article>)}
                  </div>
                  {productPage.totalPages > 1 && <nav className="pagination" aria-label="Product pages">
                    <button className="button button-outline" disabled={productPage.first} onClick={() => setProductPageIndex((page) => page - 1)}>Previous</button>
                    <span>Page {productPage.number + 1} of {productPage.totalPages}</span>
                    <button className="button button-outline" disabled={productPage.last} onClick={() => setProductPageIndex((page) => page + 1)}>Next</button>
                  </nav>}
                </>}
              </section>
            </> : <>
              <div className="section-heading"><div><p className="eyebrow">NEAR YOU</p><h2>Shops for today</h2></div><span className="muted">Delivery estimates include travel and preparation</span></div>
              <div className="shop-grid">
                {(feed?.shops ?? []).map(({ shop, distanceKm, estimatedDeliveryMinutes }, index) => (
                  <button key={shop.id} className="shop-card" onClick={() => openShop(shop)} aria-label={`View ${shop.shopName}`}>
                    <div className={`shop-illustration illustration-${index % 4}`}><span>{shop.shopName.slice(0, 1).toUpperCase()}</span></div>
                    <div className="shop-card-body"><div className="shop-name-row"><h3>{shop.shopName}</h3><span className="arrow-circle">↗</span></div>
                      <p>{shop.address}</p><div className="shop-meta"><span>◷ {Math.ceil(estimatedDeliveryMinutes / 60)}h estimate</span><span>{distanceKm.toFixed(1)} km</span></div></div>
                  </button>
                ))}
                {feed && !feed.shops.length && <div className="empty-state">No shops with delivery coordinates are available for this location yet.</div>}
              </div>
            </>}
          </section>
          <aside className="cart-card"><div className="cart-heading"><div><p className="eyebrow">YOUR BASKET</p><h2>Cart <span>{cart.reduce((sum, item) => sum + item.quantity, 0)}</span></h2></div><span className="cart-bag">▱</span></div>
            {!cart.length ? <div className="cart-empty"><span>✳</span><p>Your basket is waiting<br />for something lovely.</p></div> : <>
              {cart.map(({ product, quantity }) => <div className="cart-item" key={product.id}><div><strong>{product.title}</strong><small>{quantity} × {money(product.price)}</small></div><div className="quantity"><button onClick={() => setCart((all) => all.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity - 1 } : line).filter((line) => line.quantity > 0))}>−</button><span>{quantity}</span><button onClick={() => addToCart(product)}>+</button></div></div>)}
              <label className="address-field">Delivery address<textarea rows={2} placeholder="House, street, locality, Kanpur" value={address} onChange={(event) => setAddress(event.target.value)} /></label>
              <div className="price-line"><span>Items subtotal</span><span>{money(subtotal)}</span></div><div className="price-line"><span>Delivery</span><span>{money(100)}</span></div><div className="price-line total-line"><strong>Total</strong><strong>{money(subtotal + 100)}</strong></div>
              <p className="checkout-note">Cash on delivery · Pay when your order arrives</p><button className="button button-primary full" disabled={busy} onClick={() => void checkout()}>{busy ? "Placing order…" : "Place COD order"} <span>→</span></button>
            </>}
          </aside>
        </div>
      )}
      {tracking && <div className="tracking-banner"><div><p className="eyebrow">ORDER #{tracking.orderId}</p><strong>{tracking.orderStatus === "ACCEPTED" && !tracking.deliveryPartnerName ? "Searching for delivery partner" : tracking.orderStatus.replaceAll("_", " ")}</strong><p>{tracking.deliveryPartnerName ? `Courier: ${tracking.deliveryPartnerName}` : "We'll update the map as soon as a courier is assigned."}</p></div>
        {tracking.destinationLatitude && tracking.destinationLongitude && <a className="button button-outline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&origin=${tracking.deliveryPartnerLatitude ?? ""},${tracking.deliveryPartnerLongitude ?? ""}&destination=${tracking.destinationLatitude},${tracking.destinationLongitude}`}>Open map ↗</a>}
        <button className="close-tracking" onClick={() => setTracking(null)}>×</button></div>}
      {tracking && <LiveTrackingMap tracking={tracking} />}
    </>
  );
}

function CustomerOrderDetailsPage({ details, loading, error, onBack, onTrack }: {
  details: CustomerOrderDetails | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onTrack: (orderId: number) => void;
}) {
  if (loading) return <p className="muted">Loading order details…</p>;
  if (error) return <section className="orders-page"><p className="form-error">{error}</p><button className="text-button" onClick={onBack}>← All orders</button></section>;
  if (!details) return null;

  const { order, items, deliveryStatus } = details;
  const productSubtotal = order.productSubtotal ?? order.totalAmount - (order.deliveryFee ?? 0);
  const deliveryLabel = deliveryStatus?.replaceAll("_", " ")
    ?? (order.orderStatus === "CANCELLED" ? "CANCELLED" : "AWAITING ASSIGNMENT");

  return <section className="order-detail-page">
    <button className="text-button" onClick={onBack}>← All orders</button>
    <div className="section-heading order-detail-heading">
      <div><p className="eyebrow">ORDER DETAILS</p><h1>Order #{order.id}</h1><p className="muted">Placed {new Date(order.createdAt).toLocaleString()}</p></div>
      <span className={`status status-${order.orderStatus.toLowerCase()}`}>{order.orderStatus.replaceAll("_", " ")}</span>
    </div>
    <div className="order-detail-grid">
      <section className="panel order-items-panel">
        <h2>Products</h2>
        {items.map((item) => <article className="order-line-item" key={item.productId}>
          {item.imageUrl ? <img src={item.imageUrl} alt={item.title} /> : <div className="order-line-placeholder">✦</div>}
          <div className="order-line-info">
            <strong>{item.title}</strong>
            {(item.fabric || item.color) && <span>{[item.fabric, item.color].filter(Boolean).join(" · ")}</span>}
            <span>Qty {item.quantity} × {money(item.unitPrice)}</span>
          </div>
          <strong className="order-line-total">{money(item.quantity * item.unitPrice)}</strong>
        </article>)}
        {!items.length && <p className="muted">Product details are unavailable for this order.</p>}
      </section>
      <div className="order-detail-side">
        <section className="panel order-summary-panel">
          <h2>Payment & delivery</h2>
          <div className="detail-row"><span>Items subtotal</span><strong>{money(productSubtotal)}</strong></div>
          <div className="detail-row"><span>Delivery fee</span><strong>{money(order.deliveryFee ?? 0)}</strong></div>
          <div className="detail-row detail-total"><span>Total amount</span><strong>{money(order.totalAmount)}</strong></div>
          <div className="detail-row"><span>Payment mode</span><strong>{order.paymentMode.replaceAll("_", " ")}</strong></div>
          <div className="detail-row"><span>Payment status</span><span className={`status status-${order.paymentStatus.toLowerCase()}`}>{order.paymentStatus.replaceAll("_", " ")}</span></div>
          <div className="detail-row"><span>Delivery status</span><span className="status">{deliveryLabel}</span></div>
          {order.orderStatus !== "DELIVERED" && order.orderStatus !== "CANCELLED" && <button className="button button-outline full" onClick={() => onTrack(order.id)}>Track order on map</button>}
        </section>
        <section className="panel delivery-address-panel">
          <h2>Delivery address</h2>
          <p>{order.deliveryAddress || "No delivery address provided."}</p>
        </section>
      </div>
    </div>
  </section>;
}

function VendorDashboard({ session, busy, run }: {
  session: Session;
  busy: boolean;
  run: <T>(action: () => Promise<T>, success?: (value: T) => void) => Promise<void>;
}) {
  const [shops, setShops] = useState<Shop[]>([]);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [shopId, setShopId] = useState("");
  const [shopForm, setShopForm] = useState({ shopName: "", ownerName: "", phoneNumber: "", address: "", city: "Kanpur", state: "Uttar Pradesh", pincode: "", latitude: "", longitude: "" });
  const [productForm, setProductForm] = useState({ title: "", fabric: "", color: "", price: "", stockQuantity: "", imageUrl: "" });
  const [inventory, setInventory] = useState<PageResponse<Product> | null>(null);
  const [inventoryPageIndex, setInventoryPageIndex] = useState(0);
  const load = useCallback(async () => {
    const [myShops, myOrders] = await Promise.all([
      api<Shop[]>(`/api/vendor/shops/vendor/${session.userId}`),
      api<VendorOrder[]>("/api/vendor/orders"),
    ]);
    setShops(myShops);
    setOrders(myOrders);
    if (!shopId && myShops[0]) setShopId(String(myShops[0].id));
  }, [session.userId, shopId]);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  useEffect(() => {
    if (!shopId) {
      setInventory(null);
      return;
    }
    let cancelled = false;
    setInventory(null);
    void api<PageResponse<Product>>(
      `/api/vendor/products/shop/${shopId}/page?page=${inventoryPageIndex}&size=${productPageSize}`,
    ).then((result) => {
      if (!cancelled) setInventory(result);
    }).catch(() => {
      if (!cancelled) setInventory(null);
    });
    return () => { cancelled = true; };
  }, [shopId, inventoryPageIndex]);

  async function createShop(event: FormEvent) {
    event.preventDefault();
    await run(() => api<Shop>("/api/vendor/shops", { method: "POST", body: JSON.stringify({
      ...shopForm, latitude: Number(shopForm.latitude), longitude: Number(shopForm.longitude),
    }) }), async () => { await load(); setShopForm({ shopName: "", ownerName: "", phoneNumber: "", address: "", city: "Kanpur", state: "Uttar Pradesh", pincode: "", latitude: "", longitude: "" }); });
  }
  async function createProduct(event: FormEvent) {
    event.preventDefault();
    await run(() => api<Product>("/api/vendor/products", { method: "POST", body: JSON.stringify({
      ...productForm, shopId: Number(shopId), price: Number(productForm.price), stockQuantity: Number(productForm.stockQuantity),
    }) }), async () => {
      setProductForm({ title: "", fabric: "", color: "", price: "", stockQuantity: "", imageUrl: "" });
      setInventoryPageIndex(0);
      setInventory(await api<PageResponse<Product>>(
        `/api/vendor/products/shop/${shopId}/page?page=0&size=${productPageSize}`,
      ));
    });
  }
  async function resolve(orderId: number, action: "FULFILL_WITH_ADMIN_DELIVERY" | "CANCEL") {
    await run(() => api<Order>(`/api/vendor/orders/${orderId}/delivery-resolution`, {
      method: "POST", body: JSON.stringify({ action }),
    }), () => void load());
  }

  return <section className="dashboard">
    <div className="section-heading"><div><p className="eyebrow">VENDOR STUDIO</p><h1>Your shops, your way.</h1></div><p className="muted">Manage shops, products, and delivery decisions.</p></div>
    <div className="two-column">
      <div className="panel"><div className="panel-title"><span>01</span><div><h2>Register a shop</h2><p>Each shop belongs only to your vendor account.</p></div></div>
        <form className="form-grid" onSubmit={(event) => void createShop(event)}>
          <label>Shop name<input required value={shopForm.shopName} onChange={(e) => setShopForm({ ...shopForm, shopName: e.target.value })} /></label>
          <label>Owner name<input required value={shopForm.ownerName} onChange={(e) => setShopForm({ ...shopForm, ownerName: e.target.value })} /></label>
          <label>Phone<input required value={shopForm.phoneNumber} onChange={(e) => setShopForm({ ...shopForm, phoneNumber: e.target.value })} /></label>
          <label>Address<input required value={shopForm.address} onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })} /></label>
          <label>Latitude<input required type="number" step="any" value={shopForm.latitude} onChange={(e) => setShopForm({ ...shopForm, latitude: e.target.value })} /></label>
          <label>Longitude<input required type="number" step="any" value={shopForm.longitude} onChange={(e) => setShopForm({ ...shopForm, longitude: e.target.value })} /></label>
          <label>PIN code<input required value={shopForm.pincode} onChange={(e) => setShopForm({ ...shopForm, pincode: e.target.value })} /></label>
          <button className="button button-primary" disabled={busy}>Add shop →</button>
        </form>
      </div>
      <div className="panel"><div className="panel-title"><span>02</span><div><h2>Add a product</h2><p>Choose one of your shops to manage stock.</p></div></div>
        <label>Shop<select value={shopId} onChange={(e) => { setShopId(e.target.value); setInventoryPageIndex(0); }}><option value="">Select a shop</option>{shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.shopName}</option>)}</select></label>
        <form className="form-grid" onSubmit={(event) => void createProduct(event)}>
          <label>Product name<input required value={productForm.title} onChange={(e) => setProductForm({ ...productForm, title: e.target.value })} /></label>
          <label>Price (₹)<input required type="number" min="0.01" step="0.01" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} /></label>
          <label>Stock<input required type="number" min="0" value={productForm.stockQuantity} onChange={(e) => setProductForm({ ...productForm, stockQuantity: e.target.value })} /></label>
          <label>Image URL<input required type="url" value={productForm.imageUrl} onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })} /></label>
          <label>Fabric<input value={productForm.fabric} onChange={(e) => setProductForm({ ...productForm, fabric: e.target.value })} /></label>
          <label>Color<input value={productForm.color} onChange={(e) => setProductForm({ ...productForm, color: e.target.value })} /></label>
          <button className="button button-primary" disabled={busy || !shopId}>Add product →</button>
        </form>
        <div className="inventory-list">{(inventory?.content ?? []).map((product) => <div className="order-row" key={product.id}><span>{product.title}</span><strong>{product.stockQuantity} left</strong><span>{money(product.price)}</span></div>)}</div>
        {inventory && inventory.totalPages > 1 && <nav className="pagination inventory-pagination" aria-label="Inventory pages">
          <button className="button button-outline" disabled={inventory.first} onClick={() => setInventoryPageIndex((page) => page - 1)}>Previous</button>
          <span>Page {inventory.number + 1} of {inventory.totalPages}</span>
          <button className="button button-outline" disabled={inventory.last} onClick={() => setInventoryPageIndex((page) => page + 1)}>Next</button>
        </nav>}
      </div>
    </div>
    <section className="panel"><div className="panel-title"><span>03</span><div><h2>Orders & delivery</h2><p>Orders with no courier after 10 minutes need your decision.</p></div></div>
      {orders.map(({ order, deliveryStatus }) => <div className="order-row" key={order.id}><div><strong>Order #{order.id}</strong><p>{order.deliveryAddress}</p></div><span className="status">{order.orderStatus.replaceAll("_", " ")}</span><span className="muted">{deliveryStatus?.replaceAll("_", " ") ?? "Searching"}</span>
        {deliveryStatus === "WAITING_VENDOR_DECISION" && <div className="button-row"><button className="button button-small" onClick={() => void resolve(order.id, "FULFILL_WITH_ADMIN_DELIVERY")}>Ask admin to deliver</button><button className="button button-small button-danger" onClick={() => void resolve(order.id, "CANCEL")}>Cancel order</button></div>}
      </div>)}
      {!orders.length && <p className="muted">New orders will appear here after customer payment is confirmed.</p>}
    </section>
  </section>;
}

function DeliveryDashboard({ busy, run }: { busy: boolean; run: <T>(action: () => Promise<T>, success?: (value: T) => void) => Promise<void> }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [otpByTask, setOtpByTask] = useState<Record<number, string>>({});
  const load = useCallback(async () => setTasks(await api<Task[]>("/api/delivery/tasks")), []);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  useEffect(() => {
    if (!navigator.geolocation) return;
    const watcher = navigator.geolocation.watchPosition((position) => {
      void api<void>("/api/delivery/tasks/location", { method: "POST", body: JSON.stringify({
        latitude: position.coords.latitude, longitude: position.coords.longitude,
      }) }).catch(() => undefined);
    });
    return () => navigator.geolocation.clearWatch(watcher);
  }, []);
  async function update(task: Task, status: string) {
    await run(() => api<Task>(`/api/delivery/tasks/${task.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, deliveryOtp: otpByTask[task.id] }),
    }), () => void load());
  }
  return <section className="dashboard"><div className="section-heading"><div><p className="eyebrow">DELIVERY PARTNER</p><h1>Your delivery route.</h1></div><span className="live-dot">Location sharing active</span></div>
    <div className="panel">{tasks.map((task) => <div className="order-row task-row" key={task.id}><div><strong>Order #{task.orderId}</strong><p>Task #{task.id} · {task.status.replaceAll("_", " ")}</p></div>
      {task.status === "UNASSIGNED" && <button className="button button-small" disabled={busy} onClick={() => void run(() => api<Task>(`/api/delivery/tasks/${task.id}/claim`, { method: "POST" }), () => void load())}>Accept delivery</button>}
      {task.status === "ASSIGNED" && <button className="button button-small" disabled={busy} onClick={() => void update(task, "IN_PROGRESS")}>Picked up</button>}
      {task.status === "IN_PROGRESS" && <div className="button-row"><input aria-label="Delivery OTP" placeholder="Customer OTP" value={otpByTask[task.id] ?? ""} onChange={(e) => setOtpByTask({ ...otpByTask, [task.id]: e.target.value })} /><button className="button button-small" disabled={busy || !otpByTask[task.id]} onClick={() => void update(task, "COMPLETED")}>Delivered</button></div>}
    </div>)}
    {!tasks.length && <p className="muted">No delivery tasks assigned yet. Keep location sharing enabled.</p>}</div>
  </section>;
}

function AdminDashboard({ busy, run }: { busy: boolean; run: <T>(action: () => Promise<T>, success?: (value: T) => void) => Promise<void> }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [escalations, setEscalations] = useState<Task[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const load = useCallback(async () => {
    const [allOrders, escalated, summary] = await Promise.all([
      api<Order[]>("/api/admin/orders"),
      api<Task[]>("/api/admin/orders/delivery-escalations"),
      api<Wallet>("/api/wallet"),
    ]);
    setOrders(allOrders);
    setEscalations(escalated);
    setWallet(summary);
  }, []);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  return <section className="dashboard"><div className="section-heading"><div><p className="eyebrow">PLATFORM OPERATIONS</p><h1>Good evening, admin.</h1></div><span className="wallet-chip">Platform wallet {money(wallet?.balance ?? 0)}</span></div>
    <div className="stat-grid"><div className="stat-card"><span>Total orders</span><strong>{orders.length}</strong></div><div className="stat-card"><span>Need attention</span><strong>{escalations.length}</strong></div><div className="stat-card"><span>Service</span><strong>Kanpur · IST</strong></div></div>
    <div className="two-column"><section className="panel"><div className="panel-title"><span>!</span><div><h2>Delivery escalations</h2><p>Unassigned beyond 10 minutes or accepted for admin delivery.</p></div></div>
      {escalations.map((task) => {
        const order = orders.find((item) => item.id === task.orderId);
        return <div className="order-row" key={task.id}><div><strong>Order #{task.orderId}</strong><p>Task #{task.id}</p></div><span className="status">{task.status.replaceAll("_", " ")}</span>
          {task.status === "ADMIN_DELIVERY" && order?.orderStatus === "ACCEPTED" && <button className="button button-small" disabled={busy} onClick={() => void run(
            () => api<Order>(`/api/admin/orders/${task.orderId}/admin-delivery-status?status=OUT_FOR_DELIVERY`, { method: "PATCH" }),
            () => void load(),
          )}>Mark picked up</button>}
          {task.status === "ADMIN_DELIVERY" && order?.orderStatus === "OUT_FOR_DELIVERY" && <button className="button button-small" disabled={busy} onClick={() => void run(
            () => api<Order>(`/api/admin/orders/${task.orderId}/admin-delivery-status?status=DELIVERED`, { method: "PATCH" }),
            () => void load(),
          )}>Mark delivered</button>}
        </div>;
      })}
      {!escalations.length && <p className="muted">No delivery escalations.</p>}
    </section><section className="panel"><div className="panel-title"><span>₹</span><div><h2>Latest wallet credits</h2><p>Vendor, courier, and commission ledger.</p></div></div>
      {(wallet?.transactions ?? []).slice(0, 8).map((transaction) => <div className="order-row" key={transaction.id}><span>{transaction.entryType.replaceAll("_", " ")}</span><span>Order #{transaction.orderId}</span><strong>{money(transaction.amount)}</strong></div>)}
      {!wallet?.transactions.length && <p className="muted">Ledger entries are created when orders are delivered.</p>}
    </section></div>
    <section className="panel"><div className="panel-title"><span>↗</span><div><h2>Recent orders</h2><p>Current platform activity.</p></div><button className="button button-outline" disabled={busy} onClick={() => void run(load)}>Refresh</button></div>
      {orders.slice(0, 15).map((order) => <div className="order-row" key={order.id}><strong>Order #{order.id}</strong><span>{money(order.totalAmount)}</span><span className="status">{order.orderStatus.replaceAll("_", " ")}</span></div>)}
    </section>
  </section>;
}
