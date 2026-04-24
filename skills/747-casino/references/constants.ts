// Amount limits
export const MIN_AMOUNT = 100;  // Minimum ₱100 (NexusPay requirement)
export const MAX_AMOUNT = 50000; // Maximum ₱50,000

// Casino API
export const CASINO_API_BASE = "https://bridge.747lc.com";

// NexusPay (Direct Pay) API
export const NEXUSPAY_API_BASE = "https://api.direct-payph.com";

// Payment product types
export const PAYMENT_TYPES = {
  INSTAPAY_QR: "INSTAPAY_QR",
  QRPH_GCASH: "QRPH_GCASH"
} as const;
