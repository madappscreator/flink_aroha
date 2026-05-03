/**
 * Stripe Checkout redirect hook.
 *
 * Two code paths:
 *
 *  1. Capacitor (native Android/iOS app wrapper):
 *     Opens the Stripe Checkout URL in an external browser tab via
 *     `Capacitor.Plugins.Browser.open()`. This keeps the payment outside the
 *     WebView so Google Play billing rules do NOT apply.
 *
 *  2. Plain web browser:
 *     - During a live call: opens in a new window so the call screen stays open.
 *     - All other pages: redirects the current tab to the Stripe Checkout URL.
 *
 * Coins are credited exclusively via the server-side Stripe webhook
 * (checkout.session.completed). The client polls the wallet balance to
 * pick up the update.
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

export const useStripe = () => {
  const { toast }   = useToast();
  const pollTimers  = useRef<ReturnType<typeof setTimeout>[]>([]);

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
        toast({ title: "Payment unavailable — missing checkout URL", variant: "destructive" });
        return;
      }

      // ── Capacitor native path ───────────────────────────────────────────
      if (isCapacitorNative()) {
        await window.Capacitor!.Plugins.Browser.open({ url: checkoutUrl });
        toast({
          title:       "Payment window opened",
          description: "Complete the payment in the browser. Coins will appear automatically.",
        });
        if (onSuccess) schedulePoll(onSuccess);
        return;
      }

      // ── In-call top-up: open in new tab so the call isn't disrupted ─────
      if (isOnCallPage()) {
        window.open(checkoutUrl, "_blank", "noopener,noreferrer");
        toast({
          title:       "Payment opened in new tab",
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
