/**
 * In-call PayPal top-up bottom sheet.
 *
 * Renders ON TOP of the active call — no navigation, no new window.
 * Uses the PayPal JS SDK Buttons component so payment happens in PayPal's
 * own secure popup/overlay.  The video call continues in the background.
 *
 * Flow:
 *   1. User selects a package (default: most popular).
 *   2. Taps the PayPal button → PayPal opens its payment popup.
 *   3. onApprove → POST /api/coins/capture → onSuccess(coinsAdded, pkgName).
 */
import { useEffect, useRef, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Loader2, Zap } from "lucide-react";
import { usePayPalSdk } from "@/hooks/use-paypal-sdk";

export interface CoinPackage {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceUsd: number;
  popular: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packages: CoinPackage[];
  callRate: number;
  timeRemainingSeconds: number | null;
  userId: string;
  onSuccess: (coinsAdded: number, packageName: string) => void;
}

// ── PayPal Buttons renderer (one instance per selected package) ───────────────

interface ButtonAreaProps {
  pkg: CoinPackage;
  userId: string;
  onSuccess: (coins: number, name: string) => void;
  onPayPalError: () => void;
}

function PayPalButtonArea({ pkg, userId, onSuccess, onPayPalError }: ButtonAreaProps) {
  const { sdkReady } = usePayPalSdk();
  const containerRef  = useRef<HTMLDivElement>(null);
  const instanceRef   = useRef<{ close: () => void } | null>(null);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    if (!sdkReady || !containerRef.current) return;

    type PayPalWindow = typeof window & {
      paypal?: {
        Buttons: (opts: object) => {
          isEligible: () => boolean;
          render: (el: HTMLElement) => Promise<void>;
          close: () => void;
        };
      };
    };
    const paypal = (window as PayPalWindow).paypal;
    if (!paypal?.Buttons) return;

    instanceRef.current?.close();
    setRenderError(false);

    const buttons = paypal.Buttons({
      style: { layout: "vertical", color: "gold", shape: "pill", label: "pay", height: 48 },

      createOrder: async () => {
        const res = await fetch("/api/coins/order", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ firebaseUid: userId, packageId: pkg.id }),
        });
        if (!res.ok) throw new Error("Order creation failed");
        const data = await res.json() as { sessionId: string };
        return data.sessionId;
      },

      onApprove: async (data: { orderID: string }) => {
        const res = await fetch("/api/coins/capture", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ firebaseUid: userId, orderId: data.orderID }),
        });
        if (!res.ok) throw new Error("Capture failed");
        const result = await res.json() as { coins: number };
        onSuccess(result.coins, pkg.name);
      },

      onError: () => {
        setRenderError(true);
        onPayPalError();
      },
    });

    if (!buttons.isEligible()) {
      setRenderError(true);
      return;
    }

    buttons.render(containerRef.current).catch(() => setRenderError(true));
    instanceRef.current = buttons;

    return () => {
      instanceRef.current?.close();
      instanceRef.current = null;
    };
  }, [sdkReady, pkg.id, userId]);

  if (!sdkReady) {
    return (
      <div className="flex items-center justify-center py-5 text-muted-foreground gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="text-sm">Loading PayPal…</span>
      </div>
    );
  }

  if (renderError) {
    return (
      <p className="text-center text-sm text-destructive py-4">
        PayPal couldn't load. Please try again.
      </p>
    );
  }

  return <div ref={containerRef} className="min-h-[52px]" />;
}

// ── Main sheet component ──────────────────────────────────────────────────────

export function PayPalTopUpSheet({
  open,
  onOpenChange,
  packages,
  callRate,
  timeRemainingSeconds,
  userId,
  onSuccess,
}: Props) {
  const topupPackages = [...packages]
    .sort((a, b) => a.priceUsd - b.priceUsd)
    .slice(0, 3);

  const defaultPkg = topupPackages.find((p) => p.popular) ?? topupPackages[1] ?? topupPackages[0];
  const [selectedPkg, setSelectedPkg] = useState<CoinPackage | null>(null);

  useEffect(() => {
    if (open && topupPackages.length > 0) {
      setSelectedPkg(defaultPkg ?? topupPackages[0]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const activePkg          = selectedPkg ?? topupPackages[0] ?? null;
  const timeRemainingMins  = timeRemainingSeconds !== null ? Math.floor(timeRemainingSeconds / 60) : null;
  const timeRemainingSecs  = timeRemainingSeconds !== null ? timeRemainingSeconds % 60 : null;

  const handleSuccess = (coins: number, name: string) => {
    onSuccess(coins, name);
  };

  const handlePayPalError = () => {};

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl pb-10 max-h-[90vh] overflow-y-auto">
        <SheetHeader className="mb-5">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <Zap className="w-5 h-5 text-orange-500" />
            Quick Top Up
          </SheetTitle>
          {timeRemainingSeconds !== null && (
            <p className="text-sm text-muted-foreground text-left">
              {timeRemainingSeconds <= 0
                ? "Your balance has run out."
                : `~${timeRemainingMins}m ${timeRemainingSecs}s remaining at current rate.`}
            </p>
          )}
        </SheetHeader>

        {/* ── Package cards ── */}
        <div className="space-y-2 mb-5">
          {topupPackages.map((pkg) => {
            const isSelected = activePkg?.id === pkg.id;
            const totalCoins = pkg.coins + pkg.bonusCoins;
            const minsAdded  = callRate > 0 ? Math.floor(totalCoins / callRate) : 0;

            return (
              <button
                key={pkg.id}
                onClick={() => setSelectedPkg(pkg)}
                className={`w-full flex items-center justify-between rounded-2xl px-5 py-3.5 border transition-all text-left ${
                  isSelected
                    ? "bg-orange-50 border-orange-400 dark:bg-orange-950/30 dark:border-orange-500"
                    : "bg-muted/40 border-border hover:bg-muted/70"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-base">{totalCoins} coins</p>
                    {pkg.popular && (
                      <span className="text-[10px] bg-orange-500 text-white font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
                        Popular
                      </span>
                    )}
                  </div>
                  {pkg.bonusCoins > 0 && (
                    <p className="text-xs text-orange-500 font-medium">+{pkg.bonusCoins} bonus</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-0.5">
                    ≈ {minsAdded} more {minsAdded === 1 ? "minute" : "minutes"} of calling
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg font-bold text-orange-500">
                    ${pkg.priceUsd.toFixed(2)}
                  </span>
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                      isSelected
                        ? "border-orange-500 bg-orange-500"
                        : "border-muted-foreground/30"
                    }`}
                  >
                    {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* ── PayPal button for selected package ── */}
        {activePkg && (
          <PayPalButtonArea
            key={activePkg.id}
            pkg={activePkg}
            userId={userId}
            onSuccess={handleSuccess}
            onPayPalError={handlePayPalError}
          />
        )}

        <p className="text-xs text-muted-foreground text-center mt-4">
          The call stays active while you pay. Coins added instantly on approval.
        </p>
      </SheetContent>
    </Sheet>
  );
}
