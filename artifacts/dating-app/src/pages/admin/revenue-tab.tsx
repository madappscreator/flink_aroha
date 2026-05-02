import { useQuery } from "@tanstack/react-query";
import { Loader2, TrendingUp, Phone, Gift, DollarSign } from "lucide-react";

interface RevenueData {
  coinsPurchased:   { today: number; week: number; month: number; allTime: number };
  callCoinsCharged: { today: number; week: number; month: number; allTime: number };
  giftCoinsCharged: { today: number; week: number; month: number; allTime: number };
  platformEarnings: { today: number; week: number; month: number; allTime: number };
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function fetchRevenue(adminUid: string): Promise<RevenueData> {
  const res = await fetch(`${BASE}/api/admin/revenue?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch revenue");
  return res.json();
}

function StatCard({
  icon: Icon,
  iconColor,
  label,
  today,
  week,
  month,
  allTime,
  suffix = " coins",
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  label: string;
  today:   number;
  week:    number;
  month:   number;
  allTime: number;
  suffix?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconColor}`}>
          <Icon className="w-4 h-4 text-white" />
        </div>
        <span className="font-semibold text-sm">{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Today",    value: today   },
          { label: "7 days",   value: week    },
          { label: "Month",    value: month   },
          { label: "All time", value: allTime },
        ].map(({ label: l, value }) => (
          <div key={l} className="text-center">
            <div className="text-2xl font-bold">{value.toLocaleString()}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{l}</div>
            <div className="text-xs text-muted-foreground">{suffix}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RevenueTab({ adminUid }: { adminUid: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey:  ["admin-revenue"],
    queryFn:   () => fetchRevenue(adminUid),
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="text-center py-16 text-muted-foreground">Failed to load revenue data</div>
    );
  }

  const { coinsPurchased, callCoinsCharged, giftCoinsCharged, platformEarnings } = data;

  // Approx INR value (1 coin ≈ ₹0.78, based on 50 pack @ ₹39)
  const COIN_TO_INR = 0.78;
  const inrToday   = (platformEarnings.today   * COIN_TO_INR).toFixed(0);
  const inrWeek    = (platformEarnings.week    * COIN_TO_INR).toFixed(0);
  const inrMonth   = (platformEarnings.month   * COIN_TO_INR).toFixed(0);
  const inrAllTime = (platformEarnings.allTime * COIN_TO_INR).toFixed(0);

  return (
    <div className="space-y-5">
      <h2 className="font-semibold">Platform Revenue</h2>

      <StatCard
        icon={TrendingUp}
        iconColor="bg-gradient-to-br from-orange-400 to-orange-600"
        label="Coins Purchased"
        today={coinsPurchased.today}
        week={coinsPurchased.week}
        month={coinsPurchased.month}
        allTime={coinsPurchased.allTime}
      />

      <StatCard
        icon={Phone}
        iconColor="bg-gradient-to-br from-violet-500 to-violet-700"
        label="Call Coins Charged"
        today={callCoinsCharged.today}
        week={callCoinsCharged.week}
        month={callCoinsCharged.month}
        allTime={callCoinsCharged.allTime}
      />

      <StatCard
        icon={Gift}
        iconColor="bg-gradient-to-br from-pink-500 to-pink-700"
        label="Gift Coins Charged"
        today={giftCoinsCharged.today}
        week={giftCoinsCharged.week}
        month={giftCoinsCharged.month}
        allTime={giftCoinsCharged.allTime}
      />

      {/* Platform earnings highlight */}
      <div className="rounded-xl border border-green-600/20 bg-green-600/5 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-500 to-green-700 flex items-center justify-center">
            <DollarSign className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-sm text-green-600">Platform Earnings (60% share)</span>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Today",    coins: platformEarnings.today,   inr: inrToday   },
            { label: "7 days",   coins: platformEarnings.week,    inr: inrWeek    },
            { label: "Month",    coins: platformEarnings.month,   inr: inrMonth   },
            { label: "All time", coins: platformEarnings.allTime, inr: inrAllTime },
          ].map(({ label, coins, inr }) => (
            <div key={label} className="text-center">
              <div className="text-2xl font-bold text-green-600">{coins.toLocaleString()}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
              <div className="text-xs font-medium text-green-600/80">≈ ₹{inr}</div>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Platform earnings = 60% of all call coins + 60% of all gift coins.
        INR estimates use ₹0.78/coin (based on the Starter Pack rate).
      </p>
    </div>
  );
}
