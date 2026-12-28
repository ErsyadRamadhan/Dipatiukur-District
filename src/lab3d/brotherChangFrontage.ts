// Chainages along Dipati Ukur from DU_BETUAH_S.
const start = 39.8;
const originalWidth = 27;
const end = start + 2 * originalWidth;
const extraChangWidth = 1.2;

export const changFrontageScale = (originalWidth + extraChangWidth) / originalWidth;
export const foreFrontageScale = (originalWidth - extraChangWidth) / originalWidth;
export const changFrontageOffset = start * (1 - changFrontageScale);
export const foreFrontageOffset = end * (1 - foreFrontageScale);

export const changChainage = (metres: number) => metres * changFrontageScale + changFrontageOffset;
export const foreChainage = (metres: number) => metres * foreFrontageScale + foreFrontageOffset;
