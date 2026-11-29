"""Decide whether all MAI import ArtMeshes fit one FREE 2048x2048 texture page.

Run: python production/check_atlas_fit.py
Read-only: uses production/layers.json bounds (trimmed alpha boxes); never touches
source art, the PSD, parts/, or any Cubism file. Writes atlas-fit-report.json and an
optional atlas-fit-preview.png. No new dependencies beyond Pillow (already used by the
sibling build/verify scripts).
"""
from pathlib import Path
import json

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / 'production'
PAGE = 2048
PAD = 4  # padding per side; Cubism adds a gutter around each mesh
REFERENCE_GROUP = '00-Reference'


def load_parts():
    manifest = json.loads((PROD / 'layers.json').read_text(encoding='utf-8'))
    parts = []
    for layer in manifest['layers']:
        if layer['group'] == REFERENCE_GROUP:
            continue
        x0, y0, x1, y1 = layer['bounds']
        w, h = x1 - x0, y1 - y0
        if w <= 0 or h <= 0:
            raise ValueError('Degenerate bounds for ' + layer['id'])
        parts.append({'id': layer['id'], 'w': w, 'h': h})
    return parts


def pack(parts, page, pad):
    """MaxRects (Best-Short-Side-Fit) rectangle packer.

    Returns (fits, placements, used_area, page_area). placements is a list aligned to
    the input order with {id,w,h,x,y} or None. MaxRects handles the tall/thin hair
    parts far better than a skyline, so the required scale reflects area, not
    fragmentation.
    """
    boxes = []
    for p in parts:
        boxes.append({'id': p['id'], 'w': p['w'], 'h': p['h'],
                      'pw': p['w'] + 2 * pad, 'ph': p['h'] + 2 * pad})
    order = sorted(range(len(boxes)),
                   key=lambda i: max(boxes[i]['pw'], boxes[i]['ph']), reverse=True)

    free = [(0, 0, page, page)]  # (x, y, w, h)
    placements = [None] * len(boxes)
    used_area = 0
    fits = True

    def score(fx, fy, fw, fh, pw, ph):
        leftover_h = fh - ph
        leftover_w = fw - pw
        short = min(leftover_h, leftover_w)
        long = max(leftover_h, leftover_w)
        return short, long

    for idx in order:
        b = boxes[idx]
        best = None  # (short, long, fx, fy, fw, fh)
        for (fx, fy, fw, fh) in free:
            if fw < b['pw'] or fh < b['ph']:
                continue
            s = score(fx, fy, fw, fh, b['pw'], b['ph'])
            if best is None or s < (best[0], best[1]):
                best = (s[0], s[1], fx, fy, fw, fh)
        if best is None:
            fits = False
            placements[idx] = None
            continue
        _, _, fx, fy, fw, fh = best
        px, py = fx, fy
        placements[idx] = {'id': b['id'], 'w': b['w'], 'h': b['h'], 'x': px, 'y': py}
        used_area += b['pw'] * b['ph']

        # Split every free rect intersecting the placed rect, then prune contained.
        pw, ph = b['pw'], b['ph']
        new_free = []
        for (ux, uy, uw, uh) in free:
            if px >= ux + uw or px + pw <= ux or py >= uy + uh or py + ph <= uy:
                new_free.append((ux, uy, uw, uh))
                continue
            # Left segment.
            if px > ux:
                new_free.append((ux, uy, px - ux, uh))
            # Right segment.
            if px + pw < ux + uw:
                new_free.append((px + pw, uy, ux + uw - (px + pw), uh))
            # Bottom segment.
            if py > uy:
                new_free.append((ux, uy, uw, py - uy))
            # Top segment.
            if py + ph < uy + uh:
                new_free.append((ux, py + ph, uw, uy + uh - (py + ph)))
        # Prune free rects fully contained by another.
        pruned = []
        for i, a in enumerate(new_free):
            contained = False
            for j, b2 in enumerate(new_free):
                if i == j:
                    continue
                if (a[0] >= b2[0] and a[1] >= b2[1]
                        and a[0] + a[2] <= b2[0] + b2[2]
                        and a[1] + a[3] <= b2[1] + b2[3]):
                    contained = True
                    break
            if not contained:
                pruned.append(a)
        free = pruned

    return fits, placements, used_area, page * page


