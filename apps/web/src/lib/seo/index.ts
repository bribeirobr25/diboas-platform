/**
 * SEO Module Exports
 * File Decoupling: Clean module interface
 */

export * from './types';
export * from './constants';
export { seoService } from './service';
export { SEOMetadataFactory } from './metadata-factory';

export { getTwitterMeta } from './twitter';
// `./socialCard` is not exported here: it reads the catalogues, and browser code uses this module (I18N-CLIENT-1).
