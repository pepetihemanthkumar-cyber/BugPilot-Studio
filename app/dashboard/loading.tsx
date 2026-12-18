export default function DashboardLoading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-28 bg-white/10" />
        <div className="h-10 w-64 bg-white/10" />
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-28" />
        ))}
      </div>
      <div className="frosted-glass h-72" />
    </div>
  );
}
