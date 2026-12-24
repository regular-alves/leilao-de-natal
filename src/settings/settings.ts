export type Settings = {
  bidValues: number[];
  totalSeconds: number;
};

export const DEFAULT_SETTINGS: Settings = {
  bidValues: [5, 10, 20, 50],
  totalSeconds: 60,
};
