import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Camera, Lightbulb, RotateCcw } from 'lucide-react';
import type { LightingPreset, PaintColor, PaintFinish } from '../types';

interface Sandbox3DProps {
  colors: PaintColor[];
}

type WallKey = 'backWall' | 'leftWall' | 'rightWall' | 'ceiling';

interface WallAppearance {
  colorHex: string;
  colorName: string;
  finish: PaintFinish;
}

const WALL_LABELS: Record<WallKey, string> = {
  backWall: 'Feature Wall',
  leftWall: 'Window Wall',
  rightWall: 'Alcove Wall',
  ceiling: 'Ceiling',
};

const FINISH_PBR: Record<PaintFinish, { roughness: number; clearcoat: number; clearcoatRoughness: number }> = {
  matte: { roughness: 0.92, clearcoat: 0.0, clearcoatRoughness: 0.8 },
  eggshell: { roughness: 0.72, clearcoat: 0.12, clearcoatRoughness: 0.55 },
  satin: { roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.35 },
  'semi-gloss': { roughness: 0.32, clearcoat: 0.65, clearcoatRoughness: 0.2 },
  'high-gloss': { roughness: 0.14, clearcoat: 0.95, clearcoatRoughness: 0.08 },
};

const CAMERA_PRESETS = {
  overview: { label: 'Full Room', pos: new THREE.Vector3(3.4, 2.05, 4.4), target: new THREE.Vector3(0, 1.15, -0.3) },
  feature: { label: 'Feature Wall', pos: new THREE.Vector3(0.15, 1.55, 3.3), target: new THREE.Vector3(0, 1.35, -2.5) },
  corner: { label: 'Corner Angle', pos: new THREE.Vector3(-2.6, 1.7, 3.1), target: new THREE.Vector3(0.8, 1.2, -1.2) },
};

// Procedural wide-plank oak wood floor CanvasTexture
function createOakFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#B8946B';
  ctx.fillRect(0, 0, 512, 512);

  const plankHeight = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankHeight;
    const toneShift = ((row * 37) % 18) - 9;
    ctx.fillStyle = `rgb(${182 + toneShift}, ${144 + toneShift}, ${103 + Math.round(toneShift * 0.7)})`;
    ctx.fillRect(0, y, 512, plankHeight - 1);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(95, 65, 38, 0.14)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 12; g++) {
      const gy = y + 5 + g * 5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((g % 3) - 1) * 2, 340, gy - ((g % 2) - 0.5) * 2, 512, gy);
      ctx.stroke();
    }
    // Plank seam
    ctx.fillStyle = 'rgba(72, 48, 28, 0.28)';
    ctx.fillRect(0, y + plankHeight - 1, 512, 1.5);
    const jointX = ((row * 173 + 90) % 420) + 40;
    ctx.fillRect(jointX, y, 1.5, plankHeight);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.anisotropy = maxAniso;
  return tex;
}

