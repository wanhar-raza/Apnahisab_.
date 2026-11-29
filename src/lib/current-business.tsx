import { createContext, useContext } from "react";
import type { Business } from "./business";

export type CurrentBusinessCtx = { business: Business; businesses: Business[]; switchTo: (id: string) => void };
export const CurrentBusinessContext = createContext<CurrentBusinessCtx | null>(null);
export function useCurrentBusiness() {
  const ctx = useContext(CurrentBusinessContext);
  if (!ctx) throw new Error("useCurrentBusiness outside app shell");
  return ctx;
}
