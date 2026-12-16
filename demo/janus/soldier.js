(function () {
  function showStatus(message) {
    document.querySelector('#janus-status').textContent = message;
  }

  function webglAvailable() {
    try {
      const trialCanvas = document.createElement('canvas');
      return Boolean(trialCanvas.getContext('webgl2') || trialCanvas.getContext('webgl'));
    } catch {
      return false;
    }
  }

  function completeFirstFrame(statusSlot) {
    window.janusFirstFrameRendered = true;
    statusSlot.style.display = 'none';
  }

  function smoothBlend(fraction) {
    return fraction * fraction * (3 - 2 * fraction);
  }

  function cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function normalize3(vector) {
    const size = Math.hypot(vector[0], vector[1], vector[2]) || 1;
    return [vector[0] / size, vector[1] / size, vector[2] / size];
  }

  function frameForTangent(tangentRaw) {
    const tangent = normalize3(tangentRaw);
    const reference = Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const side = normalize3(cross3(reference, tangent));
    const front = normalize3(cross3(tangent, side));
    return [tangent, side, front];
  }

  function interpolatedSection(sections, at) {
    const lastIndex = sections.length - 1;
    const lowerIndex = Math.min(Math.floor(at), lastIndex);
    const upperIndex = Math.min(lowerIndex + 1, lastIndex);
    const fraction = upperIndex === lowerIndex ? 0 : smoothBlend(at - lowerIndex);
    const lower = sections[lowerIndex];
    const upper = sections[upperIndex];
    const mix = (first, second) => first + (second - first) * fraction;
    return {
      radiusA: mix(lower.radiusA, upper.radiusA),
      radiusB: mix(lower.radiusB, upper.radiusB),
      exponent: mix(lower.exponent ?? 2, upper.exponent ?? 2),
      gapHalf: mix(lower.gapHalf ?? 0, upper.gapHalf ?? 0),
    };
  }

  function ringArc(options, gapHalf) {
    const center = options.arcCenter ?? options.gapCenter ?? Math.PI / 2;
    return options.arcHalf === undefined
      ? [center + gapHalf, Math.PI * 2 - gapHalf * 2]
      : [center - options.arcHalf, options.arcHalf * 2];
  }

  function foldRadialScale(options, along, angle) {
    let scale = 1;
    if (options.foldAngle !== undefined) {
      const fold = options.foldAngle;
      const growth = fold.growth ?? 0;
      const envelope = growth === 0 ? 1 : Math.pow(along, growth);
      scale *= 1 + fold.amplitude * Math.sin(angle * fold.waves + (fold.phase ?? 0)) * envelope;
    }
    if (options.foldAlong !== undefined) {
      const fold = options.foldAlong;
      const width = fold.width ?? 0.16;
      const envelope = fold.center === undefined ? 1 : Math.exp(-(((along - fold.center) / width) ** 2));
      scale *= 1 + fold.amplitude * Math.sin(along * fold.waves * Math.PI * 2 + (fold.phase ?? 0)) * envelope;
    }
    return scale;
  }

  function loftGeometry(sections, options = {}) {
    const radialSegments = options.radialSegments ?? 28;
    const subdivisions = options.subdivisions ?? 3;
    const spine = new THREE.CatmullRomCurve3(
      sections.map((section) => new THREE.Vector3(section.center[0], section.center[1], section.center[2])),
      false,
      'centripetal',
    );
    const hasGap = sections.some((section) => (section.gapHalf ?? 0) > 0);
    const closed = options.arcHalf === undefined && !hasGap;
    const columns = radialSegments + 1;
    const ringCount = (sections.length - 1) * subdivisions + 1;
    const positions = [];
    const uvs = [];
    const ringCenters = [];
    const ringTangents = [];
    const ringFrames = [];
    const ringPoint = (along, center, frame, column) => {
      const section = interpolatedSection(sections, along * (sections.length - 1));
      const arc = ringArc(options, section.gapHalf);
      const power = 2 / section.exponent;
      const angleColumn = closed && column === radialSegments ? 0 : column;
      const angle = arc[0] + (angleColumn / radialSegments) * arc[1];
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const shapeA = Math.sign(cosine) * (Math.abs(cosine) ** power);
      const shapeB = Math.sign(sine) * (Math.abs(sine) ** power);
      const radialScale = foldRadialScale(options, along, angle);
      const offsetA = shapeA * section.radiusA * radialScale;
      const offsetB = shapeB * section.radiusB * radialScale;
      return {
        position: [
          center[0] + frame[1][0] * offsetA + frame[2][0] * offsetB,
          center[1] + frame[1][1] * offsetA + frame[2][1] * offsetB,
          center[2] + frame[1][2] * offsetA + frame[2][2] * offsetB,
        ],
        planarU: 0.5 + shapeA / 2,
        planarV: 0.5 + shapeB / 2,
      };
    };
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
      const along = ringIndex / (ringCount - 1);
      const centerPoint = spine.getPoint(along);
      const tangentPoint = spine.getTangent(along);
      const center = [centerPoint.x, centerPoint.y, centerPoint.z];
      const frame = frameForTangent([tangentPoint.x, tangentPoint.y, tangentPoint.z]);
      ringCenters.push(center);
      ringTangents.push(frame[0]);
      ringFrames.push(frame);
      for (let column = 0; column < columns; column += 1) {
        const point = ringPoint(along, center, frame, column);
        positions.push(...point.position);
        uvs.push(column / radialSegments, along);
      }
    }
    const indices = [];
    for (let ringIndex = 0; ringIndex < ringCount - 1; ringIndex += 1) {
      for (let column = 0; column < radialSegments; column += 1) {
        const nextColumn = column + 1;
        const a = ringIndex * columns + column;
        const b = (ringIndex + 1) * columns + column;
        const c = (ringIndex + 1) * columns + nextColumn;
        const d = ringIndex * columns + nextColumn;
        indices.push(a, d, b, b, d, c);
      }
    }
    const capInset = options.capInset ?? 0.02;
    const capSeams = [];
    const addCap = (isEnd) => {
      const along = isEnd ? 1 : 0;
      const ringIndex = isEnd ? ringCount - 1 : 0;
      const center = ringCenters[ringIndex];
      const tangent = ringTangents[ringIndex];
      const frame = ringFrames[ringIndex];
      const centerIndex = positions.length / 3;
      positions.push(center[0] - tangent[0] * capInset, center[1] - tangent[1] * capInset, center[2] - tangent[2] * capInset);
      uvs.push(0.5, 0.5);
      const rimIndex = positions.length / 3;
      for (let column = 0; column < columns; column += 1) {
        const point = ringPoint(along, center, frame, column);
        positions.push(...point.position);
        uvs.push(point.planarU, isEnd ? point.planarV : 1 - point.planarV);
      }
      for (let column = 0; column < radialSegments; column += 1) {
        if (isEnd) {
          indices.push(centerIndex, rimIndex + column + 1, rimIndex + column);
        } else {
          indices.push(centerIndex, rimIndex + column, rimIndex + column + 1);
        }
      }
      if (closed) {
        capSeams.push([rimIndex, rimIndex + radialSegments]);
      }
    };
    if (options.capStart) {
      addCap(false);
    }
    if (options.capEnd) {
      addCap(true);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    if (closed) {
      const normals = geometry.attributes.normal;
      const blendSeamNormals = (first, second) => {
        const nx = normals.getX(first) + normals.getX(second);
        const ny = normals.getY(first) + normals.getY(second);
        const nz = normals.getZ(first) + normals.getZ(second);
        const size = Math.hypot(nx, ny, nz) || 1;
        normals.setXYZ(first, nx / size, ny / size, nz / size);
        normals.setXYZ(second, nx / size, ny / size, nz / size);
      };
      for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        const first = ringIndex * columns;
        blendSeamNormals(first, first + radialSegments);
      }
      for (const [first, second] of capSeams) {
        blendSeamNormals(first, second);
      }
    }
    return geometry;
  }

  function loftMesh(sections, options, material, partName) {
    const mesh = new THREE.Mesh(loftGeometry(sections, options), material);
    mesh.name = partName;
    return mesh;
  }

  function cordMesh(points, radius, material, partName, closed = false, segments = 48) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(point[0], point[1], point[2])),
      closed,
      'centripetal',
    );
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 10, closed), material);
    mesh.name = partName;
    return mesh;
  }

  function ringMesh(center, tangent, radiusA, radiusB, tubeRadius, material, partName) {
    const frame = frameForTangent(tangent);
    const points = [];
    const count = 20;
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const offsetA = Math.cos(angle) * radiusA;
      const offsetB = Math.sin(angle) * radiusB;
      points.push([
        center[0] + frame[1][0] * offsetA + frame[2][0] * offsetB,
        center[1] + frame[1][1] * offsetA + frame[2][1] * offsetB,
        center[2] + frame[1][2] * offsetA + frame[2][2] * offsetB,
      ]);
    }
    return cordMesh(points, tubeRadius, material, partName, true, 64);
  }

  function panelMesh(widthBottom, widthTop, height, depth, material, partName) {
    const halfBottom = widthBottom / 2;
    const halfTop = widthTop / 2;
    const halfHeight = height / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-halfBottom + 0.015, -halfHeight);
    shape.lineTo(halfBottom - 0.015, -halfHeight);
    shape.quadraticCurveTo(halfBottom, -halfHeight, halfBottom - 0.01, -halfHeight + 0.02);
    shape.lineTo(halfTop + 0.01, halfHeight - 0.02);
    shape.quadraticCurveTo(halfTop, halfHeight, halfTop - 0.015, halfHeight);
    shape.lineTo(-halfTop + 0.015, halfHeight);
    shape.quadraticCurveTo(-halfTop, halfHeight, -halfTop - 0.01, halfHeight - 0.02);
    shape.lineTo(-halfBottom + 0.01, -halfHeight + 0.02);
    shape.quadraticCurveTo(-halfBottom, -halfHeight, -halfBottom + 0.015, -halfHeight);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 6,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = partName;
    return mesh;
  }

  function detailMesh(geometry, material, partName, position, rotation, scale) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = partName;
    mesh.position.set(position[0], position[1], position[2]);
    if (rotation !== undefined) {
      mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    }
    if (scale !== undefined) {
      mesh.scale.set(scale[0], scale[1], scale[2]);
    }
    return mesh;
  }

  function segmentMesh(start, end, radius, material, partName) {
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const dz = end[2] - start[2];
    const length = Math.hypot(dx, dy, dz) || 0.001;
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 16), material);
    mesh.name = partName;
    mesh.position.set((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx / length, dy / length, dz / length),
    );
    return mesh;
  }

  const SURFACE_SIZE = 512;
  const PALETTE = {
    crimson: '#7a1622',
    ivoryFelt: '#e8e1d2',
    indigo: '#1d2b4a',
    chestnut: '#4a2c1a',
    brass: '#b8863b',
    walnut: '#5a361d',
    oliveSkin: '#c68b62',
    linen: '#ffffff',
    plume: '#f5efe3',
  };

  const NOISE_SIZE = 64;

  function smoothStep(edge0, edge1, value) {
    const ratio = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
    return ratio * ratio * (3 - 2 * ratio);
  }

  function createNoiseTable(seed) {
    const values = new Float32Array(NOISE_SIZE * NOISE_SIZE);
    let state = (seed * 2_654_435_761) >>> 0;
    for (let index = 0; index < values.length; index += 1) {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      values[index] = state / 4_294_967_295;
    }
    return values;
  }

  function periodicSample(noise, x, y, periodX, periodY, offset) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fractionX = x - x0;
    const fractionY = y - y0;
    const blendX = fractionX * fractionX * (3 - 2 * fractionX);
    const blendY = fractionY * fractionY * (3 - 2 * fractionY);
    const column0 = (x0 + offset) & (periodX - 1);
    const column1 = (x0 + 1 + offset) & (periodX - 1);
    const row0 = ((y0 + offset) & (periodY - 1)) << 6;
    const row1 = ((y0 + 1 + offset) & (periodY - 1)) << 6;
    const top = noise[row0 + column0] * (1 - blendX) + noise[row0 + column1] * blendX;
    const bottom = noise[row1 + column0] * (1 - blendX) + noise[row1 + column1] * blendX;
    return top * (1 - blendY) + bottom * blendY;
  }

  function noisePair(noise, u, v, periodX, periodY) {
    const base = periodicSample(noise, u * periodX, v * periodY, periodX, periodY, 0);
    const detail = periodicSample(noise, u * periodX * 2, v * periodY * 2, periodX * 2, periodY * 2, 19);
    return base * 0.65 + detail * 0.35;
  }

  function woolTwillSample(noise, threads = 64) {
    return (u, v, out) => {
      const warp = Math.sin((u * threads + v * threads * 0.5) * Math.PI * 2);
      const weft = Math.sin((v * threads - u * threads * 0.25) * Math.PI * 2);
      const twill = warp * 0.65 + weft * 0.35;
      const fuzz = noisePair(noise, u, v, 4, 4);
      const fiber = periodicSample(noise, u * 64, v * 64, 64, 64, 11);
      const height = 0.5 + twill * 0.24 + (fuzz - 0.5) * 0.24 + (fiber - 0.5) * 0.12;
      const shadow = 0.64 + height * 0.42;
      out.height = height;
      out.red = shadow;
      out.green = shadow * (0.94 + fuzz * 0.12);
      out.blue = shadow * 0.97;
      out.roughness = 0.9 + (fuzz - 0.5) * 0.16 - (height - 0.5) * 0.08;
    };
  }

  function linenWeaveSample(noise, threads = 72) {
    return (u, v, out) => {
      const warp = Math.sin(u * threads * Math.PI * 2);
      const weft = Math.sin(v * threads * Math.PI * 2);
      const overUnder = warp * weft;
      const slub = noisePair(noise, u, v, 4, 4);
      const fiber = periodicSample(noise, u * 64, v * 64, 64, 64, 5);
      const height = 0.5 + overUnder * 0.2 + (slub - 0.5) * 0.24 + (fiber - 0.5) * 0.14;
      const shade = 0.84 + height * 0.17;
      out.height = height;
      out.red = shade;
      out.green = shade * 0.985;
      out.blue = shade * 0.955;
      out.roughness = 0.82 + (slub - 0.5) * 0.16 + (fiber - 0.5) * 0.06;
    };
  }

  function feltNapSample(noise, direction = 1) {
    return (u, v, out) => {
      const drift = (u + 0.035 * Math.sin(v * Math.PI * 2 * direction) + 1) % 1;
      const clump = noisePair(noise, drift, v, 4, 16);
      const nap = periodicSample(noise, u * 64, v * 64, 64, 64, 9);
      const height = 0.5 + (clump - 0.5) * 0.5 + (nap - 0.5) * 0.24;
      const shade = 0.87 + height * 0.15;
      out.height = height;
      out.red = shade;
      out.green = shade * 0.985;
      out.blue = shade * 0.94;
      out.roughness = 0.9 + (nap - 0.5) * 0.1 + (clump - 0.5) * 0.08;
    };
  }

  function leatherGrainSample(noise) {
    return (u, v, out) => {
      const grainField = noisePair(noise, u, v, 16, 16);
      const crease = Math.abs(grainField - 0.5) * 2.4;
      const pore = periodicSample(noise, u * 64, v * 64, 64, 64, 17);
      const patches = periodicSample(noise, u * 4, v * 4, 4, 4, 31);
      const wear = smoothStep(0.58, 0.86, patches);
      const height = 0.25 + crease * 0.5 + (pore - 0.5) * 0.18;
      const crevice = 0.58 + height * 0.48 + wear * 0.12;
      out.height = height;
      out.red = crevice;
      out.green = crevice * 0.96 + wear * 0.04;
      out.blue = crevice * 0.9 + wear * 0.02;
      out.roughness = 0.76 + (1 - crease) * 0.08 + wear * 0.16 + (pore - 0.5) * 0.08;
    };
  }

  function woodGrainSample(noise) {
    return (u, v, out) => {
      const warp = noisePair(noise, u, v, 4, 8);
      const ring = 0.5 + 0.5 * Math.sin((u * 7 + warp * 0.9 + Math.sin(v * Math.PI * 4) * 0.04) * Math.PI * 2);
      const pores = periodicSample(noise, u * 64, v * 8, 64, 8, 13);
      const varnish = periodicSample(noise, u * 4, v * 4, 4, 4, 29);
      const height = 0.45 + ring * 0.22 + (pores - 0.5) * 0.16 + (varnish - 0.5) * 0.12;
      const shade = 0.66 + ring * 0.28 + (pores - 0.5) * 0.1 + (varnish - 0.5) * 0.1;
      out.height = height;
      out.red = shade * 1.02;
      out.green = shade * 0.98;
      out.blue = shade * 0.9;
      out.roughness = 0.78 + (1 - varnish) * 0.16 + (pores - 0.5) * 0.08;
    };
  }

  function brassPatinaSample(noise) {
    return (u, v, out) => {
      const patina = noisePair(noise, u, v, 4, 4);
      const recess = smoothStep(0.36, 0.64, patina);
      const hammer = periodicSample(noise, u * 16, v * 16, 16, 16, 21);
      const scratch = periodicSample(noise, u * 8, v * 64, 8, 64, 7);
      const height = 0.35 + recess * 0.4 + (hammer - 0.5) * 0.15 + (scratch - 0.5) * 0.1;
      const tarnish = 1 - recess;
      const tone = 0.82 + height * 0.18;
      out.height = height;
      out.red = tone * (1 - tarnish + tarnish * 0.55);
      out.green = tone * (0.98 * (1 - tarnish) + tarnish * 0.6);
      out.blue = tone * (0.9 * (1 - tarnish) + tarnish * 0.48);
      out.roughness = 0.74 + tarnish * 0.24 + (scratch - 0.5) * 0.06;
    };
  }

  function brushedSteelSample(noise) {
    return (u, v, out) => {
      const brush = periodicSample(noise, u * 64, v * 8, 64, 8, 15);
      const fine = periodicSample(noise, u * 64, v * 16, 64, 16, 23);
      const sheen = periodicSample(noise, u * 4, v * 4, 4, 4, 29);
      const line = brush * 0.65 + fine * 0.35;
      const height = 0.4 + line * 0.4 + (sheen - 0.5) * 0.15;
      const shade = 0.8 + line * 0.22 + (sheen - 0.5) * 0.08;
      out.height = height;
      out.red = shade * 0.98;
      out.green = shade;
      out.blue = shade * 1.02;
      out.roughness = 0.76 + (1 - line) * 0.18 + (sheen - 0.5) * 0.08;
    };
  }

  function skinSample(noise) {
    return (u, v, out) => {
      const mottled = noisePair(noise, u, v, 4, 4);
      const pores = periodicSample(noise, u * 64, v * 64, 64, 64, 19);
      const height = 0.5 + (mottled - 0.5) * 0.18 + (pores - 0.5) * 0.22;
      const shade = 0.9 + (mottled - 0.5) * 0.16;
      const warm = 0.94 + (mottled - 0.5) * 0.14;
      out.height = height;
      out.red = shade;
      out.green = shade * warm;
      out.blue = shade * (0.94 + (mottled - 0.5) * 0.06);
      out.roughness = 0.82 + (mottled - 0.5) * 0.16 + (pores - 0.5) * 0.1;
    };
  }

  function hairStrandSample(noise) {
    return (u, v, out) => {
      const strands = periodicSample(noise, u * 64, v * 8, 64, 8, 3);
      const fine = periodicSample(noise, u * 64, v * 16, 64, 16, 11);
      const clump = periodicSample(noise, u * 4, v * 2, 4, 2, 27);
      const height = 0.35 + strands * 0.4 + fine * 0.15 + (clump - 0.5) * 0.15;
      const highlight = Math.min(1, Math.max(0, (strands - 0.45) * 1.8));
      const shade = 0.72 + height * 0.3;
      out.height = height;
      out.red = shade + highlight * 0.18;
      out.green = shade * 0.9 + highlight * 0.12;
      out.blue = shade * 0.78 + highlight * 0.08;
      out.roughness = 0.76 + (1 - strands) * 0.16 + (clump - 0.5) * 0.08;
    };
  }

  function createTextureSet(renderer, options) {
    const size = options.size ?? SURFACE_SIZE;
    const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const noise = createNoiseTable(options.seed);
    const sample = options.createSample(noise);
    const colorCanvas = document.createElement('canvas');
    const roughnessCanvas = document.createElement('canvas');
    const normalCanvas = document.createElement('canvas');
    for (const canvas of [colorCanvas, roughnessCanvas, normalCanvas]) {
      canvas.width = size;
      canvas.height = size;
    }
    const colorContext = colorCanvas.getContext('2d');
    const roughnessContext = roughnessCanvas.getContext('2d');
    const normalContext = normalCanvas.getContext('2d');
    const colorImage = colorContext.createImageData(size, size);
    const roughnessImage = roughnessContext.createImageData(size, size);
    const normalImage = normalContext.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const pixel = { height: 0, red: 1, green: 1, blue: 1, roughness: 0.85 };
    for (let y = 0; y < size; y += 1) {
      const v = (y + 0.5) / size;
      const rowStart = y * size;
      for (let x = 0; x < size; x += 1) {
        const u = (x + 0.5) / size;
        sample(u, v, pixel);
        const pixelIndex = rowStart + x;
        const offset = pixelIndex << 2;
        heights[pixelIndex] = pixel.height;
        colorImage.data[offset] = pixel.red * 255;
        colorImage.data[offset + 1] = pixel.green * 255;
        colorImage.data[offset + 2] = pixel.blue * 255;
        colorImage.data[offset + 3] = 255;
        const roughnessValue = pixel.roughness * 255;
        roughnessImage.data[offset] = roughnessValue;
        roughnessImage.data[offset + 1] = roughnessValue;
        roughnessImage.data[offset + 2] = roughnessValue;
        roughnessImage.data[offset + 3] = 255;
      }
    }
    const normalStrength = options.normalStrength ?? 3;
    const previousColumn = new Uint16Array(size);
    const nextColumn = new Uint16Array(size);
    for (let x = 0; x < size; x += 1) {
      let leftColumn = x - 1;
      if (leftColumn < 0) {
        leftColumn = size - 1;
      }
      let rightColumn = x + 1;
      if (rightColumn >= size) {
        rightColumn = 0;
      }
      previousColumn[x] = leftColumn;
      nextColumn[x] = rightColumn;
    }
    for (let y = 0; y < size; y += 1) {
      let previousY = y - 1;
      if (previousY < 0) {
        previousY = size - 1;
      }
      let nextY = y + 1;
      if (nextY >= size) {
        nextY = 0;
      }
      const previousRow = previousY * size;
      const nextRow = nextY * size;
      const currentRow = y * size;
      for (let x = 0; x < size; x += 1) {
        const left = heights[currentRow + previousColumn[x]];
        const right = heights[currentRow + nextColumn[x]];
        const up = heights[previousRow + x];
        const down = heights[nextRow + x];
        const normalX = (left - right) * normalStrength;
        const normalY = (down - up) * normalStrength;
        const scale = 1 / Math.sqrt(normalX * normalX + normalY * normalY + 1);
        const offset = (currentRow + x) << 2;
        normalImage.data[offset] = (normalX * scale * 0.5 + 0.5) * 255;
        normalImage.data[offset + 1] = (normalY * scale * 0.5 + 0.5) * 255;
        normalImage.data[offset + 2] = (scale * 0.5 + 0.5) * 255;
        normalImage.data[offset + 3] = 255;
      }
    }
    colorContext.putImageData(colorImage, 0, 0);
    roughnessContext.putImageData(roughnessImage, 0, 0);
    normalContext.putImageData(normalImage, 0, 0);
    const wrapTexture = (canvas, color) => {
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(options.repeat[0], options.repeat[1]);
      texture.anisotropy = anisotropy;
      return texture;
    };
    return {
      map: wrapTexture(colorCanvas, true),
      roughnessMap: wrapTexture(roughnessCanvas, false),
      normalMap: wrapTexture(normalCanvas, false),
    };
  }

  function createPbrMaterial(maps, options) {
    const materialOptions = {
      color: options.color,
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(options.normalScale, options.normalScale),
      metalness: options.metalness,
      roughness: options.roughness,
      side: THREE.DoubleSide,
    };
    if (options.sheen !== undefined) {
      materialOptions.sheen = options.sheen;
      materialOptions.sheenRoughness = options.sheenRoughness;
      materialOptions.sheenColor = options.sheenColor;
    }
    if (options.clearcoat !== undefined) {
      materialOptions.clearcoat = options.clearcoat;
      materialOptions.clearcoatRoughness = options.clearcoatRoughness;
    }
    const material = options.physical
      ? new THREE.MeshPhysicalMaterial(materialOptions)
      : new THREE.MeshStandardMaterial(materialOptions);
    material.name = options.name;
    return material;
  }

  function buildFigure(materials) {
    const figure = new THREE.Group();
    figure.name = 'figure';

    const linenGroup = new THREE.Group();
    linenGroup.name = 'linen-undershirt';
    linenGroup.add(
      loftMesh(
        [
          { center: [0, 0.88, 0], radiusA: 0.165, radiusB: 0.115, exponent: 2.6 },
          { center: [0, 1.02, 0], radiusA: 0.155, radiusB: 0.11, exponent: 2.6 },
          { center: [0, 1.15, 0.005], radiusA: 0.175, radiusB: 0.125, exponent: 2.6 },
          { center: [0, 1.3, 0.005], radiusA: 0.185, radiusB: 0.125, exponent: 2.6 },
          { center: [0, 1.42, 0], radiusA: 0.165, radiusB: 0.11, exponent: 2.6 },
          { center: [0, 1.5, 0], radiusA: 0.095, radiusB: 0.085, exponent: 2.4 },
        ],
        { capStart: true, capEnd: true, capInset: 0.025, radialSegments: 36, subdivisions: 3 },
        materials.linen,
        'torso',
      ),
    );
    linenGroup.add(
      loftMesh(
        [
          { center: [0, 1, 0], radiusA: 0.162, radiusB: 0.117, exponent: 2.6 },
          { center: [0, 1.15, 0.005], radiusA: 0.182, radiusB: 0.132, exponent: 2.6 },
          { center: [0, 1.3, 0.005], radiusA: 0.192, radiusB: 0.132, exponent: 2.6 },
          { center: [0, 1.44, 0], radiusA: 0.17, radiusB: 0.116, exponent: 2.6 },
        ],
        { arcCenter: Math.PI / 2, arcHalf: 0.36, radialSegments: 12, subdivisions: 3 },
        materials.linen,
        'linen-placket',
      ),
      loftMesh(
        [
          { center: [0, 1.44, 0], radiusA: 0.11, radiusB: 0.1, exponent: 2.4 },
          { center: [0, 1.495, 0], radiusA: 0.102, radiusB: 0.094, exponent: 2.4 },
          { center: [0, 1.52, 0], radiusA: 0.094, radiusB: 0.087, exponent: 2.4 },
        ],
        { radialSegments: 28, subdivisions: 2 },
        materials.linen,
        'linen-collar',
      ),
    );
    figure.add(linenGroup);

    const kaftanGroup = new THREE.Group();
    kaftanGroup.name = 'kaftan';
    kaftanGroup.add(
      loftMesh(
        [
          { center: [0, 0.98, 0], radiusA: 0.178, radiusB: 0.128, exponent: 2.6, gapHalf: 0.62 },
          { center: [0, 1.12, 0.005], radiusA: 0.195, radiusB: 0.143, exponent: 2.6, gapHalf: 0.58 },
          { center: [0, 1.28, 0.005], radiusA: 0.203, radiusB: 0.143, exponent: 2.6, gapHalf: 0.52 },
          { center: [0, 1.4, 0], radiusA: 0.185, radiusB: 0.128, exponent: 2.6, gapHalf: 0.42 },
          { center: [0, 1.48, 0], radiusA: 0.125, radiusB: 0.11, exponent: 2.4, gapHalf: 0.34 },
        ],
        { radialSegments: 40, subdivisions: 3 },
        materials.wool,
        'kaftan-bodice',
      ),
      loftMesh(
        [
          { center: [0, 1.04, 0], radiusA: 0.185, radiusB: 0.135, exponent: 2.6 },
          { center: [0, 0.92, 0], radiusA: 0.205, radiusB: 0.152, exponent: 2.6 },
          { center: [0, 0.78, 0], radiusA: 0.235, radiusB: 0.172, exponent: 2.6 },
          { center: [0, 0.64, 0], radiusA: 0.265, radiusB: 0.192, exponent: 2.6 },
        ],
        { radialSegments: 44, subdivisions: 4, foldAngle: { amplitude: 0.05, waves: 14, growth: 1 } },
        materials.wool,
        'kaftan-skirt',
      ),
      loftMesh(
        [
          { center: [0, 0.97, 0], radiusA: 0.19, radiusB: 0.138, exponent: 2.6 },
          { center: [0, 1.02, 0], radiusA: 0.192, radiusB: 0.14, exponent: 2.6 },
          { center: [0, 1.07, 0], radiusA: 0.188, radiusB: 0.136, exponent: 2.6 },
        ],
        { radialSegments: 36, subdivisions: 2 },
        materials.wool,
        'waistband',
      ),
    );

    const rightWristPoint = [-0.25, 1.34, 0.145];
    const leftWristPoint = [0.258, 0.95, 0.05];
    kaftanGroup.add(
      loftMesh(
        [
          { center: [-0.185, 1.4, 0.01], radiusA: 0.07, radiusB: 0.068, exponent: 2.2 },
          { center: [-0.255, 1.26, 0.03], radiusA: 0.062, radiusB: 0.06, exponent: 2.2 },
          { center: [-0.28, 1.1, 0.06], radiusA: 0.055, radiusB: 0.054, exponent: 2.2 },
          { center: [-0.272, 1.22, 0.115], radiusA: 0.052, radiusB: 0.051, exponent: 2.2 },
          { center: rightWristPoint, radiusA: 0.048, radiusB: 0.047, exponent: 2.2 },
          { center: [-0.246, 1.365, 0.152], radiusA: 0.058, radiusB: 0.057, exponent: 2.2 },
        ],
        {
          capStart: true,
          capEnd: true,
          capInset: 0.03,
          radialSegments: 24,
          subdivisions: 4,
          foldAlong: { amplitude: 0.1, waves: 3, center: 0.4, width: 0.12 },
        },
        materials.wool,
        'right-sleeve',
      ),
      loftMesh(
        [
          { center: [0.185, 1.4, 0.01], radiusA: 0.07, radiusB: 0.068, exponent: 2.2 },
          { center: [0.245, 1.28, 0.03], radiusA: 0.062, radiusB: 0.06, exponent: 2.2 },
          { center: [0.262, 1.14, 0.04], radiusA: 0.055, radiusB: 0.054, exponent: 2.2 },
          { center: [0.262, 1.02, 0.045], radiusA: 0.052, radiusB: 0.051, exponent: 2.2 },
          { center: leftWristPoint, radiusA: 0.048, radiusB: 0.047, exponent: 2.2 },
          { center: [0.257, 0.925, 0.052], radiusA: 0.058, radiusB: 0.057, exponent: 2.2 },
        ],
        {
          capStart: true,
          capEnd: true,
          capInset: 0.03,
          radialSegments: 24,
          subdivisions: 4,
          foldAlong: { amplitude: 0.1, waves: 3, center: 0.4, width: 0.12 },
        },
        materials.wool,
        'left-sleeve',
      ),
    );
    for (const sideSign of [-1, 1]) {
      const sideName = sideSign < 0 ? 'right' : 'left';
      const lapel = panelMesh(0.055, 0.075, 0.42, 0.014, materials.wool, sideName + '-lapel');
      lapel.position.set(sideSign * 0.098, 1.22, 0.122);
      lapel.rotation.set(-0.06, sideSign * 0.48, sideSign * 0.06);
      kaftanGroup.add(lapel);
      const collarFlap = panelMesh(0.075, 0.095, 0.12, 0.014, materials.wool, sideName + '-collar-flap');
      collarFlap.position.set(sideSign * 0.088, 1.435, 0.098);
      collarFlap.rotation.set(-0.25, sideSign * 0.55, sideSign * -0.12);
      kaftanGroup.add(collarFlap);
      for (let cordIndex = 0; cordIndex < 2; cordIndex += 1) {
        const braidPoints = [];
        for (let step = 0; step <= 10; step += 1) {
          const fraction = step / 10;
          const wave = Math.sin(fraction * Math.PI * 6 + cordIndex * Math.PI) * 0.009;
          braidPoints.push([
            sideSign * (0.065 + fraction * 0.038 + wave),
            1.42 - fraction * 0.38,
            0.132 - fraction * 0.015 + wave * 0.4,
          ]);
        }
        kaftanGroup.add(cordMesh(braidPoints, 0.006, materials.wool, sideName + '-braid-trim-' + cordIndex, false, 64));
      }
      const ventPoints = [
        [sideSign * 0.03, 0.81, -0.186],
        [sideSign * 0.03, 0.72, -0.2],
        [sideSign * 0.03, 0.63, -0.21],
      ];
      kaftanGroup.add(cordMesh(ventPoints, 0.0055, materials.wool, sideName + '-vent-trim', false, 24));
    }
    const backCollar = panelMesh(0.17, 0.15, 0.075, 0.014, materials.wool, 'back-collar');
    backCollar.position.set(0, 1.455, -0.1);
    backCollar.rotation.set(-0.55, 0, 0);
    kaftanGroup.add(backCollar);
    const frogRows = [
      { height: 1.32, halfWidth: 0.105, radiusA: 0.19, radiusB: 0.126 },
      { height: 1.22, halfWidth: 0.108, radiusA: 0.182, radiusB: 0.122 },
      { height: 1.12, halfWidth: 0.108, radiusA: 0.178, radiusB: 0.12 },
    ];
    for (const [rowIndex, row] of frogRows.entries()) {
      const frogPoints = [];
      for (let step = 0; step <= 6; step += 1) {
        const fraction = step / 6;
        const xValue = -row.halfWidth + fraction * row.halfWidth * 2;
        const surfaceZ = row.radiusB * Math.sqrt(Math.max(0.05, 1 - (xValue / row.radiusA) ** 2));
        frogPoints.push([xValue, row.height, surfaceZ + 0.014 + 0.01 * (1 - (xValue / row.halfWidth) ** 2)]);
      }
      kaftanGroup.add(cordMesh(frogPoints, 0.0075, materials.wool, 'frog-closure-' + rowIndex, false, 32));
      const endZ = row.radiusB * Math.sqrt(Math.max(0.05, 1 - (row.halfWidth / row.radiusA) ** 2)) + 0.016;
      for (const sideSign of [-1, 1]) {
        const buttonSide = sideSign < 0 ? 'right' : 'left';
        kaftanGroup.add(
          detailMesh(
            new THREE.SphereGeometry(0.013, 16, 12),
            materials.leather,
            buttonSide + '-frog-button-' + rowIndex,
            [sideSign * row.halfWidth, row.height, endZ],
            undefined,
            [1, 1, 0.65],
          ),
        );
      }
    }
    kaftanGroup.add(
      ringMesh([0.258, 0.945, 0.051], [0, -1, 0.08], 0.062, 0.06, 0.01, materials.wool, 'left-cuff'),
      ringMesh([-0.248, 1.355, 0.149], [0.03, 0.25, 0.07], 0.062, 0.06, 0.01, materials.wool, 'right-cuff'),
      cordMesh(
        [
          [0, 1.44, -0.122],
          [0, 1.32, -0.15],
          [0, 1.18, -0.152],
          [0, 1.04, -0.15],
          [0, 0.92, -0.163],
          [0, 0.78, -0.188],
          [0, 0.66, -0.21],
        ],
        0.006,
        materials.wool,
        'back-seam',
        false,
        64,
      ),
      ringMesh([0, 0.648, 0], [0, 1, 0], 0.278, 0.202, 0.009, materials.wool, 'hem-trim'),
      detailMesh(new THREE.BoxGeometry(0.05, 0.18, 0.01), materials.salvar, 'back-vent', [0, 0.72, -0.192], [0.18, 0, 0]),
    );
    const leftCuffFlap = panelMesh(0.06, 0.07, 0.085, 0.012, materials.wool, 'left-cuff-flap');
    leftCuffFlap.position.set(0.264, 0.955, 0.096);
    leftCuffFlap.rotation.set(-0.08, 0.28, 0);
    kaftanGroup.add(leftCuffFlap);
    const rightCuffFlap = panelMesh(0.06, 0.07, 0.085, 0.012, materials.wool, 'right-cuff-flap');
    rightCuffFlap.position.set(-0.264, 1.27, 0.168);
    rightCuffFlap.rotation.set(0.35, -0.15, 0);
    kaftanGroup.add(rightCuffFlap);
    figure.add(kaftanGroup);

    const salvarGroup = new THREE.Group();
    salvarGroup.name = 'şalvar';
    const bootsGroup = new THREE.Group();
    bootsGroup.name = 'boots';
    for (const sideSign of [-1, 1]) {
      const sideName = sideSign < 0 ? 'right' : 'left';
      const legX = sideSign * 0.1;
      salvarGroup.add(
        loftMesh(
          [
            { center: [legX * 0.82, 0.98, 0], radiusA: 0.1, radiusB: 0.1, exponent: 2.2 },
            { center: [legX * 0.92, 0.78, 0.005], radiusA: 0.105, radiusB: 0.1, exponent: 2.2 },
            { center: [legX * 1.08, 0.54, 0.01], radiusA: 0.085, radiusB: 0.08, exponent: 2.2 },
            { center: [legX * 1.12, 0.47, 0.01], radiusA: 0.068, radiusB: 0.064, exponent: 2.2 },
          ],
          {
            capStart: true,
            capInset: 0.03,
            radialSegments: 28,
            subdivisions: 4,
            foldAlong: { amplitude: 0.09, waves: 4, center: 0.72, width: 0.16 },
          },
          materials.salvar,
          sideName + '-salvar-leg',
        ),
      );
      const bootGroup = new THREE.Group();
      bootGroup.name = sideName + '-boot';
      bootGroup.add(
        loftMesh(
          [
            { center: [legX * 1.15, 0.54, 0.008], radiusA: 0.084, radiusB: 0.08, exponent: 2.3 },
            { center: [legX * 1.18, 0.42, 0.002], radiusA: 0.082, radiusB: 0.076, exponent: 2.3 },
            { center: [legX * 1.2, 0.3, 0], radiusA: 0.072, radiusB: 0.068, exponent: 2.3 },
            { center: [legX * 1.2, 0.18, 0.002], radiusA: 0.064, radiusB: 0.062, exponent: 2.3 },
            { center: [legX * 1.2, 0.1, 0.01], radiusA: 0.062, radiusB: 0.066, exponent: 2.3 },
          ],
          {
            radialSegments: 28,
            subdivisions: 4,
            foldAlong: { amplitude: 0.06, waves: 3, center: 0.78, width: 0.14 },
          },
          materials.leather,
          sideName + '-boot-shaft',
        ),
        loftMesh(
          [
            { center: [legX * 1.2, 0.095, 0.005], radiusA: 0.055, radiusB: 0.062, exponent: 2.2 },
            { center: [legX * 1.2, 0.07, 0.07], radiusA: 0.048, radiusB: 0.064, exponent: 2.2 },
            { center: [legX * 1.2, 0.052, 0.14], radiusA: 0.04, radiusB: 0.06, exponent: 2.2 },
            { center: [legX * 1.2, 0.045, 0.185], radiusA: 0.03, radiusB: 0.048, exponent: 2.2 },
          ],
          { capEnd: true, capInset: 0.02, radialSegments: 24, subdivisions: 3 },
          materials.leather,
          sideName + '-boot-foot',
        ),
      );
      const soleShape = new THREE.Shape();
      soleShape.moveTo(-0.052, -0.078);
      soleShape.lineTo(0.052, -0.078);
      soleShape.quadraticCurveTo(0.068, -0.078, 0.068, -0.03);
      soleShape.lineTo(0.066, 0.07);
      soleShape.quadraticCurveTo(0.064, 0.13, 0.03, 0.165);
      soleShape.quadraticCurveTo(0, 0.185, -0.03, 0.165);
      soleShape.quadraticCurveTo(-0.064, 0.13, -0.066, 0.07);
      soleShape.lineTo(-0.068, -0.03);
      soleShape.quadraticCurveTo(-0.068, -0.078, -0.052, -0.078);
      const soleGeometry = new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 8,
      });
      bootGroup.add(
        detailMesh(soleGeometry, materials.leather, sideName + '-sole', [legX * 1.2, 0.03, 0.012], [Math.PI / 2, 0, 0]),
        detailMesh(
          new THREE.SphereGeometry(0.055, 24, 16),
          materials.leather,
          sideName + '-toe-cap',
          [legX * 1.2, 0.052, 0.138],
          undefined,
          [1.04, 0.58, 1.1],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.06, 24, 16),
          materials.leather,
          sideName + '-heel-counter',
          [legX * 1.2, 0.13, -0.035],
          undefined,
          [1.05, 1.05, 0.55],
        ),
        ringMesh([legX * 1.2, 0.175, 0.002], [0, 1, 0], 0.068, 0.066, 0.007, materials.leather, sideName + '-ankle-crease'),
        ringMesh([legX * 1.2, 0.135, 0.006], [0, 1, 0], 0.066, 0.064, 0.006, materials.leather, sideName + '-ankle-crease-lower'),
        cordMesh(
          [
            [legX * 1.2, 0.5, -0.075],
            [legX * 1.2, 0.34, -0.071],
            [legX * 1.2, 0.2, -0.062],
            [legX * 1.2, 0.11, -0.057],
          ],
          0.005,
          materials.leather,
          sideName + '-boot-back-seam',
          false,
          32,
        ),
        ringMesh([legX * 1.15, 0.495, 0.008], [0, 1, 0], 0.088, 0.084, 0.011, materials.leather, sideName + '-boot-strap'),
        detailMesh(
          new THREE.TorusGeometry(0.024, 0.0055, 10, 24),
          materials.leather,
          sideName + '-buckle',
          [legX * 1.15, 0.495, 0.102],
          undefined,
          [1.3, 0.85, 1],
        ),
      );
      const heelBlock = panelMesh(0.1, 0.104, 0.085, 0.042, materials.leather, sideName + '-heel');
      heelBlock.position.set(legX * 1.2, 0.046, -0.028);
      heelBlock.rotation.set(Math.PI / 2, 0, 0);
      bootGroup.add(heelBlock);
      bootsGroup.add(bootGroup);
    }
    figure.add(salvarGroup);
    figure.add(bootsGroup);

    const headGroup = new THREE.Group();
    headGroup.name = 'head';
    headGroup.add(
      detailMesh(new THREE.CylinderGeometry(0.042, 0.054, 0.18, 28), materials.skin, 'neck', [0, 1.565, 0.005]),
    );
    const headProfile = [
      [0.001, -0.115],
      [0.04, -0.112],
      [0.068, -0.098],
      [0.084, -0.07],
      [0.092, -0.03],
      [0.095, 0.01],
      [0.09, 0.055],
      [0.08, 0.095],
      [0.058, 0.125],
      [0.03, 0.142],
      [0.001, 0.148],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    headGroup.add(
      detailMesh(new THREE.LatheGeometry(headProfile, 56), materials.skin, 'head-base', [0, 1.71, 0.005], undefined, [1, 1, 0.92]),
    );
    for (const sideSign of [-1, 1]) {
      const sideName = sideSign < 0 ? 'right' : 'left';
      headGroup.add(
        detailMesh(
          new THREE.SphereGeometry(0.02, 20, 14),
          materials.skin,
          sideName + '-brow-ridge',
          [sideSign * 0.038, 1.752, 0.08],
          undefined,
          [1.45, 0.55, 0.65],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.028, 24, 18),
          materials.skin,
          sideName + '-cheekbone',
          [sideSign * 0.062, 1.708, 0.062],
          [0, sideSign * -0.5, 0],
          [1.15, 0.85, 0.6],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.027, 20, 14),
          materials.skin,
          sideName + '-jaw',
          [sideSign * 0.062, 1.652, 0.05],
          [0, sideSign * -0.4, 0],
          [1.05, 0.9, 0.75],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.0165, 20, 14),
          materials.sclera,
          sideName + '-eyeball-sclera',
          [sideSign * 0.038, 1.734, 0.08],
          undefined,
          [1.15, 0.85, 0.62],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.0088, 18, 12),
          materials.iris,
          sideName + '-iris',
          [sideSign * 0.038, 1.734, 0.0895],
          undefined,
          [1, 1, 0.55],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.0042, 14, 10),
          materials.pupil,
          sideName + '-pupil',
          [sideSign * 0.038, 1.734, 0.096],
          undefined,
          [1, 1, 0.5],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.019, 20, 14),
          materials.skinShadow,
          sideName + '-eyelid',
          [sideSign * 0.038, 1.747, 0.082],
          undefined,
          [1.25, 0.5, 0.55],
        ),
        cordMesh(
          [
            [sideSign * 0.016, 1.761, 0.087],
            [sideSign * 0.038, 1.769, 0.091],
            [sideSign * 0.06, 1.758, 0.08],
          ],
          0.0042,
          materials.hair,
          sideName + '-eyebrow',
          false,
          24,
        ),
        detailMesh(
          new THREE.SphereGeometry(0.027, 20, 16),
          materials.skin,
          sideName + '-ear',
          [sideSign * 0.094, 1.702, 0.004],
          undefined,
          [0.42, 1.1, 0.72],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.016, 16, 12),
          materials.skinShadow,
          sideName + '-ear-inner',
          [sideSign * 0.104, 1.704, 0.006],
          undefined,
          [0.3, 0.75, 0.5],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.02, 16, 12),
          materials.hair,
          sideName + '-hair-sideburn',
          [sideSign * 0.096, 1.738, 0.038],
          undefined,
          [0.5, 1.2, 0.8],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.008, 14, 10),
          materials.skin,
          sideName + '-nose-wing',
          [sideSign * 0.013, 1.67, 0.098],
          undefined,
          [1, 0.8, 0.8],
        ),
        detailMesh(
          new THREE.SphereGeometry(0.006, 12, 10),
          materials.pupil,
          sideName + '-nostril',
          [sideSign * 0.0095, 1.662, 0.106],
          undefined,
          [1, 0.7, 0.5],
        ),
      );
    }
    headGroup.add(
      detailMesh(
        new THREE.SphereGeometry(0.028, 20, 14),
        materials.skin,
        'chin',
        [0, 1.612, 0.052],
        undefined,
        [1.25, 0.75, 0.8],
      ),
      segmentMesh([0, 1.748, 0.086], [0, 1.686, 0.101], 0.0115, materials.skin, 'nose-bridge'),
      detailMesh(
        new THREE.SphereGeometry(0.015, 18, 14),
        materials.skin,
        'nose-tip',
        [0, 1.677, 0.098],
        undefined,
        [1.15, 0.85, 0.95],
      ),
      detailMesh(
        new THREE.SphereGeometry(0.105, 48, 32, 2.45, 4.4, 0, 1.95),
        materials.hair,
        'hair',
        [0, 1.752, 0.002],
        undefined,
        [1.02, 1.07, 0.96],
      ),
      detailMesh(
        new THREE.SphereGeometry(0.06, 24, 18),
        materials.hair,
        'hair-nape',
        [0, 1.688, -0.058],
        undefined,
        [1.3, 0.92, 0.55],
      ),
      cordMesh(
        [
          [-0.034, 1.662, 0.09],
          [-0.015, 1.656, 0.097],
          [0, 1.655, 0.099],
          [0.015, 1.656, 0.097],
          [0.034, 1.662, 0.09],
        ],
        0.0075,
        materials.hair,
        'mustache-base',
        false,
        32,
      ),
      cordMesh(
        [
          [-0.018, 1.642, 0.092],
          [0, 1.639, 0.096],
          [0.018, 1.642, 0.092],
        ],
        0.0038,
        materials.lips,
        'lips',
        false,
        24,
      ),
    );
    const mustacheLocks = [
      {
        points: [
          [0.004, 1.66, 0.098],
          [0.016, 1.652, 0.101],
          [0.024, 1.64, 0.096],
        ],
        radius: 0.0068,
      },
      {
        points: [
          [0.02, 1.658, 0.096],
          [0.032, 1.648, 0.098],
          [0.04, 1.632, 0.09],
        ],
        radius: 0.006,
      },
      {
        points: [
          [0.034, 1.654, 0.088],
          [0.045, 1.644, 0.09],
          [0.052, 1.628, 0.08],
        ],
        radius: 0.0052,
      },
    ];
    for (const sideSign of [-1, 1]) {
      const sideName = sideSign < 0 ? 'right' : 'left';
      for (const [lockIndex, lock] of mustacheLocks.entries()) {
        const points = lock.points.map(([xValue, yValue, zValue]) => [sideSign * xValue, yValue, zValue]);
        headGroup.add(cordMesh(points, lock.radius, materials.hair, sideName + '-mustache-lock-' + lockIndex, false, 24));
        const tip = points.at(-1);
        headGroup.add(
          detailMesh(
            new THREE.SphereGeometry(lock.radius, 12, 10),
            materials.hair,
            sideName + '-mustache-lock-tip-' + lockIndex,
            tip,
          ),
        );
      }
    }
    figure.add(headGroup);

    const headwearGroup = new THREE.Group();
    headwearGroup.name = 'headwear';
    const borkGroup = new THREE.Group();
    borkGroup.name = 'börk';
    const borkProfile = [
      [0.001, 0.36],
      [0.048, 0.358],
      [0.08, 0.342],
      [0.096, 0.315],
      [0.103, 0.27],
      [0.107, 0.21],
      [0.11, 0.145],
      [0.113, 0.09],
      [0.119, 0.045],
      [0.123, 0.02],
      [0.111, 0.005],
      [0.103, 0.01],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    borkGroup.add(
      detailMesh(new THREE.LatheGeometry(borkProfile, 64), materials.felt, 'bork-crown', [0, 1.78, 0.002], undefined, [1, 1, 0.92]),
      ringMesh([0, 1.798, 0.002], [0, 1, 0], 0.121, 0.111, 0.0095, materials.felt, 'bork-brim-edge'),
      ringMesh([0, 2.105, 0.002], [0, 1, 0], 0.099, 0.091, 0.015, materials.felt, 'bork-crown-roll'),
      ringMesh([0, 1.88, 0.002], [0, 1, 0], 0.114, 0.105, 0.004, materials.felt, 'bork-fold-ring-0'),
      ringMesh([0, 2.01, 0.002], [0, 1, 0], 0.109, 0.1, 0.004, materials.felt, 'bork-fold-ring-1'),
    );
    const borkSeamAngles = [0.35, 1.15, 1.95, 2.75, 3.55, 4.35, 5.15, 5.95];
    const borkSeamProfile = [
      [0.124, 0.02],
      [0.12, 0.045],
      [0.114, 0.09],
      [0.111, 0.145],
      [0.108, 0.21],
      [0.104, 0.27],
      [0.097, 0.315],
      [0.081, 0.342],
    ];
    for (const [seamIndex, seamAngle] of borkSeamAngles.entries()) {
      const seamPoints = borkSeamProfile.map(([radius, height]) => [
        Math.cos(seamAngle) * radius,
        1.78 + height,
        0.002 + Math.sin(seamAngle) * radius * 0.92,
      ]);
      borkGroup.add(cordMesh(seamPoints, 0.0032, materials.felt, 'bork-panel-seam-' + seamIndex, false, 48));
    }
    headwearGroup.add(borkGroup);

    const kasiklikGroup = new THREE.Group();
    kasiklikGroup.name = 'kaşıklık';
    kasiklikGroup.position.set(0, 1.96, 0.11);
    kasiklikGroup.rotation.set(0.3, 0, 0);
    const kasiklikProfile = [
      [0.001, -0.055],
      [0.026, -0.05],
      [0.034, -0.02],
      [0.036, 0.02],
      [0.03, 0.055],
      [0.018, 0.075],
      [0.001, 0.082],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    kasiklikGroup.add(
      detailMesh(new THREE.LatheGeometry(kasiklikProfile, 40), materials.brass, 'kasiklik-body', [0, 0, 0]),
      detailMesh(new THREE.TorusGeometry(0.035, 0.0055, 10, 36), materials.brass, 'kasiklik-collar-0', [0, -0.028, 0], [Math.PI / 2, 0, 0]),
      detailMesh(new THREE.TorusGeometry(0.037, 0.006, 10, 36), materials.brass, 'kasiklik-collar-1', [0, 0.005, 0], [Math.PI / 2, 0, 0]),
      detailMesh(new THREE.TorusGeometry(0.033, 0.005, 10, 36), materials.brass, 'kasiklik-collar-2', [0, 0.045, 0], [Math.PI / 2, 0, 0]),
      detailMesh(new THREE.SphereGeometry(0.014, 18, 12), materials.brass, 'kasiklik-finial', [0.032, 0.075, 0], undefined, [1, 1.25, 1]),
      segmentMesh([0.032, 0.085, 0], [0.04, 0.115, 0], 0.0045, materials.brass, 'kasiklik-finial-spike'),
      detailMesh(new THREE.SphereGeometry(0.01, 16, 12), materials.brass, 'kasiklik-base-scroll-right', [-0.033, -0.04, 0.004]),
      detailMesh(new THREE.SphereGeometry(0.01, 16, 12), materials.brass, 'kasiklik-base-scroll-left', [0.033, -0.04, 0.004]),
    );
    headwearGroup.add(kasiklikGroup);
    const kasiklikPlaque = panelMesh(0.045, 0.03, 0.2, 0.008, materials.brass, 'kasiklik-front-plaque');
    kasiklikPlaque.position.set(0, 1.91, 0.107);
    kasiklikPlaque.rotation.set(-0.12, 0, 0);
    headwearGroup.add(kasiklikPlaque);
    for (const [studIndex, studPosition] of [[0, 1.86, 0.12], [0, 1.93, 0.115], [0, 2, 0.11]].entries()) {
      headwearGroup.add(
        detailMesh(new THREE.SphereGeometry(0.008, 14, 10), materials.brass, 'kasiklik-plaque-stud-' + studIndex, studPosition, undefined, [1, 1, 0.6]),
      );
    }

    const plumeGroup = new THREE.Group();
    plumeGroup.name = 'plume';
    plumeGroup.position.set(0, 2.03, 0.125);
    plumeGroup.rotation.set(-0.18, 0, 0.06);
    const plumeBaseProfile = [
      [0.001, -0.01],
      [0.02, -0.005],
      [0.026, 0.015],
      [0.02, 0.035],
      [0.008, 0.045],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    plumeGroup.add(
      detailMesh(new THREE.LatheGeometry(plumeBaseProfile, 32), materials.brass, 'plume-base', [0, 0, 0]),
      cordMesh(
        [
          [0, 0, 0],
          [0.004, 0.09, -0.004],
          [0.002, 0.18, -0.012],
          [-0.004, 0.27, -0.028],
          [-0.01, 0.34, -0.05],
        ],
        0.0055,
        materials.plume,
        'plume-quill',
        false,
        48,
      ),
    );
    const plumeVaneData = [
      { height: 0.1, length: 0.085, angle: 0.85 },
      { height: 0.15, length: 0.11, angle: 0.72 },
      { height: 0.2, length: 0.125, angle: 0.6 },
      { height: 0.25, length: 0.115, angle: 0.48 },
      { height: 0.29, length: 0.095, angle: 0.36 },
    ];
    for (const layer of [[0.007, 'front'], [-0.007, 'back']]) {
      for (const sideSign of [-1, 1]) {
        const sideName = sideSign < 0 ? 'right' : 'left';
        for (const [vaneIndex, vane] of plumeVaneData.entries()) {
          const featherVane = panelMesh(0.03, 0.003, vane.length, 0.002, materials.plume, 'plume-vane-' + layer[1] + '-' + sideName + '-' + vaneIndex);
          featherVane.position.set(
            sideSign * Math.sin(vane.angle) * vane.length * 0.42,
            vane.height + Math.cos(vane.angle) * vane.length * 0.42,
            -vane.height * 0.14 + layer[0],
          );
          featherVane.rotation.set(0, 0, -sideSign * vane.angle);
          plumeGroup.add(featherVane);
        }
      }
    }
    for (const layer of [[0.007, 'front'], [-0.007, 'back']]) {
      const tipVane = panelMesh(0.026, 0.003, 0.1, 0.002, materials.plume, 'plume-vane-tip-' + layer[1]);
      tipVane.position.set(-0.008, 0.335, -0.045 + layer[0]);
      tipVane.rotation.set(0, 0, 0.15);
      plumeGroup.add(tipVane);
    }
    headwearGroup.add(plumeGroup);
    figure.add(headwearGroup);

    const sashGroup = new THREE.Group();
    sashGroup.name = 'sash';
    sashGroup.add(
      ringMesh([0, 0.975, 0], [0, 1, 0], 0.202, 0.15, 0.021, materials.leather, 'sash-wrap-0'),
      ringMesh([0, 1.017, 0], [0, 1, 0], 0.208, 0.155, 0.022, materials.leather, 'sash-wrap-1'),
      ringMesh([0, 1.059, 0], [0, 1, 0], 0.204, 0.151, 0.021, materials.leather, 'sash-wrap-2'),
    );
    const sashRollProfile = [
      [0.196, -0.009],
      [0.206, -0.004],
      [0.208, 0.004],
      [0.2, 0.01],
      [0.194, 0.012],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    sashGroup.add(
      detailMesh(new THREE.LatheGeometry(sashRollProfile, 48), materials.leather, 'sash-roll', [0, 1.082, 0], undefined, [1, 1, 0.735]),
    );
    const sashBackTrimPoints = [];
    for (let step = 0; step <= 8; step += 1) {
      const angle = Math.PI * 1.5 + (step / 8 - 0.5) * (Math.PI * 2 / 3);
      sashBackTrimPoints.push([Math.cos(angle) * 0.228, 1.017, Math.sin(angle) * 0.175]);
    }
    sashGroup.add(cordMesh(sashBackTrimPoints, 0.0045, materials.brass, 'sash-wrap-back-trim', false, 48));
    sashGroup.add(
      detailMesh(new THREE.SphereGeometry(0.032, 20, 14), materials.leather, 'sash-knot', [0.198, 1.025, 0.095], undefined, [1.15, 0.8, 0.85]),
      detailMesh(new THREE.TorusGeometry(0.03, 0.009, 10, 28), materials.leather, 'sash-knot-loop-front', [0.222, 1.005, 0.125], [0.25, -0.45, 0.35]),
      detailMesh(new THREE.TorusGeometry(0.024, 0.008, 10, 28), materials.leather, 'sash-knot-loop-lower', [0.21, 0.975, 0.13], [0.5, -0.3, -0.2]),
    );
    const sashTail = panelMesh(0.06, 0.045, 0.26, 0.01, materials.leather, 'sash-tail');
    sashTail.position.set(0.215, 0.86, 0.105);
    sashTail.rotation.set(-0.08, -0.35, -0.12);
    sashGroup.add(
      sashTail,
      cordMesh(
        [
          [0.245, 0.98, 0.115],
          [0.255, 0.86, 0.12],
          [0.25, 0.74, 0.11],
        ],
        0.004,
        materials.brass,
        'sash-tail-edge',
        false,
        32,
      ),
      detailMesh(new THREE.CylinderGeometry(0.013, 0.017, 0.03, 16), materials.leather, 'sash-tassel-head', [0.232, 0.712, 0.108]),
    );
    for (let strandIndex = 0; strandIndex < 5; strandIndex += 1) {
      const offset = -0.012 + strandIndex * 0.006;
      sashGroup.add(
        cordMesh(
          [
            [0.232 + offset, 0.7, 0.108],
            [0.232 + offset * 1.5, 0.655, 0.112],
            [0.232 + offset * 1.9, 0.615, 0.108],
          ],
          0.0028,
          materials.leather,
          'sash-tassel-strand-' + strandIndex,
          false,
          16,
        ),
      );
    }
    figure.add(sashGroup);

    const yataganGroup = new THREE.Group();
    yataganGroup.name = 'yatağan';
    const scabbardShape = new THREE.Shape();
    scabbardShape.moveTo(-0.006, 0);
    scabbardShape.quadraticCurveTo(0.016, 0.06, 0.02, 0.18);
    scabbardShape.quadraticCurveTo(0.024, 0.32, 0.022, 0.46);
    scabbardShape.quadraticCurveTo(0, 0.475, -0.022, 0.46);
    scabbardShape.quadraticCurveTo(-0.024, 0.32, -0.02, 0.18);
    scabbardShape.quadraticCurveTo(-0.016, 0.06, -0.006, 0);
    const scabbardGeometry = new THREE.ExtrudeGeometry(scabbardShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0035,
      bevelSegments: 2,
      curveSegments: 10,
    });
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.02, 0.44);
    bladeShape.quadraticCurveTo(-0.019, 0.5, -0.01, 0.525);
    bladeShape.quadraticCurveTo(0.004, 0.545, 0.016, 0.53);
    bladeShape.quadraticCurveTo(0.022, 0.49, 0.02, 0.44);
    bladeShape.quadraticCurveTo(0, 0.432, -0.02, 0.44);
    const bladeGeometry = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
      curveSegments: 8,
    });
    const yataganTilt = [0.2, 0, 0.22];
    yataganGroup.add(
      detailMesh(scabbardGeometry, materials.leather, 'yatagan-scabbard', [0.345, 0.565, 0.015], yataganTilt),
      detailMesh(bladeGeometry, materials.steel, 'yatagan-blade', [0.345, 0.565, 0.019], yataganTilt),
      detailMesh(new THREE.BoxGeometry(0.075, 0.016, 0.034), materials.brass, 'yatagan-guard', [0.228, 1.091, 0.131], yataganTilt),
      segmentMesh([0.226, 1.102, 0.123], [0.209, 1.18, 0.138], 0.015, materials.leather, 'yatagan-grip'),
      detailMesh(new THREE.SphereGeometry(0.011, 16, 12), materials.brass, 'yatagan-pommel', [0.207, 1.193, 0.14]),
      detailMesh(new THREE.SphereGeometry(0.0125, 16, 12), materials.brass, 'yatagan-pommel-ear-outer', [0.227, 1.194, 0.14], undefined, [1, 1.25, 0.85]),
      detailMesh(new THREE.SphereGeometry(0.0125, 16, 12), materials.brass, 'yatagan-pommel-ear-inner', [0.187, 1.185, 0.14], undefined, [1, 1.25, 0.85]),
    );
    for (const [ribIndex, ribPosition] of [[0.221, 1.126, 0.128], [0.216, 1.151, 0.132], [0.21, 1.175, 0.137]].entries()) {
      yataganGroup.add(
        ringMesh(ribPosition, [-0.214, 0.968, 0.194], 0.0165, 0.0165, 0.0032, materials.leather, 'yatagan-grip-rib-' + ribIndex),
      );
    }
    const yataganBandData = [
      ['throat', [0.252, 0.986, 0.124], [0.251, 0.992, 0.096]],
      ['mid', [0.295, 0.792, 0.086], [0.294, 0.798, 0.058]],
      ['chape', [0.333, 0.618, 0.051], [0.332, 0.624, 0.023]],
    ];
    for (const [bandName, frontPosition, backPosition] of yataganBandData) {
      yataganGroup.add(
        detailMesh(new THREE.BoxGeometry(0.05, 0.03, 0.004), materials.brass, 'yatagan-' + bandName + '-band-front', frontPosition, yataganTilt),
        detailMesh(new THREE.BoxGeometry(0.05, 0.03, 0.004), materials.brass, 'yatagan-' + bandName + '-band-back', backPosition, yataganTilt),
      );
    }
    yataganGroup.add(
      cordMesh(
        [
          [0.252, 0.99, 0.125],
          [0.235, 1.04, 0.135],
          [0.215, 1.075, 0.13],
        ],
        0.0055,
        materials.leather,
        'yatagan-suspension-strap-front',
        false,
        24,
      ),
      cordMesh(
        [
          [0.251, 0.995, 0.096],
          [0.23, 1.045, 0.1],
          [0.205, 1.08, 0.09],
        ],
        0.0055,
        materials.leather,
        'yatagan-suspension-strap-back',
        false,
        24,
      ),
      detailMesh(new THREE.TorusGeometry(0.011, 0.0035, 8, 20), materials.brass, 'yatagan-strap-ring-front', [0.252, 1.005, 0.128], [0.3, 0, 0.2]),
      detailMesh(new THREE.TorusGeometry(0.011, 0.0035, 8, 20), materials.brass, 'yatagan-strap-ring-back', [0.251, 1, 0.093], [0.3, 0, 0.2]),
    );
    figure.add(yataganGroup);

    const matchlockGroup = new THREE.Group();
    matchlockGroup.name = 'matchlock';
    const stockShape = new THREE.Shape();
    stockShape.moveTo(-0.048, 0.99);
    stockShape.quadraticCurveTo(-0.052, 0.95, -0.03, 0.93);
    stockShape.quadraticCurveTo(0.002, 0.915, 0.012, 0.96);
    stockShape.quadraticCurveTo(0.02, 1.08, 0.021, 1.24);
    stockShape.quadraticCurveTo(0.022, 1.42, 0.021, 1.6);
    stockShape.quadraticCurveTo(0.02, 1.7, 0.014, 1.765);
    stockShape.quadraticCurveTo(0.002, 1.775, -0.008, 1.72);
    stockShape.quadraticCurveTo(-0.014, 1.6, -0.017, 1.48);
    stockShape.quadraticCurveTo(-0.024, 1.3, -0.034, 1.14);
    stockShape.quadraticCurveTo(-0.044, 1.04, -0.048, 0.99);
    const stockGeometry = new THREE.ExtrudeGeometry(stockShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 10,
    });
    matchlockGroup.add(
      detailMesh(stockGeometry, materials.wood, 'matchlock-stock', [-0.202, 0, 0.255], [0, -Math.PI / 2, 0]),
      cordMesh(
        [
          [-0.22, 1.52, 0.28],
          [-0.22, 1.74, 0.28],
          [-0.22, 1.96, 0.28],
        ],
        0.0155,
        materials.steel,
        'matchlock-barrel',
        false,
        32,
      ),
      cordMesh(
        [
          [-0.22, 1.58, 0.297],
          [-0.22, 1.68, 0.297],
          [-0.22, 1.78, 0.297],
        ],
        0.0042,
        materials.wood,
        'matchlock-ramrod',
        false,
        32,
      ),
    );
    const muzzleProfile = [
      [0.0155, 0],
      [0.017, 0.03],
      [0.021, 0.06],
      [0.027, 0.085],
      [0.028, 0.1],
      [0.024, 0.105],
      [0.017, 0.1],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    matchlockGroup.add(
      detailMesh(new THREE.LatheGeometry(muzzleProfile, 36), materials.steel, 'matchlock-muzzle', [-0.22, 1.94, 0.28]),
      detailMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 24), materials.hair, 'matchlock-bore', [-0.22, 2.042, 0.28]),
      ringMesh([-0.22, 1.735, 0.269], [0, 1, 0], 0.022, 0.027, 0.0045, materials.brass, 'matchlock-fore-end-cap'),
      detailMesh(new THREE.BoxGeometry(0.014, 0.11, 0.018), materials.steel, 'matchlock-barrel-tang', [-0.22, 1.51, 0.235], [0.03, 0, 0]),
      detailMesh(new THREE.BoxGeometry(0.007, 0.15, 0.048), materials.steel, 'matchlock-lock-plate', [-0.244, 1.45, 0.258]),
      detailMesh(new THREE.BoxGeometry(0.007, 0.15, 0.048), materials.steel, 'matchlock-lock-plate-reverse', [-0.199, 1.45, 0.258]),
      detailMesh(new THREE.BoxGeometry(0.04, 0.06, 0.006), materials.brass, 'matchlock-butt-plate', [-0.22, 0.955, 0.208], [0.4, 0, 0]),
    );
    for (const [bandIndex, bandHeight] of [1.63, 1.8, 1.93].entries()) {
      matchlockGroup.add(
        ringMesh([-0.22, bandHeight, 0.28], [0, 1, 0], 0.0185, 0.0185, 0.0045, materials.brass, 'matchlock-barrel-band-' + bandIndex),
      );
    }
    for (const [pinIndex, pinHeight] of [1.6, 1.7].entries()) {
      matchlockGroup.add(
        detailMesh(new THREE.SphereGeometry(0.006, 12, 10), materials.brass, 'matchlock-stock-pin-outer-' + pinIndex, [-0.245, pinHeight, 0.28]),
        detailMesh(new THREE.SphereGeometry(0.006, 12, 10), materials.brass, 'matchlock-stock-pin-inner-' + pinIndex, [-0.197, pinHeight, 0.28]),
      );
    }
    matchlockGroup.add(
      cordMesh(
        [
          [-0.247, 1.46, 0.262],
          [-0.257, 1.53, 0.274],
          [-0.254, 1.6, 0.266],
          [-0.242, 1.635, 0.256],
        ],
        0.0058,
        materials.brass,
        'matchlock-serpentine',
        false,
        32,
      ),
      cordMesh(
        [
          [-0.196, 1.46, 0.262],
          [-0.186, 1.53, 0.274],
          [-0.189, 1.6, 0.266],
          [-0.201, 1.635, 0.256],
        ],
        0.005,
        materials.brass,
        'matchlock-serpentine-reverse',
        false,
        32,
      ),
      cordMesh(
        [
          [-0.242, 1.635, 0.256],
          [-0.26, 1.58, 0.27],
          [-0.262, 1.5, 0.282],
          [-0.252, 1.44, 0.278],
        ],
        0.0032,
        materials.leather,
        'matchlock-slow-match-cord',
        false,
        32,
      ),
      cordMesh(
        [
          [-0.201, 1.635, 0.256],
          [-0.19, 1.59, 0.27],
          [-0.192, 1.54, 0.276],
        ],
        0.003,
        materials.leather,
        'matchlock-slow-match-cord-reverse',
        false,
        24,
      ),
      detailMesh(new THREE.SphereGeometry(0.007, 12, 10), materials.leather, 'matchlock-slow-match-tip', [-0.252, 1.44, 0.278]),
      cordMesh(
        [
          [-0.22, 1.335, 0.232],
          [-0.22, 1.295, 0.21],
          [-0.22, 1.27, 0.205],
          [-0.22, 1.26, 0.23],
        ],
        0.0042,
        materials.brass,
        'matchlock-trigger-guard',
        false,
        32,
      ),
      segmentMesh([-0.22, 1.32, 0.232], [-0.22, 1.29, 0.216], 0.0048, materials.steel, 'matchlock-trigger'),
    );
    figure.add(matchlockGroup);

    const rightWrist = new THREE.Group();
    rightWrist.name = 'right-wrist';
    rightWrist.position.set(rightWristPoint[0], rightWristPoint[1], rightWristPoint[2]);
    figure.add(rightWrist);
    const leftWrist = new THREE.Group();
    leftWrist.name = 'left-wrist';
    leftWrist.position.set(leftWristPoint[0], leftWristPoint[1], leftWristPoint[2]);
    figure.add(leftWrist);

    function addFinger(parent, sideName, fingerName, points, radius) {
      const radii = [radius, radius * 0.88, radius * 0.72];
      for (let segmentIndex = 0; segmentIndex < 3; segmentIndex += 1) {
        parent.add(
          segmentMesh(
            points[segmentIndex],
            points[segmentIndex + 1],
            radii[segmentIndex],
            materials.skin,
            sideName + '-' + fingerName + '-finger-' + segmentIndex,
          ),
        );
      }
    }

    const rightHand = new THREE.Group();
    rightHand.name = 'right-hand';
    rightHand.add(
      detailMesh(
        new THREE.SphereGeometry(0.052, 24, 18),
        materials.skin,
        'right-palm',
        [0, 0.055, 0.045],
        undefined,
        [0.48, 1.08, 1.05],
      ),
    );
    const rightFingerData = [
      { name: 'index', baseY: 0.092, scale: 1, radius: 0.0095 },
      { name: 'middle', baseY: 0.068, scale: 1.08, radius: 0.0105 },
      { name: 'ring', baseY: 0.044, scale: 1, radius: 0.0095 },
      { name: 'pinky', baseY: 0.02, scale: 0.82, radius: 0.008 },
    ];
    for (const finger of rightFingerData) {
      addFinger(
        rightHand,
        'right',
        finger.name,
        [
          [-0.006, finger.baseY, 0.09],
          [-0.006, finger.baseY, 0.09 + 0.038 * finger.scale],
          [0.038, finger.baseY, 0.138],
          [0.07, finger.baseY, 0.098],
        ],
        finger.radius,
      );
    }
    rightHand.add(
      segmentMesh([-0.012, 0.008, 0.055], [-0.014, 0.006, 0.105], 0.011, materials.skin, 'right-thumb-0'),
      segmentMesh([-0.014, 0.006, 0.105], [0.02, 0.004, 0.132], 0.0095, materials.skin, 'right-thumb-1'),
    );
    rightWrist.add(rightHand);

    const leftHand = new THREE.Group();
    leftHand.name = 'left-hand';
    leftHand.add(
      detailMesh(
        new THREE.SphereGeometry(0.052, 24, 18),
        materials.skin,
        'left-palm',
        [0, -0.055, 0.005],
        undefined,
        [0.42, 1.12, 0.88],
      ),
    );
    const leftFingerData = [
      { name: 'index', baseZ: 0.034, scale: 0.98, radius: 0.0095 },
      { name: 'middle', baseZ: 0.011, scale: 1.06, radius: 0.0105 },
      { name: 'ring', baseZ: -0.012, scale: 0.96, radius: 0.0095 },
      { name: 'pinky', baseZ: -0.034, scale: 0.8, radius: 0.008 },
    ];
    for (const finger of leftFingerData) {
      addFinger(
        leftHand,
        'left',
        finger.name,
        [
          [0, -0.108, finger.baseZ],
          [-0.004, -0.108 - 0.042 * finger.scale, finger.baseZ],
          [-0.018, -0.108 - 0.068 * finger.scale, finger.baseZ * 0.92],
          [-0.036, -0.108 - 0.08 * finger.scale, finger.baseZ * 0.84],
        ],
        finger.radius,
      );
    }
    leftHand.add(
      segmentMesh([-0.002, -0.035, 0.046], [-0.004, -0.085, 0.062], 0.011, materials.skin, 'left-thumb-0'),
      segmentMesh([-0.004, -0.085, 0.062], [-0.006, -0.12, 0.058], 0.0095, materials.skin, 'left-thumb-1'),
    );
    leftWrist.add(leftHand);
    return figure;
  }

  function createMaterials(renderer) {
    const twillMaps = createTextureSet(renderer, {
      seed: 113,
      repeat: [8, 8],
      normalStrength: 3.2,
      createSample: (noise) => woolTwillSample(noise, 64),
    });
    const linenMaps = createTextureSet(renderer, {
      seed: 211,
      repeat: [10, 10],
      normalStrength: 2.8,
      createSample: (noise) => linenWeaveSample(noise, 72),
    });
    const feltMaps = createTextureSet(renderer, {
      seed: 307,
      repeat: [4, 4],
      normalStrength: 3.6,
      createSample: (noise) => feltNapSample(noise, 1),
    });
    const leatherMaps = createTextureSet(renderer, {
      seed: 401,
      repeat: [5, 5],
      normalStrength: 4.2,
      createSample: (noise) => leatherGrainSample(noise),
    });
    const woodMaps = createTextureSet(renderer, {
      seed: 503,
      repeat: [3, 5],
      normalStrength: 3.4,
      createSample: (noise) => woodGrainSample(noise),
    });
    const brassMaps = createTextureSet(renderer, {
      seed: 601,
      repeat: [4, 4],
      normalStrength: 3,
      createSample: (noise) => brassPatinaSample(noise),
    });
    const steelMaps = createTextureSet(renderer, {
      seed: 701,
      repeat: [5, 5],
      normalStrength: 2.4,
      createSample: (noise) => brushedSteelSample(noise),
    });
    const skinMaps = createTextureSet(renderer, {
      seed: 809,
      repeat: [4, 4],
      normalStrength: 2.2,
      createSample: (noise) => skinSample(noise),
    });
    const hairMaps = createTextureSet(renderer, {
      seed: 1009,
      repeat: [4, 4],
      normalStrength: 3.2,
      createSample: (noise) => hairStrandSample(noise),
    });
    const materials = {
      wool: createPbrMaterial(twillMaps, {
        name: 'crimson-wool',
        color: PALETTE.crimson,
        physical: true,
        roughness: 0.98,
        metalness: 0,
        sheen: 0.55,
        sheenRoughness: 0.85,
        sheenColor: '#c97a7f',
        normalScale: 0.5,
      }),
      linen: createPbrMaterial(linenMaps, {
        name: 'white-linen',
        color: PALETTE.linen,
        physical: true,
        roughness: 0.9,
        metalness: 0,
        sheen: 0.32,
        sheenRoughness: 0.75,
        sheenColor: '#f4efe4',
        normalScale: 0.45,
      }),
      salvar: createPbrMaterial(twillMaps, {
        name: 'indigo-salvar',
        color: PALETTE.indigo,
        physical: true,
        roughness: 0.96,
        metalness: 0,
        sheen: 0.45,
        sheenRoughness: 0.85,
        sheenColor: '#7f93c4',
        normalScale: 0.5,
      }),
      leather: createPbrMaterial(leatherMaps, {
        name: 'chestnut-leather',
        color: PALETTE.chestnut,
        physical: true,
        roughness: 0.66,
        metalness: 0,
        clearcoat: 0.16,
        clearcoatRoughness: 0.55,
        normalScale: 0.6,
      }),
      skin: createPbrMaterial(skinMaps, {
        name: 'light-olive-skin',
        color: PALETTE.oliveSkin,
        physical: true,
        roughness: 0.72,
        metalness: 0,
        sheen: 0.22,
        sheenRoughness: 0.65,
        sheenColor: '#f0c2a0',
        normalScale: 0.35,
      }),
      skinShadow: createPbrMaterial(skinMaps, {
        name: 'skin-shadow',
        color: '#a96f4b',
        physical: true,
        roughness: 0.76,
        metalness: 0,
        sheen: 0.18,
        sheenRoughness: 0.7,
        sheenColor: '#d9a587',
        normalScale: 0.35,
      }),
      lips: createPbrMaterial(skinMaps, {
        name: 'lip-color',
        color: '#9a4f45',
        physical: true,
        roughness: 0.58,
        metalness: 0,
        sheen: 0.2,
        sheenRoughness: 0.6,
        sheenColor: '#d1887a',
        clearcoat: 0.1,
        clearcoatRoughness: 0.5,
        normalScale: 0.3,
      }),
      hair: createPbrMaterial(hairMaps, {
        name: 'dark-brown-hair',
        color: '#3b2417',
        physical: true,
        roughness: 0.64,
        metalness: 0,
        sheen: 0.12,
        sheenRoughness: 0.7,
        sheenColor: '#6a4a32',
        normalScale: 0.45,
      }),
      sclera: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.24, metalness: 0, side: THREE.DoubleSide }),
      iris: new THREE.MeshStandardMaterial({ color: '#5a3a20', roughness: 0.36, metalness: 0, side: THREE.DoubleSide }),
      pupil: new THREE.MeshStandardMaterial({ color: '#140d09', roughness: 0.26, metalness: 0, side: THREE.DoubleSide }),
      felt: createPbrMaterial(feltMaps, {
        name: 'warm-ivory-felt',
        color: PALETTE.ivoryFelt,
        physical: true,
        roughness: 0.99,
        metalness: 0,
        sheen: 0.6,
        sheenRoughness: 0.9,
        sheenColor: '#fff7e6',
        normalScale: 0.45,
      }),
      plume: createPbrMaterial(feltMaps, {
        name: 'white-plume',
        color: PALETTE.plume,
        physical: true,
        roughness: 0.96,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.85,
        sheenColor: '#ffffff',
        normalScale: 0.35,
      }),
      brass: createPbrMaterial(brassMaps, {
        name: 'aged-brass',
        color: PALETTE.brass,
        physical: false,
        roughness: 0.42,
        metalness: 1,
        normalScale: 0.5,
      }),
      steel: createPbrMaterial(steelMaps, {
        name: 'brushed-steel',
        color: '#aeb6ba',
        physical: false,
        roughness: 0.34,
        metalness: 1,
        normalScale: 0.4,
      }),
      wood: createPbrMaterial(woodMaps, {
        name: 'walnut-wood',
        color: PALETTE.walnut,
        physical: true,
        roughness: 0.58,
        metalness: 0,
        clearcoat: 0.32,
        clearcoatRoughness: 0.3,
        normalScale: 0.5,
      }),
    };
    materials.sclera.name = 'eye-sclera';
    materials.iris.name = 'eye-iris';
    materials.pupil.name = 'eye-pupil';
    return materials;
  }

  const STUDIO_FIT_FRACTION = 0.8;

  function contactShadowTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const offsetX = ((x + 0.5) / size) * 2 - 1;
        const offsetY = ((y + 0.5) / size) * 2 - 1;
        const falloff = Math.max(0, 1 - Math.hypot(offsetX, offsetY));
        const offset = (y * size + x) * 4;
        image.data[offset + 3] = Math.round(255 * 0.62 * falloff * falloff);
      }
    }
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.name = 'contact-shadow-texture';
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function createTurntableFloor(floorRadius, footprintRadius) {
    const turntable = new THREE.Group();
    turntable.name = 'turntable';
    const thickness = 0.04;
    const floorMaterial = new THREE.MeshPhysicalMaterial({
      color: '#17171b',
      roughness: 0.38,
      metalness: 0.25,
      clearcoat: 0.55,
      clearcoatRoughness: 0.3,
    });
    floorMaterial.name = 'turntable-floor';
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(floorRadius, floorRadius * 1.015, thickness, 96, 1),
      floorMaterial,
    );
    floor.name = 'turntable-floor';
    floor.position.y = -thickness / 2;
    floor.receiveShadow = true;
    turntable.add(floor);

    const ringMaterial = new THREE.MeshPhysicalMaterial({
      color: '#3a332a',
      roughness: 0.28,
      metalness: 0.85,
      clearcoat: 0.25,
    });
    ringMaterial.name = 'turntable-ring';
    const ringRadii = [floorRadius * 0.7, floorRadius * 0.92];
    for (const [index, ringRadius] of ringRadii.entries()) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadius, floorRadius * 0.004, 8, 128),
        ringMaterial,
      );
      ring.name = index === 0 ? 'turntable-ring-inner' : 'turntable-ring-outer';
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.0015;
      turntable.add(ring);
    }

    const contactMaterial = new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
    contactMaterial.name = 'contact-shadow';
    const contact = new THREE.Mesh(new THREE.CircleGeometry(footprintRadius * 0.62, 48), contactMaterial);
    contact.name = 'contact-shadow';
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.0025;
    turntable.add(contact);
    return turntable;
  }

  function createStudioLighting(figureSize) {
    const centerHeight = figureSize.y / 2;
    const radius = Math.hypot(figureSize.x, figureSize.y, figureSize.z) / 2;
    const key = new THREE.DirectionalLight('#ffe2b8', 2.6);
    key.name = 'key-light';
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.camera.left = -radius;
    key.shadow.camera.right = radius;
    key.shadow.camera.top = radius;
    key.shadow.camera.bottom = -radius;
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = radius * 9;
    key.shadow.camera.updateProjectionMatrix();
    key.position.set(radius * 2.4, centerHeight + radius * 2.6, radius * 2.8);
    key.target.position.set(0, centerHeight, 0);

    const rim = new THREE.DirectionalLight('#9fc4ff', 1.5);
    rim.name = 'rim-light';
    rim.position.set(-radius * 3, centerHeight + radius * 1.8, -radius * 3.2);

    const fill = new THREE.DirectionalLight('#b8d0ff', 0.55);
    fill.name = 'fill-light';
    fill.position.set(-radius * 3.2, centerHeight * 0.7, radius * 2.6);

    return [key, key.target, rim, fill];
  }

  function frameCamera(camera, figureSize, aspect) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const verticalDistance = figureSize.y / (2 * STUDIO_FIT_FRACTION * tanHalf);
    const horizontalDistance = Math.max(figureSize.x, figureSize.z) / (2 * STUDIO_FIT_FRACTION * aspect * tanHalf);
    const distance = Math.max(verticalDistance, horizontalDistance);
    const azimuth = THREE.MathUtils.degToRad(28);
    camera.aspect = aspect;
    camera.position.set(
      Math.sin(azimuth) * distance,
      figureSize.y * 0.56,
      Math.cos(azimuth) * distance,
    );
    camera.lookAt(0, figureSize.y / 2, 0);
    camera.updateProjectionMatrix();
  }

  const loadFailureMessage = 'This demo could not load its 3D viewer.';

  if (typeof THREE === 'undefined') {
    showStatus(loadFailureMessage);
    return;
  }

  const webglUnavailableMessage = 'This demo requires WebGL, which is unavailable in this browser.';

  if (!webglAvailable()) {
    showStatus(webglUnavailableMessage);
    return;
  }

  const statusSlot = document.querySelector('#janus-status');

  let canvas;
  let width;
  let height;
  let renderer;
  try {
    canvas = document.querySelector('#janus-canvas');
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (error) {
    console.error(error);
    showStatus(webglUnavailableMessage);
    return;
  }

  let scene;
  let camera;
  let figureSize;
  let animate;
  try {
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const materials = createMaterials(renderer);
    const figure = buildFigure(materials);
    figure.position.set(0, -0.78, 0);
    const bounds = new THREE.Box3().setFromObject(figure);
    figureSize = bounds.getSize(new THREE.Vector3());
    const figureCenter = bounds.getCenter(new THREE.Vector3());
    figure.position.x -= figureCenter.x;
    figure.position.y -= bounds.min.y;
    figure.position.z -= figureCenter.z;
    figure.traverse((part) => {
      if (part.isMesh) {
        part.castShadow = true;
      }
    });
    scene.add(figure);

    const footprintRadius = Math.hypot(figureSize.x / 2, figureSize.z / 2);
    scene.add(createTurntableFloor(footprintRadius * 1.7, footprintRadius));
    for (const studioObject of createStudioLighting(figureSize)) {
      scene.add(studioObject);
    }

    camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    frameCamera(camera, figureSize, width / height);

    const timer = new THREE.Timer();
    timer.connect(document);
    const radiansPerSecond = THREE.MathUtils.degToRad(18);
    animate = (timestamp) => {
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.1);
      figure.rotation.y += radiansPerSecond * delta;
      renderer.render(scene, camera);
    };
  } catch (error) {
    console.error(error);
    showStatus(loadFailureMessage);
    return;
  }

  try {
    renderer.render(scene, camera);
  } catch (error) {
    console.error(error);
    showStatus(webglUnavailableMessage);
    return;
  }

  completeFirstFrame(statusSlot);
  renderer.setAnimationLoop(animate);

  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    frameCamera(camera, figureSize, width / height);
  };
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(canvas);
  } else {
    // eslint-disable-next-line unicorn/prefer-observer-apis -- this branch runs only when ResizeObserver is unavailable
    window.addEventListener('resize', resize);
  }

  return { createTextureSet };
})();
