import { createFileRoute } from "@tanstack/react-router";
import { HomeCockpit } from "@/components/home/HomeCockpit";

export const Route = createFileRoute("/home")({
  component: HomeRoot,
  head: () => ({
    meta: [
      { title: "Dashboard — FlowEase Cockpit" },
      {
        name: "description",
        content: "Gerencie sua estratégia de conteúdo, automações e ROI no Cockpit Executivo do FlowEase.",
      },
    ],
  }),
});

function HomeRoot() {
  return <HomeCockpit />;
}