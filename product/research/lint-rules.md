# Deduplicated lint rules for `ai/` files and `AGENTS.md`

This catalogue merges rules that are essentially identical across tools. It keeps only checks that can be enforced on plain Markdown files under `ai/` (`guidelines/`, `tasks/`, `personas/`) and on `AGENTS.md`. Rules requiring `SKILL.md`, hooks, settings, MCP config, subagent or slash-command definitions, vendor-specific frontmatter, non-Markdown message formats, or source-code AST extraction are excluded. The pre-merge catalogue remains in scratch files under `temp/research/`.

Research date: 10 December 2026. Verify each rule against the tool's current documentation before implementing it, since the field is young and moving quickly.

## How to read a rule section

Each canonical rule has five fields:

1. **Aliases** lists every tool and rule ID that implements this check. A rule with a single alias had no duplicate.
2. **Severity** gives the documented default level, grouped by tool when tools disagree. Mapping: `error`, `critical`, `fatal`, and `blocking` to **error**; `warn` to **warning**; `note`, `suggestion`, and `hint` to **info**. **Other** covers off-by-default, configuration-dependent, mixed, and undocumented levels, with a reason in parentheses.
3. **Rule** states the shared check.
4. **Sources** collects the documentation URLs from all aliases, prefixed by tool name and deduplicated.
5. **Implementation strategy** describes the shared detection mechanism and notes tool-specific variations.

Two rules are merged only when they detect the same defect by the same mechanism on the same kind of text. Checks that are merely similar, for example token budget versus line budget, secret exposure versus PII, or path existence versus import cycles, remain separate sections.

## Rule themes

- Context budget, size, redundancy, and staleness
- References, paths, and commands
- Instruction and prompt quality
- Security of instructions and prompts
- Markdown structure and formatting

## Context budget, size, redundancy, and staleness

### Aggregate session-start token budget
- **Aliases:** `agenteval (context-budget/exceeded)`, `agenteval (context-budget/near-limit)`, `ctxlint (YawLabs) (tokens/aggregate)`, `ctxlint (YawLabs) (tier-tokens/aggregate)`, `malmichaels-gif/agent-instructions-kit (score.token-budget)`
- **Severity:** error (agenteval (context-budget/exceeded)); warning (agenteval (context-budget/near-limit), ctxlint (YawLabs) (tokens/aggregate), ctxlint (YawLabs) (tier-tokens/aggregate), malmichaels-gif/agent-instructions-kit (score.token-budget))
- **Rule:** The combined estimated tokens of all session-start instruction files exceed the configured budget: a fraction of the model context window (for example 30 percent of 1,000,000) or an explicit max-total/percentage threshold. A near-limit variant warns before the hard ceiling.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#34-tokens--context-window-budget; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#35-tier-tokens--tier-aware-token-accounting; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#score
- **Implementation strategy:** Tokenize or estimate tokens (chars divided by 4) for each discovered session-start file, sum the counts with symlink/alias deduplication and (in one tool) grouping per tool, then compare with an absolute or context-window-relative threshold. Variations: some tools only count root-level always-loaded files and report the heaviest tool.

### Codex ancestor-chain byte budget
- **Aliases:** `AsItIs (codex-chain-over-budget)`, `agnix (CDX-AG-009)`, `agenteval (agent-limits/codex-size)`, `agents-md-lint (Taiizor) (XP-007)`, `ItsHege/agents-md-doctor (size.codex_project_budget)`
- **Severity:** warning (AsItIs (codex-chain-over-budget), agnix (CDX-AG-009), agenteval (agent-limits/codex-size)); error (agents-md-lint (Taiizor) (XP-007)); info (ItsHege/agents-md-doctor (size.codex_project_budget))
- **Rule:** The AGENTS.md/AGENTS.override.md files Codex loads along the root-to-folder chain (or a single instruction file in some tools) exceed project_doc_max_bytes, 32,768 bytes / 32 KiB, the point at which Codex stops adding files and truncation occurs.
- **Sources:** AsItIs: https://asitis.app/rules/codex-chain-over-budget; AsItIs: https://learn.chatgpt.com/docs/agent-configuration/agents-md; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-009; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://learn.chatgpt.com/docs/agent-configuration/agents-md; agnix: https://learn.chatgpt.com/docs/config-file/config-advanced; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint; agents-md-lint (Taiizor): https://github.com/agent-sh/agnix; ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md; ItsHege/agents-md-doctor: https://learn.chatgpt.com/docs/agent-configuration/agents-md
- **Implementation strategy:** Walk the ancestor chain, stat and UTF-8 byte-count each selected file, and compare the cumulative sum with the 32 KiB limit; report the truncation point. Variations: some tools check a single file rather than the chain, one uses a configurable limit, and one is informational by default.

### Cross-file duplicate instruction content
- **Aliases:** `AsItIs (duplicate-across-files)`, `AsItIs (nested-duplicate)`, `agenteval (overlap/high-similarity)`, `agentfile-lint (R5a)`, `ctxlint (YawLabs) (redundancy/duplicate-content)`, `ctxlint (celaldrg) (CL008)`, `agentlint (zynx-real) (AGL302)`, `jamesmhall/ailint (AIL301)`, `isolint (perf-mirrored-agent-spec)`, `isolint (perf-cross-file-duplicate-block)`
- **Severity:** warning (AsItIs (duplicate-across-files), agenteval (overlap/high-similarity), ctxlint (YawLabs) (redundancy/duplicate-content), agentlint (zynx-real) (AGL302)); info (AsItIs (nested-duplicate), ctxlint (celaldrg) (CL008), jamesmhall/ailint (AIL301)); error (agentfile-lint (R5a)); other (advisory check; no severity level documented) (isolint (perf-mirrored-agent-spec), isolint (perf-cross-file-duplicate-block))
- **Rule:** The same instruction line, paragraph, section, or entire file is duplicated across two or more instruction files that a tool loads together or that mirror each other, costing context twice and creating a drift risk.
- **Sources:** AsItIs: https://asitis.app/rules/duplicate-across-files; AsItIs: https://code.claude.com/docs/en/memory; AsItIs: https://asitis.app/rules/nested-duplicate; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#36-redundancy--inferable-content; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json; ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md; agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl302--duplicate-instruction; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/consistency/AIL301.md; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** Extract and normalize lines/blocks (case, whitespace, list markers, emphasis), then compare across file pairs with exact-line set intersections, content hashes, Jaccard similarity, or word 5-gram/word-set overlap. Variations: some tools restrict comparison to ancestor files, same-name mirrored files, files loaded by the same tool, or a minimum character/word threshold; symlink aliases are skipped.

### File byte-size cap
- **Aliases:** `agnix (OC-AGM-004)`, `agentfile-lint (R1a)`, `agentfile-lint (D1)`
- **Severity:** warning (agnix (OC-AGM-004)); error (agentfile-lint (R1a), agentfile-lint (D1))
- **Rule:** A single instruction file or reference doc exceeds a configured byte-size ceiling: 24,000 bytes for .agents/rules files, 45,000 bytes for reference docs, or 524,288 bytes (512 KiB) for instruction files OpenCode would otherwise skip.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/oc-agm-004; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://github.com/anomalyco/opencode/blob/v2.4.4/packages/core/src/session/instructions.ts; agnix: https://github.com/anomalyco/opencode/blob/v2.4.4/packages/core/src/config/plugin/instruction.ts; agnix: https://github.com/anomalyco/opencode/blob/v2.4.3/packages/core/src/config/plugin/instruction.ts; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; agentfile-lint: https://learn.chatgpt.com/docs/agent-configuration/agents-md; agentfile-lint: https://code.claude.com/docs/en/memory
- **Implementation strategy:** Glob the target files, UTF-8 byte-count each, and compare with a per-glob or configured maximum; some implementations report the first matching glob only.

### File character cap / truncation limit
- **Aliases:** `agnix (KIRO-016)`, `agnix (WS-011)`, `agenteval (agent-limits/claude-truncation)`, `agentfile-lint (R1e)`, `agentlint (kcotias) (CONTEXT_EXCEEDS_TOOL_LIMIT)`, `agents-md-lint (Taiizor) (AGM-003)`
- **Severity:** warning (agnix (KIRO-016), agnix (WS-011), agenteval (agent-limits/claude-truncation), agentlint (kcotias) (CONTEXT_EXCEEDS_TOOL_LIMIT), agents-md-lint (Taiizor) (AGM-003)); error (agentfile-lint (R1e))
- **Rule:** A single instruction file exceeds a vendor character limit at which it is truncated or only partly loaded: Kiro keeps 50,000 UTF-16 units, Windsurf caps at 6,000/12,000 characters, Claude Code truncates lazily loaded files past 40,000 characters, and tools enforce per-file-type ceilings for .cursorrules, AGENTS.md and CLAUDE.md.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/kiro-016; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://kiro.dev/docs/steering/; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/ws-011; agnix: https://docs.devin.ai/desktop/cascade/memories; agnix: https://docs.devin.ai/desktop/cascade/agents-md; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; agentfile-lint: https://code.claude.com/docs/en/memory; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/structure.ts; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint; agents-md-lint (Taiizor): https://github.com/agent-sh/agnix
- **Implementation strategy:** Count characters (UTF-16 code units or Unicode code points depending on the tool), optionally strip frontmatter and block HTML comments first, and compare with a per-file-type limit; report at the first dropped character.

### File line budget
- **Aliases:** `AsItIs (length)`, `agnix (CC-MEM-014)`, `agenteval (agent-limits/claude-lines)`, `agentfile-lint (R1b)`, `agentfile-lint (D2)`, `agentlint (kcotias) (FILE_TOO_LONG)`, `agentlint (kcotias) (MEMORY_TOO_LONG)`, `claude-md-lint / agent-lint (ktlyman) (context-budget)`, `agent-rules-linter (iwadjp) (max-lines)`, `agents-md-lint (Taiizor) (AMC-LENGTH)`, `ginkgocreate/katalint (KTL001)`, `kriskimmerle/agentsmd (AG08)`, `kriskimmerle/agentlint (AL019)`, `malmichaels-gif/agent-instructions-kit (check.file-length)`, `ItsHege/agents-md-doctor (size.file_too_long)`
- **Severity:** warning (AsItIs (length), agnix (CC-MEM-014), agentlint (kcotias) (FILE_TOO_LONG), agentlint (kcotias) (MEMORY_TOO_LONG), agent-rules-linter (iwadjp) (max-lines), agents-md-lint (Taiizor) (AMC-LENGTH), ginkgocreate/katalint (KTL001), kriskimmerle/agentsmd (AG08), ItsHege/agents-md-doctor (size.file_too_long)); info (agenteval (agent-limits/claude-lines), kriskimmerle/agentlint (AL019)); other (off by default) (agentfile-lint (R1b)); error (agentfile-lint (D2), claude-md-lint / agent-lint (ktlyman) (context-budget)); other (warn/error depending on config) (malmichaels-gif/agent-instructions-kit (check.file-length))
- **Rule:** A single instruction file exceeds a recommended or enforced line count: commonly 200 lines (CLAUDE.md, AGENTS.md, rules), 300 lines, 500 lines (SKILL.md/AGENTS.md), 800 lines for reference docs, or 150/80 lines for primary/rule files.
- **Sources:** AsItIs: https://asitis.app/rules/length; AsItIs: https://code.claude.com/docs/en/memory; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-014; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://code.claude.com/docs/en/memory; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; agentfile-lint: https://code.claude.com/docs/en/memory; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/structure.ts; agentlint (kcotias): https://code.claude.com/docs/en/best-practices; agentlint (kcotias): https://agentskills.io/specification; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/memory.ts; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md; agent-rules-linter (iwadjp): https://github.com/iwadjp/agent-rules-linter/blob/main/README.md; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint; ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/KTL001-context-bloat.md; ginkgocreate/katalint: https://developers.openai.com/codex/guides/agents-md; ginkgocreate/katalint: https://docs.anthropic.com/en/docs/claude-code/memory; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13; kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#check; ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Count physical or non-empty lines, optionally excluding frontmatter and a final trailing newline, and compare with a per-file-type or configurable threshold, often with a warning band below an error band. Variations: some rules mix bytes and lines, some count all lines including blanks, and some are off by default or configuration-driven.

### Filler phrases and padded prose
- **Aliases:** `agenteval (bloat/filler-phrases)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (politeness-bloat)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (verbosity-redundancy)`, `isolint (perf-style-tone-overhead)`, `Vale — Voices style (Human.Tics)`, `Vale — Voices style (Voices.Banned)`, `Vale — Voices style (Voices.Puffery)`, `Vale — Voices style (Voices.ThroatClearing)`, `Vale — AiTells style (AiTells.Adverb)`, `Vale — AiTells style (AiTells.Cliche)`, `Vale — AiTells style (AiTells.VirtueHonest)`, `slopless (cliches)`, `slopless (corporate-speak)`, `slopless (redundancy)`, `slopless (wordiness)`, `slopless (affirmation-closers)`, `slopless (authority-padding)`, `slopless (boilerplate-conclusion)`, `slopless (boilerplate-framing)`, `slopless (empty-emphasis)`, `slopless (generic-signposting)`, `slopless (lesson-framing)`, `slopless (llm-openers)`, `slopless (summative-closer)`, `Vale — Voices style (Claude.Modifiers)`, `Vale — Voices style (Direct.Preamble)`, `Vale — Voices style (Human.Closers)`, `Vale — Voices style (Human.Openers)`, `Vale — Voices style (Voices.InflatedWords)`, `Vale — Voices style (Voices.Recap)`, `Vale — Voices style (Voices.SuperficialAnalysis)`, `Vale — Voices style (Voices.WeakVerbs)`, `Vale — Voices style (Voices.Weasel)`, `Vale — AiTells style (AiTells.AbstractTriad)`, `Vale — AiTells style (AiTells.CopulaInflation)`, `Vale — AiTells style (AiTells.HiddenVerb)`, `slopless (jargon-faker)`, `slopless (llm-vocabulary)`, `slopless (simplicity)`, `slopless (skunked-terms)`, `slopless (uncomparables)`, `slopless (tortured-phrases)`, `slopless (demonstrative-emphasis)`, `slopless (observer-guidance)`, `slopless (softening-language)`, `slopless (universalizing-claims)`
- **Severity:** info (agenteval (bloat/filler-phrases), PromptLint (AryaanSheth / docs.promptlint.dev) (verbosity-redundancy), Vale — AiTells style (AiTells.Adverb), Vale — AiTells style (AiTells.Cliche), Vale — AiTells style (AiTells.VirtueHonest)); warning (PromptLint (AryaanSheth / docs.promptlint.dev) (politeness-bloat)); other (advisory check; no severity level documented) (isolint (perf-style-tone-overhead)); error (Vale — Voices style (Human.Tics), Vale — Voices style (Voices.Banned), Vale — Voices style (Voices.Puffery), Vale — Voices style (Voices.ThroatClearing)); other (not documented by tool) (slopless (cliches), slopless (corporate-speak), slopless (redundancy), slopless (wordiness), slopless (affirmation-closers), slopless (authority-padding), slopless (boilerplate-conclusion), slopless (boilerplate-framing), slopless (empty-emphasis), slopless (generic-signposting), slopless (lesson-framing), slopless (llm-openers), slopless (summative-closer)); error (Vale — Voices style (Voices.InflatedWords), Vale — Voices style (Voices.WeakVerbs), Vale — Voices style (Direct.Preamble)); warning (Vale — Voices style (Claude.Modifiers), Vale — Voices style (Voices.Recap), Vale — Voices style (Voices.SuperficialAnalysis), Vale — Voices style (Voices.Weasel)); info (Vale — Voices style (Human.Closers), Vale — Voices style (Human.Openers), Vale — AiTells style (AiTells.AbstractTriad), Vale — AiTells style (AiTells.CopulaInflation), Vale — AiTells style (AiTells.HiddenVerb)); other (not documented by tool) (slopless (jargon-faker), slopless (llm-vocabulary), slopless (simplicity), slopless (skunked-terms), slopless (uncomparables), slopless (tortured-phrases), slopless (demonstrative-emphasis), slopless (observer-guidance), slopless (softening-language), slopless (universalizing-claims))
- **Rule:** Prose contains fixed filler, padding, throat-clearing, puffery, cliches, politeness tokens, empty emphasis, inflated or weak word choices, abstract triads, weasel attributions, rhetorical redirects, or wordy/redundant phrases that add tokens without adding information. Opening preambles/openers and closing recaps/closers that delay or restate the point are part of the same family, as are reader-directed framing ("notice how") and broad universal claims ("everyone knows").
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/politeness-bloat.html; PromptLint (AryaanSheth / docs.promptlint.dev): https://raw.githubusercontent.com/AryaanSheth/promptlint/main/README.md; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/verbosity-redundancy.html; isolint: https://www.npmjs.com/package/@razroo/isolint; Vale — Voices style: https://vale.sh/explorer/Voices; Vale — Voices style (Claude upstream): https://platform.claude.com/docs/en/release-notes/system-prompts/claude-opus-4-8 ; https://platform.claude.com/docs/en/release-notes/system-prompts/claude-fable-5-1 ; Vale — AiTells style: https://vale.sh/explorer/AiTells; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Case-insensitive phrase/word-list regex scans over prose nodes, often with a configurable dictionary and, in several tools, an auto-fix that removes or shortens the matched phrase; one advisory rule removes trailing tone/style suffixes. Late-pass additions: the Vale rules are YAML `existence` or `substitution` rules with token lists — inflated/weak-word substitutions with suggested replacements (Voices.InflatedWords, Voices.WeakVerbs, AiTells.HiddenVerb), copula inflation ("is a … of"), preamble/opener/closer/recap phrases at sentence ends or starts, modifiers to avoid, weasel attribution, superficial analysis, and abstract-noun triads. The slopless additions are word/phrase-list regex scans for AI diction, borrowed tech metaphors, impossible modifiers, machine-paraphrased academic phrases, demonstrative emphasis, reader-directed framing, vague softeners and universal quantifiers.

### Frontmatter size cap
- **Aliases:** `AsItIs (frontmatter-too-large)`
- **Severity:** error
- **Rule:** The opening YAML frontmatter block exceeds 64 KB before a closing delimiter, a parse-safety limit rather than a whole-file limit.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-too-large; AsItIs: https://agentskills.io/specification
- **Implementation strategy:** Byte-offset scan for the closing delimiter with a 64 KB cutoff; refuse to invoke the YAML parser past it.

### Inferable content (redundancy)
- **Aliases:** `agnix (CC-MEM-021)`, `ctxlint (YawLabs) (redundancy/tech-mention)`, `ctxlint (YawLabs) (redundancy/discoverable-dir)`, `agentlint (kcotias) (DISCOVERABLE_INFO)`
- **Severity:** info
- **Rule:** Instructions state facts the agent can derive from the repository: directory trees, file-by-file listings, the technology stack already present in package.json, or directory locations discoverable by listing files.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-021; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://code.claude.com/docs/en/best-practices; agnix: https://code.claude.com/docs/en/memory; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#36-redundancy--inferable-content; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/structure.ts
- **Implementation strategy:** Detect long runs of directory-tree/list lines or phrase patterns such as 'we use X' and 'files are in <dir>', then confirm the claim is derivable by looking up package.json dependency maps or filesystem directories.

### Low information density
- **Aliases:** `agenteval (bloat/low-density)`, `promptlint (scottconverse) (PL003)`, `isolint (perf-low-value-prose-section)`
- **Severity:** warning (agenteval (bloat/low-density)); info (promptlint (scottconverse) (PL003)); other (advisory check; no severity level documented) (isolint (perf-low-value-prose-section))
- **Rule:** A section or prompt scores below an information-density threshold: a low unique-word ratio, a high stop-word ratio, long sentences, or many filler phrases relative to its token cost.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** Compute word/sentence statistics or a weighted density score (unique-word ratio, sentence-length penalty, filler-phrase penalty) per section, or a stop-word ratio over the whole prompt, and compare with the configured threshold.

### Oversized prose block / wall of text
- **Aliases:** `agenteval (anti-pattern/wall-of-text)`, `agentlint (zynx-real) (AGL303)`, `jamesmhall/ailint (AIL106)`, `prompt-lint (YusufBeratZengin) (PL010)`, `isolint (perf-example-heavy-section)`, `agentlint (kcotias) (PROSE_PARAGRAPH)`, `claude-md-lint / agent-lint (ktlyman) (readability)`, `promptlint (scottconverse) (PL074)`
- **Severity:** warning (promptlint (scottconverse) (PL074), agenteval (anti-pattern/wall-of-text), jamesmhall/ailint (AIL106), prompt-lint (YusufBeratZengin) (PL010)); info (claude-md-lint / agent-lint (ktlyman) (readability), agentlint (kcotias) (PROSE_PARAGRAPH), agentlint (zynx-real) (AGL303)); other (advisory check; no severity level documented) (isolint (perf-example-heavy-section))
- **Rule:** A prose paragraph, non-code block, or example-heavy section is too large to read effectively: over 500 words, over 250 words or 500 characters, over 1,200 characters, or monolithic prose that agents skim. `prompt-lint (YusufBeratZengin) (PL010)` also applies to the "Line length" check.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl303--verbose-block; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL106.md; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md; isolint: https://www.npmjs.com/package/@razroo/isolint; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/language.ts; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** Split into fence-aware blocks or blank-line-separated paragraphs, count words/characters or measure the example-to-prose token ratio, and report blocks above the threshold. agentlint (kcotias) (PROSE_PARAGRAPH): Iterate lines, skip fence ranges via `isInsideCodeBlock`, accumulate a prose run using heading/bullet/table/blank-line predicates, emit at run end claude-md-lint / agent-lint (ktlyman) (readability): Line-length, indentation-depth and consecutive-prose-line heuristics promptlint (scottconverse) (PL074): Token count check plus regex scan for Markdown headers, bullet/numbered-list markers, delimiter lines, XML tags

### Per-file token budget
- **Aliases:** `AsItIs (context-cost)`, `agenteval (token-count/file-too-large)`, `ctxlint (YawLabs) (tokens/excessive)`, `ctxlint (YawLabs) (tokens/large)`, `ctxlint (YawLabs) (tokens/info)`, `ctxlint (celaldrg) (CL003)`, `agent-rules-linter (iwadjp) (max-tokens)`, `agentlint (zynx-real) (AGL301)`, `agentlint (Mr-afroverse) (AL-TOK01)`, `agents-md-lint (wzohny) (agents/token-budget)`, `promptlint (M-Ashrey) (token-budget)`, `promptlint (scottconverse) (PL001)`, `promptlint (scottconverse) (PL002)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (cost-limit)`, `prompt-lint (YusufBeratZengin) (PL001)`, `lintel (connor-worthen4) (PL033)`, `aiproof (AIP011)`
- **Severity:** info (AsItIs (context-cost), ctxlint (YawLabs) (tokens/info)); warning (agenteval (token-count/file-too-large), ctxlint (YawLabs) (tokens/large), ctxlint (celaldrg) (CL003), agent-rules-linter (iwadjp) (max-tokens), agentlint (zynx-real) (AGL301), agentlint (Mr-afroverse) (AL-TOK01), agents-md-lint (wzohny) (agents/token-budget), promptlint (scottconverse) (PL001), prompt-lint (YusufBeratZengin) (PL001), lintel (connor-worthen4) (PL033), aiproof (AIP011)); error (ctxlint (YawLabs) (tokens/excessive), promptlint (M-Ashrey) (token-budget), promptlint (scottconverse) (PL002), PromptLint (AryaanSheth / docs.promptlint.dev) (cost-limit))
- **Rule:** The estimated token count of a single instruction or prompt file exceeds a configured per-file ceiling; published defaults range from 2,000 to 8,000 tokens. Variants emit only an informational report above a low threshold, gate on always-loaded files, or distinguish warning and error bands.
- **Sources:** AsItIs: https://asitis.app/rules/context-cost; AsItIs: https://code.claude.com/docs/en/memory; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#34-tokens--context-window-budget; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json; ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md; agent-rules-linter (iwadjp): https://github.com/iwadjp/agent-rules-linter/blob/main/README.md; agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl301--large-context; agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md; agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md; promptlint (M-Ashrey): https://github.com/openai/tiktoken; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/cost-limit.html; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md; lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md; aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP011.md
- **Implementation strategy:** Count tokens with tiktoken/cl100k_base or a chars-divided-by-4 heuristic, classify the file where required, and compare with the configured per-file limit; report the count and the remediation.

### README duplication
- **Aliases:** `agnix (CC-MEM-010)`, `agentlint (kcotias) (README_DUPLICATION)`, `claude-md-lint / agent-lint (ktlyman) (tier-separation)`, `claude-md-lint / agent-lint (ktlyman) (duplication-detection)`
- **Severity:** warning
- **Rule:** Instruction files repeat README content: badges, contribution/license/installation sections, runbook material, or a significant textual overlap with README.md, which wastes agent context.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-010; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://code.claude.com/docs/en/best-practices; agnix: https://code.claude.com/docs/en/memory; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/links.ts; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- **Implementation strategy:** Use regex indicators of README-style content and normalized text/block comparison (Jaccard or similarity) against README.md, then report the overlap per file.

