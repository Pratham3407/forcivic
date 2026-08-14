// ForLok field validation helpers (pure functions — no React Native imports)

export const isValidMobileNumber = (phone = '') => /^[6-9]\d{9}$/.test(String(phone).trim());

export const isValidPincode = (pincode = '') => /^[1-9]\d{5}$/.test(String(pincode).trim());

export const isValidAadhaar = (aadhaar = '') => /^[2-9]\d{11}$/.test(String(aadhaar).trim());

export const isValidTitle = (title = '') => String(title).trim().length >= 5;

export const isValidDescription = (description = '') => String(description).trim().length >= 10;

export const isValidLocationName = (location = '') => String(location).trim().length >= 3;

export const isNonEmpty = (value = '') => String(value).trim().length > 0;
