import { useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { useVerifyCoinPayment } from "@workspace/api-client-react";

export const useRazorpay = () => {
  const { toast } = useToast();
  const verifyPayment = useVerifyCoinPayment();

  const loadRazorpay = useCallback(() => {
    return new Promise((resolve) => {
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
    async (
      orderData: { id: string; amount: number; currency: string; keyId: string; packageId: string; firebaseUid: string },
      onSuccess?: () => void
    ) => {
      const res = await loadRazorpay();
      if (!res) {
        toast({ title: "Failed to load payment gateway", variant: "destructive" });
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "SoulCall",
        description: "Coin Purchase",
        order_id: orderData.id,
        handler: async (response: any) => {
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
            toast({ title: "Payment Successful", description: "Coins have been added to your wallet." });
            if (onSuccess) onSuccess();
          } catch (error) {
            toast({ title: "Payment Verification Failed", variant: "destructive" });
          }
        },
        theme: {
          color: "#f59e0b",
        },
      };

      const paymentObject = new (window as any).Razorpay(options);
      paymentObject.on("payment.failed", function (response: any) {
        toast({ title: "Payment Failed", description: response.error.description, variant: "destructive" });
      });
      paymentObject.open();
    },
    [loadRazorpay, verifyPayment, toast]
  );

  return { openCheckout };
};
