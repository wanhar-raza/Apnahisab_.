import { createFileRoute } from "@tanstack/react-router";
import { BarChart3 } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/reports")({
  head: () => ({ meta: [
    { title: "Reports — ApnaHisab" },
    { name: "description", content: "Business bookkeeping reports in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Reports — ApnaHisab" },
    { property: "og:description", content: "Business bookkeeping reports in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <ComingSoon icon={BarChart3} />,
});