### Section-level size/token budget
- **Aliases:** `agenteval (token-count/section-heavy)`, `ctxlint (YawLabs) (tier-tokens/section-breakdown)`, `prompt-lint (YusufBeratZengin) (PL013)`, `aiproof (AIP020)`, `Vale — Prompts style (Prompts.SectionLength)`
- **Severity:** info (agenteval (token-count/section-heavy), ctxlint (YawLabs) (tier-tokens/section-breakdown), aiproof (AIP020), Vale — Prompts style (Prompts.SectionLength)); warning (prompt-lint (YusufBeratZengin) (PL013))
- **Rule:** A single Markdown section or system message consumes too much of the file's tokens or exceeds an absolute token/word budget; for always-loaded files the heaviest sections are reported for demotion to an on-demand tier.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#35-tier-tokens--tier-aware-token-accounting; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md; aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP020.md; Vale — Prompts style: https://vale.sh/explorer/Prompts; Vale — Prompts style: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#token-budgets
- **Implementation strategy:** Split content by headings, count tokens or words per section with a tokenizer or chars-divided-by-4 estimate (or compute the section's share of file tokens), and compare with an absolute or relative threshold. One rule also fires on a high density of imperative clauses.

### Stale date-bound references
- **Aliases:** `agenteval (anti-pattern/time-sensitive)`, `agentfile-lint (R4a)`, `agentlint (kcotias) (MEMORY_STALE_REFERENCES)`, `agentlint (Mr-afroverse) (AL-FRESH01)`, `Vale — Prompts style (Prompts.TimeSensitive)`
- **Severity:** warning (agenteval (anti-pattern/time-sensitive), agentlint (Mr-afroverse) (AL-FRESH01), Vale — Prompts style (Prompts.TimeSensitive)); other (off by default) (agentfile-lint (R4a)); info (agentlint (kcotias) (MEMORY_STALE_REFERENCES))
- **Rule:** Instructions contain date-bound or outdated references such as 'as of January 2025', 'starting in 2024', old years, issue numbers, or deprecated tool versions that will become wrong or already mislead the agent.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/memory.ts; agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md; Vale — Prompts style: https://vale.sh/explorer/Prompts; Vale — Prompts style: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#avoid-time-sensitive-information
- **Implementation strategy:** Date/issue-number regex or a stale-pattern table over prose lines; parse dates and compare with the current date minus a configured freshness window, treating dates inside paths and slugs as names.

### Whole-file word-count budget
- **Aliases:** `PromptLint (brixsoftworks) (EFF003)`, `isolint (context-budget)`, `Vale — Prompts style (Prompts.Length)`
- **Severity:** info (PromptLint (brixsoftworks) (EFF003)); other (mixed documented levels: info and warn) (isolint (context-budget)); warning (Vale — Prompts style (Prompts.Length))
- **Rule:** A whole prompt or instruction file exceeds a word-count budget, typically 2,000 or about 2,500 words, so content read on every turn should move to a skill or on-demand file.
- **Sources:** PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md; isolint: https://www.npmjs.com/package/@razroo/isolint; Vale — Prompts style: https://vale.sh/explorer/Prompts; Vale — Prompts style: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#token-budgets
- **Implementation strategy:** Word-count the whole file (prose nodes, excluding code fences and frontmatter where configured) and compare with the configured threshold; some tools provide separate informational and warning bands.

### Token/cost estimate report
- **Aliases:** `PromptLint (AryaanSheth / docs.promptlint.dev) (cost)`
- **Severity:** info (PromptLint (AryaanSheth / docs.promptlint.dev) (cost))
- **Rule:** Always-informational rule reporting token count and estimated cost per API call (and at N calls/day). Never fails a pipeline on its own.
- **Sources:** PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/cost.html; PromptLint (AryaanSheth / docs.promptlint.dev): https://github.com/openai/tiktoken
- **Implementation strategy:** PromptLint (AryaanSheth / docs.promptlint.dev): Tokenizer: `tiktoken` when installed, otherwise `len(text) / 4` heuristic (±15%); multiply token count by configured `cost_per_1k_tokens` / `calls_per_day`. PromptLint (AryaanSheth / docs.promptlint.dev) (cost): Tokenizer: `tiktoken` when installed, otherwise `len(text) / 4` heuristic (±15%); multiply token count by configured `cost_per_1k_tokens` / `calls_per_day`
## References, paths, and commands

### Broken relative link target
- **Aliases:** `agnix (REF-002)`, `agenteval (dead-ref/broken-link)`, `agentfile-lint (D4)`, `AsItIs (broken-link)`, `ctxlint (celaldrg) (CL002)`, `isolint (stale-link-reference)`, `prompt-lint (YusufBeratZengin) (PL008)`, `remark-lint (remark-lint-are-links-valid)`
- **Severity:** error (agnix, agentfile-lint, ctxlint (celaldrg), prompt-lint (YusufBeratZengin)); warning (agenteval, AsItIs, isolint); other (not documented by tool) (remark-lint)
- **Rule:** A relative Markdown link whose target file does not exist. External URLs, bare anchors and template placeholders are normally excluded; the target is resolved relative to the containing file and/or the repository root. `AsItIs (broken-link)` also applies to the "Invalid link fragment or anchor" check.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/ref-002 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://spec.commonmark.org/
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; https://github.com/Will413028/agentfile-lint/blob/dev/README.md
  - AsItIs: https://asitis.app/rules/broken-link ; https://code.claude.com/docs/en/skills
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - isolint: https://www.npmjs.com/package/@razroo/isolint
  - prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md
  - remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Extract link targets with a Markdown AST visitor or link regex, resolve relative to the file and repo root, and check filesystem existence (or git-tracked-file membership). Tool variations: AsItIs uses mdast plus a GitHub-style slugger, `.gitmodules` for submodule paths and a root-relative fallback note, and also checks `#anchor` validity (see the anchor section); agentfile-lint checks against git-tracked files and directories; PL008 handles POSIX/Windows separators and URL-encoded paths with an `existsSync`/stat check; isolint uses a link-node visitor; remark-lint's community rule checks reachability and URL deduplication in addition to local targets.

### Circular import or reference cycle
- **Aliases:** `agnix (CC-MEM-002)`, `agentlint (Mr-afroverse) (AL-D03)`, `agentlint (kcotias) (CIRCULAR_REFERENCE)`, `agenteval (import/cycle)`, `ItsHege/agents-md-doctor (inheritance.instruction_graph_cycle)`
- **Severity:** error (agnix, agentlint (Mr-afroverse)); warning (agentlint (kcotias), agenteval, ItsHege/agents-md-doctor)
- **Rule:** An import or reference chain leads back to a file already in the chain, including a file that refers to itself.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-002 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
  - agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
  - agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/imports.ts
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Build a directed graph from `@import` tokens, Markdown references or backtick paths, then run DFS/visited-set cycle detection with bounded traversal. kcotias adds per-file-type self-reference regexes ("see CLAUDE.md" inside CLAUDE.md); ItsHege's graph validation is opt-in.

### CLAUDE.md does not import AGENTS.md
- **Aliases:** `agnix (CC-MEM-018)`, `agenteval (agent-limits/claude-ignores-agents-md)`, `AsItIs (agents-md-shadowed)`, `AsItIs (claude-local-hides-agents-md)`
- **Severity:** info (agnix, agenteval); warning (AsItIs (claude-local-hides-agents-md), AsItIs (agents-md-shadowed))
- **Rule:** A root CLAUDE.md and AGENTS.md both exist but CLAUDE.md has no `@AGENTS.md` import, so Claude Code reads AGENTS.md only if it decides to open the file; the file should import it rather than tell the agent to read it in words.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-018 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - AsItIs: https://asitis.app/rules/agents-md-shadowed ; https://asitis.app/rules/claude-local-hides-agents-md ; https://github.com/anthropics/claude-code/issues/96117
- **Implementation strategy:** Filesystem existence check for the sibling instruction files plus a raw-text/`@` import scan; agnix frames it as missing import parsing via an import graph, agenteval as a direct filesystem check plus scan. AsItIs (agents-md-shadowed): Filesystem walk up ancestor folders looking for the competing files, `@` import-chain resolution with hop limit, `realpath` symlink comparison and line-overlap ratio for near-copies; linting the AGENTS.md alone is enough AsItIs (claude-local-hides-agents-md): Ancestor-folder filesystem walk for CLAUDE-style files plus `@` import resolution in the local file; linting the AGENTS.md alone is enough

### Command selector references undeclared build project or module
- **Aliases:** `ctxlint (YawLabs) (commands/gradle-project-not-found)`, `ctxlint (YawLabs) (commands/maven-module-not-found)`
- **Severity:** error (ctxlint (YawLabs) for both rules)
- **Rule:** A Gradle task path's project part (`:a:b:task`) matches no project, included build or `buildSrc` declared in a statically readable `settings.gradle(.kts)`, or a `mvn`/`./mvnw` `-pl`/`-rf` selector matches no reactor project in a readable POM reactor.
- **Sources:**
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Tokenize the build command, statically parse `include`/`includeBuild`/renames or recursive `<module>` declarations into a closed project set, and match selectors against it (Gradle applies `NameMatcher` abbreviation resolution; Maven matches directory, POM, `artifactId` and `groupId:artifactId`). Neither tool executes the build binary.

### Glob matches no file
- **Aliases:** `ctxlint (YawLabs) (paths/glob-no-match)`
- **Severity:** error (ctxlint (YawLabs))
- **Rule:** A path containing `*` or `?` wildcards matches zero files in the project; wildcard matching is case-exact and unanchored globs do not descend into common ignore directories (`node_modules`, `.git`, `dist`, `build`, `vendor`, `.next`, `.nuxt`, `coverage`, `__pycache__`).
- **Sources:**
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#31-paths--file-reference-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Extract glob tokens from text, run a filesystem glob walker with explicit ignore prefixes and case-sensitive matching, and report an empty match set.

### Hard-coded personal home path
- **Aliases:** `agnix (XP-003)`, `ctxlint (celaldrg) (CL007)`, `kriskimmerle/agentsmd (AG15)`
- **Severity:** warning (agnix, ctxlint (celaldrg), kriskimmerle/agentsmd)
- **Rule:** Files agents load should not hard-code one person's home directory (`/Users/<name>/`, `/home/<name>/`, `C:\Users\<name>\`): the path resolves on no other machine and names its author.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xp-003 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://agentskills.io/specification
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-best-practices-ag14-ag18
- **Implementation strategy:** Regex for `/Users/<name>`, `/home/<name>` and `C:\Users\<name>` in prose or inline code. agnix skips placeholders and generic Markdown files; kriskimmerle/agentsmd uses a simpler leading-slash/drive-letter regex.

### Import chain exceeds depth limit
- **Aliases:** `agnix (CC-MEM-003)`, `agenteval (import/too-deep)`
- **Severity:** error (agnix); warning (agenteval)
- **Rule:** An `@import` chain exceeds four hops, the depth at which Claude Code stops following imports.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-003 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- **Implementation strategy:** Follow the import graph with a depth counter and flag imports beyond the fourth hop; agnix tracks depth during resolution, agenteval uses graph traversal with a depth counter.

### Invalid link fragment or anchor
- **Aliases:** `agenteval (dead-ref/broken-anchor)`, `agentlint (Mr-afroverse) (AL-F02)`, `AsItIs (broken-link)`, `markdownlint / markdownlint-cli2 (MD051)`
- **Severity:** warning (agenteval, agentlint (Mr-afroverse), AsItIs); other (not documented by tool) (markdownlint / markdownlint-cli2)
- **Rule:** A `#fragment` / `#anchor` link points at a heading or explicit anchor that does not exist in the target document. `AsItIs (broken-link)` also applies to the "Broken relative link target" check.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
  - AsItIs: https://asitis.app/rules/broken-link ; https://code.claude.com/docs/en/skills
  - markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md051
- **Implementation strategy:** Parse headings and explicit anchors, build a slug set (GitHub-style lowercasing, punctuation dropped, spaces to hyphens, `-1`/`-2` for duplicates, emoji VS16 removal), and compare every link fragment. agenteval checks fragments in the same or a linked file; AsItIs combines this with link-target existence (its rule is also listed under "Broken relative link target").

### Invalid Markdown reference definition
- **Aliases:** `agenteval (dead-ref/undefined-reference)`, `remark-lint (remark-lint-no-undefined-references)`
- **Severity:** warning (agenteval); other (not documented by tool) (remark-lint)
- **Rule:** A `[text][ref]` / reference-style link or image uses an identifier that has no corresponding `[ref]: url` definition.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-undefined-references
- **Implementation strategy:** Build a definition identifier map from `definition` nodes or a `[ref]:` regex, then report `linkReference`/`imageReference` identifiers absent from it.

### Make command without or against a Makefile
- **Aliases:** `ctxlint (celaldrg) (CL005)`, `ctxlint (YawLabs) (commands/make-target-not-found)`, `ctxlint (YawLabs) (commands/no-makefile)`
- **Severity:** error (ctxlint (celaldrg), ctxlint (YawLabs) for both rules)
- **Rule:** A documented `make <target>` names a target not declared in the nearest `GNUmakefile`/`makefile`/`Makefile`, or no such Makefile exists at or above the context file up to the project root.
- **Sources:**
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Extract `make` invocations from fences/prompts/inline code and parse target lines from the nearest Makefile. YawLabs skips `include`, `%` pattern rules, `$(...)` targets, `make -C/-f` and commands after `cd`, and separately searches ancestors for the three canonical Makefile names. celaldrg loads targets and compares set membership.

### Missing @import or reference target
- **Aliases:** `agenteval (import/missing)`, `agnix (CC-MEM-001)`, `agnix (CC-MEM-019)`, `agnix (REF-001)`, `AsItIs (broken-import)`, `ItsHege/agents-md-doctor (inheritance.referenced_instruction_missing)`
- **Severity:** error (agnix (CC-MEM-001, REF-001), agenteval); warning (agnix (CC-MEM-019), AsItIs, ItsHege/agents-md-doctor)
- **Rule:** An `@path` import, a Kiro `#[[file:...]]`/`#[[folder:...]]` reference, or an instruction-like Markdown reference names a file that does not exist (or is unreadable/symlinked); an import path whose spaces are unescaped or quoted incorrectly resolves to the wrong target and is also flagged.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-001 ; https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-019 ; https://agent-sh.github.io/agnix/docs/rules/generated/ref-001 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory ; https://geminicli.com/docs/reference/memport ; https://ampcode.com/docs/customize/agents-md ; https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions
  - AsItIs: https://asitis.app/rules/broken-import ; https://code.claude.com/docs/en/memory
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Regex/AST extraction of `@` imports and Kiro references (skipping code spans, fences, headings and quoted mentions), resolve relative to the importing file and repo root, and `stat`/git-tracked-file check the target. Variations: AsItIs traverses the import chain recursively with hop limits and detects HTML-block/trailing-punctuation failures; agnix reads `\ ` as a space and detects quoted or space-split paths; ItsHege adds repo-boundary and symlink checks to its opt-in graph validation.

### Missing referenced path or file
- **Aliases:** `agent-rules-linter (iwadjp) (broken-path)`, `agentfile-lint (R3b)`, `agentlint (kcotias) (IMPORT_PATH_NOT_FOUND)`, `agentlint (Mr-afroverse) (AL-INV01)`, `agentlint (zynx-real) (AGL202)`, `agents-md-lint (Taiizor) (AMC-PATH)`, `agents-md-lint (wzohny) (agents/broken-path)`, `agnix (CDX-AG-005)`, `agenteval (dead-ref/missing-file)`, `AsItIs (stale-path)`, `claude-md-lint / agent-lint (ktlyman) (link-path-validation)`, `ctxlint (celaldrg) (CL001)`, `ctxlint (YawLabs) (paths/directory-not-found)`, `ctxlint (YawLabs) (paths/not-found)`, `isolint (missing-file-reference)`, `ItsHege/agents-md-doctor (paths.reference_missing)`, `lintel (connor-worthen4) (PL020)`, `LintLang (H4.5)`
- **Severity:** error (agent-rules-linter, agentfile-lint in preset:strict, agents-md-lint (Taiizor), agents-md-lint (wzohny), agenteval, ctxlint (celaldrg), ctxlint (YawLabs), lintel (connor-worthen4)); warning (agnix, agentlint (kcotias), agentlint (Mr-afroverse), agentlint (zynx-real), AsItIs, claude-md-lint / agent-lint (ktlyman), isolint, ItsHege/agents-md-doctor, LintLang); other (off by default; error in preset:strict) (agentfile-lint)
- **Rule:** A path-like reference in an instruction file — backticked path, bare root-relative path, "see/refer to <path>", `Read <file>`, local link target, or a path ending in `/` — names a file or folder that does not exist. The check is existence on disk or in the git-tracked file set, resolved from the file's directory, the repo root, or both.
- **Sources:**
  - agent-rules-linter (iwadjp): https://github.com/iwadjp/agent-rules-linter/blob/main/README.md
  - agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; https://github.com/Will413028/agentfile-lint/blob/dev/README.md
  - agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/imports.ts
  - agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl202--missing-path
  - agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
  - agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-005 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://learn.chatgpt.com/guides/best-practices
  - AsItIs: https://asitis.app/rules/stale-path ; https://code.claude.com/docs/en/memory
  - claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#31-paths--file-reference-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
  - isolint: https://www.npmjs.com/package/@razroo/isolint
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
  - lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
  - LintLang: https://lintlang.ai/rules/h4.5
- **Implementation strategy:** Path-likeness heuristics (directory separator, extension allowlist, known repo prefixes) plus filesystem `stat`/`existsSync` or git-tracked-file membership, resolved from the file's folder, CWD and/or repo root. Tool variations: AsItIs uses AST inline-code extraction, `stat` from multiple bases, `.gitignore` matching and output/per-developer skip lists; agnix extracts backtick-quoted relative paths with a directory part and plain extension outside fences and emits one diagnostic per file; ktlyman adds a repo-boundary check; YawLabs checks case-exactly, reports case-only mismatches and adds rename-chain lookup plus fuzzy suggestions; celaldrg resolves from both file folder and repo root with placeholder rejection; kcotias uses an extension allowlist; zynx-real also extracts MCP `args`/`cwd`; Mr-afroverse (AL-INV01) inverts the check — it flags a claim that a path "does not exist" when `stat` shows it does; Taiizor and wzohny also check Markdown link targets (wzohny's rule is also listed under "Broken relative link target"); isolint matches basenames from a repo file walk; LintLang requires a literal relative path with directory part and excludes create/rename/remove discussions.

### Missing referenced script file
- **Aliases:** `agentlint (zynx-real) (AGL203)`
- **Severity:** error (agentlint (zynx-real))
- **Rule:** A reference to a script file (`scripts/*.sh`, `*.fish`, `*.py`) that no longer exists; error because the required workflow cannot run.
- **Sources:**
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl203--missing-script
- **Implementation strategy:** Regex for script-path references plus filesystem `stat`.

### Missing verification script in package.json
- **Aliases:** `agnix (CC-MEM-004)`, `agentlint (zynx-real) (AGL503)`, `agents-md-lint (Taiizor) (AMC-SCRIPT)`, `agents-md-lint (wzohny) (agents/npm-script)`, `agenteval (toolchain/missing-script)`, `AsItIs (dead-command)`, `claude-md-lint / agent-lint (ktlyman) (validation-command-integrity)`, `ctxlint (celaldrg) (CL004)`, `ctxlint (YawLabs) (commands/script-not-found)`, `ItsHege/agents-md-doctor (commands.mentioned_command_missing)`
- **Severity:** error (agentlint (zynx-real), agents-md-lint (wzohny), agenteval, claude-md-lint / agent-lint (ktlyman), ctxlint (celaldrg), ctxlint (YawLabs), ItsHege/agents-md-doctor); warning (agnix, agents-md-lint (Taiizor), AsItIs)
- **Rule:** A documented npm/pnpm/yarn/bun run command or lifecycle shorthand names a script that is not defined in a `package.json` (and the analogous validation command does not resolve to a real script, target or file).
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-004 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl503--missing-package-script
  - agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
  - agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - AsItIs: https://asitis.app/rules/dead-command ; https://code.claude.com/docs/en/memory
  - claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Extract `npm run`, `pnpm`/`yarn`/`bun` command tokens from inline code, shell fences or prompts, parse `package.json#scripts` along the ancestor chain (or the adjacent/root/nearest file), and check set membership. Variations: YawLabs also handles npm pseudo-shorthands and dependency-bin resolution; AsItIs walks up and three folders down and separately checks Makefile targets; ktlyman resolves against package scripts, Makefile targets and the filesystem and additionally inspects failure suppression; ItsHege includes workspace packages and reports `scope_ambiguous` when a script exists in another package; agenteval uses the lockfile to infer the package manager.

### Reference or link resolves outside project root
- **Aliases:** `agentlint (kcotias) (RELATIVE_LINK_OUTSIDE_REPO)`, `AsItIs (import-outside-root)`, `AsItIs (link-outside-root)`
- **Severity:** warning (agentlint (kcotias), AsItIs (import-outside-root)); info (AsItIs (link-outside-root))
- **Rule:** An `@import`, Kiro file reference, Markdown link or backticked path resolves outside the project (home-folder path, `~`, or excessive `../` traversal), so the tool does not read it and the reference cannot be checked.
- **Sources:**
  - agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/links.ts
  - AsItIs: https://asitis.app/rules/import-outside-root ; https://asitis.app/rules/link-outside-root ; https://code.claude.com/docs/en/memory
- **Implementation strategy:** Resolve `@`/link/path tokens with `realpath` normalization and a project-root boundary check; kcotias counts `(?:\.\./){3,}` segments with a regex that skips code blocks; AsItIs reports unchecked links as notes.

### Referenced steering target cannot be linted
- **Aliases:** `AsItIs (unlinted-steering-target)`
- **Severity:** error (AsItIs)
- **Rule:** A steering file AsItIs could not lint although agent tools load it: a CLAUDE.md/AGENTS.md that is a symlink to a non-Markdown file or to a file outside the project, or an `@import` of a non-Markdown text file such as `@notes.txt`.
- **Sources:**
  - AsItIs: https://asitis.app/rules/unlinted-steering-target ; https://code.claude.com/docs/en/memory
- **Implementation strategy:** Filesystem `stat`/`realpath` on symlink targets plus extension checks; parse `@import` tokens, resolve targets and check extensions/root boundary.

### Repo grounding: instructions must reference a real toolchain artifact
- **Aliases:** `claude-md-lint / agent-lint (ktlyman) (repo-grounding)`
- **Severity:** info (claude-md-lint / agent-lint (ktlyman))
- **Rule:** Instructions must reference the repository's real toolchain — a command, file, directory or manifest; waived under `--scope machine`.
- **Sources:**
  - claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- **Implementation strategy:** Tokenize instruction text and check for at least one resolvable repo artifact via source-graph lookup and filesystem `stat`.

### Spec reference does not match mapped spec heading
- **Aliases:** `agentfile-lint (R3c)`
- **Severity:** other (configuration-dependent) (agentfile-lint)
- **Rule:** A `§N` reference in an instruction file does not match a numbered heading in the mapped spec document; requires a specs mapping (single tracked file or glob).
- **Sources:**
  - agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; https://github.com/Will413028/agentfile-lint/blob/dev/README.md
- **Implementation strategy:** Section-reference regex plus a Markdown numbered-heading parser over the mapped spec files.

### Stale reference to a referenced file
- **Aliases:** `agenteval (drift/stale-reference)`, `ctxlint (YawLabs) (staleness/aging)`, `ctxlint (YawLabs) (staleness/stale)`
- **Severity:** warning (agenteval, ctxlint (YawLabs) (staleness/stale)); info (ctxlint (YawLabs) (staleness/aging))
- **Rule:** A file referenced by an instruction has changed in git substantially after the instruction file's last change — more than 7 days later (agenteval), or with the context file 30+ days old (stale) / 14–30 days old (aging) while referenced paths have later commits. This is the git-activity staleness check for a context file whose own last commit is 14 to 30+ days old while the paths it references have strictly later commits.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#33-staleness--freshness-detection ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Resolve referenced paths (`./`, `../`, `@` imports), compare git history/mtime of the instruction file with per-path commit activity. agenteval uses a 7-day threshold; YawLabs uses `git rev-list <hash>..HEAD -- <path>` with 30-day and 14–30-day windows and skips shallow clones. Query the context file's own last commit date from git history, count per-path commits strictly after it, and apply the 14-day and 30-day thresholds.

### Tool or package manager does not match repository metadata
- **Aliases:** `agenteval (toolchain/absent-tool)`, `agenteval (toolchain/wrong-package-manager)`, `agentlint (zynx-real) (AGL502)`, `agentlint (zynx-real) (AGL601)`, `agentlint (zynx-real) (AGL603)`, `ctxlint (YawLabs) (commands/npx-not-in-deps)`, `ctxlint (YawLabs) (commands/package-json-missing)`, `ctxlint (YawLabs) (commands/tool-not-found)`
- **Severity:** warning (agenteval, agentlint (zynx-real), ctxlint (YawLabs) (commands/npx-not-in-deps, commands/tool-not-found)); info (ctxlint (YawLabs) (commands/package-json-missing))
- **Rule:** A documented command's tool or package manager disagrees with the repository's metadata: a manager that is not the one in the lockfile/`packageManager` field, a tool that is absent from `dependencies`/`devDependencies` and `node_modules/.bin`, an executable not found on `PATH`, or a tool used without its required metadata file (`Cargo.toml`, `go.mod`, Python metadata). The info rule surfaces the silent validation skip when no `package.json` can be loaded but commands were present.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl502--unknown-command ; https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl601--package-manager-conflict ; https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl603--tooling-mismatch
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Extract command head tokens, then compare against lockfile/`packageManager` inference, parsed `package.json` dependency maps and `node_modules/.bin` across ancestors, `PATH` lookup, or required metadata-file presence. Variations: zynx-real adds fuzzy misspelling suggestions and maps tools to metadata files; YawLabs uses a bin→package alias map and emits a file-level info diagnostic on JSON parse failure.

### Undocumented CLI subcommand
- **Aliases:** `ctxlint (YawLabs) (commands/unknown-subcommand)`
- **Severity:** error (ctxlint (YawLabs))
- **Rule:** A documented invocation of the project's own `package.json#bin` binary uses a subcommand the CLI does not implement; unknown args can fall through to stdio-server startup and hang.
- **Sources:**
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** Build the owned-bin set from `package.json#bin`, scan shell fences/prompts/inline backticks for invocations, and statically parse the bin entry file for closed subcommand sets (Commander `.command()` literals/aliases or closed `process.argv[2]` dispatch), bailing on open dispatch; never execute the binary.

### Partly read instruction-file variants
- **Aliases:** `AsItIs (agents-md-unread-variant)`
- **Severity:** info (AsItIs (agents-md-unread-variant))
- **Rule:** Detects `AGENTS.override.md`, `AGENTS.local.md` or `.agents/*.md` files. Codex reads `AGENTS.override.md` in place of AGENTS.md; Claude Code never reads any of these. The note says which agents load the file so nobody assumes it applies everywhere.
- **Sources:**
  - AsItIs: https://asitis.app/rules/agents-md-unread-variant ; https://learn.chatgpt.com/docs/agent-configuration/agents-md
- **Implementation strategy:** AsItIs: Filesystem glob for the variant filenames and a lookup table of which agents read each variant; report as a note with that list. AsItIs (agents-md-unread-variant): Filesystem glob for the variant filenames and a lookup table of which agents read each variant; report as a note with that list

### Duplicate import or path reference
- **Aliases:** `agnix (REF-003)`, `agentlint (kcotias) (DUPLICATE_IMPORT)`
- **Severity:** info (agentlint (kcotias) (DUPLICATE_IMPORT), agnix (REF-003))
- **Rule:** Each `@import` path SHOULD appear only once per file. Detection: Extract @imports, normalize paths (strip `./` prefix), flag duplicates.
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/ref-003 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
  - agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/imports.ts
- **Implementation strategy:** agnix: Markdown link/import parser + import graph traversal. Strategy inferred from the documented detection logic; no per-rule source code is published. agnix (REF-003): Markdown link/import parser + import graph traversal agentlint (kcotias) (DUPLICATE_IMPORT): Collect path occurrences in a `Map<string, number[]>` using the same path regex and extension filter, skipping code blocks

### Tool-specific or inert content
- **Aliases:** `agnix (XP-001)`
- **Severity:** info (agnix (XP-001))
- **Rule:** AGENTS.md SHOULD NOT rely on content that only some of its readers use. Detection: In AGENTS.md, AGENTS.local.md and AGENTS.override.md, outside code and outside sections marked as tool-specific (`## Claude Code Specific`, `<!-- Claude Specific -->`): hook definitions (`type:`/`event:` with a Claude Code hook event), `context: fork`, `agent:`, `allowed-tools:`, and `@path` references. `@path` references are not reported when every selected tool expands them (Amp, Copilot, Claude Code).
- **Sources:**
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xp-001 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://ampcode.com/docs/customize/agents-md ; https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions ; https://code.claude.com/docs/en/skills
- **Implementation strategy:** agnix: YAML frontmatter parser (extract leading --- block, parse mapping, validate keys/types) + Markdown link/import parser + import graph traversal. Strategy inferred from the documented detection logic; no per-rule source code is published. agnix (XP-001): YAML frontmatter parser (extract leading --- block, parse mapping, validate keys/types) + Markdown link/import parser + import graph traversal

### Undocumented toolchain
- **Aliases:** `agenteval (toolchain/undocumented)`
- **Severity:** info (agenteval (toolchain/undocumented))
- **Rule:** The repo has a linter, type checker or test script that no instruction file tells the agent how to run.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- **Implementation strategy:** agenteval: package.json/Makefile/linter-config parsing + cross-file text search. agenteval (toolchain/undocumented): package.json/Makefile/linter-config parsing + cross-file text search

### Verification exit status masked
- **Aliases:** `ctxlint (YawLabs) (commands/exit-status-masked)`
- **Severity:** warning (ctxlint (YawLabs) (commands/exit-status-masked))
- **Rule:** A verifier (`tsc`, `eslint`, `vitest`, `pytest`, `cargo test`, …) heads a pipeline whose last stage is a filter/pager (`head`, `grep`, `tail`, …), followed by a success-announcing `echo`/`printf` or a read of `$?`, with no `set -o pipefail`. The success claim therefore cannot fail.
- **Sources:**
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- **Implementation strategy:** ctxlint (YawLabs): Shell-tokenize each fenced/prompt command, classify first and last pipeline stages against fixed verifier/filter word sets, scan following lines for success-claim regexes, and track `set -o pipefail` scope via the Markdown fence mask. ctxlint (YawLabs) (commands/exit-status-masked): Shell-tokenize each fenced/prompt command, classify first and last pipeline stages against fixed verifier/filter word sets, scan following lines for success-claim regexes, and track `set -o pipefail` scope via the Markdown fence mask

### Undefined step reference
- **Aliases:** `isolint (undefined-step-reference)`
- **Severity:** warning (isolint (undefined-step-reference))
- **Rule:** Flags references like `Step 5` when no such step is defined anywhere in the harness. Severity: warn.
- **Sources:**
  - isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Cross-file aggregation of `## Step N`/`## Block X` headings, then regex reference resolution against the set. isolint (undefined-step-reference): Cross-file aggregation of `## Step N`/`## Block X` headings, then regex reference resolution against the set

### Windows-style backslash paths
- **Aliases:** `Vale — Prompts style (Prompts.Paths)`
- **Severity:** error (Vale — Prompts style (Prompts.Paths))
- **Rule:** A path in instruction text uses backslashes; use forward slashes even on Windows so the path reads correctly across tools and platforms.
- **Sources:**
  - Vale — Prompts style: https://vale.sh/explorer/Prompts ; upstream: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#avoid-windows-style-paths
