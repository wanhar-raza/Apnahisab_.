import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/customers")({
  head: () => ({ meta: [{ title: "Customers — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={Users} />,
});
