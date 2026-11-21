import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true
  },
  // halaman lama yang digabung ke menu Perangkat / Pendapatan & Harga
  async redirects() {
    return [
      { source: '/camera', destination: '/device?tab=camera', permanent: false },
      { source: '/printer', destination: '/device?tab=printer', permanent: false },
      { source: '/health', destination: '/device?tab=status', permanent: false },
      { source: '/logs', destination: '/device?tab=logs', permanent: false },
      { source: '/pricing', destination: '/revenue', permanent: false },
      { source: '/settings', destination: '/overview', permanent: false },
    ]
  },
}

export default nextConfig
