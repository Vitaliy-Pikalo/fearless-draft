"use client";

import Image from "next/image";
import { championIconUrl } from "@/lib/champions";
import { championHue, championInitials } from "@/lib/artMode";
import { useShowArt } from "./ArtMode";

export function ChampionIcon({
  version,
  id,
  name,
  size = 48,
  className = "",
}: {
  version: string;
  id: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const showArt = useShowArt();

  if (!showArt) {
    const hue = championHue(id);
    return (
      <span
        role="img"
        aria-label={name}
        title={name}
        className={`inline-flex shrink-0 select-none items-center justify-center rounded font-semibold leading-none ${className}`}
        style={{
          width: size,
          height: size,
          fontSize: Math.max(8, Math.round(size * 0.38)),
          backgroundColor: `hsl(${hue} 45% 28%)`,
          color: `hsl(${hue} 80% 88%)`,
          boxShadow: `inset 0 0 0 1px hsl(${hue} 50% 45%)`,
        }}
      >
        {championInitials(name)}
      </span>
    );
  }

  return (
    <Image
      src={championIconUrl(version, id)}
      alt={name}
      width={size}
      height={size}
      unoptimized
      className={`rounded ${className}`}
    />
  );
}
