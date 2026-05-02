import { useCallback, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { useVerifyCoinPayment } from "@workspace/api-client-react";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface OrderData {
  orderId:     string;
  amount:      number;
  currency:    string;
  keyId:       string;
  packageId:   string;
  firebaseUid: string;
  coins?:      number;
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
      const loaded = await loadRazorpay();
      if (!loaded) {
        toast({ title: "Failed to load payment gateway", variant: "destructive" });
        return;
      }

      const options = {
        key:         orderData.keyId,
        amount:      orderData.amount * 100,
        currency:    orderData.currency,
        name:        "Flink Arora",
        description: "Coin Purchase",
        image:       "",
        order_id:    orderData.orderId,
        handler: async (response: {
          razorpay_order_id:   string;
          razorpay_payment_id: string;
          razorpay_signature:  string;
        }) => {
          try {
            // Validates client-side HMAC signature on our server.
            // Coins are credited exclusively via the Razorpay webhook
            // (payment.captured) — not here.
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

            // Immediate refresh (webhook may have already fired in production)
            if (onSuccess) onSuccess();

            // Staggered follow-up refreshes to catch the webhook credit
            clearPollTimers();
            [3000, 8000, 18000, 30000].forEach((delay) => {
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
