import { Image } from 'expo-image';

const paths = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  station: 'M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 0 1 16 0Z M13 6l-3 4h4l-3 4',
  scan: 'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M3 12h18m-13-4h3m5 8h-3',
  vehicle: 'm5 11 2-5h10l2 5M5 11h14a2 2 0 0 1 2 2v5H3v-5a2 2 0 0 1 2-2Zm0 7v2m14-2v2M7 14.5h.01m9.99 0h.01',
  activity: 'M3 12a9 9 0 1 1 2.65 6.36M3 12V7m0 5h5m4-5v5l3 2',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1',
  wallet: 'M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7m18 6h-5a2 2 0 0 0 0 4h5m-5-2h.01',
  back: 'm15 6-6 6 6 6',
  forward: 'm9 6 6 6-6 6',
  refresh: 'M20 11a8 8 0 1 0-2.4 5.7M20 5v6h-6',
  logout: 'M11 5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h6m4-11 4 4-4 4m4-4H9',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  locate: 'M12 2v3m0 14v3m7-10h3M2 12h3m14 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  bolt: 'm13 2-8 12h6l-1 8 9-12h-6l1-8Z',
} as const;

export type AppIconName = keyof typeof paths;

export function AppIcon({ name, color, size = 22 }: {
  name: AppIconName;
  color: string;
  size?: number;
}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="${paths[name]}" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  return (
    <Image
      accessible={false}
      source={{ uri: `data:image/svg+xml,${encodeURIComponent(svg)}` }}
      style={{ width: size, height: size }}
    />
  );
}
