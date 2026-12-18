import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL_URL = './yusuf.glb';

export function loadModel() {
  return new Promise((resolve, reject) => {
    let failed = false;
    const manager = new LoadingManager();
    const fail = (reason) => {
      if (failed) return;
      failed = true;
      reject(reason instanceof Error ? reason : new Error(`Failed to load ${String(reason)}`));
    };
    manager.onError = (url) => {
      fail(new Error(`Failed to load ${url}`));
    };
    const loader = new GLTFLoader(manager);
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (failed) return;
        resolve(gltf);
      },
      undefined,
      (error) => {
        fail(error);
      },
    );
  });
}
