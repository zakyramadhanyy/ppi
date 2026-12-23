import { DataTexture, Float32BufferAttribute, FloatType, Mesh, MeshDepthMaterial, RGBAFormat, Vector2, Vector3 } from "three";
import type { MeshStandardMaterial, Object3D } from "three";
import type { Rig } from "../state";

/** Written by tools/strap.py: the centre line of the closed strap and where the buckle sits on it, in cm. */
export interface StrapData {
  line: number[];
  bar: number;
  rise: number;
  hinge: [number, number];
  hingeAt: number;
}

interface Pieces {
  top: Object3D;
  bottom: Object3D;
  buckle: Object3D;
  bar: Object3D;
}

/** Only what is cloth, thread or buckle bends; the steel pins stay in the lugs. */
const SOFT = new Set(["anyaman", "kulit", "benang", "hitam"]);
const STEEL = new Set(["polished", "brushed"]);
/** How far the tail is drawn back before it enters the buckle, in cm. */
const SLACK = 5.2;
/** How far the bar stands open, in radians. */
const LIFT = 0.95;
const DEGREE = Math.PI / 180;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };

/**
 * Bends the strap along its centre line. Three shapes follow each other: two loose ends, a wide loop
 * whose tail waits in front of the buckle, and the closed loop exactly as it was modelled.
 * The shape is worked out here for some 130 points; the vertices follow in the shader.
 */
export class Strap {
  private readonly count: number;
  /** Length and direction of every piece of the line, and the distance at its middle. */
  private readonly length: Float64Array;
  private readonly angle: Float64Array;
  private readonly middle: Float64Array;
  private readonly total: number;
  private readonly bent: Float64Array;
  private readonly rows: Float32Array;
  private readonly texture: DataTexture;
  private readonly slack = { value: 0 };
  private readonly lift = new Vector2(1, 0);
  /** The model carries the shade of the closed buckle; it fades while nothing lies above the cloth. */
  private readonly bareTop = { value: 0 };
  private readonly bareTail = { value: 0 };
  /** Two gentle corrections that keep the wide loop attached to both lugs. */
  private a = 0;
  private b = 0;
  private wrap = -1;
  private slide = -1;

  constructor(private readonly data: StrapData, pieces: Pieces) {
    const { line } = data;
    const n = (this.count = line.length / 2);
    this.length = new Float64Array(n - 1);
    this.angle = new Float64Array(n - 1);
    this.middle = new Float64Array(n - 1);
    this.bent = new Float64Array(n - 1);
    let along = 0;
    for (let i = 0; i < n - 1; i++) {
      const dy = line[2 * i + 2]! - line[2 * i]!;
      const dz = line[2 * i + 3]! - line[2 * i + 1]!;
      this.length[i] = Math.hypot(dy, dz);
      let angle = Math.atan2(dz, dy);
      while (i > 0 && angle > this.angle[i - 1]! + Math.PI) angle -= 2 * Math.PI; // runs on past half a turn
      this.angle[i] = angle;
      this.middle[i] = along + this.length[i]! / 2;
      along += this.length[i]!;
    }
    this.total = along;
    this.rows = new Float32Array(n * 3 * 4);
    this.texture = new DataTexture(this.rows, n, 3, RGBAFormat, FloatType);
    this.bent.set(this.angle);
    this.write(0, false);
    this.update({ wrap: 1, slide: 1, clasp: 1 });

    this.attach(pieces.top, 1, SOFT);
    this.attach(pieces.bottom, 2, SOFT);
    this.attach(pieces.buckle, 1, STEEL);
    this.attach(pieces.bar, 1, STEEL, true);
  }

  update({ wrap, slide, clasp }: Pick<Rig, "wrap" | "slide" | "clasp">) {
    const open = LIFT * (1 - clasp);
    this.lift.set(Math.cos(open), Math.sin(open));
    this.bareTail.value = 1 - clasp;
    this.bareTop.value = clamp((1 - slide) * 12);
    if (wrap === this.wrap && slide === this.slide) return;
    this.wrap = wrap;
    this.slide = slide;
    const slack = (this.slack.value = SLACK * (1 - slide));
    this.settle(slack);
    // The buckle half goes round first, the tail follows.
    this.bend(slack, clamp(wrap * 1.4), false);
    this.write(1, false);
    this.bend(slack, clamp(wrap * 1.4 - 0.4), true);
    this.write(2, true);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }

