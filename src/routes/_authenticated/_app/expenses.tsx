import { createFileRoute } from "@tanstack/react-router";
import { TrendingDown } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/expenses")({
  head: () => ({ meta: [{ title: "Expenses — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={TrendingDown} />,
});
