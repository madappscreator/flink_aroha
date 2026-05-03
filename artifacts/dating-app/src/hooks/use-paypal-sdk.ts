/**
 * Loads the PayPal JS SDK exactly once per page lifecycle.
 * Fetches the client ID from the API so it never appears in client bundles.
 * Returns { sdkReady } — true once window.paypal.Buttons is available.
 * Fails silently so a PayPal outage never breaks the rest of the app.
 */
import { useState, useEffect } from "react";

let sdkLoadPromise: Promise<void> | null = null;
let isSdkReady = false;

export function usePayPalSdk(): { sdkReady: boolean } {
  const [sdkReady, setSdkReady] = useState(isSdkReady);

  useEffect(() => {
    if (isSdkReady) {
      setSdkReady(true);
      return;
    }

    if (!sdkLoadPromise) {
      sdkLoadPromise = new Promise<void>((resolve, reject) => {
        fetch("/api/coins/paypal-client-id")
          .then((r) => r.json())
          .then(({ clientId }: { clientId: string | null }) => {
            if (!clientId) { reject(new Error("No PayPal client ID")); return; }
            if ((window as unknown as { paypal?: unknown }).paypal) {
              isSdkReady = true;
              resolve();
              return;
            }
            const existing = document.getElementById("paypal-sdk-script");
            if (existing) { existing.addEventListener("load", () => { isSdkReady = true; resolve(); }); return; }
            const script = document.createElement("script");
            script.id = "paypal-sdk-script";
            script.src = `https://www.paypal.com/sdk/js?client-id=${clientId}&currency=USD&intent=capture`;
            script.onload = () => { isSdkReady = true; resolve(); };
            script.onerror = () => reject(new Error("PayPal SDK load failed"));
            document.head.appendChild(script);
          })
          .catch(reject);
      });
    }

    sdkLoadPromise.then(() => setSdkReady(true)).catch(() => {});
  }, []);

  return { sdkReady };
}
