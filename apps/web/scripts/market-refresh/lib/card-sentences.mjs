/**
 * card-sentences.mjs: which sentence a measure's row gets, on the Bitcoin page and on
 * /market/backdrop, rendered with its figures. Moved out of generate.mjs (docs #368, PR T) so the
 * choice itself is tested, not only the parts it is made of.
 *
 * PURE: no network, no filesystem. Callers inject the templates.
 */
import { edgeTemplate } from './group-summaries.mjs';
import { scoredEdgeKey, stateReadEdgeKey } from './line-reading.mjs';
import { renderTemplate, signalSlots } from './signal-slots.mjs';
import { selectSignalTemplate } from './template-select.mjs';

/** A sentence for a week in which the ordinary one would be wrong (lib/line-reading.mjs). */
export function edgeSentence(sig, key, locale, edgeTpl) {
  const slots = signalSlots(sig, locale);
  // On the line there is no side: this sentence names the side that would add points.
  if (key === 'exact.average') slots.side = slots.countsSide;
  const context = `edge ${key} for ${sig.id} (${locale})`;
  return renderTemplate(edgeTemplate(edgeTpl, key, locale), slots, context);
}

/** A measure's sentence on the Bitcoin page. */
export function signalSentence(sig, locale, { signalTpl, edgeTpl }) {
  const edge = scoredEdgeKey(sig);
  if (edge) return edgeSentence(sig, edge, locale, edgeTpl);
  const set = signalTpl[sig.id]?.[sig.state];
  // 2026-10-18 compliance pass: a state with no template used to return null,
  // and the patch step then silently KEPT last cycle's sentence beside this
  // cycle's state (and `--check` could not see it). Same rule as a declared
  // variant missing a locale: stop the generator.
  if (!set) {
    throw new Error(
      `generate: signal ${sig.id} is ${sig.state} but templates/signal-sentences.json has no ` +
        `${sig.state} entry for it — add the wording ×4 locales before publishing.`
    );
  }
  // 5.301: one STATE can have more than one reason (no usable reading,
  // the 2026-10-18 suspension). A variant named in `values.variant` selects its
  // own wording, and a variant missing a locale now THROWS instead of falling
  // back to the default sentence (lib/template-select.mjs).
  const variant = sig.values?.variant;
  const context = `signal ${sig.id} (${sig.state}${variant ? `/${variant}` : ''}, ${locale})`;
  const template = selectSignalTemplate(set, variant, locale, context);
  return renderTemplate(template, signalSlots(sig, locale), context);
}

/** A condition row on /market/backdrop: the signal sentence without its score
 *  clause, because a state view carries no score (MM-2). */
export function stateReadSentence(sig, locale, { stateTpl, edgeTpl }) {
  const edge = stateReadEdgeKey(sig);
  if (edge) return edgeSentence(sig, edge, locale, edgeTpl);
  const context = `state read ${sig.id} (${sig.state}, ${locale})`;
  const template = selectSignalTemplate(
    stateTpl.read[sig.id]?.[sig.state],
    undefined,
    locale,
    context
  );
  return renderTemplate(template, signalSlots(sig, locale), context);
}
