import { Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { ScreenAxis } from '../../core/input/InputFrame';
import type { GroundAxis } from '../../core/input/CameraSpaceMapper';

/** Fixa a mira na quadra até o próximo movimento. Um travelling não desloca o alvo. */
export class CursorProjection {
  private readonly floor = new Plane(new Vector3(0, 1, 0), 0);
  private readonly caster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly hit = new Vector3();
  private previous?: ScreenAxis;
  private target?: GroundAxis;

  project(cursor: ScreenAxis | undefined, camera: PerspectiveCamera): GroundAxis | undefined {
    if (cursor === this.previous) return this.target;
    this.previous = cursor;
    this.target = undefined;
    if (cursor) {
      this.caster.setFromCamera(this.ndc.set(cursor.right, cursor.up), camera);
      if (this.caster.ray.intersectPlane(this.floor, this.hit)) {
        this.target = { x: this.hit.x, z: this.hit.z };
      }
    }
    return this.target;
  }
}
