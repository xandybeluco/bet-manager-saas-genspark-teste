import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardLayoutSkeleton() {
  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Sidebar desktop */}
      <aside className="hidden w-[280px] shrink-0 border-r border-border/60 bg-background/95 md:flex md:flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-border/60 px-4">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-24 rounded-md" />
            <Skeleton className="h-3 w-32 rounded-md" />
          </div>
        </div>

        <div className="flex-1 space-y-2 p-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>

        <div className="space-y-3 border-t border-border/60 p-3">
          <div className="rounded-xl border border-border/60 bg-muted/40 p-3 space-y-2">
            <Skeleton className="h-3 w-32 rounded-md" />
            <Skeleton className="h-3 w-40 rounded-md" />
          </div>

          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </aside>

      {/* Content area */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/60 bg-background/95 px-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-4 w-24 rounded-md" />
          </div>

          <Skeleton className="h-9 w-9 rounded-xl" />
        </div>

        {/* Main content */}
        <main className="flex-1 space-y-6 p-4 md:p-6">
          {/* Page header */}
          <section className="space-y-3">
            <Skeleton className="h-8 w-52 rounded-lg" />
            <Skeleton className="h-4 w-80 max-w-full rounded-md" />
          </section>

          {/* KPI cards */}
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
          </section>

          {/* Main blocks */}
          <section className="grid gap-4 xl:grid-cols-[1.4fr_0.9fr]">
            <Skeleton className="h-[320px] rounded-2xl" />
            <div className="space-y-4">
              <Skeleton className="h-[152px] rounded-2xl" />
              <Skeleton className="h-[152px] rounded-2xl" />
            </div>
          </section>

          {/* Table/list block */}
          <section className="space-y-3">
            <Skeleton className="h-6 w-40 rounded-lg" />
            <Skeleton className="h-[260px] rounded-2xl" />
          </section>
        </main>
      </div>
    </div>
  );
}