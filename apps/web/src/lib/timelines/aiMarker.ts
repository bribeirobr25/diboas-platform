/**
 * The machine-readable mark an AI illustration keeps in its WebP file (plan L25): IPTC's digital source type
 * "trained algorithmic media", written as the file's only XMP. The visible label is "AI generated" under the picture
 * and the caption. The mark is in the stored file only: the smaller copies the image service sends keep no metadata
 * (checked on the production build, 2026-12-29), and the pictures stay resized because a full file weighs 150-300 KB.
 */
export const AI_MARKER_XMP =
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';
