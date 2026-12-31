import { normalizeMyanmarPhone } from './phone';
export function validateLogin(phone: string, password: string) {
 return { phone: normalizeMyanmarPhone(phone), passwordValid: password.length > 0 && password.length <= 128 };
}
