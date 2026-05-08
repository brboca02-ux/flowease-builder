import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface PlusFeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  status: string;
  active?: boolean;
  onClick?: () => void;
}

export function PlusFeatureCard({
  icon: Icon,
  title,
  description,
  status,
  active = false,
  onClick,
}: PlusFeatureCardProps) {
  const interactive = active && !!onClick;
  return (
    <Card
      onClick={interactive ? onClick : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      aria-disabled={!active}
      className={cn(
        "transition-all",
        active
          ? "border-primary/30 hover:border-primary/60 hover:shadow-md cursor-pointer"
          : "opacity-60 cursor-not-allowed"
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2 gap-2">
        <div className="flex items-center gap-2">
          <Icon className={cn("h-5 w-5", active ? "text-primary" : "text-muted-foreground")} />
          <CardTitle className="text-sm font-semibold leading-tight">{title}</CardTitle>
        </div>
        <Badge
          variant={active ? "default" : "secondary"}
          className={cn(
            "text-[10px] whitespace-nowrap",
            active ? "bg-amber-500/15 text-amber-700 hover:bg-amber-500/15 border-amber-500/30" : ""
          )}
        >
          {status}
        </Badge>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </CardContent>
    </Card>
  );
}