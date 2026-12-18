# Yusuf demo model validation

### Accessor component sizes

The Yusuf demo model deliverable check measures accessor element sizes with the complete glTF 2.0 component type table: signed and unsigned bytes are one byte, signed and unsigned shorts are two bytes, and unsigned integers and floats are four bytes. An accessor whose component type is not one of those six types is rejected rather than treated as a one-byte element. This component type restriction applies to every accessor, including an accessor with no buffer view. An accessor's count must be a non-negative whole number that can be represented exactly, so its byte range cannot collapse into an invalid range, and the accessor's byte range must fit inside its buffer view.

### Buffer view bounds

Each buffer view references a declared buffer, and the view's byte range fits both that buffer's declared length and the embedded binary payload. A view that references a missing buffer or extends past either limit is rejected. A buffer whose declared length is not a non-negative whole number that can be represented exactly is rejected.
