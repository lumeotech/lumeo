/**
 * The only parts of three.js the hero scene uses. HeroScene imports this module lazily, so the bundler keeps just
 * these classes in the 3D chunk instead of the whole library.
 */
export {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Group,
  InstancedMesh,
  LinearFilter,
  Mesh,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
