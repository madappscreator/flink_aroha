import { Video, Flame, MapPin, Star, Zap, Heart } from "lucide-react";

const HOSTS = [
  { id: 1, name: "Priya S.", age: 24, city: "Mumbai", rate: 45, rating: 4.9, online: true,  gradient: "from-pink-400 to-rose-600" },
  { id: 2, name: "Ananya K.", age: 22, city: "Delhi", rate: 55, rating: 4.7, online: true,  gradient: "from-violet-400 to-purple-600" },
  { id: 3, name: "Meera R.", age: 26, city: "Bangalore", rate: 65, rating: 4.8, online: false, gradient: "from-orange-400 to-pink-600" },
  { id: 4, name: "Ishita V.", age: 23, city: "Pune", rate: 50, rating: 4.6, online: true,  gradient: "from-cyan-400 to-blue-600" },
];

export function Discover() {
  const bg = {
    background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)",
    minHeight: "100vh",
  };

  const accentGrad = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

  const glass = {
    background: "rgba(255,255,255,0.04)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "20px",
  };

  const pill = {
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: "9999px",
  };

  return (
    <div style={bg} className="overflow-y-auto text-white font-sans">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-12 pb-4">
        <div>
          <p className="text-xs text-white/50 uppercase tracking-widest mb-0.5">Good evening</p>
          <h1 className="text-2xl font-bold">Discover</h1>
        </div>
        <div className="flex items-center gap-3">
          {/* Streak badge */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full" style={{
            background: "rgba(255,138,0,0.12)",
            border: "1px solid rgba(255,138,0,0.3)",
          }}>
            <Flame className="w-3.5 h-3.5" style={{ color: "#FF8A00" }} />
            <span className="text-xs font-bold" style={{ color: "#FF8A00" }}>3 day streak</span>
          </div>
          {/* Avatar */}
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold" style={{
            background: accentGrad,
            boxShadow: "0 0 18px rgba(255,61,109,0.45)",
          }}>
            R
          </div>
        </div>
      </div>

      {/* Daily reward banner */}
      <div className="mx-5 mb-4 p-4 rounded-2xl" style={{
        background: "linear-gradient(135deg, rgba(255,138,0,0.12), rgba(209,0,255,0.12))",
        border: "1px solid rgba(255,138,0,0.25)",
      }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: accentGrad }}>
              <Zap className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold">Daily Reward · Day 3</p>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.55)" }}>5% off your next coin purchase</p>
            </div>
          </div>
          <button className="px-4 py-1.5 rounded-full text-xs font-bold text-white" style={{ background: accentGrad, boxShadow: "0 0 14px rgba(255,61,109,0.4)" }}>
            Claim
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 px-5 mb-5 overflow-x-auto no-scrollbar">
        {["All", "Online Now", "Featured", "New"].map((tab, i) => (
          <button key={tab} className="flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition-all" style={
            i === 0
              ? { background: accentGrad, color: "#fff", boxShadow: "0 0 16px rgba(255,61,109,0.4)" }
              : { ...pill, color: "rgba(255,255,255,0.6)" }
          }>
            {tab}
          </button>
        ))}
      </div>

      {/* Host grid */}
      <div className="px-5 grid grid-cols-2 gap-3 pb-28">
        {HOSTS.map((h) => (
          <div key={h.id} className="relative overflow-hidden" style={{ ...glass, padding: 0 }}>
            {/* Photo placeholder */}
            <div className={`w-full h-44 bg-gradient-to-br ${h.gradient} relative`}>
              {/* Online dot */}
              {h.online && (
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-2 py-0.5 rounded-full" style={{
                  background: "rgba(0,0,0,0.45)",
                  backdropFilter: "blur(8px)",
                }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse block" style={{ boxShadow: "0 0 6px #4ade80" }} />
                  <span className="text-[10px] text-white/80 font-medium">Online</span>
                </div>
              )}
              {/* Rate badge */}
              <div className="absolute bottom-2.5 right-2.5 px-2 py-1 rounded-lg text-[10px] font-bold text-white" style={{
                background: "rgba(0,0,0,0.5)",
                backdropFilter: "blur(8px)",
                border: "1px solid rgba(255,255,255,0.15)",
              }}>
                {h.rate} 🪙/min
              </div>
            </div>

            {/* Info */}
            <div className="p-3">
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm font-bold truncate">{h.name}, {h.age}</p>
                <div className="flex items-center gap-0.5">
                  <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                  <span className="text-[11px] font-semibold text-yellow-300">{h.rating}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 mb-3">
                <MapPin className="w-2.5 h-2.5" style={{ color: "rgba(255,255,255,0.4)" }} />
                <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.5)" }}>{h.city}</span>
              </div>
              <button className="w-full py-2 rounded-xl text-[11px] font-bold text-white flex items-center justify-center gap-1.5 transition-all" style={{
                background: h.online ? accentGrad : "rgba(255,255,255,0.08)",
                boxShadow: h.online ? "0 0 18px rgba(255,61,109,0.35)" : "none",
              }}>
                <Video className="w-3.5 h-3.5" />
                {h.online ? "Call Now" : "Notify Me"}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom nav */}
      <div className="fixed bottom-0 left-0 right-0 flex justify-around items-center py-4 px-6" style={{
        background: "rgba(10,0,21,0.85)",
        backdropFilter: "blur(24px)",
        borderTop: "1px solid rgba(255,255,255,0.07)",
      }}>
        {[
          { icon: "🔥", label: "Discover", active: true },
          { icon: "💬", label: "Messages", active: false },
          { icon: "💰", label: "Wallet", active: false },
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
