import { useEffect, useState } from "react";
import { API_BASE, api, safeMediaUrl, type AmalSession } from "@amal/ui";

type PortfolioResponse = {
  items?: Array<{ media_type?: string; media_url?: string | null; position?: number }>;
};

function personalPath(session: AmalSession): string {
  const roles = session.user.roles ?? [];
  if (roles.includes("admin") || roles.includes("super_admin")) return "/admin/";
  if (roles.includes("artisan")) return "/artisan/";
  return "/customer/";
}

export default function PersonalProfileShortcut(props: {
  session: AmalSession;
  onNavigate: (path: string) => void;
}) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const isArtisan = props.session.user.roles.includes("artisan");

  useEffect(() => {
    if (!isArtisan) return;
    let active = true;
    void api<PortfolioResponse>("/api/v1/artisans/me/portfolio")
      .then(result => {
        if (!active) return;
        const firstPhoto = (result.items ?? [])
          .filter(item => item.media_type === "image" && item.media_url)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
        const safeUrl = safeMediaUrl(firstPhoto?.media_url);
        if (safeUrl) setPhotoUrl(safeUrl.startsWith("/") ? API_BASE + safeUrl : safeUrl);
      })
      .catch(error => {
        console.warn("AMAL profile shortcut photo unavailable:", error instanceof Error ? error.name : "UnknownError");
      });
    return () => { active = false; };
  }, [isArtisan, props.session.user.id]);

  const initial = props.session.user.displayName.trim().slice(0, 1) || "م";

  return (
    <button
      className="launcher-profile-shortcut"
      type="button"
      aria-label="مساحتي الشخصية"
      title={props.session.user.displayName}
      onClick={() => props.onNavigate(personalPath(props.session))}
    >
      {photoUrl
        ? <img src={photoUrl} alt="" loading="lazy" decoding="async" />
        : <span className="launcher-profile-shortcut-fallback" aria-hidden="true">{initial}</span>}
    </button>
  );
}
