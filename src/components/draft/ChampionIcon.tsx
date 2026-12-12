import Image from "next/image";
import { championIconUrl } from "@/lib/champions";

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
