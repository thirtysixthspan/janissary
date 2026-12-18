# Yusuf reference provenance

## AI-generated assets

This work generated no new assets because the configured image-generation models failed. The three pre-existing committed generated reference views in `agent-images/yusuf` — `south-generated.png`, `south-east-generated.png`, and `south-west-generated.png` — remain the whole reference set and already exist in the repository. All textures in `demo/yusuf/yusuf.glb` come from the Blender procedural material bakes in `demo/yusuf/source/materials.py` with no generated texture inputs. No `demo/yusuf/source/inputs/` directory or generated texture was added.

## Generation tool availability

The harness exposed an image-generation tool, but no configured image-generation model could run for this work: `opencode/muse-image-2.0` failed because the OpenCode API balance was empty, and `google/gemini-3.1-flash-lite-image` failed because its Google API quota was exceeded. No image was generated, so there are no rejected generations and no adopted generated textures to list. Recorded 2026-12-18.