  /** Direction of the loop at a distance from the upper lug, when it is longer by `slack`. */
  private loop(distance: number, slack: number) {
    const u = clamp(distance / (this.total + slack));
    const at = u * this.total;
    const { middle, angle } = this;
    let i = Math.min(middle.length - 2, Math.max(0, Math.floor(u * middle.length - 0.5)));
    while (i > 0 && middle[i]! > at) i--;
    while (i < middle.length - 2 && middle[i + 1]! < at) i++;
    const k = clamp((at - middle[i]!) / (middle[i + 1]! - middle[i]!));
    return angle[i]! + (angle[i + 1]! - angle[i]!) * k + this.a * Math.sin(Math.PI * u) + this.b * Math.sin(2 * Math.PI * u);
  }

  /** Newton steps until the wide loop ends where the lower lug is. */
  private settle(slack: number) {
    this.a = this.b = 0;
    if (slack === 0) return;
    const { line } = this.data;
    const n = this.count;
    const goalY = line[2 * n - 2]! - line[0]!;
    const goalZ = line[2 * n - 1]! - line[1]!;
    const stretch = (this.total + slack) / this.total;
    for (let step = 0; step < 8; step++) {
      let y = -goalY, z = -goalZ, ya = 0, za = 0, yb = 0, zb = 0;
      for (let i = 0; i < n - 1; i++) {
        const l = this.length[i]! * stretch;
        const u = this.middle[i]! / this.total;
        const t = this.loop(this.middle[i]! * stretch, slack);
        const c = Math.cos(t) * l, s = Math.sin(t) * l;
        const p = Math.sin(Math.PI * u), q = Math.sin(2 * Math.PI * u);
        y += c; z += s;
        ya -= s * p; za += c * p;
        yb -= s * q; zb += c * q;
      }
      const det = ya * zb - yb * za;
      this.a -= (y * zb - yb * z) / det;
      this.b -= (ya * z - y * za) / det;
      if (Math.abs(y) + Math.abs(z) < 1e-5) break;
    }
  }

  /** Directions of one half: from lying open to following the loop, starting at the lug. */
  private bend(slack: number, wrap: number, lower: boolean) {
    const reach = lower ? this.total - this.data.bar + 4.1 : this.data.bar + 1.1;
    const first = lower ? -this.angle[this.angle.length - 1]! - 2 * Math.PI : this.angle[0]!;
    for (let i = 0; i < this.bent.length; i++) {
      const at = this.middle[i]!;
      const out = lower ? this.total - at : at; // distance from its own lug
      const closed = this.loop(lower ? at + slack : at, slack);
      if (wrap >= 1) {
        this.bent[i] = closed;
        continue;
      }
      const flat = (-6 - 26 * (out / reach)) * DEGREE;
      const lying = first + (flat - first) * smooth(out / 2.6);
      const open = lower ? -lying - 2 * Math.PI : lying;
      const k = smooth(wrap * 1.5 - 0.5 * clamp(out / reach));
      this.bent[i] = open + (closed - open) * k;
    }
  }

  /** Follows the directions from the lug and stores position and tangent of every point. */
  private write(row: number, fromEnd: boolean) {
    const { rows, bent, length, count: n } = this;
    const { line } = this.data;
    const base = row * n * 4;
    const start = fromEnd ? n - 1 : 0;
    let y = line[2 * start]!;
    let z = line[2 * start + 1]!;
    for (let k = 0; k < n; k++) {
      const i = fromEnd ? n - 1 - k : k;
      if (k > 0) {
        const piece = fromEnd ? i : i - 1;
        const sign = fromEnd ? -1 : 1;
        y += sign * Math.cos(bent[piece]!) * length[piece]!;
        z += sign * Math.sin(bent[piece]!) * length[piece]!;
      }
      const tangent = (bent[Math.max(0, i - 1)]! + bent[Math.min(n - 2, i)]!) / 2;
      rows[base + 4 * i] = y;
      rows[base + 4 * i + 1] = z;
      rows[base + 4 * i + 2] = Math.cos(tangent);
      rows[base + 4 * i + 3] = Math.sin(tangent);
    }
  }

