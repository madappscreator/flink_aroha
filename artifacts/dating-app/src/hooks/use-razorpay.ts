import { useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { useVerifyCoinPayment } from "@workspace/api-client-react";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface OrderData {
  orderId: string;   // field name from API response
  amount: number;    // in rupees (INR) — will be multiplied by 100 for paise
  currency: string;
  keyId: string;
  packageId: string;
  firebaseUid: string;
}

export const useRazorpay = () => {
  const { toast } = useToast();
  const verifyPayment = useVerifyCoinPayment();

  const loadRazorpay = useCallback(() => {
    return new Promise<boolean>((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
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
        key: orderData.keyId,
        amount: orderData.amount * 100,   // convert rupees → paise
        currency: orderData.currency,
        name: "Flink Arora",              // updated app name
        description: "Coin Purchase",
        image: "",
        order_id: orderData.orderId,      // use correct field name from API
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyPayment.mutateAsync({
              data: {
                firebaseUid: orderData.firebaseUid,
                packageId: orderData.packageId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              },
            });
            toast({
              title: "Payment Successful! 🎉",
              description: "Coins have been added to your wallet.",
            });
            if (onSuccess) onSuccess();
          } catch (error) {
            toast({
              title: "Payment Verification Failed",
              description: "Your payment was received but could not be verified. Contact support.",
              variant: "destructive",
            });
          }
        },
        prefill: {},
        theme: {
          color: "#f97316",
        },
        modal: {
          ondismiss: () => {
            // user closed modal — no action needed
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (response: { error: { description: string } }) => {
        toast({
          title: "Payment Failed",
          description: response.error.description || "Please try again.",
          variant: "destructive",
        });
      });
      rzp.open();
    },
    [loadRazorpay, verifyPayment, toast]
  );

  return { openCheckout };
};
