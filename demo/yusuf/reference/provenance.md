# Yusuf reference provenance

## AI-generated assets

No AI-generated assets exist in this repository or ship in `demo/yusuf/yusuf.glb`. The three committed Yusuf views — `agent-images/yusuf/south-generated.png`, `agent-images/yusuf/south-east-generated.png`, and `agent-images/yusuf/south-west-generated.png` — are the whole reference set, and all textures on the model come from Blender materials. No generated reference image was accepted, and no generated texture ships in the model. `demo/yusuf/source/inputs/` is unchanged.

## Generation tool availability

The harness exposed an image-generation tool, but no configured image-generation model could run for this work: `opencode/muse-image-2.0` failed because the OpenCode API balance was empty, and `google/gemini-3.1-flash-lite-image` failed because its Google API quota was exceeded. No image was generated, so there are no rejected generations and no adopted generated textures to list. Recorded 2026-12-18.
