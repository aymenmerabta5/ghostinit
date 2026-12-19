export function desktopRendererHtmlContent(): string {
  return `<!DOCTYPE html>
<html lang="en" class="light">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light dark" />
    <!-- CSP is set by the Electron main process (main.ts desktopCsp) so connect-src
         follows DESKTOP_API_URL automatically. No static CSP here. -->
    <title>GhostInit Desktop</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/main.tsx"></script>
  </body>
</html>
`;
}

export function desktopRendererMainContent(): string {
  return `import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createHashHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Providers } from "./lib/providers";

import "./index.css";

// Packaged Electron loads the renderer from file://, where the default browser
// history cannot pushState and the initial pathname matches no route.
const router = createRouter({ routeTree, history: createHashHistory() });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById("root");
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </React.StrictMode>,
  );
}
`;
}

export function desktopRendererCssContent(themeImport = "@repo/ui/theme.css"): string {
  return `@import "tailwindcss";
@import "${themeImport}";
@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));

html, body, #root {
  height: 100%;
}

* {
  border-color: var(--border);
}

html {
  color-scheme: light dark;
}

body {
  margin: 0;
  overflow: hidden;
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}

::selection {
  background: var(--primary);
  color: var(--primary-foreground);
}

/* Slim window scrollbars that stay visible in both themes. */
::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: color-mix(in oklch, var(--muted-foreground) 32%, transparent);
  background-clip: content-box;
  border: 3px solid transparent;
  border-radius: 9999px;
}
::-webkit-scrollbar-thumb:hover {
  background: color-mix(in oklch, var(--muted-foreground) 55%, transparent);
  background-clip: content-box;
  border: 3px solid transparent;
}
`;
}
