// Runs inside the page (page.evaluate). For an <img>, returns the width in CSS px at which the WHOLE source picture
// is painted, so that `sizes` × devicePixelRatio is enough for a sharp result:
//  - object-fit contain / scale-down: the picture fits inside the box;  cover: it overflows the box;  fill: the box;
//  - object-view-box crops show only part of the picture, so the whole picture is painted larger than the crop;
//  - zoomed documents are larger than their clipping box, so the img's own box is used, not its container's;
//  - the box is the on-screen content box: getBoundingClientRect (so transforms on the measured element count) minus
//    border and padding, scaled by the same transform. A bordered image must not count its border as picture.
// `natural` is [width, height] of the source image (from data/images.json variants), so the image need not be loaded.
// Ported unchanged from btc-history scripts/painted.mjs (plan P18, D-A8).
export function paintedWidth(img, natural) {
  const rect = img.getBoundingClientRect();
  if (!rect.width || !rect.height) return 0;
  const cs = getComputedStyle(img);
  const [nw, nh] = natural;
  const sx = img.offsetWidth ? rect.width / img.offsetWidth : 1,
    sy = img.offsetHeight ? rect.height / img.offsetHeight : 1,
    px = (v) => parseFloat(v) || 0;
  const r = {
    width:
      rect.width -
      (px(cs.borderLeftWidth) +
        px(cs.borderRightWidth) +
        px(cs.paddingLeft) +
        px(cs.paddingRight)) *
        sx,
    height:
      rect.height -
      (px(cs.borderTopWidth) +
        px(cs.borderBottomWidth) +
        px(cs.paddingTop) +
        px(cs.paddingBottom)) *
        sy,
  };
  if (r.width <= 0 || r.height <= 0) return 0;
  let fx = 1,
    fy = 1;
  const vb = cs.objectViewBox || cs.getPropertyValue('object-view-box');
  const inset = vb && vb !== 'none' && vb.match(/inset\(([^)]*)\)/);
  if (inset && CSS.supports('object-view-box', 'inset(0)')) {
    const v = inset[1]
      .trim()
      .split(/\s+/)
      .map((x) => parseFloat(x) / 100);
    const [t, ri, b, l] =
      v.length === 1
        ? [v[0], v[0], v[0], v[0]]
        : v.length === 2
          ? [v[0], v[1], v[0], v[1]]
          : v.length === 3
            ? [v[0], v[1], v[2], v[1]]
            : v;
    fx = 1 - l - ri;
    fy = 1 - t - b;
  }
  const ar = (nw * fx) / (nh * fy);
  const fit = cs.objectFit,
    fitted = r.height * ar;
  // A box within 1% of the picture's aspect ratio is filled by it: the difference is the rounding of a resized file's
  // height, not letterboxing. Without this, an image sized by its own `sizes` would measure a pixel narrower every time.
  const fills = Math.abs(fitted - r.width) <= Math.max(1, r.width * 0.01);
  const shown = fills
    ? r.width
    : fit === 'cover'
      ? Math.max(r.width, fitted)
      : fit === 'contain' || fit === 'scale-down'
        ? Math.min(r.width, fitted)
        : r.width;
  return shown / fx;
}
