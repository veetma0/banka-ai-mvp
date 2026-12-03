const shapes = {
  thumbUp: '<path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM7 10l4-7a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 17.4 21H7"/>',
  thumbDown: '<path d="M17 14V3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1zM17 14l-4 7a2.5 2.5 0 0 1-2.5-2.5V15H5.3a2 2 0 0 1-2-2.3l1.3-8A2 2 0 0 1 6.6 3H17"/>',
  flame: '<path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-3.6-2.7-5.7-3.6-8.9-.2-.7-1-.9-1.4-.3-.8 1.2-1.1 2.6-1.1 3.7-1.6-.9-2.4-2.6-2.4-4.5C7.4 6.5 5.5 10 5.5 14.5A6.5 6.5 0 0 0 12 21z"/><path d="M12 21a2.8 2.8 0 0 1-2.8-2.8c0-2 1.8-3 2.8-4.7 1 1.7 2.8 2.7 2.8 4.7A2.8 2.8 0 0 1 12 21z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.1"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  bookmark: '<path d="M6 20V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15l-6-4z"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  send: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  spark: '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
  sparkles:
    '<path d="m9 5 1.8 5.2L16 12l-5.2 1.8L9 19l-1.8-5.2L2 12l5.2-1.8zM18 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  users:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
  coins:
    '<ellipse cx="10" cy="7" rx="7" ry="3"/><path d="M3 7v4c0 1.7 3.1 3 7 3 2.4 0 4.6-.6 5.8-1.4M3 11v4c0 1.7 3.1 3 7 3m7-11v3"/><path d="M11 15c0-1.6 2.2-3 5-3s5 1.4 5 3-2.2 3-5 3-5-1.4-5-3Zm0 0v3c0 1.7 2.2 3 5 3s5-1.3 5-3v-3"/>',
  moon: '<path d="M20.5 14a8.6 8.6 0 0 1-10.7-10.6A9 9 0 1 0 20.5 14Z"/><path d="m17 3 .6 2.4L20 6l-2.4.6L17 9l-.6-2.4L14 6l2.4-.6Z"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  game: '<path d="M7 7c-2 0-3 2-4 5l-1 4c-.5 3 2 4 4 2l3-3h6l3 3c2 2 4.5 1 4-2l-1-4c-1-3-2-5-4-5zM7 10v4m-2-2h4"/><circle cx="16" cy="11" r=".65"/><circle cx="18" cy="13" r=".65"/>',
  tag: '<path d="M3 4h8l10 10-7 7L3 10z"/><circle cx="7" cy="7" r=".8"/>',
  pc: '<rect x="3" y="3.5" height="13" width="18" rx="2"/><path d="M12 17v4m-5 0h10"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  book: '<path d="M3 4c4 0 6 1 9 3 3-2 5-3 9-3v14c-4 0-6 1-9 3-3-2-5-3-9-3zM12 7v14"/>',
  external: '<path d="M13 4h7v7m0-7L10 14M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',
  share: '<path d="M12 14V3m-4 4 4-4 4 4M7 10H5v10h14V10h-2"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m5 6 12-3v3m4 5h-5v4h5"/>',
  sliders:
    '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  chat: '<path d="M21 11a8 8 0 0 1-8 8H8l-5 3V11a9 9 0 0 1 18 0Z"/><path d="M8 11h8"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  bolt: '<path d="m14 2-10 12h6l-1 8 11-13h-7z"/>',
  focus:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  logout: '<path d="M10 4H5v16h5m5-13 5 5-5 5m-6-5h11"/>',
};
export const ic = (n, size = 20) =>
  `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[n] || ''}</svg>`;
