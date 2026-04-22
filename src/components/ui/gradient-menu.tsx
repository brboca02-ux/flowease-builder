import { Home, Video, Camera, Share2, Heart, type LucideIcon } from "lucide-react";

interface MenuItem {
  title: string;
  Icon: LucideIcon;
  gradientFrom: string;
  gradientTo: string;
}

const menuItems: MenuItem[] = [
  { title: "Home", Icon: Home, gradientFrom: "#a955ff", gradientTo: "#ea51ff" },
  { title: "Video", Icon: Video, gradientFrom: "#56CCF2", gradientTo: "#2F80ED" },
  { title: "Photo", Icon: Camera, gradientFrom: "#FF9966", gradientTo: "#FF5E62" },
  { title: "Share", Icon: Share2, gradientFrom: "#80FF72", gradientTo: "#7EE8FA" },
  { title: "Tym", Icon: Heart, gradientFrom: "#ffa9c6", gradientTo: "#f434e2" },
];

export default function GradientMenu() {
  return (
    <ul className="flex gap-6 rounded-xl bg-[#1a1a2e] px-6 py-4 shadow-2xl">
      {menuItems.map(({ title, Icon, gradientFrom, gradientTo }, idx) => (
        <li
          key={idx}
          style={
            {
              "--gradient-from": gradientFrom,
              "--gradient-to": gradientTo,
            } as React.CSSProperties
          }
          className="group relative flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full bg-white shadow-[0_5px_15px_rgba(0,0,0,0.35)] transition-all duration-500 ease-out hover:w-[180px] hover:rounded-[40px] hover:shadow-[0_5px_25px_rgba(0,0,0,0.5)]"
        >
          {/* Gradient background on hover */}
          <span
            className="absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 transition-all duration-500 group-hover:rounded-[40px] group-hover:opacity-100"
          />
          {/* Blur glow */}
          <span
            className="absolute top-2.5 left-2.5 right-2.5 bottom-2.5 -z-10 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 blur-[15px] transition-all duration-500 group-hover:opacity-50"
          />

          {/* Icon */}
          <span className="relative z-10 flex h-full w-[60px] flex-shrink-0 items-center justify-center text-2xl text-[#1a1a2e] transition-all duration-500 group-hover:text-white">
            <Icon className="h-[1.2em] w-[1.2em]" strokeWidth={2} />
          </span>

          {/* Title */}
          <span className="absolute right-6 z-10 max-w-0 overflow-hidden whitespace-nowrap text-base font-semibold uppercase tracking-wide text-white opacity-0 transition-all duration-500 group-hover:max-w-[120px] group-hover:opacity-100">
            {title}
          </span>
        </li>
      ))}
    </ul>
  );
}