def largest_fit_scale(parts, page, pad, step=0.01, safe_util=0.85):
    """Largest uniform scale in (0,1] that packs, plus a margin-safe scale.

    Returns (max_scale, max_util, safe_scale, safe_util_value). safe_scale is the
    largest scale whose packing utilization stays <= safe_util, leaving headroom for
    Cubism's own (different) packer and for added meshes.
    """
    lo, hi = 0.0, 1.0
    best = None
    safe = None
    fits_native, _, used_native, page_area = pack(parts, page, pad)
    if fits_native:
        return 1.0, used_native / page_area, 1.0, used_native / page_area
    steps = int(round(1.0 / step))
    for k in range(1, steps + 1):
        s = k * step
        scaled = [{'id': p['id'], 'w': max(1, round(p['w'] * s)),
                   'h': max(1, round(p['h'] * s))} for p in parts]
        fits, _, used, _ = pack(scaled, page, pad)
        if fits:
            util = used / page_area
            best = (s, util)
            if util <= safe_util:
                safe = (s, util)
    if best is None:
        return 0.0, 0.0, 0.0, 0.0
    if safe is None:
        safe = best
    return best[0], best[1], safe[0], safe[1]


def overflow_parts(parts, page, pad, scale):
    """Parts that still cannot be placed at the given (recommended) scale."""
    scaled = [{'id': p['id'], 'w': max(1, round(p['w'] * scale)),
               'h': max(1, round(p['h'] * scale))} for p in parts]
    fits, placements, _, _ = pack(scaled, page, pad)
    if fits:
        return []
    return [p['id'] for p, pl in zip(scaled, placements) if pl is None]


def build_recommendation(native_fits, scale, overflow):
    if native_fits:
        return 'native fits'
    if scale <= 0:
        return 'does not fit even at minimum scale; crop required'
    if overflow:
        return 'downscale to %.2f + crop %s' % (scale, ', '.join(overflow))
    return 'downscale to %.2f' % scale


def render_preview(parts, page, pad, scale, path):
    scaled = [{'id': p['id'], 'w': max(1, round(p['w'] * scale)),
               'h': max(1, round(p['h'] * scale))} for p in parts]
    fits, placements, _, _ = pack(scaled, page, pad)
    img = Image.new('RGB', (page, page), '#12101a')
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 13)
    except OSError:
        font = ImageFont.load_default()
    for pl in placements:
        if pl is None:
            continue
        x, y, w, h = pl['x'], pl['y'], pl['w'], pl['h']
        draw.rectangle([x, y, x + w, y + h], outline='#7a5cff', width=1)
        draw.text((x + 3, y + 3), pl['id'][:24], fill='#c9bdf7', font=font)
    img.save(path)


def main():
    parts = load_parts()
    assert len(parts) == 49, 'expected 49 import parts, got %d' % len(parts)

    native_fits, _, used_native, page_area = pack(parts, PAGE, PAD)
    max_scale, max_util, safe_scale, safe_util = largest_fit_scale(parts, PAGE, PAD)
    # Recommend the margin-safe scale; fall back to max if even that exceeds the target.
    scale = safe_scale if safe_scale > 0 else max_scale
    scaled_util = safe_util if safe_scale > 0 else max_util
    overflow = overflow_parts(parts, PAGE, PAD, scale) if scale > 0 else []
    recommendation = build_recommendation(native_fits, scale, overflow)

    report = {
        'page': PAGE,
        'pad': PAD,
        'partCount': len(parts),
        'fitsAtNative': native_fits,
        'nativeUtilization': round(used_native / page_area, 4),
        'requiredScale': round(max_scale, 3),
        'requiredUtilization': round(max_util, 4),
        'safeScale': round(safe_scale, 3),
        'scaledUtilization': round(scaled_util, 4),
        'recommendation': recommendation,
        'overflowParts': overflow,
        'parts': parts,
    }
    (PROD / 'atlas-fit-report.json').write_text(
        json.dumps(report, indent=2), encoding='utf-8')

    if scale > 0:
        render_preview(parts, PAGE, PAD, scale, PROD / 'atlas-fit-preview.png')

    print(json.dumps({k: v for k, v in report.items() if k != 'parts'}, indent=2))


if __name__ == '__main__':
    main()