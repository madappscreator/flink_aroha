import { Star, Video, Phone, Edit2, Settings, ChevronRight, Award, Flame, Shield } from "lucide-react";

const INTERESTS = ["Travel", "Music", "Art", "Fitness", "Food", "Tech", "Movies"];

export function Profile() {
  const bg = {
    background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)",
    minHeight: "100vh",
  };

  const accentGrad = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

  const glass = (radius = 20) => ({
    background: "rgba(255,255,255,0.04)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: `${radius}px`,
  });

  const levelPct = 68;

  return (
    <div style={bg} className="overflow-y-auto text-white font-sans pb-28">
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pt-12 pb-4">
        <h1 className="text-2xl font-bold">Profile</h1>
        <button className="w-9 h-9 rounded-full flex items-center justify-center" style={glass(999)}>
          <Settings className="w-4 h-4 text-white/60" />
        </button>
      </div>

      {/* Profile hero */}
      <div className="flex flex-col items-center px-5 pb-6">
        {/* Avatar ring */}
        <div className="relative mb-4">
          <div className="w-24 h-24 rounded-full p-0.5" style={{ background: accentGrad, boxShadow: "0 0 30px rgba(209,0,255,0.45), 0 0 60px rgba(255,61,109,0.2)" }}>
            <div className="w-full h-full rounded-full bg-gradient-to-br from-violet-600 to-pink-600 flex items-center justify-center text-3xl font-black">
              R
            </div>
          </div>
          {/* Edit button */}
          <button className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center shadow-lg" style={{
            background: accentGrad,
            boxShadow: "0 0 12px rgba(255,61,109,0.5)",
          }}>
            <Edit2 className="w-3.5 h-3.5 text-white" />
          </button>
        </div>

        <h2 className="text-xl font-bold mb-0.5">Rahul Mehta</h2>
        <p className="text-sm text-white/50 mb-3">rahul.mehta@gmail.com</p>

        {/* Badges row */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full" style={{
            background: "rgba(255,138,0,0.12)",
            border: "1px solid rgba(255,138,0,0.3)",
          }}>
            <Award className="w-3 h-3" style={{ color: "#FF8A00" }} />
            <span className="text-xs font-bold" style={{ color: "#FF8A00" }}>Level 4</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full" style={{
            background: "rgba(74,222,128,0.1)",
            border: "1px solid rgba(74,222,128,0.25)",
          }}>
            <Shield className="w-3 h-3 text-green-400" />
            <span className="text-xs font-bold text-green-400">Verified</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full" style={{
            background: "rgba(255,138,0,0.10)",
            border: "1px solid rgba(255,138,0,0.2)",
          }}>
            <Flame className="w-3 h-3" style={{ color: "#FF8A00" }} />
            <span className="text-xs font-bold" style={{ color: "#FF8A00" }}>3 🔥</span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="mx-5 mb-5 grid grid-cols-3 gap-3">
        {[
          { icon: <Video className="w-4 h-4" />, value: "47", label: "Calls Made", color: "#FF3D6D" },
          { icon: <Star className="w-4 h-4" />,  value: "4.6", label: "Avg Rating", color: "#FF8A00" },
          { icon: <Phone className="w-4 h-4" />, value: "12h", label: "Call Time", color: "#D100FF" },
        ].map((stat) => (
          <div key={stat.label} className="flex flex-col items-center p-3.5" style={glass(16)}>
            <span style={{ color: stat.color }} className="mb-1.5">{stat.icon}</span>
            <p className="text-lg font-black">{stat.value}</p>
            <p className="text-[10px] text-white/40 text-center leading-tight">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Level progress */}
      <div className="mx-5 mb-5 p-4" style={glass(20)}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" style={{ color: "#FF8A00" }} />
            <span className="text-sm font-bold">Level Progress</span>
          </div>
          <span className="text-xs text-white/40">Lv 4 → 5</span>
        </div>
        <div className="h-2 rounded-full overflow-hidden mb-1.5" style={{ background: "rgba(255,255,255,0.07)" }}>
          <div className="h-full rounded-full transition-all" style={{
            width: `${levelPct}%`,
            background: accentGrad,
            boxShadow: "0 0 8px rgba(255,61,109,0.6)",
          }} />
        </div>
        <div className="flex justify-between">
          <span className="text-[10px] text-white/40">6,800 / 10,000 XP</span>
          <span className="text-[10px] font-bold" style={{ color: "#FF8A00" }}>{levelPct}%</span>
        </div>
      </div>

      {/* Coin balance highlight */}
      <div className="mx-5 mb-5 p-4 flex items-center justify-between" style={{
        background: "linear-gradient(135deg, rgba(255,138,0,0.08), rgba(209,0,255,0.08))",
        border: "1px solid rgba(255,138,0,0.2)",
        borderRadius: "20px",
      }}>
        <div>
          <p className="text-xs text-white/40 mb-0.5">Coin Balance</p>
          <p className="text-2xl font-black">1,204 <span className="text-sm font-normal text-white/50">coins</span></p>
        </div>
        <button className="px-4 py-2 rounded-full text-xs font-bold text-white" style={{
          background: accentGrad,
          boxShadow: "0 0 16px rgba(255,61,109,0.35)",
        }}>
          Top Up
        </button>
      </div>

      {/* Interests */}
      <div className="mx-5 mb-5">
        <p className="text-sm font-bold mb-3 text-white/70">Interests</p>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((tag) => (
            <span key={tag} className="px-3 py-1.5 rounded-full text-xs font-medium" style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.7)",
            }}>
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Menu rows */}
      <div className="mx-5 space-y-2">
        {[
          { icon: "✏️", label: "Edit Profile" },
          { icon: "📞", label: "Call History" },
          { icon: "🎁", label: "Refer & Earn" },
          { icon: "🔒", label: "Privacy & Security" },
          { icon: "🚪", label: "Sign Out",  danger: true },
        ].map((item) => (
          <button key={item.label} className="w-full flex items-center justify-between p-4" style={{
            ...glass(14),
            ...(item.danger ? { border: "1px solid rgba(239,68,68,0.2)" } : {}),
          }}>
            <div className="flex items-center gap-3">
              <span className="text-base">{item.icon}</span>
              <span className="text-sm font-medium" style={{ color: item.danger ? "rgba(239,68,68,0.85)" : "rgba(255,255,255,0.85)" }}>
                {item.label}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-white/25" />
          </button>
        ))}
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
          { icon: "💰", label: "Wallet", active: false },
          { icon: "👤", label: "Profile", active: true },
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
