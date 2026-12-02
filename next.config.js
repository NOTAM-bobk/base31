/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "s0.wp.com", pathname: "/mshots/**" },
      { protocol: "https", hostname: "image.thum.io", pathname: "/get/**" },
    ],
  },
  async rewrites() {
    return [
      {
        source: "/proxy/icon",
        destination: "/api/icon",
      },
      {
        source: "/proxy/icon/:domain",
        destination: "/api/icon?domain=:domain",
      },
      {
        source: "/api/favicon",
        destination: "/api/icon",
      },
    ];
  },
};

module.exports = nextConfig;
