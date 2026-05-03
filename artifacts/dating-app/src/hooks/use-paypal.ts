/**
 * PayPal Checkout redirect hook.
 *
 * Two code paths:
 *
 *  1. Capacitor (native Android/iOS app wrapper):
 *     Opens the PayPal approval URL in an external browser tab via
 *     `Capacitor.Plugins.Browser.open()`. This keeps payment outside the
 *     WebView so Google Play billing rules do NOT apply.
 *
 *  2. Plain web browser:
 *     - During a live call: opens in a new window so the call stays open.
 *     - All other pages: redirects the current tab to the PayPal approval URL.
 *
 * Coins are credited via:
 *  - Primary:  `POST /api/coins/capture` called by wallet.tsx after PayPal
 *              redirects back with ?token=ORDER_ID&PayerID=PAYER_ID
 *  - Backup:   PayPal `PAYMENT.CAPTURE.COMPLETED` webhook (idempotent)
 */
import { useCallback, useRef } from "react";
import { useToast } from "@/hooks/use-toast";

declare global {
  interface Window {
    Capacitor?: {
      Plugins: {
        Browser: { open: (opts: { url: string }) => Promise<void> };
      };
    };
  }
}

function isCapacitorNative(): boolean {
  return typeof window !== "undefined" && typeof window.Capacitor !== "undefined";
}

function isOnCallPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/call/");
}

export const usePaypal = () => {
  const { toast }  = useToast();
  const pollTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearPollTimers = () => {
    pollTimers.current.forEach(clearTimeout);
    pollTimers.current = [];
  };

  const schedulePoll = (onSuccess: () => void) => {
    clearPollTimers();
    [3_000, 8_000, 18_000, 35_000].forEach((delay) => {
      const t = setTimeout(() => onSuccess(), delay);
      pollTimers.current.push(t);
    });
  };

  const openCheckout = useCallback(
    async (checkoutUrl: string | null | undefined, onSuccess?: () => void) => {
      if (!checkoutUrl) {
        toast({ title: "Payment unavailable — missing approval URL", variant: "destructive" });
        return;
      }

      // ── Capacitor native path ────────────────────────────────────────────
      if (isCapacitorNative()) {
        await window.Capacitor!.Plugins.Browser.open({ url: checkoutUrl });
        toast({
          title:       "PayPal opened",
          description: "Complete payment in the browser. Coins will appear automatically.",
        });
        if (onSuccess) schedulePoll(onSuccess);
        return;
      }

      // ── In-call top-up: new tab so the call isn't disrupted ──────────────
      if (isOnCallPage()) {
        window.open(checkoutUrl, "_blank", "noopener,noreferrer");
        toast({
          title:       "PayPal opened in new tab",
          description: "Complete the payment there — coins will appear here automatically.",
        });
        if (onSuccess) schedulePoll(onSuccess);
        return;
      }

      // ── Standard web redirect ────────────────────────────────────────────
      window.location.href = checkoutUrl;
    },
    [toast]
  );

  return { openCheckout, clearPollTimers };
};
