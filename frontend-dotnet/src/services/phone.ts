const MOBILE_PHONE_REGEX = /^01[016789]\d{7,8}$/;

export function isMobilePhoneNumber(digits: string): boolean {
  return MOBILE_PHONE_REGEX.test(digits);
}

export function formatPhoneDisplay(rawValue: string): string {
  const digits = rawValue.replace(/\D/g, '').slice(0, 11);
  if (digits.length > 7) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length > 3) {
    return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  }
  return digits;
}
