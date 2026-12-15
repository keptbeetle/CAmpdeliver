export function AdminLoading({ label }: { label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      className="grid gap-4 px-4 py-5 sm:px-6"
    >
      <div className="campus-placeholder h-24 rounded-3xl" />
      <div className="grid gap-4 md:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
        <div className="border-border bg-card grid gap-3 rounded-2xl border p-4">
          <div className="campus-placeholder h-5 w-1/2 rounded-md" />
          <div className="campus-placeholder h-14 rounded-xl" />
          <div className="campus-placeholder h-14 rounded-xl" />
        </div>
        <div className="border-border bg-card grid gap-3 rounded-2xl border p-4">
          <div className="campus-placeholder h-5 w-2/5 rounded-md" />
          <div className="campus-placeholder h-10 rounded-lg" />
          <div className="campus-placeholder h-32 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function AdminMapLoading() {
  return (
    <div
      role="progressbar"
      aria-label="Loading map"
      aria-busy="true"
      className="campus-placeholder size-full rounded-xl"
    />
  );
}
