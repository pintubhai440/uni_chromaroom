export interface SampleRoom {
  id: string;
  title: string;
  roomType: string;
  note: string;
  imageUrl: string;
  defaultDimensions: { widthFt: number; heightFt: number; deductSqFt: number };
}

export const SAMPLE_ROOMS: SampleRoom[] = [
  {
    id: 'living-daylight',
    title: 'Sunlit Living Room',
    roomType: 'Living Room',
    note: 'Smooth plaster · Window light',
    imageUrl: '/src/assets/images/sample_living_room_1798306115451.jpg',
    defaultDimensions: { widthFt: 16, heightFt: 10, deductSqFt: 28 },
  },
  {
    id: 'bedroom-dark-wall',
    title: 'Charcoal Feature Bedroom',
    roomType: 'Bedroom',
    note: 'Dark-to-light LAB test',
    imageUrl: '/src/assets/images/sample_dark_bedroom_1798306115169.jpg',
    defaultDimensions: { widthFt: 14, heightFt: 9.5, deductSqFt: 18 },
  },
  {
    id: 'dining-limewash',
    title: 'Textured Plaster Dining',
    roomType: 'Dining Room',
    note: 'Textured limewash · Overhead glow',
    imageUrl: '/src/assets/images/sample_textured_dining_1798306115351.jpg',
    defaultDimensions: { widthFt: 13, heightFt: 10, deductSqFt: 24 },
  },
  {
    id: 'study-dual-corner',
    title: 'Corner Study Nook',
    roomType: 'Study',
    note: 'Dual-tone corner walls',
    imageUrl: '/src/assets/images/sample_dual_study_1798306117107.jpg',
    defaultDimensions: { widthFt: 12, heightFt: 9, deductSqFt: 20 },
  },
];
