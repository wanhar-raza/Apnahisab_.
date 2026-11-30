import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/settings")({
  head: () => ({ meta: [{ title: "Settings — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={Settings} />,
});
