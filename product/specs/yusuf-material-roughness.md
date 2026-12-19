# Yusuf demo material roughness

### Shared material roughness

Yusuf's baked model materials and plain materials use the same roughness value for each material. Changing that roughness updates both the plain-material model and the baked roughness maps together, so the shipped model and the plain-material study do not drift apart. Each material keeps its own bake kind, texture resolution, bump, and sheen settings, and its metallic value also comes from the shared material definition. Every authored material has bake settings, and the 24 shipped materials keep their current roughness values.
