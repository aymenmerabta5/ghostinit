// @allow-long 350: SEO fragments for sitemap/robots/manifest/viewport + generateMetadata example
/**
 * SEO fragments — sitemap, robots, manifest, viewport, per-page metadata
 * Shared between Next.js (MetadataRoute) and TanStack (route exports)
 */

export type RouterType = "next" | "tanstack";

export function sitemapFileContent(
  router: RouterType = "next",
  hasBilling = true,
  hasAuth = true,
): string {
  const tanstackBillingEntry =
    hasAuth && hasBilling
      ? "  <url><loc>http://localhost:3000/billing</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>\n"
      : "";
  const nextBillingEntry =
    hasAuth && hasBilling
      ? '    { url: `${base}/billing`, changeFrequency: "weekly", priority: 0.5 },\n'
      : "";
  const tanstackAccountEntries = hasAuth
    ? `  <url><loc>http://localhost:3000/dashboard</loc><changefreq>daily</changefreq><priority>0.8</priority></url>
${tanstackBillingEntry}  <url><loc>http://localhost:3000/settings</loc><changefreq>weekly</changefreq><priority>0.4</priority></url>
`
    : "";
  const nextAccountEntries = hasAuth
    ? `    { url: \`\${base}/dashboard\`, changeFrequency: "daily", priority: 0.8 },
${nextBillingEntry}    { url: \`\${base}/settings\`, changeFrequency: "weekly", priority: 0.4 },
`
    : "";
  if (router === "tanstack") {
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>http://localhost:3000/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>
${tanstackAccountEntries}</urlset>
`;
  }
  return `import type { MetadataRoute } from "next";
import { env } from "@repo/config/next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.NEXT_PUBLIC_APP_URL;
  return [
    { url: \`\${base}/\`, changeFrequency: "daily", priority: 1 },
${nextAccountEntries}  ];
}
`;
}

export function robotsFileContent(router: RouterType = "next"): string {
  if (router === "tanstack") {
    return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Sitemap: http://localhost:3000/sitemap.xml
`;
  }
  return `import type { MetadataRoute } from "next";
import { env } from "@repo/config/next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] },
    sitemap: \`\${env.NEXT_PUBLIC_APP_URL}/sitemap.xml\`,
  };
}
`;
}

export function manifestFileContent(router: RouterType = "next"): string {
  const manifest = {
    name: "GhostInit App",
    short_name: "GhostInit",
    description: "A clear foundation for your next application.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7f9",
    theme_color: "#f6f7f9",
  };
  if (router === "tanstack") {
    return `${JSON.stringify(manifest, null, 2)}\n`;
  }
  return `import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return ${JSON.stringify(manifest, null, 2).replaceAll("\n", "\n  ")};
}
`;
}

export function viewportFileContent(router: RouterType = "next"): string {
  if (router === "tanstack") {
    return `export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#11151c" },
  ],
  colorScheme: "light dark",
};
`;
  }
  return `import type { Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#11151c" },
  ],
  colorScheme: "light dark",
};
`;
}

export function generateMetadataContent(): string {
  return `import type { Metadata } from "next";
import { env } from "@repo/config/next";

export async function generateMetadata(): Promise<Metadata> {
  const base = env.NEXT_PUBLIC_APP_URL;
  const title = "GhostInit App";
  const description = "A clear foundation for your next application.";
  return {
    metadataBase: new URL(base),
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      url: "/",
      siteName: "GhostInit",
      type: "website",
    },
    twitter: { card: "summary", title, description },
  };
}
`;
}

export function opengraphImageContent(): string {
  return `import { ImageResponse } from "next/og";

export const alt = "GhostInit: a clear foundation for your next application";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image(): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 72, background: "#f6f7f9", color: "#202127" }}>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: "-0.02em" }}>
          <div style={{ color: "#3155d9" }}>Ghost</div>
          <div>Init</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 88, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.05 }}>A clear foundation</div>
          <div style={{ fontSize: 88, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.05 }}>for your next application.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 120, height: 3, background: "#3155d9" }} />
          <div style={{ width: 40, height: 3, background: "#202127", opacity: 0.35 }} />
          <div style={{ width: 12, height: 3, background: "#202127", opacity: 0.18 }} />
        </div>
      </div>
    ),
    { ...size }
  );
}
`;
}
