import type { CSSProperties, ReactNode } from "react";
import { Home, Video, Camera, Share2, Heart } from "lucide-react";

type MenuItem = {
  title: string;
  icon: ReactNode;
  gradientFrom: string;
  gradientTo: string;
};

const menuItems: MenuItem[] = [
  { title: "Home",  icon: <Home className="size-6" strokeWidth={1.75} />,   gradientFrom: "#a955ff", gradientTo: "#ea51ff" },
  { title: "Video", icon: <Video className="size-6" strokeWidth={1.75} />,  gradientFrom: "#56CCF2", gradientTo: "#2F80ED" },
  { title: "Photo", icon: <Camera className="size-6" strokeWidth={1.75} />, gradientFrom: "#FF9966", gradientTo: "#FF5E62" },
  { title: "Share", icon: <Share2 className="size-6" strokeWidth={1.75} />, gradientFrom: "#80FF72", gradientTo: "#7EE8FA" },
  { title: "Tym",   icon: <Heart className="size-6" strokeWidth={1.75} />,  gradientFrom: "#ffa9c6", gradientTo: "#f434e2" },
];

export default function GradientMenu() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <ul className="flex gap-6">
        {menuItems.map(({ title, icon, gradientFrom, gradientTo }, idx) => (
          <li
            key={idx}
            style={{ "--gradient-from": gradientFrom, "--gradient-to": gradientTo } as CSSProperties}
            className="group relative flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full bg-white shadow-lg transition-all duration-500 hover:w-[180px] hover:shadow-none"
          >
            {/* Gradient background on hover */}
            <span className="absolute inset-0 rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 transition-all duration-500 group-hover:opacity-100" />

            {/* Blur glow */}
            <span className="absolute inset-x-0 top-[10px] -z-10 h-full rounded-full bg-[linear-gradient(45deg,var(--gradient-from),var(--gradient-to))] opacity-0 blur-[15px] transition-all duration-500 group-hover:opacity-50" />

            {/* Icon */}
            <span className="relative z-10 text-gray-500 transition-all delay-0 duration-500 group-hover:scale-0">
              {icon}
            </span>

            {/* Title */}
            <span className="absolute scale-0 text-sm uppercase tracking-wide text-white transition-all delay-150 duration-500 group-hover:scale-100">
              {title}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
