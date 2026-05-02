import { Flame, Percent, Sparkles, ArrowUpRight, History, Lock, Zap } from "lucide-react";

const PACKAGES = [
  { id: "pack_50",   coins: 50,   price: 49,  bonus: 0,   popular: false },
  { id: "pack_150",  coins: 150,  price: 129, bonus: 10,  popular: false },
  { id: "pack_350",  coins: 350,  price: 284, bonus: 30,  origPrice: 299, popular: true  },
  { id: "pack_700",  coins: 700,  price: 549, bonus: 100, popular: false },
  { id: "pack_1500", coins: 1500, price: 999, bonus: 250, popular: false },
];

const TRANSACTIONS = [
  { desc: "Purchased Popular Pack (380 coins)",      amount: "+380", plus: true,  time: "Today, 2:41 PM" },
  { desc: "Video call with Priya S.",                amount: "-90",  plus: false, time: "Today, 1:15 PM" },
  { desc: "First purchase bonus (+30% — 114 coins)", amount: "+114", plus: true,  time: "Today, 2:41 PM" },
  { desc: "Daily login reward (Day 3)",              amount: "+2",   plus: true,  time: "Yesterday" },
];

export function Wallet() {
  const bg = {
    background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)",
    minHeight: "100vh",
  };

  const accentGrad = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";
  const accentGradHoriz = "linear-gradient(90deg, #FF8A00, #FF3D6D, #D100FF)";

  const glass = (radius = 20) => ({
    background: "rgba(255,255,255,0.04)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: `${radius}px`,
  });

  return (
    <div style={bg} className="overflow-y-auto text-white font-sans pb-28">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-12 pb-5">
        <div>
          <p className="text-xs text-white/40 uppercase tracking-widest mb-0.5">Overview</p>
          <h1 className="text-2xl font-bold">My Wallet</h1>
        </div>
        <button className="w-9 h-9 rounded-full flex items-center justify-center" style={glass(999)}>
          <History className="w-4 h-4 text-white/60" />
        </button>
      </div>

      {/* Balance card */}
      <div className="mx-5 mb-4 p-5 relative overflow-hidden" style={{
        background: accentGrad,
        borderRadius: "24px",
        boxShadow: "0 8px 40px rgba(209,0,255,0.3), 0 4px 20px rgba(255,61,109,0.2)",
      }}>
        {/* Background flame */}
        <div className="absolute right-4 top-0 bottom-0 flex items-center opacity-10 pointer-events-none">
          <Flame className="w-28 h-28" />
        </div>
        <p className="text-white/70 text-xs uppercase tracking-widest mb-2">Available Balance</p>
        <div className="flex items-end gap-2 mb-1">
          <span className="text-5xl font-black">1,204</span>
          <span className="text-lg mb-1 font-medium opacity-80">coins</span>
        </div>
        <p className="text-white/60 text-xs">≈ ₹939.12 at current rate</p>

        {/* Quick actions */}
        <div className="flex gap-2 mt-4">
          <button className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold" style={{
            background: "rgba(255,255,255,0.2)",
            backdropFilter: "blur(8px)",
            border: "1px solid rgba(255,255,255,0.3)",
          }}>
            <ArrowUpRight className="w-3.5 h-3.5" /> Buy More
          </button>
        </div>
      </div>

      {/* First purchase bonus banner */}
      <div className="mx-5 mb-3 p-4 rounded-2xl flex items-start gap-3" style={{
        background: "linear-gradient(135deg, rgba(255,138,0,0.10), rgba(255,61,109,0.08))",
        border: "1px solid rgba(255,138,0,0.25)",
      }}>
        <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg, #FF8A00, #FF3D6D)" }}>
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold" style={{ color: "#FF8A00" }}>First Top-Up Bonus — 30% Extra!</p>
          <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.5)" }}>Buy any pack and receive 30% more coins added automatically.</p>
        </div>
      </div>

      {/* Streak discount banner */}
      <div className="mx-5 mb-5 p-4 rounded-2xl flex items-start gap-3" style={{
        background: "linear-gradient(135deg, rgba(209,0,255,0.10), rgba(255,61,109,0.08))",
        border: "1px solid rgba(209,0,255,0.25)",
      }}>
        <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg, #D100FF, #FF3D6D)" }}>
          <Percent className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold" style={{ color: "#D100FF" }}>5% Streak Discount Active</p>
          <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.5)" }}>Your 3-day streak unlocked a 5% discount on your next purchase.</p>
        </div>
      </div>

      {/* Buy coins section */}
      <div className="px-5 mb-5">
        <h2 className="text-base font-bold mb-3 flex items-center gap-2">
          <Zap className="w-4 h-4" style={{ color: "#FF8A00" }} /> Buy Coins
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {PACKAGES.map((pkg) => (
            <div key={pkg.id} className="relative overflow-hidden" style={{
              ...glass(18),
              ...(pkg.popular ? {
                border: "1px solid rgba(255,61,109,0.4)",
                boxShadow: "0 0 20px rgba(255,61,109,0.12)",
              } : {}),
            }}>
              {pkg.popular && (
                <div className="absolute top-0 right-0 px-2 py-0.5 text-[9px] font-bold text-white rounded-bl-xl" style={{ background: accentGrad }}>
                  POPULAR
                </div>
              )}
              <div className="p-3.5 pt-4">
                <p className="text-xl font-black">{pkg.coins.toLocaleString()}</p>
                <p className="text-xs text-white/40 mb-0.5">coins</p>
                {pkg.bonus > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md mr-1" style={{
                    background: "rgba(255,138,0,0.15)", color: "#FF8A00"
                  }}>+{pkg.bonus} bonus</span>
                )}
                <p className="text-[10px] font-bold mt-1 mb-3" style={{ color: "rgba(255,255,255,0.3)" }}>+30% first bonus</p>
                <button className="w-full py-2 rounded-xl text-xs font-bold text-white" style={{
                  background: pkg.popular ? accentGrad : "rgba(255,255,255,0.07)",
                  border: pkg.popular ? "none" : "1px solid rgba(255,255,255,0.12)",
                  boxShadow: pkg.popular ? "0 0 16px rgba(255,61,109,0.3)" : "none",
                }}>
                  {pkg.origPrice ? (
                    <span className="flex items-center justify-center gap-1.5">
                      <span className="line-through opacity-40 text-[10px]">₹{pkg.origPrice}</span>
                      <span>₹{pkg.price}</span>
                    </span>
                  ) : `₹${pkg.price}`}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Transaction history */}
      <div className="px-5">
        <h2 className="text-base font-bold mb-3 flex items-center gap-2">
          <History className="w-4 h-4 text-white/50" /> Recent
        </h2>
        <div style={glass(20)} className="overflow-hidden">
          {TRANSACTIONS.map((tx, i) => (
            <div key={i} className="flex items-center justify-between px-4 py-3" style={{
              borderBottom: i < TRANSACTIONS.length - 1 ? "1px solid rgba(255,255,255,0.05)" : "none"
            }}>
              <div>
                <p className="text-xs font-medium leading-tight">{tx.desc}</p>
                <p className="text-[10px] mt-0.5" style={{ color: "rgba(255,255,255,0.35)" }}>{tx.time}</p>
              </div>
              <span className="text-sm font-bold ml-3 flex-shrink-0" style={{
                color: tx.plus ? "#4ade80" : "rgba(255,255,255,0.7)"
              }}>{tx.amount}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom nav */}
      <div className="fixed bottom-0 left-0 right-0 flex justify-around items-center py-4 px-6" style={{
        background: "rgba(10,0,21,0.85)",
        backdropFilter: "blur(24px)",
        borderTop: "1px solid rgba(255,255,255,0.07)",
      }}>
        {[
          { icon: "🔥", label: "Discover", active: false },
          { icon: "💬", label: "Messages", active: false },
          { icon: "💰", label: "Wallet", active: true },
          { icon: "👤", label: "Profile", active: false },
        ].map((item) => (
          <button key={item.label} className="flex flex-col items-center gap-1">
            <span className="text-lg">{item.icon}</span>
            <span className="text-[10px] font-semibold" style={{
              color: item.active ? "#FF8A00" : "rgba(255,255,255,0.35)",
            }}>{item.label}</span>
            {item.active && (
              <span className="w-1 h-1 rounded-full" style={{ background: "#FF8A00", boxShadow: "0 0 6px #FF8A00" }} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
