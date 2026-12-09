import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Anciennes adresses (Projets → Clients, Tâches → Projets)
  async redirects() {
    return [
      { source: "/projects", destination: "/clients", permanent: true },
      { source: "/projects/:id/taches/:tacheId", destination: "/clients/:id/projets/:tacheId", permanent: true },
      { source: "/projects/:path*", destination: "/clients/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
