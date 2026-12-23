import { ExtrudeGeometry, Mesh, MeshStandardMaterial, Path, Shape } from "three";
import type { Object3D } from "three";
import { OUTLINE } from "./signature-outline";

/** Height of the dial plate under the letters and of the lacquer itself, in cm. */
const PLATE = 0.3405;
const THICK = 0.007;
const EDGE = 0.0022;

/** The maker's name on the dial, in raised lacquer. Lives in code so one switch can leave it out. */
export function signature(dial: Object3D) {
  const shapes = OUTLINE.map(([outer, ...holes]) => {
    const shape = trace(new Shape(), outer!);
    shape.holes = holes.map((hole) => trace(new Path(), hole));
    return shape;
  });
  const geometry = new ExtrudeGeometry(shapes, {
    depth: THICK - EDGE, bevelEnabled: true, bevelThickness: EDGE, bevelSize: EDGE, bevelOffset: -EDGE, bevelSegments: 2,
  });
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ name: "signature", color: 0xe9edf2, metalness: 0, roughness: 0.38, emissive: 0xffffff, emissiveIntensity: 0.22 }));
  // Quantized meshes carry a scale; undo it so the letters are measured in cm.
  mesh.scale.setScalar(1).divide(dial.scale);
  mesh.position.set(0, 0, PLATE).sub(dial.position).divide(dial.scale);
  dial.add(mesh);
}

function trace<T extends Path>(path: T, points: readonly number[]): T {
  path.moveTo(points[0]! / 1e4, points[1]! / 1e4);
  for (let i = 2; i < points.length; i += 2) path.lineTo(points[i]! / 1e4, points[i + 1]! / 1e4);
  path.closePath();
  return path;
}
