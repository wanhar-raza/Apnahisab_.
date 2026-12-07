import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/settings")({
  head: () => ({ meta: [
    { title: "Settings — ApnaHisab" },
    { name: "description", content: "Your business and account settings in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Settings — ApnaHisab" },
    { property: "og:description", content: "Your business and account settings in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <ComingSoon icon={Settings} />,
});
