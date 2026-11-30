import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/transactions")({
  head: () => ({ meta: [{ title: "Transactions — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={ArrowLeftRight} />,
});
