import * as THREE from 'three';

// Material finishing after load. The model's vertex colours carry baked occlusion in red,
// and on skin two feature masks: green for pale scar tissue, blue for darker skin (the
// powder burn on the hands' material, stubble on the head's). Alpha-cut surfaces (plume
// vanes, banner fringe) use alpha-to-coverage so their fine edges stay soft and stable.

const OCCLUSION = /* glsl */ `
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  float bakedOcclusion = vColor.r;
  reflectedLight.indirectDiffuse *= bakedOcclusion;
  reflectedLight.directDiffuse *= mix( 1.0, bakedOcclusion, 0.5 );
  reflectedLight.directSpecular *= mix( 1.0, bakedOcclusion, 0.6 );
  #if defined( USE_SHEEN )
    sheenSpecularIndirect *= bakedOcclusion;
  #endif
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float occlusionDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeSpecularOcclusion( occlusionDotNV, bakedOcclusion, material.roughness );
  #endif
#endif
#include <aomap_fragment>
`;

const FEATURES = {
  Hands: /* glsl */ `
    float scar = 1.0 - vColor.g;
    float burn = 1.0 - vColor.b;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.42, 0.36 ), scar * 0.55 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.07, 0.045 ), burn * 0.6 );`,
  Skin: /* glsl */ `
    float stubble = 1.0 - vColor.b;
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.5, 0.5, 0.54 ), stubble );`,
  Brass: /* glsl */ `
    float patina = clamp( ( 0.82 - vColor.r ) * 2.2, 0.0, 1.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.07, 0.075, 0.045 ), patina * 0.55 );`,
};

const ALPHA_CUT = new Set(['Plume', 'Banner', 'HairCard']);

function finish(material, anisotropy) {
  for (const texture of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap]) {
    if (texture) texture.anisotropy = anisotropy;
  }
  if (ALPHA_CUT.has(material.name)) {
    material.transparent = false;
    material.alphaTest = 0.4;
    material.alphaToCoverage = true;
    material.side = THREE.DoubleSide;
    material.shadowSide = THREE.DoubleSide;
  }
  if (!material.vertexColors) return;
  const features = FEATURES[material.name] ?? '';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', () => `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )${features}\n#endif`)
      .replace('#include <aomap_fragment>', () => OCCLUSION);
  };
  material.customProgramCacheKey = () => `yusuf-${material.name}`;
  material.needsUpdate = true;
}

export function prepareMaterials(model, renderer) {
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const seen = new Set();
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      finish(material, anisotropy);
    }
  });
}