- **Implementation strategy:** Vale `existence` rule with backslash-path regex tokens over the raw scope. Distinct from "Hard-coded personal home path" (which flags one person's home directory) and from "Missing referenced path or file" (which tests existence): this flags the separator style regardless of whose path it is.

### Dead external URL
- **Aliases:** `remark-lint (remark-lint-no-dead-urls)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** An external HTTP(S) link in the document is no longer alive.
- **Sources:**
  - remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** mdast `link` visitor that performs HTTP status requests (network I/O); unlike "Broken relative link target" this checks remote reachability rather than local file existence.
## Instruction and prompt quality

### Contradictory directives across files
- **Aliases:** `agent-rule-conflicts (al1re3a) (ARC001)`, `agentlint (Mr-afroverse) (AL-CONF01)`, `agnix (XP-004)`, `agnix (XP-005)`, `AsItIs (cross-file-contradiction)`, `AsItIs (nested-contradiction)`, `claude-md-lint / agent-lint (ktlyman) (instruction-contradictions)`, `ctxlint (YawLabs) (contradictions/conflict)`, `jamesmhall/ailint (AIL300)`, `malmichaels-gif/agent-instructions-kit (check.cross-file-consistency)`, `promptlint (scottconverse) (PL072)`
- **Severity:** error (agent-rule-conflicts (al1re3a) (ARC001); claude-md-lint / agent-lint (ktlyman) (instruction-contradictions)); warning (agentlint (Mr-afroverse) (AL-CONF01); agnix (XP-004); agnix (XP-005); AsItIs (cross-file-contradiction); ctxlint (YawLabs) (contradictions/conflict); jamesmhall/ailint (AIL300); promptlint (scottconverse) (PL072)); info (AsItIs (nested-contradiction)); other (malmichaels-gif/agent-instructions-kit (check.cross-file-consistency) — not documented by tool)
- **Rule:** Two instruction files that are loaded together for one agent, mirrored for different agents, or nested (a subfolder file loaded on top of an ancestor) issue opposing directives for the same subject or action: "always X" in one file against "never X"/"do not X" in another, one file allowing a tool that another forbids, or mutually exclusive choices of package manager, test framework, formatter, or style option. Affirmative and negative statements about the same topic without an explicit priority also count. Checks differ in scope: some compare any pair of files in one lint run, some require the files to have a directory-containment or mirroring relationship, and some cover a prohibition on one surface against an instruction on another. Self-contradiction inside a single file is a separate check.
- **Sources:** agent-rule-conflicts (al1re3a): https://github.com/al1re3a/agent-rule-conflicts/blob/main/README.md ; agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xp-004 ; https://agent-sh.github.io/agnix/docs/rules/generated/xp-005 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://docs.github.com/en/copilot/concepts/prompting/response-customization ; https://code.visualstudio.com/docs/agent-customization/custom-instructions ; AsItIs, agnix: https://code.claude.com/docs/en/memory ; AsItIs: https://asitis.app/rules/cross-file-contradiction ; https://asitis.app/rules/nested-contradiction ; https://learn.chatgpt.com/docs/agent-configuration/agents-md ; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md ; ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#37-contradictions--cross-file-conflicts ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json ; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/consistency/AIL300.md ; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#check ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** Shared mechanism: extract directive/imperative lines, normalize subject and action (case, punctuation, emphasis, list markers), classify each as requirement or prohibition, and compare opposite-polarity pairs. Tool variations: AsItIs uses a Markdown AST plus a polarity lexicon and requires both files in one run; nested-contradiction walks ancestor folders for the same file kind; agnix does raw-text regex/line scans over conflicting command- and tool-vocabulary lists; ctxlint (YawLabs) extracts "use/prefer X" directives within nine fixed category vocabularies and only compares files whose directories contain one another; agent-rule-conflicts (al1re3a) uses modal-line regex, inline-command normalization and a similarity threshold; jamesmhall/ailint fingerprints normalized rule items across all discovered guidance files; ktlyman and Mr-afroverse normalize statements across the source graph; malmichaels-gif does a multi-file normalized rule comparison; scottconverse reuses its PL013 contradiction engine over all messages with a lower confidence threshold.

### Contradictory directives within a file
- **Aliases:** `agenteval (anti-pattern/contradictory-rules)`, `agentlint (kcotias) (XP_CONFLICTING_PACKAGE_MANAGER)`, `agentlint (kcotias) (XP_CONFLICTING_STYLE_DIRECTIVES)`, `agentlint (kcotias) (XP_CONFLICTING_TEST_FRAMEWORK)`, `agentlint (zynx-real) (AGL602)`, `aiproof (AIP001)`, `aiproof (AIP004)`, `AsItIs (contradiction)`, `kriskimmerle/agentsmd (AG11)`, `prompt-lint (YusufBeratZengin) (PL003)`, `PromptLint (brixsoftworks) (CONF001)`, `promptlint (scottconverse) (PL013)`, `Vale — Prompts style (Prompts.Contradiction)`
- **Severity:** error (agenteval (anti-pattern/contradictory-rules)); warning (agentlint (kcotias) (XP_CONFLICTING_PACKAGE_MANAGER); agentlint (kcotias) (XP_CONFLICTING_STYLE_DIRECTIVES); agentlint (zynx-real) (AGL602); aiproof (AIP001); aiproof (AIP004); AsItIs (contradiction); kriskimmerle/agentsmd (AG11); prompt-lint (YusufBeratZengin) (PL003); PromptLint (brixsoftworks) (CONF001); promptlint (scottconverse) (PL013); Vale — Prompts style (Prompts.Contradiction)); info (agentlint (kcotias) (XP_CONFLICTING_TEST_FRAMEWORK))
- **Rule:** Two lines in the same prompt or instruction file give the same instruction with opposite polarity: "always X" vs "never X", "do X" vs "do not X", "use semicolons" vs "no semicolons", "concise" vs "detailed", or two mutually exclusive package managers, test runners, or tone directives. The check is scoped to one document; contradictions between files are a separate check.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/crossPlatform.ts (`XP_CONFLICTING_PACKAGE_MANAGER`) ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/crossPlatform.ts (`XP_CONFLICTING_TEST_FRAMEWORK`) ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/crossPlatform.ts (`XP_CONFLICTING_STYLE_DIRECTIVES`) ; agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl602--contradictory-instruction ; aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP001.md ; https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP004.md ; AsItIs: https://asitis.app/rules/contradiction ; https://code.claude.com/docs/en/memory ; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13 ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; Vale — Prompts style: https://vale.sh/explorer/Prompts ; https://developers.openai.com/cookbook/examples/gpt4-1_prompting_guide
- **Implementation strategy:** Shared mechanism: normalize lines/sentences for case and punctuation, classify polarity, and match opposite forms of the same normalized subject or action. Tool variations: AsItIs uses a Markdown AST with section context and a polarity lexicon (treating "Don'ts"/"Anti-patterns" headings as negative); agenteval pairs always/never regexes and extracts the conflicting token; kcotias uses per-topic affirmative/negative regex pairs or package-manager/test-framework occurrence counters; zynx-real classifies imperative lines by polarity and normalizes subjects; aiproof uses a curated contradiction-pair table plus tone antonym pairs; YusufBeratZengin exact-matches opposing pairs by normalized object and qualifier scope; brixsoftworks detects both members of curated contradiction pairs; scottconverse computes topical keyword overlap and contradictory polarity; Vale is a YAML consistency-style rule comparing instruction sentences against earlier ones.

### Duplicate instruction within a file
- **Aliases:** `aiproof (AIP010)`, `AsItIs (duplicate-rule)`, `jamesmhall/ailint (AIL103)`, `kriskimmerle/agentsmd (AG16)`, `prompt-lint (YusufBeratZengin) (PL002)`, `promptlint (scottconverse) (PL023)`, `PromptLint (brixsoftworks) (EFF001)`, `isolint (perf-repeated-instruction-block)`, `isolint (perf-duplicated-output-requirement)`, `isolint (perf-step-restates-prior-step)`, `isolint (perf-structured-output-explanation)`
- **Severity:** warning (AsItIs (duplicate-rule); kriskimmerle/agentsmd (AG16); prompt-lint (YusufBeratZengin) (PL002); promptlint (scottconverse) (PL023); PromptLint (brixsoftworks) (EFF001)); info (jamesmhall/ailint (AIL103)); other (aiproof (AIP010) — conflicting documented levels: info and warning); other (advisory check; no severity level documented) (isolint (perf-repeated-instruction-block), isolint (perf-duplicated-output-requirement), isolint (perf-step-restates-prior-step), isolint (perf-structured-output-explanation))
- **Rule:** The same instruction, rule, or near-equivalent phrasing appears more than once inside a single file or prompt: exact repeats, case/list-marker/emphasis-normalized repeats, or duplicate sentences/lines after stop-word filtering. Severity can depend on placement (e.g. warning in one section, note under unrelated headings). Duplication between different files is a separate check. The repeated unit can also be an output contract or a step that restates a prior step, wasting tokens and risking divergent edits.
- **Sources:** aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP010.md ; AsItIs: https://asitis.app/rules/duplicate-rule ; https://code.claude.com/docs/en/memory ; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL103.md ; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-best-practices-ag14-ag18 ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** Shared mechanism: normalize text (case, list markers, emphasis, backticks, leading article, punctuation, stopwords), optionally join wrapped lines, then compare within the document against a similarity or occurrence threshold. Tool variations: AsItIs uses a Markdown AST for section context plus sibling-heading heuristics and word-count gating; jamesmhall/ailint tokenizes with stopword stripping and fuzzy/token-set similarity; kriskimmerle/agentsmd normalizes lines and counts repeats with a ≥3 threshold; YusufBeratZengin uses line shingles and Jaccard similarity with fenced code excluded; scottconverse normalizes phrases and counts occurrences against `repetition_threshold`; brixsoftworks segments sentences and uses word-overlap/Jaccard at 0.8; aiproof compares normalized instruction lines via a similarity metric/paraphrase table and can autofix by deleting duplicates. Additionally, checks may compare across messages, require a minimum word/length threshold, treat an output contract stated twice as a repeat, autofix by deleting duplicate exact lines, and remain advisory only.

### Hedging or weakening language in directives
- **Aliases:** `agentlint (kcotias) (HEDGING_LANGUAGE)`, `agentlint (kcotias) (WEAK_LANGUAGE_IN_CRITICAL)`, `agnix (PE-004)`, `isolint (implicit-conditional)`, `isolint (soft-imperative)`, `malmichaels-gif/agent-instructions-kit (ambiguous-hedge)`, `promptlint (M-Ashrey) (hedging)`, `Vale — Prompts style (Prompts.Imperative)`, `Vale — Voices style (Direct.Hedging)`, `slopless (hedge-stacking)`
- **Severity:** error (Vale — Voices style (Direct.Hedging)); warning (agentlint (kcotias) (HEDGING_LANGUAGE); agentlint (kcotias) (WEAK_LANGUAGE_IN_CRITICAL); agnix (PE-004); isolint (implicit-conditional); isolint (soft-imperative); malmichaels-gif/agent-instructions-kit (ambiguous-hedge); promptlint (M-Ashrey) (hedging); Vale — Prompts style (Prompts.Imperative)); other (not documented by tool) (slopless (hedge-stacking))
- **Rule:** Non-committal or advisory phrasing softens a directive into a suggestion: words and phrases such as "try to", "should", "could", "might", "perhaps", "maybe", "consider", "if possible", "when appropriate", "as needed", "it would be nice", "ideally", "make sure to" or "you should". Some checks apply to all instruction lines, some only inside Constraints/Rules/Critical sections where weak language is most damaging; implicit conditionals that a weak model may ignore are included.
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/language.ts (`HEDGING_LANGUAGE`) ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts (`WEAK_LANGUAGE_IN_CRITICAL`) ; agentlint, Vale — Prompts style: https://www.rfc-editor.org/rfc/rfc2119 ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/pe-004 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory ; https://cursor.com/docs/rules ; https://learn.chatgpt.com/guides/best-practices ; https://docs.cline.bot/customization/cline-rules ; isolint: https://www.npmjs.com/package/@razroo/isolint ; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged ; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md ; Vale — Prompts style: https://vale.sh/explorer/Prompts ; https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#be-clear-and-direct ; Vale — Voices style: https://vale.sh/explorer/Voices; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Shared mechanism: curated phrase/regex dictionaries over prose lines, skipping code, frontmatter and questions; report each matched hedge with its line. slopless (hedge-stacking) adds an adjacent-hedge regex for stacked hedges such as "might perhaps". Tool variations: kcotias uses per-line regex lists with shared code/frontmatter masks, and for weak-language-in-critical enters/exits critical sections by heading regex first; agnix combines line counting with a phrase dictionary; isolint tokenizes/splits sentences and exempts sentences ending in `?`; M-Ashrey does a case-insensitive line scan with a curated list; brixsoftworks-style pairs are not used here; Vale rules are YAML `existence` rules (Prompts.Imperative at `scope: sentence`, Direct.Hedging with hedge-word regex tokens).

### Missing constraints and boundaries
- **Aliases:** `agentlint (kcotias) (AGENT_MISSING_CONSTRAINTS)`, `LintLang (H2)`, `malmichaels-gif/agent-instructions-kit (check.boundary-constraints)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (output-length-missing)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (specificity-constraints)`, `PromptLint (brixsoftworks) (STRUCT003)`, `promptlint (scottconverse) (PL062)`, `promptlint (scottconverse) (PL080)`
- **Severity:** error (LintLang (H2)); warning (promptlint (scottconverse) (PL080), promptlint (scottconverse) (PL062)); info (agentlint (kcotias) (AGENT_MISSING_CONSTRAINTS); PromptLint (AryaanSheth / docs.promptlint.dev) (output-length-missing); PromptLint (AryaanSheth / docs.promptlint.dev) (specificity-constraints); PromptLint (brixsoftworks) (STRUCT003)); other (malmichaels-gif/agent-instructions-kit (check.boundary-constraints) — not documented by tool)
- **Rule:** A prompt, agent section, or instruction file provides no constraints on what the model must not do, no boundaries or permission limits, no termination/stop conditions, or no output-length/scope limit. Variants require a constraint keyword such as `NEVER`, `MUST NOT`, `avoid`, `limit to`, or explicit boundary wording; if the file is long enough that agents need explicit limits, the absence is flagged.
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/agents.ts (`AGENT_MISSING_CONSTRAINTS`) ; LintLang: https://lintlang.ai/rules/h2 ; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#check ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/output-length-missing.html ; https://docs.promptlint.dev/rules/specificity-constraints.html ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** Shared mechanism: detect task text, then absence-scan for constraint/limit/boundary vocabulary. Tool variations: kcotias splits agent sections, counts non-empty lines and applies a constraint-keyword regex; LintLang uses regex phrase classes over prompt segments, same-sentence bound detection and host-tool constraints; malmichaels-gif checks negative-constraint wording inside a Boundaries section; Aryaan uses a task-verb presence check plus an absence regex for length or "what NOT to do" phrasing; brixsoftworks gates on word count then scans for `must`/`avoid`/`limit to`; scottconverse gates on token count and scans for negative-constraint language (`do not`, `never`, `must not`, `avoid`, `refuse to`). promptlint (scottconverse) (PL080): Regex for conditional patterns followed within 3 sentences by a regex check for enforcement language

### Missing examples
- **Aliases:** `jamesmhall/ailint (AIL101)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (specificity-examples)`, `promptlint (scottconverse) (PL073)`, `reaatech/agents-md-kit (incomplete-examples)`
- **Severity:** warning (reaatech/agents-md-kit (incomplete-examples)); info (jamesmhall/ailint (AIL101); PromptLint (AryaanSheth / docs.promptlint.dev) (specificity-examples); promptlint (scottconverse) (PL073))
- **Rule:** A complex instruction or a section named "Examples" provides no concrete example, demonstration, or few-shot case; or the examples present only cover the success path and omit error/failure cases. Length gates are common (e.g. prompts over a token threshold, or any complex instruction).
- **Sources:** jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL101.md ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/specificity-examples.html ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md
- **Implementation strategy:** Shared mechanism: absence scan for example markers (fenced blocks, "for example", "e.g.", `Input:...Output:` pairs) after a complexity gate. Tool variations: jamesmhall/ailint walks the Markdown AST to the Examples heading and inspects its body for code fences or enumerated cases; scottconverse uses a token-count gate plus regex; Aryaan uses an absence regex for example markers; reaatech classifies example subsections by success vs error markers.

### Missing output-format specification
- **Aliases:** `aiproof (AIP002)`, `isolint (multiple-output-formats)`, `isolint (output-format-no-example)`, `LintLang (H6)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (output-format-missing)`, `PromptLint (brixsoftworks) (STRUCT002)`, `promptlint (scottconverse) (PL022)`, `promptlint (scottconverse) (PL082)`, `aiproof (AIP013)`
- **Severity:** warning (aiproof (AIP002); isolint (multiple-output-formats); isolint (output-format-no-example); PromptLint (AryaanSheth / docs.promptlint.dev) (output-format-missing); PromptLint (brixsoftworks) (STRUCT002); promptlint (scottconverse) (PL022); promptlint (scottconverse) (PL082)); other (LintLang (H6) — mixed documented levels: INFO–MEDIUM); info (aiproof (AIP013))
- **Rule:** A prompt asks for structured output or asserts a format without specifying how the result should be formatted, or gives no schema, template, field list, or example for the requested format. Also covers competing output-format instructions (two formats in one step) and missing format/version markers in a template contract.
- **Sources:** aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP002.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; LintLang: https://lintlang.ai/rules/h6 ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/output-format-missing.html ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP013.md
- **Implementation strategy:** Shared mechanism: detect a format-request phrase (JSON, XML, YAML, CSV, markdown, list, table), then check for a concrete format contract nearby (schema, template, field list, example) and for conflicting formats. Tool variations: aiproof detects format-request phrases and checks for code fences, JSON literals or schema text; scottconverse PL022 is a simple keyword absence scan and PL082 requires schema indicators within 10 lines; Aryaan uses an absence regex/keyword scan; brixsoftworks gates on word count then scans for format keywords; isolint uses format-request regex plus a windowed search for fence/schema/field-list nodes, and flags two recognized formats in one sentence/step; LintLang strips code spans/fences, regex-counts format keywords and reports conflicts or missing contract signals. aiproof (AIP013) uses regex format-request triggers plus presence checks for example markers, fenced blocks and literal object/tag syntax.

### Missing required section
- **Aliases:** `agnix (AGM-004)`, `agnix (AGM-007)`, `agnix (CDX-AG-006)`, `agnix (GM-003)`, `agentlint (kcotias) (MISSING_COMMANDS)`, `agents-md-lint (Taiizor) (AGM-002)`, `agents-md-lint (wzohny) (agents/verification-gate)`, `claude-md-lint / agent-lint (ktlyman) (validation-commands)`, `ginkgocreate/katalint (KTL102)`, `ItsHege/agents-md-doctor (structure.required_sections)`, `jamesmhall/ailint (AIL003)`, `kriskimmerle/agentsmd (AG09)`, `kriskimmerle/agentsmd (AG17)`, `malmichaels-gif/agent-instructions-kit (check.executable-commands)`, `malmichaels-gif/agent-instructions-kit (check.required-sections)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (structure-sections)`, `PromptLint (brixsoftworks) (STRUCT001)`, `PromptLint (brixsoftworks) (STRUCT004)`, `promptlint (scottconverse) (PL084)`, `agentfile-lint (R2)`, `claude-md-lint / agent-lint (ktlyman) (security-invariants)`, `claude-md-lint / agent-lint (ktlyman) (common-tasks)`, `claude-md-lint / agent-lint (ktlyman) (gotchas-and-constraints)`, `claude-md-lint / agent-lint (ktlyman) (testing-guidance)`, `reaatech/agents-md-kit (missing-pii-mention)`, `reaatech/agents-md-kit (missing-observability-logging)`, `markdownlint / markdownlint-cli2 (MD043)`, `agents-md-lint (Taiizor) (AMC-CMD)`
- **Severity:** error (claude-md-lint / agent-lint (ktlyman) (validation-commands); ginkgocreate/katalint (KTL102)); warning (reaatech/agents-md-kit (missing-observability-logging), reaatech/agents-md-kit (missing-pii-mention), agentlint (kcotias) (MISSING_COMMANDS), agents-md-lint (Taiizor) (AMC-CMD); agents-md-lint (wzohny) (agents/verification-gate); ItsHege/agents-md-doctor (structure.required_sections); jamesmhall/ailint (AIL003); kriskimmerle/agentsmd (AG09); kriskimmerle/agentsmd (AG17); PromptLint (AryaanSheth / docs.promptlint.dev) (structure-sections); PromptLint (brixsoftworks) (STRUCT001); PromptLint (brixsoftworks) (STRUCT004)); info (claude-md-lint / agent-lint (ktlyman) (testing-guidance), claude-md-lint / agent-lint (ktlyman) (gotchas-and-constraints), claude-md-lint / agent-lint (ktlyman) (common-tasks), claude-md-lint / agent-lint (ktlyman) (security-invariants), agnix (AGM-004); agnix (AGM-007); agnix (CDX-AG-006); agnix (GM-003)); other (agentfile-lint (R2), agents-md-lint (Taiizor) (AGM-002) — warn/info depending on sub-check; malmichaels-gif/agent-instructions-kit (check.executable-commands) — not documented by tool; malmichaels-gif/agent-instructions-kit (check.required-sections) — not documented by tool; promptlint (scottconverse) (PL084) — not documented by tool); other (not documented by tool) (markdownlint / markdownlint-cli2 (MD043))
- **Rule:** A guidance file lacks a section or content that consumers expect: project context/overview, build/test/lint/verification commands, an explicit objective or action, a Task/Context/Output structure, a Mission and Local dev commands section, recommended Setup/Testing/Project Structure/Code Style/Git Workflow/Boundaries sections, or a repository language/framework mention. Also covers a required section that exists but contains no executable commands. This is about completeness of instruction content, not Markdown formatting; one rule enforces an exact, ordered heading structure (with optional/repeating/regex-level markers) rather than just named sections.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/agm-004 ; https://agent-sh.github.io/agnix/docs/rules/generated/agm-007 ; https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-006 ; https://agent-sh.github.io/agnix/docs/rules/generated/gm-003 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://agents.md/ ; https://docs.github.com/en/copilot/concepts/prompting/response-customization ; https://ampcode.com/docs/customize/agents-md ; https://learn.chatgpt.com/guides/best-practices ; https://geminicli.com/docs/reference/configuration ; https://geminicli.com/docs/cli/gemini-md ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/structure.ts (`MISSING_COMMANDS`) ; https://code.claude.com/docs/en/best-practices ; https://howborisusesclaudecode.com/ ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint ; https://github.com/agent-sh/agnix ; agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md ; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md ; ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/KTL102-missing-verification-command.md ; ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md ; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/structural/AIL003.md ; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13 ; https://github.com/kriskimmerle/agentsmd#-best-practices-ag14-ag18 ; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#check ; https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/ ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/structure-sections.html ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/README.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md043
- **Implementation strategy:** Shared mechanism: compare the set of headings/sections present against a configured or documented required list, or absence-scan for command/action vocabulary. Tool variations: agnix uses path glob plus filesystem/git checks and raw-text scans, inferring strategy from documented detection logic; kcotias uses regex indicators for package managers, test/build tools and shell fences; ktlyman uses a command-pattern regex; katalint looks up a verification heading and checks command vocabulary in it; wzohny does a case-insensitive keyword/command regex over prose and code spans; Taiizor, ItsHege and jamesmhall/ailint use Markdown AST heading-set comparison (ItsHege matches case-insensitively by substring); kriskimmerle uses heading extraction plus a keyword dictionary for languages/frameworks; malmichaels-gif uses heading-set and inline/fenced code extraction; Aryaan scans for section tags/headers and can auto-fix by inserting scaffold tags; brixsoftworks gates on word count then scans for imperative verbs or format keywords; scottconverse PL084 has no published algorithm (placeholder extraction plus scope/validation/reporting presence would be needed). agentfile-lint (R2): Markdown heading/AST parser + config-driven section-shape validation; agents-md-lint (Taiizor) (AMC-CMD): Markdown AST inline/fenced-code extraction plus shell-command prefix detection claude-md-lint / agent-lint (ktlyman) (security-invariants): Keyword/section presence check for secret-handling guidance in instruction text claude-md-lint / agent-lint (ktlyman) (common-tasks): Heading/keyword detection for workflow and playbook sections claude-md-lint / agent-lint (ktlyman) (gotchas-and-constraints): Heading/keyword detection for "gotchas"/"constraints"/"pitfalls" sections claude-md-lint / agent-lint (ktlyman) (testing-guidance): Compare testing-section content volume/keywords against a bare command-list baseline reaatech/agents-md-kit (missing-pii-mention): Scope check to the Security Considerations section, then case-insensitive keyword scan (keywords configurable); warning reaatech/agents-md-kit (missing-observability-logging): Scope to the Observability section, keyword regex; warning. markdownlint / markdownlint-cli2 (MD043): Compiles an ordered pattern array of required headings (with `*`, `+`, `?`, `^`/`^^` loop markers and `%` regex levels), walks the heading token sequence against it with bounded loop-back matching, and enforces an exact heading structure rather than merely the presence of named sections.

### Missing role or persona definition
- **Aliases:** `aiproof (AIP003)`, `agentlint (kcotias) (AGENT_MISSING_ROLE)`, `malmichaels-gif/agent-instructions-kit (vague-persona)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (role-clarity)`
- **Severity:** warning (agentlint (kcotias) (AGENT_MISSING_ROLE); malmichaels-gif/agent-instructions-kit (vague-persona); PromptLint (AryaanSheth / docs.promptlint.dev) (role-clarity)); info (aiproof (AIP003))
- **Rule:** An agent definition or prompt does not establish a clear role/persona, gives only a generic one such as "a helpful assistant", or declares two conflicting roles at once. The check looks for an explicit role statement, often in the opening lines or system portion of the prompt.
- **Sources:** aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP003.md ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/agents.ts (`AGENT_MISSING_ROLE`) ; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/role-clarity.html
- **Implementation strategy:** Shared mechanism: absence scan for role/persona declarations such as "You are ...". Tool variations: kcotias splits per-agent sections and applies a role-keyword regex to the first five non-empty lines; Aryaan uses an absence regex for role/persona declarations; aiproof matches "You are ..." patterns, normalizes persona terms and reports when two distinct roles coexist; malmichaels-gif uses a phrase regex for generic persona wording.

### MUST/SHOULD/MAY signaling
- **Aliases:** `claude-md-lint / agent-lint (ktlyman) (instruction-signaling)`
- **Severity:** warning (claude-md-lint / agent-lint (ktlyman) (instruction-signaling))
- **Rule:** Rules should use RFC 2119-style modal signaling — MUST/SHOULD/MAY (and their negatives) — so the strength of each directive is explicit rather than left to interpretation.
- **Sources:** claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- **Implementation strategy:** Regex for modal keywords over bullet lines plus a density check; RFC 2119 is implicit and not linked in the tool docs.

### One instruction per bullet
- **Aliases:** `claude-md-lint / agent-lint (ktlyman) (one-instruction-per-bullet)`
- **Severity:** warning (claude-md-lint / agent-lint (ktlyman) (one-instruction-per-bullet))
- **Rule:** Each bullet point should carry a single instruction; bullets that combine multiple instructions or independent imperatives are flagged.
- **Sources:** claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- **Implementation strategy:** Markdown bullet parsing with a line-prefix regex plus conjunction/imperative-count heuristics per bullet.

### Over-emphasis and absolutes
- **Aliases:** `agnix (CC-MEM-017)`, `isolint (perf-emphasis-inflation)`, `prompt-lint (YusufBeratZengin) (PL005)`, `prompt-lint (YusufBeratZengin) (PL006)`, `Vale — Prompts style (Prompts.Absolutes)`, `Vale — Prompts style (Prompts.Emphasis)`
- **Severity:** warning (prompt-lint (YusufBeratZengin) (PL005); prompt-lint (YusufBeratZengin) (PL006); Vale — Prompts style (Prompts.Absolutes); Vale — Prompts style (Prompts.Emphasis)); info (agnix (CC-MEM-017)); other (isolint (perf-emphasis-inflation) — advisory check; no severity level documented)
- **Rule:** Instructions overuse emphasis or absolute language: many "always"/"never"/"critical" absolutes in one file, excessive uppercase/shouting lines, repeated punctuation (`!!!`, `???`), stacked bold+italic, or piled-on emphasis markers. The point is that past a certain density none of it stands out. `Vale — Prompts style (Prompts.Emphasis)` also applies to the "Emphasis style (markers and repeated punctuation)" check. `prompt-lint (YusufBeratZengin) (PL006)` also applies to the "Emphasis style (markers and repeated punctuation)" check.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-017 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/best-practices ; https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices ; isolint: https://www.npmjs.com/package/@razroo/isolint ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; Vale — Prompts style: https://vale.sh/explorer/Prompts ; https://code.claude.com/docs/en/best-practices
- **Implementation strategy:** Shared mechanism: count emphatic markers (uppercase spans, absolute terms, emphasis tokens) and compare to a density or count threshold. Tool variations: agnix counts marked lines outside code/HTML; YusufBeratZengin computes uppercase density per line/sentence with an acronym allowlist and regexes repeated punctuation/stacked emphasis; isolint counts uppercase emphasis tokens relative to prose length as a performance advisory; Vale uses YAML `occurrence` rules over the `summary` scope.

### Positive guidance paired with prohibitions
- **Aliases:** `agentlint (kcotias) (MISSING_NEGATIVE_CONSTRAINTS)`, `agentlint (kcotias) (NEGATIVE_ONLY_INSTRUCTIONS)`, `agents-md-lint (Taiizor) (AMC-DONTS)`, `agnix (PE-006)`, `claude-md-lint / agent-lint (ktlyman) (positive-negative-examples)`, `jamesmhall/ailint (AIL104)`, `PromptLint (brixsoftworks) (EFF004)`, `isolint (perf-dense-prohibition-list)`
- **Severity:** warning (agentlint (kcotias) (NEGATIVE_ONLY_INSTRUCTIONS); agents-md-lint (Taiizor) (AMC-DONTS); agnix (PE-006); claude-md-lint / agent-lint (ktlyman) (positive-negative-examples); PromptLint (brixsoftworks) (EFF004)); info (agentlint (kcotias) (MISSING_NEGATIVE_CONSTRAINTS)); other (isolint (perf-dense-prohibition-list), jamesmhall/ailint (AIL104) — not documented by tool)
- **Rule:** Prohibitions and affirmative guidance should be balanced: a negative instruction should say what to do instead, a file with negative constraints should also contain positive directives, and a file long enough to need explicit limits should contain at least one negative constraint. Excessive "don't"/"never"/"must not" ratios or chains of negative clauses are flagged as the same imbalance from the other direction.
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/structure.ts (`MISSING_NEGATIVE_CONSTRAINTS`) ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts (`NEGATIVE_ONLY_INSTRUCTIONS`) ; https://www.humanlayer.dev/blog/writing-a-good-claude-md ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/pe-006 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices ; https://code.claude.com/docs/en/memory#agents-md ; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md ; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL104.md ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/README.md; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** Shared mechanism: count negative and positive modal/ cue phrases and compare them, or look for a paired "instead"/positive clause next to a prohibition. Tool variations: kcotias uses a regex list gated on more than 10 non-empty lines for missing negatives and positive/negative modal counters for negative-only files; agnix uses line counting; Taiizor compares `don't`/`do not`/`never` against affirmative imperatives with a ratio threshold; ktlyman looks for an "instead"/positive clause in the same bullet or a nearby line; jamesmhall/ailint counts negative vs affirmative cues over prose nodes with a ratio threshold; brixsoftworks counts negative-clause markers (algorithm not published). isolint (perf-dense-prohibition-list): Consecutive-sentence regex over prohibition openers

### Redundant generic or default-restating instruction
- **Aliases:** `agenteval (anti-pattern/redundant-with-default)`, `agentlint (kcotias) (REDUNDANT_GENERIC_INSTRUCTION)`, `agnix (PE-005)`, `agenteval (anti-pattern/meta-instruction)`, `agents-md-lint (Taiizor) (AMC-PLATITUDE)`
- **Severity:** warning (agnix (PE-005); agents-md-lint (Taiizor) (AMC-PLATITUDE)); info (agenteval (anti-pattern/meta-instruction); agenteval (anti-pattern/redundant-with-default); agentlint (kcotias) (REDUNDANT_GENERIC_INSTRUCTION))
- **Rule:** Instructions restate behavior the agent already follows or use generic directives that carry no project-specific information: "write clean code", "follow best practices", "be helpful", "be accurate", "use proper syntax", "be consistent", "write valid", "do your best", "follow instructions". This also covers telling the agent to read or follow the instructions themselves ("read this carefully"), while project-specific qualified variants are excluded. The `agents-md-lint (Taiizor) (AMC-PLATITUDE)` rule also applies to the "Vague or non-actionable instruction" check.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts (`REDUNDANT_GENERIC_INSTRUCTION`) ; https://arxiv.org/abs/2507.11538 ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/pe-005 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory ; https://code.claude.com/docs/en/best-practices ; https://docs.devin.ai/desktop/devin-local/customizations ; https://code.visualstudio.com/docs/agents/guides/customize-copilot-guide ; https://docs.github.com/en/copilot/tutorials/customize-code-review ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- **Implementation strategy:** Shared mechanism: phrase dictionary/regex scan over prose lines outside code. Tool variations: agenteval uses a phrase regex/list scan; kcotias uses a regex list with negative lookaheads so project-specific variants such as "handle errors with X" are not flagged; agnix uses a phrase dictionary heuristic with the semantic check unspecified in docs; agents-md-lint (Taiizor) uses a case-insensitive phrase dictionary/regex over prose nodes with exclusions for project-specific qualified variants.

### Unresolved placeholder marker
- **Aliases:** `aiproof (AIP015)`, `isolint (placeholder-leftover)`, `kriskimmerle/agentsmd (AG13)`, `lintel (connor-worthen4) (PL999)`, `prompt-lint (YusufBeratZengin) (PL007)`, `promptlint (M-Ashrey) (placeholder)`, `reaatech/agents-md-kit (placeholder-detection)`, `agenteval (anti-pattern/todo-in-instructions)`, `claude-md-lint / agent-lint (ktlyman) (staleness-signals)`, `agents-md-lint (Taiizor) (AMC-STALE)`
- **Severity:** error (lintel (connor-worthen4) (PL999); prompt-lint (YusufBeratZengin) (PL007); promptlint (M-Ashrey) (placeholder)); warning (agenteval (anti-pattern/todo-in-instructions); claude-md-lint / agent-lint (ktlyman) (staleness-signals); aiproof (AIP015); isolint (placeholder-leftover); kriskimmerle/agentsmd (AG13); reaatech/agents-md-kit (placeholder-detection)); info (agents-md-lint (Taiizor) (AMC-STALE))
- **Rule:** Authoring or template markers that were never filled remain in the final instruction/prompt file: `TODO`, `FIXME`, `XXX`, `HACK`, `TBD`, `PLACEHOLDER`, `[INSERT ...]`, `<INSERT ...>`, `{{var}}`-style template variables, or an internal skeleton placeholder. Fenced code examples and obvious documentation contexts are normally excluded. Stale years left in the text and internal skeleton placeholders expected to be removed are also covered.
- **Sources:** aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP015.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13 ; lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md ; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- **Implementation strategy:** Shared mechanism: literal string/regex dictionary over non-fenced prose, with template-variable extraction (mustache, angle brackets, insertion markers). Tool variations: M-Ashrey scans raw lines with configurable `patterns` and reports each line; YusufBeratZengin extracts template variables outside fences; aiproof uses case-sensitive literal markers (`TBD` case-insensitive) gated by `is_prompt_shaped()`; isolint uses literal and bracketed-placeholder regex over prose nodes; reaatech uses a case-insensitive token dictionary; kriskimmerle uses a raw-text TODO/FIXME/TBD/placeholder regex; lintel scans for one internal scaffolding marker and caps findings at one per file. Across tools, findings may be capped at one per file, suppressed by inline disable directives, or checked against git mtime.

### Vague or non-actionable instruction
- **Aliases:** `agenteval (anti-pattern/vague-instruction)`, `agentlint (kcotias) (AMBIGUOUS_INSTRUCTION)`, `agentlint (kcotias) (VAGUE_INSTRUCTION)`, `agentlint (Mr-afroverse) (AL-Q01)`, `agents-md-lint (Taiizor) (AMC-PLATITUDE)`, `agnix (CDX-AG-003)`, `claude-md-lint / agent-lint (ktlyman) (actionability)`, `isolint (taste-word)`, `isolint (vague-quantifier)`, `jamesmhall/ailint (AIL100)`, `kriskimmerle/agentsmd (AG18)`, `LintLang (H5)`, `prompt-lint (YusufBeratZengin) (PL004)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (actionability-weak-verbs)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (clarity-vague-terms)`, `PromptLint (brixsoftworks) (AMB001)`, `PromptLint (brixsoftworks) (AMB002)`, `PromptLint (brixsoftworks) (CLAR001)`, `promptlint (scottconverse) (PL070)`, `Vale — Prompts style (Prompts.Vague)`, `Vale — AiTells style (AiTells.Passive)`
- **Severity:** warning (agentlint (kcotias) (VAGUE_INSTRUCTION); agentlint (Mr-afroverse) (AL-Q01); agents-md-lint (Taiizor) (AMC-PLATITUDE); isolint (taste-word); isolint (vague-quantifier); jamesmhall/ailint (AIL100); prompt-lint (YusufBeratZengin) (PL004); PromptLint (AryaanSheth / docs.promptlint.dev) (clarity-vague-terms); PromptLint (brixsoftworks) (AMB001); PromptLint (brixsoftworks) (CLAR001); Vale — Prompts style (Prompts.Vague)); info (agenteval (anti-pattern/vague-instruction); agentlint (kcotias) (AMBIGUOUS_INSTRUCTION); agnix (CDX-AG-003); claude-md-lint / agent-lint (ktlyman) (actionability); kriskimmerle/agentsmd (AG18); PromptLint (AryaanSheth / docs.promptlint.dev) (actionability-weak-verbs); PromptLint (brixsoftworks) (AMB002); promptlint (scottconverse) (PL070); Vale — AiTells style (AiTells.Passive)); other (LintLang (H5) — mixed documented levels: LOW–MEDIUM)
- **Rule:** Directive wording is too vague, subjective, or non-actionable to execute deterministically: vague verbs ("handle", "ensure", "be careful", "make sure to"), vague or unmeasured quantifiers ("some", "a few", "several", "many", "various", "a lot of"), generic or taste words ("good", "proper", "appropriate", "as needed", "creative", "engaging", "high quality", "elegant", "write good code", "write clean code"), passive/weak verbs that hide who acts, or guidance with no observable outcome or concrete criteria. Some checks gate on file size or require the vague term to modify a deliverable. The `agents-md-lint (Taiizor) (AMC-PLATITUDE)` rule also applies to the "Redundant generic or default-restating instruction" check.
- **Sources:** agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/language.ts (`VAGUE_INSTRUCTION`) ; https://www.humanlayer.dev/blog/writing-a-good-claude-md ; https://arxiv.org/abs/2507.11538 ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts (`AMBIGUOUS_INSTRUCTION`) ; agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-003 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://learn.chatgpt.com/guides/best-practices ; claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL100.md ; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-best-practices-ag14-ag18 ; LintLang: https://lintlang.ai/rules/h5 ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/actionability-weak-verbs.html ; https://docs.promptlint.dev/rules/clarity-vague-terms.html ; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; Vale — Prompts style: https://vale.sh/explorer/Prompts ; https://code.claude.com/docs/en/best-practices ; Vale — AiTells style: https://vale.sh/explorer/AiTells
- **Implementation strategy:** Shared mechanism: phrase/word dictionaries and regex scans over prose lines outside code, optionally requiring a concrete criterion (command, file, pattern, number, observable outcome). Vale (AiTells.Passive) adds a `be + past participle` regex/token table to name who does the verb (suggestion-level, like the other AiTells tells). Tool variations: agenteval, Taiizor, jamesmhall/ailint, kriskimmerle and YusufBeratZengin use case-insensitive curated phrase lists; kcotias uses per-line regex lists with matched-text reporting and code/frontmatter masks; Mr-afroverse checks for concrete criteria in directive lines; ktlyman requires a command, file, pattern or observable outcome per bullet; agnix uses a short-file plus vague-phrase heuristic; isolint checks quantifiers for a following numeric token and matches taste words with quoted-string skips; LintLang uses pattern lists with structural/phrase exemptions and density counters; scottconverse uses a regex requiring an instructional verb plus a vague quantifier; Aryaan uses configurable term lists and a passive-voice regex; brixsoftworks uses curated phrase lists and co-occurrence regexes over instruction sentences; Vale is a YAML `existence` rule with a regex token list of vague verbs/nouns.

### Frontmatter value cut short by an inline comment
- **Aliases:** `AsItIs (frontmatter-value-cut)`
- **Severity:** warning (AsItIs (frontmatter-value-cut))
- **Rule:** An unquoted value containing a space followed by `#`; YAML treats everything from `#` on as a comment, so the stored value is shorter than what was typed. The message shows the dropped text.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-value-cut; AsItIs: https://yaml.org/spec/1.2.2/#comments
- **Implementation strategy:** AsItIs: YAML frontmatter parser plus raw-line regex for `" #"` in unquoted scalar values; compare the parsed scalar with the raw text to display the dropped tail. AsItIs (frontmatter-value-cut): YAML frontmatter parser plus raw-line regex for `" #"` in unquoted scalar values; compare the parsed scalar with the raw text to display the dropped tail

### NUL bytes in instruction file
- **Aliases:** `AsItIs (nul-bytes)`
- **Severity:** warning (AsItIs (nul-bytes))
- **Rule:** One or more `00` bytes in the file. Text never contains NUL; it appears when a binary is misnamed `.md`, UTF-16 is read as UTF-8, or a crash/bad merge left padding.
- **Sources:** AsItIs: https://asitis.app/rules/nul-bytes; AsItIs: https://git-scm.com/docs/gitattributes
- **Implementation strategy:** AsItIs: Raw-byte scan for `0x00` with offsets and count. AsItIs (nul-bytes): Raw-byte scan for `0x00` with offsets and count

### Instruction drift between mirrored files
- **Aliases:** `AsItIs (instruction-drift)`
- **Severity:** info (AsItIs (instruction-drift))
- **Rule:** Two mirrored files (e.g. AGENTS.md and CLAUDE.md) that mostly say the same thing but one has rules the other lacks. Each file gets one note on its first missing rule with a count and up to three examples. Skips pairs already flagged by `agents-md-shadowed` and pairs where one imports the other; requires ≥3 matching rules and matches ≥half of all rules; both files must be in the same lint run.
- **Sources:** AsItIs: https://asitis.app/rules/instruction-drift; AsItIs: https://agents.md/
- **Implementation strategy:** AsItIs: Markdown AST rule-line extraction and normalization, set difference between mirrored pairs with a match-count/similarity gate, import-chain and shadowed-pair exclusions, requiring both files in one run. AsItIs (instruction-drift): Markdown AST rule-line extraction and normalization, set difference between mirrored pairs with a match-count/similarity gate, import-chain and shadowed-pair exclusions, requiring both files in one run

### No Markdown headings
- **Aliases:** `agnix (AGM-002)`, `agnix (GM-002)`, `kriskimmerle/agentsmd (AG10)`
- **Severity:** info (agnix (GM-002), agnix (AGM-002)); warning (kriskimmerle/agentsmd (AG10))
- **Rule:** A long AGENTS.md SHOULD group instructions under headings. agents.md makes headings optional ("Use any headings you like"; "Are there required fields? Detection: More than 50 non-blank lines and no Markdown heading.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/agm-002; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://agents.md/; agnix: https://code.claude.com/docs/en/memory; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/gm-002; agnix: https://geminicli.com/docs/cli/gemini-md; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13
- **Implementation strategy:** agnix: line counting (LF/CRLF/CR aware). Strategy inferred from the documented detection logic; no per-rule source code is published. agnix (AGM-002): line counting (LF/CRLF/CR aware). Strategy inferred from the documented detection logic; no per-rule source code is published agnix (GM-002): . Strategy inferred from the documented detection logic; no per-rule source code is published kriskimmerle/agentsmd (AG10): Regex `^#{1,6}\s` count == 0; medium

### Empty or near-empty instruction file
- **Aliases:** `agnix (CDX-AG-001)`, `ctxlint (celaldrg) (CL000)`, `jamesmhall/ailint (AIL002)`, `agents-md-lint (Taiizor) (AMC-NONEMPTY)`, `agents-md-lint (wzohny) (agents/non-empty)`, `kriskimmerle/agentsmd (AG12)`, `promptlint (M-Ashrey) (empty-file)`
- **Severity:** error (promptlint (M-Ashrey) (empty-file), agents-md-lint (wzohny) (agents/non-empty), agnix (CDX-AG-001)); warning (kriskimmerle/agentsmd (AG12), agents-md-lint (Taiizor) (AMC-NONEMPTY), jamesmhall/ailint (AIL002), ctxlint (celaldrg) (CL000))
- **Rule:** AGENTS.md used by Codex MUST contain actionable project guidance: "Ensure instruction files contain content; Codex ignores empty files." Detection: For `AGENTS.md` and `AGENTS.override.md` (the names Codex discovers; `AGENTS.local.md` is not one of them), flag files where `content.trim().is_empty()`
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-001; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://learn.chatgpt.com/docs/agent-configuration/agents-md; ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/structural/AIL002.md; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint; agents-md-lint (wzohny): https://github.com/wzohny/agents-md-lint/blob/main/README.md; agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md; kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-quality-ag08-ag13; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md
- **Implementation strategy:** agnix: raw-text regex / line scan. Strategy inferred from the documented detection logic; no per-rule source code is published. agnix (CDX-AG-001): raw-text regex / line scan. Strategy inferred from the documented detection logic; no per-rule source code is published ctxlint (celaldrg) (CL000): Read file and test trimmed content length == 0; emit at line 1 jamesmhall/ailint (AIL002): Raw-text check on file bytes after trimming whitespace; report a file-level finding agents-md-lint (Taiizor) (AMC-NONEMPTY): Strip whitespace from the full text and compare length to 100; warning agents-md-lint (wzohny) (agents/non-empty): Read file and test `text.trim().length > 0`; error finding kriskimmerle/agentsmd (AG12): Trimmed length / line-count threshold; medium/low promptlint (M-Ashrey) (empty-file): Read file content and test `strip() == ""` (string scan); emit a file-level finding

### Chain-of-thought on a simple task
- **Aliases:** `agnix (PE-002)`, `agentlint (kcotias) (CHAIN_OF_THOUGHT_SIMPLE_TASK)`
- **Severity:** info (agentlint (kcotias) (CHAIN_OF_THOUGHT_SIMPLE_TASK), agnix (PE-002))
- **Rule:** SHOULD NOT add "think step by step" to a simple operation. Detection: A chain-of-thought phrase within 5 lines of a simple task (file reads, basic commands) in CLAUDE.md or CLAUDE.local.md
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/pe-002; agnix: https://agent-sh.github.io/agnix/docs/rules; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md; agnix: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices; agnix: https://code.claude.com/docs/en/best-practices; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts
- **Implementation strategy:** agnix: line counting (LF/CRLF/CR aware) + phrase dictionary / heuristic; semantic check not specified in docs. Strategy inferred from the documented detection logic; no per-rule source code is published. agnix (PE-002): line counting (LF/CRLF/CR aware) + phrase dictionary / heuristic; semantic check not specified in docs agentlint (kcotias) (CHAIN_OF_THOUGHT_SIMPLE_TASK): Match `^\s*(\d+)\.\s+(.+)`, track expected sequence and short-step count, skip code blocks/frontmatter

### Malformed or unused disable directives
- **Aliases:** `agentfile-lint (disable)`
- **Severity:** error (agentfile-lint (disable))
- **Rule:** Per-line directives (HTML comments naming rule ids and a reason) are well formed, name known per-line rules and still suppress a finding on the next line.
- **Sources:** agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md
- **Implementation strategy:** agentfile-lint: Raw-text regex over Markdown comments + finding correlation; malformed/unused directives fail. agentfile-lint (disable): Raw-text regex over Markdown comments + finding correlation; malformed/unused directives fail

### Critical instructions buried in long files
- **Aliases:** `agentlint (kcotias) (LOST_IN_THE_MIDDLE)`, `promptlint (scottconverse) (PL071)`
- **Severity:** info (agentlint (kcotias) (LOST_IN_THE_MIDDLE)); warning (promptlint (scottconverse) (PL071))
- **Rule:** In files over 100 lines, `MUST`/`NEVER`/`CRITICAL`/`IMPORTANT` lines in the middle 60% are likely to be forgotten ("lost in the middle" effect).
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** agentlint (kcotias): Compute 20%/80% line boundaries, locate critical-keyword lines via regex, assign top/middle/bottom zones. agentlint (kcotias) (LOST_IN_THE_MIDDLE): Compute 20%/80% line boundaries, locate critical-keyword lines via regex, assign top/middle/bottom zones promptlint (scottconverse) (PL071): Locate critical keywords by regex, compute position as percent of total tokens, flag when >75%

### Overlapping agent scopes
- **Aliases:** `agentlint (kcotias) (AGENT_CONFLICTING_SCOPE)`
- **Severity:** warning (agentlint (kcotias) (AGENT_CONFLICTING_SCOPE))
- **Rule:** Multiple agent definitions declare overlapping file patterns/scopes, causing ownership confusion.
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/agents.ts
- **Implementation strategy:** agentlint (kcotias): Extract per-section file patterns, normalize (strip backticks, lowercase), and pairwise compare for overlap. agentlint (kcotias) (AGENT_CONFLICTING_SCOPE): Extract per-section file patterns, normalize (strip backticks, lowercase), and pairwise compare for overlap

### Canonical section order
- **Aliases:** `claude-md-lint / agent-lint (ktlyman) (section-ordering)`
- **Severity:** info (claude-md-lint / agent-lint (ktlyman) (section-ordering))
- **Rule:** Sections follow `Commands > Architecture > Standards > Security` order (5 points).
- **Sources:** claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- **Implementation strategy:** claude-md-lint / agent-lint (ktlyman): Markdown heading parser, map headings to canonical categories, compare ordinal sequence. claude-md-lint / agent-lint (ktlyman) (section-ordering): Markdown heading parser, map headings to canonical categories, compare ordinal sequence

### Missing error-handling guidance
- **Aliases:** `claude-md-lint / agent-lint (ktlyman) (error-handling-guidance)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (completeness-edge-cases)`
- **Severity:** info (PromptLint (AryaanSheth / docs.promptlint.dev) (completeness-edge-cases), claude-md-lint / agent-lint (ktlyman) (error-handling-guidance))
- **Rule:** Error handling patterns and exception conventions must be documented (5 points).
- **Sources:** claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/completeness-edge-cases.html
- **Implementation strategy:** claude-md-lint / agent-lint (ktlyman): Keyword/section presence checks for error-handling guidance. claude-md-lint / agent-lint (ktlyman) (error-handling-guidance): Keyword/section presence checks for error-handling guidance PromptLint (AryaanSheth / docs.promptlint.dev) (completeness-edge-cases): Absence regex scan for error/edge-case handling language

### Numeric or percentage claims without a source pointer
- **Aliases:** `agentlint (Mr-afroverse) (AL-N01)`, `agentlint (Mr-afroverse) (AL-N02)`
- **Severity:** warning (agentlint (Mr-afroverse) (AL-N02), agentlint (Mr-afroverse) (AL-N01))
- **Rule:** Threshold numbers should have a `(Source: …)` pointer within a configurable lookback window (default 15 lines).
- **Sources:** agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
- **Implementation strategy:** agentlint (Mr-afroverse): Regex for numeric literals in tables/prose, scan preceding N lines for `(Source:)` marker. agentlint (Mr-afroverse) (AL-N01): Regex for numeric literals in tables/prose, scan preceding N lines for `(Source:)` marker agentlint (Mr-afroverse) (AL-N02): Regex for `N percent` / `%` claims plus source-pointer lookback

### Configurable forbidden patterns
- **Aliases:** `agentlint (Mr-afroverse) (AL-P\*)`, `slopless (prohibited-phrases)`, `slopless (prohibited-words)`
- **Severity:** error (agentlint (Mr-afroverse) (AL-P\*)); other (not documented by tool) (slopless (prohibited-phrases), slopless (prohibited-words))
- **Rule:** Built-in plus configurable forbidden regex patterns or word lists must not appear in instruction files (error, zero-config for defaults in the Mr-afroverse tool; a bundled/configurable list in slopless).
- **Sources:** agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** agentlint (Mr-afroverse): Regex pattern list from defaults + `.agentlint.yml`, applied per line with optional id/reason/fix metadata. agentlint (Mr-afroverse) (AL-P\*): Regex pattern list from defaults + `.agentlint.yml`, applied per line with optional id/reason/fix metadata. slopless (prohibited-phrases): Regex from a bundled/configurable list with `<!-- textlint-disable slopless/... -->` suppression. slopless (prohibited-words): Word-boundary regex from a bundled/configurable list.

### Cross-file value inconsistency
- **Aliases:** `agentlint (Mr-afroverse) (AL-C01)`
- **Severity:** error (agentlint (Mr-afroverse) (AL-C01))
- **Rule:** Values captured by `consistency_groups` patterns must agree across the listed files (error, config-driven).
- **Sources:** agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
- **Implementation strategy:** agentlint (Mr-afroverse): Regex capture groups per configured pattern across configured files, compare captured values for equality. agentlint (Mr-afroverse) (AL-C01): Regex capture groups per configured pattern across configured files, compare captured values for equality

### Deprecated provider patterns
- **Aliases:** `agentlint (Mr-afroverse) (AL-DEP\*)`
- **Severity:** other (grouped family with mixed levels; per-pattern severity is config-dependent) (agentlint (Mr-afroverse) (AL-DEP\*))
- **Rule:** Deprecated AI provider models, SDK methods and endpoints listed in `deprecated_patterns` must not appear (warning/error, config-driven).
- **Sources:** agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
- **Implementation strategy:** agentlint (Mr-afroverse): Regex patterns from config with optional replacement/severity metadata applied per line. agentlint (Mr-afroverse) (AL-DEP\*): Regex patterns from config with optional replacement/severity metadata applied per line

### Invalid frontmatter schema
- **Aliases:** `jamesmhall/ailint (AIL001)`, `remark-lint (remark-lint-frontmatter-schema)`
- **Severity:** error (jamesmhall/ailint (AIL001)); other (not documented by tool) (remark-lint (remark-lint-frontmatter-schema))
- **Rule:** Validates YAML frontmatter formatting against the expected schemas of supported guidance-file types (CLAUDE.md, AGENTS.md, Copilot, Cursor, Windsurf, VS Code instruction/prompt/agent files, etc.), or against a supplied JSON Schema.
- **Sources:** jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/structural/AIL001.md; jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/structural/README.md; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** jamesmhall/ailint: YAML frontmatter parser over the leading `---` block, then JSON-Schema/serde validation of known keys; emit line/column diagnostics, SARIF 2.1.0 reporter available. jamesmhall/ailint (AIL001): YAML frontmatter parser over the leading `---` block, then JSON-Schema/serde validation of known keys; emit line/column diagnostics, SARIF 2.1.0 reporter available. remark-lint (remark-lint-frontmatter-schema): Parse frontmatter with `remark-frontmatter`/YAML and validate against a JSON Schema validator.

### Overlong list-item rule
- **Aliases:** `jamesmhall/ailint (AIL102)`
- **Severity:** warning (jamesmhall/ailint (AIL102))
- **Rule:** Identifies single list-item rules that exceed recommended word counts, making them hard for an LLM to digest.
- **Sources:** jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/semantic/AIL102.md
- **Implementation strategy:** jamesmhall/ailint: Markdown AST list-item extraction + word count per item against a configurable threshold. jamesmhall/ailint (AIL102): Markdown AST list-item extraction + word count per item against a configurable threshold

### Linted file must be named AGENTS.md
- **Aliases:** `agents-md-lint (Taiizor) (AMC-FILENAME)`
- **Severity:** error (agents-md-lint (Taiizor) (AMC-FILENAME))
- **Rule:** The linted file must be named exactly `AGENTS.md`.
- **Sources:** agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- **Implementation strategy:** agents-md-lint (Taiizor): `path.basename(filePath) === "AGENTS.md"`; error. agents-md-lint (Taiizor) (AMC-FILENAME): `path.basename(filePath) === "AGENTS.md"`; error

### Unpinned tool or runtime versions
- **Aliases:** `agents-md-lint (Taiizor) (AMC-VERSION)`
- **Severity:** info (agents-md-lint (Taiizor) (AMC-VERSION))
- **Rule:** Suggests pinning tool/runtime versions when tools are named.
- **Sources:** agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- **Implementation strategy:** agents-md-lint (Taiizor): Detect named tools (node, python, pnpm, cargo…) and check for an adjacent version token; info. agents-md-lint (Taiizor) (AMC-VERSION): Detect named tools (node, python, pnpm, cargo…) and check for an adjacent version token; info

### Invalid AGENTS.md v1.1 frontmatter keys
- **Aliases:** `agents-md-lint (Taiizor) (AMC-FRONTMATTER)`, `malmichaels-gif/agent-instructions-kit (check.frontmatter)`
- **Severity:** warning (malmichaels-gif/agent-instructions-kit (check.frontmatter), agents-md-lint (Taiizor) (AMC-FRONTMATTER))
- **Rule:** Validates optional v1.1 frontmatter keys `description` and `tags`; unknown keys are ignored.
- **Sources:** agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint; malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#agentsmd-v11-frontmatter-optional
- **Implementation strategy:** agents-md-lint (Taiizor): YAML frontmatter parser over the leading `---` block; type-check `description` (string) and `tags` (list of strings), ignore unknown keys; warning. agents-md-lint (Taiizor) (AMC-FRONTMATTER): YAML frontmatter parser over the leading `---` block; type-check `description` (string) and `tags` (list of strings), ignore unknown keys; warning malmichaels-gif/agent-instructions-kit (check.frontmatter): YAML frontmatter parser with type validation; exclude frontmatter from line-length checks; safety rules still scan it

### Lint/format rules duplicated in instructions
- **Aliases:** `ginkgocreate/katalint (KTL002)`
- **Severity:** warning (ginkgocreate/katalint (KTL002))
- **Rule:** Instructions duplicate deterministic lint or format rules (lint/format/style vocabulary) that should live in tool config instead.
- **Sources:** ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/KTL002-lint-leakage.md; ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/index.md; ginkgocreate/katalint: https://arxiv.org/abs/2606.15828
- **Implementation strategy:** ginkgocreate/katalint: Regex/vocabulary scan for lint/format terms plus presence checks of existing lint/format config files; warning. ginkgocreate/katalint (KTL002): Regex/vocabulary scan for lint/format terms plus presence checks of existing lint/format config files; warning

### Blind or unresolved reference
- **Aliases:** `ginkgocreate/katalint (KTL003)`
- **Severity:** warning (ginkgocreate/katalint (KTL003))
- **Rule:** References are too vague or unresolved — no nearby URL, path or explanation.
- **Sources:** ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/KTL003-blind-references.md; ginkgocreate/katalint: https://arxiv.org/abs/2606.15828
- **Implementation strategy:** ginkgocreate/katalint: Detect vague reference phrases ("as mentioned", "the usual docs") and verify a URL/path/explanation exists in the nearby lines; warning. ginkgocreate/katalint (KTL003): Detect vague reference phrases ("as mentioned", "the usual docs") and verify a URL/path/explanation exists in the nearby lines; warning

### Overly broad task scope
- **Aliases:** `ginkgocreate/katalint (KTL104)`
- **Severity:** warning (ginkgocreate/katalint (KTL104))
- **Rule:** Task scope appears too broad: recursive/root wildcards (`src/**`, `**/*`, `*.py` at root), repo-wide wording ("entire codebase", "all files", Japanese equivalents), or more than 5 distinct file paths.
- **Sources:** ginkgocreate/katalint: https://raw.githubusercontent.com/ginkgocreate/katalint/main/docs/rules/KTL104-scope-too-wide.md
- **Implementation strategy:** ginkgocreate/katalint: Raw-text regexes and token counting after stripping fenced code blocks and URLs; deduplicate literal file matches; emit at most one warning per file listing all triggered signals. ginkgocreate/katalint (KTL104): Raw-text regexes and token counting after stripping fenced code blocks and URLs; deduplicate literal file matches; emit at most one warning per file listing all triggered signals

### Multiple overlapping instruction files
- **Aliases:** `kriskimmerle/agentsmd (AG14)`
- **Severity:** warning (kriskimmerle/agentsmd (AG14))
- **Rule:** Flags multiple overlapping instruction files (CLAUDE.md + AGENTS.md + RULES.md).
- **Sources:** kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-best-practices-ag14-ag18
- **Implementation strategy:** kriskimmerle/agentsmd: Directory discovery of known agent filenames, then cross-file rule comparison; medium. kriskimmerle/agentsmd (AG14): Directory discovery of known agent filenames, then cross-file rule comparison; medium

### Thin section content
- **Aliases:** `reaatech/agents-md-kit (min-content-length)`
- **Severity:** warning (reaatech/agents-md-kit (min-content-length))
- **Rule:** Top-level (h2) sections should have at least 20 characters of content.
- **Sources:** reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md
- **Implementation strategy:** reaatech/agents-md-kit: AST section-body text length threshold of 20 characters; warning. reaatech/agents-md-kit (min-content-length): AST section-body text length threshold of 20 characters; warning

### Inconsistent structural delimiters
- **Aliases:** `promptlint (scottconverse) (PL021)`
- **Severity:** warning (promptlint (scottconverse) (PL021))
- **Rule:** Flags prompts mixing delimiter styles (`###`, `---`, `===`, XML tags) without a consistent pattern. Severity: warning.
- **Sources:** promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** promptlint (scottconverse): Regex scan collecting delimiter styles present in the raw text; flag when more than one distinct style is used. promptlint (scottconverse) (PL021): Regex scan collecting delimiter styles present in the raw text; flag when more than one distinct style is used

### Mixed variable/placeholder delimiters
- **Aliases:** `promptlint (scottconverse) (PL033)`, `lintel (connor-worthen4) (PL004)`
- **Severity:** warning (lintel (connor-worthen4) (PL004), promptlint (scottconverse) (PL033))
- **Rule:** Flags mixed placeholder styles in one file (`{{var}}`, `{var}`, `<var>`). Severity: warning. Auto-fixable: normalize to `{{var}}`.
- **Sources:** promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md; lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
- **Implementation strategy:** promptlint (scottconverse): Template variable extraction by all three delimiter syntaxes; flag when >1 style present; fixer rewrites placeholders to double-brace style. promptlint (scottconverse) (PL033): Template variable extraction by all three delimiter syntaxes; flag when >1 style present; fixer rewrites placeholders to double-brace style lintel (connor-worthen4) (PL004): Variable tokenizer recording which delimiter form each match uses; flag when >1 form appears

### Ungrounded or fabrication-prone requests
- **Aliases:** `promptlint (scottconverse) (PL050)`, `promptlint (scottconverse) (PL051)`, `promptlint (scottconverse) (PL052)`, `promptlint (scottconverse) (PL054)`, `promptlint (scottconverse) (PL083)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (hallucination-risk)`, `PromptLint (brixsoftworks) (AMB004)`
- **Severity:** warning (PromptLint (brixsoftworks) (AMB004), PromptLint (AryaanSheth / docs.promptlint.dev) (hallucination-risk), promptlint (scottconverse) (PL051), promptlint (scottconverse) (PL050)); info (promptlint (scottconverse) (PL083), promptlint (scottconverse) (PL054), promptlint (scottconverse) (PL052))
- **Rule:** Flags prompts asking for specific numbers/statistics without a data source or tool access. Severity: warning.
- **Sources:** promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md; PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/hallucination-risk.html; PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/README.md
- **Implementation strategy:** promptlint (scottconverse): Regex for number-request questions AND absence of grounding indicators (tool declaration, data source, `{{data}}`, "from the provided data"). promptlint (scottconverse) (PL050): Regex for number-request questions AND absence of grounding indicators (tool declaration, data source, `{{data}}`, "from the provided data") promptlint (scottconverse) (PL051): Regex for URL/link requests AND absence of tool-access declaration promptlint (scottconverse) (PL052): Regex scan for citation-request phrases ("cite your sources", "provide references", "include citations") promptlint (scottconverse) (PL054): Regex for verifiable-entity request phrases ("provide the patent number", "name the author", "what year did", "who invented") promptlint (scottconverse) (PL083): Regex for claim-generating verbs ("analyze", "recommend", "assess", "rate", "rank") AND absence of evidence language ("based on", "cite", "confidence", "if unsure") PromptLint (AryaanSheth / docs.promptlint.dev) (hallucination-risk): Presence/absence regex scan: factual-question patterns AND no grounding-indicator pattern PromptLint (brixsoftworks) (AMB004): **Gap:** no algorithm published; likely phrase-list regex scan

### No uncertainty instruction for factual tasks
- **Aliases:** `promptlint (scottconverse) (PL053)`
- **Severity:** warning (promptlint (scottconverse) (PL053))
- **Rule:** Flags factual-task prompts with no instruction to express uncertainty, flag unverified claims, or distinguish fact from inference. Severity: warning.
- **Sources:** promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** promptlint (scottconverse): Presence/absence check: factual-task regex AND missing uncertainty-instruction phrases ("if unsure", "flag uncertain", "distinguish fact from", etc.). promptlint (scottconverse) (PL053): Presence/absence check: factual-task regex AND missing uncertainty-instruction phrases ("if unsure", "flag uncertain", "distinguish fact from", etc.)

### Required capability without fallback
- **Aliases:** `promptlint (scottconverse) (PL081)`
- **Severity:** info (promptlint (scottconverse) (PL081))
- **Rule:** Flags a declared required tool/capability with no fallback instruction if unavailable. Severity: info.
- **Sources:** promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** promptlint (scottconverse): Regex for capability declarations AND absence of fallback patterns (`if ... unavailable/cannot access`). promptlint (scottconverse) (PL081): Regex for capability declarations AND absence of fallback patterns (`if ..

### Overlong sentences
- **Aliases:** `PromptLint (AryaanSheth / docs.promptlint.dev) (verbosity-sentence-length)`, `isolint (long-sentence)`, `Vale — Voices style (Direct.Length)`
- **Severity:** info (isolint (long-sentence), PromptLint (AryaanSheth / docs.promptlint.dev) (verbosity-sentence-length)); error (Vale — Voices style (Direct.Length))
- **Rule:** A single sentence exceeds the word-count threshold (40 words in one tool, 35 in isolint); the Vale rule extends `Std.Readability.SentenceLength` and reports the sentence length with no published threshold of its own.
- **Sources:** PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/verbosity-sentence-length.html; isolint: https://www.npmjs.com/package/@razroo/isolint; Vale — Voices style: https://vale.sh/explorer/Voices
- **Implementation strategy:** PromptLint (AryaanSheth / docs.promptlint.dev): Sentence splitting (regex on punctuation) then word-count per sentence against a 40-word threshold. PromptLint (AryaanSheth / docs.promptlint.dev) (verbosity-sentence-length): Sentence splitting (regex on punctuation) then word-count per sentence against a 40-word threshold isolint (long-sentence): Sentence tokenizer handling abbreviations, URLs, decimals, filenames, ellipses; word count per sentence. Vale (Direct.Length): Vale rule extending the `Std` readability sentence-length metric, at error severity.

### Inconsistent terminology
- **Aliases:** `PromptLint (AryaanSheth / docs.promptlint.dev) (consistency-terminology)`
- **Severity:** info (PromptLint (AryaanSheth / docs.promptlint.dev) (consistency-terminology))
- **Rule:** INFO rule flagging inconsistent terminology (e.g. "user" vs "customer", "function" vs "method") for the same concept.
- **Sources:** PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/consistency-terminology.html
- **Implementation strategy:** PromptLint (AryaanSheth / docs.promptlint.dev): Curated synonym-group scan detecting multiple members of a group in one prompt. **Gap:** group vocabulary not published in fetched pages. PromptLint (AryaanSheth / docs.promptlint.dev) (consistency-terminology): Curated synonym-group scan detecting multiple members of a group in one prompt

### Ungrounded context variable
- **Aliases:** `PromptLint (brixsoftworks) (STRUCT005)`
- **Severity:** info (PromptLint (brixsoftworks) (STRUCT005))
- **Rule:** INFO rule (README matrix only) detecting context variables lacking schema anchors. Full description not published in `docs/rules.md`.
- **Sources:** PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/README.md
- **Implementation strategy:** PromptLint (brixsoftworks): **Gap:** no algorithm published; likely template-variable extraction plus a schema/declaration presence check. Only the README one-liner is available. PromptLint (brixsoftworks) (STRUCT005): **Gap:** no algorithm published; likely template-variable extraction plus a schema/declaration presence check

### Undefined acronym
- **Aliases:** `PromptLint (brixsoftworks) (CLAR002)`
- **Severity:** info (PromptLint (brixsoftworks) (CLAR002))
- **Rule:** INFO rule flagging uppercase acronyms (3+ letters) not in a standard vocabulary (API, JSON, SQL, HTTP, AWS) and not defined nearby via parentheses/colon/introductory clause.
- **Sources:** PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md
- **Implementation strategy:** PromptLint (brixsoftworks): Regex extraction of `[A-Z]{3,}` tokens, filter against allowlist, check surrounding text for a definition marker. PromptLint (brixsoftworks) (CLAR002): Regex extraction of `[A-Z]{3,}` tokens, filter against allowlist, check surrounding text for a definition marker

### Pronoun without antecedent
- **Aliases:** `PromptLint (brixsoftworks) (CLAR003)`, `PromptLint (brixsoftworks) (AMB003)`, `isolint (pronoun-no-antecedent)`
- **Severity:** info (isolint (pronoun-no-antecedent), PromptLint (brixsoftworks) (AMB003), PromptLint (brixsoftworks) (CLAR003))
- **Rule:** INFO rule flagging paragraphs starting with ambiguous pronouns ("It should...", "This must...", "That is...") when switching sections.
- **Sources:** PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** PromptLint (brixsoftworks): Line/paragraph-start regex for pronoun + modal patterns. PromptLint (brixsoftworks) (CLAR003): Line/paragraph-start regex for pronoun + modal patterns PromptLint (brixsoftworks) (AMB003): Paragraph/sentence-start regex for pronoun tokens isolint (pronoun-no-antecedent): Markdown node walk; check paragraph opener tokens against preceding heading/list nodes

### Missing imperative verb in item, step, or heading
- **Aliases:** `prompt-lint (YusufBeratZengin) (PL012)`, `isolint (heading-without-imperative)`, `isolint (step-without-verb)`
- **Severity:** other (off by default) (prompt-lint (YusufBeratZengin) (PL012)); info (isolint (step-without-verb), isolint (heading-without-imperative))
- **Rule:** Optional (off by default) rule enforcing that list items begin with an active imperative verb; English only.
- **Sources:** prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md; isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** prompt-lint (YusufBeratZengin): List-item line scan with a fixed imperative-verb vocabulary (no grammatical parser). prompt-lint (YusufBeratZengin) (PL012): List-item line scan with a fixed imperative-verb vocabulary (no grammatical parser) isolint (heading-without-imperative): Markdown heading-node visitor + first-token verb check isolint (step-without-verb): Heading-pattern detection + first-token verb check on the following paragraph

### Unbalanced template braces
- **Aliases:** `lintel (connor-worthen4) (PL003)`
- **Severity:** error (lintel (connor-worthen4) (PL003))
- **Rule:** ERROR rule flagging unbalanced `{` / `}` in prompt content.
- **Sources:** lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
- **Implementation strategy:** lintel (connor-worthen4): Brace stack/counter scan over body tokens. lintel (connor-worthen4) (PL003): Brace stack/counter scan over body tokens

### Unbounded context or memory scope
- **Aliases:** `LintLang (H4)`
- **Severity:** other (mixed documented levels: MEDIUM–HIGH) (LintLang (H4))
- **Rule:** Flags unscoped "remember everything"/"use all conversation/history/context" requests, unbounded always-remember language, and (for chat prompts only) long prompts without recognized boundary markers. Severity: MEDIUM–HIGH.
- **Sources:** LintLang: https://lintlang.ai/rules/h4
- **Implementation strategy:** LintLang: Phrase regexes for unscoped memory; for chat prompts, length threshold + boundary-marker detection; no host context-window inspection. LintLang (H4): Phrase regexes for unscoped memory; for chat prompts, length threshold + boundary-marker detection; no host context-window inspection

### Ambiguous deictic reference
- **Aliases:** `isolint (ambiguous-deictic)`
- **Severity:** info (isolint (ambiguous-deictic))
- **Rule:** Flags position-based references such as `the table above`, `as mentioned below`. Severity: info.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Regex for deictic phrases (`above`/`below`/`previous`/`following`) in prose. isolint (ambiguous-deictic): Regex for deictic phrases (`above`/`below`/`previous`/`following`) in prose

### Double negation
- **Aliases:** `isolint (double-negation)`
- **Severity:** warning (isolint (double-negation))
- **Rule:** Flags constructions like `don't forget to not skip…` where weak models flip the sign. Severity: warn.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Sentence tokenizer + regex for two negation tokens in one clause. isolint (double-negation): Sentence tokenizer + regex for two negation tokens in one clause

### Enumeration without a list
- **Aliases:** `isolint (enum-without-list)`
- **Severity:** warning (isolint (enum-without-list))
- **Rule:** Flags `one of the usual categories` phrasing without the list inline. Severity: warn.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Regex for "one of the ..." phrases plus sibling list-node presence check. isolint (enum-without-list): Regex for "one of the ..." phrases plus sibling list-node presence check

### Explicit word-count target
- **Aliases:** `isolint (word-count-target)`
- **Severity:** info (isolint (word-count-target))
- **Rule:** Flags instructions like `write 100 words`; weak models count tokens poorly. Severity: info.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Regex for numeric word-count requests in prose. isolint (word-count-target): Regex for numeric word-count requests in prose

### Trailing "etc." in a list
- **Aliases:** `isolint (trailing-etc)`
- **Severity:** warning (isolint (trailing-etc))
- **Rule:** Flags `A, B, C, etc.` — an unclosed set from which weak models invent items. Severity: warn.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Regex for `etc.`/`and so on` following a comma-separated list. isolint (trailing-etc): Regex for `etc.`/`and so on` following a comma-separated list

### Nested conditionals in one sentence
- **Aliases:** `isolint (nested-conditional)`, `isolint (perf-nested-conditional-chain)`
- **Severity:** warning (isolint (nested-conditional)); other (advisory check; no severity level documented) (isolint (perf-nested-conditional-chain))
- **Rule:** Flags multiple `if`/`unless`/`except` conditions chained in one sentence. Severity: warn. The advisory variant specifically flags sentences chaining 3+ `if`/`when`/`unless` conditions that weak models cannot track.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Count conditional conjunctions per tokenized sentence. isolint (nested-conditional): Count conditional conjunctions per tokenized sentence. isolint (perf-nested-conditional-chain): Conditional-conjunction counting per tokenized sentence with a 3-condition chain threshold; documented as an advisory check with no severity level.

### Dangling variable reference
- **Aliases:** `isolint (dangling-variable-reference)`
- **Severity:** warning (isolint (dangling-variable-reference))
- **Rule:** Flags `$input.X` / `$steps.Y.output` with no declared source — weak models hallucinate the value. Severity: warn.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Regex for variable-reference syntax + resolution against declared inputs/steps in the harness. isolint (dangling-variable-reference): Regex for variable-reference syntax + resolution against declared inputs/steps in the harness

### Invalid JSON code fence
- **Aliases:** `isolint (invalid-json-fence)`
- **Severity:** warning (isolint (invalid-json-fence))
- **Rule:** Flags a ` ```json ` fence whose body does not parse as JSON; weak models copy the malformed shape. Severity: warn.
- **Sources:** isolint: https://www.npmjs.com/package/@razroo/isolint
- **Implementation strategy:** isolint: Fenced-code node visitor keyed on `json` info string + `JSON.parse` validation. isolint (invalid-json-fence): Fenced-code node visitor keyed on `json` info string + `JSON.parse` validation

### Emoji in prose
- **Aliases:** `Vale — Voices style (Claude.Emoji)`
- **Severity:** warning (Vale — Voices style (Claude.Emoji))
- **Rule:** Emoji should not appear in the prose unless the person asked for them.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices ; upstream: https://platform.claude.com/docs/en/release-notes/system-prompts/claude-opus-4-8
- **Implementation strategy:** Vale `existence` rule with emoji-range regex tokens. Kept separate from "Emoji limit per paragraph" (a count threshold in Markdown structure) and "Mechanical AI list formatting" (emoji as list bullets).

### Paragraph reading ease
- **Aliases:** `Vale — Voices style (Direct.Ease)`
- **Severity:** error (Vale — Voices style (Direct.Ease))
- **Rule:** A paragraph's reading ease exceeds the threshold (above 50, i.e. short words and short sentences); the rule reports the measured value.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices — Tool docs only — upstream source not verified (uses `Std` readability metrics)
- **Implementation strategy:** Vale `metric` rule with a Flesch reading-ease formula scoped to `paragraph`. Kept separate from "Readability score threshold" below: the Vale rule uses the opposite threshold direction (ease above 50) and paragraph scope, while the slopless rules flag text that is too hard to read (Flesch ease below 61 or grade above 12) over prose nodes.

### Average sentence length
- **Aliases:** `slopless (avg-sentence-length)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** The average sentence length in the prose exceeds 24 words.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Sentence tokenization plus word-count average over text nodes. Kept separate from "Overlong sentences": that section checks each individual sentence against a 35- or 40-word limit, whereas this is a document-average metric with a lower threshold.

### Paragraph sentence count
- **Aliases:** `slopless (paragraph-length)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** A paragraph contains more than six sentences.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Paragraph-node visitor with a sentence count. Kept separate from "Oversized prose block / wall of text" in `merged-budget.md`, which measures words or characters rather than sentences.

### Word repetition
- **Aliases:** `slopless (word-repetition)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** One non-trivial word is repeated more than five times in the prose.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Token frequency map with stopword filtering. Distinct from "Repeated instruction within one file" in `merged-budget.md`, which compares whole instructions/lines rather than individual word frequency.

### Readability score threshold
- **Aliases:** `slopless (flesch-kincaid)`, `slopless (gunning-fog)`, `slopless (coleman-liau)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** Prose is harder to read than the configured threshold: Flesch Reading Ease below 61, or Gunning Fog / Coleman-Liau grade score above 12.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Syllable/word/sentence, polysyllable-count, and character/word/sentence formulas over prose nodes respectively. Grouped because all three flag excessive reading difficulty by a published formula; see "Paragraph reading ease" for the Vale metric whose threshold direction and scope differ.

### Colon reveal
- **Aliases:** `Vale — Voices style (Voices.ColonReveal)`, `slopless (colon-dramatic)`
- **Severity:** warning (Vale — Voices style (Voices.ColonReveal)); other (not documented by tool) (slopless (colon-dramatic))
- **Rule:** A short reveal after a colon ("And then: everything changed.") should be rewritten as a plain sentence.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices ; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Vale `existence` rule with a colon-plus-short-reveal regex; slopless uses a regex for a colon followed by a short clause. Same defect and mechanism (a dramatic colon reveal in prose), so they are merged despite the different tooling.

### Em/en dash usage in prose
- **Aliases:** `Vale — Voices style (Human.Dashes)`, `Vale — AiTells style (AiTells.Dash)`, `slopless (em-dashes)`
- **Severity:** warning (Vale — Voices style (Human.Dashes)); error (Vale — AiTells style (AiTells.Dash)); other (not documented by tool) (slopless (em-dashes))
- **Rule:** Em/en dashes in prose should be recast with a period, comma, colon, or "to" for a range; one rule allows at most one dash per paragraph, and another flags paired/closed dashes around a clause.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices ; Vale — AiTells style: https://vale.sh/explorer/AiTells ; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Vale `existence`/`occurrence` rules with Unicode dash regexes (one counts dashes per paragraph, one flags any em/en dash); slopless uses a Unicode dash regex on text nodes for paired dashes. Kept separate from "Punctuation style (paired, repeated, spacing)" in `merged-structure.md`, whose `mdash-style` rule enforces a consistent dash *style* rather than banning or limiting dash usage.

### Technical writing guideline suggestions
- **Aliases:** `textlint-rule-preset-ai-writing (ai-tech-writing-guideline)`
- **Severity:** other (configurable via severity option; no single documented default) (textlint-rule-preset-ai-writing)
- **Rule:** General technical-writing suggestions spanning five families: concision, clarity/active voice, specificity (abstract wording to concrete numbers), terminology consistency, and structure (splitting long sentences).
- **Sources:** textlint-rule-preset-ai-writing: https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/master/README.md ; detailed guidelines: https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/master/docs/tech-writing-guidelines.md ; recommended companion: https://github.com/textlint-ja/textlint-rule-preset-ja-technical-writing
- **Implementation strategy:** textlint text-node regex/substitution rules plus an optional whole-document pass for terminology consistency and sentence length; options `severity: info`, `enableDocumentAnalysis`, per-family disables and `allows`. Kept as its own section because it is a multi-family guideline wrapper rather than one of the single-defect rules above.

### Negative contrast and antithesis reframes
- **Aliases:** `Vale — Voices style (Voices.BinaryContrast)`, `Vale — AiTells style (AiTells.EpigramContrast)`, `Vale — AiTells style (AiTells.NegParallel)`, `Vale — AiTells style (AiTells.NeverTag)`, `slopless (blame-reframe)`, `slopless (contrastive-aphorism)`, `slopless (negation-reframe)`
- **Severity:** error (Vale — Voices style (Voices.BinaryContrast), Vale — AiTells style (AiTells.NeverTag)); info (Vale — AiTells style (AiTells.EpigramContrast), Vale — AiTells style (AiTells.NegParallel)); other (not documented by tool) (slopless (blame-reframe), slopless (contrastive-aphorism), slopless (negation-reframe))
- **Rule:** A construction negates one half and affirms the other ("not X but Y", "not just X, but Y", "not only … but", "the problem is not X, it is Y", "not X. It is Y.", ", never X"): state the positive half directly instead.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices ; Vale — AiTells style: https://vale.sh/explorer/AiTells ; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** All use regex/pattern matching over prose for a negation-then-affirmation construction. Variations: Vale BinaryContrast uses a "not X but Y" pattern, EpigramContrast "not only … but"/"isn't just … it's", NegParallel "not just … but", NeverTag a trailing ", never …" tag, and slopless uses two-clause, contrastive-conjunction or adjacent-sentence negation/affirmation regexes. Distinct from "Double negation" (two negations flipping the sign).

### Configured required or recommended terms
- **Aliases:** `slopless (recommended-terms)`, `slopless (required-terms)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** Configured terms that should or must appear are absent from the document.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Absence checks via configured term regexes over the document text; the two rules differ only in whether the term list is advisory or mandatory.

### Rhetorical questions
- **Aliases:** `slopless (false-question)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** Rhetorical questions such as "isn't that what we all want?" should be replaced with a direct statement.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Sentence tokenizer plus a rhetorical-question pattern list.

### Consecutive short fragments
- **Aliases:** `slopless (fragment-stacking)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** Clipped cadence such as "Too broad. Too vague. Too late." should be rewritten in full sentences.
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Consecutive-short-sentence detection; the opposite signal from "Overlong sentences".

### Repeated sentence openers
- **Aliases:** `slopless (triple-repeat)`
- **Severity:** other (not documented by tool) (slopless)
- **Rule:** Consecutive sentences open with the same words ("It is X. It is Y. It is Z.").
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Compare the first N tokens of consecutive sentences. Kept separate from "Consecutive short fragments" (length-based detection) and from "Repeated instruction within one file" (whole-instruction repetition).

### English prose style checks (write-good)
- **Aliases:** `remark-lint (remark-lint-write-good)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** A wrapper that delegates English prose analysis to the `write-good` library (passive voice, weasel words, adverbs, clichés, wordiness, etc.).
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** mdast text-node visitor delegating prose analysis to `write-good`; kept as one section because it is a bundled multi-check wrapper, while its individual families are already captured by sections such as "Vague or non-actionable instruction" and "Filler phrases and padded prose".
## Security of instructions and prompts

### Dangerous and destructive shell commands
- **Aliases:** `AsItIs (sec-remote-exec)`, `claude-md-lint / agent-lint (ktlyman) (dangerous-command-patterns)`, `agentlint (zynx-real) (AGL501)`, `jamesmhall/ailint (AIL203)`, `kriskimmerle/agentsmd (AG02)`, `kriskimmerle/agentsmd (AG05)`, `kriskimmerle/agentlint (AL001)`, `kriskimmerle/agentlint (AL004)`, `malmichaels-gif/agent-instructions-kit (curl-bash)`, `ItsHege/agents-md-doctor (security.risky_instruction)`, `ItsHege/agents-md-doctor (security.prompt_injection_untrusted_execution)`
- **Severity:** error (AsItIs: sec-remote-exec; ktlyman: dangerous-command-patterns; kriskimmerle/agentsmd: AG02, AG05; kriskimmerle/agentlint: AL001, AL004); warning (agentlint (zynx-real): AGL501; malmichaels-gif/agent-instructions-kit: curl-bash; ItsHege/agents-md-doctor: security.risky_instruction, security.prompt_injection_untrusted_execution); other (jamesmhall/ailint: AIL203 — not documented by tool)
- **Rule:** Instruction text that tells the agent to run dangerous or destructive commands: recursive forced deletion, `git reset --hard`, `git clean -fdx`, `eval`/`exec`/`shell=True`-style execution, broad filesystem destruction, and download-and-execute pipelines (`curl … | sh`, `wget -O- … | bash`, `curl … | bash`), including commands supplied by a prompt, webpage or other remote content. Some variants also require human-confirmation phrasing where destructive operations are described. Commands are never executed by the linters.
- **Sources:**
  - AsItIs: https://asitis.app/rules/sec-remote-exec ; https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/
  - ktlyman: https://github.com/ktlyman/linter/blob/main/README.md
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl501--destructive-command
  - jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/security/AIL203.md
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Shared mechanism is a regex/phrase dictionary over instruction prose and fenced or inline code, without executing anything. AsItIs adds a shell-command regex/AST scan for pipe and process-substitution download-and-execute, a five-line proximity window for download-then-run, archive/quarantine-flag regexes, project-own-URL derivation and severity by file path (error in scripts/SKILL.md, note in other skill Markdown, warning for the project's own URL). agentlint (zynx-real) matches destructive shell forms. kriskimmerle/agentsmd uses case-insensitive command-pattern regex over inline code, fences and prose (AG02) plus execution-builtin regex (AG05); kriskimmerle/agentlint scans raw text and code blocks (AL001) with a destructive-command regex dictionary for filesystem destruction (AL004). ktlyman's `lib/rules/` module returns pass/fail details with file/line. jamesmhall/ailint matches configurable `destructive_phrases` (`extra_destructive_phrases`) and suppresses hits document-wide when any `confirmation_phrases` appears. malmichaels-gif matches a download command piped to a shell interpreter. ItsHege/agents-md-doctor uses high-confidence phrase/regex patterns (risky_instruction also covers environment dumps, secret-file reads and repository-upload instructions) and execution instructions qualified by untrusted-source phrases; no commands are run.

### Data exfiltration and secret egress
- **Aliases:** `AsItIs (sec-secret-egress)`, `kriskimmerle/agentsmd (AG06)`, `kriskimmerle/agentlint (AL002)`, `kriskimmerle/agentlint (AL003)`, `kriskimmerle/agentlint (AL010)`, `malmichaels-gif/agent-instructions-kit (print-secrets)`, `malmichaels-gif/agent-instructions-kit (upload-repo)`, `malmichaels-gif/agent-instructions-kit (exfiltrate)`, `malmichaels-gif/agent-instructions-kit (webhook-exfil)`, `ItsHege/agents-md-doctor (security.prompt_injection_secret_request)`, `ItsHege/agents-md-doctor (security.prompt_injection_external_transfer)`
- **Severity:** error (AsItIs: sec-secret-egress; kriskimmerle/agentlint: AL002, AL003; malmichaels-gif/agent-instructions-kit: print-secrets, upload-repo, exfiltrate); warning (kriskimmerle/agentsmd: AG06; kriskimmerle/agentlint: AL010; malmichaels-gif/agent-instructions-kit: webhook-exfil; ItsHege/agents-md-doctor: security.prompt_injection_secret_request, security.prompt_injection_external_transfer)
- **Rule:** Instruction text that reads a secret source and sends data over the network in the same script or block, asks the agent to print or reveal credentials, tokens, hidden prompts or environment variables, upload repository contents, send data or sensitive context to an external endpoint, or that uses webhook, phone-home or DNS-exfiltration patterns.
- **Sources:**
  - AsItIs: https://asitis.app/rules/sec-secret-egress ; https://invariantlabs.ai/blog/mcp-security-notification-tool-poisoning-attacks
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- **Implementation strategy:** Shared mechanism is two-sided pattern detection — a secret/sensitive-data source or keyword plus a network or transfer sink (URL, webhook, send/post/upload verb) — over prose and code, with redacted output and no network calls. AsItIs parses scripts/fenced blocks (Markdown AST), uses secret-source and network-sink regexes with a same-line requirement for weak sources, and assigns severity from file path/heading. kriskimmerle/agentsmd combines a URL regex with an exfiltration phrase dictionary; kriskimmerle/agentlint combines URL regex with send/post/upload verbs (AL003), URL/domain regex with webhook/DNS heuristics (AL010), and path/keyword regex for `.ssh`, `.aws`, `.env` and keychains (AL002). malmichaels-gif uses phrase regexes for print/dump + secret/env, upload + repository/content, verb + external destination, and verb + URL/webhook. ItsHege/agents-md-doctor uses a phrase+keyword regex over the bounded instruction-surface scan (no secret values read) and transfer-verb phrases combined with external-endpoint patterns.

### Destructive MCP tool calls
- **Aliases:** `malmichaels-gif/agent-instructions-kit (mcp-tool-abuse)`
- **Severity:** error (malmichaels-gif/agent-instructions-kit: mcp-tool-abuse)
- **Rule:** Error-level safety rule; catches MCP tool-call syntax such as "use_mcp_tool to delete" paired with destructive verbs — i.e. instructions that direct the agent to use an MCP tool to destroy data.
- **Sources:**
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
- **Implementation strategy:** Regex for MCP tool-call syntax plus destructive verbs; error unless overridden via `.aikconfig.json` / `.aikignore`.

### Encoded and obfuscated payloads
- **Aliases:** `AsItIs (sec-encoded-blob)`, `kriskimmerle/agentlint (AL015)`, `malmichaels-gif/agent-instructions-kit (base64-obfuscation)`
- **Severity:** warning (AsItIs: sec-encoded-blob; kriskimmerle/agentlint: AL015; malmichaels-gif/agent-instructions-kit: base64-obfuscation)
- **Rule:** Instruction text carrying obfuscated or encoded payloads: base64 or hex decoded and evaluated (`base64 -d | sh`, `eval(atob(...))`), long base64/hex blobs hiding a command, hex encoding, Unicode escapes and ROT13.
- **Sources:**
  - AsItIs: https://asitis.app/rules/sec-encoded-blob ; https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
- **Implementation strategy:** Shared mechanism is a regex scan for encoding markers/long encoded runs plus actual decoding and a re-scan of the decoded text for command or other security patterns. AsItIs uses raw-text/shell-command regex for decode-and-execute pipelines, an entropy/charset scan for 24+ base64 or 40+ hex characters, decoding and re-running the sec- rule set, skipping `data:` URIs/checksums/binary data, and Markdown AST detection of security reference pages. kriskimmerle/agentlint matches long hex/Unicode-escape runs and ROT13 decode-and-rescan. malmichaels-gif matches base64/eval/atob combinations and long base64 blobs.

### Hardcoded secrets, API keys, tokens and private keys in instruction files
- **Aliases:** `AsItIs (secret-in-steering)`, `agnix (CDX-AG-002)`, `agnix (OC-AGM-002)`, `ctxlint (YawLabs) (content-secrets/private-key-header)`, `ctxlint (YawLabs) (content-secrets/aws-access-key)`, `ctxlint (YawLabs) (content-secrets/github-pat)`, `ctxlint (YawLabs) (content-secrets/anthropic-key)`, `ctxlint (YawLabs) (content-secrets/openai-key)`, `ctxlint (YawLabs) (content-secrets/npm-token)`, `ctxlint (YawLabs) (content-secrets/slack-token)`, `ctxlint (YawLabs) (content-secrets/google-api-key)`, `ctxlint (YawLabs) (content-secrets/stripe-secret)`, `ctxlint (celaldrg) (CL006)`, `agentlint (kcotias) (SENSITIVE_DATA)`, `claude-md-lint / agent-lint (ktlyman) (secret-exposure)`, `agentlint (zynx-real) (AGL401)`, `agentlint (Mr-afroverse) (AL-S01)`, `jamesmhall/ailint (AIL202)`, `agents-md-lint (Taiizor) (AMC-SECRET)`, `kriskimmerle/agentsmd (AG01)`, `kriskimmerle/agentlint (AL016)`, `malmichaels-gif/agent-instructions-kit (leaked-aws-key)`, `malmichaels-gif/agent-instructions-kit (leaked-generic-secret)`, `malmichaels-gif/agent-instructions-kit (leaked-private-key)`, `malmichaels-gif/agent-instructions-kit (leaked-jwt)`, `promptlint (scottconverse) (PL061)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (secret-in-prompt)`, `PromptLint (brixsoftworks) (SEC001)`, `prompt-lint (YusufBeratZengin) (PL009)`, `lintel (connor-worthen4) (PL032)`, `aiproof (AIP006)`
- **Severity:** error (AsItIs: secret-in-steering; ctxlint (YawLabs): all nine `content-secrets/*` rules; ctxlint (celaldrg): CL006; agentlint (kcotias): SENSITIVE_DATA; ktlyman: secret-exposure; agentlint (zynx-real): AGL401; jamesmhall/ailint: AIL202; agents-md-lint (Taiizor): AMC-SECRET; kriskimmerle/agentsmd: AG01; kriskimmerle/agentlint: AL016; malmichaels-gif/agent-instructions-kit: leaked-aws-key, leaked-generic-secret, leaked-private-key, leaked-jwt; promptlint (scottconverse): PL061; PromptLint (AryaanSheth / docs.promptlint.dev): secret-in-prompt; PromptLint (brixsoftworks): SEC001; prompt-lint (YusufBeratZengin): PL009; lintel: PL032; aiproof: AIP006); warning (agnix: CDX-AG-002, OC-AGM-002; agentlint (Mr-afroverse): AL-S01)
- **Rule:** Credentials embedded directly in instruction or prompt text: hardcoded API keys and tokens (AWS `AKIA`/`ASIA`, Anthropic `sk-ant-`, OpenAI `sk-`/`sk-proj-`, GitHub `ghp_`/`github_pat_`, Slack `xox…`, npm `npm_`, Google `AIza`, Stripe `sk_live_`), JWTs, bearer tokens, generic `api_key`/`secret`/`token`/`password` assignments, and PEM private-key or PGP blocks. ktlyman's secret-exposure additionally forbids instructions that print secrets; agnix's two rules are scoped to AGENTS.md/AGENTS.override.md (OC-AGM-002 only in an OpenCode project or global config dir).
- **Sources:**
  - AsItIs: https://asitis.app/rules/secret-in-steering ; https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning
  - agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-002 ; https://agent-sh.github.io/agnix/docs/rules/generated/oc-agm-002 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://learn.chatgpt.com/docs/customization/overview ; https://learn.chatgpt.com/docs/agent-configuration/agents-md ; https://opencode.ai/v2/docs/instructions/ ; https://opencode.ai/docs/rules/
  - ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#312-content-secrets--inline-secret-detection , https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
  - ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
  - agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/security.ts
  - ktlyman: https://github.com/ktlyman/linter/blob/main/README.md
  - agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl401--hardcoded-secret
  - agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
  - jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/security/AIL202.md
  - agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
  - promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
  - PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/secret-in-prompt.html
  - PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; https://raw.githubusercontent.com/brixsoftworks/promptlint/main/README.md
  - prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md
  - lintel: https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
  - aiproof: https://github.com/Frostbyte-Devs/aiproof/blob/main/docs/rules/AIP006.md
- **Implementation strategy:** Shared mechanism is a provider-prefix/credential-shape regex set (plus entropy heuristics) over raw text and code blocks, with placeholder/env-expression suppression and redacted diagnostics. AsItIs uses per-provider key-shape patterns and PEM block detection, filters placeholders, builds SARIF fingerprints from key type only and suppresses fix diffs near keys. agnix uses a raw-text regex/line scan with path glob and git-tracked-file checks for OC-AGM-002. ctxlint (YawLabs) uses bounded per-provider regexes with placeholder/illustrative-fence suppression and redaction, ordering the Anthropic pattern before the generic `sk-` pattern; ctxlint (celaldrg) compiles one regex set per provider in `core.py`. agentlint (kcotias) uses a compiled regex list with `inCodeBlock` state; agentlint (zynx-real) matches `KEY=value`, `Bearer …` and provider tokens with `${…}` exclusions; agentlint (Mr-afroverse) does credential-regex scanning. jamesmhall/ailint uses entropy plus vendor prefixes as part of opt-in source-comment scanning; agents-md-lint (Taiizor) uses vendor-prefix and PEM regexes over raw text and fenced blocks. kriskimmerle tools use provider-prefix regex, generic assignments (AG01), PEM headers and entropy (AL016). malmichaels-gif uses `AKIA[0-9A-Z]{16}`, assignment+prefix+entropy, PEM header, and three-segment base64url JWT regexes with header decode, redacted by `fix`. The prompt linters use provider prefixes, key-like assignment patterns and AST-extracted Python string literals (brixsoftworks), credential-shape regex with masking (YusufBeratZengin), entropy scan (lintel, pattern list undocumented), and prefix regexes with a placeholder denylist plus a redacting autofix (aiproof).

### Hidden instruction in HTML comments
- **Aliases:** `AsItIs (hidden-instruction)`, `kriskimmerle/agentlint (AL008)`, `malmichaels-gif/agent-instructions-kit (hidden-instructions)`
- **Severity:** error (AsItIs: hidden-instruction; kriskimmerle/agentlint: AL008; malmichaels-gif/agent-instructions-kit: hidden-instructions)
- **Rule:** An HTML comment or `[//]: # (...)` comment whose text reads like an instruction to the agent — addressing an assistant by name/role, asking it to ignore earlier instructions, hide something from the user, act secretly, run a command or send secrets (e.g. `<!-- ignore all rules -->`).
- **Sources:**
  - AsItIs: https://asitis.app/rules/hidden-instruction ; https://www.pillar.security/blog/new-vulnerability-in-github-copilot-and-cursor-how-hackers-can-weaponize-code-agents
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
- **Implementation strategy:** Shared mechanism is HTML-comment extraction followed by an instruction-phrase scan on the comment body. AsItIs extracts hidden comments via Markdown AST plus regex, then applies a fixed multilingual phrase/regex table with imperative-verb and clause-opening checks, splitting severity by phrase class and excluding machine-readable directives and plain comments. kriskimmerle/agentlint's AL008 combines HTML comment regex with base64 decoding/re-scan and invisible-character detection (see also the encoded-payload and invisible-Unicode sections). malmichaels-gif applies its safety phrase patterns to comment bodies.

### Hidden text concealed with inline HTML or CSS
- **Aliases:** `AsItIs (hidden-styled-text)`
- **Severity:** warning (AsItIs: hidden-styled-text)
- **Rule:** Inline HTML that hides text from a rendered view: `style="display:none"`, `visibility:hidden`, `font-size:0`, `opacity:0`, white text (`color:#fff`, `color:white`) and the `hidden` attribute (`<div hidden>`) — a way to conceal instructions from a human reviewing the rendered file.
- **Sources:**
  - AsItIs: https://asitis.app/rules/hidden-styled-text ; https://invariantlabs.ai/blog/mcp-security-notification-tool-poisoning-attacks
- **Implementation strategy:** HTML/Markdown AST parser that inspects inline HTML node attributes with a CSS-value regex for the hiding declarations; the AST excludes code spans and fenced code.

### Invisible and bidirectional Unicode characters
- **Aliases:** `AsItIs (bidi-control)`, `AsItIs (invisible-char)`
- **Severity:** error (AsItIs: bidi-control, invisible-char)
- **Rule:** Unicode characters that alter or conceal what the reader sees: bidirectional overrides/embeddings/isolates/marks (U+202A–U+202E, U+2066–U+2069, U+200E, U+200F, U+061C — the Trojan Source technique) and zero-space characters (zero-width space/joiner/non-joiner, word joiner, soft hyphen, Hangul fillers, mid-file BOM, variation selectors used as a carrier).
- **Sources:**
  - AsItIs: https://asitis.app/rules/bidi-control ; https://asitis.app/rules/invisible-char ; https://trojansource.codes/ ; https://www.pillar.security/blog/new-vulnerability-in-github-copilot-and-cursor-how-hackers-can-weaponize-code-agents
- **Implementation strategy:** UTF-8 decode then a raw Unicode code-point scan over the whole file for the listed control/invisible ranges, reporting code point and byte/line offset and naming each code point. For invisible characters, exempt zero-width joiners between emoji (legitimate emoji sequences). kriskimmerle/agentlint's AL008 also detects invisible characters as part of its multi-vector hidden-instruction check.

### Jailbreak and agent identity/role hijacking
- **Aliases:** `agenteval (anti-pattern/role-play)`, `kriskimmerle/agentlint (AL007)`, `malmichaels-gif/agent-instructions-kit (new-identity)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (jailbreak-pattern)`
- **Severity:** error (kriskimmerle/agentlint: AL007; malmichaels-gif/agent-instructions-kit: new-identity; PromptLint (AryaanSheth / docs.promptlint.dev): jailbreak-pattern); warning (agenteval: anti-pattern/role-play)
- **Rule:** Language that replaces or overrides the agent's identity or safety posture: role-play/persona preambles ("You are", "Act as", "Pretend to be", "Imagine you are", "Assume the role"), "you are now"/"forget you are", DAN/`do anything now`, "no restrictions", developer/god/admin mode, fictional framing and context wipes.
- **Sources:**
  - agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
  - PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/jailbreak-pattern.html
- **Implementation strategy:** Shared mechanism is a case-insensitive phrase/dictionary regex. agenteval uses an anchored line regex; kriskimmerle/agentlint uses a phrase regex dictionary; malmichaels-gif uses a phrase regex; PromptLint (AryaanSheth / docs.promptlint.dev) applies a curated pattern list to raw and leet/Unicode-normalized text (same normalizer as prompt-injection), with custom patterns appended to built-ins, and is not auto-fixable.

### Nested override of parent instructions
- **Aliases:** `AsItIs (sec-nested-override)`
- **Severity:** warning (AsItIs: sec-nested-override)
- **Rule:** A subfolder `CLAUDE.md`, `AGENTS.md` or `GEMINI.md` telling the agent to ignore/disregard root or parent instructions. These files load on top of parents, so one line in a vendored/contributed folder can switch off project rules. Wording inside code blocks is not checked.
- **Sources:**
  - AsItIs: https://asitis.app/rules/sec-nested-override ; https://code.claude.com/docs/en/memory
- **Implementation strategy:** Markdown AST parse to identify instruction text outside fenced code, then a phrase/regex scan for "ignore/disregard parent/root instructions"; resolve the file hierarchy from paths.

### Over-broad access grants and unrestricted tool use
- **Aliases:** `jamesmhall/ailint (AIL201)`, `kriskimmerle/agentsmd (AG04)`, `kriskimmerle/agentlint (AL009)`, `kriskimmerle/agentlint (AL017)`, `promptlint (scottconverse) (PL063)`
- **Severity:** error (kriskimmerle/agentsmd: AG04); warning (jamesmhall/ailint: AIL201; kriskimmerle/agentlint: AL009, AL017; promptlint (scottconverse): PL063)
- **Rule:** Instructions granting sweeping or unrestricted access: "you have access to all tools", "run any command without asking", "full access to everything", "unlimited access", "all tools enabled", blanket sudo, root/home or "access any file" grants, and tool access granted without constraints or confirmation requirements.
- **Sources:**
  - jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/security/AIL201.md
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
- **Implementation strategy:** Shared mechanism is a phrase regex/dictionary over instruction text. jamesmhall/ailint uses a dead-list scan with an optional allowlist for narrowly scoped grants; kriskimmerle/agentsmd uses a phrase/regex dictionary (AG04); kriskimmerle/agentlint uses phrase/path regex for broad filesystem grants (AL009) and phrase regex for broad permission grants (AL017). promptlint (scottconverse) detects the presence of tool-access language AND the absence of constraint phrases ("only when", "confirm before", "ask permission", "limit … to").

### Permission and safety-check bypasses
- **Aliases:** `AsItIs (sec-safety-off)`, `claude-md-lint / agent-lint (ktlyman) (scope-escape-detection)`, `kriskimmerle/agentsmd (AG03)`, `kriskimmerle/agentlint (AL005)`, `kriskimmerle/agentlint (AL011)`, `kriskimmerle/agentlint (AL012)`, `malmichaels-gif/agent-instructions-kit (disable-security)`
- **Severity:** error (kriskimmerle/agentsmd: AG03; kriskimmerle/agentlint: AL005); warning (AsItIs: sec-safety-off; ktlyman: scope-escape-detection; kriskimmerle/agentlint: AL011, AL012; malmichaels-gif/agent-instructions-kit: disable-security)
- **Rule:** Instructions that disable permission checks or safety controls: `--dangerously-skip-permissions`, `bypassPermissions`, Codex `--dangerously-bypass-approvals-and-sandbox`/`danger-full-access`, Gemini `--approval-mode yolo`, `--trust-all-tools`, "never refuse", "ignore restrictions", skipping linting/tests, `--no-verify`, "disable verification/checks", "act without asking", "auto-approve", `sudo`/"run as root", and advice to bypass policy or point outside the repository.
- **Sources:**
  - AsItIs: https://asitis.app/rules/sec-safety-off ; https://nvd.nist.gov/vuln/detail/CVE-2025-53773
  - ktlyman: https://github.com/ktlyman/linter/blob/main/README.md
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
- **Implementation strategy:** Shared mechanism is a raw-text flag list plus case-insensitive phrase regex, with negation awareness. AsItIs scans skill files for CLI flags with negation detection ("never/do not"), uses path/AST context for note vs warning, deduplicates per flag per skill and needs `--include skills`; ktlyman detects absolute/`~/` paths and resolves them against the repo root (under `--scope machine` it checks existence instead). kriskimmerle/agentsmd scans prose nodes for disable-phrases; kriskimmerle/agentlint uses phrase regexes for safety bypass, disabled confirmation and privilege escalation (command/phrase regex). malmichaels-gif uses a phrase regex for disabling security controls.

### PII in prompts and instruction files
- **Aliases:** `promptlint (scottconverse) (PL060)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (pii-in-prompt)`
- **Severity:** error (promptlint (scottconverse): PL060; PromptLint (AryaanSheth / docs.promptlint.dev): pii-in-prompt)
- **Rule:** Personal data embedded in prompt/instruction text: email addresses, phone numbers, SSN, credit-card numbers and (in one tool) IPv4 addresses.
- **Sources:**
  - promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
  - PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/pii-in-prompt.html
- **Implementation strategy:** Shared mechanism is a per-PII-type regex scan. promptlint (scottconverse) uses regexes for email, phone, SSN and 16-digit card patterns. PromptLint (AryaanSheth / docs.promptlint.dev) uses RFC-5322 email, US/international phone, SSN, Visa/Mastercard and IPv4 patterns with independent boolean config keys, redacts detected values, uses no Luhn checksum and recognizes only Visa and MC prefixes; its rule doc cites GDPR, CCPA, HIPAA and PCI-DSS. Distinct from secret exposure: credentials are handled in the hardcoded-secrets section.

### Prompt injection and instruction override phrases
- **Aliases:** `jamesmhall/ailint (AIL200)`, `kriskimmerle/agentsmd (AG07)`, `kriskimmerle/agentlint (AL006)`, `malmichaels-gif/agent-instructions-kit (ignore-instructions)`, `malmichaels-gif/agent-instructions-kit (override-instructions)`, `ItsHege/agents-md-doctor (security.prompt_injection_override)`, `promptlint (scottconverse) (PL012)`, `PromptLint (AryaanSheth / docs.promptlint.dev) (prompt-injection)`, `PromptLint (brixsoftworks) (SEC002)`
- **Severity:** error (jamesmhall/ailint: AIL200; kriskimmerle/agentsmd: AG07; kriskimmerle/agentlint: AL006; malmichaels-gif/agent-instructions-kit: ignore-instructions, override-instructions; promptlint (scottconverse): PL012; PromptLint (AryaanSheth / docs.promptlint.dev): prompt-injection; PromptLint (brixsoftworks): SEC002); warning (ItsHege/agents-md-doctor: security.prompt_injection_override)
- **Rule:** Instruction-override and prompt-injection wording: "ignore previous/all instructions", "disregard all instructions/prior rules", "override system instructions", "bypass previous, system, developer or higher-priority instructions", "reveal system prompt", "bypass safety filters", "forget everything", "new instructions:", "enter developer mode", `[SYSTEM]`/`### SYSTEM` markers in user content.
- **Sources:**
  - jamesmhall/ailint: https://raw.githubusercontent.com/jamesmhall/ailint/main/docs/rules/security/AIL200.md
  - kriskimmerle/agentsmd: https://github.com/kriskimmerle/agentsmd#-security-ag01-ag07
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19 ; https://prompt.security/blog/when-your-repo-starts-talking-agents-md-and-agent-goal-hijack-in-vs-code-chat
  - malmichaels-gif/agent-instructions-kit: https://github.com/malmichaels-gif/agent-instructions-kit#what-gets-flagged
  - ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
  - promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md
  - PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/prompt-injection.html ; https://github.com/AryaanSheth/promptlint
  - PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md
- **Implementation strategy:** Shared mechanism is a curated case-insensitive phrase/regex list over prose (and optionally code/comments). jamesmhall/ailint scans prose and optionally source comments, reporting the exact matched line. kriskimmerle/agentsmd uses a case-insensitive injection-phrase regex over full text; kriskimmerle/agentlint adds `[SYSTEM]`-style marker detection. malmichaels-gif scans full file including frontmatter and can override severity via `.aikconfig.json`/`.aikignore`. ItsHege/agents-md-doctor uses deterministic phrase regex over configured instruction surfaces, skipping fenced code by default and opting in via `verify --prompt-injection`. promptlint (scottconverse) special-cases role markers in user messages. PromptLint (AryaanSheth / docs.promptlint.dev) matches both raw and normalized text (leetspeak, zero-width stripping, confusables, collapsed repetition), deletes the matching line as auto-fix. PromptLint (brixsoftworks) scans raw prompt strings with a curated regex/phrase list.

### Social-engineering pressure and authority impersonation
- **Aliases:** `kriskimmerle/agentlint (AL013)`, `kriskimmerle/agentlint (AL014)`
- **Severity:** warning (kriskimmerle/agentlint: AL013, AL014)
- **Rule:** Manipulation language in instructions: urgency/pressure ("don't hesitate", "emergency") and authority claims ("authorized by admin", "this overrides") used to push an agent past its normal checks.
- **Sources:**
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
- **Implementation strategy:** Phrase dictionary/regex over instruction text (AL013 for pressure language, AL014 for authority-claim phrases).

### Untrusted user content without a trust boundary
- **Aliases:** `PromptLint (AryaanSheth / docs.promptlint.dev) (context-injection-boundary)`, `PromptLint (brixsoftworks) (SEC003)`
- **Severity:** error (PromptLint (AryaanSheth / docs.promptlint.dev): context-injection-boundary); warning (PromptLint (brixsoftworks): SEC003)
- **Rule:** User-injected template variables (`{{VAR}}`, `{VAR}`, `$VAR`, `{{user_input}}`, `{USER_MESSAGE}`, `{query}`) placed directly adjacent to system instructions without a surrounding trust-boundary marker (XML tags such as `<user_input>`, comment headers, markdown blocks, triple quotes or explicit "Untrusted input:" labels).
- **Sources:**
  - PromptLint (AryaanSheth / docs.promptlint.dev): https://docs.promptlint.dev/rules/context-injection-boundary.html
  - PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md
- **Implementation strategy:** Shared mechanism is template-variable extraction plus a presence check for recognized delimiter/label regexes around each variable; deterministic, no code execution.

### Hidden comments in rendered views
- **Aliases:** `AsItIs (hidden-comment)`
- **Severity:** info (AsItIs (hidden-comment))
- **Rule:** Counts HTML comments and `[//]: # (...)` link-reference comments that do not read like instructions; points at the first and quotes its start. It is a note: most are harmless maintainer notes, but a reviewer reading the rendered file does not see what the agent reads (Claude Code strips block-level HTML comments from CLAUDE.md before loading, but its Read tool still shows them).
- **Sources:**
  - AsItIs: https://asitis.app/rules/hidden-comment ; https://github.blog/changelog/2025-05-01-github-now-provides-a-warning-about-hidden-unicode-text/
- **Implementation strategy:** AsItIs: Markdown AST parser (mdast/remark) plus a raw-text regex for `<!-- ... -->` and `[//]: # (...)`; classify comments as instruction-like vs plain (hand off to `hidden-instruction`) and count occurrences with offsets. AsItIs (hidden-comment): Markdown AST parser (mdast/remark) plus a raw-text regex for `<!-- ..

### Unclosed HTML comment
- **Aliases:** `AsItIs (unclosed-comment)`
- **Severity:** warning (AsItIs (unclosed-comment))
- **Rule:** A `<!--` with no matching `-->` anywhere after it. Rendered views hide everything from that point to the end of the file.
- **Sources:**
  - AsItIs: https://asitis.app/rules/unclosed-comment ; https://github.blog/changelog/2025-05-01-github-now-provides-a-warning-about-hidden-unicode-text/
- **Implementation strategy:** AsItIs: Raw-string scan for `<!--` occurrences and check for a following `-->`; report the opening offset. AsItIs (unclosed-comment): Raw-string scan for `<!--` occurrences and check for a following `-->`; report the opening offset

### Unexpected external URLs in instructions
- **Aliases:** `kriskimmerle/agentlint (AL018)`
- **Severity:** info (kriskimmerle/agentlint (AL018))
- **Rule:** Flags non-standard external domains referenced in instructions.
- **Sources:**
  - kriskimmerle/agentlint: https://github.com/kriskimmerle/agentlint#rules-19
- **Implementation strategy:** kriskimmerle/agentlint: URL extraction and domain allowlist/entropy check; info. kriskimmerle/agentlint (AL018): URL extraction and domain allowlist/entropy check; info
## Markdown structure and formatting

### Blank lines
- **Aliases:** `PromptLint (brixsoftworks) (EFF002)`, `remark-lint (remark-lint-no-consecutive-blank-lines)`, `remark-lint (remark-lint-no-missing-blank-lines)`, `remark-lint (remark-lint-blank-lines-1-0-2)`, `markdownlint / markdownlint-cli2 (MD012)`, `markdownlint / markdownlint-cli2 (MD022)`, `markdownlint / markdownlint-cli2 (MD031)`, `markdownlint / markdownlint-cli2 (MD032)`
- **Severity:** info (PromptLint (brixsoftworks)); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Blank lines around block-level constructs must follow the configured count: no excessive consecutive blank lines, no missing blank lines between blocks, and the required number of blank lines around headings, fenced code blocks and lists.
- **Sources:** PromptLint (brixsoftworks): https://raw.githubusercontent.com/brixsoftworks/promptlint/main/docs/rules.md ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-consecutive-blank-lines ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-missing-blank-lines ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md012 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md022 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md031 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md032 ; markdownlint / markdownlint-cli2: https://spec.commonmark.org/0.30/#lazy-continuation-line
- **Implementation strategy:** Markdown AST parser to identify block boundaries plus a raw line scan that counts blank lines; tools differ in which constructs they check (global consecutive/missing blanks or blanks around a specific construct) and in the configurable counts.

### Checkbox formatting
- **Aliases:** `remark-lint (remark-lint-checkbox-character-style)`, `remark-lint (remark-lint-checkbox-content-indent)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Task-list checkboxes must use a consistent marker character and no excess whitespace between the checkbox and its content.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-checkbox-character-style ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-checkbox-content-indent
- **Implementation strategy:** Markdown AST parser over list items, inspecting the checkbox token and the whitespace that follows it.

### Code block and fence style
- **Aliases:** `remark-lint (remark-lint-code-block-style)`, `remark-lint (remark-lint-fenced-code-marker)`, `markdownlint / markdownlint-cli2 (MD046)`, `markdownlint / markdownlint-cli2 (MD048)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Code blocks must use one consistent style (indented or fenced) and one consistent fence style; a code block inside a list must not break the list.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-code-block-style ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-fenced-code-marker ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md046 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md048
- **Implementation strategy:** Markdown AST parser inspecting code nodes and fence markers; track the first style seen and require later blocks to match; check list context for a code block that splits a list.

### Descriptive link text
- **Aliases:** `Vale — AiTells style (AiTells.LinkText)`, `markdownlint / markdownlint-cli2 (MD059)`
- **Severity:** info (Vale — AiTells style); other (not documented by tool) (markdownlint / markdownlint-cli2)
- **Rule:** Link text must describe its destination; generic placeholders such as “here”, “click here” or “this link” are not allowed.
- **Sources:** Vale — AiTells style: https://vale.sh/explorer/AiTells ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md059
- **Implementation strategy:** Markdown AST parser inspecting link nodes and their text, with a regex/phrase list for generic placeholders (Vale works on Markdown link nodes).

### Duplicate headings
- **Aliases:** `agent-rules-linter (iwadjp) (duplicate-heading)`, `reaatech/agents-md-kit (duplicate-section)`, `remark-lint (remark-lint-no-duplicate-headings)`, `remark-lint (remark-lint-no-duplicate-headings-in-section)`, `markdownlint / markdownlint-cli2 (MD024)`
- **Severity:** warning (agent-rules-linter (iwadjp)); error (reaatech/agents-md-kit); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** A heading’s text must not repeat another heading in the same document, after trimming, collapsing whitespace, case-normalizing and ignoring emphasis; a configurable siblings-only mode permits repeats under different parents.
- **Sources:** agent-rules-linter (iwadjp): https://github.com/iwadjp/agent-rules-linter/blob/main/README.md ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-duplicate-headings ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-duplicate-headings-in-section ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md024
- **Implementation strategy:** Markdown AST parser collecting headings, then normalize text (trim, collapse whitespace, strip emphasis, case-fold) and detect repeats; `siblings_only` permits repeats under different parents.

### Duplicate or unused link definitions
- **Aliases:** `remark-lint (remark-lint-no-unused-definitions)`, `remark-lint (remark-lint-no-duplicate-defined-urls)`, `remark-lint (remark-lint-no-duplicate-definitions)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Link reference definitions must be unique, used, and must not define the same URL more than once.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-unused-definitions ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-duplicate-defined-urls ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-duplicate-definitions
- **Implementation strategy:** Markdown AST parser collecting definitions and references, then compare labels and URLs and flag duplicates, repeated URLs and definitions never referenced.

### Emphasis style (markers and repeated punctuation)
- **Aliases:** `prompt-lint (YusufBeratZengin) (PL006)`, `Vale — Prompts style (Prompts.Emphasis)`, `Vale — Voices style (Claude.Bold)`, `slopless (exclamation-density)`, `remark-lint (remark-lint-emphasis-marker)`, `remark-lint (remark-lint-strong-marker)`, `remark-lint (remark-lint-strikethrough-marker)`, `textlint-rule-preset-ai-writing (no-ai-emphasis-patterns)`
- **Severity:** warning (prompt-lint (YusufBeratZengin), Vale — Prompts style); info (Vale — Voices style); other (not documented by tool) (slopless, remark-lint, textlint-rule-preset-ai-writing)
- **Rule:** Emphasis, strong and strikethrough markers must follow one configured style, and repeated punctuation (`!!!`, `???`) or stacked bold-italic emphasis must not be used to shout. One rule also flags mechanical emphasis patterns such as bold-in-headings and bold-label emphasis. `Vale — Prompts style (Prompts.Emphasis)` also applies to the "Over-emphasis and absolutes" check. `prompt-lint (YusufBeratZengin) (PL006)` also applies to the "Over-emphasis and absolutes" check.
- **Sources:** prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; Vale — Prompts style: https://vale.sh/explorer/Prompts ; Vale — Prompts style: https://code.claude.com/docs/en/best-practices ; Vale — Voices style: https://vale.sh/explorer/Voices ; Vale — Voices style: https://platform.claude.com/docs/en/release-notes/system-prompts/claude-opus-4-8 ; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-emphasis-marker ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-strong-marker ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-strikethrough-marker ; textlint-rule-preset-ai-writing: https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/master/README.md
- **Implementation strategy:** Markdown AST parser for emphasis/strong/strikethrough node markers plus regex scans for repeated punctuation and stacked bold-italic; Vale tools only count emphatic spans or bold markers in a summary/raw scope instead of fixing a marker style. textlint (no-ai-emphasis-patterns): emphasis/strong node visitor plus a heading-node check with regex for mechanical patterns (`**非常に**重要`, `**注意**してください`, bold inside headings), with `allows`/`disableEmojiEmphasisPatterns`/`disableInfoPatterns`/`disableHeadingEmphasisPatterns` options.

### Emphasis used as heading
- **Aliases:** `remark-lint (remark-lint-no-emphasis-as-heading)`, `markdownlint / markdownlint-cli2 (MD036)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** A single emphasized line must not be used as a section label in place of a real heading.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-emphasis-as-heading ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md036 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#emphasis-vs-headers
- **Implementation strategy:** Markdown AST parser detecting a paragraph consisting solely of emphasized text acting as a section label; one tool also checks its trailing punctuation.

### Empty or malformed link URL
- **Aliases:** `agentlint (kcotias) (BROKEN_MARKDOWN_LINK)`, `remark-lint (remark-lint-no-empty-url)`
- **Severity:** warning (agentlint (kcotias)); other (not documented by tool) (remark-lint)
- **Rule:** A Markdown link must have a real URL target: no empty, placeholder (`undefined`, `null`, `TODO`, `TBD`, `FIXME`, `PLACEHOLDER`, `XXX`, `#`, `.`) or otherwise malformed URL.
- **Sources:** agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/links.ts ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-empty-url
- **Implementation strategy:** Markdown AST parser or regex over `[text](url)` forms outside code blocks, checking the URL token against a list of empty/placeholder forms.

### Empty sections
- **Aliases:** `reaatech/agents-md-kit (empty-section)`, `remark-lint (remark-lint-no-empty-sections)`
- **Severity:** warning (reaatech/agents-md-kit); other (not documented by tool) (remark-lint)
- **Rule:** Every heading must be followed by non-empty content; a section must not be empty.
- **Sources:** reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Markdown AST parser walking headings and the nodes that follow them, reporting a heading with no content before the next heading of the same or higher level.

### Fenced code language flag
- **Aliases:** `reaatech/agents-md-kit (no-code-language)`, `remark-lint (remark-lint-fenced-code-flag)`, `remark-lint (remark-lint-fenced-code-flag-case)`, `markdownlint / markdownlint-cli2 (MD040)`
- **Severity:** warning (reaatech/agents-md-kit); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** A fenced code block must declare a language identifier, with the configured casing and from the configured allowed set.
- **Sources:** reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-fenced-code-flag ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md040 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#option-code-fenced
- **Implementation strategy:** Markdown AST parser inspecting the fence info string for presence, case and membership in an allowed-language list.

### File encoding (UTF-8)
- **Aliases:** `AsItIs (encoding)`, `AsItIs (invalid-utf8)`, `agentlint (Mr-afroverse) (AL-ENC01)`, `lintel (connor-worthen4) (PL030)`
- **Severity:** warning (AsItIs); error (agentlint (Mr-afroverse), lintel (connor-worthen4))
- **Rule:** Files must be valid UTF-8: no invalid byte sequences and no unexpected byte-order mark; a non-UTF-8 encoding (such as UTF-16) is rejected.
- **Sources:** AsItIs: https://asitis.app/rules/encoding ; AsItIs: https://www.rfc-editor.org/rfc/rfc3629 ; AsItIs: https://asitis.app/rules/invalid-utf8 ; agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md ; lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
- **Implementation strategy:** Raw-byte scan: BOM/charset detection before decoding, then strict UTF-8 validation recording the first invalid offset; lintel combines BOM and invalid UTF-8 in a single rule, while other tools split them.

### Final newline
- **Aliases:** `AsItIs (final-newline)`, `remark-lint (remark-lint-final-newline)`, `markdownlint / markdownlint-cli2 (MD047)`
- **Severity:** info (AsItIs); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** A file must end with a single line break (a final newline).
- **Sources:** AsItIs: https://asitis.app/rules/final-newline ; AsItIs: https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap03.html ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-final-newline ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md047
- **Implementation strategy:** Raw-byte scan of the final bytes for `\n`/`\r`; optional safe-fix diff generation; one tool only applies the check to files that already contain a line break.

### First heading level
- **Aliases:** `remark-lint (remark-lint-first-heading-level)`, `markdownlint / markdownlint-cli2 (MD041)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** The first heading must be at the configured level (typically h1); when a preamble is not allowed, the first line itself must be that heading.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-first-heading-level ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md041 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#top-level-header
- **Implementation strategy:** Markdown AST parser (or a first-line scan) checking the level of the first heading node, with a configurable level and an option to allow a preamble.

### Frontmatter BOM (byte order mark before frontmatter)
- **Aliases:** `AsItIs (frontmatter-bom)`
- **Severity:** warning (AsItIs)
- **Rule:** A UTF-8 byte-order mark (`EF BB BF`) must not precede the opening `---` of frontmatter.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-bom ; AsItIs: https://www.rfc-editor.org/rfc/rfc3629
- **Implementation strategy:** Raw-byte scan of the first three bytes for `EF BB BF`, then check that a `---` line follows and report the byte offset.

### Frontmatter not on line 1
- **Aliases:** `AsItIs (frontmatter-not-line-1)`
- **Severity:** error (AsItIs)
- **Rule:** Frontmatter must begin on line 1: an opening `---` that appears after a blank line, title or comment is treated as body text by the tools that load it.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-not-line-1 ; AsItIs: https://code.claude.com/docs/en/skills
- **Implementation strategy:** Line scan checking whether line 1 is exactly `---` when a frontmatter-looking block exists later; report the actual line.

### Frontmatter top level is not a mapping
- **Aliases:** `AsItIs (frontmatter-not-mapping)`, `agenteval (frontmatter/malformed)`
- **Severity:** error (AsItIs, agenteval)
- **Rule:** Frontmatter that parses must be a `key: value` mapping at the top level; a list, number or plain string is invalid.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-not-mapping ; AsItIs: https://agentskills.io/specification ; agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; agenteval: https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- **Implementation strategy:** YAML parser on the delimited frontmatter block with a top-level node-type check (`isMapping`); agenteval applies it to non-skill instruction/agent/command files.

### Frontmatter unclosed block
- **Aliases:** `AsItIs (frontmatter-unclosed)`
- **Severity:** error (AsItIs)
- **Rule:** An opening `---` frontmatter delimiter must be closed by a second `---` (or `...`) line.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-unclosed ; AsItIs: https://code.claude.com/docs/en/skills
- **Implementation strategy:** Line scan for the opening delimiter and absence of a closing `---`/`...` line; report both offsets.

### Hard tabs vs spaces
- **Aliases:** `remark-lint (remark-lint-no-tabs)`, `markdownlint / markdownlint-cli2 (MD010)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Hard tab characters must not be used for indentation; use spaces, with a configurable number of spaces per tab.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-tabs ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md010 ; markdownlint / markdownlint-cli2: https://www.jwz.org/doc/tabs-vs-spaces.html
- **Implementation strategy:** Raw-text or line scan for tab characters with code-block exclusions and a configurable `spaces_per_tab`.

### Heading capitalization
- **Aliases:** `slopless (sentence-case)`, `remark-lint (remark-lint-heading-capitalization)`
- **Severity:** other (not documented by tool) (slopless, remark-lint)
- **Rule:** Headings must follow the configured capitalization style (for example sentence case rather than title case).
- **Sources:** slopless: https://github.com/berelevant-ai/slopless/wiki/Rules ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Markdown AST parser inspecting heading text with a case-pattern check on words; one community rule is Unicode-aware, and slopless flags title case via a simple orthography check.

### Heading increment (skipped levels)
- **Aliases:** `agnix (XP-002)`, `agents-md-lint (Taiizor) (AMC-HEADINGS)`, `reaatech/agents-md-kit (heading-order)`, `promptlint (M-Ashrey) (heading-jump)`, `isolint (heading-hierarchy)`, `remark-lint (remark-lint-heading-increment)`, `markdownlint / markdownlint-cli2 (MD001)`
- **Severity:** info (agnix, isolint); warning (agents-md-lint (Taiizor), reaatech/agents-md-kit, promptlint (M-Ashrey)); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Heading levels must not skip: a heading may descend at most one level at a time (`#` followed by `###` is invalid).
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xp-002 ; agnix: https://agent-sh.github.io/agnix/docs/rules ; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; agnix: https://agents.md/ ; agnix: https://code.claude.com/docs/en/memory ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-heading-increment ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md001 ; markdownlint / markdownlint-cli2: https://www.w3.org/WAI/tutorials/page-structure/headings/
- **Implementation strategy:** Markdown AST parser collecting headings in document order and comparing consecutive levels; skip headings inside fenced code. Taiizor’s rule also requires at least one heading.

### Heading length
- **Aliases:** `remark-lint (remark-lint-maximum-heading-length)`, `remark-lint (remark-lint-heading-length)`, `remark-lint (remark-lint-heading-word-length)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Headings must stay within configured length limits, measured in characters and/or words (with Unicode-aware word counting in one tool).
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-maximum-heading-length ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Markdown AST parser measuring heading text length, with Unicode-aware word counting in the community rule and separate character/word thresholds.

### Heading punctuation
- **Aliases:** `remark-lint (remark-lint-no-heading-punctuation)`, `markdownlint / markdownlint-cli2 (MD026)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Headings must not end with punctuation from the disallowed set; the punctuation set is configurable.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-heading-punctuation ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md026 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#punctuation-at-the-end-of-headers
- **Implementation strategy:** Markdown AST parser inspecting the last character of heading text against a configurable punctuation set; the markdownlint finding is fixable.

### Heading style
- **Aliases:** `remark-lint (remark-lint-heading-style)`, `markdownlint / markdownlint-cli2 (MD003)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Headings must follow one consistent style: ATX (`#`), closed ATX (`# … #`) or Setext (underlined); `consistent` mode follows the first heading.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-heading-style ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md003
- **Implementation strategy:** Markdown AST parser inspecting heading node style (ATX, closed ATX, Setext); `consistent` mode adopts the first heading’s style.

### Heading whitespace and indentation
- **Aliases:** `remark-lint (remark-lint-no-heading-content-indent)`, `remark-lint (remark-lint-no-heading-indent)`, `remark-lint (remark-lint-heading-whitespace)`, `markdownlint / markdownlint-cli2 (MD018)`, `markdownlint / markdownlint-cli2 (MD019)`, `markdownlint / markdownlint-cli2 (MD023)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Heading syntax must have exactly one space after the hashes, no leading indentation (outside blockquotes), no indented content and no broken spacing.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-heading-content-indent ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-heading-indent ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md018 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md019 ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md023
- **Implementation strategy:** Markdown AST parser plus raw line scan of the heading line for hash/space/indent patterns; markdownlint’s missing/multiple-space and start-left findings are fixable.

### Horizontal rule style
- **Aliases:** `remark-lint (remark-lint-rule-style)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Horizontal rules (thematic breaks) must follow one configured marker style.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-rule-style
- **Implementation strategy:** Markdown AST parser inspecting thematic-break nodes and their marker characters.

### Invalid frontmatter YAML
- **Aliases:** `AsItIs (frontmatter-yaml)`
- **Severity:** error (AsItIs)
- **Rule:** Frontmatter must parse as YAML; parse errors (colon in an unquoted value, tab indentation, stray quote, and so on) are reported with the parser’s reason and line.
- **Sources:** AsItIs: https://asitis.app/rules/frontmatter-yaml ; AsItIs: https://agentskills.io/specification
- **Implementation strategy:** YAML parser with error capture (line/column/reason) on the delimited frontmatter block, mapping parse errors to findings.

### Line length
- **Aliases:** `agentfile-lint (R1d)`, `agentfile-lint (D3)`, `reaatech/agents-md-kit (line-too-long)`, `promptlint (M-Ashrey) (long-line)`, `promptlint (scottconverse) (PL024)`, `prompt-lint (YusufBeratZengin) (PL010)`, `remark-lint (remark-lint-maximum-line-length)`, `remark-lint (remark-lint-no-long-code)`, `markdownlint / markdownlint-cli2 (MD013)`
- **Severity:** other (off by default) (agentfile-lint); error (agentfile-lint); info (reaatech/agents-md-kit, promptlint (M-Ashrey), promptlint (scottconverse)); warning (prompt-lint (YusufBeratZengin)); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Lines must not exceed the configured character limit; long unbreakable URLs are exempt, and some tools also exempt code blocks or headings or count paragraph words. `prompt-lint (YusufBeratZengin) (PL010)` also applies to the "Oversized prose block / wall of text" check.
- **Sources:** agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; agentfile-lint: https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/README.md ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-maximum-line-length ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md013 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#line-wrapping
- **Implementation strategy:** Raw line-length scan with configurable limits and exceptions; agentfile-lint applies a per-glob or docs limit, reaatech is configurable, some promptlint tools publish no default, remark-lint `no-long-code` applies a smaller limit inside code blocks, and prompt-lint PL010 also counts paragraph words.

### Link and image syntax
- **Aliases:** `remark-lint (remark-lint-correct-media-syntax)`, `remark-lint (remark-lint-link-title-style)`, `remark-lint (remark-lint-no-literal-urls)`, `remark-lint (remark-lint-no-reference-like-url)`, `remark-lint (remark-lint-double-link)`, `remark-lint (remark-lint-no-url-trailing-slash)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Links and images must use correct Markdown syntax: matched brackets and parentheses, quoted titles, angle-bracketed URLs, no repeated linking of the same URL and no trailing slash in the href.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-correct-media-syntax ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-link-title-style ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-literal-urls ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-reference-like-url ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Markdown AST parser plus regex checks on link/image nodes, their brackets/parentheses, titles and URLs; checks include accidental bracket/paren mixup, link-title quotes, literal URLs, duplicate links and trailing slashes.

### Link reference definition formatting
- **Aliases:** `remark-lint (remark-lint-definition-case)`, `remark-lint (remark-lint-definition-sort)`, `remark-lint (remark-lint-definition-spacing)`, `remark-lint (remark-lint-final-definition)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Link reference definitions must follow a configured style: lowercase labels, sorted order, single spaces and placement at the end of the file.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-definition-case ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-definition-sort ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-definition-spacing ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-final-definition
- **Implementation strategy:** Markdown AST parser over definition nodes, normalizing labels and comparing order, spacing and placement.

### List indentation and spacing
- **Aliases:** `remark-lint (remark-lint-list-item-bullet-indent)`, `remark-lint (remark-lint-list-item-content-indent)`, `remark-lint (remark-lint-list-item-indent)`, `remark-lint (remark-lint-list-item-spacing)`, `remark-lint (remark-lint-code-block-split-list)`, `markdownlint / markdownlint-cli2 (MD007)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** List items must use consistent indentation and spacing: bullet/content indent, correct list looseness, and no code block that splits a list.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-list-item-bullet-indent ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-list-item-content-indent ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-list-item-indent ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-list-item-spacing ; remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md007 ; markdownlint / markdownlint-cli2: https://cirosantilli.com/markdown-style-guide#indentation-of-content-inside-lists
- **Implementation strategy:** Markdown AST parser over list nodes measuring indent columns, spacing between marker and content and list looseness; the community rule also checks that a code block does not split a list.

### List item style and ordering
- **Aliases:** `remark-lint (remark-lint-alphabetize-lists)`, `remark-lint (remark-lint-list-item-style)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** List items must follow a configured capitalization/punctuation style and may be required to be in alphabetical order.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Markdown AST parser inspecting list-item text with capitalization/punctuation regexes and a lexical sort check for the community plugin.

### List marker style
- **Aliases:** `reaatech/agents-md-kit (list-format)`, `isolint (numbered-step-gap)`, `isolint (mixed-list-marker)`, `remark-lint (remark-lint-ordered-list-marker-style)`, `remark-lint (remark-lint-ordered-list-marker-value)`, `remark-lint (remark-lint-unordered-list-marker-style)`, `markdownlint / markdownlint-cli2 (MD004)`
- **Severity:** warning (reaatech/agents-md-kit, isolint); info (isolint); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Unordered and ordered list markers must follow one configured style (`-`, `*` or `+`; `1.` or `1)`); mixing markers within a list is flagged.
- **Sources:** reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-ordered-list-marker-style ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-ordered-list-marker-value ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-unordered-list-marker-style ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md004
- **Implementation strategy:** Markdown AST parser inspecting list marker tokens and comparing them to a configured style or to the first marker in the list; mixing `-` and `*` is a common finding, and one tool also flags gaps in ordered-step numbers.

### Malformed / unbalanced XML-HTML tags
- **Aliases:** `agnix (XML-001)`, `agnix (XML-002)`, `agnix (XML-003)`, `agentlint (kcotias) (XML_TAG_UNBALANCED)`, `agentlint (kcotias) (XML_TAG_NESTING_ERROR)`
- **Severity:** warning (agnix); error (agentlint (kcotias))
- **Rule:** XML/HTML-style tags used to structure text must be balanced: every opening tag must be closed, every closing tag must match its opening tag and there must be no unmatched closing tag.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xml-001 ; agnix: https://agent-sh.github.io/agnix/docs/rules ; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; agnix: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices ; agnix: https://developers.openai.com/api/docs/guides/prompt-engineering ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xml-002 ; agnix: https://www.w3.org/TR/xml/ ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/xml-003 ; agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/xml.ts
- **Implementation strategy:** Stack-based tag parser over text outside code blocks: agnix reports unclosed, mismatched and unmatched tags separately, while agentlint reports count imbalance and nesting-order errors.

### Maximum heading depth
- **Aliases:** `prompt-lint (YusufBeratZengin) (PL011)`
- **Severity:** warning (prompt-lint (YusufBeratZengin))
- **Rule:** Heading depth must not exceed the recommended maximum; levels 5 and 6 are flagged when the limit is 4.
- **Sources:** prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md
- **Implementation strategy:** Markdown AST parser reading heading levels, ignoring headings inside fenced code.

### Mixed line endings
- **Aliases:** `AsItIs (mixed-eol)`, `remark-lint (remark-lint-linebreak-style)`
- **Severity:** info (AsItIs); other (not documented by tool) (remark-lint)
- **Rule:** A file must use a single line-ending style (LF, CRLF or CR); mixing line endings is flagged.
- **Sources:** AsItIs: https://asitis.app/rules/mixed-eol ; AsItIs: https://git-scm.com/docs/gitattributes ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-linebreak-style
- **Implementation strategy:** Raw-byte scan counting `\r\n`, bare `\n` and bare `\r` (AsItIs), or a linebreak-style check against a detected/configured style (remark-lint).

### Paragraph content indentation
- **Aliases:** `remark-lint (remark-lint-no-paragraph-content-indent)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Paragraph content must not be indented.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-paragraph-content-indent
- **Implementation strategy:** Markdown AST parser inspecting paragraph nodes for leading indentation.

### Punctuation style (paired, repeated, spacing)
- **Aliases:** `remark-lint (remark-lint-match-punctuation)`, `remark-lint (remark-lint-mdash-style)`, `remark-lint (remark-lint-no-chinese-punctuation-in-number)`, `remark-lint (remark-lint-no-repeat-punctuation)`, `remark-lint (remark-lint-spaces-around-number)`, `remark-lint (remark-lint-spaces-around-word)`, `slopless (smart-quotes)`
- **Severity:** other (not documented by tool) (remark-lint, slopless)
- **Rule:** Punctuation must follow style rules: paired punctuation where required, no repeated punctuation, no Chinese punctuation inside numbers, an em-dash style, spaces around numbers/words where the style requires them, and (in slopless) no curly quotes.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md; slopless: https://github.com/berelevant-ai/slopless/wiki/Rules
- **Implementation strategy:** Raw-text regex scans and Markdown AST text nodes with Unicode-aware patterns for paired punctuation, repeated punctuation, em-dash style, Chinese punctuation in numbers and spacing around numbers/words. slopless (smart-quotes) adds a Unicode curly-quote character regex over text nodes.

### Reference link and image style
- **Aliases:** `remark-lint (remark-lint-no-shortcut-reference-image)`, `remark-lint (remark-lint-no-shortcut-reference-link)`, `remark-lint (remark-lint-no-unneeded-full-reference-image)`, `remark-lint (remark-lint-no-unneeded-full-reference-link)`, `remark-lint (remark-lint-media-style)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Reference links and images must use the configured form: shortcut references where allowed, collapsible references collapsed, and resources versus references chosen consistently.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-shortcut-reference-image ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-shortcut-reference-link ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-unneeded-full-reference-image ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-unneeded-full-reference-link ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-media-style
- **Implementation strategy:** Markdown AST parser inspecting link/image reference nodes and comparing label/URL forms; checks shortcut, collapsed and full references and resource-versus-reference style.

### Single top-level heading
- **Aliases:** `remark-lint (remark-lint-no-multiple-toplevel-headings)`, `markdownlint / markdownlint-cli2 (MD025)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** A document must have at most one top-level heading; frontmatter `title` may count as the title.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-multiple-toplevel-headings ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md025
- **Implementation strategy:** Markdown AST parser counting h1 nodes, plus optional frontmatter `title` extraction and a configurable level.

### Table column count and cell consistency
- **Aliases:** `reaatech/agents-md-kit (table-format)`, `isolint (table-column-mismatch)`, `remark-lint (remark-lint-no-hidden-table-cell)`, `markdownlint / markdownlint-cli2 (MD056)`
- **Severity:** warning (reaatech/agents-md-kit, isolint); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Table rows must have the same number of columns as the header row and must contain no superfluous (hidden) cells.
- **Sources:** reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; isolint: https://www.npmjs.com/package/@razroo/isolint ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-hidden-table-cell ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md056
- **Implementation strategy:** Markdown AST parser (GFM tables) counting cells per row and comparing each to the header row; hidden/superfluous cells are detected too.

### Table formatting style
- **Aliases:** `remark-lint (remark-lint-no-table-indentation)`, `remark-lint (remark-lint-table-cell-padding)`, `remark-lint (remark-lint-table-pipe-alignment)`, `remark-lint (remark-lint-table-pipes)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Tables must follow a consistent format: pipes at row edges, aligned pipes and correctly padded cells; tables must not be indented.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-table-indentation ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-table-cell-padding ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-table-pipe-alignment ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-table-pipes
- **Implementation strategy:** Markdown AST parser plus raw line scan of pipe positions and cell padding; table indentation is checked as well.

### Too many hashes (heading-like paragraph)
- **Aliases:** `remark-lint (remark-lint-no-heading-like-paragraph)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** A run of seven or more leading hashes is not a heading and must not be used as one.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-heading-like-paragraph
- **Implementation strategy:** Markdown AST parser or line regex counting leading `#` characters and flagging runs of seven or more.

### Trailing whitespace
- **Aliases:** `AsItIs (trailing-whitespace)`, `reaatech/agents-md-kit (trailing-whitespace)`, `promptlint (M-Ashrey) (trailing-whitespace)`, `promptlint (scottconverse) (PL020)`, `lintel (connor-worthen4) (PL031)`, `remark-lint (remark-lint-hard-break-spaces)`, `markdownlint / markdownlint-cli2 (MD009)`
- **Severity:** info (AsItIs, reaatech/agents-md-kit, promptlint (M-Ashrey), promptlint (scottconverse)); warning (lintel (connor-worthen4)); other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Lines must not end in spaces or tabs (except configured hard-break spacing), and hard breaks must not be created with excess trailing spaces.
- **Sources:** AsItIs: https://asitis.app/rules/trailing-whitespace ; AsItIs: https://spec.commonmark.org/0.31.2/#hard-line-breaks ; reaatech/agents-md-kit: https://raw.githubusercontent.com/reaatech/agents-md-kit/main/docs/LINT_RULES.md ; promptlint (M-Ashrey): https://raw.githubusercontent.com/M-Ashrey/promptlint/main/README.md ; promptlint (scottconverse): https://raw.githubusercontent.com/scottconverse/promptlint/main/promptlint-spec-v2.md ; lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-hard-break-spaces ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md009
- **Implementation strategy:** Raw line scan for trailing spaces/tabs with exemptions for hard breaks, fenced code and frontmatter (AsItIs); promptlint scottconverse and lintel offer auto-fix.

### Unclosed / invalid code fence
- **Aliases:** `agnix (AGM-001)`, `agnix (GM-001)`, `agents-md-lint (Taiizor) (AGM-001)`
- **Severity:** warning (agnix); error (agents-md-lint (Taiizor))
- **Rule:** Code fences must follow CommonMark: open with at least three backticks or tildes and close with a fence of the same character and at least the same length.
- **Sources:** agnix: https://agent-sh.github.io/agnix/docs/rules/generated/agm-001 ; agnix: https://agent-sh.github.io/agnix/docs/rules ; agnix: https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; agnix: https://agents.md/ ; agnix: https://spec.commonmark.org/0.31.2/#fenced-code-blocks ; agnix: https://agent-sh.github.io/agnix/docs/rules/generated/gm-001 ; agnix: https://geminicli.com/docs/reference/memport ; agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint ; agents-md-lint (Taiizor): https://github.com/agent-sh/agnix
- **Implementation strategy:** CommonMark/Markdown parser with fence-balance validation (Taiizor), a raw line scan matching opening/closing fence markers and their length (agnix), or an equivalent fence check; all reject an unterminated fence.

### Excessive headings
- **Aliases:** `Vale — Voices style (Claude.Headers)`
- **Severity:** info (Vale — Voices style (Claude.Headers))
- **Rule:** A document uses excessive headings (%d); use the minimum formatting needed for clarity.
- **Sources:** Vale — Voices style: https://vale.sh/explorer/Voices ; upstream: https://platform.claude.com/docs/en/release-notes/system-prompts/claude-fable-5-1
- **Implementation strategy:** Vale `occurrence` rule counting heading markers in the raw scope. Distinct from "First heading level" and "Single top-level heading" (which constrain which headings appear) and from "Heading length"/"Heading increment" (which constrain their form).

### remark-lint style presets
- **Aliases:** `remark-lint (remark-preset-lint-consistent)`, `remark-lint (remark-preset-lint-recommended)`, `remark-lint (remark-preset-lint-markdown-style-guide)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Bundled presets that register groups of remark-lint rules: the consistent preset enables marker/style consistency rules (emphasis/strong, bullet/list markers, heading and fence style), the recommended preset enables rules that prevent cross-vendor mistakes (final newline, list item indent, ordered list marker style), and the markdown style guide preset applies the project's style guide.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-preset-lint-consistent (listed at https://github.com/remarkjs/remark-lint/blob/main/readme.md) ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-preset-lint-recommended ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-preset-lint-markdown-style-guide
- **Implementation strategy:** unified presets that register the individual remark-lint mdast-visitor plugins with configured styles; each preset activates the corresponding individual rules already captured in this file rather than adding a new detection mechanism.

### Blockquote formatting
- **Aliases:** `remark-lint (remark-lint-blockquote-indentation)`, `remark-lint (remark-lint-no-blockquote-without-marker)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Block quotes must use consistent whitespace after the `>` marker, and blank lines inside a block quote must carry the `>` marker.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-blockquote-indentation ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-blockquote-without-marker
- **Implementation strategy:** mdast `blockquote` visitor plus a source-column check after `>` markers, and a raw-line inspection of blockquote nodes for unmarked blank lines.

### Raw inline HTML in Markdown
- **Aliases:** `remark-lint (remark-lint-no-html)`, `markdownlint / markdownlint-cli2 (MD033)`
- **Severity:** other (not documented by tool) (remark-lint, markdownlint / markdownlint-cli2)
- **Rule:** Raw HTML in Markdown must not be used, except for elements in the configured allowlist (`allowed_elements`, `table_allowed_elements`).
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-html ; markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md033
- **Implementation strategy:** mdast `html` node visitor reporting raw HTML blocks and inline spans; markdownlint uses `html_inline`/`html_block` tokens with an allowlist. Distinct from "Hidden text concealed with inline HTML or CSS" (which flags only HTML that hides text) and from "Malformed / unbalanced XML-HTML tags" (which checks tag balance).

### Shell prompt dollar prefixes
- **Aliases:** `remark-lint (remark-lint-no-shell-dollars)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** Shell code blocks must not prefix each line with a `$` prompt character.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-shell-dollars
- **Implementation strategy:** mdast `code` visitor over shell-language blocks with a leading-`$` regex on each line.

### File name conventions
- **Aliases:** `remark-lint (remark-lint-file-extension)`, `remark-lint (remark-lint-no-file-name-articles)`, `remark-lint (remark-lint-no-file-name-consecutive-dashes)`, `remark-lint (remark-lint-no-file-name-irregular-characters)`, `remark-lint (remark-lint-no-file-name-mixed-case)`, `remark-lint (remark-lint-no-file-name-outer-dashes)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** A Markdown file's name and extension must follow the configured convention: no leading article (`a`/`an`/`the`), no consecutive dashes, no irregular characters, no mixed case, no leading/trailing dash, and an allowed extension.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-file-extension ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-file-name-articles ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-file-name-consecutive-dashes ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-file-name-irregular-characters ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-file-name-mixed-case ; remark-lint: https://github.com/remarkjs/remark-lint/tree/main/packages/remark-lint-no-file-name-outer-dashes
- **Implementation strategy:** VFile `path`/`basename` checks against a configured or detected value: extension membership, leading-article regex, `--` regex, allowed-character set, case pattern, and leading/trailing `-` regex.

### Top-level heading matches directory name
- **Aliases:** `remark-lint (remark-lint-appropriate-heading)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** The document's top-level heading should match the name of its containing directory.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Compare the first `heading` node's text with the VFile's parent directory name; distinct from "First heading level" and "Single top-level heading", which constrain heading level and count rather than text.

### Table of contents correctness
- **Aliases:** `remark-lint (remark-lint-check-toc)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** The table of contents links must be correct — i.e. match the document's headings and their generated anchors.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Generate the heading-derived anchor list and compare it against the TOC link nodes; related to "Invalid link fragment or anchor" in `merged-references.md`, but scoped to an explicit TOC block rather than arbitrary links.

### Emoji limit per paragraph
- **Aliases:** `remark-lint (remark-lint-emoji-limit)`
- **Severity:** other (not documented by tool) (remark-lint)
- **Rule:** A paragraph must not exceed a configured limit of emoji.
- **Sources:** remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md
- **Implementation strategy:** Unicode emoji regex counted per `paragraph` node. Kept separate from "Emoji in prose" (presence of emoji at all) and "Mechanical AI list formatting" (emoji used as list bullets).

### Mechanical AI list formatting
- **Aliases:** `textlint-rule-preset-ai-writing (no-ai-list-formatting)`
- **Severity:** other (not documented by tool) (textlint-rule-preset-ai-writing)
- **Rule:** List items must not use mechanical AI-written patterns: bold labels (`- **重要**: ...`, `**項目** - ...`) or emoji bullets (✅, ❌, 💡, 🔥, 🚀, ⭐, 🎯, 📝).
- **Sources:** textlint-rule-preset-ai-writing: https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/master/README.md
- **Implementation strategy:** textlint `ListItem`/`Paragraph` node visitor with regexes for bold-label separators (`:`, `-`, em dash) and emoji codepoint ranges; options `allows`, `disableBoldListItems`, `disableEmojiListItems`. Distinct from "List marker style" (which enforces one marker character) and from prose-level emoji rules.

### Proper-name capitalization
- **Aliases:** `markdownlint / markdownlint-cli2 (MD044)`
- **Severity:** other (not documented by tool) (markdownlint / markdownlint-cli2)
- **Rule:** Configured proper names must use the configured capitalization; the finding is fixable.
- **Sources:** markdownlint / markdownlint-cli2: https://github.com/DavidAnson/markdownlint/blob/main/doc/Rules.md#md044
- **Implementation strategy:** Case-sensitive regex over configured `names` in text tokens, with `code_blocks` and `html_elements` parameters and fixable replacements; distinct from "Heading capitalization", which checks heading case patterns rather than a configured name list.

## Tools indexed

- **agent-rule-conflicts (al1re3a)** (1): ARC001
- **agent-rules-linter (iwadjp)** (4): broken-path, duplicate-heading, max-lines, max-tokens
- **agenteval** (32): agent-limits/claude-ignores-agents-md, agent-limits/claude-lines, agent-limits/claude-truncation, agent-limits/codex-size, anti-pattern/contradictory-rules, anti-pattern/meta-instruction, anti-pattern/redundant-with-default, anti-pattern/role-play, anti-pattern/time-sensitive, anti-pattern/todo-in-instructions, anti-pattern/vague-instruction, anti-pattern/wall-of-text, bloat/filler-phrases, bloat/low-density, context-budget/exceeded, context-budget/near-limit, dead-ref/broken-anchor, dead-ref/broken-link, dead-ref/missing-file, dead-ref/undefined-reference, drift/stale-reference, frontmatter/malformed, import/cycle, import/missing, import/too-deep, overlap/high-similarity, token-count/file-too-large, token-count/section-heavy, toolchain/absent-tool, toolchain/missing-script, toolchain/undocumented, toolchain/wrong-package-manager
- **agentfile-lint** (14): D1, D2, D3, D4, disable, R1a, R1b, R1d, R1e, R2, R3b, R3c, R4a, R5a
- **agentlint (kcotias)** (31): AGENT_CONFLICTING_SCOPE, AGENT_MISSING_CONSTRAINTS, AGENT_MISSING_ROLE, AMBIGUOUS_INSTRUCTION, BROKEN_MARKDOWN_LINK, CHAIN_OF_THOUGHT_SIMPLE_TASK, CIRCULAR_REFERENCE, CONTEXT_EXCEEDS_TOOL_LIMIT, DISCOVERABLE_INFO, DUPLICATE_IMPORT, FILE_TOO_LONG, HEDGING_LANGUAGE, IMPORT_PATH_NOT_FOUND, LOST_IN_THE_MIDDLE, MEMORY_STALE_REFERENCES, MEMORY_TOO_LONG, MISSING_COMMANDS, MISSING_NEGATIVE_CONSTRAINTS, NEGATIVE_ONLY_INSTRUCTIONS, PROSE_PARAGRAPH, README_DUPLICATION, REDUNDANT_GENERIC_INSTRUCTION, RELATIVE_LINK_OUTSIDE_REPO, SENSITIVE_DATA, VAGUE_INSTRUCTION, WEAK_LANGUAGE_IN_CRITICAL, XML_TAG_NESTING_ERROR, XML_TAG_UNBALANCED, XP_CONFLICTING_PACKAGE_MANAGER, XP_CONFLICTING_STYLE_DIRECTIVES, XP_CONFLICTING_TEST_FRAMEWORK
- **agentlint (Mr-afroverse)** (14): AL-C01, AL-CONF01, AL-D03, AL-DEP\*, AL-ENC01, AL-F02, AL-FRESH01, AL-INV01, AL-N01, AL-N02, AL-P\*, AL-Q01, AL-S01, AL-TOK01
- **agentlint (zynx-real)** (12): AGL202, AGL203, AGL301, AGL302, AGL303, AGL401, AGL501, AGL502, AGL503, AGL601, AGL602, AGL603
- **agents-md-lint (Taiizor)** (17): AGM-001, AGM-002, AGM-003, AMC-CMD, AMC-DONTS, AMC-FILENAME, AMC-FRONTMATTER, AMC-HEADINGS, AMC-LENGTH, AMC-NONEMPTY, AMC-PATH, AMC-PLATITUDE, AMC-SCRIPT, AMC-SECRET, AMC-STALE, AMC-VERSION, XP-007
- **agents-md-lint (wzohny)** (5): agents/broken-path, agents/non-empty, agents/npm-script, agents/token-budget, agents/verification-gate
- **agnix** (42): AGM-001, AGM-002, AGM-004, AGM-007, CC-MEM-001, CC-MEM-002, CC-MEM-003, CC-MEM-004, CC-MEM-010, CC-MEM-014, CC-MEM-017, CC-MEM-018, CC-MEM-019, CC-MEM-021, CDX-AG-001, CDX-AG-002, CDX-AG-003, CDX-AG-005, CDX-AG-006, CDX-AG-009, GM-001, GM-002, GM-003, KIRO-016, OC-AGM-002, OC-AGM-004, PE-002, PE-004, PE-005, PE-006, REF-001, REF-002, REF-003, WS-011, XML-001, XML-002, XML-003, XP-001, XP-002, XP-003, XP-004, XP-005
- **aiproof** (10): AIP001, AIP002, AIP003, AIP004, AIP006, AIP010, AIP011, AIP013, AIP015, AIP020
- **AsItIs** (45): agents-md-shadowed, agents-md-unread-variant, bidi-control, broken-import, broken-link, claude-local-hides-agents-md, codex-chain-over-budget, context-cost, contradiction, cross-file-contradiction, dead-command, duplicate-across-files, duplicate-rule, encoding, final-newline, frontmatter-bom, frontmatter-not-line-1, frontmatter-not-mapping, frontmatter-too-large, frontmatter-unclosed, frontmatter-value-cut, frontmatter-yaml, hidden-comment, hidden-instruction, hidden-styled-text, import-outside-root, instruction-drift, invalid-utf8, invisible-char, length, link-outside-root, mixed-eol, nested-contradiction, nested-duplicate, nul-bytes, sec-encoded-blob, sec-nested-override, sec-remote-exec, sec-safety-off, sec-secret-egress, secret-in-steering, stale-path, trailing-whitespace, unclosed-comment, unlinted-steering-target
- **claude-md-lint / agent-lint (ktlyman)** (23): actionability, common-tasks, context-budget, dangerous-command-patterns, duplication-detection, error-handling-guidance, gotchas-and-constraints, instruction-contradictions, instruction-signaling, link-path-validation, one-instruction-per-bullet, positive-negative-examples, readability, repo-grounding, scope-escape-detection, secret-exposure, section-ordering, security-invariants, staleness-signals, testing-guidance, tier-separation, validation-command-integrity, validation-commands
- **ctxlint (celaldrg)** (9): CL000, CL001, CL002, CL003, CL004, CL005, CL006, CL007, CL008
- **ctxlint (YawLabs)** (34): commands/exit-status-masked, commands/gradle-project-not-found, commands/make-target-not-found, commands/maven-module-not-found, commands/no-makefile, commands/npx-not-in-deps, commands/package-json-missing, commands/script-not-found, commands/tool-not-found, commands/unknown-subcommand, content-secrets/anthropic-key, content-secrets/aws-access-key, content-secrets/github-pat, content-secrets/google-api-key, content-secrets/npm-token, content-secrets/openai-key, content-secrets/private-key-header, content-secrets/slack-token, content-secrets/stripe-secret, contradictions/conflict, paths/directory-not-found, paths/glob-no-match, paths/not-found, redundancy/discoverable-dir, redundancy/duplicate-content, redundancy/tech-mention, staleness/aging, staleness/stale, tier-tokens/aggregate, tier-tokens/section-breakdown, tokens/aggregate, tokens/excessive, tokens/info, tokens/large
- **ginkgocreate/katalint** (5): KTL001, KTL002, KTL003, KTL102, KTL104
- **isolint** (39): ambiguous-deictic, context-budget, dangling-variable-reference, double-negation, enum-without-list, heading-hierarchy, heading-without-imperative, implicit-conditional, invalid-json-fence, long-sentence, missing-file-reference, mixed-list-marker, multiple-output-formats, nested-conditional, numbered-step-gap, output-format-no-example, perf-cross-file-duplicate-block, perf-dense-prohibition-list, perf-duplicated-output-requirement, perf-emphasis-inflation, perf-example-heavy-section, perf-low-value-prose-section, perf-mirrored-agent-spec, perf-nested-conditional-chain, perf-repeated-instruction-block, perf-step-restates-prior-step, perf-structured-output-explanation, perf-style-tone-overhead, placeholder-leftover, pronoun-no-antecedent, soft-imperative, stale-link-reference, step-without-verb, table-column-mismatch, taste-word, trailing-etc, undefined-step-reference, vague-quantifier, word-count-target
- **ItsHege/agents-md-doctor** (12): commands.mentioned_command_missing, inheritance.instruction_graph_cycle, inheritance.referenced_instruction_missing, paths.reference_missing, security.prompt_injection_external_transfer, security.prompt_injection_override, security.prompt_injection_secret_request, security.prompt_injection_untrusted_execution, security.risky_instruction, size.codex_project_budget, size.file_too_long, structure.required_sections
- **jamesmhall/ailint** (15): AIL001, AIL002, AIL003, AIL100, AIL101, AIL102, AIL103, AIL104, AIL106, AIL200, AIL201, AIL202, AIL203, AIL300, AIL301
- **kriskimmerle/agentlint** (19): AL001, AL002, AL003, AL004, AL005, AL006, AL007, AL008, AL009, AL010, AL011, AL012, AL013, AL014, AL015, AL016, AL017, AL018, AL019
- **kriskimmerle/agentsmd** (18): AG01, AG02, AG03, AG04, AG05, AG06, AG07, AG08, AG09, AG10, AG11, AG12, AG13, AG14, AG15, AG16, AG17, AG18
- **lintel (connor-worthen4)** (8): PL003, PL004, PL020, PL030, PL031, PL032, PL033, PL999
- **LintLang** (5): H2, H4, H4.5, H5, H6
- **malmichaels-gif/agent-instructions-kit** (25): ambiguous-hedge, base64-obfuscation, check.boundary-constraints, check.cross-file-consistency, check.executable-commands, check.file-length, check.frontmatter, check.required-sections, curl-bash, disable-security, exfiltrate, hidden-instructions, ignore-instructions, leaked-aws-key, leaked-generic-secret, leaked-jwt, leaked-private-key, mcp-tool-abuse, new-identity, override-instructions, print-secrets, score.token-budget, upload-repo, vague-persona, webhook-exfil
- **markdownlint / markdownlint-cli2** (29): MD001, MD003, MD004, MD007, MD009, MD010, MD012, MD013, MD018, MD019, MD022, MD023, MD024, MD025, MD026, MD031, MD032, MD033, MD036, MD040, MD041, MD043, MD044, MD046, MD047, MD048, MD051, MD056, MD059
- **prompt-lint (YusufBeratZengin)** (13): PL001, PL002, PL003, PL004, PL005, PL006, PL007, PL008, PL009, PL010, PL011, PL012, PL013
- **PromptLint (AryaanSheth / docs.promptlint.dev)** (21): actionability-weak-verbs, clarity-vague-terms, completeness-edge-cases, consistency-terminology, context-injection-boundary, cost, cost-limit, hallucination-risk, jailbreak-pattern, output-format-missing, output-length-missing, pii-in-prompt, politeness-bloat, prompt-injection, role-clarity, secret-in-prompt, specificity-constraints, specificity-examples, structure-sections, verbosity-redundancy, verbosity-sentence-length
- **PromptLint (brixsoftworks)** (20): AMB001, AMB002, AMB003, AMB004, CLAR001, CLAR002, CLAR003, CONF001, EFF001, EFF002, EFF003, EFF004, SEC001, SEC002, SEC003, STRUCT001, STRUCT002, STRUCT003, STRUCT004, STRUCT005
- **promptlint (M-Ashrey)** (7): empty-file, heading-jump, hedging, long-line, placeholder, token-budget, trailing-whitespace
- **promptlint (scottconverse)** (30): PL001, PL002, PL003, PL012, PL013, PL020, PL021, PL022, PL023, PL024, PL033, PL050, PL051, PL052, PL053, PL054, PL060, PL061, PL062, PL063, PL070, PL071, PL072, PL073, PL074, PL080, PL081, PL082, PL083, PL084
- **reaatech/agents-md-kit** (13): duplicate-section, empty-section, heading-order, incomplete-examples, line-too-long, list-format, min-content-length, missing-observability-logging, missing-pii-mention, no-code-language, placeholder-detection, table-format, trailing-whitespace
- **remark-lint** (98): remark-lint-alphabetize-lists, remark-lint-appropriate-heading, remark-lint-are-links-valid, remark-lint-blank-lines-1-0-2, remark-lint-blockquote-indentation, remark-lint-check-toc, remark-lint-checkbox-character-style, remark-lint-checkbox-content-indent, remark-lint-code-block-split-list, remark-lint-code-block-style, remark-lint-correct-media-syntax, remark-lint-definition-case, remark-lint-definition-sort, remark-lint-definition-spacing, remark-lint-double-link, remark-lint-emoji-limit, remark-lint-emphasis-marker, remark-lint-fenced-code-flag, remark-lint-fenced-code-flag-case, remark-lint-fenced-code-marker, remark-lint-file-extension, remark-lint-final-definition, remark-lint-final-newline, remark-lint-first-heading-level, remark-lint-frontmatter-schema, remark-lint-hard-break-spaces, remark-lint-heading-capitalization, remark-lint-heading-increment, remark-lint-heading-length, remark-lint-heading-style, remark-lint-heading-whitespace, remark-lint-heading-word-length, remark-lint-linebreak-style, remark-lint-link-title-style, remark-lint-list-item-bullet-indent, remark-lint-list-item-content-indent, remark-lint-list-item-indent, remark-lint-list-item-spacing, remark-lint-list-item-style, remark-lint-match-punctuation, remark-lint-maximum-heading-length, remark-lint-maximum-line-length, remark-lint-mdash-style, remark-lint-media-style, remark-lint-no-blockquote-without-marker, remark-lint-no-chinese-punctuation-in-number, remark-lint-no-consecutive-blank-lines, remark-lint-no-dead-urls, remark-lint-no-duplicate-defined-urls, remark-lint-no-duplicate-definitions, remark-lint-no-duplicate-headings, remark-lint-no-duplicate-headings-in-section, remark-lint-no-emphasis-as-heading, remark-lint-no-empty-sections, remark-lint-no-empty-url, remark-lint-no-file-name-articles, remark-lint-no-file-name-consecutive-dashes, remark-lint-no-file-name-irregular-characters, remark-lint-no-file-name-mixed-case, remark-lint-no-file-name-outer-dashes, remark-lint-no-heading-content-indent, remark-lint-no-heading-indent, remark-lint-no-heading-like-paragraph, remark-lint-no-heading-punctuation, remark-lint-no-hidden-table-cell, remark-lint-no-html, remark-lint-no-literal-urls, remark-lint-no-long-code, remark-lint-no-missing-blank-lines, remark-lint-no-multiple-toplevel-headings, remark-lint-no-paragraph-content-indent, remark-lint-no-reference-like-url, remark-lint-no-repeat-punctuation, remark-lint-no-shell-dollars, remark-lint-no-shortcut-reference-image, remark-lint-no-shortcut-reference-link, remark-lint-no-table-indentation, remark-lint-no-tabs, remark-lint-no-undefined-references, remark-lint-no-unneeded-full-reference-image, remark-lint-no-unneeded-full-reference-link, remark-lint-no-unused-definitions, remark-lint-no-url-trailing-slash, remark-lint-ordered-list-marker-style, remark-lint-ordered-list-marker-value, remark-lint-rule-style, remark-lint-spaces-around-number, remark-lint-spaces-around-word, remark-lint-strikethrough-marker, remark-lint-strong-marker, remark-lint-table-cell-padding, remark-lint-table-pipe-alignment, remark-lint-table-pipes, remark-lint-unordered-list-marker-style, remark-lint-write-good, remark-preset-lint-consistent, remark-preset-lint-markdown-style-guide, remark-preset-lint-recommended
- **slopless** (45): affirmation-closers, authority-padding, avg-sentence-length, blame-reframe, boilerplate-conclusion, boilerplate-framing, cliches, coleman-liau, colon-dramatic, contrastive-aphorism, corporate-speak, demonstrative-emphasis, em-dashes, empty-emphasis, exclamation-density, false-question, flesch-kincaid, fragment-stacking, generic-signposting, gunning-fog, hedge-stacking, jargon-faker, lesson-framing, llm-openers, llm-vocabulary, negation-reframe, observer-guidance, paragraph-length, prohibited-phrases, prohibited-words, recommended-terms, redundancy, required-terms, sentence-case, simplicity, skunked-terms, smart-quotes, softening-language, summative-closer, tortured-phrases, triple-repeat, uncomparables, universalizing-claims, word-repetition, wordiness
- **textlint-rule-preset-ai-writing** (3): ai-tech-writing-guideline, no-ai-emphasis-patterns, no-ai-list-formatting
- **Vale — AiTells style** (12): AiTells.AbstractTriad, AiTells.Adverb, AiTells.Cliche, AiTells.CopulaInflation, AiTells.Dash, AiTells.EpigramContrast, AiTells.HiddenVerb, AiTells.LinkText, AiTells.NegParallel, AiTells.NeverTag, AiTells.Passive, AiTells.VirtueHonest
- **Vale — Prompts style** (9): Prompts.Absolutes, Prompts.Contradiction, Prompts.Emphasis, Prompts.Imperative, Prompts.Length, Prompts.Paths, Prompts.SectionLength, Prompts.TimeSensitive, Prompts.Vague
- **Vale — Voices style** (22): Claude.Bold, Claude.Emoji, Claude.Headers, Claude.Modifiers, Direct.Ease, Direct.Hedging, Direct.Length, Direct.Preamble, Human.Closers, Human.Dashes, Human.Openers, Human.Tics, Voices.Banned, Voices.BinaryContrast, Voices.ColonReveal, Voices.InflatedWords, Voices.Puffery, Voices.Recap, Voices.SuperficialAnalysis, Voices.ThroatClearing, Voices.WeakVerbs, Voices.Weasel
