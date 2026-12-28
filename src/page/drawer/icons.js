// Flat drawings of the eyes. Only the creature is plush; the interface is flat. Every body brings
// its own drawing (icon.svg).
const EYE_ICON = {
  oval: '<g fill="currentColor" stroke="none"><ellipse cx="9.500" cy="12" rx="5" ry="7.500"/><ellipse cx="22.500" cy="12" rx="5" ry="7.500"/></g>',
  bead: '<path d="M11 12h.01M21 12h.01" stroke-width="6"/>',
  button:
    '<circle cx="8.500" cy="12" r="6"/><circle cx="23.500" cy="12" r="6"/><path d="m6.700 10.200 3.600 3.600m0-3.600-3.600 3.600M21.700 10.200l3.600 3.600m0-3.600-3.600 3.600" stroke-width="1.500"/>',
  sleepy:
    '<path d="M2.500 11.500h12M17.500 11.500h12"/><path d="M3 12a5.500 6 0 0 0 11 0ZM18 12a5.500 6 0 0 0 11 0Z" fill="currentColor"/>',
  wide: '<g fill="currentColor" stroke="none"><circle cx="8.300" cy="12" r="7.300"/><circle cx="23.700" cy="12" r="7.300"/></g><path d="M10.300 9.800h.01M25.700 9.800h.01" stroke="var(--card)" stroke-width="4.200"/>',
  single:
    '<circle cx="16" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M19 8.700h.01" stroke="var(--card)" stroke-width="5.200"/>',
};
export const eyeIcon = (id) => `<svg viewBox="0 0 32 24">${EYE_ICON[id] || EYE_ICON.oval}</svg>`;
