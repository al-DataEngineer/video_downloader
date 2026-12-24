export function ResultSkeleton() {
  return (
    <div
      role="status"
      aria-label="Memuat metadata video"
      className="overflow-hidden rounded-3xl border border-green-400/60 bg-slate-950/65 p-5 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="aspect-video w-full animate-pulse rounded-2xl bg-slate-800/70 sm:w-56 sm:shrink-0" />
        <div className="flex-1 space-y-3 py-1">
          <div className="h-5 w-24 animate-pulse rounded-full bg-slate-800/70" />
          <div className="h-6 w-4/5 animate-pulse rounded-lg bg-slate-800/70" />
          <div className="h-4 w-1/2 animate-pulse rounded-lg bg-slate-800/60" />
          <div className="flex gap-2 pt-3">
            <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-800/70" />
            <div className="h-9 w-24 animate-pulse rounded-xl bg-slate-800/70" />
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-3 border-t border-green-500/30 pt-5">
        <div className="h-10 w-44 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="h-14 w-full animate-pulse rounded-2xl bg-slate-800/50" />
        <div className="h-14 w-full animate-pulse rounded-2xl bg-slate-800/50" />
      </div>
    </div>
  );
}
