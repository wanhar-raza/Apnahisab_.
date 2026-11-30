import { createFileRoute } from "@tanstack/react-router";
import { NotebookPen } from "lucide-react";
import { ComingSoon } from "@/components/shell/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/notebook")({
  head: () => ({ meta: [{ title: "Notebook — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: () => <ComingSoon icon={NotebookPen} />,
});
