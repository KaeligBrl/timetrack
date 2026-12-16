import { cookies } from 'next/headers'
import { PASSKEY_COOKIE } from '@/lib/passkey-login'
import { LoginForm } from './login-form'

export default async function LoginPage() {
  return <LoginForm passkey={(await cookies()).has(PASSKEY_COOKIE)} />
}
