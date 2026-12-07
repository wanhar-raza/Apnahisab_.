import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/transactions")({
  head: () => ({ meta: [
    { title: "Transactions — ApnaHisab" },
    { name: "description", content: "Your business transaction history in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Transactions — ApnaHisab" },
    { property: "og:description", content: "Your business transaction history in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <ComingSoon icon={ArrowLeftRight} />,
});
