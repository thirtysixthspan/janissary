import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODEL_URL = './yusuf.glb';

export async function loadFigure(scene) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(MODEL_URL);
  const model = gltf.scene;
  model.traverse((node) => {
    if (!node.isMesh) {
      return;
    }
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material) {
      node.material.shadowSide = 2;
    }
  });
  scene.add(model);
  return { model, animations: gltf.animations };
}
