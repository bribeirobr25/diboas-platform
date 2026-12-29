/**
 * Protocols Page - Types
 *
 * Type definitions for protocol data structures
 */

/**
 * Protocol data structure
 */
export interface Protocol {
  id: string;
  badge?: 'warning' | 'success';
  hasExceptionNote?: boolean;
  website: string;
  twitter: string;
  defiLlamaUrl?: string;
}

/**
 * Protocol category structure
 */
export interface ProtocolCategory {
  id: string;
  protocols: Protocol[];
}
