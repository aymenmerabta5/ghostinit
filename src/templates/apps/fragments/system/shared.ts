export type RouterType = "next" | "tanstack";

/** One focused frame for every system page: same width, heading scale and action row. */
export const sharedNotFoundInner = {
  title: "Page not found",
  description: "The page you are looking for does not exist or was moved.",
  cardClass: "w-full max-w-[440px] border-0 bg-transparent shadow-none",
  mainClass:
    "flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-5 py-10 sm:px-8",
  panelClass: "ui-frame w-full max-w-[440px] px-1 py-2 sm:px-2",
  titleClass: "text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]",
  descriptionClass: "mt-3 max-w-[44ch] text-base leading-7 text-muted-foreground",
  actionsClass: "mt-8 flex flex-wrap items-center gap-3",
};

export const sharedErrorInner = {
  title: "Something went wrong",
  description: "An unexpected error occurred. You can try again.",
  cardClass: "w-full max-w-[440px] border-0 bg-transparent shadow-none",
};

export const sharedLoadingSkeletons = `<div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="space-y-3 border-b pb-6"><Skeleton className="h-9 w-48" /><Skeleton className="h-5 w-72 max-w-full" /></div>
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <Skeleton className="h-48 rounded-lg" />
          <div className="space-y-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
        </div>
      </div>`;
