const PATHS = {
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
  camera: "M3 7.5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1ZM15 11l6-3.5v9L15 13",
  chat: "M4 5h16v11H11l-4.5 4v-4H4Z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5",
  key: "M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 12h9v3.5M17 12v3",
  exit: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  screen: "M3 4.5h18v12H3ZM9 20h6M12 16.5V20M12 13V8M9.5 10 12 7.5l2.5 2.5",
  desk: "M3 10h18M5 10v9M19 10v9M9 10V5h6v5M14 14h5",
  back: "M14 6l-6 6 6 6",
  close: "M6 6l12 12M18 6 6 18",
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, off = false }: { name: IconName; off?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
      {off && <path className="slash" d="M4 4l16 16" />}
    </svg>
  );
}
