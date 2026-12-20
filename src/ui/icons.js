import { createIcons, icons } from 'lucide';

export const refreshIcons = () => {
  try {
    createIcons({ icons });
  } catch (_) {}
};