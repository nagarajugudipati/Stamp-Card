import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { X, LogOut } from "lucide-react";
import { Logo, Form, type Row } from "./shared";
import { Landing } from "./Landing";
import { EmailLogin, memberFields } from "./EmailLogin";
import { useDashboardSync } from "./useDashboardSync";
import { supabase, client, explain, isRole, roles, type Role } from "./auth";
import "@fontsource-variable/manrope";
import "@fontsource/playfair-display/600.css";
import "@fontsource/playfair-display/600-italic.css";
import "./style.css";
const Dashboard = lazy(() => import("./Dashboard"));
const wait = (
  <div className="wrap animate-pulse py-12">
    Loading StampUp…
    <div className="h-60 mt-4 rounded-3xl bg-white/10" />
  </div>
);
async function api(p: Row) {
  const { data, error } = await client().rpc("stampup", { p });
  if (error) throw error;
  if (data?.error) throw Error(data.error);
  return data;
}
function App() {
  const nav = useNavigate(),
    path = useLocation().pathname.split("/")[1];
  const query = new URLSearchParams(useLocation().search);
  const [modal, set] = useState(""),
    [locked, lock] = useState(false),
    [pending, busy] = useState(false),
    [toast, T] = useState(""),
    [failure, F] = useState("");
  const [shops, S] = useState<Row[]>([]),
    [shop, B] = useState(""),
    [data, D] = useState<Row>();
  const timer = useRef(0),
    actor = useRef(""),
    started = useRef(false);
  function notify(msg: string) {
    T(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => T(""), 4000);
  }
  function clear() {
    actor.current = "";
    D(undefined);
    S([]);
    B("");
    F("");
  }
  function home() {
    clear();
    set("");
    nav("/", { replace: true });
  }
  async function logout() {
    try {
      const { error } = await client().auth.signOut({ scope: "local" });
      if (error) throw error;
      home();
    } catch (e) {
      notify(explain(e));
    }
  }
  async function open(
    requestedRole: Role | "auto",
    details?: Row,
    chosen?: string,
  ) {
    const {
      data: { session },
    } = await client().auth.getSession();
    if (!session) throw Error("Sign in again to continue.");
    const uid = session.user.id;
    actor.current = uid;
    const list: Row[] = await api({ action: "shops" });
    const role: Role =
      requestedRole !== "auto"
        ? requestedRole
        : list.some((v) => v.joined)
          ? "customer"
          : list.some((v) => v.owner)
            ? "owner"
            : list.at(-1)?.admin
              ? "admin"
              : "customer";
    const options = list.filter((v) => v.id && (role !== "owner" || v.owner));
    if (role === "admin" ? !list.at(-1)?.admin : !options.length)
      throw Error(
        role === "customer"
          ? "No active salon yet. Contact the salon owner."
          : "This account does not have access to that dashboard.",
      );
    const requested = chosen || query.get("shop");
    if (
      role === "customer" &&
      query.has("shop") &&
      !options.some((i) => i.id === query.get("shop"))
    )
      throw Error("This salon is unavailable");
    const b =
      role === "admin"
        ? null
        : options.find((i) => i.id === requested)?.id ||
          options.find((i) => i.joined)?.id ||
          options[0].id;
    const base = { role, shop: b };
    let result = await api({ ...base, action: "read" });
    if (
      result.register &&
      details &&
      (options.length === 1 || requested === b)
    ) {
      try {
        await api({
          ...base,
          action: "register",
          name: details.name.trim(),
          phone: details.phone,
          ref: details.ref?.trim(),
        });
        result = await api({ ...base, action: "read" });
      } catch (e) {
        result.details = details;
        notify(explain(e));
      }
    }
    if (result.register && details) result.details = details;
    if (actor.current !== uid) return;
    S(options);
    B(b || "");
    D({ ...result, loaded: role });
    set("");
    F("");
    nav("/" + role + (b ? "?shop=" + b : ""), { replace: true });
  }
  useEffect(() => {
    if (!supabase) {
      if (isRole(path)) nav("/");
      return;
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        (session && actor.current && actor.current !== session.user.id)
      )
        home();
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!supabase || data?.loaded === path || (!path && started.current))
      return;
    started.current = true;
    let cancelled = false;
    async function restore() {
      const {
        data: { session },
        error,
      } = await client().auth.getSession();
      if (cancelled) return;
      if (error) throw error;
      if (!session) {
        if (isRole(path)) {
          set(path);
          nav("/", { replace: true });
        } else if (query.has("shop")) set("signup");
        return;
      }
      const role = isRole(path)
        ? path
        : query.has("shop")
          ? "customer"
          : "auto";
      await open(role);
    }
    busy(true);
    restore()
      .catch((e) => {
        if (!cancelled) F(explain(e));
      })
      .finally(() => busy(false));
    return () => {
      cancelled = true;
    };
  }, [path]);
  const syncError = useDashboardSync(
    actor.current,
    data?.loaded === path && !data.register ? path : "",
    shop,
    pending,
    () => api({ shop: shop || null, role: path, action: "read" }),
    (fresh) => D({ ...fresh, loaded: path }),
    (message) => {
      D(undefined);
      F(message);
    },
  );
  async function run(action: string, p: Row = {}, msg = "Saved") {
    if (pending) return;
    const uid = actor.current;
    busy(true);
    try {
      const base = { shop: shop || null, role: path };
      const result = await api({ ...base, ...p, role: path, action });
      if (action !== "token") {
        const fresh =
          action === "read" ? result : await api({ ...base, action: "read" });
        if (uid === actor.current) D({ ...fresh, loaded: path });
      }
      if (msg)
        notify(
          action === "claim" || action === "direct"
            ? result
              ? "✓ Badge collected!"
              : "Visit recorded · No badge for this service"
            : msg,
        );
      return result;
    } catch (e) {
      notify(explain(e));
    } finally {
      busy(false);
    }
  }
  const screen =
    data?.loaded !== path ? (
      wait
    ) : (
      <>
        <header>
          <nav className="wrap">
            <Logo />
            {shops.length > 1 && path !== "admin" && (
              <select
                aria-label="Salon"
                value={shop}
                onChange={(e) => {
                  if (isRole(path)) {
                    busy(true);
                    open(path, undefined, e.target.value)
                      .catch((e) => notify(explain(e)))
                      .finally(() => busy(false));
                  }
                }}
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button title="Log out" className="plain" onClick={logout}>
              <LogOut />
            </button>
          </nav>
        </header>
        <div className="wrap workspace">
          {syncError && (
            <p role="alert" className="gold">
              {syncError}
            </p>
          )}
          {data.register ? (
            <article className="max-w-lg mx-auto">
              <h3>Join {shops.find((s) => s.id === shop)?.name}</h3>
              <Form
                fields={{ ...memberFields, dob: "Birthday (optional)|date|?" }}
                values={data.details || { ref: query.get("ref") }}
                label="Create membership"
                submit={(p) => run("register", p, "Welcome to StampUp!")}
              />
            </article>
          ) : (
            <Suspense fallback={wait}>
              <Dashboard
                key={path + shop + actor.current}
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
        <Route path="/" element={<Landing enter={set} />} />
        {Object.keys(roles).map((k) => (
          <Route key={k} path={"/" + k} element={screen} />
        ))}
        <Route path="*" element={<a href={import.meta.env.BASE_URL}>Home</a>} />
      </Routes>
      {(modal || failure) && (
        <div
          className="overlay"
          onClick={() => {
            if (!locked && !failure) set("");
          }}
        >
          <article
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            {!failure && (
              <button
                disabled={locked}
                className="plain float-right"
                aria-label="Close"
                onClick={() => set("")}
              >
                <X />
              </button>
            )}
            <small>STAMPUP</small>
            {failure ? (
              <>
                <p role="alert">{failure}</p>
                <button onClick={logout}>Sign out</button>
              </>
            ) : modal === "login" ? (
              <>
                <h3>Log in</h3>
                {Object.entries(roles).map(([k, label]) => (
                  <button
                    key={k}
                    className="w-full mt-3"
                    onClick={() => set(k)}
                  >
                    {label}
                  </button>
                ))}
              </>
            ) : (
              (modal === "signup" || isRole(modal)) && (
                <EmailLogin
                  key={modal}
                  mode={modal}
                  referral={query.get("ref") || ""}
                  lock={lock}
                  complete={open}
                />
              )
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
