// Ouverture d'un commentaire depuis une notification : projet → fiche de la tâche → commentaire surligné.
/** commentId vide : ouvre seulement la fiche (alerte de temps alloué). */
export type FocusTarget = { branchId: string; commentId: string }
let target: FocusTarget | null = null
export const getFocus = () => target
export function setFocus(t: FocusTarget | null) { target = t; window.dispatchEvent(new Event('tt-focus')) }
