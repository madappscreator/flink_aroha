const BASE = (import.meta.env.BASE_URL ?? "").replace(/\/$/, "");

export interface RazorpayResult {
  success: boolean;
  coinsAdded: number;
  newBalance: number;
}

export interface RazorpayPrefill {
  name?:  string;
  email?: string;
  contact?: string;
}

export function useRazorpay() {
  const purchaseCoins = async (
    packageId:   string,
    firebaseUid: string,
    prefill?:    RazorpayPrefill,
  ): Promise<RazorpayResult> => {
    if (typeof Razorpay === "undefined") {
      throw new Error("Payment SDK not loaded. Please refresh the page and try again.");
    }

    // 1. Create Razorpay order on the server
    const orderRes = await fetch(`${BASE}/api/coins/order`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ packageId, firebaseUid }),
    });

    if (!orderRes.ok) {
      const err = await orderRes.json().catch(() => ({ error: "Failed to create order" }));
      throw new Error(err.error ?? "Failed to create order");
    }

    const { orderId, amount, currency, keyId, totalCoins } = await orderRes.json();

    // 2. Open Razorpay checkout (modal on web)
    return new Promise<RazorpayResult>((resolve, reject) => {
      const rzp = new Razorpay({
        key:         keyId,
        amount,
        currency:    currency ?? "INR",
        order_id:    orderId,
        name:        "Flink Aroha",
        description: `${totalCoins} Coins`,
        image:       "/logo-icon.png",
        theme:       { color: "#FF3D6D" },
        prefill: {
          name:    prefill?.name    ?? "",
          email:   prefill?.email   ?? "",
          contact: prefill?.contact ?? "",
        },
        handler: async (response) => {
          // 3. Verify payment server-side and credit coins
          try {
            const verifyRes = await fetch(`${BASE}/api/coins/verify`, {
              method:  "POST",
              headers: { "Content-Type": "application/json" },
              body:    JSON.stringify({ ...response, firebaseUid }),
            });
            const result: RazorpayResult = await verifyRes.json();
            if (result.success) {
              resolve(result);
            } else {
              reject(new Error("Payment verification failed"));
            }
          } catch {
            reject(new Error("Payment verification failed. Your coins may still be credited — check your balance in a few minutes."));
          }
        },
        modal: {
          ondismiss: () => reject(new Error("Payment cancelled")),
        },
      });
      rzp.open();
    });
  };

  return { purchaseCoins };
}
