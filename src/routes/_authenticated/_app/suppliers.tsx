import { createFileRoute } from "@tanstack/react-router";
import { Truck } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/suppliers")({
  head: () => ({ meta: [{ title: "Suppliers — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={Truck} />,
});
