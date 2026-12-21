import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatNaira(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return '₦0';
  return `₦${new Intl.NumberFormat('en-NG').format(num)}`;
}

export function formatBookingStatus(status: string): string {
  switch (status) {
    case 'CONFIRMED':
      return 'Confirmed';
    case 'PENDING_PAYMENT':
      return 'Waiting for Payment';
    case 'CHECKED_IN':
      return 'Checked In';
    case 'CHECKED_OUT':
      return 'Checked Out';
    case 'CANCELLED':
      return 'Cancelled';
    case 'EXPIRED':
      return 'Expired';
    default:
      return status.replace(/_/g, ' ');
  }
}

export function formatPaymentStatus(status: string): string {
  switch (status) {
    case 'PAID':
      return 'Paid';
    case 'PENDING':
      return 'Not Paid Yet';
    case 'PARTIAL':
      return 'Partly Paid';
    case 'REFUNDED':
      return 'Refunded';
    case 'FAILED':
      return 'Payment Failed';
    default:
      return status.replace(/_/g, ' ');
  }
}

export function formatPaymentMethod(method: string): string {
  switch (method) {
    case 'PAYSTACK':
      return 'Paid Online';
    case 'PAY_AT_HOTEL':
      return 'Pay at Hotel';
    case 'POS':
      return 'POS Card';
    case 'BANK_TRANSFER':
      return 'Bank Transfer';
    case 'CASH':
      return 'Cash';
    default:
      return method.replace(/_/g, ' ');
  }
}
