"use client";

import { createContext, useContext } from "react";
import type { Workspace } from "@/lib/workspace";

const DbContext = createContext<Workspace | null>(null);

export function DbProvider({ value, children }: { value: Workspace; children: React.ReactNode }) {
  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
}

/** The signed-in user's data, loaded on the server by the dashboard/admin layout. */
export function useDb(): Workspace {
  const v = useContext(DbContext);
  if (!v) throw new Error("useDb must be used inside the dashboard");
  return v;
}
