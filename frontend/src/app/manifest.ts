import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Travel View Hotel',
    short_name: 'Travel View',
    description:
      'Book clean, comfortable hotel rooms in Gombe, Damaturu, and across Nigeria, and manage hotel operations.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#F7F5F0',
    theme_color: '#0D3127',
    categories: ['travel', 'hospitality', 'business'],
    icons: [
      {
        src: '/icons/icon-192x192.png?v=2',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png?v=2',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512x512.png?v=2',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Book a Room',
        short_name: 'Book',
        url: '/',
        icons: [{ src: '/icons/icon-192x192.png?v=2', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Staff Dashboard',
        short_name: 'Staff',
        url: '/login',
        icons: [{ src: '/icons/icon-192x192.png?v=2', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'My Bookings',
        short_name: 'Bookings',
        url: '/my-bookings',
        icons: [{ src: '/icons/icon-192x192.png?v=2', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
