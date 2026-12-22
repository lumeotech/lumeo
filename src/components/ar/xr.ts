"use client";

import { CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from "three";
import { clampTurn, ROOM_METRES } from "@/lib/ar";
import { photoOf } from "./capture";
import { drawCast, type Cast } from "./cast";

/**
 * Android Chrome's AR (WebXR): the phone finds the floor or a table, a tap puts the logo there, and it stays put while
 * the person walks round it. The logo is the cast picture on a card that always faces the viewer, turned to match where
 * the viewer stands, so walking round it shows its sides.
 *
 * The camera picture is composed by the phone, not the page. Only when the phone grants "camera-access" does the page
 * get it, draw it behind the logo and read the screen back for a photo or a clip; that picture stays on the phone.
 */

export type XrStage = {
  set: (size: number, turn: number) => void;
  /** The phone lets the page see the camera picture, so photos and clips are possible. */
  canCapture: boolean;
  photo: () => Promise<Blob>;
  /** Keeps the returned canvas showing the screen (for a clip) while on. */
  film: (on: boolean) => HTMLCanvasElement;
  end: () => void;
};

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Call straight from a tap: the browser only opens AR for one. `overlay`: the page's own controls, shown over the camera. */
export async function startXr(overlay: HTMLElement, cast: Cast, on: { placed: () => void; ended: () => void }): Promise<XrStage> {
  const xr = navigator.xr;
  if (!xr) throw new Error("This browser has no AR.");
  const session = await xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay", "camera-access"], domOverlay: { root: overlay } });
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  try {
    renderer.setPixelRatio(devicePixelRatio);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    await renderer.xr.setSession(session);
  } catch (e) {
    await session.end().catch(() => {});
    renderer.dispose();
    throw e;
  }
  const ref = renderer.xr.getReferenceSpace()!, viewer = await session.requestReferenceSpace("viewer"), hits = await session.requestHitTestSource?.({ space: viewer });
  const canCapture = !!session.enabledFeatures?.includes("camera-access");
  // Taps on the controls are for the controls, not for placing the logo.
  const mine = (e: Event) => { if ((e.target as Element | null)?.closest?.("button, input, a, [role=dialog]")) e.preventDefault(); };
  overlay.addEventListener("beforexrselect", mine);

  const scene = new Scene(), camera = new PerspectiveCamera(), eye = new Vector3();
  const reticle = new Mesh(new RingGeometry(0.05, 0.062, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;

  const face = document.createElement("canvas"), faceCtx = face.getContext("2d")!;
  face.width = face.height = cast.side;
  const faceTex = new CanvasTexture(face);
  faceTex.colorSpace = SRGBColorSpace;
  const logo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }));
  // A contact shadow, so it stands on the surface instead of hanging over it.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 64;
  const g = shade.getContext("2d")!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.42)"); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const shadeTex = new CanvasTexture(shade);
  const shadow = new Mesh(new CircleGeometry(0.5, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false }));
  shadow.position.y = 0.002;
  const spot = new Group();
  spot.add(shadow, logo);
  spot.visible = false;

  const camUniforms = { uCam: { value: null as unknown }, uSize: { value: new Vector2(1, 1) } };
  const back = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: camUniforms, depthTest: false, depthWrite: false,
    vertexShader: "void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: "uniform sampler2D uCam; uniform vec2 uSize; void main() { gl_FragColor = texture2D(uCam, gl_FragCoord.xy / uSize); }",
  }));
  back.frustumCulled = false;
  back.renderOrder = -1;
  back.visible = false;
  scene.add(back, reticle, spot);

  const user = { size: 1, turn: 0 };
  let front = 0, placed = false, shown = NaN;
  session.addEventListener("select", () => {
    if (!reticle.visible) return;
    spot.position.setFromMatrixPosition(reticle.matrix);
    front = Math.atan2(eye.x - spot.position.x, eye.z - spot.position.z);
    spot.visible = true;
    if (!placed) { placed = true; on.placed(); }
  });

  // Reading the screen back: a photo once, or every other frame while filming.
  const shot = document.createElement("canvas"), shotCtx = shot.getContext("2d")!;
  let pixels = new Uint8Array(0), image: ImageData | null = null, filming = false, wants: ((b: Promise<Blob>) => void) | null = null, last = 0;
  function grab() {
    const gl = renderer.getContext(), layer = session.renderState.baseLayer;
    if (!layer) return;
    const w = layer.framebufferWidth, h = layer.framebufferHeight, row = w * 4;
    if (shot.width !== w || shot.height !== h) { shot.width = w; shot.height = h; pixels = new Uint8Array(w * h * 4); image = new ImageData(w, h); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    renderer.resetState();
    for (let y = 0; y < h; y++) image!.data.set(pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    shotCtx.putImageData(image!, 0, 0);
  }

  renderer.setAnimationLoop((time, frame) => {
    if (!frame) return;
    const pose = frame.getViewerPose(ref);
    if (pose) eye.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
    const hit = hits ? frame.getHitTestResults(hits)[0]?.getPose(ref) : undefined;
    reticle.visible = !!hit;
    if (hit) reticle.matrix.fromArray(hit.transform.matrix);
    if (placed) {
      const yaw = Math.atan2(eye.x - spot.position.x, eye.z - spot.position.z), turn = clampTurn(user.turn - wrapAngle(yaw - front) / 0.9), h = ROOM_METRES * user.size;
      logo.rotation.y = shadow.rotation.y = yaw;
      logo.scale.setScalar(h * 2);
      logo.position.y = h * 0.55;
      shadow.scale.set(h * 1.3, 1, h * 0.55);
      if (Math.abs(turn - shown) > 0.004) {
        faceCtx.clearRect(0, 0, face.width, face.height);
        drawCast(faceCtx, cast, turn, face.width / 2, face.height / 2, face.width / 2);
        faceTex.needsUpdate = true;
        shown = turn;
      }
    }
    if (canCapture && pose) {
      const cam = (pose.views[0] as XRView & { camera?: object }).camera, tex = cam ? renderer.xr.getCameraTexture(cam as never) : undefined, layer = session.renderState.baseLayer;
      back.visible = !!tex;
      if (tex && layer) { camUniforms.uCam.value = tex; camUniforms.uSize.value.set(layer.framebufferWidth, layer.framebufferHeight); }
    }
    renderer.render(scene, camera);
    if (canCapture && (wants || (filming && time - last > 40))) {
      last = time;
      grab();
      if (wants) { wants(photoOf(shot)); wants = null; }
    }
  });

  session.addEventListener("end", () => {
    renderer.setAnimationLoop(null);
    hits?.cancel();
    overlay.removeEventListener("beforexrselect", mine);
    scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
    faceTex.dispose(); shadeTex.dispose();
    renderer.dispose();
    on.ended();
  });

  return {
    canCapture,
    set(size, turn) { user.size = size; user.turn = turn; shown = NaN; },
    photo: () => (canCapture ? new Promise<Promise<Blob>>((ok) => { wants = ok; }).then((p) => p) : Promise.reject(new Error("This phone does not share the camera picture with the page in AR. Take a screenshot, or use the camera view."))),
    film(onOff) { filming = onOff && canCapture; return shot; },
    end() { session.end().catch(() => {}); },
  };
}
