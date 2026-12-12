import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { X, LogOut } from "lucide-react";
import { Logo, Form, hosted, demo, type Row } from "./shared";
import { Landing } from "./Landing";
import "@fontsource-variable/manrope";
import "@fontsource/playfair-display/600.css";
import "@fontsource/playfair-display/600-italic.css";
import "./style.css";
const Dashboard = lazy(() => import("./Dashboard"));
let client: any;
async function auth() {
  if (
    !import.meta.env.VITE_SUPABASE_URL ||
    !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  )
    throw Error("Set Supabase credentials to enable login.");
  client ??= (await import("@supabase/supabase-js")).createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
  return client.auth;
}
const roles: Row = {
  customer: "Customer",
  owner: "Salon owner",
  admin: "Super admin",
};
const query = new URLSearchParams(location.search);
const wait = (
  <div className="wrap animate-pulse py-12">
    Loading StampUp…
    <div className="h-60 mt-4 rounded-3xl bg-white/10" />
  </div>
);
function App() {
  const nav = useNavigate(),
    path = useLocation().pathname.split("/")[1];
  const [modal, set] = useState(query.has("shop") ? "signup" : ""),
    [phone, P] = useState(demo ? sessionStorage.phone || "" : ""),
    [otp, O] = useState(""),
    [shops, S] = useState<Row[]>([]),
    [shop, B] = useState(query.get("shop") || sessionStorage.shop || ""),
    [data, D] = useState<Row>(),
    [toast, T] = useState(""),
    [pending, A] = useState(false);
  const timer = useRef(0),
    busy = useRef(false);
  function notify(msg: string) {
    T(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => T(""), 3800);
  }
  async function guarded(fn: () => Promise<any>) {
    if (busy.current) return;
    busy.current = true;
    A(true);
    try {
      return await fn();
    } catch (e: any) {
      notify(e.message || String(e));
    } finally {
      busy.current = false;
      A(false);
    }
  }
  async function api(
    p: Row,
    mobile = phone,
    session = demo ? sessionStorage.demoSession : undefined,
  ) {
    let res;
    if (import.meta.env.MODE === "pages-demo") {
      try {
        res = {
          data: await (await import("./hosted")).request(mobile, p, session),
        };
      } catch (error) {
        res = { error: error instanceof Error ? error.message : String(error) };
      }
    } else if (demo)
      res = await (
        await fetch("/__demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: mobile, p, session }),
        })
      ).json();
    else {
      await auth();
      res = await client.rpc("stampup", { p });
    }
    if (demo && res.error === "Please log in again" && p.action !== "logout") {
      sessionStorage.removeItem("demoSession");
      D(undefined);
      enter(roles[path] ? path : "login");
      nav("/");
    }
    if (res.data?.error) throw Error(res.data.error);
    if (res.error) throw Error(res.error.message || res.error);
    return res.data;
  }
  async function open(
    role: string,
    mobile = phone,
    chosen = shop,
    session?: string,
  ) {
    const list = await api({ action: "shops" }, mobile, session);
    const options = list.filter(
      (v: Row) => v.id && (role !== "owner" || v.owner),
    );
    if (role === "admin" ? !list.at(-1).admin : !options.length)
      throw Error("No authorized salon or role");
    if (
      role === "customer" &&
      query.has("shop") &&
      !options.some((i: Row) => i.id === query.get("shop"))
    )
      throw Error("This salon is unavailable");
    const b =
      role === "admin"
        ? ""
        : options.find((i: Row) => i.id === chosen)?.id || options[0].id;
    let result = await api(
      { action: "read", shop: b || null, role },
      mobile,
      session,
    );
    if (hosted && role === "customer" && result.register) {
      await api(
        {
          action: "register",
          shop: b,
          role,
          name: "Guest",
          ref: query.get("ref") || "",
        },
        mobile,
        session,
      );
      result = await api({ action: "read", shop: b, role }, mobile, session);
    }
    if (demo && session) {
      if (sessionStorage.demoSession && phone)
        await api({ action: "logout" }).catch(() => {});
      sessionStorage.demoSession = session;
    }
    if (demo) sessionStorage.phone = mobile;
    sessionStorage.shop = b;
    P(mobile);
    B(b);
    S(options);
    D({ ...result, loaded: role });
    set("");
    O("");
    nav("/" + role, { replace: true });
  }
  useEffect(() => {
    if (path && roles[path] && data?.loaded !== path)
      guarded(async () => {
        if (
          demo
            ? !phone || !sessionStorage.demoSession
            : !(await (await auth()).getSession()).data.session
        ) {
          set(path);
          nav("/");
          return;
        }
        await open(path);
      }).finally(() => {});
  }, [path]);
  async function run(action: string, p: Row = {}, msg = "Saved") {
    return guarded(async () => {
      const base = { shop: shop || null, role: path };
      const result = await api({ ...base, ...p, action });
      if (action !== "token")
        D({ ...(await api({ ...base, action: "read" })), loaded: path });
      if (msg)
        notify(
          action === "claim" || action === "direct"
            ? result
              ? "✓ Badge collected!"
              : "Visit recorded · No badge for this service"
            : msg,
        );
      return result;
    });
  }
  function enter(s: string) {
    set(s);
    O("");
  }
  function login(mobile: string, role: string) {
    if (!demo) return;
    const number = mobile
      .trim()
      .replace(/[ ()-]/g, "")
      .replace(/^\+/, "");
    if (!/^[1-9]\d{7,14}$/.test(number))
      return notify("Enter a mobile number with country code");
    set(role);
    O(number);
  }
  const role = modal === "signup" ? "customer" : modal;
  const screen =
    data?.loaded !== path ? (
      <div className="wrap">
        {wait}
        <a href={import.meta.env.BASE_URL}>Return to login</a>
      </div>
    ) : (
      <>
        <header>
          <nav className="wrap">
            <Logo />
            {shops.length > 1 && path !== "admin" && (
              <select
                aria-label="Salon"
                value={shop}
                onChange={(e) =>
                  guarded(() => open(path, phone, e.target.value))
                }
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <div className="actions">
              {demo && (
                <button className="ghost" onClick={() => enter("demo")}>
                  Demo
                </button>
              )}
              <button
                title="Log out"
                className="plain"
                onClick={async () => {
                  if (!demo) await (await auth()).signOut();
                  else await api({ action: "logout" }).catch(() => {});
                  sessionStorage.clear();
                  location.assign(import.meta.env.BASE_URL);
                }}
              >
                <LogOut />
              </button>
            </div>
          </nav>
        </header>
        <div className="wrap workspace">
          {data.register ? (
            <article className="max-w-lg mx-auto">
              <h3>Join {shops.find((s) => s.id === shop)?.name}</h3>
              <Form
                fields={{
                  name: "Full name",
                  dob: "Birthday (optional)|date|?",
                  ref: "Referral code (optional)|text|?",
                }}
                values={{ ref: query.get("ref") }}
                label="Create membership"
                submit={(p) => run("register", p, "Welcome to StampUp!")}
              />
            </article>
          ) : (
            <Suspense fallback={wait}>
              <Dashboard
                key={path + shop + phone}
                {...{ data, run, notify, role: path }}
              />
            </Suspense>
          )}
        </div>
      </>
    );
  return (
    <>
      <Routes>
        <Route path="/" element={<Landing enter={enter} />} />
        {Object.keys(roles).map((k) => (
          <Route key={k} path={"/" + k} element={path === k ? screen : null} />
        ))}
        <Route path="*" element={<a href={import.meta.env.BASE_URL}>Home</a>} />
      </Routes>
      {modal && (
        <div className="overlay" onClick={() => set("")}>
          <article
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="plain float-right"
              aria-label="Close"
              onClick={() => set("")}
            >
              <X />
            </button>
            <small>
              STAMPUP {hosted ? "· BROWSER DEMO" : demo ? "· LOCAL DEMO" : ""}
            </small>
            <h3>
              {modal === "demo"
                ? "Explore as…"
                : modal === "login"
                  ? "Log in"
                  : modal === "signup"
                    ? "Get your card"
                    : roles[role] + " login"}
            </h3>
            {["demo", "login"].includes(modal) ? (
              Object.keys(roles).map((k, i) => (
                <button
                  className="w-full mt-3"
                  key={k}
                  onClick={() =>
                    modal === "demo"
                      ? login("91900000000" + (3 - i), k)
                      : enter(k)
                  }
                >
                  {roles[k]}
                </button>
              ))
            ) : (
              <>
                {demo && !otp && modal !== "signup" && (
                  <button
                    onClick={() =>
                      login(
                        "91900000000" + (3 - Object.keys(roles).indexOf(role)),
                        role,
                      )
                    }
                  >
                    Use demo {roles[role]}
                  </button>
                )}
                {demo && otp && (
                  <p>
                    Demo mode · +{otp}
                    <br />
                    Enter <strong className="gold">123456</strong> to continue.
                    No SMS will be sent.
                  </p>
                )}
                {otp ? (
                  <Form
                    key="otp"
                    fields={{ token: demo ? "Demo OTP" : "SMS code" }}
                    label="Verify"
                    submit={(p) =>
                      guarded(async () => {
                        if (demo) {
                          const session = await api(
                            { action: "verify-demo", token: p.token },
                            otp,
                          );
                          return open(role, otp, shop, session);
                        }
                        const { error } = await (
                          await auth()
                        ).verifyOtp({
                          phone: otp,
                          token: p.token,
                          type: "sms",
                        });
                        if (error) throw error;
                        await open(role);
                      })
                    }
                  />
                ) : (
                  <Form
                    key={role}
                    fields={{
                      phone: "Mobile with country code, e.g. +919876543210|tel",
                    }}
                    label={demo && !hosted ? "Continue locally" : "Send OTP"}
                    submit={(p) => {
                      if (demo) return login(p.phone, role);
                      guarded(async () => {
                        const mobile = "+" + p.phone.replace(/\D/g, "");
                        const { error } = await (
                          await auth()
                        ).signInWithOtp({ phone: mobile });
                        if (error) throw error;
                        O(mobile);
                      });
                    }}
                  />
                )}
                {demo && otp ? (
                  <button className="plain" onClick={() => O("")}>
                    Change number
                  </button>
                ) : (
                  <p>
                    {demo
                      ? hosted
                        ? "Demo only. Use a fictional number. Data stays in this browser. No SMS will be sent."
                        : "Use a new number to register without SMS."
                      : "Use your verified mobile to sign in or recover access."}
                  </p>
                )}
              </>
            )}
            {modal === "demo" && (
              <button
                className="plain gold mt-5"
                onClick={() => enter("signup")}
              >
                Register new customer
              </button>
            )}
          </article>
        </div>
      )}
      {pending && <div className="busy" />}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <App />
  </BrowserRouter>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js");
