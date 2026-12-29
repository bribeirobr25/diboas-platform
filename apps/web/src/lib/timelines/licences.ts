/**
 * The rights statements a timeline picture may carry in `timeline.json`, each written in the reader's language, as
 * Bitcoin History writes them ("Domínio público", "Gemeinfrei"). A Creative Commons code (CC BY-SA 4.0, CC0, …) is the
 * licence's own name and stays as it is; so does the sentence the Open Government Licence asks for, which the licence
 * itself specifies. Any other statement needs its words here, in four languages (`timelineContent.test.ts`).
 */
export const LICENCE_LABELS: Record<string, string> = {
  'Public domain': 'licencePublicDomain',
  'Public domain, The Met Open Access (CC0)': 'licencePublicDomainMet',
  'Public domain, work of the United States government': 'licencePublicDomainUsGovernment',
  'No known restrictions (Library of Congress)': 'licenceNoKnownRestrictionsLoc',
  'Unrestricted, US National Archives': 'licenceUnrestrictedNara',
};
