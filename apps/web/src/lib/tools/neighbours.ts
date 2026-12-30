/**
 * A calculator's neighbours in the Calculators view's order (docs #456, LUX-11): the row at the bottom of each
 * calculator page links back and on. The first and the last have no neighbour on one side; the row then links to the
 * calculators list there.
 */
import { SHIPPED_TOOLS } from './constants';
import type { ToolKey } from './types';
import { visibleTools } from './visibleTools';

export function toolNeighbours(toolKey: ToolKey): { previous?: ToolKey; next?: ToolKey } {
  const order = visibleTools(SHIPPED_TOOLS, 'overview', null);
  const at = order.indexOf(toolKey);
  if (at < 0) return {};
  return { previous: order[at - 1], next: order[at + 1] };
}
