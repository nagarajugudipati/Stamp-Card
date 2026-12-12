import { useState, useRef, useEffect } from "react";
import {
  Scissors,
  Crown,
  Star,
  Gift,
  Layers,
  Camera,
  Check,
  Download,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { motion } from "framer-motion";
export type Row = Record<string, any>;
export type Props = {
  data: Row;
  run: (action: string, p?: Row, message?: string) => Promise<any>;
  notify: (message: string) => void;
};
export const hosted = import.meta.env.MODE === "pages-demo";
export const demo =
  hosted ||
  (import.meta.env.DEV &&
    import.meta.env.MODE === "development" &&
    import.meta.env.VITE_DEMO !== "false");
export function Logo() {
  return (
    <a className="logo" href={import.meta.env.BASE_URL}>
      <Layers strokeWidth={2.6} />
      Stamp<span>Up</span>
    </a>
  );
}
export function QR({ value, size = 130 }: { value: string; size?: number }) {
  return <QRCodeSVG className="qr" size={size} value={value} marginSize={3} />;
}
export function date(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export async function download(id: string) {
  try {
    const { toPng } = await import("html-to-image");
    const link = document.createElement("a");
    link.download = "StampUp.png";
    link.href = await toPng(document.getElementById(id)!, { pixelRatio: 3 });
    link.click();
  } catch {
    alert("Could not save. Please take a screenshot.");
  }
}
export function Card({ data }: { data?: Row }) {
  const c = data?.members[0] ?? { name: "Nagaraju", code: "SAL001", badges: 3 },
    r = data?.rules ?? { goal: 5, prize: "Haircut" },
    shop = data?.salon;
  const ready = data?.rewards?.find(
    (i: Row) => i.state === "available" && !i.extra,
  );
  const goal = ready?.goal ?? r.goal;
  return (
    <div className={"pass " + (!data ? "preview" : "")} id="pass">
      <svg
        className="waves"
        viewBox="0 0 420 360"
        preserveAspectRatio="none"
        aria-hidden
      >
        {Array.from({ length: 45 }, (_, i) => (
          <path
            key={i}
            d={`M ${-120 + i * 5} 390 Q 330 ${280 + i * 5} 340 ${180 + i * 4} T 530 ${-60 + i * 6}`}
            stroke="#f6cb68"
            fill="none"
            strokeWidth=".65"
          />
        ))}
      </svg>
      <div className="flex items-center gap-3">
        <div className="emblem">
          {shop?.logo ? <img src={shop.logo} alt="" /> : <Scissors />}
        </div>
        <div className="grow">
          <h3>{shop?.name || "Royal Hair Salon"}</h3>
          <small>LOYALTY CARD</small>
        </div>
        <Crown className="gold" />
      </div>
      <div className="passbody">
        <div className="stamps">
          {Array.from({ length: goal + 1 }, (_, i) => {
            const Icon =
              i === goal
                ? Gift
                : [Scissors, Star, Crown, Scissors, Star][i % 5];
            return (
              <motion.div
                key={i + "-" + c.badges}
                initial={{ scale: 0.85 }}
                animate={{ scale: 1 }}
                transition={{ delay: Math.min(i, 6) * 0.07 }}
                className={
                  i === goal ? "present" : i < c.badges ? "earned" : ""
                }
              >
                <Icon />
                {i < c.badges && i < goal && <Check className="tick" />}
              </motion.div>
            );
          })}
        </div>
        <div className="text-center">
          <QR value={c.id || "StampUp sample membership"} size={94} />
          <div className="tiny">{c.code}</div>
        </div>
      </div>
      <div className="flex justify-between items-baseline">
        <strong>{c.name}</strong>
        <b className="gold">
          {c.badges} / {goal} badges
        </b>
      </div>
      <div className="track">
        <div style={{ width: Math.min(100, (c.badges / goal) * 100) + "%" }} />
      </div>
      <div className="caption">
        {ready ? (
          "Congratulations! Your FREE " + ready.prize + " is unlocked."
        ) : c.badges ? (
          <>
            Only{" "}
            <b>
              {goal - c.badges} more{" "}
              {goal - c.badges === 1 ? "badge" : "badges"}
            </b>{" "}
            to unlock your free {r.prize.toLowerCase()}.
          </>
        ) : (
          "Welcome! Your loyalty journey starts here."
        )}
      </div>
      {data && (
        <div className="caption mt-3">
          Since {date(c.created_at)} ·{" "}
          {data.sales.filter((t: Row) => t.status !== "reversed").length} paid
          visits · {c.bonuses} referral badges
        </div>
      )}
    </div>
  );
}
export function Form({
  fields,
  submit,
  label,
  values = {},
}: {
  fields: Record<string, string>;
  submit: (p: Row) => any;
  label: string;
  values?: Row;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget,
          p: Row = Object.fromEntries(new FormData(form));
        for (const box of form.querySelectorAll<HTMLInputElement>(
          "input[type=checkbox]",
        ))
          p[box.name] = box.checked;
        submit(p);
      }}
    >
      {Object.entries(fields).map(([k, v]) => {
        const [title, type = "text", optional] = v.split("|");
        return (
          <label key={k}>
            {title}
            <input
              name={k}
              type={type}
              required={!optional && type !== "checkbox"}
              step={type === "number" ? "any" : undefined}
              defaultValue={values[k] ?? ""}
              defaultChecked={!!values[k]}
            />
          </label>
        );
      })}
      <button>{label}</button>
    </form>
  );
}
export function Scanner({ accept }: { accept: (s: string) => void }) {
  const ref = useRef<HTMLVideoElement>(null),
    [error, set] = useState("");
  useEffect(() => {
    let stop = false,
      scanner: any;
    import("qr-scanner").then(({ default: Reader }) => {
      if (stop) return;
      scanner = new Reader(
        ref.current!,
        (res) => {
          scanner.stop();
          accept(res.data);
        },
        { preferredCamera: "environment" },
      );
      scanner
        .start()
        .catch(() => set("Camera unavailable. Enter the code below."));
    });
    return () => {
      stop = true;
      scanner?.destroy();
    };
  }, []);
  return (
    <>
      <video className="rounded-xl max-h-64" ref={ref} muted playsInline />
      {error}
      <Form
        fields={{ code: "Enter code manually" }}
        submit={(p) => accept(p.code.trim())}
        label="Continue"
      />
    </>
  );
}
export function Save({ id }: { id: string }) {
  return (
    <button className="ghost" onClick={() => download(id)}>
      <Download />
      Save image
    </button>
  );
}
