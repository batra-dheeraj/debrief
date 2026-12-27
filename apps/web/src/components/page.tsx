import { SidebarTrigger } from "@debrief/ui/components/sidebar";
import type { ReactNode } from "react";

/** One centred column, so every signed-in page lines up. */
export function Page({
  nav,
  actions,
  children,
}: {
  nav?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 px-4">
        <SidebarTrigger className="text-muted-foreground" />
        {nav}
        {actions ? <div className="ml-auto">{actions}</div> : null}
      </header>
      <div className="mx-auto w-full max-w-3xl px-5 pt-2 pb-20 md:pt-6">{children}</div>
    </>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-2xl font-semibold tracking-tight text-balance">{children}</h1>;
}
