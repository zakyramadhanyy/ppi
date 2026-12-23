"""Divide the closed strap at the buckle, and describe the line it bends along.

The source is one closed loop. The upper half carries the buckle and the two keepers; the lower half
carries the tail that slides over it. `t` runs from the buckle bar towards the upper lug, in cm.
"""
import numpy as np
from scipy.interpolate import CubicSpline

UNIT = 45 / 436 / 10
CUT = -100 * UNIT               # the upper half ends here, under the tail
TIP = 392 * UNIT                # end of the tail
PIVOT = (117 * UNIT, 23.5)      # buckle hinge: along the strap, and builder units below the top face
SWINGING = ('gesper', 'gesper_palang')


# The path the source strap was built on (builder/buat_jam.py, strap): y and z in builder units, lug to lug.
PATH = [(203, -16), (219, -36), (244, -64), (263, -87), (283, -112), (298, -140), (305, -172), (306, -210), (301, -255),
        (287, -305), (261, -360), (222, -412), (170, -457), (105, -491), (35, -511), (-40, -521), (-115, -521),
        (-190, -512), (-256, -491), (-312, -459), (-355, -418), (-382, -370), (-392, -320), (-385, -274),
        (-364, -236), (-344, -204), (-322, -174), (-302, -144), (-283, -114), (-263, -89), (-244, -64), (-219, -36), (-203, -16)]
RINGS = 260


class Track:
    def __init__(self, vertices):
        q = np.array(PATH, float)
        k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        f = CubicSpline(k, q)
        s = np.linspace(0, k[-1], RINGS)
        d = f(s, 1) / np.linalg.norm(f(s, 1), axis=1)[:, None]
        n = np.c_[d[:, 1], -d[:, 0]]
        n *= np.sign(n[5, 0])
        near = np.minimum(s, k[-1] - s)
        p = f(s) + n * np.interp(near, [0, 25, 160, 420, 700], [.5, .2, .2, 3, 3.5])[:, None]
        half = np.interp(near, [0, 25, 160, 420, 700], [24, 37, 36, 24, 19]) / 2
        self.p, self.n = (p - [2, 0]) * UNIT, n
        self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))]
        bar = np.where(p[:, 1] < -400, np.abs(p[:, 0] + 105), 1e9).argmin()
        self.bar, self.base = self.s[bar], half[bar] * UNIT
        # The strap must lie exactly around this line, or everything after this is wrong.
        _, h = self.find(vertices)
        off = np.abs(np.abs(h).max() - 18.5 * UNIT)
        assert off < 1.5 * UNIT, f'the strap left its path by {off:.3f} cm'

    def ring(self, v):
        """Index of the nearest ring of the source mesh."""
        return np.concatenate([((q[:, None, 1:] - self.p) ** 2).sum(2).argmin(1) for q in np.array_split(v, max(1, len(v) // 2000))])

    def find(self, v):
        """(t, height above the centre line) of points."""
        i = self.ring(v)
        return self.bar - self.s[i], ((v[:, 1:] - self.p[i]) * self.n[i]).sum(1)

    def extras(self):
        k = np.unique(np.r_[np.arange(0, len(self.p), 2), len(self.p) - 1])
        i = np.abs(self.s - (self.bar - PIVOT[0])).argmin()
        top = self.base + 17.5 * UNIT
        return dict(line=np.round(self.p[k], 4).ravel().tolist(), bar=round(float(self.bar), 4), rise=round(float(self.base + 8.5 * UNIT), 4),
                    hinge=np.round(self.p[i] + self.n[i] * (top - PIVOT[1] * UNIT), 4).tolist(), hingeAt=round(float(self.s[i]), 4))


def upper(track, name, part):
    """Which faces of a strap piece belong to the upper half."""
    v, f = part[0], part[4]
    if name.startswith(('ekor', 'lubang')):
        return np.zeros(len(f), bool)
    if name.startswith('cincin'):
        return np.ones(len(f), bool)
    if name.startswith(('pin_strap', 'alur_sekrup')):
        return v[f].mean(1)[:, 1] > 0
    t, h = track.find(v[f].mean(1))
    if name.startswith('jahitan'):
        return np.where(h > 0, t > TIP - 3 * UNIT, t > 0)
    ring = np.abs(track.bar - track.s - CUT).argmin()
    return track.ring(v)[f].max(1) <= ring


def taper(track, part):
    """Thin the lower half just before its cut, so the tail grows out of it without a step."""
    t, h = track.find(part[0])
    x = np.clip((t / UNIT + 150) / 40, 0, 1)
    k = .22 * x * x * (3 - 2 * x)
    v = part[0].copy()
    v[:, 1:] -= track.n[track.ring(part[0])] * (h * k)[:, None]
    v[:, 0] *= 1 - k * .15
    return (v,) + part[1:]


def caps(track, outer, inner, template):
    """Close both cut ends. Returns the pieces for the upper and the lower half."""
    ring = np.abs(track.bar - track.s - CUT).argmin()
    loop = np.vstack([q[0][track.ring(q[0]) == ring] for q in (outer, inner)])
    height = ((loop[:, 1:] - track.p[ring]) * track.n[ring]).sum(1)
    loop = loop[np.argsort(np.arctan2(height * 8, loop[:, 0]))]
    assert len(loop) == 80
    v = np.vstack([loop.mean(0), loop])
    d = track.p[ring + 1] - track.p[ring]
    d = np.r_[0, d / np.linalg.norm(d)]
    k = np.arange(80)
    f = np.c_[np.zeros(80, int), 1 + k, 1 + (k + 1) % 80]
    if np.cross(v[f[5, 1]] - v[0], v[f[5, 2]] - v[0]) @ d < 0:
        f = f[:, ::-1]
    make = lambda sign: (v, np.tile(d * sign, (81, 1)), np.zeros((81, 2)), np.full((81, 3), template[3].min()), f if sign > 0 else f[:, ::-1])
    return make(1), taper(track, make(-1))
