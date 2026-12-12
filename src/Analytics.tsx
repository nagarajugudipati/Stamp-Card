import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Row } from "./shared";
const day = (v: any) => new Date(v).toLocaleDateString("sv-SE");
const ago = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return day(d);
};
const sum = (rows: Row[], k = "amount") =>
  rows.reduce((n, v) => n + Number(v[k]), 0);
export default function Analytics({ data: d }: { data: Row }) {
  const [filter, F] = useState(3),
    [start, S] = useState(ago(29)),
    [end, E] = useState(ago(0));
  const today = ago(0),
    month = today.slice(0, 7) + "-01";
  const from = [today, ago(1), ago(6), ago(29), month, start][filter],
    to = filter === 1 ? ago(1) : filter === 5 ? end : today;
  const inside = (v: string) => day(v) >= from && day(v) <= to;
  const all: Row[] = d.sales.filter((v: Row) => v.status !== "reversed"),
    sales = all.filter((v) => inside(v.created_at)),
    daily = all.filter((v) => day(v.created_at) === today);
  const unique = (rows: Row[]) => new Set(rows.map((v) => v.member)).size;
  const returning = d.members.filter(
    (m: Row) => all.filter((v) => v.member === m.id).length > 1,
  ).length;
  const redeemed = d.rewards.filter(
      (i: Row) => i.state === "redeemed" && inside(i.updated_at),
    ),
    refs = d.refs.filter((i: Row) => i.payment && inside(i.updated_at));
  const counts: Row = {
    Members: d.members.length,
    "Customers today": unique(daily),
    "Today ₹": sum(daily),
    "Month ₹": sum(all.filter((v) => day(v.created_at) >= month)),
    "Available rewards": d.rewards.filter((i: Row) => i.state === "available")
      .length,
    "Repeat members %": Math.round((returning * 100) / (d.members.length || 1)),
  };
  const fresh = d.members.filter((m: Row) => inside(m.created_at)).length;
  const period: Row = {
    "Revenue ₹": sum(sales),
    "New members": fresh,
    "Returning customers": unique(
      sales.filter((v) =>
        all.some((i) => i.member === v.member && i.created_at < v.created_at),
      ),
    ),
    "Badges issued":
      sales.filter((i) => i.status === "collected" && i.eligible).length +
      sum(refs, "bonus"),
    Redeemed: redeemed.length,
    "Referral conversions": refs.length,
    "Reward cost ₹": sum(redeemed, "cost"),
  };
  const metrics = (rows: Row) => (
    <div className="metrics">
      {Object.entries(rows).map(([k, v]) => (
        <article key={k}>
          {k}
          <h3 className="gold">{v}</h3>
        </article>
      ))}
    </div>
  );
  const charts = [
    "Daily visits",
    "Weekly revenue ₹",
    "Monthly revenue ₹",
    "New vs returning visits",
    "Referral growth",
    "Rewards redeemed",
  ];
  function chart(i: number) {
    const groups: Row = {};
    for (const t of i === 4 ? refs : i === 5 ? redeemed : sales) {
      const date = new Date(i >= 4 ? t.updated_at : t.created_at);
      if (i === 1) date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      const key = day(date).slice(0, i === 2 ? 7 : 10);
      const row = (groups[key] ??= {
        date: key,
        value: 0,
        New: 0,
        Returning: 0,
      });
      if (i === 3)
        row[
          all.some((v) => v.member === t.member && v.created_at < t.created_at)
            ? "Returning"
            : "New"
        ]++;
      else row.value += i === 1 || i === 2 ? t.amount : 1;
    }
    return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date));
  }
  function csv() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            "Date,Member ID,Service,INR,Status",
            ...sales.map((t) =>
              [
                t.created_at,
                t.member,
                '"' +
                  t.label.replace(/^[\s=+@-]+/, "").replaceAll('"', '""') +
                  '"',
                t.amount,
                t.status,
              ].join(","),
            ),
          ].join("\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.download = "visits.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <>
      {metrics(counts)}
      <select
        aria-label="Date filter"
        value={filter}
        onChange={(e) => F(+e.target.value)}
      >
        {[
          "Today",
          "Yesterday",
          "Last 7 days",
          "Last 30 days",
          "This month",
          "Custom range",
        ].map((v, i) => (
          <option key={v} value={i}>
            {v}
          </option>
        ))}
      </select>
      {filter === 5 && (
        <>
          <input
            type="date"
            value={start}
            onChange={(e) => S(e.target.value)}
          />
          <input type="date" value={end} onChange={(e) => E(e.target.value)} />
        </>
      )}
      <button onClick={csv}>Export visits CSV</button>
      {metrics(period)}
      <div className="columns">
        {charts.map((title, i) => (
          <article key={title}>
            <h3>{title}</h3>
            {!chart(i).length ? (
              <p>No activity in range</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chart(i)}>
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis width={42} />
                  <Tooltip contentStyle={{ background: "#242424" }} />
                  <Bar
                    dataKey={i === 3 ? "New" : "value"}
                    fill="#d4af37"
                    maxBarSize={42}
                  />
                  {i === 3 && <Bar dataKey="Returning" fill="#22c55e" />}
                </BarChart>
              </ResponsiveContainer>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
