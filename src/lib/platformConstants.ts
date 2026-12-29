export const SERVICE_CATEGORIES = [
  'All',
  'Streaming',
  'SaaS',
  'Gaming',
  'Social',
  'Browsing',
  'Cloud',
  'Ecommerce',
  'Broadband',
  'Telecommunication',
  'Satellite',
  'Fiber',
  'Mobile Network',
  'Shopping',
  'Productivity',
  'Finance',
  'Music',
  'Other'
] as const;

export type ServiceCategory = typeof SERVICE_CATEGORIES[number];
