# Yusuf demo model validation

### Required extension configuration

Every required glTF extension must appear in the vendored loader's supported extension list, and a required extension that is unlisted or not configured is rejected. A required extension that needs an auxiliary loader or decoder must have the viewer import the matching vendored loader module through the local delivery graph, construct its loader where one is required, configure that same loader instance with the local vendored decoder or transcoder path, and pass that same instance to the model loader; commented-out or string-only text does not count as configuration. A missing or mismatched loader import, constructor, path setter, or model-loader setter is rejected, including a decoder or transcoder path set on an unrelated object, a setter call with no argument or a different loader, a setter call on an unrelated object, or a constructed auxiliary loader that is never passed to the model loader. For Meshopt, the decoder binding imported from the vendored decoder module must itself be passed to the model loader's Meshopt setter, and a missing argument or different binding is rejected. Every declared Draco decoder or KTX2/Basis transcoder file must exist inside the vendored Three.js delivery directory, and a missing file is rejected. The Meshopt decoder module must be imported and delivered through the same local graph. The committed model's required WebP texture extension needs no auxiliary decoder and remains accepted.

### Accessor component sizes

The Yusuf demo model deliverable check measures accessor element sizes with the complete glTF 2.0 component type table: signed and unsigned bytes are one byte, signed and unsigned shorts are two bytes, and unsigned integers and floats are four bytes. An accessor whose component type is not one of those six types is rejected rather than treated as a one-byte element. This component type restriction applies to every accessor, including an accessor with no buffer view. An accessor's count must be a non-negative whole number that can be represented exactly, so its byte range cannot collapse into an invalid range, and the accessor's byte range must fit inside its buffer view.

### Buffer view bounds

Each buffer view references a declared buffer, and the view's byte range fits both that buffer's declared length and the embedded binary payload. A view that references a missing buffer or extends past either limit is rejected. A buffer whose declared length is not a non-negative whole number that can be represented exactly is rejected.

### Embedded image data

Every embedded image references a buffer view in the binary buffer, carries no external URI, and has its complete byte range inside the binary payload. It must declare a media type that matches its embedded data; an embedded image with no declared media type or one that disagrees with its data is rejected. The container must be structurally intact: WebP files must state their exact RIFF length, contain bounded chunks, and carry a valid VP8, VP8L, or VP8X image header with positive dimensions; PNG files must carry a valid signature, a first IHDR chunk with positive dimensions, bounded chunks, and IEND; JPEG files must carry valid markers, a frame with positive dimensions, bounded segments, and EOI. A model whose embedded image data is malformed or damaged is rejected.
