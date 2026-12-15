import { useEffect, useRef, useState } from "react";
import { supabase, explain } from "./auth";
import type { Row } from "./shared";

// A signal contains no business records. Always read back through the same RPC
// so changes in membership, shop status and permissions take effect immediately.
export function useDashboardSync(
  uid: string,
  role: string,
  shop: string,
  pending: boolean,
  read: () => Promise<Row>,
  publish: (row: Row) => void,
  deny: (message: string) => void,
) {
  const [error, show] = useState("");
  const current = useRef({ pending, read, publish, deny });
  current.current = { pending, read, publish, deny };
  useEffect(() => {
    show("");
    if (!uid || !role || !supabase) return;
    const db = supabase;
    let disposed = false,
      running = false,
      queued = false,
      subscribed = false;
    let debounce: number | undefined;
    function request() {
      if (disposed) return;
      clearTimeout(debounce);
      debounce = window.setTimeout(refresh, 180);
    }
    async function refresh() {
      if (disposed || document.hidden) return;
      if (current.current.pending || running) {
        queued = true;
        return;
      }
      running = true;
      queued = false;
      const snapshot = current.current;
      try {
        const result = await snapshot.read();
        if (disposed) return;
        if (current.current.pending || current.current.read !== snapshot.read)
          queued = true;
        else {
          snapshot.publish(result);
          show("");
        }
      } catch (e) {
        if (disposed) return;
        const message = explain(e);
        if (
          /Access denied|Salon unavailable|Verify email|Authentication or input error|Unknown salon/i.test(
            message,
          )
        )
          snapshot.deny(message);
        else show("Could not refresh from Supabase. " + message);
      } finally {
        running = false;
        if (queued && !disposed) request();
      }
    }
    const channel = db
      .channel("stampup-" + uid + "-" + role + "-" + shop)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "stampup_changes",
          filter: "account=eq." + uid,
        },
        request,
      )
      .subscribe((status) => {
        subscribed = status === "SUBSCRIBED";
        if (subscribed) request();
      });
    // Recover missed changes on focus, reconnect, expiry and after network interruptions.
    let last = Date.now();
    const timer = window.setInterval(() => {
      if (queued || !subscribed || Date.now() - last >= 60000) {
        last = Date.now();
        request();
      }
    }, 10000);
    window.addEventListener("online", request);
    window.addEventListener("focus", request);
    document.addEventListener("visibilitychange", request);
    return () => {
      disposed = true;
      clearInterval(timer);
      clearTimeout(debounce);
      window.removeEventListener("online", request);
      window.removeEventListener("focus", request);
      document.removeEventListener("visibilitychange", request);
      void db.removeChannel(channel);
    };
  }, [uid, role, shop]);
  return error;
}