  /** Place on the line, counted in points, that is nearest to a point of the model. */
  private nearest(y: number, z: number) {
    const { line } = this.data;
    const n = this.count;
    const gap = (i: number) => (line[2 * i]! - y) ** 2 + (line[2 * i + 1]! - z) ** 2;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < n; i += 6) {
      const d = gap(i);
      if (d < least) { least = d; best = i; }
    }
    for (let i = Math.max(0, best - 6), end = Math.min(n - 1, best + 6); i <= end; i++) {
      const d = gap(i);
      if (d < least) { least = d; best = i; }
    }
    const from = Math.max(0, best - 1), to = Math.min(n - 1, best + 1);
    const dy = line[2 * to]! - line[2 * from]!, dz = line[2 * to + 1]! - line[2 * from + 1]!;
    const k = ((y - line[2 * from]!) * dy + (z - line[2 * from + 1]!) * dz) / (dy * dy + dz * dz);
    return from + clamp(k) * (to - from);
  }

  private attach(part: Object3D, row: 1 | 2, names: Set<string>, swings = false) {
    // Compression scaled the node; the bend works in watch coordinates, so undo that first.
    part.updateMatrix();
    const own = new Map<MeshStandardMaterial, { material: MeshStandardMaterial; depth: MeshDepthMaterial }>();
    const v = new Vector3();
    const hinge = (this.data.hingeAt / this.total) * (this.count - 1);
    part.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const source = o.geometry.attributes.position!;
      const position = new Float32Array(source.count * 3);
      const along = new Float32Array(source.count);
      for (let i = 0; i < source.count; i++) {
        v.fromBufferAttribute(source, i).applyMatrix4(part.matrix).toArray(position, i * 3);
        along[i] = swings ? hinge : this.nearest(v.y, v.z);
      }
      o.geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      o.geometry.computeBoundingSphere();
      const plain = o.material as MeshStandardMaterial;
      if (!names.has(plain.name)) return;
      o.geometry.setAttribute("along", new Float32BufferAttribute(along, 1));
      o.frustumCulled = false;
      if (!own.has(plain)) own.set(plain, this.bending(plain, row, swings));
      o.material = own.get(plain)!.material;
      o.customDepthMaterial = own.get(plain)!.depth;
    });
    part.position.set(0, 0, 0);
    part.scale.set(1, 1, 1);
    part.quaternion.identity();
  }

  private bending(source: MeshStandardMaterial, row: 1 | 2, swings: boolean) {
    const material = source.clone();
    const { data } = this;
    const still = new Vector2(1, 0);
    const bend = (shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string }, depth: boolean) => {
      Object.assign(shader.uniforms, {
        strapLine: { value: this.texture }, strapSlack: this.slack, strapRow: { value: row },
        strapStep: { value: this.total / (this.count - 1) }, strapBar: { value: new Vector2(data.bar, data.rise) },
        strapHinge: { value: new Vector2(...data.hinge) }, strapLift: { value: swings ? this.lift : still },
        strapBare: source.name === "anyaman" ? (row === 1 ? this.bareTop : this.bareTail) : { value: 0 },
      });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>${PARS}`)
        .replace("#include <color_vertex>", `#include <color_vertex>
          #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
            vColor.rgb = mix( vColor.rgb, max( vColor.rgb, vec3( 0.95 ) ), strapBare );
          #endif`)
        .replace("#include <begin_vertex>", `${depth ? TURN : ""}
          #include <begin_vertex>${MOVE}`)
        .replace("#include <beginnormal_vertex>", depth ? "$&" : `#include <beginnormal_vertex>${TURN}
          objectNormal.yz = turn * ( lift * objectNormal.yz );`);
    };
    material.onBeforeCompile = (shader) => bend(shader, false);
    material.customProgramCacheKey = () => "strap";
    // The shadow has to bend the same way.
    const depth = new MeshDepthMaterial();
    depth.onBeforeCompile = (shader) => bend(shader, true);
    depth.customProgramCacheKey = () => "strap-depth";
    return { material, depth };
  }
}

const PARS = /* glsl */ `
  attribute float along;
  uniform highp sampler2D strapLine;
  uniform float strapSlack, strapStep, strapBare;
  uniform int strapRow;
  uniform vec2 strapBar, strapHinge, strapLift;
  vec4 strapAt( int row ) {
    int i = int( along );
    return mix( texelFetch( strapLine, ivec2( i, row ), 0 ), texelFetch( strapLine, ivec2( min( i + 1, textureSize( strapLine, 0 ).x - 1 ), row ), 0 ), fract( along ) );
  }
  // The tail climbs onto the upper half just before the bar, wherever along the tail that is.
  float strapRise( float t ) { return strapBar.y * smoothstep( -0.98, -0.206, t ); }`;

const TURN = /* glsl */ `
  vec4 was = strapAt( 0 );
  vec4 now = strapAt( strapRow );
  vec2 e0 = normalize( was.zw );
  vec2 e1 = normalize( now.zw );
  vec2 turnBy = vec2( dot( e0, e1 ), e0.x * e1.y - e0.y * e1.x );
  mat2 turn = mat2( turnBy.x, turnBy.y, -turnBy.y, turnBy.x );
  mat2 lift = mat2( strapLift.x, strapLift.y, -strapLift.y, strapLift.x );`;

const MOVE = /* glsl */ `
  transformed.yz = now.xy + turn * ( strapHinge + lift * ( transformed.yz - strapHinge ) - was.xy );
  if ( strapRow == 2 ) {
    float t = strapBar.x - along * strapStep;
    transformed.yz += vec2( -e1.y, e1.x ) * ( strapRise( t - strapSlack ) - strapRise( t ) );
  }`;
