import Image from 'next/image'
import icon from '@/app/icon.png'

/** Icône de Sheb'app, en haut des écrans de connexion. */
export function AuthLogo() {
  return <Image src={icon} alt="" width={64} height={64} priority className="mx-auto mb-2 size-16" />
}
