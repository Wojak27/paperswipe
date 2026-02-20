import { LucideIcon } from "lucide-react";

interface Metric {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  color?: "default" | "primary" | "secondary" | "accent";
}

interface MetricsCardProps {
  metrics: Metric[];
  className?: string;
}

/**
 * Reusable metrics display component for entity pages
 * Shows key statistics like citation count, paper count, etc.
 */
export default function MetricsCard({
  metrics,
  className = "",
}: MetricsCardProps) {
  const getColorClasses = (color: Metric["color"]) => {
    switch (color) {
      case "primary":
        return "bg-primary/10 text-primary border-primary/20";
      case "secondary":
        return "bg-secondary text-secondary-foreground border-border";
      case "accent":
        return "bg-accent text-accent-foreground border-border";
      default:
        return "bg-muted/50 text-muted-foreground border-border";
    }
  };

  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {metrics.map((metric, index) => {
        const Icon = metric.icon;
        return (
          <div
            key={index}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg border ${getColorClasses(
              metric.color,
            )}`}
          >
            {Icon && <Icon className="w-4 h-4" />}
            <span className="font-semibold">{metric.value}</span>
            <span className="text-sm opacity-80">{metric.label}</span>
          </div>
        );
      })}
    </div>
  );
}
