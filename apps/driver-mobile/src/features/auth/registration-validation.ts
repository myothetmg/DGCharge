import { normalizeMyanmarPhone } from './phone';
export function validateRegistration(name: string, phone: string, password: string, confirmation: string) {
 return { name: name.trim().length >= 2 && name.trim().length <= 120 && !/[\u0000-\u001f\u007f]/.test(name), phone: normalizeMyanmarPhone(phone), password: password.length >= 8 && password.length <= 128 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password), confirmation: password === confirmation && confirmation.length > 0 };
}
