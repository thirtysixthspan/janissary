# Yusuf demo output paths

### Workspace confinement

The Yusuf model build and the comparison study resolve relative destinations from the workspace root, and they accept relative, absolute, and parent-directory-containing destinations whenever the resolved path stays inside the workspace. A destination that resolves outside the workspace is refused with an error, and no output is written. Both entries keep their existing command-line options and default destinations.

### Protected model directory

A plain-material build and the comparison study refuse any destination at or inside the committed model directory with an error, so a scratch study cannot overwrite the delivered model. The normal build may still write into that directory, including at its default destination.
