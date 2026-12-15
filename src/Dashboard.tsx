import { useState, useEffect, lazy, Suspense } from "react";
import {
  Home,
  ScanLine,
  Gift,
  Users,
  User,
  RefreshCw,
  Copy,
  Share2,
  Phone,
  MapPin,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  Form,
  Scanner,
  QR,
  Card,
  Save,
  date,
  type Props,
  type Row,
} from "./shared";
const Analytics = lazy(() => import("./Analytics"));
function History({ items }: { items: string[] }) {
  return (
    <>
      {items.length ? (
        items.map((v, i) => (
          <div className="line" key={i}>
            {v}
          </div>
        ))
      ) : (
        <p>No activity yet.</p>
      )}
    </>
  );
}
function Admin({ data: d, run }: Props) {
  return (
    <>
      <small>PLATFORM ADMIN</small>
      <h2>
        {d.shops.length} salons ·{" "}
        {d.shops.reduce((a: number, s: Row) => a + s.customers, 0)} members
      </h2>
      <div className="gridbox">
        <article>
          <h3>Register salon</h3>
          <Form
            fields={{
              name: "Salon name",
              email: "Owner email|email",
            }}
            submit={(p) => run("create", p)}
            label="Register"
          />
        </article>
        <article>
          <h3>Subscription plans</h3>
          <Form
            fields={{ name: "Plan name", price: "Monthly fee ₹|number" }}
            submit={(p) => run("plan", p)}
            label="Save plan"
          />
        </article>
        {d.shops.map((s: Row) => (
          <article key={s.id}>
            <h3>{s.name}</h3>
            <p>
              {s.customers} members · {s.payments} transactions
            </p>
            <button
              onClick={() =>
                confirm("Change salon access?") && run("toggle", { shop: s.id })
              }
            >
              {s.active ? "Deactivate" : "Activate"}
            </button>
            {d.owners
              .filter((v: Row) => v.shop === s.id)
              .map((v: Row) => (
                <div className="line" key={v.id}>
                  {v.email || v.phone}
                  <button
                    className="ghost"
                    onClick={() => run("approve", { id: v.id })}
                  >
                    {v.approved ? "Suspend" : "Approve"}
                  </button>
                </div>
              ))}
            <select
              aria-label="Subscription"
              value={s.plan || ""}
              onChange={(e) =>
                run("assign", { shop: s.id, id: e.target.value })
              }
            >
              <option disabled value="">
                Choose plan
              </option>
              {d.plans.map((i: Row) => (
                <option key={i.id} value={i.id}>
                  {i.name} ₹{i.price}
                </option>
              ))}
            </select>
          </article>
        ))}
      </div>
    </>
  );
}
function Customer({ data: d, run, notify }: Props) {
  const [tab, set] = useState(0),
    c = d.members[0],
    s = d.salon,
    r = d.rules;
  const link =
    location.origin +
    import.meta.env.BASE_URL +
    "?shop=" +
    s.id +
    "&ref=" +
    c.ref;
  const rewards = d.rewards.filter((i: Row) => i.state === "available");
  const days = (t: string) => (Date.now() - Date.parse(t)) / 86400000;
  const messages = d.notes.map(
    (i: Row) => i.message + " · " + date(i.created_at),
  );
  if (c.expiry && days(c.expiry) > -7)
    messages.unshift("Badge expiring " + date(c.expiry));
  if (c.marketing && c.dob?.slice(5) === new Date().toISOString().slice(5, 10))
    messages.unshift("Happy birthday! Ask about your salon’s birthday offers.");
  if (
    c.marketing &&
    days(d.sales.find((i: Row) => i.status !== "reversed")?.created_at) > 30
  )
    messages.unshift("Time for a trim? Call your salon to book again.");
  const history = (
    <>
      <article>
        <h3>Visit history</h3>
        <History
          items={d.sales.map(
            (i: Row) =>
              date(i.created_at) +
              " · " +
              i.label +
              " · ₹" +
              i.amount +
              " · " +
              i.status,
          )}
        />
      </article>
      <article>
        <h3>Reward history</h3>
        <History
          items={d.rewards.map(
            (i: Row) => i.prize + " · " + i.state + " · " + date(i.updated_at),
          )}
        />
      </article>
    </>
  );
  return (
    <>
      <div className="tabs customer">
        {[Home, ScanLine, Gift, Users, User].map((Icon, i) => (
          <button
            key={i}
            className={tab === i ? "" : "plain"}
            onClick={() => set(i)}
          >
            <Icon />
            {["Home", "Scan QR", "Rewards", "Refer", "Profile"][i]}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <h2>
            Welcome, <em>{c.name}</em>
          </h2>
          <div className="columns">
            <div>
              <Card data={d} />
              <div className="actions my-5">
                <button onClick={() => set(1)}>
                  <ScanLine />
                  Scan QR
                </button>
                <Save id="pass" />
              </div>
            </div>
            <article>
              <h3>{rewards.length} rewards available</h3>
              <p>
                {rewards.length
                  ? "Show your card to the salon owner to redeem."
                  : "Earn " + r.goal + " badges for a free " + r.prize + "."}
              </p>
              <button onClick={() => set(3)}>Refer & earn</button>
              <h3>Notifications</h3>
              {c.alerts ? (
                <History items={messages.slice(0, 6)} />
              ) : (
                <p>Alerts off</p>
              )}
            </article>
          </div>
          <div className="columns mt-5">{history}</div>
        </>
      )}
      {tab === 1 && (
        <article>
          <h3>Scan payment QR</h3>
          <p>Scan within 60 seconds of issue.</p>
          <Scanner
            accept={async (id) => {
              if ((await run("claim", { id })) !== undefined) set(0);
            }}
          />
        </article>
      )}
      {tab === 2 && (
        <>
          <h2>Rewards</h2>
          <p>
            {
              d.rewards.filter((i: Row) => !i.extra && i.state === "redeemed")
                .length
            }{" "}
            completed cycles
          </p>
          <div className="columns">{history}</div>
        </>
      )}
      {tab === 3 && (
        <div className="columns">
          <article>
            <small>REFER & EARN</small>
            <h2>{c.ref}</h2>
            <p>
              Earn up to {r.bonus} badges when a friend collects their first
              eligible paid visit. Limit {r.cap} badges per cycle.
            </p>
            <div className="actions flex-wrap">
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(link)
                    .then(() => notify("Copied"))
                    .catch(() => prompt("Copy link", link))
                }
              >
                <Copy />
                Copy link
              </button>
              <a href={"https://wa.me/?text=" + encodeURIComponent(link)}>
                WhatsApp
              </a>
              <a href={"sms:?body=" + encodeURIComponent(link)}>SMS</a>
              <button
                className="ghost"
                onClick={() =>
                  navigator.share
                    ? navigator.share({ url: link }).catch(() => {})
                    : prompt("Share link", link)
                }
              >
                <Share2 />
                Share
              </button>
            </div>
          </article>
          <article>
            <h3>
              {d.refs.length} referrals · {c.bonuses} badges
            </h3>
            <p>
              {d.refs.filter((v: Row) => v.payment).length} successful ·{" "}
              {d.refs.filter((v: Row) => !v.payment).length} pending
            </p>
            <History
              items={d.refs.map(
                (v: Row) =>
                  date(v.created_at) +
                  (v.payment ? " · Successful +" + v.bonus : " · Pending"),
              )}
            />
          </article>
        </div>
      )}
      {tab === 4 && (
        <div className="columns">
          <article>
            <h3>Profile · {c.email}</h3>
            <Form
              fields={{
                name: "Full name",
                phone: "Mobile (optional)|tel|?",
                dob: "Birthday|date|?",
                alerts: "In-app alerts|checkbox",
                marketing: "I agree to marketing messages|checkbox",
                clear: "Delete saved style preferences|checkbox",
              }}
              values={c}
              submit={(p) => run("profile", p)}
              label="Save preferences"
            />
          </article>
          <article>
            <h3>{s.name}</h3>
            <p>{s.address}</p>
            <div className="actions">
              {s.phone && (
                <a href={"tel:" + s.phone}>
                  <Phone />
                  Call
                </a>
              )}
              <a
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(s.name + " " + (s.address || ""))
                }
              >
                <MapPin />
                Google Maps
              </a>
            </div>
            <History
              items={Object.entries(c.preferences || {}).map(
                ([k, v]) => k + " · " + v,
              )}
            />
          </article>
        </div>
      )}
      {rewards.length > 0 && tab === 0 && (
        <motion.div
          className="celebrate"
          initial={{ opacity: 1, y: 40 }}
          animate={{ opacity: 0, y: -150 }}
          transition={{ duration: 2 }}
        >
          ✨ 🎁 ✨
        </motion.div>
      )}
    </>
  );
}
function Settings({ data: d, run }: Props) {
  const s = d.salon,
    [id, set] = useState("");
  return (
    <div className="gridbox">
      <article>
        <h3>Loyalty rules</h3>
        <Form
          values={d.rules}
          fields={{
            goal: "Badge goal|number",
            minimum: "Minimum ₹|number",
            prize: "Reward service",
            cost: "Estimated cost ₹|number",
            bonus: "Referral badges|number",
            cap: "Referral badge cap per cycle|number",
            days: "Expiry in days (blank for never)|number|?",
            milestone: "Optional milestone|number|?",
            perk: "Milestone perk|text|?",
          }}
          label="Update rules"
          submit={(p) =>
            confirm("Apply rules? Unlocked rewards stay valid.") &&
            run("rules", p)
          }
        />
      </article>
      <div>
        <article>
          <h3>Services</h3>
          <select
            aria-label="Edit service"
            value={id}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Add service</option>
            {d.services.map((i: Row) => (
              <option key={i.id} value={i.id}>
                {i.name} ₹{i.price}
              </option>
            ))}
          </select>
          <Form
            key={id}
            values={
              d.services.find((i: Row) => i.id === id) || {
                eligible: true,
                active: true,
              }
            }
            fields={{
              name: "Service name (unique)",
              price: "Price ₹|number",
              eligible: "Earns badge|checkbox",
              active: "Available|checkbox",
            }}
            submit={(p) => run("service", p)}
            label="Save service"
          />
        </article>
        <article>
          <h3>Employees</h3>
          {d.staff.map((i: Row) => (
            <div className="line" key={i.id}>
              {i.name}
              <button
                className="plain"
                onClick={() => run("remove", { id: i.id })}
              >
                Remove
              </button>
            </div>
          ))}
          <Form
            fields={{ name: "Employee name" }}
            submit={(p) => run("employee", p)}
            label="Add employee"
          />
        </article>
      </div>
      <div>
        <article>
          <h3>Salon details</h3>
          <Form
            values={s}
            fields={{
              name: "Name",
              logo: "Logo URL|url|?",
              phone: "Contact number|tel|?",
              address: "Address|text|?",
            }}
            label="Save details"
            submit={(p) => run("brand", p)}
          />
        </article>
        <article>
          <h3>Registration QR</h3>
          <div className="w-fit p-4" id="shopqr">
            <QR
              value={
                location.origin + import.meta.env.BASE_URL + "?shop=" + s.id
              }
              size={180}
            />
          </div>
          <Save id="shopqr" />
        </article>
      </div>
    </div>
  );
}
function Owner(props: Props) {
  const { data: d, run, notify } = props;
  const [tab, set] = useState(0),
    [search, Q] = useState(""),
    [member, M] = useState(""),
    [service, S] = useState(""),
    [token, K] = useState(""),
    [payment, setPayment] = useState(""),
    [scan, C] = useState(false),
    [amount, A] = useState(""),
    [until, U] = useState(0),
    [now, N] = useState(Date.now());
  const c = d.members.find((v: Row) => v.id === member),
    sales = d.sales.filter((v: Row) => v.member === member),
    services = d.services.filter((i: Row) => i.active),
    s = services.find((i: Row) => i.id === service) || services[0];
  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => N(Date.now()), 500);
    return () => clearInterval(timer);
  }, [token]);
  useEffect(() => {
    if (
      token &&
      !sales.some((t: Row) => t.id === payment && t.status === "paid")
    )
      K("");
  }, [token, payment, d.sales, member]);
  async function issue(id: string) {
    const code = await run("token", { member, id }, "");
    if (code) {
      setPayment(id);
      K(code);
      U(Date.now() + 60000);
      N(Date.now());
    }
  }
  function choose(id: string) {
    M(id);
    K("");
    C(false);
  }
  return (
    <>
      <h2>{d.salon.name}</h2>
      <div className="tabs">
        {["Customers", "Analytics", "Settings", "Audit log"].map((name, i) => (
          <button
            key={i}
            className={tab === i ? "" : "plain"}
            onClick={() => set(i)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <div className="columns">
          <div>
            <article>
              <div className="line">
                <h3>Customers</h3>
                <button onClick={() => C(!scan)}>
                  <ScanLine />
                  {scan ? "Close" : "Scan"}
                </button>
              </div>
              {scan && (
                <Scanner
                  accept={(code) => {
                    const v = d.members.find(
                      (v: Row) =>
                        v.id === code || v.code === code.toUpperCase(),
                    );
                    if (v) choose(v.id);
                    else notify("Member not found");
                  }}
                />
              )}
              <input
                aria-label="Search"
                placeholder="Search name, email, mobile or ID"
                value={search}
                onChange={(e) => Q(e.target.value)}
              />
              {d.members
                .filter((v: Row) =>
                  [v.name, v.code, v.email, v.phone, v.id]
                    .join(" ")
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((i: Row) => (
                  <button
                    key={i.id}
                    className="line plain w-full"
                    onClick={() => choose(i.id)}
                  >
                    {i.name} · {i.code}
                    <span className="gold">{i.badges} badges</span>
                  </button>
                ))}
              <details>
                <summary>+ Register customer</summary>
                <Form
                  fields={{
                    name: "Full name",
                    email: "Customer email|email",
                    phone: "Mobile (optional)|tel|?",
                  }}
                  label="Register"
                  submit={(p) => run("invite", p)}
                />
              </details>
            </article>
            {c && (
              <article>
                <h3>Customer preferences</h3>
                <p>
                  Last paid service ·{" "}
                  {sales.find((i: Row) => i.status !== "reversed")?.label ||
                    "—"}{" "}
                  ₹
                  {sales.find((i: Row) => i.status !== "reversed")?.amount || 0}
                </p>
                <Form
                  key={member}
                  fields={Object.fromEntries(
                    [
                      "Hairstyle",
                      "Barber",
                      "Trimmer size",
                      "Beard style",
                      "Notes",
                    ].map((k) => [k, k + "|text|?"]),
                  )}
                  values={c.preferences || {}}
                  submit={(details) => run("preferences", { member, details })}
                  label="Save preferences"
                />
              </article>
            )}
          </div>
          {!c ? (
            <article>
              <h3>Record a visit</h3>
              <p>
                Choose a customer or scan their membership QR to record payment
                or redeem a reward.
              </p>
            </article>
          ) : (
            <article>
              <small>
                {c.code} · {c.email} {c.phone && "+" + c.phone}
              </small>
              <h3>
                {c.name} · {c.badges}/{d.rules.goal} badges
              </h3>
              {d.rewards
                .filter(
                  (i: Row) => i.member === member && i.state === "available",
                )
                .map((i: Row) => (
                  <button
                    key={i.id}
                    onClick={() =>
                      confirm("Confirm free " + i.prize + "?") &&
                      run("redeem", { member, id: i.id }, "Reward redeemed")
                    }
                  >
                    Redeem free {i.prize}
                  </button>
                ))}
              {token && (
                <div className="my-4 break-all">
                  {until > now ? (
                    <>
                      <QR value={token} size={180} />
                      <button
                        className="ghost mt-3"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(token)
                            .then(() => notify("Code copied"))
                            .catch(() => prompt("Copy code", token))
                        }
                      >
                        <Copy />
                        Copy code
                      </button>
                      <p>
                        {token} · {Math.ceil((until - now) / 1000)}s
                      </p>
                    </>
                  ) : (
                    <p>QR expired</p>
                  )}
                  <button
                    className="ghost"
                    onClick={() => {
                      K("");
                      run("read", {}, "Updated");
                    }}
                  >
                    Check collection
                  </button>
                </div>
              )}
              {s && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      !confirm(
                        sales.some((i: Row) => i.status === "paid")
                          ? "There is an uncollected payment. Confirm another separate payment?"
                          : "Confirm payment received?",
                      )
                    )
                      return;
                    const id = crypto.randomUUID();
                    if (
                      await run(
                        "pay",
                        {
                          member,
                          id,
                          amount: amount || s.price,
                          service: s.id,
                        },
                        "Payment saved",
                      )
                    )
                      await issue(id);
                  }}
                >
                  <label>
                    Paid service
                    <select
                      value={s.id}
                      onChange={(e) => {
                        S(e.target.value);
                        A("");
                      }}
                    >
                      {services.map((i: Row) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Amount ₹
                    <input
                      type="number"
                      min=".01"
                      step=".01"
                      value={amount || s.price}
                      onChange={(e) => A(e.target.value)}
                    />
                  </label>
                  <button>Confirm payment & generate QR</button>
                </form>
              )}
              <h3>Visit history</h3>
              {sales.map((t: Row) => (
                <div className="py-3 border-t border-white/10" key={t.id}>
                  {t.label} · ₹{t.amount} · {date(t.created_at)} · {t.status}
                  <div className="actions flex-wrap mt-2">
                    {t.status === "paid" && (
                      <>
                        <button onClick={() => issue(t.id)}>New QR</button>
                        <button
                          className="ghost"
                          onClick={async () => {
                            if (confirm("Collect on behalf of customer?")) {
                              await run("direct", { member, id: t.id });
                              K("");
                            }
                          }}
                        >
                          Collect directly
                        </button>
                      </>
                    )}
                    {t.status !== "reversed" && (
                      <button
                        className="plain"
                        onClick={() => {
                          const reason = prompt("Reverse payment? Give reason");
                          if (reason)
                            run("reverse", { member, id: t.id, reason });
                        }}
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <h3>Badge history</h3>
              <History
                items={d.ledger
                  .filter((v: Row) => v.member === member)
                  .map(
                    (v: Row) =>
                      date(v.created_at) +
                      " · " +
                      v.kind +
                      " · " +
                      (v.delta > 0 ? "+" : "") +
                      v.delta,
                  )}
              />
              <h3>Referral history</h3>
              <History
                items={d.refs
                  .filter((v: Row) => v.member === member)
                  .map(
                    (v: Row) =>
                      date(v.created_at) +
                      " · " +
                      (v.payment ? "Successful · +" + v.bonus : "Pending"),
                  )}
              />
              <h3>Redemptions</h3>
              <History
                items={d.redemptions
                  .filter((v: Row) => v.member === member)
                  .map((v: Row) => date(v.created_at) + " · " + v.prize)}
              />
              <h3>Reward history</h3>
              <History
                items={d.rewards
                  .filter((i: Row) => i.member === member)
                  .map((i: Row) => i.prize + " · " + i.state)}
              />
            </article>
          )}
        </div>
      )}
      {tab === 1 && (
        <Suspense fallback="Loading charts…">
          <Analytics data={d} />
        </Suspense>
      )}
      {tab === 2 && <Settings {...props} />}
      {tab === 3 && (
        <article>
          <History
            items={d.logs.map(
              (v: Row) =>
                new Date(v.created_at).toLocaleString() +
                " · " +
                v.action +
                " · " +
                v.actor +
                " " +
                (v.target || ""),
            )}
          />
        </article>
      )}
    </>
  );
}
export default function Dashboard({
  role,
  data,
  ...rest
}: Props & { role: string }) {
  const d = { ...data };
  for (const key of [
    "shops",
    "owners",
    "plans",
    "members",
    "staff",
    "services",
    "notes",
    "sales",
    "refs",
    "rewards",
    "logs",
    "ledger",
    "redemptions",
  ])
    d[key] ??= [];
  const Page =
    role === "customer" ? Customer : role === "admin" ? Admin : Owner;
  return (
    <>
      <button
        className="plain float-right"
        aria-label="Refresh"
        onClick={() => rest.run("read", {}, "Updated")}
      >
        <RefreshCw />
      </button>
      <Page data={d} {...rest} />
    </>
  );
}
