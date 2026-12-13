-- Add CANCELLED status to TokenStatus enum for customer and staff token cancellation.
ALTER TYPE "TokenStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
