import { useEffect, useRef, useState } from "react";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { motion } from "framer-motion";
import { client, explain, roles, type Role } from "./auth";
import { Form, type Row } from "./shared";
const expiry = Number(import.meta.env.VITE_EMAIL_OTP_EXPIRY_SECONDS) || 600;
const clock = (n: number) =>
  Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
export const memberFields = {
  name: "Full name",
  phone: "Mobile number (optional)|tel|?",
  ref: "Referral code (optional)|text|?",
};
export function EmailLogin({
  mode,
  referral,
  complete,
  lock,
}: {
  mode: Role | "signup";
  referral: string;
  complete: (role: Role, details?: Row) => Promise<void>;
  lock: (locked: boolean) => void;
}) {
  const signup = mode === "signup",
    role = signup ? "customer" : mode;
  const [form, setForm] = useState<Row>({ ref: referral }),
    [sent, setSent] = useState(0),
    [now, tick] = useState(Date.now()),
    [digits, setDigits] = useState<string[]>(Array(6).fill("")),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [verified, done] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const elapsed = Math.max(0, Math.floor((now - sent) / 1000)),
    left = Math.max(0, expiry - elapsed),
    retry = Math.max(0, 60 - elapsed);
  useEffect(() => {
    if (!sent) return;
    inputs.current[0]?.focus();
    const id = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, [sent]);
  async function attempt(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    lock(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(explain(e));
    } finally {
      setBusy(false);
      lock(false);
    }
  }
  function send(values: Row) {
    const email = String(values.email || "")
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return fail("Enter a valid email address.");
    if (signup && !values.name?.trim()) return fail("Enter your full name.");
    if (
      values.phone &&
      !/^[1-9]\d{7,14}$/.test(values.phone.replace(/[+ ()-]/g, ""))
    )
      return fail("Enter 8 to 15 digits for the optional contact number.");
    attempt(async () => {
      const { error } = await client().auth.signInWithOtp({
        email,
        options: { shouldCreateUser: signup },
      });
      if (error) throw error;
      setForm({ ...values, email });
      setDigits(Array(6).fill(""));
      tick(Date.now());
      setSent(Date.now());
    });
  }
  function write(index: number, value: string) {
    const chars = value.replace(/\D/g, "").slice(0, 6);
    if (value && !chars) return;
    const start = chars.length === 6 ? 0 : index;
    const next = [...digits];
    if (!chars) next[index] = "";
    else
      for (let i = 0; i < chars.length && i + start < 6; i++)
        next[start + i] = chars[i];
    fail("");
    setDigits(next);
    inputs.current[Math.min(5, start + chars.length)]?.focus();
  }
  function verify() {
    if (!left || Date.now() - sent >= expiry * 1000)
      return fail("Code expired. Request a new one.");
    const token = digits.join("");
    if (token.length !== 6) return fail("Enter all six digits.");
    attempt(async () => {
      const { data, error } = await client().auth.verifyOtp({
        email: form.email,
        token,
        type: "email",
      });
      if (error) throw error;
      if (!data.session || !data.user?.email_confirmed_at)
        throw Error("Email verification failed.");
      setDigits(Array(6).fill(""));
      done(true);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await complete(role, signup ? form : undefined);
    });
  }
  return (
    <>
      <h3>
        {verified
          ? "Email verified"
          : sent
            ? "Check your email"
            : signup
              ? "Get your card"
              : roles[role] + " login"}
      </h3>
      {verified ? (
        <>
          <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }}>
            <CheckCircle2 size={46} color="#22c55e" />
          </motion.div>
          {error && (
            <button
              onClick={() =>
                attempt(() => complete(role, signup ? form : undefined))
              }
            >
              Retry
            </button>
          )}
        </>
      ) : !sent ? (
        <fieldset disabled={busy}>
          <Form
            fields={
              signup
                ? {
                    name: "Full name",
                    email: "Email address|email",
                    phone: memberFields.phone,
                    ref: memberFields.ref,
                  }
                : { email: "Email address|email" }
            }
            values={form}
            label="Send OTP"
            submit={send}
          />
        </fieldset>
      ) : (
        <>
          <p>
            Enter the six-digit code sent to <b>{form.email}</b>.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
          >
            <div
              className="flex gap-2"
              role="group"
              aria-label="Email verification code"
            >
              {digits.map((v, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  aria-label={"Digit " + (i + 1)}
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  className="min-w-0 text-center focus:outline-amber-300"
                  style={{ padding: "14px 0", fontSize: 21 }}
                  value={v}
                  onFocus={(e) => e.target.select()}
                  onPaste={(e) => {
                    e.preventDefault();
                    write(i, e.clipboardData.getData("text"));
                  }}
                  onChange={(e) => write(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !v && i) {
                      e.preventDefault();
                      write(i - 1, "");
                    }
                    if (e.key === "ArrowLeft") inputs.current[i - 1]?.focus();
                    if (e.key === "ArrowRight") inputs.current[i + 1]?.focus();
                  }}
                />
              ))}
            </div>
            <p>
              {left
                ? "Code expires in " + clock(left)
                : "Code expired. Request a new code."}
            </p>
            <button
              disabled={busy || !left}
              className="w-full disabled:opacity-50"
            >
              Verify
            </button>
          </form>
          <div className="flex justify-between gap-3">
            <button
              className="plain gold disabled:opacity-60"
              disabled={busy || retry > 0}
              onClick={() => send(form)}
            >
              {retry ? "Resend in " + clock(retry) : "Resend OTP"}
            </button>
            <button
              disabled={busy}
              className="plain"
              onClick={() => {
                setSent(0);
                fail("");
              }}
            >
              Change email
            </button>
          </div>
        </>
      )}
      {busy && !verified && (
        <LoaderCircle
          role="status"
          aria-label="Loading"
          className="animate-spin gold"
        />
      )}
      {error && (
        <p role="alert" style={{ color: "#ffaf98" }}>
          {error}
        </p>
      )}
    </>
  );
}
