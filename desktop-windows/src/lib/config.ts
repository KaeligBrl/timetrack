/** Adresse publique du site web SheTime (lien de suivi client). */
export const WEB_URL = (import.meta.env.VITE_WEB_URL as string | undefined)?.replace(/\/$/, '') ?? 'https://bantime.vercel.app'
