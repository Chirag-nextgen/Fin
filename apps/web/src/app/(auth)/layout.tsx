export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
              <span className="text-black font-bold text-lg">F</span>
            </div>
            <span className="text-white text-2xl font-bold tracking-tight">Fin</span>
          </div>
          <p className="text-gray-400 text-sm">Paper trading with real market data</p>
        </div>
        {children}
        <p className="text-center text-gray-500 text-xs mt-6">
          Simulated trading only. Not financial advice. Educational purposes only.
        </p>
      </div>
    </div>
  );
}
