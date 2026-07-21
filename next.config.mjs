/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    // true durante la build su Vercel (imposta VERCEL=1 automaticamente),
    // assente/false quando gira in locale (npm run dev / npm start).
    NEXT_PUBLIC_IS_VERCEL: process.env.VERCEL === "1" ? "true" : "false",
  },
};

export default nextConfig;
