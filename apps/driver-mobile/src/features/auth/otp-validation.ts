export const validOtp = (value: string): boolean => /^[0-9]{6}$/.test(value);
