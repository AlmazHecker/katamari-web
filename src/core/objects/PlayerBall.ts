import * as THREE from "three";
import * as CANNON from "cannon-es";
import { GLTFLoader } from "three/examples/jsm/Addons.js";
import { MathUtils } from "three";

const { lerp } = MathUtils;
import { KeyState } from "../../keyboard.ts";

const gltfLoader = new GLTFLoader();

export const PLAYER_BALL_BODY_ID = 100;

export class PlayerBall {
  // Моделька
  public model!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  // Физическое тело модельки
  public body!: CANNON.Body;
  public radius: number = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly camera: THREE.OrthographicCamera,
  ) {}

  async init() {
    const gltf = await gltfLoader.loadAsync(
      `https://raw.githubusercontent.com/almazhecker/katamari-web/master/public/bebrik.glb`,
    );
    let material!: THREE.MeshPhysicalMaterial;

    gltf.scene.traverse((item) => {
      if ((item as THREE.Mesh).isMesh) {
        material = (item as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
        this.model = item as PlayerBall["model"];
      }
    });

    this.model.material = new THREE.MeshPhysicalMaterial({
      map: material.map,
      roughness: 0.5,
      reflectivity: 0.5,
      metalness: 0,
    });
    this.model.material.map!.colorSpace = THREE.SRGBColorSpace;

    this.model.castShadow = true;
    this.model.receiveShadow = true;
    this.model.position.set(0, 4, 0);
    this.model.scale.setScalar(0.02);
    this.model.matrixAutoUpdate = true;

    const shape = new CANNON.Sphere(this.radius);
    this.body = new CANNON.Body({
      mass: 5,
      shape,
      position: new CANNON.Vec3(0, 1, 0), // выше над Ground'ом
      material: new CANNON.Material({
        friction: 0.5,
        restitution: 0.8,
      }),
    });
    this.body.id = PLAYER_BALL_BODY_ID;
  }

  public syncWithBody() {
    // Позиция тела
    this.model.position.copy(this.body.position);
    // Вращение тела
    this.model.quaternion.copy(this.body.quaternion);
  }

  private screenPosition!: THREE.Vector2;
  private touchStartPosition: THREE.Vector2 | null = null;
  private touchEndPosition: THREE.Vector2 | null = null;

  private calculateImpulseStrength(a: THREE.Vector2, b: THREE.Vector2): number {
    return (
      (Math.hypot(b.x - a.x, b.y - a.y) / Math.hypot(window.innerWidth, window.innerHeight)) * 120
    );
  }
  private applyScaledImpulse(strength: number, direction: CANNON.Vec3): void {
    const impulse = new CANNON.Vec3(0, 0, 0);
    direction.scale(strength, impulse);
    this.body.applyImpulse(impulse);
  }

  private calculateDirectionVector(start: THREE.Vector2, end: THREE.Vector2): CANNON.Vec3 {
    let direction = new CANNON.Vec3(end.x, 0, end.y);
    direction = direction.vsub(new CANNON.Vec3(start.x, 0, start.y));
    return direction.unit();
  }
  public updateMovement(keys: KeyState): void {
    this.screenPosition = this.getScreenPosition();
    this.handleViewportScroll(this.screenPosition);
    if (this.touchStartPosition && this.touchEndPosition) {
      const impulseStrength = this.calculateImpulseStrength(
        this.touchStartPosition,
        this.touchEndPosition,
      );
      const direction = this.calculateDirectionVector(
        this.touchStartPosition,
        this.touchEndPosition,
      );
      this.applyScaledImpulse(impulseStrength, direction);

      this.touchStartPosition = null;
      this.touchEndPosition = null;
    } else if (this.touchEndPosition) {
      const impulseStrength = this.calculateImpulseStrength(
        this.screenPosition,
        this.touchEndPosition,
      );
      const direction = this.calculateDirectionVector(this.screenPosition, this.touchEndPosition);
      this.applyScaledImpulse(impulseStrength, direction);

      this.touchStartPosition = null;
      this.touchEndPosition = null;
    } else if (
      keys.KeyW ||
      keys.KeyA ||
      keys.KeyS ||
      keys.KeyD ||
      keys.ArrowUp ||
      keys.ArrowDown ||
      keys.ArrowLeft ||
      keys.ArrowRight
    ) {
      const velocity = this.body.velocity;

      if (keys.KeyW || keys.ArrowUp) velocity.z -= 0.1;
      if (keys.KeyS || keys.ArrowDown) velocity.z += 0.1;
      if (keys.KeyA || keys.ArrowLeft) velocity.x -= 0.1;
      if (keys.KeyD || keys.ArrowRight) velocity.x += 0.1;
    } else {
      this.body.linearDamping = 0.5;
      this.body.angularDamping = 0.5;
    }

    this.syncWithBody();
  }

  // public grow(factor: number = 1.07) {
  //   const newRadius = this.radius * factor;
  //   const positionAdjustment = newRadius - this.radius;
  //
  //   this.model.scale.multiplyScalar(factor);
  //   this.radius = newRadius;
  //
  //   const newShape = new CANNON.Sphere(this.radius);
  //   this.body.shapes = [];
  //   this.body.addShape(newShape);
  //
  //   this.body.position.y += positionAdjustment;
  //
  //   // Update mass properties (mass increases with volume, which is radius^3)
  //   // const massFactor = factor * factor * factor;
  //   // this.body.mass *= massFactor;
  //   // this.body.updateMassProperties();
  //
  //   this.syncWithBody();
  // }

  // canvas positions into browser screen positions
  public getScreenPosition(): THREE.Vector2 {
    const c = this.renderer.domElement;

    const v = new THREE.Vector3();
    v.setFromMatrixPosition(this.model.matrixWorld);

    v.project(this.camera);

    const x = lerp(0, c.width / window.devicePixelRatio, 0.5 + v.x / 2);
    const y = lerp(0, c.height / window.devicePixelRatio, 0.5 - v.y / 2);

    return new THREE.Vector2(Math.round(x), Math.round(y));
  }

  public handleTouchMove = (event: TouchEvent | MouseEvent): void => {
    const clientX = "touches" in event ? event.touches[0].clientX : event.clientX;
    const clientY = "touches" in event ? event.touches[0].clientY : event.clientY;
    this.touchEndPosition = new THREE.Vector2(clientX, clientY);
  };

  private handleViewportScroll(screenPos: THREE.Vector2): void {
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const root = document.scrollingElement;
    const hit = document.elementFromPoint(
      Math.max(0, Math.min(viewW - 1, screenPos.x)),
      Math.max(0, Math.min(viewH - 1, screenPos.y)),
    );

    // Prefer the innermost scrollable container under the ball for each axis.
    const containers: Element[] = [];
    for (let element = hit; element && element !== root; element = element.parentElement) {
      containers.push(element);
    }
    if (root) containers.push(root);

    const scrollAxis = (axis: "x" | "y"): number => {
      for (const element of containers) {
        const isRoot = element === root;
        const style = getComputedStyle(element);
        const overflow = axis === "x" ? style.overflowX : style.overflowY;
        if (!isRoot && !/^(auto|scroll|overlay)$/.test(overflow)) continue;

        const rect = element.getBoundingClientRect();
        const start = isRoot ? 0 : Math.max(0, axis === "x" ? rect.left : rect.top);
        const end = isRoot
          ? axis === "x"
            ? viewW
            : viewH
          : Math.min(axis === "x" ? viewW : viewH, axis === "x" ? rect.right : rect.bottom);
        const point = axis === "x" ? screenPos.x : screenPos.y;
        if (end <= start || point < start || point > end) continue;

        const buffer = Math.min(500, (end - start) / 4);
        const direction = point < start + buffer ? -1 : point > end - buffer ? 1 : 0;
        if (!direction) continue;

        const before = isRoot
          ? axis === "x"
            ? window.scrollX
            : window.scrollY
          : axis === "x"
            ? element.scrollLeft
            : element.scrollTop;
        const max =
          axis === "x"
            ? element.scrollWidth - element.clientWidth
            : element.scrollHeight - element.clientHeight;
        if ((direction < 0 && before <= 0) || (direction > 0 && before >= max)) continue;

        const delta = direction * 1;
        if (isRoot) {
          window.scrollBy({
            left: axis === "x" ? delta : 0,
            top: axis === "y" ? delta : 0,
            behavior: "instant",
          });
        } else {
          element.scrollBy({
            left: axis === "x" ? delta : 0,
            top: axis === "y" ? delta : 0,
            behavior: "instant",
          });
        }
        const after = isRoot
          ? axis === "x"
            ? window.scrollX
            : window.scrollY
          : axis === "x"
            ? element.scrollLeft
            : element.scrollTop;
        if (after !== before) return after - before;
      }
      return 0;
    };

    const deltaX = scrollAxis("x");
    const deltaY = scrollAxis("y");
    const worldDeltaX = (deltaX / viewW) * (this.camera.right - this.camera.left);
    const worldDeltaZ = (deltaY / viewH) * (this.camera.top - this.camera.bottom);
    const pos = this.body.position;
    this.body.position.set(pos.x - worldDeltaX, pos.y, pos.z - worldDeltaZ);
  }
}
