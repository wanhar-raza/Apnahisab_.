import { LayoutDashboard, NotebookPen, TrendingUp, TrendingDown, Users, Truck, Wallet, ArrowLeftRight, BarChart3, Sparkles, Bell, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { to: "/dashboard" | "/notebook" | "/income" | "/expenses" | "/customers" | "/suppliers" | "/cash" | "/transactions" | "/reports" | "/assistant" | "/notifications" | "/settings"; key: string; icon: LucideIcon };

export const NAV: NavItem[] = [
  { to: "/dashboard", key: "dashboard", icon: LayoutDashboard },
  { to: "/notebook", key: "notebook", icon: NotebookPen },
  { to: "/income", key: "income", icon: TrendingUp },
  { to: "/expenses", key: "expenses", icon: TrendingDown },
  { to: "/customers", key: "customers", icon: Users },
  { to: "/suppliers", key: "suppliers", icon: Truck },
  { to: "/cash", key: "cash", icon: Wallet },
  { to: "/transactions", key: "transactions", icon: ArrowLeftRight },
  { to: "/reports", key: "reports", icon: BarChart3 },
  { to: "/assistant", key: "assistant", icon: Sparkles },
  { to: "/notifications", key: "notifications", icon: Bell },
  { to: "/settings", key: "settings", icon: Settings },
];
