// In production Nginx routes /api to the backend; this rewrite keeps `next dev` working.
export default {
  output: 'standalone',
  async rewrites() { return [{ source: '/api/:path*', destination: `${process.env.BACKEND_URL ?? 'http://localhost:4000'}/api/:path*` }]; },
};
