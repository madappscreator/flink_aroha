/**
 * Razorpay checkout hook.
 *
 * Two code paths:
 *
 *  1. Capacitor (native Android/iOS app wrapper):
 *     Opens the checkout in an external Chrome Custom Tab / Safari View Controller
 *     via `Capacitor.Plugins.Browser.open()`. This ensures the payment flow runs
 *     outside the WebView, so Google Play billing rules do NOT apply — saving the
 *     15–30% Google commission on coin purchases.
 *
 *  2. Plain web browser:
 *     Uses the standard Razorpay checkout.js popup (existing behaviour).
 *
 * In both cases, coins are credited exclusively via the server-side webhook
 * (payment.captured event). The client only polls the wallet balance to pick
 * up the update.
 */
import { useCallback, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { useVerifyCoinPayment } from "@workspace/api-client-react";

declare global {
  interface Window {
    Razorpay: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Capacitor?: {
      Plugins: {
        Browser: {
          open: (options: { url: string }) => Promise<void>;
        };
      };
    };
  }
}

interface OrderData {
  orderId:         string;
  amount:          number;
  originalAmount?: number;
  discountApplied?: number;
  currency:        string;
  keyId:           string;
  packageId:       string;
  firebaseUid:     string;
  coins?:          number;
}

/** Returns true when running inside a Capacitor native app shell. */
function isCapacitorNative(): boolean {
  return typeof window !== "undefined" && typeof window.Capacitor !== "undefined";
}

/** Build the URL for the server-side hosted checkout page used in Capacitor flow. */
function buildCheckoutPageUrl(orderData: OrderData): string {
  const params = new URLSearchParams({
    orderId:     orderData.orderId,
    keyId:       orderData.keyId,
    amount:      String(orderData.amount),
    currency:    orderData.currency,
    firebaseUid: orderData.firebaseUid,
    packageId:   orderData.packageId,
    coins:       String(orderData.coins ?? 0),
  });
  return `${window.location.origin}/api/coins/checkout-page?${params.toString()}`;
}

export const useRazorpay = () => {
  const { toast }     = useToast();
  const verifyPayment = useVerifyCoinPayment();
  const pollTimers    = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearPollTimers = () => {
    pollTimers.current.forEach(clearTimeout);
    pollTimers.current = [];
  };

  const loadRazorpay = useCallback(() => {
    return new Promise<boolean>((resolve) => {
      if (window.Razorpay) { resolve(true); return; }
      const script   = document.createElement("script");
      script.src     = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload  = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }, []);

  const openCheckout = useCallback(
    async (orderData: OrderData, onSuccess?: () => void) => {

      // ── Path 1: Capacitor native context ───────────────────────────────────
      // Opens checkout in an external browser tab to avoid WebView / Google
      // Play billing restrictions.
      if (isCapacitorNative()) {
        const checkoutUrl = buildCheckoutPageUrl(orderData);
        await window.Capacitor!.Plugins.Browser.open({ url: checkoutUrl });

        toast({
          title:       "Payment window opened",
          description: "Complete the payment in the browser. Coins will appear automatically.",
        });

        // Poll wallet balance — coins arrive via webhook while the external
        // browser is open (or shortly after).
        if (onSuccess) onSuccess();
        clearPollTimers();
        [3_000, 8_000, 18_000, 30_000].forEach((delay) => {
          const t = setTimeout(() => { if (onSuccess) onSuccess(); }, delay);
          pollTimers.current.push(t);
        });
        return;
      }

      // ── Path 2: Standard web browser — Razorpay popup ─────────────────────
      const loaded = await loadRazorpay();
      if (!loaded) {
        toast({ title: "Failed to load payment gateway", variant: "destructive" });
        return;
      }

      const options = {
        key:         orderData.keyId,
        amount:      orderData.amount * 100,
        currency:    orderData.currency,
        name:        "Flink Aroha",
        description: "Coin Purchase",
        image:       "",
        order_id:    orderData.orderId,
        handler: async (response: {
          razorpay_order_id:   string;
          razorpay_payment_id: string;
          razorpay_signature:  string;
        }) => {
          try {
            await verifyPayment.mutateAsync({
              data: {
                firebaseUid:       orderData.firebaseUid,
                packageId:         orderData.packageId,
                razorpayOrderId:   response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              },
            });

            toast({
              title:       "Payment confirmed!",
              description: "Your coins are being added — wallet updates in a moment.",
            });

            if (onSuccess) onSuccess();

            clearPollTimers();
            [3_000, 8_000, 18_000, 30_000].forEach((delay) => {
              const t = setTimeout(() => { if (onSuccess) onSuccess(); }, delay);
              pollTimers.current.push(t);
            });

          } catch {
            toast({
              title:       "Payment Verification Failed",
              description: "Your payment was received but could not be verified. Contact support.",
              variant:     "destructive",
            });
          }
        },
        prefill: {},
        theme: { color: "#f97316" },
        modal: {
          ondismiss: () => { clearPollTimers(); },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (response: { error: { description: string } }) => {
        toast({
          title:       "Payment Failed",
          description: response.error.description || "Please try again.",
          variant:     "destructive",
        });
      });
      rzp.open();
    },
    [loadRazorpay, verifyPayment, toast]
  );

  return { openCheckout };
};