// Procedural subtle architectural plaster bump/roughness map
function createPlasterMicroTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 228 + Math.round((Math.sin(i * 0.13) + Math.cos(i * 0.07)) * 11);
    img.data[i] = n;
    img.data[i + 1] = n;
    img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export const Sandbox3D: React.FC<Sandbox3DProps> = ({ colors }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedWall, setSelectedWall] = useState<WallKey>('backWall');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('daylight');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<'paint' | 'lighting' | 'camera'>('paint');

  const initialWalls = useMemo<Record<WallKey, WallAppearance>>(
    () => ({
      backWall: {
        colorHex: colors[7]?.hex || '#4E6B7C',
        colorName: colors[7]?.name || 'Coastal Slate',
        finish: 'satin',
      },
      leftWall: {
        colorHex: colors[0]?.hex || '#F4F1EA',
        colorName: colors[0]?.name || 'Alabaster Chalk',
        finish: 'matte',
      },
      rightWall: {
        colorHex: colors[1]?.hex || '#E6DFD3',
        colorName: colors[1]?.name || 'Warm Limestone',
        finish: 'eggshell',
      },
      ceiling: {
        colorHex: '#F7F5F0',
        colorName: 'Alabaster Chalk',
        finish: 'matte',
      },
    }),
    [colors],
  );

  const [walls, setWalls] = useState<Record<WallKey, WallAppearance>>(initialWalls);

  // Refs synced for imperative Three.js scene updates without recreating renderer
  const sceneRefs = useRef<{
    wallMaterials: Partial<Record<WallKey, THREE.MeshPhysicalMaterial>>;
    keyLight?: THREE.DirectionalLight;
    hemiLight?: THREE.HemisphereLight;
    lampLight?: THREE.PointLight;
    lampBulbMat?: THREE.MeshStandardMaterial;
    scene?: THREE.Scene;
    renderer?: THREE.WebGLRenderer;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    requestRender?: () => void;
    transitionTo?: (pos: THREE.Vector3, target: THREE.Vector3) => void;
  }>({ wallMaterials: {} });

  const selectedWallRef = useRef<WallKey>(selectedWall);
  selectedWallRef.current = selectedWall;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 620;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAE8E3');
    scene.fog = new THREE.Fog('#EAE8E3', 10, 22);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 40);
    camera.position.copy(CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 8.0;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.minAzimuthAngle = -Math.PI * 0.42;
    controls.maxAzimuthAngle = Math.PI * 0.42;
    controls.update();

    // Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0x9c8873, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.85);
    keyLight.position.set(-4.5, 4.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe5eef8, 0.45);
    fillLight.position.set(4.0, 2.5, 3.5);
    scene.add(fillLight);

    const lampLight = new THREE.PointLight(0xffcc88, 0.35, 7, 2);
    lampLight.position.set(1.75, 1.72, -1.75);
    scene.add(lampLight);

    // Textures & Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const oakTexture = createOakFloorTexture(maxAniso);
    const plasterBump = createPlasterMicroTexture();

    const makeWallMaterial = (spec: WallAppearance) => {
      const pbr = FINISH_PBR[spec.finish];
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(spec.colorHex),
        roughness: pbr.roughness,
        metalness: 0.0,
        clearcoat: pbr.clearcoat,
        clearcoatRoughness: pbr.clearcoatRoughness,
        bumpMap: plasterBump,
        bumpScale: 0.0035,
      });
    };

    const wallMaterials: Record<WallKey, THREE.MeshPhysicalMaterial> = {
      backWall: makeWallMaterial(initialWalls.backWall),
      leftWall: makeWallMaterial(initialWalls.leftWall),
      rightWall: makeWallMaterial(initialWalls.rightWall),
      ceiling: makeWallMaterial(initialWalls.ceiling),
    };

    // Room Shell (6m wide x 3.1m high x 5.2m deep)
    const floorMat = new THREE.MeshStandardMaterial({
      map: oakTexture,
      roughness: 0.48,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.4), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const clickableWalls: THREE.Mesh[] = [];
    const addWallMesh = (
      key: WallKey,
      geo: THREE.BufferGeometry,
      pos: [number, number, number],
      rotY = 0,
      rotX = 0,
    ) => {
      const mesh = new THREE.Mesh(geo, wallMaterials[key]);
      mesh.position.set(...pos);
      mesh.rotation.y = rotY;
      mesh.rotation.x = rotX;
      mesh.receiveShadow = true;
      mesh.userData.wallKey = key;
      mesh.layers.enable(1);
      scene.add(mesh);
      clickableWalls.push(mesh);
      return mesh;
    };

    addWallMesh('backWall', new THREE.PlaneGeometry(6.4, 3.15), [0, 1.575, -2.6], 0);
    addWallMesh('leftWall', new THREE.PlaneGeometry(5.4, 3.15), [-3.2, 1.575, 0.1], Math.PI / 2);
    addWallMesh('rightWall', new THREE.PlaneGeometry(5.4, 3.15), [3.2, 1.575, 0.1], -Math.PI / 2);
    addWallMesh('ceiling', new THREE.PlaneGeometry(6.4, 5.4), [0, 3.15, 0.1], 0, Math.PI / 2);

    // Architectural Baseboards & Molding Trim
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ed, roughness: 0.4, metalness: 0.02 });
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.03), trimMat);
    backTrim.position.set(0, 0.07, -2.585);
    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 5.4), trimMat);
    leftTrim.position.set(-3.185, 0.07, 0.1);
    const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 5.4), trimMat);
    rightTrim.position.set(3.185, 0.07, 0.1);
    scene.add(backTrim, leftTrim, rightTrim);

    // Composite Architectural Window Group on Left Wall
    const windowGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.35, metalness: 0.6 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
    });
    const winBacking = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.95), glassMat);
    winBacking.rotation.y = Math.PI / 2;
    windowGroup.add(winBacking);

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.16), frameMat);
    frameTop.position.set(0, 0.975, 0);
    const frameBottom = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.18), frameMat);
    frameBottom.position.set(0.01, -0.975, 0);
    const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.06), frameMat);
    frameLeft.position.set(0, 0, -1.05);
    const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.06), frameMat);
    frameRight.position.set(0, 0, 1.05);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.95, 0.04), frameMat);
    windowGroup.add(frameTop, frameBottom, frameLeft, frameRight, mullion);
    windowGroup.position.set(-3.16, 1.68, -0.35);
    scene.add(windowGroup);

    // Composite Woven Rug + Modern Linen Sofa Group
    const rugMat = new THREE.MeshStandardMaterial({ color: 0xdad4c8, roughness: 0.96, metalness: 0 });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.02, 2.2), rugMat);
    rug.position.set(-0.2, 0.01, -0.95);
    rug.receiveShadow = true;
    scene.add(rug);

    const sofaGroup = new THREE.Group();
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x5c402d, roughness: 0.42, metalness: 0.04 });
    const linenMat = new THREE.MeshStandardMaterial({ color: 0xe2dcd2, roughness: 0.88, metalness: 0 });
    const accentPillowMat = new THREE.MeshStandardMaterial({ color: 0x3b525c, roughness: 0.85, metalness: 0 });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.92), walnutMat);
    plinth.position.set(0, 0.14, 0);
    plinth.castShadow = true;
    sofaGroup.add(plinth);

    [
      [-1.08, -0.38],
      [1.08, -0.38],
      [-1.08, 0.38],
      [1.08, 0.38],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.1, 10), walnutMat);
      leg.position.set(lx, 0.05, lz);
      leg.castShadow = true;
      sofaGroup.add(leg);
    });

    const seatLeft = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.86), linenMat);
    seatLeft.position.set(-0.54, 0.29, 0.02);
    const seatRight = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.86), linenMat);
    seatRight.position.set(0.54, 0.29, 0.02);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.48, 0.2), linenMat);
    backRest.position.set(0, 0.56, -0.34);
    const armLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.92), linenMat);
    armLeft.position.set(-1.14, 0.39, 0);
    const armRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.92), linenMat);
    armRight.position.set(1.14, 0.39, 0);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.12), accentPillowMat);
    pillow.position.set(-0.78, 0.52, -0.15);
    pillow.rotation.set(-0.18, 0.2, 0.08);
    [seatLeft, seatRight, backRest, armLeft, armRight, pillow].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      sofaGroup.add(m);
    });
    sofaGroup.position.set(-0.25, 0, -1.78);
    scene.add(sofaGroup);

    // Composite Coffee Table + Lathe Ceramic Vase
    const tableGroup = new THREE.Group();
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.04, 28), walnutMat);
    tableTop.position.set(0, 0.38, 0);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.36, 10), walnutMat);
      leg.position.set(Math.cos(ang) * 0.32, 0.18, Math.sin(ang) * 0.32);
      leg.castShadow = true;
      tableGroup.add(leg);
    }
    const vaseProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.06, 0),
      new THREE.Vector2(0.09, 0.08),
      new THREE.Vector2(0.05, 0.2),
      new THREE.Vector2(0.055, 0.24),
    ];
    const vase = new THREE.Mesh(
      new THREE.LatheGeometry(vaseProfile, 18),
      new THREE.MeshStandardMaterial({ color: 0xded8ce, roughness: 0.35 }),
    );
    vase.position.set(0.08, 0.4, -0.05);
    vase.castShadow = true;
    tableGroup.add(vase);
    tableGroup.position.set(-0.2, 0, -0.68);
    scene.add(tableGroup);

    // Composite Framed Artwork on Feature Wall
    const artGroup = new THREE.Group();
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.18, 0.04), walnutMat);
    const artMatte = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.9 });
    const artCanvas = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.08, 0.045), artMatte);
    const artAccent = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0xb86b52, roughness: 0.8 }),
    );
    artAccent.position.set(-0.08, 0.1, 0.025);
    artGroup.add(artFrame, artCanvas, artAccent);
    artGroup.position.set(-0.25, 1.72, -2.57);
    scene.add(artGroup);

    // Composite Standing Brass Floor Lamp
    const lampGroup = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc5a059, roughness: 0.22, metalness: 0.88 });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffb866,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 24), brassMat);
    baseDisc.position.y = 0.015;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 1.65, 12), brassMat);
    stem.position.y = 0.84;
    const shadeProfile = [
      new THREE.Vector2(0.11, 0.22),
      new THREE.Vector2(0.22, 0),
    ];
    const shade = new THREE.Mesh(
      new THREE.LatheGeometry(shadeProfile, 24),
      new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.78, side: THREE.DoubleSide }),
    );
    shade.position.y = 1.64;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), lampBulbMat);
    bulb.position.y = 1.7;
    lampGroup.add(baseDisc, stem, shade, bulb);
    lampGroup.position.set(1.75, 0, -1.75);
    scene.add(lampGroup);

    // Pre-allocated camera transition & render coalescing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;
    const targetCamPos = new THREE.Vector3().copy(camera.position);
    const targetLookAt = new THREE.Vector3().copy(controls.target);
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const delta = Math.min(0.05, clock.getDelta());
        if (transitionActive) {
          const factor = 1 - Math.exp(-7 * delta);
          camera.position.lerp(targetCamPos, factor);
          controls.target.lerp(targetLookAt, factor);
          if (
            camera.position.distanceTo(targetCamPos) < 0.015 &&
            controls.target.distanceTo(targetLookAt) < 0.015
          ) {
            camera.position.copy(targetCamPos);
            controls.target.copy(targetLookAt);
            transitionActive = false;
          }
        }
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || transitionActive) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    // Raycaster click-to-select wall directly inside 3D room
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableWalls, false);
      if (hits.length > 0) {
        const key = hits[0].object.userData.wallKey as WallKey | undefined;
        if (key && key !== selectedWallRef.current) {
          setSelectedWall(key);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 620;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    sceneRefs.current = {
      wallMaterials,
      keyLight,
      hemiLight,
      lampLight,
      lampBulbMat,
      scene,
      renderer,
      camera,
      controls,
      requestRender,
      transitionTo: (pos, target) => {
        targetCamPos.copy(pos);
        targetLookAt.copy(target);
        transitionActive = true;
        clock.getDelta();
        requestRender();
      },
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      oakTexture.dispose();
      plasterBump.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [initialWalls]);

  // Sync wall color & PBR finish changes into 3D materials
  useEffect(() => {
    const { wallMaterials, requestRender } = sceneRefs.current;
    (Object.keys(walls) as WallKey[]).forEach((key) => {
      const mat = wallMaterials[key];
      const spec = walls[key];
      if (!mat || !spec) return;
      const pbr = FINISH_PBR[spec.finish];
      mat.color.set(spec.colorHex);
      mat.roughness = pbr.roughness;
      mat.clearcoat = pbr.clearcoat;
      mat.clearcoatRoughness = pbr.clearcoatRoughness;
    });
    requestRender?.();
  }, [walls]);

  // Sync Daylight / Warm Evening / Cool LED lighting presets
  useEffect(() => {
    const { keyLight, hemiLight, lampLight, lampBulbMat, scene, renderer, requestRender } =
      sceneRefs.current;
    if (!keyLight || !hemiLight || !lampLight || !lampBulbMat || !scene || !renderer) return;

    if (lightingPreset === 'daylight') {
      keyLight.color.set(0xfff7ec);
      keyLight.intensity = 1.9;
      hemiLight.color.set(0xf3f7ff);
      hemiLight.groundColor.set(0x9c8873);
      hemiLight.intensity = 0.85;
      lampLight.intensity = 0.3;
      lampBulbMat.emissiveIntensity = 0.3;
      scene.background = new THREE.Color('#EAE8E3');
      renderer.toneMappingExposure = 1.08;
    } else if (lightingPreset === 'warm-evening') {
      keyLight.color.set(0xffb978);
      keyLight.intensity = 0.55;
      hemiLight.color.set(0xffe1be);
      hemiLight.groundColor.set(0x5b4636);
      hemiLight.intensity = 0.5;
      lampLight.intensity = 2.6;
      lampBulbMat.emissiveIntensity = 1.6;
      scene.background = new THREE.Color('#272320');
      renderer.toneMappingExposure = 1.0;
    } else {
      keyLight.color.set(0xebf4ff);
      keyLight.intensity = 1.45;
      hemiLight.color.set(0xe4f0ff);
      hemiLight.groundColor.set(0x7c8591);
      hemiLight.intensity = 0.95;
      lampLight.intensity = 0.5;
      lampBulbMat.emissiveIntensity = 0.45;
      scene.background = new THREE.Color('#DFE4EA');
      renderer.toneMappingExposure = 1.05;
    }
    requestRender?.();
  }, [lightingPreset]);

  const activeWallSpec = walls[selectedWall];

  const handleCapture3DSnapshot = () => {
    const { renderer, scene, camera } = sceneRefs.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `chromaroom-3d-${lightingPreset}.png`;
    a.click();
  };

  return (
    <div className="relative w-full h-[calc(100vh-64px)] min-h-[600px] bg-[#EAE8E3] overflow-hidden">
      {/* Unobstructed 3D Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 bg-[#F6F6F4] flex items-center justify-center p-6 z-20">
          <div className="bg-white border border-[#E5E5E0] rounded-xl p-6 text-center max-w-sm space-y-2">
            <h2 className="text-base font-semibold text-[#171717]">3D Viewport Paused</h2>
            <p className="text-xs text-[#6B6B65]">
              WebGL rendering context was interrupted. Reload the page or switch back to the 2D Room Studio.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Spec Overlay (Static, non-occluding) */}
      <div className="absolute top-4 left-4 z-10 pointer-events-auto bg-[#171717]/90 text-white px-4 py-2.5 rounded-xl border border-white/10">
        <div className="text-[11px] text-white/70">
          3D Lighting & Finish Sandbox · Click any wall to paint
        </div>
        <div className="text-sm font-semibold mt-0.5 flex items-center gap-2">
          <span
            className="w-3.5 h-3.5 rounded-sm border border-white/30 inline-block"
            style={{ backgroundColor: activeWallSpec.colorHex }}
          />
          <span>
            {WALL_LABELS[selectedWall]}: {activeWallSpec.colorName} ({activeWallSpec.finish})
          </span>
        </div>
      </div>

      {/* Top-Right Snapshot Action */}
      <div className="absolute top-4 right-4 z-10 pointer-events-auto">
        <button
          type="button"
          onClick={handleCapture3DSnapshot}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#171717]/90 text-white rounded-lg border border-white/10 hover:bg-[#171717] transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          Capture 3D View
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="absolute left-1/2 -translate-x-1/2 z-10 w-[min(940px,94vw)] transition-transform duration-200"
        style={{ bottom: dockCollapsed ? '-176px' : '18px' }}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-medium bg-[#171717]/92 text-white rounded-t-lg border border-b-0 border-white/15"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
              </>
            )}
          </button>
        </div>

        <div className="bg-[#171717]/95 text-white border border-white/15 rounded-xl p-3.5 space-y-3 shadow-xl">
          {/* Dock Header Row: Wall Selector + Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(Object.keys(WALL_LABELS) as WallKey[]).map((wk) => (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setSelectedWall(wk)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedWall === wk
                      ? 'bg-white text-[#171717]'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/20"
                    style={{ backgroundColor: walls[wk].colorHex }}
                  />
                  {WALL_LABELS[wk]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-white/10 rounded-lg">
              {[
                { id: 'paint' as const, label: 'Shade & Finish' },
                { id: 'lighting' as const, label: 'Room Lighting' },
                { id: 'camera' as const, label: 'Camera Views' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDockTab(t.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    dockTab === t.id ? 'bg-white text-[#171717]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dock Tab Content */}
          {dockTab === 'paint' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {colors.slice(0, 18).map((c) => {
                  const active = activeWallSpec.colorHex.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() =>
                        setWalls((prev) => ({
                          ...prev,
                          [selectedWall]: {
                            ...prev[selectedWall],
                            colorHex: c.hex,
                            colorName: c.name,
                          },
                        }))
                      }
                      title={`${c.name} (${c.code})`}
                      className={`w-8 h-8 rounded-lg shrink-0 border-2 transition-transform ${
                        active ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-white/70 mr-1">Finish:</span>
                  {(['matte', 'eggshell', 'satin', 'semi-gloss', 'high-gloss'] as PaintFinish[]).map(
                    (f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() =>
                          setWalls((prev) => ({
                            ...prev,
                            [selectedWall]: { ...prev[selectedWall], finish: f },
                          }))
                        }
                        className={`px-2.5 py-1 text-[11px] rounded capitalize whitespace-nowrap ${
                          activeWallSpec.finish === f
                            ? 'bg-white text-[#171717] font-semibold'
                            : 'bg-white/10 text-white/80 hover:bg-white/15'
                        }`}
                      >
                        {f}
                      </button>
                    ),
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setWalls(initialWalls)}
                  className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Room
                </button>
              </div>
            </div>
          )}

          {dockTab === 'lighting' && (
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'daylight' as const, title: 'Natural Daylight', meta: '5500K · Morning sun' },
                { id: 'warm-evening' as const, title: 'Warm Evening', meta: '2700K · Brass floor lamp' },
                { id: 'cool-led' as const, title: 'Cool Studio LED', meta: '4000K · Neutral diffused' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setLightingPreset(preset.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors ${
                    lightingPreset === preset.id
                      ? 'bg-white text-[#171717] border-white'
                      : 'bg-white/10 text-white border-white/10 hover:bg-white/15'
                  }`}
                >
                  <Lightbulb className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">{preset.title}</div>
                    <div
                      className={`text-[11px] ${
                        lightingPreset === preset.id ? 'text-[#52524E]' : 'text-white/70'
                      }`}
                    >
                      {preset.meta}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {dockTab === 'camera' && (
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(CAMERA_PRESETS) as Array<keyof typeof CAMERA_PRESETS>).map((key) => {
                const p = CAMERA_PRESETS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => sceneRefs.current.transitionTo?.(p.pos, p.target)}
                    className="px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
                  >
                    {p.label}
                  </button>
                );
              })}
              <span className="text-[11px] text-white/65 ml-auto">
                Drag to orbit · Scroll to zoom
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
