import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/cash")({
  head: () => ({ meta: [{ title: "Cash — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={Wallet} />,
});
