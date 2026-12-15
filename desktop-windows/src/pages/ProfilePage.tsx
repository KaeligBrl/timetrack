import AccountEditor from '../components/AccountEditor'
import { MfaSettings } from '../components/Mfa'

export default function ProfilePage({ onSignOut, onProfileSaved }: { onSignOut: () => void; onProfileSaved: () => void }) {
  return (
    <div className="page">
      <div className="stack4">
        <h1 className="title-large">Mon profil</h1>
        <p className="muted">Votre nom, votre couleur et votre mot de passe.</p>
      </div>

      <AccountEditor onSaved={onProfileSaved} />

      <MfaSettings />

      <fieldset className="group">
        <h3>Compte</h3>
        <div><button className="btn btn-bordered tint-red" onClick={onSignOut}>⇥ Se déconnecter</button></div>
      </fieldset>
    </div>
  )
}
