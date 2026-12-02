export function SkeletonBlock({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-md bg-white/[0.06] ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="surface-card rounded-lg p-4 space-y-3">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-7 w-14" />
            <SkeletonBlock className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="surface-card rounded-lg p-5 lg:col-span-2 space-y-4">
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-60 w-full" />
        </div>
        <div className="surface-card rounded-lg p-5 space-y-4">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-60 w-full" />
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton({ cards = 3 }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <SkeletonBlock className="h-6 w-44" />
          <SkeletonBlock className="h-3.5 w-72" />
        </div>
        <SkeletonBlock className="h-8 w-28" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="surface-card rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-4 w-48" />
              <SkeletonBlock className="h-5 w-20" />
            </div>
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
